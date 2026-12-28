#!/usr/bin/env node
/**
 * revstream-chaching - Zero-RAM macOS cha-ching sound + notification CLI for RevStream.
 *
 * Polls <REVSTREAM_URL>/api/chaching on a lightweight schedule via macOS launchd
 * and exits immediately after each check so no background RAM is held between polls.
 *
 * Usage:
 *   revstream-chaching                         Poll once for new paid purchases
 *   revstream-chaching --test                  Play cha-ching sound + sample notification
 *   revstream-chaching --status                Show endpoint, cursor, scope, and LaunchAgent status
 *   revstream-chaching --scope paid|lifetime   Update alert scope in state.json
 *   revstream-chaching --install-agent         Install and start macOS LaunchAgent (30s interval)
 *   revstream-chaching --uninstall-agent       Stop and remove macOS LaunchAgent
 */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const LAUNCH_AGENT_LABEL = "com.revstream.chaching";
const DEFAULT_ENDPOINT = "https://revstream.example.com/api/chaching";
const CONFIG_DIR = path.join(os.homedir(), ".config", "revstream-chaching");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");
const TOKEN_PATH = path.join(CONFIG_DIR, "token");
const STATE_PATH = path.join(CONFIG_DIR, "state.json");
const SOUND_PATH = path.join(os.homedir(), "Library", "Sounds", "revstream-chaching.wav");
const FALLBACK_SOUND = "/System/Library/Sounds/Glass.aiff";
const PLIST_PATH = path.join(
  os.homedir(),
  "Library",
  "LaunchAgents",
  `${LAUNCH_AGENT_LABEL}.plist`,
);
const MAX_SEEN_IDS = 200;

