import "webauthn-polyfills";

interface ProjectMeta {
  slug: string;
  id: string;
  name: string;
  iconUrl?: string;
  accent: string;
  group?: string;
}

type SourceKind =
  | "cross_app"
  | "meta_ad"
  | "apple_ads"
  | "campaign"
  | "promo"
  | "organic";

interface AttributionSummary {
  kind: SourceKind;
  label: string;
  detail: string | null;
  hasMetaCapi: boolean;
  offeringId: string | null;
  offeringLabel: string | null;
  offerCode: string | null;
  discountId: string | null;
  discountPct: number | null;
}

interface TransactionInsights {
  source: AttributionSummary;
  device: string | null;
  renewalNumber: number | null;
  isFamilyShare: boolean;
  attStatus: string | null;
  posthogUserId: string | null;
  posthogUrl: string | null;
  taxPct: number | null;
  commissionPct: number | null;
  takehomePct: number | null;
}

interface CustomerHistoryItem {
  id: string;
  project_slug: string;
  project_name: string;
  display_type: string;
  product_id: string | null;
  product_name: string;
  price_usd: number;
  net_usd: number;
  event_timestamp_ms: number;
  cancel_reason: string | null;
  expiration_reason: string | null;
}

interface TransactionItem {
  id: string;
  project_slug: string;
  project_name: string;
  project_id: string;
  event_type: string;
  display_type: string;
  app_user_id: string;
  store: string | null;
  environment: string;
  product_id: string | null;
  product_name?: string;
  period_type: string | null;
  is_trial_conversion: number;
  country_code: string | null;
  currency: string | null;
  price_usd: number;
  price_local: number | null;
  net_usd: number;
  cancel_reason: string | null;
  expiration_reason: string | null;
  transaction_id: string | null;
  purchased_at_ms: number;
  expiration_at_ms: number | null;
  event_timestamp_ms: number;
  received_at_ms: number;
  telegram_notified: number;
  renewal_number?: number | null;
  is_family_share?: boolean;
  source?: AttributionSummary;
}

interface TransactionDetailResponse extends TransactionItem {
  raw?: unknown;
  revenueCatUrl?: string | null;
  insights?: TransactionInsights;
  customerHistory?: CustomerHistoryItem[];
  customerLtvUsd?: number;
  customerEventCount?: number;
  otherApps?: string[];
}

interface Summary {
  grossUsd: number;
  netUsd: number;
  totalEvents: number;
  lifetimeCount: number;
  lifetimeUsd: number;
  trialCount: number;
  subPaidCount: number;
  subPaidUsd: number;
  cancelCount: number;
  refundCount: number;
  refundUsd: number;
}

interface PriorSummary {
  label: string;
  grossUsd: number;
  netUsd: number;
  totalEvents: number;
  lifetimeCount: number;
  trialCount: number;
  subPaidCount: number;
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

interface ProjectStat {
  project_slug: string;
  project_name: string;
  total_count: number;
  gross_usd: number;
  lifetime_count: number;
  trial_count: number;
  sub_paid_count: number;
}

interface TransactionsResponse {
  items: TransactionItem[];
  totalCount: number;
  summary: Summary;
  priorSummary?: PriorSummary | null;
  convertingTrials?: ConvertingTrialItem[];
  byProject: ProjectStat[];
  projects: ProjectMeta[];
  serverNowMs: number;
}

interface AuthStatus {
  authenticated: boolean;
  hasPasskeys: boolean;
  passkeyCount: number;
  rpId: string;
}

interface SettingsResponse {
  revenueCat?: {
    apiKeyConfigured: boolean;
    apiKeyManagedBySecret: boolean;
    apiKeyPreview: string | null;
    lastSyncedAtMs: number | null;
  };
  telegram?: {
    botTokenConfigured: boolean;
    chatIdConfigured: boolean;
    chatIdPreview: string | null;
    chatIdManagedBySecret: boolean;
    prefs: {
      enabled: boolean;
      new_trial: boolean;
      lifetime: boolean;
      paid_initial: boolean;
      trial_conversion: boolean;
      renewal: boolean;
      cancellation: boolean;
      refund: boolean;
      billing_issue: boolean;
      timezone: string;
    };
  };
  passkeys: Array<{
    id: string;
    name: string;
    deviceType: string;
    backedUp: boolean;
    createdAtMs: number;
    lastUsedAtMs: number | null;
  }>;
}

interface ChartPoint {
  key: string;
  label: string;
  revenueUsd: number;
  netUsd?: number;
  salesCount: number;
  trialsCount: number;
  activeUsers: number | null;
  isToday?: boolean;
  isCurrentHour?: boolean;
}

interface UserTrajectoryPoint {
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

interface UserSummary {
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

interface AppPortfolioMetrics {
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

interface ChartResponse {
  granularity: "hour" | "day";
  points: ChartPoint[];
  totals: {
    revenueUsd: number;
    netUsd?: number;
    salesCount: number;
    trialsCount: number;
    activeUsersLatest: number;
    activeUsersAvg: number;
  };
  dailyActiveSeries: Array<{ date: string; label: string; activeUsers: number }>;
  userTrajectory?: UserTrajectoryPoint[];
  userSummary?: UserSummary;
  portfolioByApp?: AppPortfolioMetrics[];
  activeUsersSyncedAtMs: number | null;
  activeUsersLiveSyncEnabled: boolean;
}

type DateRangeKey = "today" | "yesterday" | "7d" | "30d" | "all" | "custom";
type UserWindowKey = "auto" | "7d" | "14d" | "30d" | "all";
type SortCol = "time" | "amount" | "app" | "type";
type SortDir = "ascending" | "descending";
type InsightTab = "transactions" | "portfolio" | "converting";

const VALID_RANGES = new Set<DateRangeKey>(["today", "yesterday", "7d", "30d", "all", "custom"]);
const VALID_USER_WINDOWS = new Set<UserWindowKey>(["auto", "7d", "14d", "30d", "all"]);

const state = {
  range: "today" as DateRangeKey,
  project: "all",
  type: "all",
  q: "",
  limit: 250,
  offset: 0,
  unmaskIds: false,
  autoRefresh: true,
  items: [] as TransactionItem[],
  totalCount: 0,
  lastSummary: null as Summary | null,
  lastPriorSummary: null as PriorSummary | null,
  convertingTrials: [] as ConvertingTrialItem[],
  byProject: [] as ProjectStat[],
  projectsBySlug: new Map<string, ProjectMeta>(),
  seenIds: new Set<string>(),
  initialLoaded: false,
  pollTimer: null as number | null,
  searchTimer: null as number | null,
  conditionalAbort: null as AbortController | null,
  fetchSeq: 0,
  chartData: null as ChartResponse | null,
  overviewSig: "",
  userWindow: "auto" as UserWindowKey,
  insightTab: "transactions" as InsightTab,
  sortCol: "time" as SortCol,
  sortDir: "descending" as SortDir,
};

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

let regionNames: Intl.DisplayNames | null = null;
try {
  regionNames = new Intl.DisplayNames(["en"], { type: "region" });
} catch {
  regionNames = null;
}

function setTextIfChanged(el: Node | null | undefined, next: string) {
  if (el && el.textContent !== next) {
    el.textContent = next;
  }
}

function restoreStateFromUrl() {
  const url = new URL(window.location.href);
  const r = url.searchParams.get("range") as DateRangeKey | null;
  if (r && VALID_RANGES.has(r) && r !== "custom") {
    state.range = r;
  }
  const app = url.searchParams.get("app");
  if (app && app.trim()) {
    state.project = app.trim().toLowerCase();
  }
  const type = url.searchParams.get("type");
  if (type && type.trim()) {
    state.type = type.trim();
  }
  const uwin = url.searchParams.get("uwin") as UserWindowKey | null;
  if (uwin && VALID_USER_WINDOWS.has(uwin)) {
    state.userWindow = uwin;
  }
}

function syncStateToUrl() {
  const url = new URL(window.location.href);
  if (state.range !== "today" && state.range !== "custom") url.searchParams.set("range", state.range);
  else url.searchParams.delete("range");

  if (state.project !== "all") url.searchParams.set("app", state.project);
  else url.searchParams.delete("app");

  if (state.type !== "all") url.searchParams.set("type", state.type);
  else url.searchParams.delete("type");

  if (state.userWindow !== "auto") url.searchParams.set("uwin", state.userWindow);
  else url.searchParams.delete("uwin");

  const next = url.pathname + (url.search ? url.search : "");
  if (next !== window.location.pathname + window.location.search) {
    window.history.replaceState({}, "", next);
  }
}

// WebAuthn Signal API typing (progressive enhancement)
type SignalUnknownFn = (opts: { rpId: string; credentialId: string }) => Promise<void>;
function getSignalUnknownCredential(): SignalUnknownFn | undefined {
  const pkc = PublicKeyCredential as unknown as {
    signalUnknownCredential?: SignalUnknownFn;
  };
  return typeof pkc.signalUnknownCredential === "function"
    ? pkc.signalUnknownCredential.bind(PublicKeyCredential)
    : undefined;
}

async function getPasskeyCapabilities(): Promise<{
  platform: boolean;
  conditional: boolean;
}> {
  if (typeof PublicKeyCredential === "undefined") {
    return { platform: false, conditional: false };
  }
  try {
    const pkc = PublicKeyCredential as unknown as {
      getClientCapabilities?: () => Promise<Record<string, boolean>>;
    };
    if (typeof pkc.getClientCapabilities === "function") {
      const caps = await pkc.getClientCapabilities();
      return {
        platform: caps.passkeyPlatformAuthenticator !== false,
        conditional: caps.conditionalGet === true,
      };
    }
  } catch {
    // Fallback below
  }
  return { platform: true, conditional: false };
}

function showView(view: "loading" | "setup" | "login" | "app") {
  $("loading-view").hidden = view !== "loading";
  $("setup-view").hidden = view !== "setup";
  $("login-view").hidden = view !== "login";
  $("app-view").hidden = view !== "app";
}

let toastTimer: number | null = null;
function showToast(msg: string) {
  const toast = $("toast");
  toast.textContent = msg;
  toast.hidden = false;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 3000);
}

function showError(id: string, msg: string | null) {
  const el = $(id);
  if (!msg) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.textContent = msg;
  el.hidden = false;
}

// ---------- Passkey Registration ----------
async function registerPasskey(opts: {
  setupToken?: string;
  deviceName?: string;
  promotion?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  if (typeof PublicKeyCredential === "undefined") {
    return { ok: false, error: "This browser does not support passkeys." };
  }

  const optRes = await fetch("/api/auth/register/options", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      setupToken: opts.setupToken,
      promotion: opts.promotion ?? false,
    }),
  });
  const optData = (await optRes.json().catch(() => ({}))) as PublicKeyCredentialCreationOptionsJSON & {
    error?: string;
  };
  if (!optRes.ok) {
    return { ok: false, error: optData.error || "Could not start passkey setup." };
  }

  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(optData);
  let credential: Credential | null;
  try {
    credential = await navigator.credentials.create({ publicKey });
  } catch (err) {
    const e = err as DOMException;
    if (e.name === "InvalidStateError") {
      return { ok: false, error: "A passkey for this device is already registered." };
    }
    if (e.name === "NotAllowedError" || e.name === "AbortError") {
      return { ok: false, error: "Passkey prompt cancelled." };
    }
    if (e.name === "SecurityError") {
      return { ok: false, error: "Origin/RP ID mismatch. Open this page over HTTPS." };
    }
    return { ok: false, error: e.message || "Passkey creation failed." };
  }

  if (!credential) {
    return { ok: false, error: "No passkey returned by authenticator." };
  }

  const encoded = (credential as PublicKeyCredential).toJSON();
  const signalUnknown = getSignalUnknownCredential();
  const serverRpId = publicKey.rp.id;

  try {
    const verifyRes = await fetch("/api/auth/register/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credential: encoded,
        name: opts.deviceName,
        setupToken: opts.setupToken,
      }),
    });
    const verifyData = (await verifyRes.json().catch(() => ({}))) as { error?: string };
    if (!verifyRes.ok) {
      if (signalUnknown && serverRpId && encoded.id) {
        await signalUnknown({ rpId: serverRpId, credentialId: encoded.id }).catch(() => {});
      }
      return { ok: false, error: verifyData.error || "Server could not verify passkey." };
    }
    return { ok: true };
  } catch {
    if (signalUnknown && serverRpId && encoded.id) {
      await signalUnknown({ rpId: serverRpId, credentialId: encoded.id }).catch(() => {});
    }
    return { ok: false, error: "Network error during passkey verification." };
  }
}

// ---------- Passkey Authentication ----------
async function initConditionalLogin() {
  const caps = await getPasskeyCapabilities();
  if (!caps.conditional) return;

  state.conditionalAbort?.abort();
  const controller = new AbortController();
  state.conditionalAbort = controller;

  try {
    const optRes = await fetch("/api/auth/login/options", { method: "POST" });
    if (!optRes.ok) return;
    const optData = (await optRes.json()) as PublicKeyCredentialRequestOptionsJSON;
    const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(optData);

    const credential = await navigator.credentials.get({
      publicKey,
      signal: controller.signal,
      mediation: "conditional",
    });
    if (!credential) return;

    await completeLoginVerification(credential as PublicKeyCredential, publicKey.rpId);
  } catch (err) {
    const e = err as DOMException;
    if (e.name === "NotAllowedError" || e.name === "AbortError") return;
  }
}

