import { describe, expect, it } from "vitest";
import { base64UrlToBytes, bytesToBase64Url, sha256Hex, timingSafeStringEqual } from "./crypto";
import type { Env } from "./env";
import { getProjectBySlug } from "./projects";
import {
  classifyEvent,
  computeNetUsd,
  countryCodeToFlag,
  formatStoreName,
  handleRevenueCatWebhook,
  maskAppUserId,
  parseRevenueCatEvent,
} from "./revenuecat";

function createMockDb(seenIds = new Set<string>()): D1Database {
  const db = {
    prepare(_sql: string) {
      let boundArgs: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          boundArgs = args;
          return stmt;
        },
        async run() {
          const id = String(boundArgs[0] ?? "");
          const isNew = !seenIds.has(id);
          if (isNew) seenIds.add(id);
          return { success: true, meta: { changes: isNew ? 1 : 0 } };
        },
      };
      return stmt;
    },
  };
  return db as unknown as D1Database;
}

function makeEnv(seenIds = new Set<string>(), overrides: Partial<Env> = {}): Env {
  return {
    DB: createMockDb(seenIds),
    RP_ID: "revstream.example.com",
    RP_NAME: "RevStream",
    DEFAULT_TIMEZONE: "America/Los_Angeles",
    WEBHOOK_SECRET: "super-secret-webhook-token",
    SETUP_TOKEN: "one-time-setup-token",
    ...overrides,
  };
}

describe("crypto helpers", () => {
  it("compares strings in constant time and rejects empty values", async () => {
    expect(await timingSafeStringEqual("alpha-secret", "alpha-secret")).toBe(true);
    expect(await timingSafeStringEqual("alpha-secret", "alpha-secrex")).toBe(false);
    expect(await timingSafeStringEqual("", "alpha-secret")).toBe(false);
    expect(await timingSafeStringEqual("alpha-secret", "")).toBe(false);
  });

  it("round-trips base64url bytes and computes stable sha256 digests", async () => {
    const raw = new Uint8Array([0, 1, 2, 250, 251, 255]);
    const encoded = bytesToBase64Url(raw);
    expect(encoded).not.toContain("+");
    expect(encoded).not.toContain("/");
    expect(encoded).not.toContain("=");
    expect(Array.from(base64UrlToBytes(encoded))).toEqual(Array.from(raw));

    const hash = await sha256Hex("revstream");
    expect(hash).toHaveLength(64);
    expect(hash).toBe(await sha256Hex("revstream"));
  });
});