function saveConfig(cfg) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  const tmpPath = `${CONFIG_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmpPath, CONFIG_PATH);
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return {
      url: typeof parsed.url === "string" && parsed.url.trim() ? parsed.url.trim() : null,
      intervalSec:
        typeof parsed.intervalSec === "number" && parsed.intervalSec >= 10
          ? Math.trunc(parsed.intervalSec)
          : 30,
    };
  } catch {
    return { url: null, intervalSec: 30 };
  }
}

export function resolveApiEndpoint(envUrl = process.env.REVSTREAM_URL, configUrl = null) {
  const raw = (envUrl || configUrl || DEFAULT_ENDPOINT).trim();
  if (raw.endsWith("/api/chaching")) return raw;
  return `${raw.replace(/\/+$/, "")}/api/chaching`;
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return {
      cursorMs: typeof parsed.cursorMs === "number" ? parsed.cursorMs : null,
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds : [],
      scope: parsed.scope === "lifetime" ? "lifetime" : "paid",
      lastCheckMs: typeof parsed.lastCheckMs === "number" ? parsed.lastCheckMs : null,
      lastSale: parsed.lastSale || null,
    };
  } catch {
    return {
      cursorMs: null,
      seenIds: [],
      scope: "paid",
      lastCheckMs: null,
      lastSale: null,
    };
  }
}

function saveState(state) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  const tmpPath = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmpPath, STATE_PATH);
}

function loadToken() {
  const fromEnv = (process.env.REVSTREAM_TOKEN || "").trim();
  if (fromEnv) return fromEnv;
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error(
      `Missing token. Set REVSTREAM_TOKEN or write your CHACHING_TOKEN to ${TOKEN_PATH}`,
    );
  }
  const token = fs.readFileSync(TOKEN_PATH, "utf8").trim();
  if (!token) {
    throw new Error(`Token file at ${TOKEN_PATH} is empty`);
  }
  return token;
}

export function countryCodeToFlag(code) {
  if (!code || !/^[A-Z]{2}$/i.test(code)) return "🌐";
  const upper = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65,
  );
}

export function formatStore(store) {
  switch ((store || "").toUpperCase()) {
    case "APP_STORE":
      return "App Store";
    case "MAC_APP_STORE":
      return "Mac App Store";
    case "PLAY_STORE":
      return "Google Play";
    case "STRIPE":
      return "Stripe";
    case "RC_BILLING":
      return "RC Billing";
    default:
      return store || "Store";
  }
}

export function formatUsd(amount) {
  const n = Number(amount) || 0;
  return `$${n.toFixed(2)}`;
}

export function formatKindLabel(displayType) {
  switch (displayType) {
    case "One Time":
      return "Lifetime";
    case "Trial Converted":
      return "Trial Converted";
    case "Purchase":
      return "Subscription";
    case "Renewal":
      return "Renewal";
    default:
      return displayType || "Purchase";
  }
}

export function selectFreshSales(items, seenIds) {
  const seenSet = new Set(seenIds);
  if (!Array.isArray(items)) return [];
  return items.filter((item) => item && item.id && !seenSet.has(item.id));
}

export function formatSaleNotification(sales, dashboardHost = "revstream.example.com") {
  if (!Array.isArray(sales) || sales.length === 0) return null;

  if (sales.length === 1) {
    const s = sales[0];
    const price = formatUsd(s.price_usd);
    const localNote =
      typeof s.price_local === "number" && s.currency && s.currency !== "USD"
        ? ` (${s.price_local.toFixed(2)} ${s.currency})`
        : "";
    const flag = countryCodeToFlag(s.country_code);
    const country = s.country_code ? `${flag} ${s.country_code.toUpperCase()}` : flag;
    const product = s.product_name || s.project_name || "RevStream";
    const kind = formatKindLabel(s.display_type);

    return {
      title: `Cha-ching! ${price}${localNote}`,
      subtitle: `${product} · ${kind}`,
      body: `${country} · ${formatStore(s.store)}`,
    };
  }

  const total = sales.reduce((sum, s) => sum + (Number(s.price_usd) || 0), 0);
  const names = [...new Set(sales.map((s) => s.project_name || s.product_name || "App"))];
  const appsText =
    names.slice(0, 3).join(", ") + (names.length > 3 ? ` +${names.length - 3}` : "");

  return {
    title: `Cha-ching! +${formatUsd(total)} (${sales.length} sales)`,
    subtitle: appsText,
    body: `Open ${dashboardHost} for details`,
  };
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildLaunchAgentPlist({
  nodePath,
  scriptPath,
  apiUrl,
  intervalSec = 30,
  logPath = path.join(os.homedir(), "Library", "Logs", "revstream-chaching.log"),
}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${escapeXml(LAUNCH_AGENT_LABEL)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${escapeXml(nodePath)}</string>
    <string>${escapeXml(scriptPath)}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>REVSTREAM_URL</key>
    <string>${escapeXml(apiUrl)}</string>
  </dict>
  <key>StartInterval</key>
  <integer>${Math.max(10, Math.trunc(intervalSec))}</integer>
  <key>RunAtLoad</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${escapeXml(logPath)}</string>
  <key>StandardErrorPath</key>
  <string>${escapeXml(logPath)}</string>
</dict>
</plist>
`;
}

function playChaChing() {
  const file = fs.existsSync(SOUND_PATH) ? SOUND_PATH : FALLBACK_SOUND;
  spawnSync("/usr/bin/afplay", [file], { stdio: "ignore" });
}

function sendMacNotification(title, subtitle, body) {
  const script = [
    "on run argv",
    "  display notification (item 3 of argv) with title (item 1 of argv) subtitle (item 2 of argv)",
    "end run",
  ].join("\n");
  try {
    execFileSync("/usr/bin/osascript", ["-e", script, "--", title, subtitle, body], {
      stdio: "ignore",
      timeout: 5000,
    });
  } catch (err) {
    console.error(`[revstream-chaching] notification failed: ${err.message}`);
  }
}

function notifySales(sales, apiEndpoint) {
  let host = "revstream.example.com";
  try {
    host = new URL(apiEndpoint).host;
  } catch {
    // Keep fallback host
  }
  const msg = formatSaleNotification(sales, host);
  if (!msg) return;
  sendMacNotification(msg.title, msg.subtitle, msg.body);
  playChaChing();
}

