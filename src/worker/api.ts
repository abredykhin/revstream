import { classifyAttribution, extractTransactionInsights, formatOfferingLabel } from "./attribution";
import { listPasskeySummaries } from "./auth";
import type { Env } from "./env";
import { getRevenueCatApiKey, syncPortfolioMetricsFromRevenueCat } from "./metrics";
import {
  estimateTrialConversionUsd,
  formatProductName,
  resolveProjects,
  type ProjectMeta,
} from "./projects";
import {
  DEFAULT_TELEGRAM_PREFS,
  escapeHtml,
  getPublicDashboardUrl,
  getTelegramChatId,
  getTelegramPrefs,
  isValidTimeZone,
  saveTelegramPrefs,
  sendTelegramMessage,
  type TelegramPreferences,
} from "./telegram";

interface FilterBuild {
  whereSql: string;
  binds: (string | number)[];
}

function buildFilters(
  url: URL,
  projects: readonly ProjectMeta[],
  includeProjectFilter = true,
  boundsOverride?: { fromMs: number; toMs: number },
): FilterBuild {
  const clauses: string[] = [];
  const binds: (string | number)[] = [];

  if (boundsOverride) {
    clauses.push("event_timestamp_ms >= ?");
    binds.push(Math.trunc(boundsOverride.fromMs));
    clauses.push("event_timestamp_ms <= ?");
    binds.push(Math.trunc(boundsOverride.toMs));
  } else {
    const fromParam = url.searchParams.get("from");
    if (fromParam !== null && fromParam !== "") {
      const fromMs = Number(fromParam);
      if (Number.isFinite(fromMs)) {
        clauses.push("event_timestamp_ms >= ?");
        binds.push(Math.trunc(fromMs));
      }
    }

    const toParam = url.searchParams.get("to");
    if (toParam !== null && toParam !== "") {
      const toMs = Number(toParam);
      if (Number.isFinite(toMs)) {
        clauses.push("event_timestamp_ms <= ?");
        binds.push(Math.trunc(toMs));
      }
    }
  }

  if (includeProjectFilter) {
    const project = (url.searchParams.get("project") || "").toLowerCase();
    if (project.startsWith("group:")) {
      const targetGroup = project.slice("group:".length);
      const slugs = projects.filter((p) => p.group === targetGroup).map((p) => p.slug);
      if (slugs.length > 0) {
        clauses.push(`project_slug IN (${slugs.map(() => "?").join(", ")})`);
        binds.push(...slugs);
      } else {
        clauses.push("1 = 0");
      }
    } else if (project && project !== "all") {
      clauses.push("project_slug = ?");
      binds.push(project);
    }
  }

  const type = url.searchParams.get("type");
  if (type && type !== "all") {
    switch (type) {
      case "revenue":
        clauses.push("price_usd != 0");
        break;
      case "lifetime":
        clauses.push("display_type = 'One Time'");
        break;
      case "trial":
        clauses.push("display_type = 'Trial'");
        break;
      case "sub_paid":
        clauses.push("display_type IN ('Purchase', 'Trial Converted', 'Renewal')");
        break;
      case "cancel_refund":
        clauses.push("display_type IN ('Trial Canceled', 'Canceled', 'Refund', 'Billing Issue')");
        break;
      default:
        clauses.push("display_type = ?");
        binds.push(type);
        break;
    }
  }

  const q = (url.searchParams.get("q") || "").trim();
  if (q) {
    const pattern = `%${q}%`;
    clauses.push(
      `(app_user_id LIKE ? OR product_id LIKE ? OR transaction_id LIKE ? OR country_code LIKE ? OR project_name LIKE ? OR display_type LIKE ?)`,
    );
    binds.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  return {
    whereSql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    binds,
  };
}

export async function handleListTransactions(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const projects = resolveProjects(env);
  const limitRaw = Number(url.searchParams.get("limit") || "250");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 2000) : 250;
  const offsetRaw = Number(url.searchParams.get("offset") || "0");
  const offset = Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0;

  const filtered = buildFilters(url, projects, true);
  const crossProject = buildFilters(url, projects, false);

  const listQuery = env.DB
    .prepare(
      `SELECT
        id, project_slug, project_name, project_id, event_type, display_type,
        app_user_id, store, environment, product_id, entitlement_ids, period_type,
        is_trial_conversion, country_code, currency, price_usd, price_local, net_usd,
        cancel_reason, expiration_reason, transaction_id,
        purchased_at_ms, expiration_at_ms, event_timestamp_ms, received_at_ms, telegram_notified,
        json_extract(raw_json, '$.event.presented_offering_id') AS presented_offering_id,
        json_extract(raw_json, '$.event.offer_code') AS offer_code,
        json_extract(raw_json, '$.event.discount_identifier') AS discount_identifier,
        json_extract(raw_json, '$.event.discount_percentage') AS discount_percentage,
        json_extract(raw_json, '$.event.renewal_number') AS renewal_number,
        json_extract(raw_json, '$.event.is_family_share') AS is_family_share,
        COALESCE(
          json_extract(raw_json, '$.event.subscriber_attributes."$mediaSource".value'),
          json_extract(raw_json, '$.event.subscriber_attributes.utm_source.value'),
          json_extract(raw_json, '$.event.subscriber_attributes.acquisition_source.value'),
          json_extract(raw_json, '$.event.subscriber_attributes.source.value'),
          json_extract(raw_json, '$.event.subscriber_attributes.referrer.value')
        ) AS attr_media_source,
        COALESCE(
          json_extract(raw_json, '$.event.subscriber_attributes.cross_app_source.value'),
          json_extract(raw_json, '$.event.subscriber_attributes.referral_source.value'),
          json_extract(raw_json, '$.event.subscriber_attributes.source_app.value')
        ) AS attr_cross_app_source,
        COALESCE(
          json_extract(raw_json, '$.event.subscriber_attributes."$campaign".value'),
          json_extract(raw_json, '$.event.subscriber_attributes.utm_campaign.value'),
          json_extract(raw_json, '$.event.subscriber_attributes.campaign.value')
        ) AS attr_campaign,
        json_extract(raw_json, '$.event.subscriber_attributes."$fbAnonId".value') AS attr_fb_anon_id
       FROM transactions
       ${filtered.whereSql}
       ORDER BY event_timestamp_ms DESC, received_at_ms DESC
       LIMIT ? OFFSET ?`,
    )
    .bind(...filtered.binds, limit, offset);

  const summaryQuery = env.DB
    .prepare(
      `SELECT
        COUNT(*) AS total_count,
        COALESCE(SUM(price_usd), 0) AS gross_usd,
        COALESCE(SUM(net_usd), 0) AS net_usd,
        COALESCE(SUM(CASE WHEN display_type = 'One Time' THEN 1 ELSE 0 END), 0) AS lifetime_count,
        COALESCE(SUM(CASE WHEN display_type = 'One Time' THEN price_usd ELSE 0 END), 0) AS lifetime_usd,
        COALESCE(SUM(CASE WHEN display_type = 'Trial' THEN 1 ELSE 0 END), 0) AS trial_count,
        COALESCE(SUM(CASE WHEN display_type IN ('Purchase', 'Trial Converted', 'Renewal') THEN 1 ELSE 0 END), 0) AS sub_paid_count,
        COALESCE(SUM(CASE WHEN display_type IN ('Purchase', 'Trial Converted', 'Renewal') THEN price_usd ELSE 0 END), 0) AS sub_paid_usd,
        COALESCE(SUM(CASE WHEN display_type IN ('Trial Canceled', 'Canceled') THEN 1 ELSE 0 END), 0) AS cancel_count,
        COALESCE(SUM(CASE WHEN display_type = 'Refund' THEN 1 ELSE 0 END), 0) AS refund_count,
        COALESCE(SUM(CASE WHEN display_type = 'Refund' THEN price_usd ELSE 0 END), 0) AS refund_usd
       FROM transactions
       ${filtered.whereSql}`,
    )
    .bind(...filtered.binds);

  const byProjectQuery = env.DB
    .prepare(
      `SELECT
        project_slug,
        project_name,
        COUNT(*) AS total_count,
        COALESCE(SUM(price_usd), 0) AS gross_usd,
        COALESCE(SUM(CASE WHEN display_type = 'One Time' THEN 1 ELSE 0 END), 0) AS lifetime_count,
        COALESCE(SUM(CASE WHEN display_type = 'Trial' THEN 1 ELSE 0 END), 0) AS trial_count,
        COALESCE(SUM(CASE WHEN display_type IN ('Purchase', 'Trial Converted', 'Renewal') THEN 1 ELSE 0 END), 0) AS sub_paid_count
       FROM transactions
       ${crossProject.whereSql}
       GROUP BY project_slug, project_name
       ORDER BY gross_usd DESC, total_count DESC`,
    )
    .bind(...crossProject.binds);

  const [listRes, summaryRow, byProjectRes] = await Promise.all([
    listQuery.all(),
    summaryQuery.first<{
      total_count: number;
      gross_usd: number;
      net_usd: number;
      lifetime_count: number;
      lifetime_usd: number;
      trial_count: number;
      sub_paid_count: number;
      sub_paid_usd: number;
      cancel_count: number;
      refund_count: number;
      refund_usd: number;
    }>(),
    byProjectQuery.all(),
  ]);

  const nowMs = Date.now();
  let priorSummary: {
    label: string;
    grossUsd: number;
    netUsd: number;
    totalEvents: number;
    lifetimeCount: number;
    trialCount: number;
    subPaidCount: number;
  } | null = null;

  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");
  if (offset === 0 && fromParam !== null && fromParam !== "" && Number.isFinite(Number(fromParam))) {
    const fromMs = Math.trunc(Number(fromParam));
    const hasTo = toParam !== null && toParam !== "" && Number.isFinite(Number(toParam));
    let priorFromMs: number;
    let priorToMs: number;
    let label: string;

    if (hasTo) {
      const toMs = Math.trunc(Number(toParam));
      const spanMs = Math.max(toMs - fromMs + 1, 1);
      priorFromMs = fromMs - spanMs;
      priorToMs = fromMs - 1;
      label =
        spanMs <= 36 * 3_600_000
          ? "vs day before"
          : `vs prior ${Math.max(2, Math.round(spanMs / 86_400_000))}d`;
    } else {
      const elapsedMs = Math.max(nowMs - fromMs, 1);
      if (elapsedMs <= 36 * 3_600_000) {
        priorFromMs = fromMs - 86_400_000;
        priorToMs = nowMs - 86_400_000;
        label = "vs same time yesterday";
      } else {
        const days = Math.max(2, Math.ceil(elapsedMs / 86_400_000));
        priorFromMs = fromMs - days * 86_400_000;
        priorToMs = fromMs - 1;
        label = `vs prior ${days}d`;
      }
    }

    const priorFiltered = buildFilters(url, projects, true, {
      fromMs: priorFromMs,
      toMs: priorToMs,
    });
    const priorRow = await env.DB
      .prepare(
        `SELECT
          COUNT(*) AS total_count,
          COALESCE(SUM(price_usd), 0) AS gross_usd,
          COALESCE(SUM(net_usd), 0) AS net_usd,
          COALESCE(SUM(CASE WHEN display_type = 'One Time' THEN 1 ELSE 0 END), 0) AS lifetime_count,
          COALESCE(SUM(CASE WHEN display_type = 'Trial' THEN 1 ELSE 0 END), 0) AS trial_count,
          COALESCE(SUM(CASE WHEN display_type IN ('Purchase', 'Trial Converted', 'Renewal') THEN 1 ELSE 0 END), 0) AS sub_paid_count
         FROM transactions
         ${priorFiltered.whereSql}`,
      )
      .bind(...priorFiltered.binds)
      .first<{
        total_count: number;
        gross_usd: number;
        net_usd: number;
        lifetime_count: number;
        trial_count: number;
        sub_paid_count: number;
      }>();

    priorSummary = {
      label,
      grossUsd: round2(priorRow?.gross_usd ?? 0),
      netUsd: round2(priorRow?.net_usd ?? 0),
      totalEvents: priorRow?.total_count ?? 0,
      lifetimeCount: priorRow?.lifetime_count ?? 0,
      trialCount: priorRow?.trial_count ?? 0,
      subPaidCount: priorRow?.sub_paid_count ?? 0,
    };
  }

  interface ConvertingTrialItem {
    id: string;
    project_slug: string;
    project_name: string;
    product_id: string | null;
    product_name: string;
    country_code: string | null;
    app_user_id: string;
    store: string | null;
    purchased_at_ms: number;
    expiration_at_ms: number;
    offering_label: string | null;
    estimated_price_usd: number;
  }

  let convertingTrials: ConvertingTrialItem[] = [];
  if (offset === 0) {
    const projParam = (url.searchParams.get("project") || "all").toLowerCase();
    let projClause = "";
    const projBinds: (string | number)[] = [nowMs];
    if (projParam.startsWith("group:")) {
      const targetGroup = projParam.slice("group:".length);
      const slugs = projects.filter((p) => p.group === targetGroup).map((p) => p.slug);
      if (slugs.length > 0) {
        projClause = `AND t.project_slug IN (${slugs.map(() => "?").join(", ")})`;
        projBinds.push(...slugs);
      } else {
        projClause = "AND 1 = 0";
      }
    } else if (projParam !== "all") {
      projClause = "AND t.project_slug = ?";
      projBinds.push(projParam);
    }

    const convRes = await env.DB
      .prepare(
        `SELECT
          t.id, t.project_slug, t.project_name, t.product_id, t.country_code,
          t.app_user_id, t.store, t.purchased_at_ms, t.expiration_at_ms,
          json_extract(t.raw_json, '$.event.presented_offering_id') AS presented_offering_id,
          (
            SELECT AVG(p.price_usd)
            FROM transactions p
            WHERE p.product_id = t.product_id AND p.price_usd > 0
          ) AS avg_paid_usd
         FROM transactions t
         WHERE t.display_type = 'Trial'
           AND t.expiration_at_ms > ?
           ${projClause}
           AND NOT EXISTS (
             SELECT 1 FROM transactions t2
             WHERE t2.project_slug = t.project_slug
               AND (t2.app_user_id = t.app_user_id OR t2.original_app_user_id = t.app_user_id)
               AND t2.event_timestamp_ms >= t.event_timestamp_ms
               AND t2.id != t.id
               AND t2.display_type IN ('Trial Canceled', 'Canceled', 'Expired', 'Refund', 'Trial Converted', 'Purchase', 'Renewal')
           )
         ORDER BY t.expiration_at_ms ASC
         LIMIT 40`,
      )
      .bind(...projBinds)
      .all<{
        id: string;
        project_slug: string;
        project_name: string;
        product_id: string | null;
        country_code: string | null;
        app_user_id: string;
        store: string | null;
        purchased_at_ms: number;
        expiration_at_ms: number;
        presented_offering_id: string | null;
        avg_paid_usd: number | null;
      }>();

    convertingTrials = convRes.results.map((r) => ({
      id: r.id,
      project_slug: r.project_slug,
      project_name: r.project_name,
      product_id: r.product_id,
      product_name: formatProductName(r.product_id, r.project_name, projects),
      country_code: r.country_code,
      app_user_id: r.app_user_id,
      store: r.store,
      purchased_at_ms: r.purchased_at_ms,
      expiration_at_ms: r.expiration_at_ms,
      offering_label: formatOfferingLabel(r.presented_offering_id),
      estimated_price_usd: estimateTrialConversionUsd(r.product_id, r.avg_paid_usd),
    }));
  }

  const enrichedItems = listRes.results.map((row) => {
    const r = row as Record<string, unknown>;
    const source = classifyAttribution({
      mediaSource: typeof r.attr_media_source === "string" ? r.attr_media_source : null,
      campaign: typeof r.attr_campaign === "string" ? r.attr_campaign : null,
      adGroup: null,
      ad: null,
      keyword: null,
      crossAppSource: typeof r.attr_cross_app_source === "string" ? r.attr_cross_app_source : null,
      offerCode: typeof r.offer_code === "string" ? r.offer_code : null,
      discountId: typeof r.discount_identifier === "string" ? r.discount_identifier : null,
      discountPct: typeof r.discount_percentage === "number" ? r.discount_percentage : null,
      offeringId: typeof r.presented_offering_id === "string" ? r.presented_offering_id : null,
      hasMetaCapi: typeof r.attr_fb_anon_id === "string" && r.attr_fb_anon_id.length > 0,
      projects,
    });
    return {
      id: r.id,
      project_slug: r.project_slug,
      project_name: r.project_name,
      project_id: r.project_id,
      event_type: r.event_type,
      display_type: r.display_type,
      app_user_id: r.app_user_id,
      store: r.store,
      environment: r.environment,
      product_id: r.product_id,
      product_name: formatProductName(
        typeof r.product_id === "string" ? r.product_id : null,
        typeof r.project_name === "string" ? r.project_name : undefined,
        projects,
      ),
      period_type: r.period_type,
      is_trial_conversion: r.is_trial_conversion,
      country_code: r.country_code,
      currency: r.currency,
      price_usd: r.price_usd,
      price_local: r.price_local,
      net_usd: r.net_usd,
      cancel_reason: r.cancel_reason,
      expiration_reason: r.expiration_reason,
      transaction_id: r.transaction_id,
      purchased_at_ms: r.purchased_at_ms,
      expiration_at_ms: r.expiration_at_ms,
      event_timestamp_ms: r.event_timestamp_ms,
      received_at_ms: r.received_at_ms,
      telegram_notified: r.telegram_notified,
      renewal_number: typeof r.renewal_number === "number" ? r.renewal_number : null,
      is_family_share: r.is_family_share === 1 || r.is_family_share === true,
      source,
    };
  });

  return Response.json({
    items: enrichedItems,
    totalCount: summaryRow?.total_count ?? 0,
    summary: {
      grossUsd: round2(summaryRow?.gross_usd ?? 0),
      netUsd: round2(summaryRow?.net_usd ?? 0),
      totalEvents: summaryRow?.total_count ?? 0,
      lifetimeCount: summaryRow?.lifetime_count ?? 0,
      lifetimeUsd: round2(summaryRow?.lifetime_usd ?? 0),
      trialCount: summaryRow?.trial_count ?? 0,
      subPaidCount: summaryRow?.sub_paid_count ?? 0,
      subPaidUsd: round2(summaryRow?.sub_paid_usd ?? 0),
      cancelCount: summaryRow?.cancel_count ?? 0,
      refundCount: summaryRow?.refund_count ?? 0,
      refundUsd: round2(summaryRow?.refund_usd ?? 0),
    },
    priorSummary,
    convertingTrials,
    byProject: byProjectRes.results,
    projects,
    serverNowMs: nowMs,
  });
}