describe("RevenueCat webhook parser and financial math", () => {
  it("classifies One Time, Trial, Purchase, Trial Converted, Renewal, Refund, and Trial Canceled", () => {
    expect(classifyEvent({ type: "NON_RENEWING_PURCHASE", price: 14.99 })).toBe("One Time");
    expect(
      classifyEvent({
        type: "INITIAL_PURCHASE",
        product_id: "com.example.acme.pro.lifetime",
        price: 19.99,
      }),
    ).toBe("One Time");
    expect(classifyEvent({ type: "INITIAL_PURCHASE", period_type: "TRIAL", price: 0 })).toBe("Trial");
    expect(classifyEvent({ type: "INITIAL_PURCHASE", period_type: "NORMAL", price: 9.99 })).toBe("Purchase");
    expect(classifyEvent({ type: "RENEWAL", is_trial_conversion: true, price: 9.99 })).toBe("Trial Converted");
    expect(classifyEvent({ type: "RENEWAL", is_trial_conversion: false, price: 9.99 })).toBe("Renewal");
    expect(
      classifyEvent({ type: "CANCELLATION", period_type: "TRIAL", cancel_reason: "UNSUBSCRIBE" }),
    ).toBe("Trial Canceled");
    expect(
      classifyEvent({ type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", price: -9.99 }),
    ).toBe("Refund");
  });

  it("computes net USD from tax + commission, takehome, or 85% SBP fallback", () => {
    expect(computeNetUsd({ tax_percentage: 0.1, commission_percentage: 0.135 }, 10)).toBe(7.65);
    expect(computeNetUsd({ tax_percentage: 0.1379, commission_percentage: 0.1293 }, 4.99)).toBe(3.66);
    expect(computeNetUsd({ takehome_percentage: 0.85 }, 11.79)).toBe(10.02);
    expect(computeNetUsd({}, 9.99)).toBe(8.49);
    expect(computeNetUsd({}, 0)).toBe(0);
  });

  it("parses events and formats store names, flags, and masked user IDs", () => {
    const project = getProjectBySlug("acme-app")!;
    const raw = JSON.stringify({
      event: {
        id: "evt_001",
        type: "NON_RENEWING_PURCHASE",
        app_user_id: "$RCAnonymousID:abcdef1234567890",
        product_id: "com.example.acme.pro.lifetime",
        price: 19.99,
        price_in_purchased_currency: 18.5,
        currency: "eur",
        country_code: "de",
        store: "APP_STORE",
        takehome_percentage: 0.85,
        event_timestamp_ms: 1_760_000_000_000,
      },
    });
    const parsed = parseRevenueCatEvent(JSON.parse(raw), project, raw, 1_760_000_005_000)!;
    expect(parsed.id).toBe("evt_001");
    expect(parsed.display_type).toBe("One Time");
    expect(parsed.country_code).toBe("DE");
    expect(parsed.currency).toBe("EUR");
    expect(parsed.net_usd).toBe(16.99);
    expect(formatStoreName(parsed.store)).toBe("App Store");
    expect(countryCodeToFlag(parsed.country_code)).toBe("🇩🇪");
    expect(maskAppUserId(parsed.app_user_id)).toBe("abcd••••7890");
  });
});

describe("handleRevenueCatWebhook", () => {
  it("rejects unauthorized requests and unknown projects", async () => {
    const env = makeEnv();
    const body = JSON.stringify({ event: { id: "evt_1", type: "INITIAL_PURCHASE", price: 5.99 } });

    const unauth = await handleRevenueCatWebhook(
      new Request("https://revstream.example.com/webhook/acme-app", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-token" },
        body,
      }),
      env,
      "acme-app",
      undefined,
    );
    expect(unauth.status).toBe(401);

    const unknown = await handleRevenueCatWebhook(
      new Request("https://revstream.example.com/webhook/nope", {
        method: "POST",
        headers: { Authorization: "Bearer super-secret-webhook-token" },
        body,
      }),
      env,
      "nope",
      undefined,
    );
    expect(unknown.status).toBe(404);
  });

  it("ingests production events, deduplicates replays, and ignores TEST or SANDBOX events", async () => {
    const seen = new Set<string>();
    const env = makeEnv(seen);
    const body = JSON.stringify({
      event: {
        id: "evt_prod_1",
        type: "NON_RENEWING_PURCHASE",
        environment: "PRODUCTION",
        price: 12.99,
      },
    });

    const first = await handleRevenueCatWebhook(
      new Request("https://revstream.example.com/webhook/acme-app", {
        method: "POST",
        headers: { Authorization: "Bearer super-secret-webhook-token" },
        body,
      }),
      env,
      "acme-app",
      undefined,
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, id: "evt_prod_1", deduplicated: false });

    const replay = await handleRevenueCatWebhook(
      new Request("https://revstream.example.com/webhook/acme-app", {
        method: "POST",
        headers: { Authorization: "Bearer super-secret-webhook-token" },
        body,
      }),
      env,
      "acme-app",
      undefined,
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ ok: true, id: "evt_prod_1", deduplicated: true });

    const sandbox = await handleRevenueCatWebhook(
      new Request("https://revstream.example.com/webhook/acme-app", {
        method: "POST",
        headers: { Authorization: "Bearer super-secret-webhook-token" },
        body: JSON.stringify({
          event: { id: "evt_sbx", type: "INITIAL_PURCHASE", environment: "SANDBOX", price: 5.99 },
        }),
      }),
      env,
      "acme-app",
      undefined,
    );
    expect(sandbox.status).toBe(200);
    expect(await sandbox.json()).toEqual({ ok: true, ignored: "SANDBOX" });
  });
});
