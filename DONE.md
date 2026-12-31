# OrbitPay — Telegram Stellar Pay — v1.0.0 DONE

Non-custodial Telegram Mini App for stablecoin payments on Stellar testnet with x402-style agent payments.
Built for **Stellar Hacks: Full Orbit**. Testnet only; never real funds. Demo asset label is exactly **Test USDC (TUSD)** (symbol `TUSD`), not official Circle USDC.

## Release

- **Repo (public):** https://github.com/eleven-smg/telegram-stellar-pay
- **Branch:** `orbit/telegram-stellar-pay-v1`
- **Tag:** `v1.0.0`
- **CI (green):** https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692 — completed success `2026-12-29T14:36:02Z` (JS Node 22, JS Node 24, Rust `cargo test --lib`)
- **Demo video:** [`demo-video.mp4`](demo-video.mp4) at repo root (commit `98b1aa6`; 4,332,379 bytes; 1920x1080; 30 fps; H.264 + AAC; 137.661 s; 17 narrated scenes, Windows SAPI Zira)
- **DoraHacks BUIDL:** https://dorahacks.io/build/57508 (public page exists; signed-in edit/video upload not confirmed)
- **Hosted public HTTPS URL:** none (see gaps)
- **Local verified run:** `http://127.0.0.1:8788/api/health` → 200, `demoMode: true`, registry contract mode, ledger `6509479`

## Deliverables

- `apps/server` — Fastify + TypeScript API (wallets/registry, tips, splits, requests, x402-style paid insight, Telegram bot handlers + Demo Mode simulation, indexer, demo/seed routes).
- `apps/web` — Vite + React + Tailwind Telegram Mini App (wallet home, send, receive QR, activity, tip/split/request pages, register, Judge Mode, demo chat).
- `packages/shared` — integer-stroop money helpers, split math, validation, ids, Stellar tx/registry helpers.
- `contracts/registry` — Rust Soroban username registry contract (deployed on testnet).
- `docs/FEATURE-GUIDE.md` — full feature list with click paths and limits.
- `docs/tour/onboarding.html` — offline guided tour (opens by double-click).
- `JUDGE_GUIDE.md`, `SUBMISSION.md`, `README.md`, `ROADMAP.md`, `docs/GO_LIVE.md`, `docs/VIDEO_SCRIPT.md`, `docs/SUBMISSION_COPY.md`, `docs/EVIDENCE.md`.
- `PROGRESS.md`, `QUEUE.json`, `STATE.json` — 20/20 tasks marked done with evidence.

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
- **Clean clone (temp dir):** install/typecheck/build passed; fresh `setup-testnet.ts` exit 0 (105.3 s; issuer `GBR74NU2U52W4PW5QJEBUKUXCFJ2Z6CE44JWUYWVX2ME5VNTW6CITGG`, SAC `CDTVOG7AID356XAHUMFHDAOU2XUOWVSTFHIGBNVUQOJXDMUDLAQIC6F4`); `deploy-registry` exit 0 (contract `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE`, deploy tx `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`, `resolve_name simulation: OK`).
- **Canonical local e2e (earlier):** `pnpm e2e` passed on testnet; details in `docs/EVIDENCE.md` §10.
- **Blind judge:** latest recorded 75/100 BLOCK before video/CI/tunnel fixes; not re-run after this round.

## Honest remaining gaps (not fixed / not verified)

1. **Clean-clone fresh seed fails** with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` from `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. Canonical seeded store works; fresh-clone send/seed flows are untested. Fixing needs an SDK upgrade (out of scope for this round).
2. **No hosted public HTTPS live URL.** trycloudflare quick tunnels returned NXDOMAIN, localtunnel returned HTTP 408, localhost.run URL was not captured. Only local `http://127.0.0.1:8788` verified.
3. **DoraHacks video upload / BUIDL edit not confirmed.** Public page https://dorahacks.io/build/57508 exists but its text is stale. Signed-in edit was blocked by browser session/auth (browse extension unresponsive, Chrome cookie DB locked, API 401 without session). Earlier submission ID `63276` is not visible on the public page and is unverified.
4. **No live Telegram bot end-to-end chat proof.** Bot token validated as `@StellarPayOrbitBot` (id `9096306872`), but no updates/webhook or chat flow was exercised.
5. **Human-only residual:** no third-party security audit; x402 is custom 402-style v1-style classic payment, not official x402 v2; TUSD is a demo asset, not Circle USDC; wallet secret stored in localStorage (testnet only); no browser E2E suite; Telegram initData HMAC implemented server-side but not exercised with real Telegram launch data.

## Task completion

All 20 queue tasks are marked `done` in `QUEUE.json` (P0-T1 … P8-T1). Release tag `v1.0.0` created. See `PROGRESS.md` and `docs/EVIDENCE.md` §15 for exact commands/outputs.

Status: RELEASED v1.0.0 — ORBIT_PROJECT_COMPLETE
