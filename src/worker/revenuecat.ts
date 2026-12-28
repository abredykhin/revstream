import { timingSafeStringEqual } from "./crypto";
import type { Env } from "./env";
import { getProjectBySlug, resolveProjects, type ProjectMeta } from "./projects";

export interface RevenueCatWebhookPayload {
  api_version?: string;
  event?: RevenueCatEvent;
}

export interface RevenueCatEvent {
  id?: string;
  type?: string;
  app_id?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  product_id?: string;
  entitlement_ids?: string[] | null;
  entitlement_id?: string | null;
  period_type?: string | null;
  purchased_at_ms?: number | null;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number | null;
  environment?: string | null;
  store?: string | null;
  country_code?: string | null;
  currency?: string | null;
  price?: number | null;
  price_in_purchased_currency?: number | null;
  takehome_percentage?: number | null;
  commission_percentage?: number | null;
  tax_percentage?: number | null;
  is_trial_conversion?: boolean | null;
  cancel_reason?: string | null;
  expiration_reason?: string | null;
  transaction_id?: string | null;
  original_transaction_id?: string | null;
  renewal_number?: number | null;
  offer_code?: string | null;
  presented_offering_id?: string | null;
}

export type DisplayType =
  | "One Time"
  | "Trial"
  | "Purchase"
  | "Trial Converted"
  | "Renewal"
  | "Trial Canceled"
  | "Canceled"
  | "Refund"
  | "Uncanceled"
  | "Billing Issue"
  | "Expired"
  | "Product Change"
  | "Paused"
  | "Extended"
  | "Transfer"
  | "Event";

export interface ParsedTransaction {
  id: string;
  project_slug: string;
  project_name: string;
  project_id: string;
  event_type: string;
  display_type: DisplayType;
  app_user_id: string;
  original_app_user_id: string | null;
  store: string | null;
  environment: string;
  product_id: string | null;
  entitlement_ids: string;
  period_type: string | null;
  is_trial_conversion: number;
  country_code: string | null;
  currency: string | null;
  price_usd: number;
  price_local: number | null;
  takehome_percentage: number | null;
  commission_percentage: number | null;
  tax_percentage: number | null;
  net_usd: number;
  cancel_reason: string | null;
  expiration_reason: string | null;
  transaction_id: string | null;
  original_transaction_id: string | null;
  purchased_at_ms: number;
  expiration_at_ms: number | null;
  event_timestamp_ms: number;
  received_at_ms: number;
  raw_json: string;
}

const MAX_WEBHOOK_BYTES = 256 * 1024;

export function classifyEvent(ev: RevenueCatEvent): DisplayType {
  const type = (ev.type || "").toUpperCase();
  const period = (ev.period_type || "").toUpperCase();
  const priceUsd = typeof ev.price === "number" ? ev.price : 0;
  const cancelReason = (ev.cancel_reason || "").toUpperCase();

  switch (type) {
    case "NON_RENEWING_PURCHASE":
      return "One Time";
    case "INITIAL_PURCHASE":
      if (period === "TRIAL") return "Trial";
      if (!ev.expiration_at_ms && (ev.product_id || "").toLowerCase().includes("lifetime")) {
        return "One Time";
      }
      return "Purchase";
    case "RENEWAL":
      return ev.is_trial_conversion ? "Trial Converted" : "Renewal";
    case "CANCELLATION":
      if (cancelReason === "CUSTOMER_SUPPORT" || priceUsd < 0) return "Refund";
      if (period === "TRIAL") return "Trial Canceled";
      return "Canceled";
    case "UNCANCELLATION":
      return "Uncanceled";
    case "BILLING_ISSUE":
      return "Billing Issue";
    case "EXPIRATION":
      return "Expired";
    case "PRODUCT_CHANGE":
      return "Product Change";
    case "SUBSCRIPTION_PAUSED":
      return "Paused";
    case "SUBSCRIPTION_EXTENDED":
      return "Extended";
    case "TRANSFER":
      return "Transfer";
    default:
      return "Event";
  }
}

