# revstream

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?style=flat-square&logo=cloudflare&logoColor=white)](#quickstart--cloudflare-deploy)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](#local-development--tests)
[![WebAuthn Passkeys](https://img.shields.io/badge/Auth-WebAuthn%20Passkey-818cf8?style=flat-square)](#quickstart--cloudflare-deploy)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

**Self-hosted RevenueCat live sales stream, passkey-protected dark PWA dashboard, and zero-RAM macOS cha-ching notifier on Cloudflare's free tier.**

![revstream dashboard and macOS cha-ching](docs/assets/hero.png)

## 🔒 Why self-host

Most revenue-alert wrappers ask for your RevenueCat secret API keys, charge a monthly fee, and store your customer and transaction history on someone else's servers. Running `revstream` on Cloudflare's free tier keeps every webhook payload, net-revenue calculation, and API key inside your own Cloudflare account for $0/month at indie scale.

## 🧱 Architecture

```text
RevenueCat Webhooks (N apps)
          |
          | POST /webhook/:projectSlug (Bearer auth + dedup)
          v
+--------------------------------------+
|  Cloudflare Worker (revstream)       |
|  - Webhook parser & net USD math     |
|  - D1 storage (transactions, metrics)|
+--------------------------------------+
          |
          v
   Cloudflare D1 (SQLite)
```

## 🧪 Local development & tests

```bash
npm install
npm run typecheck
npm test
```

## 📄 License

MIT