async function fetchEvents(apiEndpoint, token, cursorMs, scope) {
  const url = new URL(apiEndpoint);
  url.searchParams.set("scope", scope);
  if (typeof cursorMs === "number" && Number.isFinite(cursorMs)) {
    url.searchParams.set("since", String(Math.trunc(cursorMs)));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 160)}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function runPoll(apiEndpoint) {
  const token = loadToken();
  const state = loadState();
  const data = await fetchEvents(apiEndpoint, token, state.cursorMs, state.scope);

  const now = Date.now();
  const nextCursor =
    typeof data.cursorMs === "number" && Number.isFinite(data.cursorMs)
      ? Math.max(state.cursorMs ?? 0, Math.trunc(data.cursorMs))
      : state.cursorMs ?? now;

  // First run: seed watermark silently so historical purchases never replay.
  if (state.cursorMs === null) {
    state.cursorMs = nextCursor;
    state.lastCheckMs = now;
    saveState(state);
    console.log(
      `[revstream-chaching] initialized cursor at ${new Date(nextCursor).toISOString()} (scope=${state.scope})`,
    );
    return;
  }

  const fresh = selectFreshSales(data.items, state.seenIds);
  state.cursorMs = nextCursor;
  state.lastCheckMs = now;

  if (fresh.length > 0) {
    const seenSet = new Set(state.seenIds);
    for (const item of fresh) seenSet.add(item.id);
    state.seenIds = Array.from(seenSet).slice(-MAX_SEEN_IDS);
    const latest = fresh[fresh.length - 1];
    state.lastSale = {
      id: latest.id,
      project_name: latest.project_name,
      product_name: latest.product_name,
      display_type: latest.display_type,
      price_usd: latest.price_usd,
      country_code: latest.country_code,
      received_at_ms: latest.received_at_ms,
    };
    saveState(state);

    for (const s of fresh) {
      console.log(
        `[revstream-chaching] ${new Date(now).toISOString()} SALE ${s.project_name} | ${s.display_type} | ${formatUsd(s.price_usd)} | ${s.country_code || "?"} | ${s.id}`,
      );
    }
    notifySales(fresh, apiEndpoint);
  } else {
    saveState(state);
  }
}

function installLaunchAgent(apiEndpoint, intervalSec) {
  const scriptPath = fileURLToPath(import.meta.url);
  const generatorPath = path.join(path.dirname(scriptPath), "generate-chaching.py");

  if (!fs.existsSync(SOUND_PATH) && fs.existsSync(generatorPath)) {
    spawnSync("python3", [generatorPath, "--out", SOUND_PATH], { stdio: "inherit" });
  }

  saveConfig({ url: apiEndpoint, intervalSec });

  fs.mkdirSync(path.dirname(PLIST_PATH), { recursive: true });
  const plist = buildLaunchAgentPlist({
    nodePath: process.execPath,
    scriptPath,
    apiUrl: apiEndpoint,
    intervalSec,
  });
  fs.writeFileSync(PLIST_PATH, plist, "utf8");

  const uid = process.getuid ? process.getuid() : "";
  spawnSync("/bin/launchctl", ["bootout", `gui/${uid}/${LAUNCH_AGENT_LABEL}`], {
    stdio: "ignore",
  });
  const boot = spawnSync("/bin/launchctl", ["bootstrap", `gui/${uid}`, PLIST_PATH], {
    stdio: "inherit",
  });
  if (boot.status !== 0) {
    console.error(`[revstream-chaching] Failed to load LaunchAgent at ${PLIST_PATH}`);
    process.exit(1);
  }
  console.log(`[revstream-chaching] Installed and started ${LAUNCH_AGENT_LABEL} (${intervalSec}s interval)`);
}

