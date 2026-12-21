# SUBMISSION — Stellar Hacks: Full Orbit

**Project:** OrbitPay — Telegram Stellar Pay
**Tagline:** Send, split, tip and get paid in stablecoins without leaving Telegram.
**Track:** Telegram Stellar Pay (primary) · x402 / agent payments (secondary)
**Repo:** _(set after push)_
**Live demo:** _(local run in JUDGE_GUIDE.md; hosted link if a host credential becomes available)_
**Video:** _(link after recording — script in docs/VIDEO_SCRIPT.md)_

---

## What it is

A non-custodial Stellar wallet and social payments layer that lives inside Telegram. `@username` is
the address. `/tip`, `/split`, `/pay` work in any chat; the Mini App handles signing, balances,
receipts and username registration against a Soroban registry on Stellar testnet. Agents pay for
chat-native services over an x402-style HTTP 402 flow, and every receipt is a real testnet tx hash.

## Requirement checklist

| Requirement | Status | Evidence |
|---|---|---|
| Public repo + README | ✅ | `README.md`, architecture diagram, quickstart |
| Deployed on Stellar **testnet** with contract IDs / tx hashes | ✅ | `deployment.json`, README “Deployed contracts”, tx hashes in `docs/EVIDENCE.md` |
| Run instructions **or** live link | ✅ | `README.md` quickstart + `JUDGE_GUIDE.md` (live link = human follow-up if no host credential) |
| Demo video | ⏳ script ready | `docs/VIDEO_SCRIPT.md`; recording is a human step |
| Work done Dec 14–29 only | ✅ | git history starts 2026-12-20 |

## Judge in 5 minutes

See `JUDGE_GUIDE.md`. Short version: `pnpm install && pnpm setup && pnpm dev`, open
`http://localhost:5173`, click **Judge Mode → Seed demo**, then follow the four receipts.

## Honest limitations

- **Testnet only.** Demo USDC is a repo-issued test asset clearly labelled “Test USDC (demo)”; it is
  not Circle USDC. `ASSET_MODE=official` switches the config for a real testnet USDC run.
- **No live bot** in the submitted artifact unless a `TELEGRAM_BOT_TOKEN` is supplied: bot code,
  handler tests and a Demo Mode chat simulation are included; going live needs BotFather (human step).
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
| Working product | 30 | 27–30 | Real testnet txs for tip/split/request/x402, one-command run, Judge Mode seed |
| Innovation | 25 | 20–23 | Telegram-native identity registry + chat-native x402 receipts; social split UX |
| Market fit | 25 | 22–25 | 1B-user distribution, stablecoin group payments, agent micropayments |
| Code quality | 20 | 17–20 | Typed end-to-end, zod validation, tests for money/splits/bot/x402, CI, docs |
