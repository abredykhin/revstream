# revstream

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?style=flat-square&logo=cloudflare&logoColor=white)](#quickstart--cloudflare-deploy)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](#local-development--tests)
[![WebAuthn Passkeys](https://img.shields.io/badge/Auth-WebAuthn%20Passkey-818cf8?style=flat-square)](#quickstart--cloudflare-deploy)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

**Self-hosted RevenueCat live sales stream, passkey-protected dark PWA dashboard, and zero-RAM macOS cha-ching notifier on Cloudflare's free tier.**

![revstream dashboard and macOS cha-ching](docs/assets/hero.png)

## 🔒 Why self-host

Third-party RevenueCat alert tools ask for read/write API keys, store your customer and transaction history on their servers, and charge monthly per app or per seat. Running `revstream` on Cloudflare Workers + D1 keeps every webhook payload, net-revenue figure, and API key inside your own Cloudflare account, and fits inside Cloudflare's free tier ($0/month) for indie and small-studio volume.

## ✨ What you get

- Ingests RevenueCat webhooks across any number of apps with constant-time Bearer/URL secret auth, event deduplication (`INSERT OR IGNORE`), and net-USD takehome math.
- Protects the dashboard and API with WebAuthn Passkeys (Touch ID / Face ID) and HTTP-only session cookies, locked to a single owner after first-time enrollment.
- Tracks gross and net revenue, active trials, active subscriptions, MRR, DAU, new customers, upcoming uncancelled trial conversions, and acquisition attribution (Meta Ads, Apple Search Ads, cross-app referrals, offer codes, and optional PostHog deep links).
- Ships an optional Telegram alert sender with per-event toggles and DST-aware local "Today" summaries.
- Includes a zero-RAM macOS cha-ching CLI that polls `/api/chaching` via `launchd` every 30 seconds, plays a synthesized cash-register WAV sound with a native macOS notification on new paid sales, and exits immediately.

## 🧱 Architecture

```text
RevenueCat Webhooks (N apps)        RevenueCat Charts v2 (15m cron)
          |                                      |
          | POST /webhook/:slug                  | GET /v2/projects/:id/charts/*
          v                                      v
+-------------------------------------------------------------------+
|                   Cloudflare Worker (revstream)                   |
|                                                                   |
|  - Constant-time webhook auth + dedup + net USD calculation       |
|  - WebAuthn Passkey auth (@simplewebauthn/server) + D1 sessions   |
|  - Protected REST API (/api/transactions, /api/chart, /export.csv)|
|  - Optional Telegram notifier + /api/chaching cursor endpoint     |
|  - Static dark PWA frontend (esbuild bundle via ASSETS binding)   |
+-------------------------------+-----------------------------------+
                                |
          +---------------------+---------------------+
          |                     |                     |
          v                     v                     v
   Cloudflare D1       iPhone / Mac PWA        macOS launchd CLI
   (SQLite tables)     (Touch ID / Face ID)    (polls & exits, 0 RAM)
```

## 🚀 Quickstart & Cloudflare deploy

### 1. Clone and install

```bash
git clone https://github.com/abredykhin/revstream.git
cd revstream
npm install
```

### 2. Configure your apps

Edit `projects.json` (see `projects.example.json`) or set the `PROJECTS_JSON` var in `wrangler.jsonc`:

```json
{
  "projects": [
    {
      "slug": "acme-app",
      "id": "proj_example_01",
      "name": "Acme App",
      "iconUrl": "https://revstream.example.com/icons/acme.png",
      "accent": "#38bdf8",
      "group": "ios",
      "products": {
        "com.example.acme.pro.yearly": "Acme Pro Yearly",
        "com.example.acme.pro.lifetime": "Acme Pro Lifetime"
      }
    }
  ]
}
```

- `slug`: URL path segment used in `/webhook/:slug`.
- `id`: RevenueCat project ID (`proj...`), used for Charts v2 sync and customer deep links.
- `iconUrl`: optional app icon URL (omitting it renders a colored monogram badge).
- `group`: optional label to generate group filter chips when your apps span multiple groups.
- `products`: optional map of exact store product IDs to human-readable labels.

### 3. Create D1 database and run migrations

```bash
npx wrangler d1 create revstream-db
```

Copy the returned `database_id` into `wrangler.jsonc` (`REPLACE_WITH_D1_DATABASE_ID`) and update `routes`, `RP_ID`, `OWNER_EMAIL`, and `PUBLIC_URL` to match your domain. Then apply the schema:

```bash
npm run db:migrate:remote
```

### 4. Set required secrets

```bash
# Shared bearer token for RevenueCat webhooks
openssl rand -hex 32 | npx wrangler secret put WEBHOOK_SECRET

# One-time token for enrolling your first Touch ID / Face ID passkey
openssl rand -hex 24 | npx wrangler secret put SETUP_TOKEN
```

Optional secrets:

```bash
# Read-only RevenueCat v2 secret key (Charts Read) for DAU, MRR, and active trial sync
npx wrangler secret put REVENUECAT_API_KEY

# Telegram instant alerts
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID

# Bearer token for the macOS cha-ching CLI
openssl rand -hex 32 | npx wrangler secret put CHACHING_TOKEN
```

### 5. Deploy and enroll your passkey

```bash
npm run deploy
```

Open `https://revstream.example.com`, paste your `SETUP_TOKEN`, and register Touch ID or Face ID. Once the first passkey is stored in D1, `SETUP_TOKEN` is permanently rejected for unauthenticated requests; additional devices can be enrolled from the Settings modal while signed in.

### 6. Connect RevenueCat webhooks

In each RevenueCat project under **Integrations -> Webhooks**, add a webhook pointing to:

```text
https://revstream.example.com/webhook/<project-slug>
```

Set the **Authorization header value** to `Bearer <WEBHOOK_SECRET>` (or append `/<WEBHOOK_SECRET>` to the webhook path). By default, only `PRODUCTION` events are stored and `TEST` events return `200 OK` without writing to D1.

## 🔔 macOS cha-ching CLI (0 MB background RAM)

`cli/revstream-chaching.mjs` is triggered by `launchd` on a 30-second `StartInterval`, checks `/api/chaching?since=<cursorMs>` using a monotonic cursor, fires a native macOS notification + cash-register WAV sound if paid sales arrived, and exits immediately.

### Setup

```bash
mkdir -p ~/.config/revstream-chaching
chmod 700 ~/.config/revstream-chaching

# Save the CHACHING_TOKEN you uploaded to Cloudflare
printf '%s\n' "<CHACHING_TOKEN>" > ~/.config/revstream-chaching/token
chmod 600 ~/.config/revstream-chaching/token

# Synthesize the metallic cha-ching WAV (Python 3 stdlib, zero pip installs)
python3 cli/generate-chaching.py

# Test sound + notification locally
node cli/revstream-chaching.mjs --test

# Seed cursor silently and install the 30s LaunchAgent (com.revstream.chaching)
REVSTREAM_URL=https://revstream.example.com node cli/revstream-chaching.mjs
REVSTREAM_URL=https://revstream.example.com node cli/revstream-chaching.mjs --install-agent
```

### Useful commands

```bash
node cli/revstream-chaching.mjs --status
node cli/revstream-chaching.mjs --scope lifetime   # Alert only on one-time/lifetime sales
node cli/revstream-chaching.mjs --scope paid       # Alert on all paid sales & renewals
node cli/revstream-chaching.mjs --uninstall-agent
```

## ⚙️ Environment variables & secrets

| Name | Type | Required | Description |
| --- | --- | --- | --- |
| `DB` | D1 binding | Yes | Cloudflare D1 database storing transactions, metrics, passkeys, and sessions |
| `ASSETS` | Asset binding | Yes | Static PWA directory (`./public`) served by the Worker |
| `RP_ID` | Var | Yes | WebAuthn Relying Party domain (for example `revstream.example.com`) |
| `RP_NAME` | Var | Yes | Display name shown in passkey prompts and Telegram test messages |
| `OWNER_EMAIL` | Var | No | Passkey username label (defaults to `owner@revstream.local`) |
| `PUBLIC_URL` | Var | No | Full dashboard URL used in Telegram message links (defaults to `https://<RP_ID>`) |
| `DEFAULT_TIMEZONE` | Var | Yes | IANA timezone for Telegram "Today" summaries (for example `America/Los_Angeles`) |
| `PROJECTS_JSON` | Var / Secret | No | JSON array or `{ "projects": [...] }` overriding bundled `projects.json` |
| `POSTHOG_PROJECT_URL` | Var | No | Optional PostHog project base URL (for example `https://us.posthog.com/project/12345`) for customer deep links |
| `ALLOW_SANDBOX` | Var | No | Set to `"true"` to store non-production sandbox webhooks |
| `WEBHOOK_SECRET` | Secret | Yes | Shared secret verified in constant time on `/webhook/:slug` |
| `SETUP_TOKEN` | Secret | Yes | One-time secret required to enroll the first passkey |
| `REVENUECAT_API_KEY` | Secret | No | RevenueCat v2 key (`sk_...`, Charts Read) for 15-minute DAU/MRR/trial sync |
| `TELEGRAM_BOT_TOKEN` | Secret | No | Bot token from `@BotFather` for instant Telegram sale alerts |
| `TELEGRAM_CHAT_ID` | Secret | No | Numeric Telegram chat ID (can also be auto-detected from `/start` in Settings) |
| `CHACHING_TOKEN` | Secret | No | Bearer token protecting `GET /api/chaching` for the macOS notifier CLI |

## 🧪 Local development & tests

```bash
npm run build:client
npm run typecheck
npm test
npm run db:migrate:local
npm run dev
```

## 📄 License

MIT. See [LICENSE](./LICENSE).
