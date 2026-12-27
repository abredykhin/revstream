export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  RP_ID: string;
  RP_NAME: string;
  OWNER_EMAIL?: string;
  PUBLIC_URL?: string;
  DEFAULT_TIMEZONE: string;
  PROJECTS_JSON?: string;
  POSTHOG_PROJECT_URL?: string;
  ALLOW_SANDBOX?: string;

  // Worker secrets (`wrangler secret put`)
  WEBHOOK_SECRET: string;
  SETUP_TOKEN: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  REVENUECAT_API_KEY?: string;
  CHACHING_TOKEN?: string;
}
