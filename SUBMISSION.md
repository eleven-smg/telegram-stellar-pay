# SUBMISSION — Stellar Hacks: Full Orbit

**Project:** OrbitPay — Telegram Stellar Pay
**Tagline:** Send, split, tip and get paid in stablecoins without leaving Telegram.
**Track:** Telegram Stellar Pay (primary) · x402 / agent payments (secondary)
**Repo:** _(set after push)_
**Live demo:** local run documented in `JUDGE_GUIDE.md` (a hosted HTTPS link is a human follow-up — see below)
**Video:** _(recording is a human step; shot-by-shot script in `docs/VIDEO_SCRIPT.md`)_

> **Honesty note.** This file only marks ✅ what actually exists and has been verified on this
> machine. Anything not yet produced is marked ⏳ / TODO with the exact remaining step. No
> deployment, contract id, or transaction hash is claimed until a real one has been recorded in
> `deployment.json` and `docs/EVIDENCE.md`.

---

## What it is

A non-custodial Stellar wallet and social payments layer that lives inside Telegram. `@username` is
the address. `/tip`, `/split`, `/pay` work in any chat; the Mini App handles signing, balances,
receipts and username registration against a Soroban registry on Stellar **testnet**. Agents pay for
chat-native services over an x402-style HTTP 402 flow, and each receipt is backed by a real testnet
tx hash.

## Requirement checklist

| Requirement | Status | Evidence / remaining step |
|---|---|---|
| Public repo + README | ⏳ TODO | `README.md` to be written; repo push is an orchestrator step |
| Deployed on Stellar **testnet** with contract IDs / tx hashes | ⏳ IN PROGRESS | Registry contract build + deploy is underway; real ids/hashes will be recorded in `deployment.json` + `docs/EVIDENCE.md` before any ✅ |
| Run instructions **or** live link | ⏳ TODO | `JUDGE_GUIDE.md` one-command local run; hosted HTTPS link is a human follow-up |
| Demo video | ⏳ TODO | `docs/VIDEO_SCRIPT.md` script; recording is a human step |
| Work done Dec 14–29 only | ✅ | git history starts 2026-12-20 |

## Judge in 5 minutes (once the build is complete)

`pnpm install && pnpm setup && pnpm dev`, open `http://localhost:5173`, click **Judge Mode → Seed
demo**, then walk the four receipts (tip, split, request, x402). Full steps in `JUDGE_GUIDE.md`.

## Honest limitations

- **Testnet only.** The demo asset is a repo-issued test token clearly labelled **"Test USDC (TUSD)"**
  (symbol `TUSD`); it is **not** Circle USDC. `ASSET_MODE=official` switches the config for a real
  testnet USDC run (needs the Circle faucet, a human step).
- **No live bot** unless a `TELEGRAM_BOT_TOKEN` is supplied: bot code, handler tests and a Demo Mode
  chat simulation are included; going live needs BotFather (human step).
- **No hosted URL** unless a hosting credential is supplied; everything runs locally in one command.
- **No fiat ramp, no custody, no mainnet** (see `BACKLOG.md`).

## Human-only follow-ups (cannot be automated here)

1. Create the bot with **@BotFather** → set `TELEGRAM_BOT_TOKEN`, set the Mini App URL via `/newapp`
   or `setChatMenuButton` to the HTTPS host.
2. Host `apps/server` (serves the built SPA + API) on any HTTPS host (Fly/Render/Railway/VPS) and set
   `PUBLIC_BASE_URL`. Long polling means no webhook/ingress config is required.
3. Record the demo video using `docs/VIDEO_SCRIPT.md`.
4. Optional: switch to official testnet USDC (`ASSET_MODE=official`) and fund via Circle's faucet.

## Self-score against judging criteria

| Criterion | Weight | Self-score | Why |
|---|---|---|---|
| Working product | 30 | _fill after build_ | Target: real testnet txs for tip/split/request/x402, one-command run, Judge Mode seed |
| Innovation | 25 | _fill after build_ | Telegram-native identity registry + chat-native x402 receipts; social split UX |
| Market fit | 25 | _fill after build_ | 1B-user distribution, stablecoin group payments, agent micropayments |
| Code quality | 20 | _fill after build_ | Typed end-to-end, zod validation, tests for money/splits/bot/x402, CI, docs |
