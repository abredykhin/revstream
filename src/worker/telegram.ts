import type { Env } from "./env";
import { formatProductName, resolveProjects } from "./projects";
import {
  countryCodeToFlag,
  formatStoreName,
  maskAppUserId,
  type ParsedTransaction,
} from "./revenuecat";

export interface TelegramPreferences {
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
}

export const DEFAULT_TELEGRAM_PREFS: TelegramPreferences = {
  enabled: true,
  new_trial: true,
  lifetime: true,
  paid_initial: true,
  trial_conversion: true,
  renewal: false,
  cancellation: false,
  refund: true,
  billing_issue: false,
  timezone: "America/Los_Angeles",
};

export function getPublicDashboardUrl(env: Pick<Env, "PUBLIC_URL" | "RP_ID">): string {
  const configured = env.PUBLIC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const rpId = env.RP_ID?.trim();
  return rpId ? `https://${rpId}` : "https://revstream.example.com";
}

export async function getTelegramPrefs(
  db: D1Database,
  defaultTz: string,
): Promise<TelegramPreferences> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = 'telegram_prefs'")
    .first<{ value: string }>();
  if (!row) {
    return { ...DEFAULT_TELEGRAM_PREFS, timezone: defaultTz || DEFAULT_TELEGRAM_PREFS.timezone };
  }
  try {
    const parsed = JSON.parse(row.value) as Partial<TelegramPreferences>;
    return {
      ...DEFAULT_TELEGRAM_PREFS,
      timezone: defaultTz || DEFAULT_TELEGRAM_PREFS.timezone,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_TELEGRAM_PREFS, timezone: defaultTz || DEFAULT_TELEGRAM_PREFS.timezone };
  }
}

export async function saveTelegramPrefs(
  db: D1Database,
  prefs: TelegramPreferences,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at_ms)
       VALUES ('telegram_prefs', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at_ms = excluded.updated_at_ms`,
    )
    .bind(JSON.stringify(prefs), Date.now())
    .run();
}

export async function getTelegramChatId(env: Env): Promise<string | null> {
  if (env.TELEGRAM_CHAT_ID && env.TELEGRAM_CHAT_ID.trim()) {
    return env.TELEGRAM_CHAT_ID.trim();
  }
  const row = await env.DB
    .prepare("SELECT value FROM settings WHERE key = 'telegram_chat_id'")
    .first<{ value: string }>();
  return row?.value?.trim() || null;
}

export function shouldNotifyTelegram(
  tx: ParsedTransaction,
  prefs: TelegramPreferences,
): boolean {
  if (!prefs.enabled) return false;
  switch (tx.display_type) {
    case "Trial":
      return prefs.new_trial;
    case "One Time":
      return prefs.lifetime;
    case "Purchase":
      return prefs.paid_initial;
    case "Trial Converted":
      return prefs.trial_conversion;
    case "Renewal":
      return prefs.renewal;
    case "Trial Canceled":
    case "Canceled":
      return prefs.cancellation;
    case "Refund":
      return prefs.refund;
    case "Billing Issue":
      return prefs.billing_issue;
    default:
      return false;
  }
}

export function startOfTodayMs(timeZone: string, nowMs = Date.now()): number {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "America/Los_Angeles";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(nowMs));

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const year = get("year");
  const month = get("month");
  const day = get("day");

  const approxUtc = Date.UTC(year, month - 1, day, 0, 0, 0);
  const offset = getTimeZoneOffsetMs(safeTz, approxUtc);
  const adjusted = approxUtc - offset;
  const offset2 = getTimeZoneOffsetMs(safeTz, adjusted);
  return approxUtc - offset2;
}

function getTimeZoneOffsetMs(timeZone: string, utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const hour = get("hour") === 24 ? 0 : get("hour");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour,
    get("minute"),
    get("second"),
  );
  return asUtc - utcMs;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function badgeEmoji(displayType: string): string {
  switch (displayType) {
    case "One Time":
      return "💎";
    case "Trial":
      return "🧪";
    case "Purchase":
      return "💰";
    case "Trial Converted":
      return "🎉";
    case "Renewal":
      return "🔄";
    case "Refund":
      return "↩️";
    case "Trial Canceled":
    case "Canceled":
      return "⚠️";
    case "Billing Issue":
      return "🚨";
    default:
      return "📌";
  }
}

function formatUsd(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}$${Math.abs(amount).toFixed(2)}`;
}

