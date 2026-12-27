import type { Env } from "./env";
import { handleRevenueCatWebhook } from "./revenuecat";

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
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path.startsWith("/webhook/")) {
        const parts = path.split("/").filter(Boolean);
        const projectSlug = parts[1] || "";
        const urlSecret = parts[2];
        return withSecurityHeaders(
          await handleRevenueCatWebhook(request, env, projectSlug, urlSecret),
        );
      }

      if (path === "/api/health" && request.method === "GET") {
        return withSecurityHeaders(Response.json({ ok: true, service: "revstream" }));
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
} satisfies ExportedHandler<Env>;
