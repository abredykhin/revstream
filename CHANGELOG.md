# Changelog

## v0.1.0

- Self-hosted RevenueCat webhook ingestor with constant-time secret auth, deduplication, and net-USD takehome math on Cloudflare Workers + D1.
- WebAuthn Passkey authentication (`@simplewebauthn/server`) with single-owner enrollment and HTTP-only session cookies.
- Mobile-first dark PWA dashboard with live transaction feed, 15-minute RevenueCat Charts v2 rollups, CSV export, and attribution parsing.
- Optional Telegram instant alerts and zero-RAM macOS `launchd` cha-ching CLI (`cli/revstream-chaching.mjs`).
