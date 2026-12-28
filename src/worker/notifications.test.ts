import { describe, expect, it } from "vitest";
import {
  buildLaunchAgentPlist,
  formatSaleNotification,
  LAUNCH_AGENT_LABEL,
  resolveApiEndpoint,
  selectFreshSales,
} from "../../cli/revstream-chaching.mjs";
import type { Env } from "./env";
import worker from "./index";
import { getProjectBySlug } from "./projects";
import { parseRevenueCatEvent } from "./revenuecat";
import {
  DEFAULT_TELEGRAM_PREFS,
  getPublicDashboardUrl,
  shouldNotifyTelegram,
  startOfTodayMs,
} from "./telegram";

const dummyCtx = {
  waitUntil(_p: Promise<unknown>) {},
  passThroughOnException() {},
} as unknown as ExecutionContext;

describe("Telegram alert filtering and DST midnight math", () => {
  it("matches default Telegram alert rules (trials, lifetime, paid, conversions, refunds ON; cancellations/renewals OFF)", () => {
    const project = getProjectBySlug("acme-app")!;
    const makeTx = (event: Record<string, unknown>) =>
      parseRevenueCatEvent({ event }, project, JSON.stringify({ event }))!;

    expect(
      shouldNotifyTelegram(makeTx({ type: "INITIAL_PURCHASE", period_type: "TRIAL" }), DEFAULT_TELEGRAM_PREFS),
    ).toBe(true);
    expect(
      shouldNotifyTelegram(makeTx({ type: "NON_RENEWING_PURCHASE", price: 19.99 }), DEFAULT_TELEGRAM_PREFS),
    ).toBe(true);
    expect(
      shouldNotifyTelegram(makeTx({ type: "RENEWAL", is_trial_conversion: true, price: 9.99 }), DEFAULT_TELEGRAM_PREFS),
    ).toBe(true);
    expect(
      shouldNotifyTelegram(makeTx({ type: "RENEWAL", is_trial_conversion: false, price: 9.99 }), DEFAULT_TELEGRAM_PREFS),
    ).toBe(false);
    expect(
      shouldNotifyTelegram(makeTx({ type: "CANCELLATION", period_type: "TRIAL" }), DEFAULT_TELEGRAM_PREFS),
    ).toBe(false);
    expect(
      shouldNotifyTelegram(
        makeTx({ type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", price: -9.99 }),
        DEFAULT_TELEGRAM_PREFS,
      ),
    ).toBe(true);
    expect(
      shouldNotifyTelegram(makeTx({ type: "NON_RENEWING_PURCHASE", price: 19.99 }), {
        ...DEFAULT_TELEGRAM_PREFS,
        enabled: false,
      }),
    ).toBe(false);
  });

  it("computes local midnight accurately across PST and PDT", () => {
    const pstNow = Date.parse("2026-12-24T02:16:00Z");
    expect(new Date(startOfTodayMs("America/Los_Angeles", pstNow)).toISOString()).toBe(
      "2026-12-23T08:00:00.000Z",
    );

    const pdtNow = Date.parse("2026-07-15T17:00:00Z");
    expect(new Date(startOfTodayMs("America/Los_Angeles", pdtNow)).toISOString()).toBe(
      "2026-07-15T07:00:00.000Z",
    );
  });

  it("resolves public dashboard URL from PUBLIC_URL or RP_ID", () => {
    expect(getPublicDashboardUrl({ PUBLIC_URL: "https://sales.example.com/", RP_ID: "x" })).toBe(
      "https://sales.example.com",
    );
    expect(getPublicDashboardUrl({ RP_ID: "revstream.example.com" })).toBe(
      "https://revstream.example.com",
    );
  });
});

describe("/api/chaching endpoint and macOS CLI helpers", () => {
  it("protects /api/chaching with bearer token and returns monotonic cursor updates", async () => {
    const mockDb = {
      prepare(sql: string) {
        let bound: unknown[] = [];
        const stmt = {
          bind(...args: unknown[]) {
            bound = args;
            return stmt;
          },
          async first() {
            if (sql.includes("MAX(received_at_ms)")) {
              return { latest_ms: 1_760_000_005_000 };
            }
            return null;
          },
          async all() {
            const since = Number(bound[0] ?? 0);
            const allRows = [
              {
                id: "tx_100",
                project_slug: "acme-app",
                project_name: "Acme App",
                display_type: "One Time",
                product_id: "com.example.acme.pro.lifetime",
                country_code: "US",
                currency: "USD",
                price_usd: 19.99,
                price_local: 19.99,
                net_usd: 16.99,
                store: "APP_STORE",
                event_timestamp_ms: 1_760_000_009_000,
                received_at_ms: 1_760_000_010_000,
              },
            ];
            return { results: allRows.filter((r) => r.received_at_ms > since) };
          },
        };
        return stmt;
      },
    } as unknown as D1Database;

    const env: Env = {
      DB: mockDb,
      RP_ID: "revstream.example.com",
      RP_NAME: "RevStream",
      DEFAULT_TIMEZONE: "America/Los_Angeles",
      WEBHOOK_SECRET: "wh",
      SETUP_TOKEN: "setup",
      CHACHING_TOKEN: "chaching-secret-999",
    };

    const unauth = await worker.fetch(
      new Request("https://revstream.example.com/api/chaching"),
      env,
      dummyCtx,
    );
    expect(unauth.status).toBe(401);

    // Omitting `since` seeds watermark with empty items
    const seed = await worker.fetch(
      new Request("https://revstream.example.com/api/chaching", {
        headers: { Authorization: "Bearer chaching-secret-999" },
      }),
      env,
      dummyCtx,
    );
    expect(seed.status).toBe(200);
    const seedJson = (await seed.json()) as { items: unknown[]; cursorMs: number };
    expect(seedJson.items).toHaveLength(0);
    expect(seedJson.cursorMs).toBe(1_760_000_005_000);

    // Polling after watermark returns new paid sale and advances cursor
    const poll = await worker.fetch(
      new Request("https://revstream.example.com/api/chaching?since=1760000005000&scope=paid", {
        headers: { Authorization: "Bearer chaching-secret-999" },
      }),
      env,
      dummyCtx,
    );
    expect(poll.status).toBe(200);
    const pollJson = (await poll.json()) as {
      items: Array<{ id: string; product_name: string }>;
      cursorMs: number;
    };
    expect(pollJson.items).toHaveLength(1);
    expect(pollJson.items[0].product_name).toBe("Acme Pro Lifetime");
    expect(pollJson.cursorMs).toBe(1_760_000_010_000);
  });

  it("formats single and batched macOS notifications, deduplicates seen sales, and generates valid LaunchAgent plist", () => {
    expect(resolveApiEndpoint("https://revstream.example.com")).toBe(
      "https://revstream.example.com/api/chaching",
    );
    expect(resolveApiEndpoint("https://revstream.example.com/api/chaching")).toBe(
      "https://revstream.example.com/api/chaching",
    );

    const fresh = selectFreshSales([{ id: "a" }, { id: "b" }], ["a"]);
    expect(fresh).toEqual([{ id: "b" }]);

    const single = formatSaleNotification([
      {
        project_name: "Acme App",
        product_name: "Acme Pro Lifetime",
        display_type: "One Time",
        price_usd: 19.99,
        price_local: 18.5,
        currency: "EUR",
        country_code: "DE",
        store: "APP_STORE",
      },
    ]);
    expect(single?.title).toBe("Cha-ching! $19.99 (18.50 EUR)");
    expect(single?.subtitle).toBe("Acme Pro Lifetime · Lifetime");
    expect(single?.body).toContain("DE · App Store");

    const batch = formatSaleNotification(
      [
        { project_name: "Acme App", price_usd: 19.99 },
        { project_name: "Widget Pro", price_usd: 9.99 },
      ],
      "revstream.example.com",
    );
    expect(batch?.title).toBe("Cha-ching! +$29.98 (2 sales)");
    expect(batch?.subtitle).toBe("Acme App, Widget Pro");
    expect(batch?.body).toBe("Open revstream.example.com for details");

    const plist = buildLaunchAgentPlist({
      nodePath: "/usr/local/bin/node",
      scriptPath: "/Users/me/revstream/cli/revstream-chaching.mjs",
      apiUrl: "https://revstream.example.com/api/chaching",
      intervalSec: 30,
    });
    expect(plist).toContain(`<string>${LAUNCH_AGENT_LABEL}</string>`);
    expect(plist).toContain("<integer>30</integer>");
    expect(plist).toContain("https://revstream.example.com/api/chaching");
  });
});