async function triggerExplicitLogin() {
  showError("login-error", null);
  state.conditionalAbort?.abort();
  state.conditionalAbort = new AbortController();

  const btn = $<HTMLButtonElement>("login-passkey-btn");
  btn.disabled = true;
  btn.textContent = "Waiting for Touch ID / Face ID...";

  try {
    const optRes = await fetch("/api/auth/login/options", { method: "POST" });
    const optData = (await optRes.json().catch(() => ({}))) as PublicKeyCredentialRequestOptionsJSON & {
      error?: string;
    };
    if (!optRes.ok) {
      showError("login-error", optData.error || "Could not start sign-in.");
      return;
    }

    const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(optData);
    let credential: Credential | null;
    try {
      credential = await navigator.credentials.get({
        publicKey,
        signal: state.conditionalAbort.signal,
      });
    } catch (err) {
      const e = err as DOMException;
      if (e.name !== "NotAllowedError" && e.name !== "AbortError") {
        showError("login-error", e.message || "Passkey sign-in failed.");
      }
      void initConditionalLogin();
      return;
    }

    if (!credential) return;
    await completeLoginVerification(credential as PublicKeyCredential, publicKey.rpId);
  } finally {
    btn.disabled = false;
    btn.textContent = "Sign in with Touch ID / Face ID";
  }
}

async function completeLoginVerification(
  credential: PublicKeyCredential,
  serverRpId: string | undefined,
) {
  const encoded = credential.toJSON();
  const verifyRes = await fetch("/api/auth/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential: encoded }),
  });

  if (verifyRes.ok) {
    await enterDashboard();
    return;
  }

  const errData = (await verifyRes.json().catch(() => ({}))) as { error?: string };
  if (verifyRes.status === 404) {
    const signalUnknown = getSignalUnknownCredential();
    if (signalUnknown && serverRpId && encoded.id) {
      await signalUnknown({ rpId: serverRpId, credentialId: encoded.id }).catch(() => {});
    }
  }
  showError("login-error", errData.error || "Authentication failed.");
}

// ---------- Date Range Calculation (Local Timezone) ----------
function computeDateBounds(): { from?: number; to?: number } {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  switch (state.range) {
    case "today":
      return { from: startOfToday };
    case "yesterday":
      return { from: startOfToday - dayMs, to: startOfToday - 1 };
    case "7d":
      return { from: startOfToday - 6 * dayMs };
    case "30d":
      return { from: startOfToday - 29 * dayMs };
    case "all":
      return {};
    case "custom": {
      const fromVal = $<HTMLInputElement>("date-from").value;
      const toVal = $<HTMLInputElement>("date-to").value;
      const out: { from?: number; to?: number } = {};
      if (fromVal) {
        const [y, m, d] = fromVal.split("-").map(Number);
        out.from = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
      }
      if (toVal) {
        const [y, m, d] = toVal.split("-").map(Number);
        out.to = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
      }
      return out;
    }
  }
}

function buildQueryParams(includePaging = true): URLSearchParams {
  const params = new URLSearchParams();
  const bounds = computeDateBounds();
  if (bounds.from !== undefined) params.set("from", String(bounds.from));
  if (bounds.to !== undefined) params.set("to", String(bounds.to));
  if (state.project !== "all") params.set("project", state.project);
  if (state.type !== "all") params.set("type", state.type);
  if (state.q.trim()) params.set("q", state.q.trim());
  if (includePaging) {
    params.set("limit", String(state.limit));
    params.set("offset", String(state.offset));
  }
  return params;
}

function formatRangeHuman(): string {
  switch (state.range) {
    case "today":
      return "Today";
    case "yesterday":
      return "Yesterday";
    case "7d":
      return "Last 7 days";
    case "30d":
      return "Last 30 days";
    case "all":
      return "All time";
    case "custom":
      return "Custom range";
  }
}

function syncFilterUi() {
  $<HTMLSelectElement>("type-filter").value = state.type;
  document.querySelectorAll<HTMLButtonElement>(".pill[data-range]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.range === state.range);
  });
  $("custom-date-wrap").hidden = state.range !== "custom";

  document.querySelectorAll<HTMLElement>(".metric-card[data-metric-filter]").forEach((card) => {
    const active = card.dataset.metricFilter === state.type;
    card.classList.toggle("active", active);
  });

  const hasActiveFilter =
    state.project !== "all" || state.type !== "all" || state.q.trim().length > 0;
  $("clear-filters-btn").hidden = !hasActiveFilter;

  const totalProjects = state.projectsBySlug.size;
  const projLabel =
    state.project === "all"
      ? totalProjects > 0
        ? `All ${totalProjects} ${totalProjects === 1 ? "project" : "projects"}`
        : "All projects"
      : state.project.startsWith("group:")
        ? `Group: ${state.project.slice("group:".length)}`
        : state.projectsBySlug.get(state.project)?.name || state.project;
  setTextIfChanged($("scope-summary"), `${projLabel} · ${formatRangeHuman()}`);
  syncStateToUrl();
}

// ---------- Dashboard Data Fetch & Render ----------
function overviewSignature(c: ChartResponse, s: Summary | null): string {
  return JSON.stringify({
    g: c.granularity,
    p: c.points,
    u: c.userTrajectory,
    us: c.userSummary,
    s,
  });
}

async function fetchTransactions(
  opts: { append?: boolean; silent?: boolean; resetScroll?: boolean } = {},
) {
  syncFilterUi();
  const reqSeq = ++state.fetchSeq;
  const params = buildQueryParams(true);
  const chartParams = buildQueryParams(false);
  chartParams.set("tzOffsetMin", String(new Date().getTimezoneOffset()));
  if (state.userWindow !== "auto") {
    chartParams.set("userWindow", state.userWindow);
  }

  const [res, chartRes] = await Promise.all([
    fetch(`/api/transactions?${params.toString()}`),
    opts.append ? Promise.resolve(null) : fetch(`/api/chart?${chartParams.toString()}`),
  ]);
  if (reqSeq !== state.fetchSeq) return;

  if (res.status === 401) {
    stopPolling();
    showView("login");
    void initConditionalLogin();
    return;
  }
  if (!res.ok) return;

  const [data, nextChart] = await Promise.all([
    res.json() as Promise<TransactionsResponse>,
    chartRes && chartRes.ok ? (chartRes.json() as Promise<ChartResponse>) : Promise.resolve(null),
  ]);
  if (reqSeq !== state.fetchSeq) return;

  for (const p of data.projects) {
    state.projectsBySlug.set(p.slug, p);
  }
  state.byProject = data.byProject;
  state.lastSummary = data.summary;
  if (!opts.append) {
    state.lastPriorSummary = data.priorSummary ?? null;
    state.convertingTrials = data.convertingTrials ?? [];
  }

  if (nextChart) {
    state.chartData = nextChart;
    renderMetricsSyncPill(nextChart);
  }

  const newlyArrived = new Set<string>();
  if (state.initialLoaded && !opts.append) {
    for (const item of data.items) {
      if (!state.seenIds.has(item.id)) newlyArrived.add(item.id);
    }
  }

  if (opts.append) {
    const existingIds = new Set(state.items.map((i) => i.id));
    const uniqueMore = data.items.filter((i) => !existingIds.has(i.id));
    state.items = [...state.items, ...uniqueMore];
  } else {
    state.items = data.items;
  }
  state.totalCount = data.totalCount;

  for (const item of data.items) state.seenIds.add(item.id);
  state.initialLoaded = true;

  syncFilterUi();
  if (state.chartData) {
    const nextSig = overviewSignature(state.chartData, data.summary);
    if (nextSig !== state.overviewSig || !opts.silent) {
      state.overviewSig = nextSig;
      renderOverviewCards(data.summary, state.lastPriorSummary, state.chartData);
    }
  }
  renderAppChips(data.projects, data.byProject);
  renderPortfolioSection();
  renderTable(getSortedItems(state.items), newlyArrived, { resetScroll: opts.resetScroll });

  setTextIfChanged($("last-updated"), formatClock(Date.now()));
  setTextIfChanged($("tx-count-badge"), String(state.totalCount));

  const loadMoreBar = $("load-more-bar");
  loadMoreBar.hidden = state.items.length >= state.totalCount;

  if (newlyArrived.size > 0 && opts.silent) {
    showToast(
      newlyArrived.size === 1
        ? "1 new transaction arrived"
        : `${newlyArrived.size} new transactions arrived`,
    );
  }
}

function renderMetricsSyncPill(chart: ChartResponse) {
  const pill = $("metrics-sync-pill");
  if (!chart.activeUsersSyncedAtMs) {
    pill.hidden = true;
    return;
  }
  pill.hidden = false;
  const ageMs = Date.now() - chart.activeUsersSyncedAtMs;
  const stale = !chart.activeUsersLiveSyncEnabled && ageMs > 18 * 3_600_000;
  pill.classList.toggle("is-warn", stale);
  const label = stale
    ? `Users snapshot ${formatRelativeTime(chart.activeUsersSyncedAtMs)} · Add RC key`
    : `Users ${formatRelativeTime(chart.activeUsersSyncedAtMs)}`;
  setTextIfChanged(pill, label);
}

// ---------- SVG Helpers ----------
const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function niceMax(rawMax: number, minStep = 1): number {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return minStep * 4;
  // Pick a clean integer/round step per 1/4 tick so axis labels are always crisp whole numbers
  // (e.g. $0, $10, $20, $30, $40 or $0, $15, $30, $45, $60 - never $13 / $38).
  const targetStep = Math.max((rawMax * 1.1) / 4, minStep);
  const pow = Math.pow(10, Math.floor(Math.log10(targetStep)));
  const norm = targetStep / pow;
  const steps = pow >= 10 ? [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] : [1, 2, 3, 4, 5, 6, 8, 10];
  const nice = steps.find((s) => norm <= s) ?? 10;
  const step = Math.max(nice * pow, minStep);
  return Math.round(step * 4);
}

function formatCompactInt(n: number): string {
  const r = Math.round(n);
  if (Math.abs(r) >= 10_000) {
    return `${(r / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return r.toLocaleString("en-US");
}

/** Monotone cubic Bezier path through sorted (x, y) points (no overshoot below baseline). */
function buildSmoothPath(coords: ReadonlyArray<readonly [number, number]>, baselineY: number): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
  if (coords.length === 2) {
    return `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)} L${coords[1][0].toFixed(1)},${coords[1][1].toFixed(1)}`;
  }

  const n = coords.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = coords[i + 1][0] - coords[i][0];
    dy[i] = coords[i + 1][1] - coords[i][1];
    slope[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
  }

  const m: number[] = new Array(n).fill(0);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (slope[i - 1] + slope[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slope[i]) < 1e-6) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / slope[i];
      const b = m[i + 1] / slope[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        m[i] = t * a * slope[i];
        m[i + 1] = t * b * slope[i];
      }
    }
  }

  let d = `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = coords[i];
    const [x1, y1] = coords[i + 1];
    const step = dx[i] / 3;
    const cp1x = x0 + step;
    const cp1y = Math.min(baselineY, y0 + m[i] * step);
    const cp2x = x1 - step;
    const cp2y = Math.min(baselineY, y1 - m[i + 1] * step);
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

function roundedTopBarPath(x: number, baselineY: number, barW: number, h: number): string {
  if (h <= 0) return "";
  const r = Math.min(5, barW / 2, h);
  const topY = baselineY - h;
  return (
    `M${x.toFixed(1)},${baselineY.toFixed(1)} ` +
    `L${x.toFixed(1)},${(topY + r).toFixed(1)} ` +
    `Q${x.toFixed(1)},${topY.toFixed(1)} ${(x + r).toFixed(1)},${topY.toFixed(1)} ` +
    `L${(x + barW - r).toFixed(1)},${topY.toFixed(1)} ` +
    `Q${(x + barW).toFixed(1)},${topY.toFixed(1)} ${(x + barW).toFixed(1)},${(topY + r).toFixed(1)} ` +
    `L${(x + barW).toFixed(1)},${baselineY.toFixed(1)} Z`
  );
}

// ---------- Native RC Overview Cards & Dedicated Sparklines ----------
interface SparkPoint {
  label: string;
  value: number;
  isPartial?: boolean;
  tooltipTitle: string;
  tooltipSub?: string;
}

