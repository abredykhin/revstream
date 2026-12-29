# Cloudflare Deployment & Operations Guide

## Custom domain & Passkey RP_ID

WebAuthn Passkeys are bound to `RP_ID` (your apex or subdomain host, for example `revstream.example.com`). Set `RP_ID` and `PUBLIC_URL` in `wrangler.jsonc` before enrolling your first passkey.

## Rotating secrets safely

- `WEBHOOK_SECRET`: update in Cloudflare (`wrangler secret put WEBHOOK_SECRET`) and in each RevenueCat webhook header.
- `CHACHING_TOKEN`: update in Cloudflare and overwrite `~/.config/revstream-chaching/token` (`chmod 600`).
- `SETUP_TOKEN`: only checked while zero passkeys exist in D1; after enrolling your first device, unauthenticated setup is permanently disabled.

## Troubleshooting macOS launchd cha-ching

```bash
node cli/revstream-chaching.mjs --status
launchctl print gui/$(id -u)/com.revstream.chaching
```
