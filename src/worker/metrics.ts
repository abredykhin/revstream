import type { Env } from "./env";
import { matchesProjectFilter, resolveProjects, type ProjectMeta } from "./projects";

export interface ChartPoint {
  key: string; // YYYY-MM-DD or YYYY-MM-DDTHH
  label: string;
  revenueUsd: number;
  netUsd: number;
  salesCount: number;
  trialsCount: number;
  activeUsers: number | null;
  isToday?: boolean;
  isCurrentHour?: boolean;
}

export interface UserTrajectoryPoint {
  date: string;
  label: string;
  activeUsers: number;
  newUsers: number;
  returningUsers: number;
  totalUsers: number;
  activeTrials: number;
  activeSubs: number;
  mrrUsd: number;
  isPartialUtcDay: boolean;
}

export interface UserSummary {
  totalUsers: number;
  newUsersInWindow: number;
  newUsersTodayUtc: number;
  newUsersYesterdayUtc: number;
  newUsers7d: number;
  newUsersPrev7d: number;
  dauTodayUtc: number;
  dauLatestFull: number;
  dauLatestFullLabel: string;
  dauPrevFull: number;
  dau7dAvg: number;
  dauPrev7dAvg: number;
  dauPeak: number;
  dauPeakLabel: string;
  activeTrialsNow: number;
  activeSubsNow: number;
  mrrUsdNow: number;
  windowDays: number;
}

export interface AppPortfolioMetrics {
  slug: string;
  name: string;
  iconUrl?: string;
  accent: string;
  totalUsers: number;
  newUsers7d: number;
  dauLatestFull: number;
  dauTodayUtc: number;
  dau7dAvg: number;
  dauSparkline14d: number[];
  activeTrials: number;
  activeSubs: number;
  mrrUsd: number;
}

export interface ChartResponse {
  granularity: "hour" | "day";
  points: ChartPoint[];
  totals: {
    revenueUsd: number;
    netUsd: number;
    salesCount: number;
    trialsCount: number;
    activeUsersLatest: number;
    activeUsersAvg: number;
  };
  dailyActiveSeries: Array<{ date: string; label: string; activeUsers: number }>;
  userTrajectory: UserTrajectoryPoint[];
  userSummary: UserSummary;
  portfolioByApp: AppPortfolioMetrics[];
  activeUsersSyncedAtMs: number | null;
  activeUsersLiveSyncEnabled: boolean;
}

export interface DailyMetricRow {
  date_utc: string;
  project_slug: string;
  active_users: number;
  new_users: number;
  active_subs: number;
  active_trials: number;
  mrr_usd: number;
  updated_at_ms: number;
}