function renderMetricSparkline(opts: {
  trayId: string;
  svgId: string;
  tipId: string;
  gradId: string;
  color: string;
  points: SparkPoint[];
}) {
  const tray = $(opts.trayId);
  const svg = document.getElementById(opts.svgId) as unknown as SVGSVGElement | null;
  const tip = $(opts.tipId);
  if (!svg) return;

  svg.replaceChildren();
  tip.hidden = true;

  const pts = opts.points;
  const W = Math.max(220, Math.round(tray.clientWidth || 360));
  const H = 92;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  if (pts.length === 0) return;

  const padX = 12;
  const padT = 14;
  const padB = 10;
  const plotW = Math.max(60, W - padX * 2);
  const plotH = H - padT - padB;
  const baselineY = padT + plotH;

  const maxV = Math.max(...pts.map((p) => Math.max(p.value, 0)), 1);
  const n = pts.length;
  const xAt = (i: number) => (n === 1 ? padX + plotW / 2 : padX + (i / (n - 1)) * plotW);
  const yAt = (v: number) => baselineY - (Math.max(v, 0) / maxV) * plotH;

  const defs = svgEl("defs");
  const areaGrad = svgEl("linearGradient", {
    id: opts.gradId,
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1",
  });
  areaGrad.append(
    svgEl("stop", { offset: "0%", "stop-color": opts.color, "stop-opacity": "0.18" }),
    svgEl("stop", { offset: "100%", "stop-color": opts.color, "stop-opacity": "0.0" }),
  );
  defs.append(areaGrad);
  svg.append(defs);

  const coords: Array<readonly [number, number]> = pts.map((p, i) => [xAt(i), yAt(p.value)] as const);

  // Build crisp polyline (matches native RC's sharp, honest trajectory lines)
  const buildPolyline = (arr: ReadonlyArray<readonly [number, number]>) =>
    arr.map(([x, y], idx) => `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  const hasTrailingPartial = n >= 2 && Boolean(pts[n - 1].isPartial);
  const settledCoords = hasTrailingPartial ? coords.slice(0, -1) : coords;

  // Soft vertical area fill across all plotted points
  if (coords.length >= 2) {
    const fullLine = buildPolyline(coords);
    const areaD =
      `${fullLine} L${coords[coords.length - 1][0].toFixed(1)},${baselineY.toFixed(1)} ` +
      `L${coords[0][0].toFixed(1)},${baselineY.toFixed(1)} Z`;
    svg.append(svgEl("path", { d: areaD, fill: `url(#${opts.gradId})` }));
  }

  // Solid stroke for settled periods
  if (settledCoords.length >= 2) {
    svg.append(
      svgEl("path", {
        d: buildPolyline(settledCoords),
        fill: "none",
        stroke: opts.color,
        "stroke-width": 2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    );
  } else if (coords.length === 1) {
    svg.append(svgEl("circle", { cx: coords[0][0], cy: coords[0][1], r: 3.5, fill: opts.color }));
  }

  // Subtle dashed tail for the incomplete/in-progress current period (exact RC cue)
  if (hasTrailingPartial) {
    const prev = coords[n - 2];
    const curr = coords[n - 1];
    svg.append(
      svgEl("line", {
        x1: prev[0].toFixed(1),
        y1: prev[1].toFixed(1),
        x2: curr[0].toFixed(1),
        y2: curr[1].toFixed(1),
        stroke: opts.color,
        "stroke-width": 1.8,
        "stroke-dasharray": "3 3",
        "stroke-linecap": "round",
        opacity: "0.7",
      }),
    );
  }

  // Interactive hover crosshair & focus dot
  const vLine = svgEl("line", {
    x1: 0,
    y1: 6,
    x2: 0,
    y2: baselineY,
    stroke: opts.color,
    "stroke-width": 1.2,
    "stroke-dasharray": "2.5 2.5",
    opacity: "0.55",
    visibility: "hidden",
  });
  const dot = svgEl("circle", {
    cx: 0,
    cy: 0,
    r: 4,
    fill: opts.color,
    stroke: "var(--surface)",
    "stroke-width": 2,
    visibility: "hidden",
  });
  svg.append(vLine, dot);

  const overlay = svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "transparent" });
  let activeIdx = -1;

  const clear = () => {
    activeIdx = -1;
    vLine.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
    tip.hidden = true;
  };

  const onMove = (clientX: number) => {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(coords[i][0] - svgX);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (best !== activeIdx) {
      activeIdx = best;
      const [cx, cy] = coords[best];
      const pt = pts[best];
      vLine.setAttribute("x1", String(cx));
      vLine.setAttribute("x2", String(cx));
      vLine.setAttribute("visibility", "visible");
      dot.setAttribute("cx", String(cx));
      dot.setAttribute("cy", String(cy));
      dot.setAttribute("visibility", "visible");

      tip.replaceChildren();
      const strong = document.createElement("strong");
      strong.textContent = pt.tooltipTitle;
      tip.append(strong);
      if (pt.tooltipSub) {
        const sub = document.createElement("span");
        sub.textContent = pt.tooltipSub;
        tip.append(sub);
      }
    }
    tip.hidden = false;
    const trayRect = tray.getBoundingClientRect();
    const pxX = (coords[best][0] / W) * trayRect.width;
    const tipW = tip.offsetWidth || 140;
    const clampedLeft = Math.max(6, Math.min(trayRect.width - tipW - 6, pxX - tipW / 2));
    tip.style.left = `${clampedLeft}px`;
  };

  overlay.addEventListener("pointermove", (e) => onMove(e.clientX));
  overlay.addEventListener("pointerdown", (e) => onMove(e.clientX));
  overlay.addEventListener("pointerleave", clear);
  svg.append(overlay);
}

function renderOverviewCards(s: Summary, prior: PriorSummary | null, chart: ChartResponse) {
  const us = chart.userSummary;
  const traj = chart.userTrajectory ?? [];

  // Trim trailing empty partial UTC day (when UTC just rolled over and RC hasn't reported today yet)
  const lastTraj = traj[traj.length - 1];
  const trailingEmptyUtc =
    traj.length >= 2 &&
    lastTraj.isPartialUtcDay &&
    lastTraj.activeUsers === 0 &&
    lastTraj.newUsers === 0;
  const effectiveTraj = trailingEmptyUtc ? traj.slice(0, -1) : traj;
  const windowLabel = `Last ${traj.length || 28} days`;

  // 1. Active Trials (amber)
  const activeTrialsNow = us?.activeTrialsNow ?? 0;
  setTextIfChanged($("val-trials"), activeTrialsNow.toLocaleString("en-US"));
  const nowMs = Date.now();
  const soon48h = state.convertingTrials.filter(
    (t) => t.expiration_at_ms > nowMs && t.expiration_at_ms <= nowMs + 48 * 3_600_000,
  );
  const trialSubParts: string[] = [];
  if (s.trialCount > 0) trialSubParts.push(`${s.trialCount} new`);
  if (soon48h.length > 0) trialSubParts.push(`${soon48h.length} due in 48h`);
  setTextIfChanged($("sub-trials"), trialSubParts.join(" · ") || "0 new in range");
  renderMetricSparkline({
    trayId: "tray-trials",
    svgId: "spark-trials",
    tipId: "tip-trials",
    gradId: "grad-trials",
    color: "#f59e0b",
    points: effectiveTraj.map((u) => ({
      label: u.label,
      value: u.activeTrials,
      isPartial: u.isPartialUtcDay,
      tooltipTitle: `${u.activeTrials.toLocaleString("en-US")} active trials`,
      tooltipSub: u.isPartialUtcDay ? `${u.label} (in progress)` : u.label,
    })),
  });

  // 2. Active Subscriptions (emerald)
  const activeSubsNow = us?.activeSubsNow ?? 0;
  setTextIfChanged($("val-subs"), activeSubsNow.toLocaleString("en-US"));
  setTextIfChanged(
    $("sub-subs"),
    s.subPaidCount > 0 ? `${s.subPaidCount} paid · ${formatUsd(s.subPaidUsd)}` : "0 paid in range",
  );
  renderMetricSparkline({
    trayId: "tray-subs",
    svgId: "spark-subs",
    tipId: "tip-subs",
    gradId: "grad-subs",
    color: "#10b981",
    points: effectiveTraj.map((u) => ({
      label: u.label,
      value: u.activeSubs,
      isPartial: u.isPartialUtcDay,
      tooltipTitle: `${u.activeSubs.toLocaleString("en-US")} active subs`,
      tooltipSub: u.isPartialUtcDay ? `${u.label} (in progress)` : u.label,
    })),
  });

  // 3. MRR (emerald)
  const mrrNow = us?.mrrUsdNow ?? 0;
  setTextIfChanged($("val-mrr"), formatUsd(mrrNow));
  setTextIfChanged(
    $("sub-mrr"),
    activeSubsNow > 0 ? `${activeSubsNow} active ${activeSubsNow === 1 ? "sub" : "subs"}` : "Monthly recurring",
  );
  renderMetricSparkline({
    trayId: "tray-mrr",
    svgId: "spark-mrr",
    tipId: "tip-mrr",
    gradId: "grad-mrr",
    color: "#10b981",
    points: effectiveTraj.map((u) => ({
      label: u.label,
      value: u.mrrUsd,
      isPartial: u.isPartialUtcDay,
      tooltipTitle: `${formatUsd(u.mrrUsd)} MRR`,
      tooltipSub: u.isPartialUtcDay ? `${u.label} (in progress)` : u.label,
    })),
  });

  // 4. Revenue (emerald, reflects selected range)
  setTextIfChanged($("period-revenue"), formatRangeHuman());
  setTextIfChanged($("val-revenue"), formatUsd(s.grossUsd));
  const revSubEl = $("sub-revenue");
  revSubEl.replaceChildren();
  if (prior && prior.grossUsd > 0) {
    const pct = Math.round(((s.grossUsd - prior.grossUsd) / prior.grossUsd) * 100);
    const deltaSpan = document.createElement("span");
    deltaSpan.className = `metric-delta ${pct >= 0 ? "is-up" : "is-down"}`;
    deltaSpan.textContent = `${pct > 0 ? "+" : ""}${pct}%`;
    deltaSpan.title = `${formatUsd(s.grossUsd)} vs ${formatUsd(prior.grossUsd)} (${prior.label})`;
    revSubEl.append(deltaSpan);
  }
  revSubEl.append(document.createTextNode(`Net ${formatUsd(s.netUsd)}`));

  // For Today's hourly revenue curve, stop at current hour so future hours don't drop to $0
  const curHourIdx =
    chart.granularity === "hour" ? chart.points.findIndex((p) => p.isCurrentHour) : -1;
  const revPts = curHourIdx >= 0 ? chart.points.slice(0, curHourIdx + 1) : chart.points;
  renderMetricSparkline({
    trayId: "tray-revenue",
    svgId: "spark-revenue",
    tipId: "tip-revenue",
    gradId: "grad-revenue",
    color: "#10b981",
    points: revPts.map((p) => {
      const salesBit = p.salesCount > 0 ? ` · ${p.salesCount} ${p.salesCount === 1 ? "sale" : "sales"}` : "";
      const trialsBit = p.trialsCount > 0 ? ` · ${p.trialsCount} ${p.trialsCount === 1 ? "trial" : "trials"}` : "";
      return {
        label: p.label,
        value: p.revenueUsd,
        isPartial: Boolean((chart.granularity === "hour" && p.isCurrentHour) || (chart.granularity === "day" && p.isToday)),
        tooltipTitle: `${formatUsd(p.revenueUsd)} gross`,
        tooltipSub: `${p.label}${salesBit}${trialsBit}`,
      };
    }),
  });

  // 5. New Customers (indigo)
  setTextIfChanged($("title-new-users"), "New Customers");
  setTextIfChanged($("period-new-users"), windowLabel);
  if (us) {
    setTextIfChanged($("val-new-users"), us.newUsersInWindow.toLocaleString("en-US"));
    setTextIfChanged($("sub-new-users"), `${us.totalUsers.toLocaleString("en-US")} total`);
  }
  renderMetricSparkline({
    trayId: "tray-new-users",
    svgId: "spark-new-users",
    tipId: "tip-new-users",
    gradId: "grad-new-users",
    color: "#6366f1",
    points: effectiveTraj.map((u) => ({
      label: u.label,
      value: u.newUsers,
      isPartial: u.isPartialUtcDay,
      tooltipTitle: `+${u.newUsers.toLocaleString("en-US")} new`,
      tooltipSub: `${u.label} · ${u.totalUsers.toLocaleString("en-US")} total`,
    })),
  });

  // 6. Active Customers (indigo)
  setTextIfChanged($("title-active-users"), "Active Customers");
  setTextIfChanged($("period-active-users"), "Daily avg (7d)");
  if (us) {
    const dauMain = us.dau7dAvg > 0 ? us.dau7dAvg : us.dauLatestFull;
    setTextIfChanged($("val-active-users"), dauMain.toLocaleString("en-US"));
    setTextIfChanged(
      $("sub-active-users"),
      us.dauPeak > 0 ? `Peak ${us.dauPeak.toLocaleString("en-US")} · ${us.dauPeakLabel}` : windowLabel,
    );
  }
  renderMetricSparkline({
    trayId: "tray-active-users",
    svgId: "spark-active-users",
    tipId: "tip-active-users",
    gradId: "grad-active-users",
    color: "#6366f1",
    points: effectiveTraj.map((u) => ({
      label: u.label,
      value: u.activeUsers,
      isPartial: u.isPartialUtcDay,
      tooltipTitle: `${u.activeUsers.toLocaleString("en-US")} active`,
      tooltipSub: `${u.label} · ${u.newUsers} new · ${u.returningUsers} returning`,
    })),
  });
}

function createAppIconEl(
  meta: { name: string; iconUrl?: string; accent?: string },
  size: number,
  className = "",
): HTMLElement {
  if (meta.iconUrl) {
    const img = document.createElement("img");
    if (className) img.className = className;
    img.src = meta.iconUrl;
    img.alt = "";
    img.width = size;
    img.height = size;
    img.decoding = "async";
    return img;
  }
  const badge = document.createElement("span");
  badge.className = `app-monogram${className ? ` ${className}` : ""}`;
  badge.style.width = `${size}px`;
  badge.style.height = `${size}px`;
  badge.style.fontSize = `${Math.max(10, Math.round(size * 0.52))}px`;
  badge.style.background = meta.accent || "#38bdf8";
  badge.textContent = (meta.name.trim()[0] || "?").toUpperCase();
  badge.setAttribute("aria-hidden", "true");
  return badge;
}

// ---------- Clean Rectangular Project Filter Chips ----------
function renderAppChips(projects: ProjectMeta[], stats: ProjectStat[]) {
  const container = $("app-chips");
  const prevScrollLeft = container.scrollLeft;
  const statMap = new Map(stats.map((s) => [s.project_slug, s]));
  const existingBySlug = new Map<string, HTMLButtonElement>();
  container.querySelectorAll<HTMLButtonElement>("button.app-chip[data-chip-slug]").forEach((btn) => {
    const slug = btn.dataset.chipSlug;
    if (slug) existingBySlug.set(slug, btn);
  });

  const groupCounts = new Map<string, number>();
  for (const p of projects) {
    if (p.group) groupCounts.set(p.group, (groupCounts.get(p.group) ?? 0) + 1);
  }
  const groupKeys = Array.from(groupCounts.entries())
    .filter(([, count]) => count >= 2 && count < projects.length)
    .map(([g]) => `group:${g}`);

  const expectedOrder: string[] = ["all", ...groupKeys, ...projects.map((p) => p.slug)];
  const expectedSet = new Set(expectedOrder);
  for (const [slug, btn] of existingBySlug) {
    if (!expectedSet.has(slug)) {
      btn.remove();
      existingBySlug.delete(slug);
    }
  }

  // 1. All projects chip
  let allBtn = existingBySlug.get("all");
  if (!allBtn) {
    allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.dataset.chipSlug = "all";
    allBtn.addEventListener("click", () => {
      state.project = "all";
      state.offset = 0;
      void fetchTransactions({ resetScroll: true });
    });
    const allLabel = document.createElement("span");
    allLabel.textContent = "All projects";
    allBtn.append(allLabel);
    existingBySlug.set("all", allBtn);
  }
  const nextAllClass = `app-chip${state.project === "all" ? " active" : ""}`;
  if (allBtn.className !== nextAllClass) allBtn.className = nextAllClass;
  if (container.children[0] !== allBtn) {
    container.insertBefore(allBtn, container.children[0] ?? null);
  }

  // 2. Dynamic group chips (only when configured projects span multiple groups)
  let insertPos = 1;
  for (const groupKey of groupKeys) {
    const groupName = groupKey.slice("group:".length);
    let grpBtn = existingBySlug.get(groupKey);
    if (!grpBtn) {
      grpBtn = document.createElement("button");
      grpBtn.type = "button";
      grpBtn.dataset.chipSlug = groupKey;
      grpBtn.addEventListener("click", () => {
        state.project = state.project === groupKey ? "all" : groupKey;
        state.offset = 0;
        void fetchTransactions({ resetScroll: true });
      });
      const dot = document.createElement("span");
      dot.className = "suite-dot";
      dot.setAttribute("aria-hidden", "true");
      const lbl = document.createElement("span");
      lbl.textContent = groupName.charAt(0).toUpperCase() + groupName.slice(1);
      grpBtn.append(dot, lbl);
      existingBySlug.set(groupKey, grpBtn);
    }
    const nextGrpClass = `app-chip${state.project === groupKey ? " active" : ""}`;
    if (grpBtn.className !== nextGrpClass) grpBtn.className = nextGrpClass;
    if (container.children[insertPos] !== grpBtn) {
      container.insertBefore(grpBtn, container.children[insertPos] ?? null);
    }
    insertPos += 1;
  }

  // 3. Individual project chips
  for (let i = 0; i < projects.length; i++) {
    const p = projects[i];
    const st = statMap.get(p.slug);
    const hasActivity = Boolean(st && st.total_count > 0);
    let btn = existingBySlug.get(p.slug);
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.chipSlug = p.slug;
      btn.addEventListener("click", () => {
        state.project = state.project === p.slug ? "all" : p.slug;
        state.offset = 0;
        void fetchTransactions({ resetScroll: true });
      });

      const iconEl = createAppIconEl(p, 18);

      const name = document.createElement("span");
      name.textContent = p.name;

      btn.append(iconEl, name);
      existingBySlug.set(p.slug, btn);
    }

    const nextClass = `app-chip${state.project === p.slug ? " active" : ""}${hasActivity ? "" : " is-empty"}`;
    if (btn.className !== nextClass) btn.className = nextClass;
    btn.title = st ? `${p.name} · ${st.total_count} events · ${formatUsd(st.gross_usd)}` : p.name;

    const pos = insertPos + i;
    if (container.children[pos] !== btn) {
      container.insertBefore(btn, container.children[pos] ?? null);
    }
  }

  if (prevScrollLeft > 0 && container.scrollLeft !== prevScrollLeft) {
    container.scrollLeft = prevScrollLeft;
  }
}

