import { describe, expect, it } from "vitest";
import { parseCookies } from "./auth";
import { sha256Hex } from "./crypto";
import type { Env } from "./env";
import worker from "./index";

interface MockState {
  passkeys: Array<{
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
  }>;
  sessions: Map<string, { token_hash: string; passkey_id: string | null; expires_at_ms: number }>;
  challenges: Map<string, { challenge: string; purpose: string; expected_uv: string; expires_at_ms: number }>;
  transactions: Array<Record<string, unknown>>;
}

function createInMemoryDb(state: MockState): D1Database {
  const db = {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...b: unknown[]) {
          args = b;
          return stmt;
        },
        async first<T>() {
          const s = sql.trim();
          if (s.includes("COUNT(*) AS cnt FROM passkeys")) {
            return { cnt: state.passkeys.length } as unknown as T;
          }
          if (s.includes("FROM sessions WHERE token_hash = ?")) {
            const hash = String(args[0]);
            const now = Number(args[1]);
            const sess = state.sessions.get(hash);
            if (!sess || sess.expires_at_ms <= now) return null;
            return sess as unknown as T;
          }
          if (s.includes("FROM auth_challenges")) {
            const id = String(args[0]);
            const purpose = String(args[1]);
            const now = Number(args[2]);
            const ch = state.challenges.get(id);
            if (!ch || ch.purpose !== purpose || ch.expires_at_ms <= now) return null;
            return ch as unknown as T;
          }
          if (s.includes("FROM passkeys WHERE id = ?")) {
            const id = String(args[0]);
            return (state.passkeys.find((p) => p.id === id) ?? null) as unknown as T;
          }
          if (s.includes("COUNT(*) AS total_count")) {
            const gross = state.transactions.reduce((acc, t) => acc + Number(t.price_usd || 0), 0);
            const net = state.transactions.reduce((acc, t) => acc + Number(t.net_usd || 0), 0);
            return {
              total_count: state.transactions.length,
              gross_usd: gross,
              net_usd: net,
              lifetime_count: state.transactions.filter((t) => t.display_type === "One Time").length,
              lifetime_usd: state.transactions
                .filter((t) => t.display_type === "One Time")
                .reduce((acc, t) => acc + Number(t.price_usd || 0), 0),
              trial_count: state.transactions.filter((t) => t.display_type === "Trial").length,
              sub_paid_count: 0,
              sub_paid_usd: 0,
              cancel_count: 0,
              refund_count: 0,
              refund_usd: 0,
            } as unknown as T;
          }
          if (s.includes("FROM settings WHERE key =")) {
            return null;
          }
          if (s.includes("MAX(updated_at_ms)")) {
            return { latest_ms: null } as unknown as T;
          }
          return null;
        },
        async all<T>() {
          const s = sql.trim();
          if (s.includes("FROM passkeys")) {
            return { results: [...state.passkeys] as unknown as T[] };
          }
          if (s.includes("GROUP BY project_slug")) {
            return { results: [] as T[] };
          }
          if (s.includes("WHERE t.display_type = 'Trial'")) {
            return { results: [] as T[] };
          }
          if (s.includes("FROM transactions")) {
            return { results: [...state.transactions] as unknown as T[] };
          }
          return { results: [] as T[] };
        },
        async run() {
          const s = sql.trim();
          if (s.startsWith("INSERT INTO auth_challenges")) {
            state.challenges.set(String(args[0]), {
              challenge: String(args[1]),
              purpose: String(args[2]),
              expected_uv: String(args[3]),
              expires_at_ms: Number(args[4]),
            });
          } else if (s.startsWith("DELETE FROM auth_challenges WHERE id = ?")) {
            state.challenges.delete(String(args[0]));
          } else if (s.startsWith("DELETE FROM sessions WHERE token_hash = ?")) {
            state.sessions.delete(String(args[0]));
          } else if (s.startsWith("DELETE FROM passkeys WHERE id = ?")) {
            state.passkeys = state.passkeys.filter((p) => p.id !== String(args[0]));
          }
          return { success: true, meta: { changes: 1 } };
        },
      };
      return stmt;
    },
  };
  return db as unknown as D1Database;
}

const dummyCtx = {
  waitUntil(_p: Promise<unknown>) {},
  passThroughOnException() {},
} as unknown as ExecutionContext;

function makeTestEnv(state: MockState): Env {
  return {
    DB: createInMemoryDb(state),
    RP_ID: "revstream.example.com",
    RP_NAME: "RevStream",
    OWNER_EMAIL: "owner@example.com",
    DEFAULT_TIMEZONE: "America/Los_Angeles",
    WEBHOOK_SECRET: "wh-secret",
    SETUP_TOKEN: "setup-secret-123",
  };
}