export async function handleGetTransaction(id: string, env: Env): Promise<Response> {
  const projects = resolveProjects(env);
  const row = await env.DB
    .prepare("SELECT * FROM transactions WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();

  if (!row) {
    return Response.json({ error: "Transaction not found" }, { status: 404 });
  }

  let raw: unknown = null;
  if (typeof row.raw_json === "string") {
    try {
      raw = JSON.parse(row.raw_json);
    } catch {
      raw = row.raw_json;
    }
  }

  const projectId = String(row.project_id || "");
  const projectSlug = String(row.project_slug || "");
  const appUserId = String(row.app_user_id || "");
  const originalAppUserId =
    typeof row.original_app_user_id === "string" ? row.original_app_user_id : null;
  const revenueCatUrl =
    projectId && appUserId
      ? `https://app.revenuecat.com/projects/${encodeURIComponent(projectId)}/customers/${encodeURIComponent(appUserId)}`
      : null;

  const historyQuery = originalAppUserId
    ? env.DB
        .prepare(
          `SELECT
            id, project_slug, project_name, display_type, product_id,
            price_usd, net_usd, event_timestamp_ms, cancel_reason, expiration_reason
           FROM transactions
           WHERE app_user_id = ? OR original_app_user_id = ? OR app_user_id = ?
           ORDER BY event_timestamp_ms DESC
           LIMIT 20`,
        )
        .bind(appUserId, originalAppUserId, originalAppUserId)
    : env.DB
        .prepare(
          `SELECT
            id, project_slug, project_name, display_type, product_id,
            price_usd, net_usd, event_timestamp_ms, cancel_reason, expiration_reason
           FROM transactions
           WHERE app_user_id = ?
           ORDER BY event_timestamp_ms DESC
           LIMIT 20`,
        )
        .bind(appUserId);

  const historyRes = await historyQuery.all<{
    id: string;
    project_slug: string;
    project_name: string;
    display_type: string;
    product_id: string | null;
    price_usd: number;
    net_usd: number;
    event_timestamp_ms: number;
    cancel_reason: string | null;
    expiration_reason: string | null;
  }>();

  const customerHistory = historyRes.results.map((h) => ({
    ...h,
    product_name: formatProductName(h.product_id, h.project_name, projects),
  }));

  const otherApps = Array.from(
    new Set(
      customerHistory
        .filter((h) => h.project_slug !== projectSlug)
        .map((h) => h.project_name),
    ),
  );

  const customerLtvUsd = round2(
    customerHistory.reduce(
      (acc, h) => acc + (typeof h.price_usd === "number" ? h.price_usd : 0),
      0,
    ),
  );

  const extracted = extractTransactionInsights(raw, {
    projects,
    otherApps,
    posthogProjectUrl: env.POSTHOG_PROJECT_URL,
  });
  const insights = {
    ...extracted,
    taxPct: typeof row.tax_percentage === "number" ? row.tax_percentage : extracted.taxPct,
    commissionPct:
      typeof row.commission_percentage === "number"
        ? row.commission_percentage
        : extracted.commissionPct,
    takehomePct:
      typeof row.takehome_percentage === "number"
        ? row.takehome_percentage
        : extracted.takehomePct,
  };

  return Response.json({
    ...row,
    product_name: formatProductName(
      typeof row.product_id === "string" ? row.product_id : null,
      typeof row.project_name === "string" ? row.project_name : undefined,
      projects,
    ),
    raw_json: undefined,
    raw,
    revenueCatUrl,
    insights,
    customerHistory,
    customerLtvUsd,
    customerEventCount: customerHistory.length,
    otherApps,
  });
}

export async function handleExportCsv(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const projects = resolveProjects(env);
  const filtered = buildFilters(url, projects, true);

  const res = await env.DB
    .prepare(
      `SELECT
        event_timestamp_ms, purchased_at_ms, expiration_at_ms,
        project_name, display_type, event_type, product_id,
        price_usd, net_usd, price_local, currency,
        country_code, store, app_user_id, transaction_id, cancel_reason
       FROM transactions
       ${filtered.whereSql}
       ORDER BY event_timestamp_ms DESC
       LIMIT 10000`,
    )
    .bind(...filtered.binds)
    .all<Record<string, unknown>>();

  const headers = [
    "event_time_iso",
    "purchased_time_iso",
    "expiration_time_iso",
    "project",
    "type",
    "raw_event_type",
    "product_name",
    "product_id",
    "price_usd",
    "net_usd",
    "price_local",
    "currency",
    "country",
    "store",
    "app_user_id",
    "transaction_id",
    "cancel_reason",
  ];

  const lines = [headers.join(",")];
  for (const r of res.results) {
    const vals = [
      toIso(r.event_timestamp_ms),
      toIso(r.purchased_at_ms),
      toIso(r.expiration_at_ms),
      r.project_name,
      r.display_type,
      r.event_type,
      formatProductName(
        typeof r.product_id === "string" ? r.product_id : null,
        typeof r.project_name === "string" ? r.project_name : undefined,
        projects,
      ),
      r.product_id,
      r.price_usd,
      r.net_usd,
      r.price_local,
      r.currency,
      r.country_code,
      r.store,
      r.app_user_id,
      r.transaction_id,
      r.cancel_reason,
    ].map(csvEscape);
    lines.push(vals.join(","));
  }

  const today = new Date().toISOString().slice(0, 10);
  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="revstream-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function handleGetSettings(env: Env): Promise<Response> {
  const [prefs, chatId, passkeys, rcApiKey, latestMetricRow] = await Promise.all([
    getTelegramPrefs(env.DB, env.DEFAULT_TIMEZONE),
    getTelegramChatId(env),
    listPasskeySummaries(env.DB),
    getRevenueCatApiKey(env),
    env.DB.prepare("SELECT MAX(updated_at_ms) AS latest_ms FROM daily_metrics").first<{
      latest_ms: number | null;
    }>(),
  ]);

  const botTokenConfigured = Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_TOKEN.trim());
  const chatIdPreview = chatId
    ? chatId.length > 4
      ? `${chatId.slice(0, 2)}••••${chatId.slice(-2)}`
      : "••••"
    : null;
  const rcPreview = rcApiKey
    ? rcApiKey.length > 10
      ? `${rcApiKey.slice(0, 6)}••••${rcApiKey.slice(-4)}`
      : "••••"
    : null;

  return Response.json({
    revenueCat: {
      apiKeyConfigured: Boolean(rcApiKey),
      apiKeyManagedBySecret: Boolean(env.REVENUECAT_API_KEY && env.REVENUECAT_API_KEY.trim()),
      apiKeyPreview: rcPreview,
      lastSyncedAtMs: latestMetricRow?.latest_ms ?? null,
    },
    telegram: {
      botTokenConfigured,
      chatIdConfigured: Boolean(chatId),
      chatIdPreview,
      chatIdManagedBySecret: Boolean(env.TELEGRAM_CHAT_ID && env.TELEGRAM_CHAT_ID.trim()),
      prefs,
    },
    passkeys,
  });
}