// ---------- Portfolio Breakdown & Converting Trials Tabs ----------
function buildSparklineSvg(values: number[], accent: string): SVGSVGElement {
  const W = 112;
  const H = 28;
  const svg = svgEl("svg", {
    viewBox: `0 0 ${W} ${H}`,
    class: "sparkline-svg",
    "aria-hidden": "true",
  });
  if (values.length === 0) return svg;

  const maxV = Math.max(...values, 1);
  const padX = 3;
  const padY = 4;
  const plotW = W - padX * 2;
  const plotH = H - padY * 2;
  const base = padY + plotH;
  const coords: Array<readonly [number, number]> = values.map((v, idx) => [
    padX + (values.length === 1 ? plotW / 2 : (idx / (values.length - 1)) * plotW),
    base - (Math.max(v, 0) / maxV) * plotH,
  ]);
  const d = buildSmoothPath(coords, base);
  if (coords.length >= 2) {
    const areaD =
      `${d} L${coords[coords.length - 1][0].toFixed(1)},${base.toFixed(1)} ` +
      `L${coords[0][0].toFixed(1)},${base.toFixed(1)} Z`;
    svg.append(
      svgEl("path", {
        d: areaD,
        fill: accent,
        opacity: "0.14",
      }),
    );
  }
  svg.append(
    svgEl("path", {
      d,
      fill: "none",
      stroke: accent,
      "stroke-width": 2.1,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  );
  const [lx, ly] = coords[coords.length - 1];
  svg.append(svgEl("circle", { cx: lx, cy: ly, r: 2.8, fill: accent }));
  return svg;
}

function renderPortfolioSection() {
  const portfolio = state.chartData?.portfolioByApp ?? [];
  const statMap = new Map(state.byProject.map((s) => [s.project_slug, s]));
  const totalRangeGross = Math.max(
    state.byProject.reduce((sum, s) => sum + Math.max(s.gross_usd, 0), 0),
    0.01,
  );

  setTextIfChanged($("portfolio-count-pill"), String(portfolio.length || state.projectsBySlug.size));
  setTextIfChanged($("converting-count-pill"), String(state.convertingTrials.length));

  // Header summary meta on active tab
  if (state.insightTab === "portfolio") {
    const us = state.chartData?.userSummary;
    if (us) {
      setTextIfChanged(
        $("insight-bar-meta"),
        `${us.totalUsers.toLocaleString("en-US")} total users · ${us.activeTrialsNow} active trials · ${formatUsd(us.mrrUsdNow)} MRR`,
      );
    }
  } else {
    const estTotal = state.convertingTrials.reduce((sum, t) => sum + t.estimated_price_usd, 0);
    setTextIfChanged(
      $("insight-bar-meta"),
      state.convertingTrials.length > 0
        ? `${state.convertingTrials.length} uncancelled trials · ~${formatUsd(estTotal)} gross if all convert`
        : "No uncancelled trials pending",
    );
  }

  // 1. Reconcile Apps Breakdown rows (sorted by range gross revenue DESC, then total users DESC)
  const sortedApps = [...portfolio].sort((a, b) => {
    const ga = statMap.get(a.slug)?.gross_usd ?? 0;
    const gb = statMap.get(b.slug)?.gross_usd ?? 0;
    if (gb !== ga) return gb - ga;
    return b.totalUsers - a.totalUsers;
  });

  const pTbody = $("portfolio-tbody");
  const existingAppRows = new Map<string, HTMLTableRowElement>();
  pTbody.querySelectorAll<HTMLTableRowElement>("tr[data-app-slug]").forEach((tr) => {
    const slug = tr.dataset.appSlug;
    if (slug) existingAppRows.set(slug, tr);
  });

  for (let i = 0; i < sortedApps.length; i++) {
    const app = sortedApps[i];
    const st = statMap.get(app.slug);
    const gross = st?.gross_usd ?? 0;
    const txCount = st?.total_count ?? 0;
    const sharePct = gross > 0 ? Math.min(100, Math.max(4, Math.round((gross / totalRangeGross) * 100))) : 0;

    let tr = existingAppRows.get(app.slug);
    if (!tr) {
      tr = document.createElement("tr");
      tr.dataset.appSlug = app.slug;
      tr.tabIndex = 0;
      tr.title = `Filter dashboard to ${app.name}`;
      tr.addEventListener("click", () => {
        state.project = state.project === app.slug ? "all" : app.slug;
        state.offset = 0;
        void fetchTransactions({ resetScroll: true });
      });
      tr.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          state.project = state.project === app.slug ? "all" : app.slug;
          state.offset = 0;
          void fetchTransactions({ resetScroll: true });
        }
      });

      // Col 1: App
      const tdApp = document.createElement("td");
      const wrap = document.createElement("div");
      wrap.className = "app-prod-cell";
      const iconEl = createAppIconEl(app, 34, "app-prod-icon");
      const txt = document.createElement("div");
      txt.className = "app-prod-text";
      const nameEl = document.createElement("span");
      nameEl.className = "app-prod-title";
      nameEl.textContent = app.name;
      const subEl = document.createElement("span");
      subEl.className = "portfolio-metric-sub pf-events";
      txt.append(nameEl, subEl);
      wrap.append(iconEl, txt);
      tdApp.append(wrap);

      // Col 2: Sparkline
      const tdSpark = document.createElement("td");
      const sparkWrap = document.createElement("div");
      sparkWrap.className = "sparkline-cell pf-spark";
      tdSpark.append(sparkWrap);

      // Col 3: Total Users
      const tdTotal = document.createElement("td");
      tdTotal.className = "num";
      const totMain = document.createElement("span");
      totMain.className = "portfolio-metric-main pf-total";
      const totSub = document.createElement("span");
      totSub.className = "portfolio-metric-sub pf-new7d";
      tdTotal.append(totMain, totSub);

      // Col 4: Daily Active
      const tdDau = document.createElement("td");
      tdDau.className = "num";
      const dauMain = document.createElement("span");
      dauMain.className = "portfolio-metric-main pf-dau";
      const dauSub = document.createElement("span");
      dauSub.className = "portfolio-metric-sub pf-dau-avg";
      tdDau.append(dauMain, dauSub);

      // Col 5: Pipeline
      const tdPipe = document.createElement("td");
      const pipeWrap = document.createElement("div");
      pipeWrap.className = "pipeline-pills pf-pipe";
      tdPipe.append(pipeWrap);

      // Col 6: Range Revenue
      const tdRev = document.createElement("td");
      tdRev.className = "num";
      const revStack = document.createElement("div");
      revStack.className = "rev-cell-stack";
      const revTop = document.createElement("div");
      revTop.className = "rev-cell-top";
      const revMain = document.createElement("span");
      revMain.className = "portfolio-metric-main pf-rev";
      const revShare = document.createElement("span");
      revShare.className = "rev-share-pct pf-rev-pct";
      revTop.append(revMain, revShare);
      const track = document.createElement("div");
      track.className = "rev-share-track";
      const fill = document.createElement("div");
      fill.className = "rev-share-fill pf-rev-bar";
      track.append(fill);
      revStack.append(revTop, track);
      tdRev.append(revStack);

      tr.append(tdApp, tdSpark, tdTotal, tdDau, tdPipe, tdRev);
      existingAppRows.set(app.slug, tr);
    }

    tr.classList.toggle("is-active-filter", state.project === app.slug);
    setTextIfChanged(
      tr.querySelector(".pf-events"),
      txCount > 0 ? `${txCount} events` : "No events",
    );

    const sparkHolder = tr.querySelector<HTMLElement>(".pf-spark");
    if (sparkHolder) {
      const sig = app.dauSparkline14d.join(",");
      if (sparkHolder.dataset.sig !== sig) {
        sparkHolder.dataset.sig = sig;
        sparkHolder.replaceChildren(buildSparklineSvg(app.dauSparkline14d, app.accent));
      }
    }

    setTextIfChanged(tr.querySelector(".pf-total"), app.totalUsers.toLocaleString("en-US"));
    const new7dEl = tr.querySelector<HTMLElement>(".pf-new7d");
    if (new7dEl) {
      new7dEl.className = `portfolio-metric-sub pf-new7d${app.newUsers7d > 0 ? " is-gain" : ""}`;
      setTextIfChanged(
        new7dEl,
        app.newUsers7d > 0 ? `+${app.newUsers7d.toLocaleString("en-US")} (7d)` : "0 (7d)",
      );
    }

    const dauLatest = app.dauLatestFull > 0 ? app.dauLatestFull : app.dauTodayUtc;
    const dauPrimary = app.dau7dAvg > 0 ? app.dau7dAvg : dauLatest;
    setTextIfChanged(tr.querySelector(".pf-dau"), `${dauPrimary.toLocaleString("en-US")}/d`);
    setTextIfChanged(
      tr.querySelector(".pf-dau-avg"),
      app.dau7dAvg > 0 ? `${dauLatest.toLocaleString("en-US")} latest` : "7d avg",
    );

    const pipeHolder = tr.querySelector<HTMLElement>(".pf-pipe");
    if (pipeHolder) {
      const pipeSig = `${app.activeTrials}|${app.activeSubs}|${app.mrrUsd}`;
      if (pipeHolder.dataset.sig !== pipeSig) {
        pipeHolder.dataset.sig = pipeSig;
        pipeHolder.replaceChildren();
        if (app.activeTrials > 0) {
          const tPill = document.createElement("span");
          tPill.className = "kpi-badge is-amber";
          tPill.textContent = `${app.activeTrials} ${app.activeTrials === 1 ? "trial" : "trials"}`;
          pipeHolder.append(tPill);
        }
        if (app.activeSubs > 0) {
          const sPill = document.createElement("span");
          sPill.className = "kpi-badge is-blue";
          sPill.textContent =
            app.mrrUsd > 0
              ? `${app.activeSubs} subs · ${formatUsd(app.mrrUsd)}/mo`
              : `${app.activeSubs} subs`;
          pipeHolder.append(sPill);
        }
        if (app.activeTrials === 0 && app.activeSubs === 0) {
          const dash = document.createElement("span");
          dash.className = "muted small";
          dash.textContent = "-";
          pipeHolder.append(dash);
        }
      }
    }

    const revEl = tr.querySelector<HTMLElement>(".pf-rev");
    if (revEl) {
      revEl.className = `portfolio-metric-main pf-rev${gross > 0 ? " price-positive" : " muted"}`;
      setTextIfChanged(revEl, gross !== 0 ? formatUsd(gross) : "-");
    }
    const revPctEl = tr.querySelector<HTMLElement>(".pf-rev-pct");
    if (revPctEl) {
      const exactPct = gross > 0 ? Math.round((gross / totalRangeGross) * 100) : 0;
      setTextIfChanged(revPctEl, gross > 0 && exactPct > 0 ? `${exactPct}%` : "");
    }
    const barFill = tr.querySelector<HTMLElement>(".pf-rev-bar");
    if (barFill) {
      barFill.style.width = `${sharePct}%`;
    }

    if (pTbody.children[i] !== tr) {
      pTbody.insertBefore(tr, pTbody.children[i] ?? null);
    }
  }

  // 2. Reconcile Converting Soon rows
  const cTbody = $("converting-tbody");
  const cEmpty = $("converting-empty");
  const cWrap = $("converting-table-wrap");
  if (state.convertingTrials.length === 0) {
    cTbody.replaceChildren();
    cEmpty.hidden = false;
    cWrap.hidden = true;
    return;
  }
  cEmpty.hidden = true;
  cWrap.hidden = false;

  const nextTrialIds = new Set(state.convertingTrials.map((t) => t.id));
  const existingTrialRows = new Map<string, HTMLTableRowElement>();
  cTbody.querySelectorAll<HTMLTableRowElement>("tr[data-trial-id]").forEach((tr) => {
    const id = tr.dataset.trialId;
    if (id) {
      if (!nextTrialIds.has(id)) tr.remove();
      else existingTrialRows.set(id, tr);
    }
  });

  const nowMs = Date.now();
  for (let i = 0; i < state.convertingTrials.length; i++) {
    const item = state.convertingTrials[i];
    let tr = existingTrialRows.get(item.id);
    if (!tr) {
      tr = document.createElement("tr");
      tr.dataset.trialId = item.id;
      tr.tabIndex = 0;
      tr.addEventListener("click", () => void openTxDetail(item.id));
      tr.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          void openTxDetail(item.id);
        }
      });

      const tdProd = document.createElement("td");
      const wrap = document.createElement("div");
      wrap.className = "app-prod-cell";
      const meta = state.projectsBySlug.get(item.project_slug);
      if (meta?.iconUrl) {
        const img = document.createElement("img");
        img.className = "app-prod-icon";
        img.src = meta.iconUrl;
        img.alt = "";
        img.width = 28;
        img.height = 28;
        img.decoding = "async";
        wrap.append(img);
      }
      const txt = document.createElement("div");
      txt.className = "app-prod-text";
      const titleEl = document.createElement("span");
      titleEl.className = "app-prod-title";
      titleEl.textContent = item.product_name;
      const subEl = document.createElement("div");
      subEl.className = "app-prod-sub";
      const appSpan = document.createElement("span");
      appSpan.textContent = item.project_name;
      subEl.append(appSpan);
      if (item.offering_label && item.offering_label !== "Default paywall") {
        const off = document.createElement("span");
        off.className = "meta-tag";
        off.textContent = item.offering_label;
        subEl.append(off);
      }
      txt.append(titleEl, subEl);
      wrap.append(txt);
      tdProd.append(wrap);

      const tdConv = document.createElement("td");
      const convPill = document.createElement("span");
      convPill.className = "converts-pill cv-when";
      tdConv.append(convPill);

      const tdEst = document.createElement("td");
      tdEst.className = "num";
      const estSpan = document.createElement("span");
      estSpan.className = "portfolio-metric-main price-positive";
      estSpan.textContent = `~${formatUsd(item.estimated_price_usd)}`;
      tdEst.append(estSpan);

      const tdCust = document.createElement("td");
      const custWrap = document.createElement("div");
      custWrap.className = "user-cell";
      const flag = document.createElement("span");
      flag.className = "flag";
      flag.textContent = countryFlag(item.country_code);
      const custUid = document.createElement("span");
      custUid.className = "mono muted cv-uid";
      custWrap.append(flag, custUid);
      tdCust.append(custWrap);

      const tdStarted = document.createElement("td");
      tdStarted.className = "muted small cv-started";

      tr.append(tdProd, tdConv, tdEst, tdCust, tdStarted);
      existingTrialRows.set(item.id, tr);
    }

    const soon = item.expiration_at_ms - nowMs <= 24 * 3_600_000;
    const convEl = tr.querySelector<HTMLElement>(".cv-when");
    if (convEl) {
      convEl.className = `converts-pill cv-when${soon ? " is-soon" : ""}`;
      convEl.title = formatFullTimestamp(item.expiration_at_ms);
      setTextIfChanged(convEl, `Converts ${formatRelativeTime(item.expiration_at_ms)}`);
    }
    setTextIfChanged(
      tr.querySelector(".cv-uid"),
      `${item.country_code || "?"} · ${state.unmaskIds ? item.app_user_id : maskId(item.app_user_id)}`,
    );
    setTextIfChanged(tr.querySelector(".cv-started"), formatShortDateTime(item.purchased_at_ms));

    if (cTbody.children[i] !== tr) {
      cTbody.insertBefore(tr, cTbody.children[i] ?? null);
    }
  }
}