describe("WebAuthn Passkey auth & protected API router", () => {
  it("enforces setup token on first enrollment and locks out unauthenticated registration once enrolled", async () => {
    const state: MockState = {
      passkeys: [],
      sessions: new Map(),
      challenges: new Map(),
      transactions: [],
    };
    const env = makeTestEnv(state);

    // Status before enrollment
    const statusRes = await worker.fetch(
      new Request("https://revstream.example.com/api/auth/status"),
      env,
      dummyCtx,
    );
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({
      authenticated: false,
      hasPasskeys: false,
      passkeyCount: 0,
      rpId: "revstream.example.com",
    });

    // Wrong setup token -> 401
    const badSetup = await worker.fetch(
      new Request("https://revstream.example.com/api/auth/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupToken: "wrong-token" }),
      }),
      env,
      dummyCtx,
    );
    expect(badSetup.status).toBe(401);

    // Valid setup token -> 200 with challenge cookie and WebAuthn options
    const okSetup = await worker.fetch(
      new Request("https://revstream.example.com/api/auth/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupToken: "setup-secret-123" }),
      }),
      env,
      dummyCtx,
    );
    expect(okSetup.status).toBe(200);
    expect(okSetup.headers.get("Set-Cookie")).toContain("revstream_challenge=");
    const opts = (await okSetup.json()) as { rp: { id: string; name: string }; challenge: string };
    expect(opts.rp.id).toBe("revstream.example.com");
    expect(opts.challenge.length).toBeGreaterThan(10);

    // Once a passkey is enrolled, unauthenticated registration is rejected with 403
    state.passkeys.push({
      id: "cred_1",
      user_id: "revstream-owner",
      public_key: "AAAA",
      counter: 0,
      device_type: "multiDevice",
      backed_up: 1,
      transports: "[]",
      aaguid: null,
      name: "Mac Touch ID",
      created_at_ms: Date.now(),
      last_used_at_ms: null,
    });

    const lockedSetup = await worker.fetch(
      new Request("https://revstream.example.com/api/auth/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupToken: "setup-secret-123" }),
      }),
      env,
      dummyCtx,
    );
    expect(lockedSetup.status).toBe(403);
  });

  it("blocks unauthenticated API access and serves transactions + CSV export for valid sessions", async () => {
    const rawSession = "session-token-xyz";
    const sessionHash = await sha256Hex(rawSession);

    const state: MockState = {
      passkeys: [
        {
          id: "cred_1",
          user_id: "revstream-owner",
          public_key: "AAAA",
          counter: 0,
          device_type: "multiDevice",
          backed_up: 1,
          transports: "[]",
          aaguid: null,
          name: "Mac Touch ID",
          created_at_ms: Date.now(),
          last_used_at_ms: null,
        },
      ],
      sessions: new Map([
        [sessionHash, { token_hash: sessionHash, passkey_id: "cred_1", expires_at_ms: Date.now() + 60_000 }],
      ]),
      challenges: new Map(),
      transactions: [
        {
          id: "tx_1",
          project_slug: "acme-app",
          project_name: "Acme App",
          project_id: "proj_example_01",
          event_type: "NON_RENEWING_PURCHASE",
          display_type: "One Time",
          app_user_id: "user_123",
          store: "APP_STORE",
          environment: "PRODUCTION",
          product_id: "com.example.acme.pro.lifetime",
          period_type: null,
          is_trial_conversion: 0,
          country_code: "US",
          currency: "USD",
          price_usd: 19.99,
          price_local: 19.99,
          net_usd: 16.99,
          cancel_reason: null,
          expiration_reason: null,
          transaction_id: "txn_abc",
          purchased_at_ms: 1_760_000_000_000,
          expiration_at_ms: null,
          event_timestamp_ms: 1_760_000_000_000,
          received_at_ms: 1_760_000_001_000,
          telegram_notified: 0,
        },
      ],
    };
    const env = makeTestEnv(state);

    // Unauthenticated -> 401
    const unauth = await worker.fetch(
      new Request("https://revstream.example.com/api/transactions"),
      env,
      dummyCtx,
    );
    expect(unauth.status).toBe(401);

    // Authenticated transaction list -> 200
    const listRes = await worker.fetch(
      new Request("https://revstream.example.com/api/transactions", {
        headers: { Cookie: `revstream_session=${rawSession}` },
      }),
      env,
      dummyCtx,
    );
    expect(listRes.status).toBe(200);
    const body = (await listRes.json()) as {
      items: Array<{ product_name: string }>;
      summary: { grossUsd: number; lifetimeCount: number };
    };
    expect(body.items).toHaveLength(1);
    expect(body.items[0].product_name).toBe("Acme Pro Lifetime");
    expect(body.summary.grossUsd).toBe(19.99);
    expect(body.summary.lifetimeCount).toBe(1);

    // CSV export -> 200 with CSV header and row
    const csvRes = await worker.fetch(
      new Request("https://revstream.example.com/api/transactions/export.csv", {
        headers: { Cookie: `revstream_session=${rawSession}` },
      }),
      env,
      dummyCtx,
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("Content-Type")).toContain("text/csv");
    const csv = await csvRes.text();
    expect(csv).toContain("Acme Pro Lifetime");

    // Cannot delete last passkey
    const delLast = await worker.fetch(
      new Request("https://revstream.example.com/api/auth/passkeys/cred_1", {
        method: "DELETE",
        headers: { Cookie: `revstream_session=${rawSession}` },
      }),
      env,
      dummyCtx,
    );
    expect(delLast.status).toBe(400);

    // Logout removes session
    const logoutRes = await worker.fetch(
      new Request("https://revstream.example.com/api/auth/logout", {
        method: "POST",
        headers: { Cookie: `revstream_session=${rawSession}` },
      }),
      env,
      dummyCtx,
    );
    expect(logoutRes.status).toBe(200);
    expect(state.sessions.size).toBe(0);

    expect(parseCookies(new Request("https://revstream.example.com", { headers: { Cookie: "a=1; b=hello%20world" } }))).toEqual({
      a: "1",
      b: "hello world",
    });
  });
});
