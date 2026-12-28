import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import {
  base64UrlToBytes,
  bytesToBase64Url,
  randomTokenBase64Url,
  sha256Hex,
  timingSafeStringEqual,
} from "./crypto";
import type { Env } from "./env";

const SESSION_COOKIE = "revstream_session";
const CHALLENGE_COOKIE = "revstream_challenge";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OWNER_USER_ID = "revstream-owner";
const ALLOWED_ALGORITHMS = [-8, -7, -257];

export interface PasskeyRow {
  id: string;
  user_id: string;
  public_key: string;
  counter: number;
  device_type: "singleDevice" | "multiDevice";
  backed_up: number;
  transports: string;
  aaguid: string | null;
  name: string;
  created_at_ms: number;
  last_used_at_ms: number | null;
}

export interface SessionInfo {
  tokenHash: string;
  passkeyId: string | null;
}

function getRpConfig(
  request: Request,
  env: Env,
): { rpID: string; origin: string; isSecure: boolean } {
  const url = new URL(request.url);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    return {
      rpID: url.hostname,
      origin: url.origin,
      isSecure: url.protocol === "https:",
    };
  }
  const rpID = env.RP_ID || url.hostname;
  return {
    rpID,
    origin: `https://${rpID}`,
    isSecure: true,
  };
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("Cookie");
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function buildCookie(
  name: string,
  value: string,
  maxAgeSec: number,
  isSecure: boolean,
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export async function getSession(request: Request, env: Env): Promise<SessionInfo | null> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken) return null;

  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  const row = await env.DB
    .prepare(
      "SELECT token_hash, passkey_id, expires_at_ms FROM sessions WHERE token_hash = ? AND expires_at_ms > ?",
    )
    .bind(tokenHash, now)
    .first<{ token_hash: string; passkey_id: string | null; expires_at_ms: number }>();

  if (!row) return null;
  return { tokenHash: row.token_hash, passkeyId: row.passkey_id };
}