async function fetchRunningSummaries(db: D1Database, timeZone: string) {
  const sinceMs = startOfTodayMs(timeZone);
  const row = await db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN event_timestamp_ms >= ? THEN price_usd ELSE 0 END), 0) AS today_gross_usd,
        COALESCE(SUM(CASE WHEN event_timestamp_ms >= ? AND display_type = 'One Time' THEN 1 ELSE 0 END), 0) AS today_lifetime_count,
        COALESCE(SUM(CASE WHEN event_timestamp_ms >= ? AND display_type = 'Trial' THEN 1 ELSE 0 END), 0) AS today_trial_count,
        COALESCE(SUM(CASE WHEN event_timestamp_ms >= ? AND display_type IN ('Purchase', 'Trial Converted', 'Renewal') THEN 1 ELSE 0 END), 0) AS today_sub_paid_count,
        COALESCE(SUM(price_usd), 0) AS total_gross_usd,
        COALESCE(SUM(CASE WHEN display_type = 'One Time' THEN 1 ELSE 0 END), 0) AS total_lifetime_count,
        COALESCE(SUM(CASE WHEN display_type = 'Trial' THEN 1 ELSE 0 END), 0) AS total_trial_count
       FROM transactions`,
    )
    .bind(sinceMs, sinceMs, sinceMs, sinceMs)
    .first<{
      today_gross_usd: number;
      today_lifetime_count: number;
      today_trial_count: number;
      today_sub_paid_count: number;
      total_gross_usd: number;
      total_lifetime_count: number;
      total_trial_count: number;
    }>();

  return {
    today: {
      grossUsd: row?.today_gross_usd ?? 0,
      lifetimeCount: row?.today_lifetime_count ?? 0,
      trialCount: row?.today_trial_count ?? 0,
      subPaidCount: row?.today_sub_paid_count ?? 0,
    },
    allTime: {
      grossUsd: row?.total_gross_usd ?? 0,
      lifetimeCount: row?.total_lifetime_count ?? 0,
      trialCount: row?.total_trial_count ?? 0,
    },
  };
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  htmlText: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: htmlText,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    return { ok: false, error: `Telegram HTTP ${res.status}: ${body.slice(0, 200)}` };
  }
  return { ok: true };
}

export async function notifyTransactionIfEnabled(
  env: Env,
  tx: ParsedTransaction,
): Promise<boolean> {
  const botToken = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) return false;

  const chatId = await getTelegramChatId(env);
  if (!chatId) return false;

  const prefs = await getTelegramPrefs(env.DB, env.DEFAULT_TIMEZONE);
  if (!shouldNotifyTelegram(tx, prefs)) return false;

  const { today, allTime } = await fetchRunningSummaries(env.DB, prefs.timezone);
  const projects = resolveProjects(env);

  const emoji = badgeEmoji(tx.display_type);
  const kindHeadline =
    tx.display_type === "Trial" ? "NEW TRIAL" : tx.display_type.toUpperCase();
  const amountHeadline = tx.price_usd !== 0 ? ` · ${formatUsd(tx.price_usd)}` : "";
  const localNote =
    tx.price_local !== null && tx.currency && tx.currency !== "USD" && tx.price_usd !== 0
      ? ` (${tx.price_local.toFixed(2)} ${tx.currency})`
      : "";
  const flag = countryCodeToFlag(tx.country_code);
  const country = tx.country_code ? `${flag} ${tx.country_code}` : flag;
  const productName = formatProductName(tx.product_id, tx.project_name, projects);
  const dashboardUrl = getPublicDashboardUrl(env);

  const lines = [
    `${emoji} <b>${escapeHtml(kindHeadline)}${escapeHtml(amountHeadline)}</b>${escapeHtml(localNote)}`,
    `<b>${escapeHtml(productName)}</b>`,
    `${escapeHtml(country)} · ${escapeHtml(formatStoreName(tx.store))} · <code>${escapeHtml(maskAppUserId(tx.app_user_id))}</code>`,
    ``,
    `Today: <b>${formatUsd(today.grossUsd)}</b> · ${today.lifetimeCount} lifetime · ${today.trialCount} trials${today.subPaidCount > 0 ? ` · ${today.subPaidCount} paid subs` : ""}`,
    `Total: <b>${formatUsd(allTime.grossUsd)}</b> · ${allTime.lifetimeCount} lifetime · ${allTime.trialCount} trials`,
    `<a href="${escapeHtml(dashboardUrl)}">Open Live Stream</a>`,
  ];

  const result = await sendTelegramMessage(botToken, chatId, lines.join("\n"));
  if (result.ok) {
    await env.DB
      .prepare("UPDATE transactions SET telegram_notified = 1 WHERE id = ?")
      .bind(tx.id)
      .run();
    return true;
  }

  console.error(
    JSON.stringify({
      message: "telegram notification failed",
      txId: tx.id,
      project: tx.project_slug,
      error: result.error,
    }),
  );
  return false;
}