function selectInsightTab(tab: InsightTab) {
  state.insightTab = tab;
  const tabTx = $("tab-transactions");
  const tabPortfolio = $("tab-portfolio");
  const tabConverting = $("tab-converting");
  const panelTx = $("panel-transactions");
  const panelPortfolio = $("panel-portfolio");
  const panelConverting = $("panel-converting");
  const txActions = $("tx-toolbar-actions");
  const insightMeta = $("insight-bar-meta");

  tabTx.setAttribute("aria-selected", String(tab === "transactions"));
  tabPortfolio.setAttribute("aria-selected", String(tab === "portfolio"));
  tabConverting.setAttribute("aria-selected", String(tab === "converting"));

  panelTx.hidden = tab !== "transactions";
  panelPortfolio.hidden = tab !== "portfolio";
  panelConverting.hidden = tab !== "converting";

  txActions.hidden = tab !== "transactions";
  insightMeta.hidden = tab === "transactions";

  if (tab !== "transactions") {
    renderPortfolioSection();
  }
}

// ---------- Sortable Transactions Table (Keyed In-Place Reconciliation) ----------
function getSortedItems(items: TransactionItem[]): TransactionItem[] {
  if (state.sortCol === "time" && state.sortDir === "descending") {
    return items;
  }
  const factor = state.sortDir === "ascending" ? 1 : -1;
  return [...items].sort((a, b) => {
    switch (state.sortCol) {
      case "time":
        return factor * (a.event_timestamp_ms - b.event_timestamp_ms);
      case "amount":
        return factor * (a.price_usd - b.price_usd);
      case "app":
        return (
          factor *
          collator.compare(
            `${a.project_name} ${a.product_name || a.product_id || ""}`,
            `${b.project_name} ${b.product_name || b.product_id || ""}`,
          )
        );
      case "type":
        return factor * collator.compare(a.display_type, b.display_type);
    }
  });
}

function sourceTagClass(kind: SourceKind): string {
  switch (kind) {
    case "cross_app":
      return "meta-tag meta-tag-cross";
    case "meta_ad":
      return "meta-tag meta-tag-meta";
    case "promo":
      return "meta-tag meta-tag-promo";
    default:
      return "meta-tag";
  }
}

function createTypeBadgeIcon(displayType: string): SVGSVGElement {
  const svg = svgEl("svg", {
    viewBox: "0 0 14 14",
    width: 13,
    height: 13,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.6,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  });
  switch (displayType) {
    case "Trial":
      svg.append(
        svgEl("circle", { cx: 7, cy: 7, r: 5, "stroke-dasharray": "3 2" }),
      );
      break;
    case "Trial Canceled":
    case "Canceled":
    case "Refund":
    case "Billing Issue":
      svg.append(
        svgEl("circle", { cx: 7, cy: 7, r: 5, "stroke-dasharray": "2.5 2" }),
        svgEl("path", { d: "M5 5l4 4M9 5l-4 4" }),
      );
      break;
    default:
      svg.append(
        svgEl("circle", { cx: 7, cy: 7, r: 5 }),
        svgEl("path", { d: "M4.8 7.1l1.5 1.5 3-3.1" }),
      );
      break;
  }
  return svg;
}

function formatRcExpires(tx: TransactionItem): { text: string; dotted: boolean; title: string } {
  if (!tx.expiration_at_ms) {
    return { text: "No expiration", dotted: false, title: "" };
  }
  const rel = formatRelativeTime(tx.expiration_at_ms);
  return {
    text: rel,
    dotted: true,
    title: formatFullTimestamp(tx.expiration_at_ms),
  };
}