async function createSessionCookie(
  request: Request,
  env: Env,
  passkeyId: string | null,
): Promise<string> {
  const { isSecure } = getRpConfig(request, env);
  const rawToken = randomTokenBase64Url(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  const ua = (request.headers.get("User-Agent") || "").slice(0, 200);

  await env.DB
    .prepare(
      `INSERT INTO sessions (token_hash, passkey_id, created_at_ms, expires_at_ms, last_seen_at_ms, user_agent)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(tokenHash, passkeyId, now, now + SESSION_TTL_MS, now, ua)
    .run();

  return buildCookie(SESSION_COOKIE, rawToken, Math.floor(SESSION_TTL_MS / 1000), isSecure);
}

async function countPasskeys(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS cnt FROM passkeys").first<{ cnt: number }>();
  return row?.cnt ?? 0;
}

async function listPasskeys(db: D1Database): Promise<PasskeyRow[]> {
  const res = await db
    .prepare(
      `SELECT id, user_id, public_key, counter, device_type, backed_up, transports, aaguid, name, created_at_ms, last_used_at_ms
       FROM passkeys
       ORDER BY created_at_ms DESC`,
    )
    .all<PasskeyRow>();
  return res.results;
}

async function storeChallenge(
  db: D1Database,
  challenge: string,
  purpose: "register" | "authenticate",
  expectedUv: "preferred" | "required",
): Promise<string> {
  const id = randomTokenBase64Url(24);
  const now = Date.now();
  await db.prepare("DELETE FROM auth_challenges WHERE expires_at_ms <= ?").bind(now).run();
  await db
    .prepare(
      `INSERT INTO auth_challenges (id, challenge, purpose, expected_uv, expires_at_ms)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(id, challenge, purpose, expectedUv, now + CHALLENGE_TTL_MS)
    .run();
  return id;
}

async function consumeChallenge(
  db: D1Database,
  id: string | undefined,
  purpose: "register" | "authenticate",
): Promise<{ challenge: string; expectedUv: "preferred" | "required" } | null> {
  if (!id) return null;
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT challenge, expected_uv, expires_at_ms
       FROM auth_challenges
       WHERE id = ? AND purpose = ? AND expires_at_ms > ?`,
    )
    .bind(id, purpose, now)
    .first<{ challenge: string; expected_uv: "preferred" | "required"; expires_at_ms: number }>();

  await db.prepare("DELETE FROM auth_challenges WHERE id = ?").bind(id).run();
  if (!row) return null;
  return { challenge: row.challenge, expectedUv: row.expected_uv };
}

export async function handleAuthStatus(request: Request, env: Env): Promise<Response> {
  const [session, passkeyCount] = await Promise.all([
    getSession(request, env),
    countPasskeys(env.DB),
  ]);
  const { rpID } = getRpConfig(request, env);
  return Response.json({
    authenticated: session !== null,
    hasPasskeys: passkeyCount > 0,
    passkeyCount,
    rpId: rpID,
  });
}

export async function handleRegisterOptions(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as {
    setupToken?: string;
    promotion?: boolean;
  };

  const [session, existing] = await Promise.all([
    getSession(request, env),
    listPasskeys(env.DB),
  ]);

  if (!session) {
    if (existing.length > 0) {
      return Response.json(
        { error: "Passkey already enrolled. Sign in first to add another device." },
        { status: 403 },
      );
    }
    const tokenOk = await timingSafeStringEqual(body.setupToken || "", env.SETUP_TOKEN || "");
    if (!tokenOk) {
      return Response.json({ error: "Invalid setup token." }, { status: 401 });
    }
  }

  const { rpID, isSecure } = getRpConfig(request, env);
  const isPromotion = body.promotion === true;
  const rpName = env.RP_NAME || "RevStream";
  const ownerEmail = env.OWNER_EMAIL || "owner@revstream.local";

  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userID: Uint8Array.from(new TextEncoder().encode(OWNER_USER_ID)),
    userName: ownerEmail,
    userDisplayName: rpName,
    attestationType: "none",
    supportedAlgorithmIDs: ALLOWED_ALGORITHMS,
    excludeCredentials: existing.map((cred) => ({
      id: cred.id,
      transports: safeParseTransports(cred.transports),
    })),
    authenticatorSelection: {
      residentKey: "required",
      requireResidentKey: true,
      userVerification: "preferred",
      ...(isPromotion ? { authenticatorAttachment: "platform" } : {}),
    },
  });

  const challengeId = await storeChallenge(env.DB, options.challenge, "register", "preferred");
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append(
    "Set-Cookie",
    buildCookie(CHALLENGE_COOKIE, challengeId, Math.floor(CHALLENGE_TTL_MS / 1000), isSecure),
  );
  return new Response(JSON.stringify(options), { status: 200, headers });
}

export async function handleRegisterVerify(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    credential?: RegistrationResponseJSON;
    name?: string;
    setupToken?: string;
  } | null;

  if (!body?.credential) {
    return Response.json({ error: "Missing credential payload." }, { status: 400 });
  }

  const [session, passkeyCount] = await Promise.all([
    getSession(request, env),
    countPasskeys(env.DB),
  ]);

  if (!session) {
    if (passkeyCount > 0) {
      return Response.json(
        { error: "Sign in required to register another passkey." },
        { status: 403 },
      );
    }
    const tokenOk = await timingSafeStringEqual(body.setupToken || "", env.SETUP_TOKEN || "");
    if (!tokenOk) {
      return Response.json({ error: "Invalid setup token." }, { status: 401 });
    }
  }

  const cookies = parseCookies(request);
  const stored = await consumeChallenge(env.DB, cookies[CHALLENGE_COOKIE], "register");
  if (!stored) {
    return Response.json(
      { error: "Registration challenge expired. Please try again." },
      { status: 400 },
    );
  }

  const { rpID, origin, isSecure } = getRpConfig(request, env);

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: body.credential,
      expectedChallenge: stored.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: stored.expectedUv === "required",
      supportedAlgorithmIDs: ALLOWED_ALGORITHMS,
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "passkey registration verification error",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return Response.json({ error: "Passkey verification failed." }, { status: 400 });
  }

  if (!verification.verified || !verification.registrationInfo) {
    return Response.json({ error: "Passkey verification failed." }, { status: 400 });
  }

  const info = verification.registrationInfo;
  const now = Date.now();
  const deviceLabel =
    (body.name || "").trim().slice(0, 60) ||
    inferDeviceName(request.headers.get("User-Agent") || "");
  const transports = body.credential.response.transports || info.credential.transports || [];

  await env.DB
    .prepare(
      `INSERT INTO passkeys (id, user_id, public_key, counter, device_type, backed_up, transports, aaguid, name, created_at_ms, last_used_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      info.credential.id,
      OWNER_USER_ID,
      bytesToBase64Url(info.credential.publicKey),
      info.credential.counter,
      info.credentialDeviceType,
      info.credentialBackedUp ? 1 : 0,
      JSON.stringify(transports),
      info.aaguid || null,
      deviceLabel,
      now,
      now,
    )
    .run();

  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", buildCookie(CHALLENGE_COOKIE, "", 0, isSecure));

  if (!session) {
    const sessionCookie = await createSessionCookie(request, env, info.credential.id);
    headers.append("Set-Cookie", sessionCookie);
  }

  return new Response(
    JSON.stringify({
      verified: true,
      passkey: {
        id: info.credential.id,
        name: deviceLabel,
        deviceType: info.credentialDeviceType,
        backedUp: info.credentialBackedUp,
        createdAtMs: now,
      },
    }),
    { status: 200, headers },
  );
}

export async function handleLoginOptions(request: Request, env: Env): Promise<Response> {
  const { rpID, isSecure } = getRpConfig(request, env);
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: [],
    userVerification: "preferred",
  });

  const challengeId = await storeChallenge(env.DB, options.challenge, "authenticate", "preferred");
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append(
    "Set-Cookie",
    buildCookie(CHALLENGE_COOKIE, challengeId, Math.floor(CHALLENGE_TTL_MS / 1000), isSecure),
  );
  return new Response(JSON.stringify(options), { status: 200, headers });
}