export function computeNetUsd(ev: RevenueCatEvent, priceUsd: number): number {
  if (!Number.isFinite(priceUsd) || priceUsd === 0) return 0;
  if (typeof ev.commission_percentage === "number" || typeof ev.tax_percentage === "number") {
    const tax = typeof ev.tax_percentage === "number" ? ev.tax_percentage : 0;
    const commission = typeof ev.commission_percentage === "number" ? ev.commission_percentage : 0;
    const takehome = Math.max(0, Math.min(1, 1 - tax - commission));
    return roundCents(priceUsd * takehome);
  }
  if (typeof ev.takehome_percentage === "number") {
    return roundCents(priceUsd * ev.takehome_percentage);
  }
  // 85% Small Business Program fallback when RevenueCat omits takehome fields
  return roundCents(priceUsd * 0.85);
}

function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseRevenueCatEvent(
  payload: RevenueCatWebhookPayload,
  project: ProjectMeta,
  rawJson: string,
  nowMs = Date.now(),
): ParsedTransaction | null {
  const ev = payload.event;
  if (!ev || !ev.type) return null;

  const eventType = ev.type.toUpperCase();
  const id = ev.id && ev.id.trim().length > 0 ? ev.id.trim() : crypto.randomUUID();
  const eventTs =
    typeof ev.event_timestamp_ms === "number" && Number.isFinite(ev.event_timestamp_ms)
      ? Math.trunc(ev.event_timestamp_ms)
      : nowMs;
  const purchasedTs =
    typeof ev.purchased_at_ms === "number" && Number.isFinite(ev.purchased_at_ms)
      ? Math.trunc(ev.purchased_at_ms)
      : eventTs;
  const expirationTs =
    typeof ev.expiration_at_ms === "number" && Number.isFinite(ev.expiration_at_ms)
      ? Math.trunc(ev.expiration_at_ms)
      : null;

  const priceUsd =
    typeof ev.price === "number" && Number.isFinite(ev.price) ? roundCents(ev.price) : 0;
  const priceLocal =
    typeof ev.price_in_purchased_currency === "number" &&
    Number.isFinite(ev.price_in_purchased_currency)
      ? roundCents(ev.price_in_purchased_currency)
      : null;

  const entitlements = Array.isArray(ev.entitlement_ids)
    ? ev.entitlement_ids
    : ev.entitlement_id
      ? [ev.entitlement_id]
      : [];

  return {
    id,
    project_slug: project.slug,
    project_name: project.name,
    project_id: project.id,
    event_type: eventType,
    display_type: classifyEvent(ev),
    app_user_id: ev.app_user_id || ev.original_app_user_id || "unknown",
    original_app_user_id: ev.original_app_user_id ?? null,
    store: ev.store ?? null,
    environment: (ev.environment || "PRODUCTION").toUpperCase(),
    product_id: ev.product_id ?? null,
    entitlement_ids: JSON.stringify(entitlements),
    period_type: ev.period_type ? ev.period_type.toUpperCase() : null,
    is_trial_conversion: ev.is_trial_conversion ? 1 : 0,
    country_code: ev.country_code ? ev.country_code.toUpperCase() : null,
    currency: ev.currency ? ev.currency.toUpperCase() : null,
    price_usd: priceUsd,
    price_local: priceLocal,
    takehome_percentage: typeof ev.takehome_percentage === "number" ? ev.takehome_percentage : null,
    commission_percentage:
      typeof ev.commission_percentage === "number" ? ev.commission_percentage : null,
    tax_percentage: typeof ev.tax_percentage === "number" ? ev.tax_percentage : null,
    net_usd: computeNetUsd(ev, priceUsd),
    cancel_reason: ev.cancel_reason ?? null,
    expiration_reason: ev.expiration_reason ?? null,
    transaction_id: ev.transaction_id ?? null,
    original_transaction_id: ev.original_transaction_id ?? null,
    purchased_at_ms: purchasedTs,
    expiration_at_ms: expirationTs,
    event_timestamp_ms: eventTs,
    received_at_ms: nowMs,
    raw_json: rawJson,
  };
}

