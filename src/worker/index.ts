import {
  handleDetectTelegramChat,
  handleExportCsv,
  handleGetSettings,
  handleGetTransaction,
  handleListChaChingEvents,
  handleListTransactions,
  handleSyncRevenueCatNow,
  handleTestTelegram,
  handleUpdateRevenueCatSettings,
  handleUpdateTelegramSettings,
} from "./api";
import {
  getSession,
  handleAuthStatus,
  handleDeletePasskey,
  handleLoginOptions,
  handleLoginVerify,
  handleLogout,
  handleRegisterOptions,
  handleRegisterVerify,
} from "./auth";
import { timingSafeStringEqual } from "./crypto";
import type { Env } from "./env";
import { handleGetChart, syncPortfolioMetricsFromRevenueCat } from "./metrics";
import { handleRevenueCatWebhook } from "./revenuecat";
import { notifyTransactionIfEnabled } from "./telegram";

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "no-referrer");
  if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 1. RevenueCat webhook endpoint: POST /webhook/:projectSlug/:secret?
      if (path.startsWith("/webhook/")) {
        const parts = path.split("/").filter(Boolean);
        const projectSlug = parts[1] || "";
        const urlSecret = parts[2];
        return withSecurityHeaders(
          await handleRevenueCatWebhook(request, env, projectSlug, urlSecret, (tx) => {
            ctx.waitUntil(notifyTransactionIfEnabled(env, tx));
          }),
        );
      }

      // 2. Public health & WebAuthn auth endpoints
      if (path === "/api/health" && request.method === "GET") {
        return withSecurityHeaders(Response.json({ ok: true, service: "revstream" }));
      }
      if (path === "/api/auth/status" && request.method === "GET") {
        return withSecurityHeaders(await handleAuthStatus(request, env));
      }
      if (path === "/api/auth/register/options" && request.method === "POST") {
        return withSecurityHeaders(await handleRegisterOptions(request, env));
      }
      if (path === "/api/auth/register/verify" && request.method === "POST") {
        return withSecurityHeaders(await handleRegisterVerify(request, env));
      }
      if (path === "/api/auth/login/options" && request.method === "POST") {
        return withSecurityHeaders(await handleLoginOptions(request, env));
      }
      if (path === "/api/auth/login/verify" && request.method === "POST") {
        return withSecurityHeaders(await handleLoginVerify(request, env));
      }
      if (path === "/api/auth/logout" && request.method === "POST") {
        return withSecurityHeaders(await handleLogout(request, env));
      }

      // 2b. Bearer-token authenticated read-only endpoint for macOS cha-ching CLI
      if (path === "/api/chaching" && request.method === "GET") {
        const expected = env.CHACHING_TOKEN?.trim() || "";
        if (!expected) {
          return withSecurityHeaders(
            Response.json({ error: "Cha-ching token not configured" }, { status: 503 }),
          );
        }
        const authHeader = request.headers.get("Authorization") || "";
        const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
        const tokenOk = await timingSafeStringEqual(bearerToken, expected);
        if (!tokenOk) {
          return withSecurityHeaders(Response.json({ error: "Unauthorized" }, { status: 401 }));
        }
        return withSecurityHeaders(await handleListChaChingEvents(request, env));
      }

      // 3. Authenticated API routes
      if (path.startsWith("/api/")) {
        const session = await getSession(request, env);
        if (!session) {
          return withSecurityHeaders(Response.json({ error: "Unauthorized" }, { status: 401 }));
        }

        if (path === "/api/transactions" && request.method === "GET") {
          return withSecurityHeaders(await handleListTransactions(request, env));
        }
        if (path === "/api/chart" && request.method === "GET") {
          return withSecurityHeaders(await handleGetChart(request, env, ctx));
        }
        if (path === "/api/transactions/export.csv" && request.method === "GET") {
          return withSecurityHeaders(await handleExportCsv(request, env));
        }
        if (path.startsWith("/api/transactions/") && request.method === "GET") {
          const txId = decodeURIComponent(path.slice("/api/transactions/".length));
          return withSecurityHeaders(await handleGetTransaction(txId, env));
        }
        if (path === "/api/settings" && request.method === "GET") {
          return withSecurityHeaders(await handleGetSettings(env));
        }
        if (path === "/api/settings/revenuecat" && request.method === "PUT") {
          return withSecurityHeaders(await handleUpdateRevenueCatSettings(request, env));
        }
        if (path === "/api/settings/revenuecat/sync" && request.method === "POST") {
          return withSecurityHeaders(await handleSyncRevenueCatNow(env));
        }
        if (path === "/api/settings/telegram" && request.method === "PUT") {
          return withSecurityHeaders(await handleUpdateTelegramSettings(request, env));
        }
        if (path === "/api/settings/telegram/detect-chat" && request.method === "POST") {
          return withSecurityHeaders(await handleDetectTelegramChat(env));
        }
        if (path === "/api/settings/telegram/test" && request.method === "POST") {
          return withSecurityHeaders(await handleTestTelegram(env));
        }
        if (path.startsWith("/api/auth/passkeys/") && request.method === "DELETE") {
          const id = decodeURIComponent(path.slice("/api/auth/passkeys/".length));
          return withSecurityHeaders(await handleDeletePasskey(id, env));
        }

        return withSecurityHeaders(Response.json({ error: "Not found" }, { status: 404 }));
      }

      // 4. Static PWA assets
      if (env.ASSETS) {
        const assetRes = await env.ASSETS.fetch(request);
        const headers = new Headers(assetRes.headers);
        headers.set(
          "Content-Security-Policy",
          "default-src 'self'; img-src 'self' https: data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        );
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("X-Frame-Options", "DENY");
        headers.set("Referrer-Policy", "no-referrer");
        return new Response(assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers,
        });
      }

      return withSecurityHeaders(Response.json({ error: "Not found" }, { status: 404 }));
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "unhandled worker error",
          path,
          method: request.method,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return withSecurityHeaders(Response.json({ error: "Internal server error" }, { status: 500 }));
    }
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      syncPortfolioMetricsFromRevenueCat(env, 14).then((res) => {
        console.log(JSON.stringify({ message: "scheduled metrics sync", ...res }));
      }),
    );
  },
} satisfies ExportedHandler<Env>;
