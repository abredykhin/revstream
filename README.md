# revstream

Self-hosted RevenueCat live transaction stream, passkey-protected PWA dashboard, and zero-RAM macOS cha-ching notifier running on Cloudflare Workers and D1.

## Why self-host

Most revenue-alert wrappers ask for your RevenueCat secret API keys, charge a monthly fee, and store your customer and transaction history on someone else's servers. Running `revstream` on Cloudflare's free tier keeps every webhook payload, net-revenue calculation, and API key inside your own Cloudflare account for $0/month at indie scale.

## Architecture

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

## Development

```bash
npm install
npm run typecheck
npm test
```

## License

MIT