export async function handleUpdateRevenueCatSettings(
  request: Request,
  env: Env,
): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    apiKey?: string;
    clear?: boolean;
  } | null;

  if (!body) {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.clear) {
    await env.DB.prepare("DELETE FROM settings WHERE key = 'revenuecat_api_key'").run();
    return handleGetSettings(env);
  }

  const cleanKey = (body.apiKey || "").trim();
  if (!cleanKey || cleanKey.length < 12) {
    return Response.json(
      { error: "Enter a valid RevenueCat v2 secret API key (starts with sk_)." },
      { status: 400 },
    );
  }

  await env.DB
    .prepare(
      `INSERT INTO settings (key, value, updated_at_ms)
       VALUES ('revenuecat_api_key', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at_ms = excluded.updated_at_ms`,
    )
    .bind(cleanKey, Date.now())
    .run();

  const syncRes = await syncPortfolioMetricsFromRevenueCat(env, 27);
  if (syncRes.syncedProjects === 0) {
    return Response.json(
      {
        error:
          "Key saved, but RevenueCat Charts v2 returned 0 readable projects. Confirm the key has Charts read permission.",
      },
      { status: 400 },
    );
  }

  return handleGetSettings(env);
}

export async function handleSyncRevenueCatNow(env: Env): Promise<Response> {
  const rcApiKey = await getRevenueCatApiKey(env);
  if (!rcApiKey) {
    return Response.json(
      {
        ok: false,
        error: "RevenueCat v2 API key is not configured yet. Paste a read-only Charts key first.",
      },
      { status: 400 },
    );
  }
  const syncRes = await syncPortfolioMetricsFromRevenueCat(env, 27);
  return Response.json({
    ok: true,
    ...syncRes,
    syncedAtMs: Date.now(),
  });
}