export async function handleLoginVerify(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    credential?: AuthenticationResponseJSON;
  } | null;

  if (!body?.credential?.id) {
    return Response.json({ error: "Missing credential response." }, { status: 400 });
  }

  const cookies = parseCookies(request);
  const stored = await consumeChallenge(env.DB, cookies[CHALLENGE_COOKIE], "authenticate");
  if (!stored) {
    return Response.json(
      { error: "Sign-in challenge expired. Please try again." },
      { status: 400 },
    );
  }

  const passkey = await env.DB
    .prepare(
      `SELECT id, user_id, public_key, counter, device_type, backed_up, transports, aaguid, name, created_at_ms, last_used_at_ms
       FROM passkeys WHERE id = ?`,
    )
    .bind(body.credential.id)
    .first<PasskeyRow>();

  // Explicit HTTP 404 so browser Signal API can remove stale credentials
  if (!passkey) {
    return Response.json(
      { error: "Passkey not recognized on this server.", code: "credential_not_found" },
      { status: 404 },
    );
  }

  const { rpID, origin, isSecure } = getRpConfig(request, env);

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: body.credential,
      expectedChallenge: stored.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: stored.expectedUv === "required",
      credential: {
        id: passkey.id,
        publicKey: base64UrlToBytes(passkey.public_key),
        counter: passkey.counter,
        transports: safeParseTransports(passkey.transports),
      },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "passkey login verification error",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return Response.json({ error: "Passkey authentication failed." }, { status: 401 });
  }

  if (!verification.verified) {
    return Response.json({ error: "Passkey authentication failed." }, { status: 401 });
  }

  const now = Date.now();
  await env.DB
    .prepare("UPDATE passkeys SET counter = ?, last_used_at_ms = ? WHERE id = ?")
    .bind(verification.authenticationInfo.newCounter, now, passkey.id)
    .run();

  const sessionCookie = await createSessionCookie(request, env, passkey.id);
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", buildCookie(CHALLENGE_COOKIE, "", 0, isSecure));
  headers.append("Set-Cookie", sessionCookie);

  return new Response(JSON.stringify({ verified: true }), { status: 200, headers });
}

export async function handleLogout(request: Request, env: Env): Promise<Response> {
  const session = await getSession(request, env);
  if (session) {
    await env.DB
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(session.tokenHash)
      .run();
  }
  const { isSecure } = getRpConfig(request, env);
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", buildCookie(SESSION_COOKIE, "", 0, isSecure));
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}

export async function handleDeletePasskey(passkeyId: string, env: Env): Promise<Response> {
  const count = await countPasskeys(env.DB);
  if (count <= 1) {
    return Response.json(
      { error: "Cannot delete your last passkey. Add another passkey first." },
      { status: 400 },
    );
  }
  await env.DB.prepare("DELETE FROM passkeys WHERE id = ?").bind(passkeyId).run();
  return Response.json({ ok: true });
}

export async function listPasskeySummaries(db: D1Database) {
  const rows = await listPasskeys(db);
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    deviceType: p.device_type,
    backedUp: p.backed_up === 1,
    createdAtMs: p.created_at_ms,
    lastUsedAtMs: p.last_used_at_ms,
  }));
}

function safeParseTransports(json: string): AuthenticatorTransportFuture[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as AuthenticatorTransportFuture[]) : [];
  } catch {
    return [];
  }
}

function inferDeviceName(ua: string): string {
  if (/iPhone/i.test(ua)) return "iPhone Face ID";
  if (/iPad/i.test(ua)) return "iPad Passkey";
  if (/Macintosh/i.test(ua)) return "Mac Touch ID";
  if (/Android/i.test(ua)) return "Android Passkey";
  if (/Windows/i.test(ua)) return "Windows Hello";
  return "Passkey";
}
