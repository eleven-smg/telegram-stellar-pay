# OrbitPay — Telegram Stellar Pay — v1.0.0 DONE

Non-custodial Telegram Mini App for stablecoin payments on Stellar testnet with x402-style agent payments.
Built for **Stellar Hacks: Full Orbit**. Testnet only; never real funds. Demo asset label is exactly **Test USDC (TUSD)** (symbol `TUSD`), not official Circle USDC.

## Release

- **Repo (public):** https://github.com/eleven-smg/telegram-stellar-pay
- **Branch:** `orbit/telegram-stellar-pay-v1`
- **Tag:** `v1.0.0` at `363ee91`
- **Commit:** latest code deploy `3db9e4d` (Render deploy `dep-dcsjlh942hec73dks0vg` live 2027-01-02T17:59:38Z); docs updated after it do not change the app
- **CI (green):** https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692 — completed success `2026-12-29T14:36:02Z` (JS Node 22, JS Node 24, Rust `cargo test --lib`)
- **Demo video:** [`demo-video.mp4`](demo-video.mp4) at repo root (commit `98b1aa6`; 4,332,379 bytes; 1920x1080; 30 fps; H.264 + AAC; 137.661 s; 17 narrated scenes, Windows SAPI Zira)
- **DoraHacks BUIDL:** https://dorahacks.io/build/57508 (page live link and description updated 2027-01-02 via signed-in Chrome and verified in browser; earlier submission ID `63276` unverified and not visible on the public page; video upload pending)
- **Live HTTPS URL (Render Free, verified 2027-01-02):** https://orbitpay-stellar-demo.onrender.com/ (`/api/health` 200 with `botMode: polling`, Mini App root + JS/CSS 200, `/api/config` 200 with Render `publicBaseUrl` and `telegramAuthRequired: true`, `/api/demo/status` seeded true, `/api/x402/offer` 200, `/api/bot/simulate` 403, `/api/registry/register` without initData 401). The earlier 2026-12-31 trycloudflare tunnel URL is retired.
- **Local verified run:** `http://127.0.0.1:8788/api/health` → 200, `demoMode: true`, registry contract mode, ledger `6538089`
- **Telegram bot:** `@StellarPayOrbitBot` (id `9096306872`) running in long-polling mode on Render (`botMode: polling`); token set as a hidden Render env var and not committed; 8 commands and `web_app` menu button verified via Telegram API; a real user `/start` reply is not yet witnessed
- **Evidence files:** `docs/evidence/live/tunnel-proof.md` (historical), `docs/evidence/live/telegram-proof.md`, `docs/evidence/live/telegram-bot-proof.md`, `docs/submission/dorahacks-submission.json`

## Canonical testnet deployments

- **Network:** Stellar testnet (`Test SDF Network ; September 2015`)
- **Registry contract:** `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` (deploy tx `57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc`)
- **Test USDC (TUSD) issuer:** `GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB`
- **Stellar Asset Contract (SAC):** `CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72`
- **Seeded tx hashes (canonical):** tip `ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2`; split bob `a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86`; split carol `03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308`; request `b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd`; x402 `49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2`. More in `docs/EVIDENCE.md`.

## Verification (real outputs)

- **Local tests:** server **90/90** (12 files), shared **31/31**, web **12/12** (2 files), `pnpm typecheck` exit 0, `cargo test --lib` **11/11**.
- **Secret sweep:** `SECRET SWEEP CLEAN: scanned 143 tracked files, 7 .env secret values, 0 leaks`.
- **CI:** green run linked above (Node 22, Node 24, Rust).
- **Clean clone:** fresh `setup-testnet.ts` exit 0 (105.3 s), `deploy-registry` exit 0, seed defect fixed via SDK upgrade (`@stellar/stellar-sdk@^14.6.1`).
- **Canonical local e2e:** `pnpm e2e` passed on testnet; details in `docs/EVIDENCE.md` §10.
- **Blind judge:** 73/100 (subagent audit) — top gaps: default branch presentation, seed defect, no live bot proof.
- **Fresh-clone seed fix:** upgraded `@stellar/stellar-sdk` to `^14.6.1` and `@stellar/stellar-base` to `^14.1.0` to handle protocol-23 SorobanTransactionData; verified seed success with real testnet txs.
- **Live HTTPS URL:** `https://orbitpay-stellar-demo.onrender.com/` verified 2027-01-02 — `/api/health` 200 (`botMode: polling`), Mini App and assets served, `/api/config` 200 with Render `publicBaseUrl` and `telegramAuthRequired: true`, `/api/demo/status` `seeded: true` (3 users, 1 tip, 1 settled split, 1 paid request, 1 x402 row), `/api/x402/offer` 200. Hosted in a separate Render Free Hobby workspace with no card, `AUTO_SEED=1`, ephemeral disk; GitHub Actions keepalive loops pinging every ~4 minutes (chained 5h45m runs). The earlier 2026-12-31 trycloudflare tunnel URL is retired.
- **Telegram bot:** `@StellarPayOrbitBot` token configured as a hidden Render env var (not committed). Long-polling is active (`botMode: polling`); Telegram API shows 8 commands and the `web_app` menu button "Open OrbitPay" at `https://orbitpay-stellar-demo.onrender.com/`; webhook URL empty. `/api/bot/simulate` returns 403; the web chat page is read-only with a Telegram link. A real user message/reply in Telegram is still not witnessed.
- **Tests (2027-01-02 code update):** server 90/90, web 12/12, shared 31/31, typecheck pass, web build pass; live bot UI changes deployed at commit `3db9e4d`.
- **DoraHacks (2027-01-02):** signed-in Chrome updated the public BUIDL pages with Render URLs and current evidence. OrbitPay page `https://dorahacks.io/build/57508` now shows the Render demo, polling bot status, and current testnet transaction evidence; old trycloudflare link removed. Video upload/edit is still unconfirmed.

## Task completion

All 20 queue tasks marked `done` in `QUEUE.json` (P0-T1 … P8-T1). Release tag `v1.0.0` at `363ee91` pushed to origin. See `PROGRESS.md` and `docs/EVIDENCE.md` §15 for exact commands/outputs.

Status: RELEASED v1.0.0 — ORBIT_PROJECT_COMPLETE