function uninstallLaunchAgent() {
  const uid = process.getuid ? process.getuid() : "";
  spawnSync("/bin/launchctl", ["bootout", `gui/${uid}/${LAUNCH_AGENT_LABEL}`], {
    stdio: "ignore",
  });
  if (fs.existsSync(PLIST_PATH)) {
    fs.unlinkSync(PLIST_PATH);
  }
  console.log(`[revstream-chaching] Uninstalled ${LAUNCH_AGENT_LABEL}`);
}

function printStatus(apiEndpoint) {
  const state = loadState();
  console.log(`Endpoint:   ${apiEndpoint}`);
  console.log(`Scope:      ${state.scope}`);
  console.log(`Sound:      ${fs.existsSync(SOUND_PATH) ? SOUND_PATH : `${FALLBACK_SOUND} (fallback)`}`);
  console.log(`Cursor:     ${state.cursorMs ? new Date(state.cursorMs).toISOString() : "not initialized"}`);
  console.log(`Last check: ${state.lastCheckMs ? new Date(state.lastCheckMs).toISOString() : "never"}`);
  if (state.lastSale) {
    console.log(
      `Last sale:  ${state.lastSale.product_name || state.lastSale.project_name} (${formatUsd(state.lastSale.price_usd)}, ${state.lastSale.country_code || "?"})`,
    );
  }
  const uid = process.getuid ? process.getuid() : "";
  const launch = spawnSync("/bin/launchctl", ["print", `gui/${uid}/${LAUNCH_AGENT_LABEL}`], {
    encoding: "utf8",
  });
  console.log(`Agent:      ${launch.status === 0 ? `loaded (${LAUNCH_AGENT_LABEL})` : "not loaded"}`);
}

async function main() {
  const args = process.argv.slice(2);
  const cfg = loadConfig();
  const apiEndpoint = resolveApiEndpoint(process.env.REVSTREAM_URL, cfg.url);

  if (args.includes("--help") || args.includes("-h")) {
    console.log(
      [
        "Usage: revstream-chaching [options]",
        "  --test                  Play cha-ching sound and sample macOS notification",
        "  --status                Show current endpoint, cursor, scope, and LaunchAgent status",
        "  --scope paid|lifetime   Switch alert scope",
        "  --install-agent         Synthesize WAV sound and install macOS LaunchAgent",
        "  --uninstall-agent       Unload and remove macOS LaunchAgent",
      ].join("\n"),
    );
    return;
  }

  if (args.includes("--install-agent")) {
    installLaunchAgent(apiEndpoint, cfg.intervalSec);
    return;
  }

  if (args.includes("--uninstall-agent")) {
    uninstallLaunchAgent();
    return;
  }

  if (args.includes("--test")) {
    console.log("[revstream-chaching] Playing test cha-ching + macOS notification...");
    notifySales(
      [
        {
          id: "test",
          project_name: "Acme App",
          product_name: "Acme Pro Lifetime",
          display_type: "One Time",
          price_usd: 19.99,
          country_code: "US",
          store: "APP_STORE",
        },
      ],
      apiEndpoint,
    );
    return;
  }

  if (args.includes("--status")) {
    printStatus(apiEndpoint);
    return;
  }

  const scopeIdx = args.indexOf("--scope");
  if (scopeIdx !== -1) {
    const nextScope = (args[scopeIdx + 1] || "").toLowerCase();
    if (nextScope !== "paid" && nextScope !== "lifetime") {
      console.error("Usage: revstream-chaching --scope paid|lifetime");
      process.exit(1);
    }
    const state = loadState();
    state.scope = nextScope;
    saveState(state);
    console.log(`[revstream-chaching] Updated scope to "${nextScope}".`);
    return;
  }

  try {
    await runPoll(apiEndpoint);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTransient = /abort|fetch failed|ENOTFOUND|ECONNRESET|ETIMEDOUT|EAI_AGAIN/i.test(msg);
    if (!isTransient) {
      console.error(`[revstream-chaching] ${new Date().toISOString()} ERROR: ${msg}`);
    }
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntrypoint) {
  void main();
}
