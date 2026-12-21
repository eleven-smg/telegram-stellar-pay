# BACKLOG (post-v1.0 only)

Scope is frozen for v1.0. Everything here is deliberately deferred.

## Payments UX
- Telegram **inline mode** group tips: `@orbitpay_bot 5 @bob` typed in any chat.
- Recurring subscriptions / allowance cards (pre-authorized smart-account allowance, monthly pull).
- Request-to-pay with expiry + reminder nudges.
- Group ledger: persistent per-chat tab that nets balances ("who owes whom" simplification).
- Receipts as Telegram `sendInvoice` / stars interop (where allowed).

## Wallet
- Passkey (WebAuthn) smart accounts via Stellar smart wallets (e.g. session keys, guardians).
- Fee sponsoring / fee-bump service so new users need zero XLM.
- Multi-asset portfolio + EURC, path payments for FX ("send EURC, receive USDC").
- Hardware/ledger export, encrypted keystore (PBKDF2/Argon2) instead of plaintext localStorage.
- Anchor on/off-ramp (SEP-24) for real fiat in Telegram.

## Agents / x402
- MCP tool server exposing `stellar.pay`, `stellar.split`, `stellar.resolve` to LLM agents.
- x402 **subscriptions** scheme (recurring pull) + metered streaming payments.
- Public facilitator integration + multi-asset `accepts` negotiation.
- Agent marketplace inside the Mini App (paid endpoints listed with prices).

## Platform
- Mainnet deployment + real USDC, with a compliance/limits section.
- SQLite/Postgres store, Redis rate limiting, horizontal bot workers.
- Full Telegram moderation: anti-spam, report flow, admin console.
- Push notifications via bot DM when a split share is paid.
- Native iOS/Android shells (Capacitor) — not needed, Mini App covers it.

## Ops
- Terraform/Fly.io deploy recipe, uptime checks, structured logs + OpenTelemetry.
- Contract upgrade path (admin + timelock) and registry migration tooling.
