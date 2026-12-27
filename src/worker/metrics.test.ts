import { describe, expect, it } from "vitest";
import {
  extractTransactionInsights,
  formatDeviceVersion,
  formatOfferingLabel,
} from "./attribution";
import { buildChartResponse, type DailyMetricRow, type TxMetricRow } from "./metrics";
import {
  estimateTrialConversionUsd,
  formatProductName,
  getProjectGroups,
  matchesProjectFilter,
  resolveProjects,
  type ProjectMeta,
} from "./projects";

const SAMPLE_PROJECTS: ProjectMeta[] = [
  {
    slug: "acme-app",
    id: "proj_example_01",
    name: "Acme App",
    accent: "#38bdf8",
    group: "ios",
    products: {
      "com.example.acme.pro.yearly": "Acme Pro Yearly",
      "com.example.acme.pro.lifetime": "Acme Pro Lifetime",
    },
  },
  {
    slug: "widget-pro",
    id: "proj_example_02",
    name: "Widget Pro",
    accent: "#34d399",
    group: "mac",
  },
];

describe("multi-project config loader and product formatting", () => {
  it("loads projects from PROJECTS_JSON env override and falls back to bundled projects.json", () => {
    const custom = resolveProjects({
      PROJECTS_JSON: JSON.stringify([
        { slug: "alpha", id: "proj_a", name: "Alpha" },
        { slug: "beta", id: "proj_b", name: "Beta", group: "suite" },
      ]),
    });
    expect(custom).toHaveLength(2);
    expect(custom[0].slug).toBe("alpha");
    expect(custom[0].accent).toMatch(/^#/);
    expect(getProjectGroups(custom)).toEqual(["suite"]);

    const fallback = resolveProjects({ PROJECTS_JSON: "{invalid-json" });
    expect(fallback.length).toBeGreaterThan(0);
    expect(fallback[0].slug).toBe("acme-app");
  });

  it("matches single project and group filters cleanly", () => {
    expect(matchesProjectFilter("acme-app", "all", SAMPLE_PROJECTS)).toBe(true);
    expect(matchesProjectFilter("acme-app", "acme-app", SAMPLE_PROJECTS)).toBe(true);
    expect(matchesProjectFilter("acme-app", "group:ios", SAMPLE_PROJECTS)).toBe(true);
    expect(matchesProjectFilter("widget-pro", "group:ios", SAMPLE_PROJECTS)).toBe(false);
    expect(matchesProjectFilter("widget-pro", "group:mac", SAMPLE_PROJECTS)).toBe(true);
  });

  it("formats configured product SKUs, fallback SKUs, and trial conversion estimates", () => {
    expect(formatProductName("com.example.acme.pro.yearly", SAMPLE_PROJECTS[0], SAMPLE_PROJECTS)).toBe(
      "Acme Pro Yearly",
    );
    expect(
      formatProductName("com.example.widget.plus.lifetime", SAMPLE_PROJECTS[1], SAMPLE_PROJECTS),
    ).toBe("Widget Pro Plus Lifetime");
    expect(estimateTrialConversionUsd("com.example.acme.annual4999", null)).toBe(49.99);
    expect(estimateTrialConversionUsd("com.example.acme.yearly", 14.5)).toBe(14.5);
  });
});

describe("attribution extraction", () => {
  it("detects Meta Ads, Apple Search Ads, cross-app referrals, multi-app users, and optional PostHog links", () => {
    const meta = extractTransactionInsights(
      {
        event: {
          presented_offering_id: "promo_499_2999",
          subscriber_attributes: {
            $mediaSource: { value: "Meta Ads" },
            $campaign: { value: "us_launch_q1" },
            $fbAnonId: { value: "anon_123" },
            $deviceVersion: { value: "iPhone18,1-iOS-Version 19.1 (Build 23A12)" },
          },
        },
      },
      { projects: SAMPLE_PROJECTS },
    );
    expect(meta.source.kind).toBe("meta_ad");
    expect(meta.source.label).toBe("Meta Ad");
    expect(meta.source.detail).toBe("us_launch_q1");
    expect(meta.source.hasMetaCapi).toBe(true);
    expect(meta.source.offeringLabel).toBe("Promo ($4.99 / $29.99)");
    expect(meta.device).toBe("iPhone 17 Pro · iOS 19.1");

    const capiOnly = extractTransactionInsights(
      {
        event: {
          presented_offering_id: "standard_699_4999",
          subscriber_attributes: { $fbAnonId: { value: "anon_456" } },
        },
      },
      { projects: SAMPLE_PROJECTS },
    );
    expect(capiOnly.source.kind).toBe("organic");
    expect(capiOnly.source.hasMetaCapi).toBe(true);

    const cross = extractTransactionInsights(
      {
        event: {
          presented_offering_id: "default",
          subscriber_attributes: {
            cross_app_source: { value: "acme-app" },
            $posthogUserId: { value: "usr_42" },
          },
        },
      },
      {
        projects: SAMPLE_PROJECTS,
        posthogProjectUrl: "https://us.posthog.com/project/12345",
      },
    );
    expect(cross.source.kind).toBe("cross_app");
    expect(cross.source.label).toBe("Cross-App · Acme App");
    expect(cross.posthogUrl).toBe("https://us.posthog.com/project/12345/persons?search=usr_42");

    const multi = extractTransactionInsights(
      { event: {} },
      { projects: SAMPLE_PROJECTS, otherApps: ["Acme App"] },
    );
    expect(multi.source.kind).toBe("cross_app");
    expect(multi.source.label).toBe("Multi-App · Acme App");

    expect(formatOfferingLabel("default")).toBe("Default paywall");
    expect(formatDeviceVersion("iPhone15,3-iOS-Version 18.4 (Build 22E1)")).toBe(
      "iPhone 14 Pro Max · iOS 18.4",
    );
  });
});

describe("metrics & MRR/user trajectory aggregation", () => {
  it("buckets hourly revenue, computes cumulative users, 7d DAU averages, MRR, and portfolio sparklines", () => {
    const nowMs = Date.parse("2026-05-15T18:30:00Z");
    const fromMs = Date.parse("2026-05-15T00:00:00Z");

    const txRows: TxMetricRow[] = [
      {
        event_timestamp_ms: Date.parse("2026-05-15T09:15:00Z"),
        display_type: "One Time",
        price_usd: 19.99,
        net_usd: 16.99,
      },
      {
        event_timestamp_ms: Date.parse("2026-05-15T09:45:00Z"),
        display_type: "Trial",
        price_usd: 0,
        net_usd: 0,
      },
      {
        event_timestamp_ms: Date.parse("2026-05-15T14:20:00Z"),
        display_type: "Trial Converted",
        price_usd: 9.99,
        net_usd: 8.49,
      },
    ];

    const metricsRows: DailyMetricRow[] = [
      {
        date_utc: "2026-05-01",
        project_slug: "acme-app",
        active_users: 100,
        new_users: 50,
        active_subs: 10,
        active_trials: 4,
        mrr_usd: 80,
        updated_at_ms: nowMs - 1000,
      },
      {
        date_utc: "2026-05-14",
        project_slug: "acme-app",
        active_users: 210,
        new_users: 35,
        active_subs: 24,
        active_trials: 9,
        mrr_usd: 195.5,
        updated_at_ms: nowMs - 1000,
      },
      {
        date_utc: "2026-05-14",
        project_slug: "widget-pro",
        active_users: 70,
        new_users: 14,
        active_subs: 8,
        active_trials: 3,
        mrr_usd: 64.5,
        updated_at_ms: nowMs - 1000,
      },
      {
        date_utc: "2026-05-15",
        project_slug: "acme-app",
        active_users: 150,
        new_users: 20,
        active_subs: 25,
        active_trials: 10,
        mrr_usd: 205.5,
        updated_at_ms: nowMs - 500,
      },
    ];

    const chart = buildChartResponse({
      txRows,
      allMetricsRows: metricsRows,
      projects: SAMPLE_PROJECTS,
      projectFilter: "all",
      fromMs,
      toMs: nowMs,
      nowMs,
      tzOffsetMin: 0,
      userWindowParam: "7d",
      liveSyncEnabled: true,
    });

    expect(chart.granularity).toBe("hour");
    expect(chart.points).toHaveLength(24);
    expect(chart.totals.revenueUsd).toBe(29.98);
    expect(chart.totals.netUsd).toBe(25.48);
    expect(chart.totals.salesCount).toBe(2);
    expect(chart.totals.trialsCount).toBe(1);

    // Cumulative total users across all days: 50 + 35 + 14 + 20 = 119
    expect(chart.userSummary.totalUsers).toBe(119);
    expect(chart.userSummary.dauLatestFull).toBe(280);
    expect(chart.userSummary.activeTrialsNow).toBe(13);
    expect(chart.userSummary.activeSubsNow).toBe(33);
    expect(chart.userSummary.mrrUsdNow).toBe(270);

    expect(chart.portfolioByApp).toHaveLength(2);
    expect(chart.portfolioByApp[0].dauSparkline14d).toHaveLength(14);
    expect(chart.portfolioByApp[0].mrrUsd).toBe(205.5);
    expect(chart.portfolioByApp[1].mrrUsd).toBe(64.5);
  });
});