export interface TxMetricRow {
  event_timestamp_ms: number;
  display_type: string;
  price_usd: number;
  net_usd: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateKeyFromLocalMs(localMs: number): string {
  const d = new Date(localMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function formatHourKeyFromLocalMs(localMs: number): string {
  const d = new Date(localMs);
  return `${formatDateKeyFromLocalMs(localMs)}T${pad2(d.getUTCHours())}`;
}

function shortDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function shortHourLabel(hour: number): string {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

function addUtcDays(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function isPaidSale(displayType: string, priceUsd: number): boolean {
  if (priceUsd > 0) return true;
  return (
    displayType === "One Time" ||
    displayType === "Purchase" ||
    displayType === "Trial Converted" ||
    displayType === "Renewal"
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function getRevenueCatApiKey(env: Env): Promise<string | null> {
  const fromEnv = env.REVENUECAT_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  const row = await env.DB
    .prepare("SELECT value FROM settings WHERE key = 'revenuecat_api_key'")
    .first<{ value: string }>();
  const val = row?.value?.trim();
  return val && val.length > 0 ? val : null;
}

type RcChartName = "customers_active" | "customers_new" | "trials" | "actives" | "mrr";

async function fetchRcChartSeries(
  apiKey: string,
  projectId: string,
  chartName: RcChartName,
  startDate: string,
  endDate: string,
): Promise<Map<string, number> | null> {
  const url =
    `https://api.revenuecat.com/v2/projects/${encodeURIComponent(projectId)}/charts/${chartName}` +
    `?start_date=${startDate}&end_date=${endDate}&resolution=0&realtime=true`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    console.warn(
      JSON.stringify({
        message: "RC chart fetch failed",
        projectId,
        chartName,
        status: res.status,
      }),
    );
    return null;
  }
  const data = (await res.json()) as {
    values?: Array<{ cohort?: number; measure?: number; value?: number }>;
  };
  const map = new Map<string, number>();
  for (const v of data.values || []) {
    if ((v.measure ?? 0) !== 0 || typeof v.cohort !== "number" || typeof v.value !== "number") {
      continue;
    }
    const dateUtc = new Date(v.cohort * 1000).toISOString().slice(0, 10);
    map.set(dateUtc, v.value);
  }
  return map;
}

export async function syncPortfolioMetricsFromRevenueCat(
  env: Env,
  daysBack = 27,
): Promise<{ syncedProjects: number; rowsUpserted: number }> {
  const apiKey = await getRevenueCatApiKey(env);
  if (!apiKey) {
    return { syncedProjects: 0, rowsUpserted: 0 };
  }

  const projects = resolveProjects(env);
  const clampedDays = Math.min(Math.max(Math.trunc(daysBack), 7), 27);
  const now = new Date();
  const endDate = now.toISOString().slice(0, 10);
  const startDate = new Date(now.getTime() - clampedDays * 86_400_000).toISOString().slice(0, 10);
  const updatedAtMs = Date.now();
  let syncedProjects = 0;
  let rowsUpserted = 0;

  for (const proj of projects) {
    try {
      const [activeMap, newMap, trialsMap, subsMap, mrrMap] = await Promise.all([
        fetchRcChartSeries(apiKey, proj.id, "customers_active", startDate, endDate),
        fetchRcChartSeries(apiKey, proj.id, "customers_new", startDate, endDate),
        fetchRcChartSeries(apiKey, proj.id, "trials", startDate, endDate),
        fetchRcChartSeries(apiKey, proj.id, "actives", startDate, endDate),
        fetchRcChartSeries(apiKey, proj.id, "mrr", startDate, endDate),
      ]);

      if (!activeMap && !newMap && !trialsMap && !subsMap && !mrrMap) {
        continue;
      }

      const dateSet = new Set<string>();
      for (const m of [activeMap, newMap, trialsMap, subsMap, mrrMap]) {
        if (!m) continue;
        for (const k of m.keys()) dateSet.add(k);
      }

      const stmts: D1PreparedStatement[] = [];
      for (const dateUtc of Array.from(dateSet).sort()) {
        const au = activeMap?.has(dateUtc) ? Math.round(activeMap.get(dateUtc) ?? 0) : null;
        const nu = newMap?.has(dateUtc) ? Math.round(newMap.get(dateUtc) ?? 0) : null;
        const tr = trialsMap?.has(dateUtc) ? Math.round(trialsMap.get(dateUtc) ?? 0) : null;
        const sb = subsMap?.has(dateUtc) ? Math.round(subsMap.get(dateUtc) ?? 0) : null;
        const mrr = mrrMap?.has(dateUtc) ? round2(mrrMap.get(dateUtc) ?? 0) : null;

        stmts.push(
          env.DB.prepare(
            `INSERT INTO daily_metrics (
               date_utc, project_slug, active_users, new_users, active_subs, active_trials, mrr_usd, updated_at_ms
             ) VALUES (?, ?, COALESCE(?, 0), COALESCE(?, 0), COALESCE(?, 0), COALESCE(?, 0), COALESCE(?, 0), ?)
             ON CONFLICT(date_utc, project_slug) DO UPDATE SET
               active_users = COALESCE(?, daily_metrics.active_users),
               new_users = COALESCE(?, daily_metrics.new_users),
               active_subs = COALESCE(?, daily_metrics.active_subs),
               active_trials = COALESCE(?, daily_metrics.active_trials),
               mrr_usd = COALESCE(?, daily_metrics.mrr_usd),
               updated_at_ms = excluded.updated_at_ms`,
          ).bind(
            dateUtc,
            proj.slug,
            au,
            nu,
            sb,
            tr,
            mrr,
            updatedAtMs,
            au,
            nu,
            sb,
            tr,
            mrr,
          ),
        );
      }

      if (stmts.length > 0) {
        await env.DB.batch(stmts);
        rowsUpserted += stmts.length;
      }
      syncedProjects += 1;
    } catch (err) {
      console.error(
        JSON.stringify({
          message: "RC portfolio metrics sync error",
          project: proj.slug,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  return { syncedProjects, rowsUpserted };
}

export function buildChartResponse(input: {
  txRows: readonly TxMetricRow[];
  allMetricsRows: readonly DailyMetricRow[];
  projects: readonly ProjectMeta[];
  projectFilter: string;
  fromMs: number | null;
  toMs: number;
  nowMs: number;
  tzOffsetMin: number;
  userWindowParam: string;
  liveSyncEnabled: boolean;
}): ChartResponse {
  const {
    txRows,
    allMetricsRows,
    projects,
    projectFilter,
    toMs,
    nowMs,
    tzOffsetMin,
    userWindowParam,
    liveSyncEnabled,
  } = input;

  const tzOffsetMs = Number.isFinite(tzOffsetMin) ? tzOffsetMin * 60_000 : 0;

  const latestSyncMs = allMetricsRows.reduce<number | null>(
    (max, r) => (max === null || r.updated_at_ms > max ? r.updated_at_ms : max),
    null,
  );

  interface AggDay {
    activeUsers: number;
    newUsers: number;
    activeSubs: number;
    activeTrials: number;
    mrrUsd: number;
  }

  const filteredByDate = new Map<string, AggDay>();
  const perAppByDate = new Map<string, Map<string, DailyMetricRow>>();
  const latestStockByApp = new Map<string, { subs: number; trials: number; mrr: number }>();
  const totalNewByApp = new Map<string, number>();

  for (const p of projects) {
    perAppByDate.set(p.slug, new Map());
    latestStockByApp.set(p.slug, { subs: 0, trials: 0, mrr: 0 });
    totalNewByApp.set(p.slug, 0);
  }

  for (const r of allMetricsRows) {
    let appMap = perAppByDate.get(r.project_slug);
    if (!appMap) {
      appMap = new Map();
      perAppByDate.set(r.project_slug, appMap);
    }
    appMap.set(r.date_utc, r);
    latestStockByApp.set(r.project_slug, {
      subs: r.active_subs ?? 0,
      trials: r.active_trials ?? 0,
      mrr: r.mrr_usd ?? 0,
    });
    totalNewByApp.set(r.project_slug, (totalNewByApp.get(r.project_slug) ?? 0) + (r.new_users ?? 0));

    if (!matchesProjectFilter(r.project_slug, projectFilter, projects)) continue;
    let agg = filteredByDate.get(r.date_utc);
    if (!agg) {
      agg = { activeUsers: 0, newUsers: 0, activeSubs: 0, activeTrials: 0, mrrUsd: 0 };
      filteredByDate.set(r.date_utc, agg);
    }
    agg.activeUsers += r.active_users ?? 0;
    agg.newUsers += r.new_users ?? 0;
    agg.activeSubs += r.active_subs ?? 0;
    agg.activeTrials += r.active_trials ?? 0;
    agg.mrrUsd = round2(agg.mrrUsd + (r.mrr_usd ?? 0));
  }

  const todayUtcKey = new Date(nowMs).toISOString().slice(0, 10);
  const yesterdayUtcKey = addUtcDays(todayUtcKey, -1);
  const dayBeforeUtcKey = addUtcDays(todayUtcKey, -2);

  const filteredDates = Array.from(filteredByDate.keys()).sort();
  const earliestActiveMetricDate =
    filteredDates.find((d) => {
      const a = filteredByDate.get(d);
      return Boolean(a && a.activeUsers > 0);
    }) ??
    filteredDates[0] ??
    addUtcDays(todayUtcKey, -13);

  let fromMs = input.fromMs;
  if (fromMs === null) {
    const earliestTx = txRows.length > 0 ? txRows[0].event_timestamp_ms : nowMs - 13 * 86_400_000;
    const earliestMetricMs = Date.parse(`${earliestActiveMetricDate}T00:00:00Z`);
    fromMs = Math.min(earliestTx, earliestMetricMs);
    if (nowMs - fromMs > 90 * 86_400_000) {
      fromMs = nowMs - 90 * 86_400_000;
    }
  }

  const spanMs = Math.max(toMs - fromMs, 1);
  const granularity: "hour" | "day" = spanMs <= 36 * 3_600_000 ? "hour" : "day";

  const points: ChartPoint[] = [];
  const bucketMap = new Map<string, ChartPoint>();
  const nowLocalMs = nowMs - tzOffsetMs;
  const todayDateKey = formatDateKeyFromLocalMs(nowLocalMs);
  const currentHourKey = formatHourKeyFromLocalMs(nowLocalMs);

  if (granularity === "hour") {
    const localStartMs = fromMs - tzOffsetMs;
    const baseDate = new Date(localStartMs);
    const dayStartLocal = Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate(),
      0,
      0,
      0,
    );
    const dateKey = formatDateKeyFromLocalMs(dayStartLocal);
    const dayActive = filteredByDate.get(dateKey)?.activeUsers ?? null;

    for (let h = 0; h < 24; h++) {
      const hMs = dayStartLocal + h * 3_600_000;
      const key = formatHourKeyFromLocalMs(hMs);
      const pt: ChartPoint = {
        key,
        label: shortHourLabel(h),
        revenueUsd: 0,
        netUsd: 0,
        salesCount: 0,
        trialsCount: 0,
        activeUsers: dayActive,
        isToday: dateKey === todayDateKey,
        isCurrentHour: key === currentHourKey,
      };
      points.push(pt);
      bucketMap.set(key, pt);
    }

    for (const tx of txRows) {
      const key = formatHourKeyFromLocalMs(tx.event_timestamp_ms - tzOffsetMs);
      const pt = bucketMap.get(key);
      if (!pt) continue;
      pt.revenueUsd = round2(pt.revenueUsd + tx.price_usd);
      pt.netUsd = round2(pt.netUsd + tx.net_usd);
      if (isPaidSale(tx.display_type, tx.price_usd)) pt.salesCount += 1;
      if (tx.display_type === "Trial") pt.trialsCount += 1;
    }
  } else {
    const startLocal = fromMs - tzOffsetMs;
    const endLocal = toMs - tzOffsetMs;
    const sDate = new Date(startLocal);
    const eDate = new Date(endLocal);
    const startDay = Date.UTC(sDate.getUTCFullYear(), sDate.getUTCMonth(), sDate.getUTCDate());
    const endDay = Date.UTC(eDate.getUTCFullYear(), eDate.getUTCMonth(), eDate.getUTCDate());

    for (let dMs = startDay; dMs <= endDay; dMs += 86_400_000) {
      const key = formatDateKeyFromLocalMs(dMs);
      const pt: ChartPoint = {
        key,
        label: shortDateLabel(key),
        revenueUsd: 0,
        netUsd: 0,
        salesCount: 0,
        trialsCount: 0,
        activeUsers: filteredByDate.has(key) ? (filteredByDate.get(key)?.activeUsers ?? 0) : null,
        isToday: key === todayDateKey,
      };
      points.push(pt);
      bucketMap.set(key, pt);
    }

    for (const tx of txRows) {
      const key = formatDateKeyFromLocalMs(tx.event_timestamp_ms - tzOffsetMs);
      const pt = bucketMap.get(key);
      if (!pt) continue;
      pt.revenueUsd = round2(pt.revenueUsd + tx.price_usd);
      pt.netUsd = round2(pt.netUsd + tx.net_usd);
      if (isPaidSale(tx.display_type, tx.price_usd)) pt.salesCount += 1;
      if (tx.display_type === "Trial") pt.trialsCount += 1;
    }
  }

  let userStartKey: string;
  const userEndKey = todayUtcKey;
  if (userWindowParam === "7d") {
    userStartKey = addUtcDays(todayUtcKey, -6);
  } else if (userWindowParam === "14d") {
    userStartKey = addUtcDays(todayUtcKey, -13);
  } else if (userWindowParam === "30d") {
    userStartKey = addUtcDays(todayUtcKey, -29);
  } else if (userWindowParam === "all") {
    const minCap = addUtcDays(todayUtcKey, -59);
    userStartKey = earliestActiveMetricDate < minCap ? minCap : earliestActiveMetricDate;
    if (userStartKey > addUtcDays(todayUtcKey, -6)) {
      userStartKey = addUtcDays(todayUtcKey, -6);
    }
  } else {
    if (granularity === "day") {
      const rangeDays = Math.max(7, Math.min(60, Math.round(spanMs / 86_400_000) + 1));
      userStartKey = addUtcDays(todayUtcKey, -(rangeDays - 1));
    } else {
      userStartKey = addUtcDays(todayUtcKey, -13);
    }
  }

  let runningTotalUsers = 0;
  let lastKnownTrials = 0;
  let lastKnownSubs = 0;
  let lastKnownMrr = 0;
  for (const d of filteredDates) {
    if (d < userStartKey) {
      const a = filteredByDate.get(d)!;
      runningTotalUsers += a.newUsers;
      lastKnownTrials = a.activeTrials;
      lastKnownSubs = a.activeSubs;
      lastKnownMrr = a.mrrUsd;
    }
  }

  const userTrajectory: UserTrajectoryPoint[] = [];
  let newUsersInWindow = 0;
  for (let cur = userStartKey; cur <= userEndKey; cur = addUtcDays(cur, 1)) {
    const a = filteredByDate.get(cur);
    const activeUsers = a?.activeUsers ?? 0;
    const newUsers = a?.newUsers ?? 0;
    const returningUsers = Math.max(0, activeUsers - newUsers);
    runningTotalUsers += newUsers;
    newUsersInWindow += newUsers;

    if (a) {
      lastKnownTrials = a.activeTrials;
      lastKnownSubs = a.activeSubs;
      lastKnownMrr = a.mrrUsd;
    }

    userTrajectory.push({
      date: cur,
      label: shortDateLabel(cur),
      activeUsers,
      newUsers,
      returningUsers,
      totalUsers: runningTotalUsers,
      activeTrials: lastKnownTrials,
      activeSubs: lastKnownSubs,
      mrrUsd: lastKnownMrr,
      isPartialUtcDay: cur === todayUtcKey,
    });
  }

  let newUsers7d = 0;
  let newUsersPrev7d = 0;
  let dauSum7d = 0;
  let dauSumPrev7d = 0;
  for (let offset = 1; offset <= 7; offset++) {
    const d1 = filteredByDate.get(addUtcDays(todayUtcKey, -offset));
    const d2 = filteredByDate.get(addUtcDays(todayUtcKey, -(offset + 7)));
    newUsers7d += d1?.newUsers ?? 0;
    dauSum7d += d1?.activeUsers ?? 0;
    newUsersPrev7d += d2?.newUsers ?? 0;
    dauSumPrev7d += d2?.activeUsers ?? 0;
  }

  let dauPeak = 0;
  let dauPeakLabel = shortDateLabel(yesterdayUtcKey);
  for (const pt of userTrajectory) {
    if (pt.activeUsers > dauPeak) {
      dauPeak = pt.activeUsers;
      dauPeakLabel = pt.isPartialUtcDay ? "Today" : pt.label;
    }
  }

  let activeTrialsNow = 0;
  let activeSubsNow = 0;
  let mrrUsdNow = 0;
  for (const p of projects) {
    if (!matchesProjectFilter(p.slug, projectFilter, projects)) continue;
    const st = latestStockByApp.get(p.slug);
    if (st) {
      activeTrialsNow += st.trials;
      activeSubsNow += st.subs;
      mrrUsdNow = round2(mrrUsdNow + st.mrr);
    }
  }

  const todayAgg = filteredByDate.get(todayUtcKey);
  const yestAgg = filteredByDate.get(yesterdayUtcKey);
  const prevAgg = filteredByDate.get(dayBeforeUtcKey);

  const userSummary: UserSummary = {
    totalUsers: runningTotalUsers,
    newUsersInWindow,
    newUsersTodayUtc: todayAgg?.newUsers ?? 0,
    newUsersYesterdayUtc: yestAgg?.newUsers ?? 0,
    newUsers7d,
    newUsersPrev7d,
    dauTodayUtc: todayAgg?.activeUsers ?? 0,
    dauLatestFull: yestAgg?.activeUsers ?? 0,
    dauLatestFullLabel: shortDateLabel(yesterdayUtcKey),
    dauPrevFull: prevAgg?.activeUsers ?? 0,
    dau7dAvg: Math.round(dauSum7d / 7),
    dauPrev7dAvg: Math.round(dauSumPrev7d / 7),
    dauPeak,
    dauPeakLabel,
    activeTrialsNow,
    activeSubsNow,
    mrrUsdNow,
    windowDays: userTrajectory.length,
  };

  const portfolioByApp: AppPortfolioMetrics[] = projects.map((p) => {
    const appMap = perAppByDate.get(p.slug);
    const sparkline: number[] = [];
    let appNew7d = 0;
    let appDauSum7d = 0;
    for (let offset = 14; offset >= 1; offset--) {
      const dKey = addUtcDays(todayUtcKey, -offset);
      const row = appMap?.get(dKey);
      const au = row?.active_users ?? 0;
      sparkline.push(au);
      if (offset <= 7) {
        appNew7d += row?.new_users ?? 0;
        appDauSum7d += au;
      }
    }
    const st = latestStockByApp.get(p.slug) ?? { subs: 0, trials: 0, mrr: 0 };
    return {
      slug: p.slug,
      name: p.name,
      iconUrl: p.iconUrl,
      accent: p.accent,
      totalUsers: totalNewByApp.get(p.slug) ?? 0,
      newUsers7d: appNew7d,
      dauLatestFull: appMap?.get(yesterdayUtcKey)?.active_users ?? 0,
      dauTodayUtc: appMap?.get(todayUtcKey)?.active_users ?? 0,
      dau7dAvg: Math.round(appDauSum7d / 7),
      dauSparkline14d: sparkline,
      activeTrials: st.trials,
      activeSubs: st.subs,
      mrrUsd: round2(st.mrr),
    };
  });

  const dailyActiveSeries = userTrajectory
    .filter((u) => !u.isPartialUtcDay || u.activeUsers > 0)
    .slice(-14)
    .map((u) => ({
      date: u.date,
      label: u.label,
      activeUsers: u.activeUsers,
    }));

  const totalRev = round2(points.reduce((acc, p) => acc + p.revenueUsd, 0));
  const totalNet = round2(points.reduce((acc, p) => acc + p.netUsd, 0));
  const totalSales = points.reduce((acc, p) => acc + p.salesCount, 0);
  const totalTrials = points.reduce((acc, p) => acc + p.trialsCount, 0);

  const activeLatest =
    userSummary.dauLatestFull > 0 ? userSummary.dauLatestFull : userSummary.dauTodayUtc;
  const activeAvg = userSummary.dau7dAvg > 0 ? userSummary.dau7dAvg : activeLatest;

  return {
    granularity,
    points,
    totals: {
      revenueUsd: totalRev,
      netUsd: totalNet,
      salesCount: totalSales,
      trialsCount: totalTrials,
      activeUsersLatest: activeLatest,
      activeUsersAvg: activeAvg,
    },
    dailyActiveSeries,
    userTrajectory,
    userSummary,
    portfolioByApp,
    activeUsersSyncedAtMs: latestSyncMs,
    activeUsersLiveSyncEnabled: liveSyncEnabled,
  };
}

export async function handleGetChart(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  const nowMs = Date.now();
  const tzOffsetMinRaw = Number(url.searchParams.get("tzOffsetMin") || "0");
  const tzOffsetMin = Number.isFinite(tzOffsetMinRaw) ? tzOffsetMinRaw : 0;

  const projects = resolveProjects(env);
  const project = (url.searchParams.get("project") || "all").toLowerCase();
  const type = url.searchParams.get("type") || "all";
  const q = (url.searchParams.get("q") || "").trim();
  const userWindowParam = (url.searchParams.get("userWindow") || "auto").toLowerCase();

  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");

  const fromMs =
    fromParam && Number.isFinite(Number(fromParam)) ? Math.trunc(Number(fromParam)) : null;
  const toMs = toParam && Number.isFinite(Number(toParam)) ? Math.trunc(Number(toParam)) : nowMs;

  const clauses: string[] = [];
  const binds: (string | number)[] = [];
  if (fromMs !== null) {
    clauses.push("event_timestamp_ms >= ?");
    binds.push(fromMs);
  }
  if (toParam && Number.isFinite(Number(toParam))) {
    clauses.push("event_timestamp_ms <= ?");
    binds.push(toMs);
  }
  if (project.startsWith("group:")) {
    const targetGroup = project.slice("group:".length);
    const matchingSlugs = projects.filter((p) => p.group === targetGroup).map((p) => p.slug);
    if (matchingSlugs.length > 0) {
      clauses.push(`project_slug IN (${matchingSlugs.map(() => "?").join(", ")})`);
      binds.push(...matchingSlugs);
    } else {
      clauses.push("1 = 0");
    }
  } else if (project !== "all") {
    clauses.push("project_slug = ?");
    binds.push(project);
  }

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
  if (q) {
    const pattern = `%${q}%`;
    clauses.push(
      `(app_user_id LIKE ? OR product_id LIKE ? OR transaction_id LIKE ? OR country_code LIKE ? OR project_name LIKE ? OR display_type LIKE ?)`,
    );
    binds.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  const txQuery = env.DB
    .prepare(
      `SELECT event_timestamp_ms, display_type, price_usd, net_usd
       FROM transactions
       ${whereSql}
       ORDER BY event_timestamp_ms ASC`,
    )
    .bind(...binds);

  const allMetricsQuery = env.DB.prepare(
    `SELECT date_utc, project_slug, active_users, new_users, active_subs, active_trials, mrr_usd, updated_at_ms
     FROM daily_metrics
     ORDER BY date_utc ASC`,
  );

  const [txRes, allMetricsRes, rcApiKey] = await Promise.all([
    txQuery.all<TxMetricRow>(),
    allMetricsQuery.all<DailyMetricRow>(),
    getRevenueCatApiKey(env),
  ]);

  const response = buildChartResponse({
    txRows: txRes.results,
    allMetricsRows: allMetricsRes.results,
    projects,
    projectFilter: project,
    fromMs,
    toMs,
    nowMs,
    tzOffsetMin,
    userWindowParam,
    liveSyncEnabled: Boolean(rcApiKey),
  });

  if (
    rcApiKey &&
    (response.activeUsersSyncedAtMs === null || nowMs - response.activeUsersSyncedAtMs > 15 * 60_000)
  ) {
    ctx.waitUntil(syncPortfolioMetricsFromRevenueCat(env, 27));
  }

  return Response.json(response);
}