function createTransactionRow(tx: TransactionItem, isNewFlash: boolean): HTMLTableRowElement {
  const tr = document.createElement("tr");
  tr.dataset.txId = tx.id;
  tr.tabIndex = 0;
  if (isNewFlash) {
    tr.classList.add("new-flash");
    tr.addEventListener("animationend", () => tr.classList.remove("new-flash"), { once: true });
  }
  tr.addEventListener("click", () => {
    const id = tr.dataset.txId;
    if (id) void openTxDetail(id);
  });
  tr.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const id = tr.dataset.txId;
      if (id) void openTxDetail(id);
    }
  });

  // 1. App User ID (Flag + ANONYMOUS pill + indigo masked/full ID, exact RC style)
  const tdUser = document.createElement("td");
  const uidWrap = document.createElement("div");
  uidWrap.className = "rc-uid-cell";
  const flag = document.createElement("span");
  flag.className = "flag";
  flag.textContent = countryFlag(tx.country_code);
  flag.title = formatCountryName(tx.country_code);
  uidWrap.append(flag);

  if (tx.app_user_id.startsWith("$RCAnonymousID:")) {
    const anon = document.createElement("span");
    anon.className = "rc-anon-tag";
    anon.textContent = "ANONYMOUS";
    uidWrap.append(anon);
  }

  const uid = document.createElement("span");
  uid.className = "rc-uid-link tx-uid";
  uid.textContent = state.unmaskIds ? tx.app_user_id : maskId(tx.app_user_id);
  uidWrap.append(uid);
  tdUser.append(uidWrap);

  // 2. Project (centered 24px icon or monogram, tooltip shows app name)
  const tdProj = document.createElement("td");
  tdProj.className = "col-center";
  const meta = state.projectsBySlug.get(tx.project_slug);
  const projIcon = createAppIconEl(
    { name: tx.project_name, iconUrl: meta?.iconUrl, accent: meta?.accent },
    24,
    "rc-proj-icon",
  );
  projIcon.title = tx.project_name;
  tdProj.append(projIcon);

  // 3. Store
  const tdStore = document.createElement("td");
  tdStore.textContent = formatStore(tx.store);

  // 4. Product (+ non-organic attribution tag only when present)
  const tdProd = document.createElement("td");
  const prodWrap = document.createElement("div");
  prodWrap.className = "rc-prod-cell";
  const prodName = document.createElement("span");
  prodName.className = "rc-prod-name";
  prodName.textContent = tx.product_name || tx.product_id || `${tx.project_name} Pro`;
  prodName.title = tx.product_id || "";
  prodWrap.append(prodName);

  if (tx.source && tx.source.kind !== "organic") {
    const srcTag = document.createElement("span");
    srcTag.className = sourceTagClass(tx.source.kind);
    srcTag.textContent = tx.source.label;
    prodWrap.append(srcTag);
  }
  tdProd.append(prodWrap);

  // 5. Purchased (dotted underline relative time + full timestamp tooltip)
  const tdPurchased = document.createElement("td");
  const tSpan = document.createElement("span");
  tSpan.className = "rc-dotted-time time-main";
  tSpan.textContent = formatRelativeTime(tx.event_timestamp_ms);
  tSpan.title = formatFullTimestamp(tx.event_timestamp_ms);
  tdPurchased.append(tSpan);

  // 6. Expires
  const tdExpires = document.createElement("td");
  const exp = formatRcExpires(tx);
  const expSpan = document.createElement("span");
  expSpan.className = exp.dotted ? "rc-dotted-time tx-expires" : "tx-expires";
  expSpan.textContent = exp.text;
  if (exp.title) expSpan.title = exp.title;
  tdExpires.append(expSpan);

  // 7. Revenue (right-aligned clean tabular text, dash when $0)
  const tdRev = document.createElement("td");
  tdRev.className = "num";
  if (tx.price_usd === 0) {
    const emptyDash = document.createElement("span");
    emptyDash.className = "rc-rev-empty";
    emptyDash.textContent = "–";
    tdRev.append(emptyDash);
  } else {
    const revSpan = document.createElement("span");
    revSpan.className = `rc-rev-val${tx.price_usd < 0 ? " is-negative" : ""}`;
    revSpan.textContent = formatUsd(tx.price_usd);
    if (tx.price_local !== null && tx.currency && tx.currency !== "USD") {
      revSpan.title = `${tx.price_local.toFixed(2)} ${tx.currency}`;
    }
    tdRev.append(revSpan);
  }

  // 8. Type (RC soft pill badge with micro-icon)
  const tdType = document.createElement("td");
  const badge = document.createElement("span");
  badge.className = `type-badge ${badgeClass(tx.display_type)}`;
  badge.append(createTypeBadgeIcon(tx.display_type), document.createTextNode(tx.display_type));
  tdType.append(badge);

  tr.append(tdUser, tdProj, tdStore, tdProd, tdPurchased, tdExpires, tdRev, tdType);
  return tr;
}

function updateTransactionRow(tr: HTMLTableRowElement, tx: TransactionItem) {
  setTextIfChanged(
    tr.querySelector(".tx-uid"),
    state.unmaskIds ? tx.app_user_id : maskId(tx.app_user_id),
  );
  setTextIfChanged(tr.querySelector(".time-main"), formatRelativeTime(tx.event_timestamp_ms));
  setTextIfChanged(tr.querySelector(".tx-expires"), formatRcExpires(tx).text);
}

function renderTable(
  items: TransactionItem[],
  newlyArrived: Set<string>,
  opts: { resetScroll?: boolean } = {},
) {
  const tbody = $("tx-tbody");
  const empty = $("empty-state");
  const wrapper = document.querySelector<HTMLElement>(".table-wrapper");

  if (items.length === 0) {
    tbody.replaceChildren();
    empty.hidden = false;
    if (opts.resetScroll && wrapper && wrapper.scrollTop > 0) {
      wrapper.scrollTop = 0;
    }
    return;
  }
  empty.hidden = true;

  const prevWinY = window.scrollY;
  const prevWrapTop = wrapper ? wrapper.scrollTop : 0;
  const wrapperIsScrollBox = Boolean(
    wrapper &&
      wrapper.scrollHeight > wrapper.clientHeight + 2 &&
      window.getComputedStyle(wrapper).overflowY !== "visible",
  );

  const nextIdSet = new Set(items.map((t) => t.id));
  const existingById = new Map<string, HTMLTableRowElement>();
  tbody.querySelectorAll<HTMLTableRowElement>("tr[data-tx-id]").forEach((tr) => {
    const id = tr.dataset.txId;
    if (id) existingById.set(id, tr);
  });

  let anchorRow: HTMLTableRowElement | null = null;
  let anchorBeforeTop = 0;
  const viewportTop =
    wrapperIsScrollBox && wrapper ? wrapper.getBoundingClientRect().top + 36 : 56;
  const shouldAnchor =
    !opts.resetScroll &&
    existingById.size > 0 &&
    (wrapperIsScrollBox ? prevWrapTop > 4 : tbody.getBoundingClientRect().top < viewportTop - 4);
  if (shouldAnchor) {
    for (let i = 0; i < tbody.children.length; i++) {
      const candidate = tbody.children[i] as HTMLTableRowElement;
      const cid = candidate.dataset.txId;
      if (!cid || !nextIdSet.has(cid)) continue;
      const rect = candidate.getBoundingClientRect();
      if (rect.bottom > viewportTop + 4) {
        anchorRow = candidate;
        anchorBeforeTop = rect.top;
        break;
      }
    }
  }

  let didMutateStructure = false;
  for (const [id, tr] of existingById) {
    if (!nextIdSet.has(id)) {
      tr.remove();
      existingById.delete(id);
      didMutateStructure = true;
    }
  }

  for (let i = 0; i < items.length; i++) {
    const tx = items[i];
    let tr = existingById.get(tx.id);
    if (tr) {
      updateTransactionRow(tr, tx);
    } else {
      tr = createTransactionRow(tx, newlyArrived.has(tx.id));
      existingById.set(tx.id, tr);
      didMutateStructure = true;
    }

    const currentAtPos = tbody.children[i];
    if (currentAtPos !== tr) {
      tbody.insertBefore(tr, currentAtPos ?? null);
      didMutateStructure = true;
    }
  }

  if (opts.resetScroll) {
    if (wrapper && wrapper.scrollTop > 0) {
      wrapper.scrollTop = 0;
    }
    return;
  }

  if (anchorRow && didMutateStructure) {
    const delta = anchorRow.getBoundingClientRect().top - anchorBeforeTop;
    if (Math.abs(delta) >= 1) {
      if (wrapperIsScrollBox && wrapper && prevWrapTop > 4) {
        wrapper.scrollTop = prevWrapTop + delta;
      } else if (!wrapperIsScrollBox && prevWinY > 4) {
        window.scrollBy(0, delta);
      }
    }
  } else if (!didMutateStructure) {
    if (wrapper && wrapper.scrollTop !== prevWrapTop) {
      wrapper.scrollTop = prevWrapTop;
    }
    if (window.scrollY !== prevWinY) {
      window.scrollTo(window.scrollX, prevWinY);
    }
  }
}

// ---------- Transaction Detail Modal ----------
async function openTxDetail(id: string) {
  const dialog = $<HTMLDialogElement>("tx-detail-dialog");
  const body = $("tx-detail-body");
  body.textContent = "Loading purchase details...";
  if (!dialog.open) dialog.showModal();

  const res = await fetch(`/api/transactions/${encodeURIComponent(id)}`);
  if (!res.ok) {
    body.textContent = "Could not load purchase details.";
    return;
  }
  const tx = (await res.json()) as TransactionDetailResponse;
  renderTxDetail(tx);
}

function renderTxDetail(tx: TransactionDetailResponse) {
  const body = $("tx-detail-body");
  body.replaceChildren();

  const stack = document.createElement("div");
  stack.className = "detail-stack";

  const hero = document.createElement("div");
  hero.className = "detail-hero";

  const heroLeft = document.createElement("div");
  heroLeft.className = "detail-hero-left";
  const projMeta = state.projectsBySlug.get(tx.project_slug);
  if (projMeta?.iconUrl) {
    const img = document.createElement("img");
    img.className = "detail-app-icon";
    img.src = projMeta.iconUrl;
    img.alt = "";
    heroLeft.append(img);
  }
  const heroTitles = document.createElement("div");
  heroTitles.className = "detail-hero-titles";
  const prodEl = document.createElement("div");
  prodEl.className = "detail-product";
  prodEl.textContent = tx.product_name || tx.product_id || "Pro";
  const appMeta = document.createElement("div");
  appMeta.className = "detail-app-meta";
  appMeta.textContent = `${tx.project_name} · ${formatStore(tx.store)}`;
  heroTitles.append(prodEl, appMeta);
  heroLeft.append(heroTitles);

  const typeBadge = document.createElement("span");
  typeBadge.className = `type-badge ${badgeClass(tx.display_type)}`;
  typeBadge.textContent = tx.display_type;

  hero.append(heroLeft, typeBadge);
  stack.append(hero);

  const payout = document.createElement("div");
  payout.className = `detail-payout${tx.price_usd === 0 ? " is-zero" : tx.price_usd < 0 ? " is-negative" : ""}`;

  const bigAmount = document.createElement("div");
  bigAmount.className = `detail-amount-big${tx.price_usd > 0 ? " price-positive" : tx.price_usd < 0 ? " price-negative" : ""}`;
  bigAmount.textContent = tx.price_usd !== 0 ? formatUsd(tx.price_usd) : "$0.00";

  const payoutMeta = document.createElement("div");
  payoutMeta.className = "detail-payout-meta";

  const netLine = document.createElement("div");
  netLine.className = "detail-payout-net";
  if (tx.price_usd !== 0) {
    netLine.textContent = `Est. net ${formatUsd(tx.net_usd)}`;
  } else {
    netLine.textContent = tx.display_type === "Trial" ? "Free trial started" : "No charge";
  }
  payoutMeta.append(netLine);

  const feeBits: string[] = [];
  if (tx.price_local !== null && tx.currency && tx.currency !== "USD") {
    feeBits.push(`${tx.price_local.toFixed(2)} ${tx.currency}`);
  }
  if (tx.price_usd !== 0 && tx.insights) {
    if (tx.insights.commissionPct !== null && tx.insights.commissionPct > 0) {
      feeBits.push(`${(tx.insights.commissionPct * 100).toFixed(1).replace(/\.0$/, "")}% store fee`);
    }
    if (tx.insights.taxPct !== null && tx.insights.taxPct > 0) {
      feeBits.push(`${(tx.insights.taxPct * 100).toFixed(1).replace(/\.0$/, "")}% tax`);
    }
  }
  if (feeBits.length > 0) {
    const subLine = document.createElement("div");
    subLine.textContent = feeBits.join(" · ");
    payoutMeta.append(subLine);
  }

  payout.append(bigAmount, payoutMeta);
  stack.append(payout);

  const reasonRaw = tx.cancel_reason || tx.expiration_reason;
  if (reasonRaw) {
    const alert = document.createElement("div");
    alert.className = "detail-alert";
    const prefix = tx.cancel_reason ? "Cancel reason" : "Expiration reason";
    alert.textContent = `${prefix}: ${formatReasonLabel(reasonRaw)}`;
    stack.append(alert);
  }

  const cards = document.createElement("div");
  cards.className = "detail-cards";

  const insights = tx.insights;
  const src = insights?.source;

  const srcCard = document.createElement("div");
  srcCard.className = "detail-card span-2";
  const srcLabel = document.createElement("div");
  srcLabel.className = "detail-card-label";
  srcLabel.textContent = "Source & Paywall";

  const srcVal = document.createElement("div");
  srcVal.className = "detail-card-value";
  const srcPill = document.createElement("span");
  srcPill.className = `source-badge source-${src?.kind || "organic"}`;
  srcPill.textContent = src?.label || "Organic / Direct";
  srcVal.append(srcPill);

  if (src?.hasMetaCapi) {
    const capiPill = document.createElement("span");
    capiPill.className = "meta-tag meta-tag-meta";
    capiPill.textContent = "Meta CAPI linked";
    srcVal.append(capiPill);
  }

  if (src?.offeringLabel) {
    const offPill = document.createElement("span");
    offPill.className = "meta-tag";
    offPill.textContent = src.offeringLabel;
    srcVal.append(offPill);
  }

  const srcSub = document.createElement("div");
  srcSub.className = "detail-card-sub";
  const srcNotes: string[] = [];
  if (src?.detail) srcNotes.push(src.detail);
  if (src?.offerCode) srcNotes.push(`Offer code: ${src.offerCode}`);
  if (src?.discountPct) srcNotes.push(`${Math.round(src.discountPct * 100)}% discount`);
  if (src?.kind === "organic" && !src.detail) {
    srcNotes.push(
      src.hasMetaCapi
        ? "No campaign attribute in webhook (Meta SDK anonymous ID attached for CAPI matching)."
        : "No referral or ad campaign attribute attached to this RevenueCat customer.",
    );
  }
  srcSub.textContent = srcNotes.join(" · ");
  srcCard.append(srcLabel, srcVal);
  if (srcSub.textContent) srcCard.append(srcSub);
  cards.append(srcCard);

  const custCard = document.createElement("div");
  custCard.className = "detail-card";
  const custLabel = document.createElement("div");
  custLabel.className = "detail-card-label";
  custLabel.textContent = "Customer";
  const custVal = document.createElement("div");
  custVal.className = "detail-card-value";
  custVal.textContent = `${countryFlag(tx.country_code)} ${formatCountryName(tx.country_code)}`;
  const custSub = document.createElement("div");
  custSub.className = "detail-card-sub";
  const isAnon = tx.app_user_id.startsWith("$RCAnonymousID:");
  const custBits = [isAnon ? "Anonymous user" : "Identified account"];
  if (insights?.device) custBits.push(insights.device);
  if (tx.otherApps && tx.otherApps.length > 0) {
    custBits.push(`Also owns ${tx.otherApps.join(", ")}`);
  }
  custSub.textContent = custBits.join(" · ");
  custCard.append(custLabel, custVal, custSub);
  cards.append(custCard);

  const timeCard = document.createElement("div");
  timeCard.className = "detail-card";
  const timeLabel = document.createElement("div");
  timeLabel.className = "detail-card-label";
  timeLabel.textContent = "Timing & Plan";
  const timeVal = document.createElement("div");
  timeVal.className = "detail-card-value";
  timeVal.textContent = formatShortDateTime(tx.event_timestamp_ms);
  const timeSub = document.createElement("div");
  timeSub.className = "detail-card-sub";
  const planBits: string[] = [formatPlanStatus(tx)];
  if (insights?.renewalNumber && insights.renewalNumber > 1) {
    planBits.push(`Renewal #${insights.renewalNumber}`);
  }
  if (insights?.isFamilyShare) {
    planBits.push("Family Share");
  }
  timeSub.textContent = planBits.join(" · ");
  timeCard.append(timeLabel, timeVal, timeSub);
  cards.append(timeCard);

  stack.append(cards);

  if (tx.customerHistory && tx.customerHistory.length > 1) {
    const histSection = document.createElement("div");
    histSection.className = "detail-history";

    const head = document.createElement("div");
    head.className = "detail-section-title";
    const hTitle = document.createElement("span");
    hTitle.textContent = `Customer History (${tx.customerHistory.length} events)`;
    const hLtv = document.createElement("span");
    hLtv.className = "muted small";
    hLtv.textContent = `Total spend ${formatUsd(tx.customerLtvUsd ?? 0)}`;
    head.append(hTitle, hLtv);

    const list = document.createElement("div");
    list.className = "history-list";
    for (const h of tx.customerHistory) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = `history-row${h.id === tx.id ? " is-current" : ""}`;
      if (h.id !== tx.id) {
        row.addEventListener("click", () => void openTxDetail(h.id));
      }

      const left = document.createElement("div");
      left.className = "history-left";
      const hBadge = document.createElement("span");
      hBadge.className = `type-badge ${badgeClass(h.display_type)}`;
      hBadge.textContent = h.display_type;
      const hLabel = document.createElement("span");
      hLabel.className = "small";
      hLabel.textContent =
        h.project_slug !== tx.project_slug ? `${h.project_name} · ${h.product_name}` : h.product_name;
      left.append(hBadge, hLabel);

      const right = document.createElement("div");
      right.className = "history-right";
      const hAmt = document.createElement("span");
      hAmt.className = `small ${h.price_usd > 0 ? "price-positive" : h.price_usd < 0 ? "price-negative" : "muted"}`;
      hAmt.textContent = h.price_usd !== 0 ? formatUsd(h.price_usd) : "-";
      const hTime = document.createElement("span");
      hTime.className = "small muted";
      hTime.textContent = formatShortDateTime(h.event_timestamp_ms);
      right.append(hAmt, hTime);

      row.append(left, right);
      list.append(row);
    }

    histSection.append(head, list);
    stack.append(histSection);
  }

  const actions = document.createElement("div");
  actions.className = "detail-actions";

  if (tx.revenueCatUrl) {
    const rcLink = document.createElement("a");
    rcLink.href = tx.revenueCatUrl;
    rcLink.target = "_blank";
    rcLink.rel = "noopener noreferrer";
    rcLink.className = "btn btn-primary btn-sm";
    rcLink.textContent = "Open in RevenueCat";
    actions.append(rcLink);
  }

  if (insights?.posthogUrl) {
    const phLink = document.createElement("a");
    phLink.href = insights.posthogUrl;
    phLink.target = "_blank";
    phLink.rel = "noopener noreferrer";
    phLink.className = "btn btn-secondary btn-sm";
    phLink.textContent = "Open in PostHog";
    actions.append(phLink);
  }

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn btn-secondary btn-sm";
  copyBtn.textContent = "Copy User ID";
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(tx.app_user_id);
      showToast("User ID copied");
    } catch {
      showToast("Could not copy User ID");
    }
  });
  actions.append(copyBtn);
  stack.append(actions);

  const techDetails = document.createElement("details");
  techDetails.className = "tech-details";
  const summary = document.createElement("summary");
  summary.textContent = "Technical details & raw payload";

  const kvList = document.createElement("div");
  kvList.className = "tech-kv-list";
  const techPairs: Array<[string, string]> = [
    ["App User ID", tx.app_user_id],
    ["Product SKU", tx.product_id || "-"],
    ["Raw Event Type", tx.event_type],
    ["Transaction ID", tx.transaction_id || "-"],
    ["Purchased At", formatFullTimestamp(tx.purchased_at_ms)],
    ["Expires At", tx.expiration_at_ms ? formatFullTimestamp(tx.expiration_at_ms) : "No expiration"],
    ["ATT Status", insights?.attStatus || "-"],
    ["Telegram Alert", tx.telegram_notified ? "Sent" : "Not sent"],
  ];
  if (insights?.posthogUserId) {
    techPairs.push(["PostHog ID", insights.posthogUserId]);
  }
  for (const [k, v] of techPairs) {
    const item = document.createElement("div");
    item.className = "tech-kv";
    const dk = document.createElement("span");
    dk.className = "tech-k";
    dk.textContent = k;
    const dv = document.createElement("span");
    dv.className = "tech-v mono";
    dv.textContent = v;
    item.append(dk, dv);
    kvList.append(item);
  }

  const pre = document.createElement("pre");
  pre.className = "raw-json";
  pre.textContent = JSON.stringify(tx.raw ?? {}, null, 2);

  techDetails.append(summary, kvList, pre);
  stack.append(techDetails);

  body.append(stack);
}