export async function handleUpdateTelegramSettings(
  request: Request,
  env: Env,
): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    prefs?: Partial<TelegramPreferences>;
    chatId?: string;
  } | null;

  if (!body) {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const current = await getTelegramPrefs(env.DB, env.DEFAULT_TIMEZONE);
  const nextTz =
    body.prefs?.timezone && isValidTimeZone(body.prefs.timezone)
      ? body.prefs.timezone
      : current.timezone;

  const nextPrefs: TelegramPreferences = {
    enabled: typeof body.prefs?.enabled === "boolean" ? body.prefs.enabled : current.enabled,
    new_trial: typeof body.prefs?.new_trial === "boolean" ? body.prefs.new_trial : current.new_trial,
    lifetime: typeof body.prefs?.lifetime === "boolean" ? body.prefs.lifetime : current.lifetime,
    paid_initial:
      typeof body.prefs?.paid_initial === "boolean" ? body.prefs.paid_initial : current.paid_initial,
    trial_conversion:
      typeof body.prefs?.trial_conversion === "boolean"
        ? body.prefs.trial_conversion
        : current.trial_conversion,
    renewal: typeof body.prefs?.renewal === "boolean" ? body.prefs.renewal : current.renewal,
    cancellation:
      typeof body.prefs?.cancellation === "boolean" ? body.prefs.cancellation : current.cancellation,
    refund: typeof body.prefs?.refund === "boolean" ? body.prefs.refund : current.refund,
    billing_issue:
      typeof body.prefs?.billing_issue === "boolean"
        ? body.prefs.billing_issue
        : current.billing_issue,
    timezone: nextTz || DEFAULT_TELEGRAM_PREFS.timezone,
  };

  await saveTelegramPrefs(env.DB, nextPrefs);

  if (typeof body.chatId === "string" && body.chatId.trim() !== "") {
    const cleanId = body.chatId.trim();
    if (!/^-?\d+$/.test(cleanId)) {
      return Response.json({ error: "Telegram Chat ID must be numeric." }, { status: 400 });
    }
    await env.DB
      .prepare(
        `INSERT INTO settings (key, value, updated_at_ms)
         VALUES ('telegram_chat_id', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at_ms = excluded.updated_at_ms`,
      )
      .bind(cleanId, Date.now())
      .run();
  }

  return handleGetSettings(env);
}