export function formatStoreName(store: string | null): string {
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
    case "RC_BILLING":
      return "RC Billing";
    default:
      return store || "Store";
  }
}

export function countryCodeToFlag(code: string | null): string {
  if (!code || !/^[A-Z]{2}$/.test(code.toUpperCase())) return "🌐";
  const upper = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65,
  );
}

export function maskAppUserId(id: string): string {
  const clean = id.replace(/^\$RCAnonymousID:/, "");
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export async function handleRevenueCatWebhook(
  request: Request,
  env: Env,
  projectSlug: string,
  urlSecret: string | undefined,
  onInserted?: (tx: ParsedTransaction) => void,
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const projects = resolveProjects(env);
  const project = getProjectBySlug(projectSlug, projects);
  if (!project) {
    return Response.json({ error: "Unknown project" }, { status: 404 });
  }

  const authHeader = request.headers.get("Authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : authHeader.trim();
  const [urlOk, headerOk] = await Promise.all([
    timingSafeStringEqual(urlSecret || "", env.WEBHOOK_SECRET || ""),
    timingSafeStringEqual(bearerToken, env.WEBHOOK_SECRET || ""),
  ]);

  if (!urlOk && !headerOk) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("Content-Length") || "0");
  if (contentLength > MAX_WEBHOOK_BYTES) {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }

  const rawText = await request.text();
  if (new TextEncoder().encode(rawText).byteLength > MAX_WEBHOOK_BYTES) {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }

  let payload: RevenueCatWebhookPayload;
  try {
    payload = JSON.parse(rawText) as RevenueCatWebhookPayload;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const rawType = (payload.event?.type || "").toUpperCase();
  if (rawType === "TEST") {
    return Response.json({ ok: true, ignored: "TEST" });
  }

  const tx = parseRevenueCatEvent(payload, project, rawText);
  if (!tx) {
    return Response.json({ error: "Missing event payload" }, { status: 400 });
  }

  const allowSandbox = (env.ALLOW_SANDBOX || "").toLowerCase() === "true";
  if (tx.environment !== "PRODUCTION" && !allowSandbox) {
    return Response.json({ ok: true, ignored: tx.environment });
  }

  const insertResult = await env.DB
    .prepare(
      `INSERT OR IGNORE INTO transactions (
        id, project_slug, project_name, project_id, event_type, display_type,
        app_user_id, original_app_user_id, store, environment, product_id, entitlement_ids,
        period_type, is_trial_conversion, country_code, currency, price_usd, price_local,
        takehome_percentage, commission_percentage, tax_percentage, net_usd,
        cancel_reason, expiration_reason, transaction_id, original_transaction_id,
        purchased_at_ms, expiration_at_ms, event_timestamp_ms, received_at_ms, raw_json
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?
      )`,
    )
    .bind(
      tx.id,
      tx.project_slug,
      tx.project_name,
      tx.project_id,
      tx.event_type,
      tx.display_type,
      tx.app_user_id,
      tx.original_app_user_id,
      tx.store,
      tx.environment,
      tx.product_id,
      tx.entitlement_ids,
      tx.period_type,
      tx.is_trial_conversion,
      tx.country_code,
      tx.currency,
      tx.price_usd,
      tx.price_local,
      tx.takehome_percentage,
      tx.commission_percentage,
      tx.tax_percentage,
      tx.net_usd,
      tx.cancel_reason,
      tx.expiration_reason,
      tx.transaction_id,
      tx.original_transaction_id,
      tx.purchased_at_ms,
      tx.expiration_at_ms,
      tx.event_timestamp_ms,
      tx.received_at_ms,
      tx.raw_json,
    )
    .run();

  const inserted = (insertResult.meta?.changes ?? 0) > 0;
  if (inserted && onInserted) {
    onInserted(tx);
  }

  return Response.json({ ok: true, id: tx.id, deduplicated: !inserted });
}