// ---------- Settings Modal (RevenueCat Sync + Telegram + Passkeys) ----------
async function openSettingsModal() {
  const dialog = $<HTMLDialogElement>("settings-dialog");
  $("rc-feedback").textContent = "";
  $("tg-feedback").textContent = "";
  $("passkey-feedback").textContent = "";
  dialog.showModal();
  await loadSettings();
}

async function loadSettings() {
  const res = await fetch("/api/settings");
  if (!res.ok) return;
  const data = (await res.json()) as SettingsResponse;

  // RevenueCat Metrics Sync
  const rcPill = $("rc-status-pill");
  const rcSyncBtn = $<HTMLButtonElement>("rc-sync-btn");
  if (data.revenueCat?.apiKeyConfigured) {
    const ago = data.revenueCat.lastSyncedAtMs
      ? ` · ${formatRelativeTime(data.revenueCat.lastSyncedAtMs)}`
      : "";
    rcPill.textContent = `Auto-sync live (${data.revenueCat.apiKeyPreview || "set"})${ago}`;
    rcPill.className = "status-pill ok";
    rcSyncBtn.disabled = false;
  } else {
    const snap = data.revenueCat?.lastSyncedAtMs
      ? `Snapshot ${formatRelativeTime(data.revenueCat.lastSyncedAtMs)}`
      : "Key not set";
    rcPill.textContent = snap;
    rcPill.className = "status-pill warn";
    rcSyncBtn.disabled = true;
  }

  // Telegram (optional)
  const pill = $("tg-status-pill");
  if (data.telegram) {
    if (data.telegram.botTokenConfigured && data.telegram.chatIdConfigured) {
      pill.textContent = `Connected (${data.telegram.chatIdPreview})`;
      pill.className = "status-pill ok";
    } else if (data.telegram.botTokenConfigured) {
      pill.textContent = "Bot ready, send /start";
      pill.className = "status-pill warn";
    } else {
      pill.textContent = "Bot token not set";
      pill.className = "status-pill warn";
    }

    const prefs = data.telegram.prefs;
    ($<HTMLInputElement>("pref-enabled")).checked = prefs.enabled;
    ($<HTMLInputElement>("pref-new_trial")).checked = prefs.new_trial;
    ($<HTMLInputElement>("pref-lifetime")).checked = prefs.lifetime;
    ($<HTMLInputElement>("pref-paid_initial")).checked = prefs.paid_initial;
    ($<HTMLInputElement>("pref-trial_conversion")).checked = prefs.trial_conversion;
    ($<HTMLInputElement>("pref-renewal")).checked = prefs.renewal;
    ($<HTMLInputElement>("pref-refund")).checked = prefs.refund;
    ($<HTMLInputElement>("pref-cancellation")).checked = prefs.cancellation;
    ($<HTMLInputElement>("pref-billing_issue")).checked = prefs.billing_issue;
    ($<HTMLInputElement>("pref-timezone")).value = prefs.timezone;
  } else {
    pill.textContent = "Not enabled";
    pill.className = "status-pill warn";
  }

  const list = $("passkey-list");
  list.replaceChildren();
  for (const pk of data.passkeys) {
    const row = document.createElement("div");
    row.className = "passkey-row";

    const left = document.createElement("div");
    const name = document.createElement("div");
    name.className = "passkey-name";
    name.textContent = pk.name + (pk.backedUp ? " · Synced" : "");
    const meta = document.createElement("div");
    meta.className = "small muted";
    meta.textContent = `Added ${formatFullTimestamp(pk.createdAtMs)}${
      pk.lastUsedAtMs ? ` · Last used ${formatRelativeTime(pk.lastUsedAtMs)}` : ""
    }`;
    left.append(name, meta);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger btn-sm";
    delBtn.textContent = "Remove";
    delBtn.disabled = data.passkeys.length <= 1;
    delBtn.addEventListener("click", async () => {
      const r = await fetch(`/api/auth/passkeys/${encodeURIComponent(pk.id)}`, {
        method: "DELETE",
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) {
        $("passkey-feedback").textContent = j.error || "Could not remove passkey.";
        return;
      }
      $("passkey-feedback").textContent = "Passkey removed.";
      await loadSettings();
    });

    row.append(left, delBtn);
    list.append(row);
  }
}

// ---------- Polling ----------
function startPolling() {
  stopPolling();
  if (!state.autoRefresh) return;
  state.pollTimer = window.setInterval(() => {
    if (!document.hidden && state.offset === 0) {
      void fetchTransactions({ silent: true });
    }
  }, 15_000);
}

function stopPolling() {
  if (state.pollTimer !== null) {
    window.clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

async function enterDashboard() {
  showView("app");
  state.offset = 0;
  await fetchTransactions();
  startPolling();
}

// ---------- Formatters ----------
function formatUsd(n: number): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}$${Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function countryFlag(code: string | null): string {
  if (!code || !/^[A-Z]{2}$/.test(code.toUpperCase())) return "🌐";
  const up = code.toUpperCase();
  return String.fromCodePoint(0x1f1e6 + up.charCodeAt(0) - 65, 0x1f1e6 + up.charCodeAt(1) - 65);
}

function formatCountryName(code: string | null): string {
  if (!code) return "Unknown country";
  const up = code.toUpperCase();
  return regionNames?.of(up) || up;
}

function maskId(id: string): string {
  const clean = id.replace(/^\$RCAnonymousID:/, "");
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

function formatStore(store: string | null): string {
  switch ((store || "").toUpperCase()) {
    case "APP_STORE":
      return "App Store";
    case "MAC_APP_STORE":
      return "Mac App Store";
    case "PLAY_STORE":
      return "Google Play";
    case "STRIPE":
      return "Stripe";
    case "PROMOTIONAL":
      return "Promotional";
    default:
      return store || "Store";
  }
}

function formatReasonLabel(reason: string): string {
  switch (reason.toUpperCase()) {
    case "UNSUBSCRIBE":
      return "Unsubscribed";
    case "BILLING_ERROR":
      return "Billing error";
    case "CUSTOMER_SUPPORT":
      return "Support refund";
    case "DEVELOPER_INITIATED":
      return "Developer initiated";
    case "PRICE_INCREASE":
      return "Price increase";
    case "SUBSCRIPTION_PAUSED":
      return "Paused";
    default:
      return reason
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function formatPlanStatus(tx: TransactionItem): string {
  if (!tx.expiration_at_ms) {
    return tx.display_type === "One Time" ? "Lifetime · Never expires" : "No expiration";
  }
  const now = Date.now();
  const rel = formatRelativeTime(tx.expiration_at_ms);
  if (tx.display_type === "Canceled" || tx.display_type === "Trial Canceled") {
    return tx.expiration_at_ms > now ? `Ends ${rel}` : `Ended ${rel}`;
  }
  if (tx.display_type === "Expired" || tx.display_type === "Refund") {
    return `Ended ${rel}`;
  }
  if (tx.display_type === "Trial") {
    return tx.expiration_at_ms > now ? `Converts ${rel}` : `Trial ended ${rel}`;
  }
  return tx.expiration_at_ms > now ? `Renews ${rel}` : `Expired ${rel}`;
}

function badgeClass(displayType: string): string {
  switch (displayType) {
    case "One Time":
      return "type-onetime";
    case "Trial":
      return "type-trial";
    case "Purchase":
    case "Trial Converted":
    case "Renewal":
    case "Uncanceled":
      return "type-paid";
    case "Trial Canceled":
    case "Canceled":
    case "Refund":
    case "Billing Issue":
      return "type-cancel";
    default:
      return "type-neutral";
  }
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function formatRelativeTime(ms: number): string {
  const diffSec = Math.round((ms - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return diffSec <= 0 ? "just now" : "in a few seconds";
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), "day");
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatShortDateTime(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatFullTimestamp(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

// ---------- Wire Events & Boot ----------
function bindEvents() {
  // Setup form
  $<HTMLFormElement>("setup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("setup-error", null);
    const btn = $<HTMLButtonElement>("setup-submit-btn");
    const setupToken = $<HTMLInputElement>("setup-token-input").value.trim();
    const deviceName = $<HTMLInputElement>("setup-device-name").value.trim();

    btn.disabled = true;
    btn.textContent = "Waiting for Touch ID / Face ID...";
    try {
      const result = await registerPasskey({ setupToken, deviceName, promotion: true });
      if (!result.ok) {
        showError("setup-error", result.error || "Passkey registration failed.");
        return;
      }
      showToast("Passkey registered");
      await enterDashboard();
    } finally {
      btn.disabled = false;
      btn.textContent = "Register Touch ID / Face ID";
    }
  });

  // Login button
  $("login-passkey-btn").addEventListener("click", () => void triggerExplicitLogin());

  // Topbar actions
  $("refresh-btn").addEventListener("click", () => void fetchTransactions());
  $("metrics-sync-pill").addEventListener("click", () => void openSettingsModal());

  $("export-btn").addEventListener("click", () => {
    const params = buildQueryParams(false);
    window.location.href = `/api/transactions/export.csv?${params.toString()}`;
  });

  $("settings-btn").addEventListener("click", () => void openSettingsModal());

  $("logout-btn").addEventListener("click", async () => {
    stopPolling();
    await fetch("/api/auth/logout", { method: "POST" });
    showView("login");
    void initConditionalLogin();
  });

  $("live-status-btn").addEventListener("click", () => {
    state.autoRefresh = !state.autoRefresh;
    $("live-status-btn").setAttribute("aria-pressed", String(state.autoRefresh));
    $("live-dot").classList.toggle("paused", !state.autoRefresh);
    $("live-pill-label").textContent = state.autoRefresh ? "Live" : "Paused";
    if (state.autoRefresh) startPolling();
    else stopPolling();
  });

  // Interactive Overview Metric Cards
  document.querySelectorAll<HTMLElement>(".metric-card[data-metric-filter]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest(".spark-tray")) return;
      const targetType = card.dataset.metricFilter || "all";
      state.type = state.type === targetType ? "all" : targetType;
      state.offset = 0;
      selectInsightTab("transactions");
      void fetchTransactions({ resetScroll: true });
    });
  });

  document.querySelectorAll<HTMLElement>(".metric-card[data-metric-tab]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest(".spark-tray")) return;
      const tab = (card.dataset.metricTab || "portfolio") as InsightTab;
      selectInsightTab(tab);
      $("tab-portfolio").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  });

  // Clear filters button
  $("clear-filters-btn").addEventListener("click", () => {
    state.project = "all";
    state.type = "all";
    state.q = "";
    $<HTMLInputElement>("search-input").value = "";
    state.offset = 0;
    void fetchTransactions({ resetScroll: true });
  });

  // Workspace accessible tabs (Recent transactions | Apps breakdown | Converting soon)
  const tabOrder: InsightTab[] = ["transactions", "portfolio", "converting"];
  const tabEls: Record<InsightTab, HTMLButtonElement> = {
    transactions: $<HTMLButtonElement>("tab-transactions"),
    portfolio: $<HTMLButtonElement>("tab-portfolio"),
    converting: $<HTMLButtonElement>("tab-converting"),
  };
  for (const tabKey of tabOrder) {
    const el = tabEls[tabKey];
    el.addEventListener("click", () => selectInsightTab(tabKey));
    el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const curIdx = tabOrder.indexOf(state.insightTab);
        const nextIdx = (curIdx + (e.key === "ArrowRight" ? 1 : -1) + tabOrder.length) % tabOrder.length;
        const nextTab = tabOrder[nextIdx];
        selectInsightTab(nextTab);
        tabEls[nextTab].focus();
      }
    });
  }

  // Range pills (resets userWindow to "auto" so wide ranges automatically sync)
  document.querySelectorAll<HTMLButtonElement>(".pill[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const range = btn.dataset.range as DateRangeKey;
      state.range = range;
      state.userWindow = "auto";
      state.offset = 0;

      const customWrap = $("custom-date-wrap");
      customWrap.hidden = range !== "custom";
      if (range === "custom") {
        const todayIso = new Date().toISOString().slice(0, 10);
        if (!$<HTMLInputElement>("date-from").value) $<HTMLInputElement>("date-from").value = todayIso;
        if (!$<HTMLInputElement>("date-to").value) $<HTMLInputElement>("date-to").value = todayIso;
      }
      void fetchTransactions({ resetScroll: true });
    });
  });

  $("date-from").addEventListener("change", () => {
    state.offset = 0;
    void fetchTransactions({ resetScroll: true });
  });
  $("date-to").addEventListener("change", () => {
    state.offset = 0;
    void fetchTransactions({ resetScroll: true });
  });

  // Type filter & search
  $<HTMLSelectElement>("type-filter").addEventListener("change", (e) => {
    state.type = (e.target as HTMLSelectElement).value;
    state.offset = 0;
    void fetchTransactions({ resetScroll: true });
  });

  $<HTMLInputElement>("search-input").addEventListener("input", (e) => {
    state.q = (e.target as HTMLInputElement).value;
    if (state.searchTimer) window.clearTimeout(state.searchTimer);
    state.searchTimer = window.setTimeout(() => {
      state.offset = 0;
      void fetchTransactions({ resetScroll: true });
    }, 240);
  });

  // Sortable Transaction Table Headers
  document.querySelectorAll<HTMLButtonElement>(".th-sort-btn[data-sort-col]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const col = btn.dataset.sortCol as SortCol;
      const th = btn.closest("th");
      if (!th) return;

      if (state.sortCol === col) {
        state.sortDir = state.sortDir === "ascending" ? "descending" : "ascending";
      } else {
        state.sortCol = col;
        state.sortDir = col === "time" || col === "amount" ? "descending" : "ascending";
      }

      document.querySelectorAll("#tx-table thead th").forEach((h) => h.removeAttribute("aria-sort"));
      th.setAttribute("aria-sort", state.sortDir);

      const sorted = getSortedItems(state.items);
      renderTable(sorted, new Set(), { resetScroll: true });
      setTextIfChanged(
        $("tx-sort-status"),
        `Sorted by ${btn.textContent?.trim() || col}, ${state.sortDir}, ${sorted.length} rows`,
      );
    });
  });

  // Mask toggle (eye icon in App User ID header)
  $("toggle-mask-btn").addEventListener("click", () => {
    state.unmaskIds = !state.unmaskIds;
    const btn = $("toggle-mask-btn");
    btn.setAttribute("aria-pressed", String(state.unmaskIds));
    btn.title = state.unmaskIds ? "Mask App User IDs" : "Show full App User IDs";
    renderPortfolioSection();
    renderTable(getSortedItems(state.items), new Set());
  });

  // Load more
  $("load-more-btn").addEventListener("click", () => {
    state.offset += state.limit;
    void fetchTransactions({ append: true });
  });

  // Keyboard shortcuts ("/" to search, "r" to refresh)
  document.addEventListener("keydown", (e) => {
    if ($("app-view").hidden) return;
    if (document.querySelector("dialog[open]")) return;
    const target = e.target as HTMLElement | null;
    const isInput =
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);

    if (e.key === "/" && !isInput && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      $<HTMLInputElement>("search-input").focus();
      return;
    }
    if (e.key === "Escape" && target?.id === "search-input") {
      const input = target as HTMLInputElement;
      if (input.value) {
        input.value = "";
        state.q = "";
        state.offset = 0;
        void fetchTransactions({ resetScroll: true });
      }
      input.blur();
      return;
    }
    if ((e.key === "r" || e.key === "R") && !isInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      showToast("Refreshing stream...");
      void fetchTransactions();
    }
  });

  // Dialog backdrop & close buttons
  document.querySelectorAll<HTMLDialogElement>("dialog.modal").forEach((dialog) => {
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.querySelectorAll("[data-close-dialog]").forEach((btn) => {
      btn.addEventListener("click", () => dialog.close());
    });
  });

  // Settings: RevenueCat Metrics Sync
  $("rc-save-btn").addEventListener("click", async () => {
    const keyInput = $<HTMLInputElement>("rc-api-key");
    const apiKey = keyInput.value.trim();
    if (!apiKey) {
      $("rc-feedback").textContent = "Paste a RevenueCat v2 secret API key (sk_...) first.";
      return;
    }
    $("rc-feedback").textContent = "Verifying & syncing 28-day metrics across your apps...";
    const res = await fetch("/api/settings/revenuecat", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      $("rc-feedback").textContent = j.error || "Could not save RevenueCat key.";
      return;
    }
    keyInput.value = "";
    $("rc-feedback").textContent = "Saved & synced all projects.";
    await loadSettings();
    void fetchTransactions({ silent: true });
  });

  $("rc-sync-btn").addEventListener("click", async () => {
    $("rc-feedback").textContent = "Syncing latest metrics from RevenueCat...";
    const res = await fetch("/api/settings/revenuecat/sync", { method: "POST" });
    const j = (await res.json().catch(() => ({}))) as {
      error?: string;
      syncedProjects?: number;
      rowsUpserted?: number;
    };
    if (!res.ok) {
      $("rc-feedback").textContent = j.error || "Sync failed.";
      return;
    }
    $("rc-feedback").textContent = `Synced ${j.syncedProjects ?? 0} apps (${j.rowsUpserted ?? 0} daily points).`;
    await loadSettings();
    void fetchTransactions({ silent: true });
  });

  // Settings: Telegram
  $("tg-save-btn").addEventListener("click", async () => {
    $("tg-feedback").textContent = "Saving...";
    const res = await fetch("/api/settings/telegram", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatId: $<HTMLInputElement>("tg-chat-id").value.trim() || undefined,
        prefs: {
          enabled: $<HTMLInputElement>("pref-enabled").checked,
          new_trial: $<HTMLInputElement>("pref-new_trial").checked,
          lifetime: $<HTMLInputElement>("pref-lifetime").checked,
          paid_initial: $<HTMLInputElement>("pref-paid_initial").checked,
          trial_conversion: $<HTMLInputElement>("pref-trial_conversion").checked,
          renewal: $<HTMLInputElement>("pref-renewal").checked,
          refund: $<HTMLInputElement>("pref-refund").checked,
          cancellation: $<HTMLInputElement>("pref-cancellation").checked,
          billing_issue: $<HTMLInputElement>("pref-billing_issue").checked,
          timezone: $<HTMLInputElement>("pref-timezone").value.trim(),
        },
      }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      $("tg-feedback").textContent = j.error || "Failed to save.";
      return;
    }
    $<HTMLInputElement>("tg-chat-id").value = "";
    $("tg-feedback").textContent = "Saved.";
    await loadSettings();
  });

  $("tg-detect-btn").addEventListener("click", async () => {
    $("tg-feedback").textContent = "Checking recent bot messages...";
    const res = await fetch("/api/settings/telegram/detect-chat", { method: "POST" });
    const j = (await res.json().catch(() => ({}))) as {
      error?: string;
      label?: string;
      chatId?: string;
    };
    if (!res.ok) {
      $("tg-feedback").textContent = j.error|| "Could not detect chat ID.";
      return;
    }
    $("tg-feedback").textContent = `Connected to ${j.label} (${j.chatId}).`;
    await loadSettings();
  });

  $("tg-test-btn").addEventListener("click", async () => {
    $("tg-feedback").textContent = "Sending test message...";
    const res = await fetch("/api/settings/telegram/test", { method: "POST" });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    $("tg-feedback").textContent = res.ok ? "Test sent to Telegram." : j.error || "Test failed.";
  });

  // Settings: Add another passkey
  $("add-passkey-btn").addEventListener("click", async () => {
    $("passkey-feedback").textContent = "Follow your device prompt...";
    const result = await registerPasskey({ promotion: false });
    if (!result.ok) {
      $("passkey-feedback").textContent = result.error || "Could not add passkey.";
      return;
    }
    $("passkey-feedback").textContent = "New passkey added.";
    await loadSettings();
  });
}

async function boot() {
  restoreStateFromUrl();
  bindEvents();

  const url = new URL(window.location.href);
  const setupParam = url.searchParams.get("setup");
  if (setupParam) {
    $<HTMLInputElement>("setup-token-input").value = setupParam;
    url.searchParams.delete("setup");
    window.history.replaceState({}, "", url.pathname + url.search);
  }

  const statusRes = await fetch("/api/auth/status");
  const status = (await statusRes.json()) as AuthStatus;

  if (status.authenticated) {
    await enterDashboard();
    return;
  }

  if (!status.hasPasskeys) {
    showView("setup");
    return;
  }

  showView("login");
  void initConditionalLogin();
}

void boot();
