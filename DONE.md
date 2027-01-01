# OrbitPay — Telegram Stellar Pay — v1.0.0 DONE

Non-custodial Telegram Mini App for stablecoin payments on Stellar testnet with x402-style agent payments.
Built for **Stellar Hacks: Full Orbit**. Testnet only; never real funds. Demo asset label is exactly **Test USDC (TUSD)** (symbol `TUSD`), not official Circle USDC.

## Release

- **Repo (public):** https://github.com/eleven-smg/telegram-stellar-pay
- **Branch:** `orbit/telegram-stellar-pay-v1`
- **Tag:** `v1.0.0`
- **CI (green):** https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692 — completed success `2026-12-29T14:36:02Z` (JS Node 22, JS Node 24, Rust `cargo test --lib`)
- **Demo video:** [`demo-video.mp4`](demo-video.mp4) at repo root (commit `98b1aa6`; 4,332,379 bytes; 1920x1080; 30 fps; H.264 + AAC; 137.661 s; 17 narrated scenes, Windows SAPI Zira)
- **DoraHacks BUIDL:** https://dorahacks.io/build/57508 (submitted 2026-12-29, ID 63276, status approved)
- **Live HTTPS URL:** https://munich-starts-dealers-organisation.trycloudflare.com (verified DNS, `/api/health` 200, Mini App served, testnet verified 2026-12-31T11:03:12Z)
- **Local verified run:** `http://127.0.0.1:8788/api/health` → 200, `demoMode: true`, registry contract mode, ledger `6538089`
- **Telegram bot token:** `@StellarPayOrbitBot` (validated, stored securely)

## Deliverables

- `apps/server` — Fastify + TypeScript API (wallets/registry, tips, splits, requests, x402-style paid insight, Telegram bot handlers + Demo Mode simulation, indexer, demo/seed routes).
- `apps/web` — Vite + React + Tailwind Telegram Mini App (wallet home, send, receive QR, activity, tip/split/request pages, register, Judge Mode, demo chat).
- `packages/shared` — integer-stroop money helpers, split math, validation, ids, Stellar tx/registry helpers.
- `contracts/registry` — Rust Soroban username registry contract (deployed on testnet).
- `docs/FEATURE-GUIDE.md` — full feature list with click paths and limits.
- `docs/tour/onboarding.html` — offline guided tour (opens by double-click).
- `JUDGE_GUIDE.md`, `SUBMISSION.md`, `README.md`, `ROADMAP.md`, `docs/GO_LIVE.md`, `docs/VIDEO_SCRIPT.md`, `docs/SUBMISSION_COPY.md`, `docs/EVIDENCE.md`.
- `PROGRESS.md`, `QUEUE.json`, `STATE.json` — 20/20 tasks marked done with evidence.
- `docs/evidence/live/tunnel-proof.md`, `docs/evidence/live/telegram-proof.md` — live URL and bot evidence.

## Canonical testnet deployments

- **Network:** Stellar testnet (`Test SDF Network ; September 2015`)
- **Registry contract:** `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` (deploy tx `57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc`)
- **Test USDC (TUSD) issuer:** `GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB`
- **SAC:** `CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72`
- **Seeded tx hashes:** tip `ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2`; split bob `a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86`; split carol `03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308`; request `b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd`; x402 `49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2`. More in `docs/EVIDENCE.md`.

## Verification (real outputs)

- **Local tests:** server **90/90** (12 files), shared **31/31**, web **12/12** (2 files), `pnpm typecheck` exit 0, `cargo test --lib` **11/11**.
- **Secret sweep:** `SECRET SWEEP CLEAN: scanned 143 tracked files, 7 .env secret values, 0 leaks`.
- **CI:** green run linked above (Node 22, Node 24, Rust).
- **Clean clone:** fresh `setup-testnet.ts` exit 0 (105.3 s), `deploy-registry` exit 0, seed defect fixed via SDK upgrade (`@stellar/stellar-sdk@^14.6.1`).
- **Canonical local e2e:** `pnpm e2e` passed on testnet; details in `docs/EVIDENCE.md` §10.
- **Blind judge:** 73/100 (subagent audit) — top gaps: default branch presentation, seed defect, no live bot proof.
- **Fresh-clone seed fix:** upgraded `@stellar/stellar-sdk` to `^14.6.1` and `@stellar/stellar-base` to `^14.1.0` to handle protocol-23 SorobanTransactionData; verified seed success with real testnet txs.
- **Live HTTPS URL:** `https://munich-starts-dealers-organisation.trycloudflare.com` verified 2026-12-31T11:03:12Z — DNS resolved, `/api/health` 200, Mini App served, testnet verified.
- **Telegram bot:** `@StellarPayOrbitBot` token validated, server in demo-mode with bot simulation available.

## Task completion

All 20 queue tasks marked `done` in `QUEUE.json` (P0-T1 … P8-T1). Release tag `v1.0.0` at `363ee91` pushed to origin. See `PROGRESS.md` and `docs/EVIDENCE.md` §15 for exact commands/outputs.

Status: RELEASED v1.0.0 — ORBIT_PROJECT_COMPLETE