export async function handleDetectTelegramChat(env: Env): Promise<Response> {
  const botToken = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return Response.json(
      { ok: false, error: "TELEGRAM_BOT_TOKEN secret is not configured on this Worker yet." },
      { status: 400 },
    );
  }

  const res = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates?limit=20`);
  if (!res.ok) {
    return Response.json(
      { ok: false, error: `Telegram getUpdates returned HTTP ${res.status}` },
      { status: 502 },
    );
  }

  const data = (await res.json()) as {
    ok?: boolean;
    result?: Array<{
      message?: {
        chat?: { id?: number; username?: string; first_name?: string };
      };
    }>;
  };

  const chats = (data.result || [])
    .map((u) => u.message?.chat)
    .filter(
      (c): c is { id: number; username?: string; first_name?: string } =>
        typeof c?.id === "number",
    );

  if (chats.length === 0) {
    return Response.json(
      {
        ok: false,
        error: "No messages found yet. Open your bot in Telegram, send /start, and click Detect again.",
      },
      { status: 404 },
    );
  }

  const latest = chats[chats.length - 1];
  const chatIdStr = String(latest.id);
  await env.DB
    .prepare(
      `INSERT INTO settings (key, value, updated_at_ms)
       VALUES ('telegram_chat_id', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at_ms = excluded.updated_at_ms`,
    )
    .bind(chatIdStr, Date.now())
    .run();

  return Response.json({
    ok: true,
    chatId: chatIdStr,
    label: latest.username ? `@${latest.username}` : latest.first_name || chatIdStr,
  });
}

export async function handleTestTelegram(env: Env): Promise<Response> {
  const botToken = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return Response.json(
      { ok: false, error: "TELEGRAM_BOT_TOKEN secret is not configured yet." },
      { status: 400 },
    );
  }
  const chatId = await getTelegramChatId(env);
  if (!chatId) {
    return Response.json(
      {
        ok: false,
        error: "Telegram Chat ID is not set yet. Send /start to your bot and click Detect.",
      },
      { status: 400 },
    );
  }

  const dashboardUrl = getPublicDashboardUrl(env);
  const rpName = env.RP_NAME || "RevStream";
  const result = await sendTelegramMessage(
    botToken,
    chatId,
    `✅ <b>${escapeHtml(rpName)}</b>\nTelegram alerts are live for new trials, lifetime purchases, and paid conversions.\n<a href="${escapeHtml(dashboardUrl)}">Open Live Stream</a>`,
  );

  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: 502 });
  }
  return Response.json({ ok: true });
}

export async function handleListChaChingEvents(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const projects = resolveProjects(env);
  const sinceRaw = url.searchParams.get("since");
  const sinceMs = sinceRaw !== null && sinceRaw !== "" ? Number(sinceRaw) : null;
  const scope = (url.searchParams.get("scope") || "paid").toLowerCase();
  const limitRaw = Number(url.searchParams.get("limit") || "25");
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 50)
    : 25;

  const typeFilter =
    scope === "lifetime"
      ? "display_type = 'One Time' AND price_usd > 0"
      : "display_type IN ('One Time', 'Purchase', 'Trial Converted', 'Renewal') AND price_usd > 0";

  // When `since` is omitted, return the current watermark without replaying history.
  if (sinceMs === null || !Number.isFinite(sinceMs) || sinceMs < 0) {
    const latest = await env.DB
      .prepare(
        `SELECT MAX(received_at_ms) AS latest_ms
         FROM transactions
         WHERE ${typeFilter}`,
      )
      .first<{ latest_ms: number | null }>();

    const serverNowMs = Date.now();
    return Response.json({
      items: [],
      cursorMs: latest?.latest_ms ?? serverNowMs,
      serverNowMs,
    });
  }

  interface ChaChingRow {
    id: string;
    project_slug: string;
    project_name: string;
    display_type: string;
    product_id: string | null;
    country_code: string | null;
    currency: string | null;
    price_usd: number;
    price_local: number | null;
    net_usd: number;
    store: string | null;
    event_timestamp_ms: number;
    received_at_ms: number;
  }

  const sinceInt = Math.trunc(sinceMs);
  const res = await env.DB
    .prepare(
      `SELECT
        id, project_slug, project_name, display_type, product_id,
        country_code, currency, price_usd, price_local, net_usd, store,
        event_timestamp_ms, received_at_ms
       FROM transactions
       WHERE received_at_ms > ? AND ${typeFilter}
       ORDER BY received_at_ms ASC
       LIMIT ?`,
    )
    .bind(sinceInt, limit)
    .all<ChaChingRow>();

  const items = res.results.map((r) => ({
    ...r,
    product_name: formatProductName(r.product_id, r.project_name, projects),
  }));

  const lastReceived =
    items.length > 0 && typeof items[items.length - 1].received_at_ms === "number"
      ? items[items.length - 1].received_at_ms
      : sinceInt;

  return Response.json({
    items,
    cursorMs: Math.max(sinceInt, lastReceived),
    serverNowMs: Date.now(),
  });
}

function toIso(ms: unknown): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "";
  return new Date(ms).toISOString();
}

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
