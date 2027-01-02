# OrbitPay — Product Vision, Roadmap and Completion Audit

**Project:** OrbitPay — Telegram Stellar Pay
**Repo:** <https://github.com/eleven-smg/telegram-stellar-pay> (public, verified `private:false` via GitHub API; branch `orbit/telegram-stellar-pay-v1`)
**Roadmap last audited:** 2026-12-29 (local Windows machine, Node v24.18.0, pnpm 11.15.0,
rustc/cargo 1.100.1; P2-T2 changes — server hardening/CORS allowlist, Telegram initData HMAC
validation, web lib tests, Vite dev proxy — are committed in `c18721c`; trackers in `11fd959`;
CI workflow last changed in `efff581`; docs in `efff581`/`cb31757`; fresh-clone setup fix in
`edef903`; deploy-registry fresh-clone fix in `b13dd27`; branch `orbit/telegram-stellar-pay-v1`
is pushed to `origin` at `d948662` and GitHub Actions run
<https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> is green
(2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib` all success); this
reconciliation pass's docs edits are uncommitted).

Status meanings:

- **DONE** — the artifact exists and the verification command/observation was actually run and
  recorded.
- **PARTIAL** — part of the step exists/works, but at least one required check or artifact is
  missing or not reproducible on this host.
- **NOT DONE** — the artifact/step does not exist or has not been executed.
- **BROKEN** — a command/control that should work fails, with a documented workaround.

---

## 1. Product vision

**OrbitPay is a non-custodial Stellar wallet and social payments layer that lives inside
Telegram.** A `@username` is the address. `/tip`, `/split` and `/pay` work in chat; the Mini App
handles signing, balances, receipts and username registration against a Soroban registry on
**Stellar testnet**. Agents can pay for chat-native services over an HTTP 402 flow where every
receipt is backed by a real testnet transaction hash.

**This is a testnet hackathon build, not a production wallet.** The demo asset is a repo-issued
test token labelled **"Test USDC (TUSD)"** (symbol `TUSD`), not Circle USDC. No real funds are
involved.

### Final acceptance criteria (what a judge must be able to run, see and independently verify)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| A1 | Fresh clone can install, configure testnet, build and start the app on `:8787` | **PARTIAL** | Temp clone `C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2` (2026-12-29): install, typecheck, tests and build passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s) succeeded; fresh `deploy-registry` succeeded (new contract `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE`, deploy tx `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`, `resolve_name` simulation OK). **Fresh `pnpm seed -- --reset` FAILED** with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. Known clean-clone fresh-seed defect; canonical seeded demo store works locally. Local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11. |
| A2 | Judge Mode seeds/returns real Stellar testnet transactions (registration, tip, settled 3-way split, paid request, x402 purchase) with explorer links | **DONE** | Canonical seed txs in `docs/EVIDENCE.md` §4; live already-seeded response in 31 ms and contract registration in §11; P5-T1 e2e run in §10. Fresh seed in a clean clone currently fails with `Bad union switch: 1` (see A1 / §4.9); canonical seeded store works locally. |
| A3 | Core flows (register, tip, split, request, x402) execute against real testnet and verify on Horizon | **DONE** | `docs/EVIDENCE.md` §4, §7, §8, §10, §11; server tests 90/90; `pnpm e2e` recorded `ok: true` in 31,321 ms (§10). |
| A4 | Mini App pages render and work in a real browser | **PARTIAL** | `docs/EVIDENCE.md` §8 browser-verified `#/home`, `#/receive`, `#/activity`, `#/tip/bob`, `#/pay/yxirxh1wl`, `#/split/2pb1rruwf`, `#/send` with zero console errors; real headless-Edge screenshots in `docs/assets/` (2026-12-29) additionally render `#/judge`, `#/chat`, `#/register` and `#/settings` (10 routes captured, interactive verification still 7 routes). |
| A5 | JS tests, typecheck, builds and secret sweep pass | **DONE** | 2026-12-29 local run: server 90/90 (12 files), shared 31/31 (2 files), web 12/12 (2 files), typecheck PASS, web build PASS (799.06 kB JS / 220.24 kB gzip), server build PASS, `secret-sweep` clean (143 tracked files, 7 `.env` secret values, 0 leaks); Vite `/api` proxy verified on an alternate dev port against `:8787`. |
| A6 | Rust contract tests pass and CI runs both JS and Rust jobs | **DONE** | 11 tests defined in `contracts/registry/src/test.rs`; `cargo test --lib` passes 11/11 locally on Windows GNU (2026-12-29); GitHub Actions run <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> succeeded 2026-12-29T14:36:02Z with JS Node 22, JS Node 24 and Rust `cargo test --lib` all success. Plain `cargo test` (all targets) still fails at the host-cdylib link step on Windows (BROKEN on this host, see 4.10); `.github/workflows/ci.yml` was last changed in `efff581`. |
| A7 | All required documentation deliverables exist and match the shipped build | **DONE** | `README.md`, `JUDGE_GUIDE.md`, `LICENSE`, `docs/FEATURE-GUIDE.md`, `docs/tour/onboarding.html`, `ROADMAP.md`, `SUBMISSION.md`, `docs/GO_LIVE.md`, `docs/VIDEO_SCRIPT.md`, `docs/SUBMISSION_COPY.md` all written/updated 2026-12-29; links updated in README/JUDGE_GUIDE/SUBMISSION. |
| A8 | Repository pushed, public, CI green, submission form submitted | **PARTIAL** | Branch `orbit/telegram-stellar-pay-v1` pushed to `origin`; repo public (verified `private:false` via GitHub API); CI green (<https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, completed success 2026-12-29T14:36:02Z). DoraHacks public page <https://dorahacks.io/build/57508> text/link updated 2027-01-02 via signed-in Chrome (Render URL, bot polling status, current transaction evidence; old trycloudflare link removed) and verified in browser. Earlier submission ID `63276` remains unverified/not visible on the public page. Still pending: DoraHacks video upload/edit (not confirmed). Release tag `v1.0.0` exists on the older `363ee91`. |
| A9 | Live Telegram bot, public HTTPS hosted demo, and demo video exist | **PARTIAL** | Demo video committed: `demo-video.mp4` at repo root (commit `98b1aa6`, 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes using Windows SAPI Zira via the `demo-video` skill). Hosted public HTTPS demo DONE 2027-01-02: <https://orbitpay-stellar-demo.onrender.com/> (Render Free, verified `/api/health` 200 with `botMode: polling`, `/` and assets 200, `/api/config` 200 with Render `publicBaseUrl` and `telegramAuthRequired: true`, `/api/demo/status` seeded true, `/api/x402/offer` 200; `AUTO_SEED=1`, GitHub Actions keepalive loops pinging every ~4 minutes). Live Telegram bot DONE 2027-01-02: `@StellarPayOrbitBot` token set only in Render env vars, long-polling active (`botMode: polling`), Telegram `getMyCommands` shows 8 commands, `getChatMenuButton` shows `web_app` "Open OrbitPay" at the Render URL, webhook empty; `/api/bot/simulate` 403 and web chat read-only. Still NOT DONE: live Telegram bot end-to-end chat reply witness (no real user `/start` reply yet); DoraHacks video upload/edit pending (not confirmed). `docs/GO_LIVE.md` provides the human runbook. |
| A10 | Production-hardening items (secure key storage, official x402 v2 alignment, real USDC, security audit) | **NOT DONE** | Explicitly listed in Phase 6; not claimed as shipped. |
| A11 | Server-side Telegram initData HMAC validation on Mini App registration when a bot token is configured | **DONE** | `apps/server/src/telegram-auth.ts`, `apps/server/src/routes/core.ts`; `telegram-auth.test.ts` 3/3 (server 90/90); frontend attaches `X-Telegram-Init-Data` (`apps/web/src/lib/api.ts`); Demo Mode (no bot token) intentionally does not require initData. |

**Audit conclusion (2026-12-29):** the local testnet product, JS test suite, CI and documentation
deliverables are complete and verified as described above. Telegram initData HMAC validation is
implemented and tested for Mini App registration when `TELEGRAM_BOT_TOKEN` is configured, CORS is
restricted to an allowlist, and the Vite dev proxy is present and verified. The repo is public
(verified `private:false` via GitHub API), branch is pushed at `d948662`, CI is green (JS Node
22/24 + Rust `cargo test --lib`), the demo video is committed (`demo-video.mp4`, commit `98b1aa6`),
and the public DoraHacks page <https://dorahacks.io/build/57508> exists but its text is stale and
the signed-in submission/update could not be confirmed (earlier submission ID 63276 is
unverified/not visible on the public page). Clean-clone install, typecheck, tests, build,
`setup-testnet` and `deploy-registry` are verified in a temp clone; **fresh `pnpm seed -- --reset`
in the clean clone FAILED with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0`
(`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via
`rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null**, documented
as a known defect (canonical seeded demo store works locally). The submission is **not fully
complete**: no hosted public HTTPS live URL yet (local run verified at
<http://127.0.0.1:8788>; tunnels tried failed), no live Telegram bot end-to-end chat proof
(`@StellarPayOrbitBot` token validated but no chat updates/webhook), DoraHacks video upload/edit
pending (not confirmed), and release tag remain NOT DONE; all-target Rust tests are not passing on
this Windows host (`cargo test --lib` passes 11/11); secure key storage, official x402 v2
alignment, real USDC support and an independent security audit are NOT DONE.

**Update 2027-01-02 (supersedes the audit gaps above):** the hosted Render demo is live at
<https://orbitpay-stellar-demo.onrender.com/> with `@StellarPayOrbitBot` polling
(`botMode: polling`), 8 commands and Mini App menu button verified; `/api/bot/simulate` is 403
and the web chat page is read-only with a Telegram link; code commit `3db9e4d` is deployed.
DoraHacks BUIDL page text/link updated via signed-in Chrome (old trycloudflare link removed;
video upload still unconfirmed). Tests on 2027-01-02: server 90/90, web 12/12, shared 31/31,
typecheck/build pass. Remaining: witness a real Telegram `/start` reply, DoraHacks video upload,
Render auto-deploy is inactive (manual deploy for code changes), post-v1 hardening items.

---

## 2. Roadmap (numbered phases and steps)

Every step has an owner artifact and a verification command or observation.

### Phase 0 — Product definition and scope lock

| Step | Owner artifact | Verification command / observation | Status |
|---|---|---|---|
| 0.1 Vision, users, architecture, data model, scope lock | `MAP.md` | File exists; scope frozen note in `PROGRESS.md` 2026-12-20 | DONE |
| 0.2 Decisions and deferred backlog separated | `DECISIONS.md` (D-001..D-014), `BACKLOG.md` | Files exist; post-v1 items listed in BACKLOG | DONE |
| 0.3 Living roadmap + completion audit | `ROADMAP.md` (this file) | Re-read against repository on 2026-12-29; statuses above | DONE |

### Phase 1 — Monorepo, shared core, testnet setup, registry contract

| Step | Owner artifact | Verification command / observation | Status |
|---|---|---|---|
| 1.1 pnpm workspace skeleton (server, web, shared, contracts) | `pnpm-workspace.yaml`, `package.json`, `apps/*`, `packages/shared`, `contracts/registry` | `pnpm typecheck` -> PASS (2026-12-29) | DONE |
| 1.2 Shared money/split/validate/crypto/format/links/types | `packages/shared/src/*`, `packages/shared/src/__tests__/*` | `pnpm --filter @orbitpay/shared test` -> 2 files, 31/31 passed | DONE |
| 1.3 Demo asset clearly labelled "Test USDC (TUSD)" (TUSD), not Circle USDC | `apps/server/src/env.ts`, `apps/web/src/**`, `.env.example`, `README.md`, `deployment.json` | `deployment.json` asset `{code:"TUSD", official:false, label:"Test USDC (TUSD)"}`; UI badges show label; env default `ASSET_MODE=demo` | DONE |
| 1.4 Testnet setup script (keys, friendbot, TUSD issuance, SAC, trustlines, deployment.json) | `scripts/setup-testnet.ts`, `deployment.json`, `docs/EVIDENCE.md` §1–2 | Recorded real testnet txs in `deployment.json` / EVIDENCE; idempotency re-issuance tx `56632493...` | DONE |
| 1.5 Soroban username registry contract built, deployed, verified | `contracts/registry/src/lib.rs`, `scripts/deploy-registry.ts`, `docs/EVIDENCE.md` §3 | Contract `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`, deploy tx `57bbe844...`, WASM sha256 `3f24ce96...`, `resolve_name` verified | DONE |
| 1.6 Registry contract unit tests (11 tests) passing | `contracts/registry/src/test.rs`, `contracts/registry/.cargo/config.toml` | 11 `#[test]` functions defined; `cargo test --lib` passes 11/11 locally on Windows GNU (2026-12-29) and in GitHub Actions run <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> (Rust `cargo test --lib` success, 2026-12-29T14:36:02Z); earlier 11/11 pass 2026-12-22 in `DECISIONS.md` D-013; plain `cargo test` (all targets) still fails at host-cdylib link step on Windows (`rust-lld: too many exported symbols` / MinGW `export ordinal too large`, see 4.10) | DONE |

### Phase 2 — Server API, bot, indexer, Judge Mode, hardening

| Step | Owner artifact | Verification command / observation | Status |
|---|---|---|---|
| 2.1 Core routes: health, config, registry register/resolve/entries, users, wallet, faucet, activity | `apps/server/src/routes/core.ts`, `apps/server/src/__tests__/registry.test.ts` | Server test suite 90/90; `/api/health` live 200 in EVIDENCE §7, §10 | DONE |
| 2.2 Payments: tips, splits (equal + per-person), requests; Horizon verification, replay/pay-once guards | `apps/server/src/payments.ts`, `apps/server/src/routes/payments.ts`, `payments.test.ts`, `request-memo.test.ts` | Server tests 90/90; real tip/split/request txs in EVIDENCE §4, §7, §8, §10; second request pay 409 in §8/§10 | DONE |
| 2.3 x402-style paid insight endpoint + offer + receipts + replay rejection | `apps/server/src/x402.ts`, `apps/server/src/routes/x402.ts`, `x402.test.ts` | Tests 8/8 in suite; live 402 -> X-PAYMENT -> 200 receipt + replay 409 in EVIDENCE §10 | DONE |
| 2.4 Bot engine commands + grammY long-polling adapter + Demo Mode simulate/feed | `apps/server/src/bot/engine.ts`, `bot/telegram.ts`, `bot/demo.ts`, `routes/bot.ts`, `bot.test.ts` | `bot.test.ts` in 90/90 suite; live `/api/bot/feed` + `/help` simulate in EVIDENCE §11 | DONE |
| 2.5 Live Telegram bot connected with BotFather token | `TELEGRAM_BOT_TOKEN`, `apps/server/src/bot/telegram.ts` | 2027-01-02: token set as hidden `TELEGRAM_BOT_TOKEN` on Render service `srv-dcsghnn40ujc73f3b5sg`; `/api/health` `botMode: polling`; `getMyCommands` 8 commands; `getChatMenuButton` web_app URL is the Render demo; webhook empty; `/api/bot/simulate` 403; chat UI read-only with Telegram link. Runbook: `docs/GO_LIVE.md` | DONE (polling/commands verified; real user `/start` reply not yet witnessed) |
| 2.6 Background indexer + status/sync endpoints + coalescing | `apps/server/src/indexer.ts`, `routes/indexer.ts`, `indexer.test.ts` | `indexer.test.ts` 4/4; live status + manual sync 200 in EVIDENCE §9 | DONE |
| 2.7 Judge Mode status/seed/reset with secret redaction and persisted seed summary | `apps/server/src/routes/demo.ts`, `apps/server/src/seed.ts`, `demo.test.ts` | `demo.test.ts` 7/7; live status/seed 31 ms/already-seeded no secrets in EVIDENCE §11 | DONE |
| 2.8 Hardening: rate-limit 429 + health exempt, body limit 413, malformed JSON 4xx, zod validation, bot-token simulate guard, CORS allowlist | `apps/server/src/app.ts`, `apps/server/src/__tests__/hardening.test.ts`, `schemas.ts` | `hardening.test.ts` 4/4 (includes CORS allowlist test); server 90/90; EVIDENCE §13 | DONE |
| 2.9 Telegram initData HMAC validation server-side | `apps/server/src/telegram-auth.ts`, `apps/server/src/routes/core.ts`, `apps/server/src/__tests__/telegram-auth.test.ts`, `apps/web/src/lib/telegram.ts`, `apps/web/src/lib/api.ts` | `telegram-auth.test.ts` 3/3: valid signed payload accepted; tampered/expired/future/wrong-key rejected; registration with bot token requires header (401 `telegram_auth_failed` when missing/forged) and derives `tgHash` from verified user id. Enforced only when `TELEGRAM_BOT_TOKEN` is set; Demo Mode (no token) is intentionally unauthenticated | DONE (bot-token mode) |
| 2.10 Public HTTPS deployment of API + built Mini App | Render Free web service (`srv-dcsghnn40ujc73f3b5sg`), env `HOST=0.0.0.0`, `PUBLIC_BASE_URL`, `AUTO_SEED=1`, `DEMO_MODE=1`, `JUDGE_MODE=1`, `REGISTRY_MODE=backend` | Live at <https://orbitpay-stellar-demo.onrender.com/>; verified 2027-01-02: `/api/health` 200, `/` + assets 200, `/api/config` 200 with Render `publicBaseUrl`, `/api/demo/status` `seeded: true`, `/api/x402/offer` 200; startup seed verified on Render cold start; keepalive loops every ~4 min via `eleven-smg/trustlayer` Actions (chained 5h45m runs); runbook `docs/GO_LIVE.md` | DONE |

### Phase 3 — Web Mini App

| Step | Owner artifact | Verification command / observation | Status |
|---|---|---|---|
| 3.1 Shell, Telegram theme adapter, hash router, toasts, menu sheet | `apps/web/src/main.tsx`, `lib/router.tsx`, `styles.css`, `__tests__` | Web tests 12/12 (2 files: router 3 + lib 9 covering wallet store, Telegram adapter, API header, registration proofs); browser-verified header/tabs in EVIDENCE §8 | DONE |
| 3.2 Non-custodial wallet create/import/export/new/disconnect in `localStorage` | `apps/web/src/lib/wallet.ts`, `state/AppContext.tsx`, `pages/Settings.tsx` | Typecheck/build PASS; UI in source; browser verification for Home balance in EVIDENCE §8 | DONE (demo-only; see 6.2) |
| 3.3 Pages: Home, Send, Receive, Activity, Tip, Split, Pay/Request, Register, Chat, Judge, Settings | `apps/web/src/pages/*` | Web build PASS; 7 routes browser-verified in EVIDENCE §8; other pages code/API-verified | DONE |
| 3.4 Receive QR generation + evidence files | `apps/web/src/pages/Receive.tsx`, `docs/evidence-receive-qr.svg`, `docs/evidence-receive-qr.png`, `docs/evidence-receive-page.png` | Evidence files exist; EVIDENCE §8: 480 px PNG QR data URL rendered; screenshot 750x438 | DONE |
| 3.5 Browser verification of every UI screen (Judge Mode, Demo chat, Register, Settings included) | `docs/EVIDENCE.md` §8, `docs/assets/` | Interactive browser verification recorded for 7 routes in §8; real headless-Edge screenshots (2026-12-29) also captured Judge/Chat/Register/Settings and 6 other routes in `docs/assets/` (10 routes total) | PARTIAL |
| 3.6 Browser E2E test suite (e.g. Playwright) | No E2E browser test dependency in `package.json` | 12 web unit tests exist (router + lib); no Playwright/Cypress suite; browser checks were manual CDP scripts recorded in EVIDENCE | NOT DONE |
| 3.7 Funded-wallet top-up control reachable | `apps/web/src/components/FundCard.tsx` | Component has a `Top up` state but pages only render the card while unfunded; dead control documented in FEATURE-GUIDE §19 | NOT DONE (low priority) |
| 3.8 `pnpm dev` Vite `/api` proxy | `apps/web/vite.config.ts` | Proxy configured: `/api` -> `http://127.0.0.1:8787` (or `VITE_API_TARGET`). Verified 2026-12-29: a Vite dev server on an alternate port proxied `/api/config` to the live API on `:8787` (200 JSON). `pnpm build && pnpm start` on `:8787` remains the recommended judging path | DONE |

### Phase 4 — Packaging, tests, CI/release, clean clone

| Step | Owner artifact | Verification command / observation | Status |
|---|---|---|---|
| 4.1 Root scripts and engine/package-manager pin | `package.json` | Scripts `dev`, `build`, `start`, `setup`, `seed`, `e2e`, `deploy:registry`, `test`, `typecheck`, `secret-sweep`, `check`; `engines.node >=22.11`; `packageManager pnpm@11.15.0` | DONE |
| 4.2 Environment documentation and defaults | `.env.example`, `apps/server/src/env.ts`, `README.md`, `docs/FEATURE-GUIDE.md` §18 | Variables listed match `.env.example`; `APP_VERSION`, `DATA_DIR`, `LOG_LEVEL` documented | DONE |
| 4.3 JS tests (server/shared/web) | `apps/server/src/__tests__/*`, `packages/shared/src/__tests__/*`, `apps/web/src/__tests__/*` | 2026-12-29: server 90/90 (12 files), shared 31/31 (2 files), web 12/12 (2 files) — 133 JS tests; includes `telegram-auth.test.ts`, `hardening.test.ts` CORS test, `lib.test.ts` | DONE |
| 4.4 Typecheck and builds | workspace `tsconfig.json`, `apps/web/vite.config.ts` | `pnpm typecheck` PASS; `pnpm --filter @orbitpay/web build` PASS (799.06 kB JS / 220.24 kB gzip); `pnpm --filter @orbitpay/server build` PASS | DONE |
| 4.5 Secret sweep | `scripts/secret-sweep.mjs` | `pnpm secret-sweep` -> `SECRET SWEEP CLEAN: scanned 143 tracked files, 7 .env secret values, 0 leaks` | DONE |
| 4.6 Live end-to-end testnet script | `scripts/e2e-testnet.ts` | Recorded live run 2026-12-29: `ok: true`, 31,321 ms, all flows + replay 409 — EVIDENCE §10. Requires live server + `.env` + testnet; not in CI | DONE (recorded run) |
| 4.7 CI workflow with independent JS and Rust jobs | `.github/workflows/ci.yml` | Last changed in `efff581`; branch pushed to `origin` at `d948662`. GitHub Actions run <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> succeeded 2026-12-29T14:36:02Z: JS Node 22, JS Node 24 and Rust `cargo test --lib` all success. Jobs: `js` (Node 22/24 matrix, frozen install, typecheck, tests, builds, secret sweep) and `contracts` (`cargo test --lib` on ubuntu-latest) | DONE |
| 4.8 Release tag / GitHub release | Git tags | `git tag --list` is empty | NOT DONE |
| 4.9 Clean-clone verification (fresh clone -> install -> setup -> build -> start -> Judge Mode -> verify tx) | This roadmap / `docs/EVIDENCE.md` | Temp clone `C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2` (2026-12-29): install, typecheck, tests and build passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s) succeeded; fresh `deploy-registry` succeeded with new contract `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE`, deploy tx `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`, `resolve_name` simulation OK. **Fresh `pnpm seed -- --reset` FAILED** with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. Known clean-clone fresh-seed defect; canonical seeded demo store works locally. Local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11. | BROKEN (fresh seed; install/setup/build/deploy-registry pass) |
| 4.10 Windows GNU host Rust test link | `contracts/registry/.cargo/config.toml`, `DECISIONS.md` D-013 | `cargo test --lib` passes 11/11 locally; plain `cargo test --manifest-path contracts/registry/Cargo.toml` (all targets) fails at host-cdylib link step on this Windows GNU toolchain (`too many exported symbols`); Linux/macOS/CI is the target | BROKEN (all-targets host-only; `cargo test --lib` passes 11/11; workaround: `cargo test --lib` / Linux / CI) |

### Phase 5 — Documentation and submission

| Step | Owner artifact | Verification command / observation | Status |
|---|---|---|---|
| 5.1 README (pitch, what works, quickstart, env, architecture, testnet IDs, docs links) | `README.md` | Updated 2026-12-29 with links to all new docs; no stale "not present" notes | DONE |
| 5.2 Judge Guide (fastest check, local run, click-by-click, demo vs live, timing, tests, troubleshooting) | `JUDGE_GUIDE.md` | Written 2026-12-29; commands/routes/ports match repo; limitations describe conditional initData HMAC validation, localStorage demo custody, x402 v2 scope; updated test counts (90/12/31) and Vite proxy | DONE |
| 5.3 License | `LICENSE` | MIT License, Copyright (c) 2026 OrbitPay contributors | DONE |
| 5.4 Canonical evidence log | `docs/EVIDENCE.md` | Real testnet IDs/txs/Horizon checks/browser notes, §1–§12 (not edited by this pass) | DONE |
| 5.5 Feature guide (every shipped feature, click paths, defaults, limits, dead controls, honest limitations) | `docs/FEATURE-GUIDE.md` | Written 2026-12-29 from shipped source and verified tests/EVIDENCE | DONE |
| 5.6 Guided tour (single self-contained HTML, real screenshots + numbered callouts, Back/Next + arrow keys, Judge Mode walkthrough, no side effects) | `docs/tour/onboarding.html` | Updated 2026-12-29; embeds `docs/evidence-receive-page.png` and `docs/assets/judge.png` as base64; numbered callouts on visible controls; no external requests/fetch; Judge Mode step uses the real screenshot (below-fold card noted) | DONE |
| 5.7 Living roadmap and completion audit | `ROADMAP.md` (this file) | Written 2026-12-29; every step has artifact + verification + status | DONE |
| 5.8 Submission checklist and self-assessment | `SUBMISSION.md` | Updated 2026-12-29; repo link `https://github.com/eleven-smg/telegram-stellar-pay` branch `orbit/telegram-stellar-pay-v1`; honest TODO items | DONE |
| 5.9 Go-live runbook (BotFather, hosting, HTTPS, env, verification, security, rollback) | `docs/GO_LIVE.md` | Written 2026-12-29; human steps clearly marked; no invented deployment URLs | DONE |
| 5.10 Demo video script (2–3 min shot list, verified vs recorded) | `docs/VIDEO_SCRIPT.md` | Written 2026-12-29; updated to status RECORDED + COMMITTED (`demo-video.mp4` at repo root, commit `98b1aa6`; DoraHacks upload/edit pending, not confirmed) | DONE (script) |
| 5.11 Submission copy blocks (no invented deployment URLs/prizes) | `docs/SUBMISSION_COPY.md` | Written 2026-12-29; copy blocks for forms/README blurbs; honest limitations included | DONE |
| 5.12 Demo video committed | `demo-video.mp4` (repo root) | Committed at repo root in commit `98b1aa6`: 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes using Windows SAPI Zira via the `demo-video` skill; covers home, Judge Mode seed, chat `/help` + `/balance` + x402 buy, tip form, split, request, receive QR, activity filter, register, outro. DoraHacks video upload/edit pending (not confirmed) | DONE (committed; upload pending, not confirmed) |
| 5.13 Branch pushed and GitHub repo confirmed public | Git remote `origin` | Repo <https://github.com/eleven-smg/telegram-stellar-pay> is public (verified `private:false` via GitHub API); branch `orbit/telegram-stellar-pay-v1` pushed to `origin` at `d948662`; CI green (<https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, completed success 2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib`) | DONE |
| 5.14 Hackathon portal submission form completed | DoraHacks BUIDL | Public page <https://dorahacks.io/build/57508> live link and description updated 2027-01-02 via signed-in Chrome (Render URL, bot polling status, current transaction evidence; old trycloudflare link removed) and verified in the browser. Earlier submission ID `63276` is unverified and not visible on the public page. DoraHacks video upload/edit pending (not confirmed) | PARTIAL (page text updated; video upload pending) |

### Phase 6 — Post-v1 / honest future items

| Step | Owner artifact | Verification command / observation | Status |
|---|---|---|---|
| 6.1 Telegram initData HMAC validation on Mini App registration (bot-token mode) | `apps/server/src/telegram-auth.ts`, `apps/server/src/routes/core.ts`, `apps/server/src/__tests__/telegram-auth.test.ts`, `apps/web/src/lib/api.ts` | DONE 2026-12-29: HMAC-SHA256 WebAppData verification, 24 h max age/5 min future skew, verified user id -> `tgHash`, 401 `telegram_auth_failed`; 3 tests pass; frontend sends `X-Telegram-Init-Data`. Demo Mode without a bot token intentionally does not require initData | DONE (bot-token mode) |
| 6.1b Extend initData/session authentication to any future identity-sensitive endpoint beyond registration | `apps/server/src/**` | Not needed for current endpoints (other Mini App actions are wallet-signature/on-chain verified); add tests if new endpoints trust Telegram identity | NOT DONE (future) |
| 6.2 Passkey/WebAuthn smart wallet or encrypted keystore replacing plaintext `localStorage` secret | `apps/web/src/lib/wallet.ts`, `BACKLOG.md` | Not implemented; secret stored in `localStorage` (`orbitpay:secret:v1`) for demo | NOT DONE |
| 6.3 Official Stellar x402 v2 alignment / public facilitator compatibility | `apps/server/src/x402.ts`, `DECISIONS.md` D-008 | Current flow is 402-style x402 v1 HTTP wire shape with in-process verifier; not official v2 | NOT DONE |
| 6.4 Public HTTPS deployment + live Telegram bot + Mini App menu button | `docs/GO_LIVE.md`, Render env vars, Telegram Bot API | 2027-01-02: live at <https://orbitpay-stellar-demo.onrender.com/> (Render Free, `AUTO_SEED=1`, keepalive loops); `@StellarPayOrbitBot` polling with hidden token; Mini App menu button `web_app` "Open OrbitPay" set to Render URL (verified via `getChatMenuButton`); commands 8/8; `/api/bot/simulate` 403; UI read-only; registration requires Telegram initData (browser 401, Register page notice). Actual Telegram user message/reply not yet witnessed | DONE (except live chat reply witness) |
| 6.5 Real USDC support (`ASSET_MODE=official`, Circle testnet USDC faucet/trustlines; mainnet later) | `apps/server/src/env.ts`, `.env.example`, `docs/GO_LIVE.md` | Only a config switch exists; not verified with Circle USDC; mainnet out of scope | NOT DONE |
| 6.6 Independent security audit / penetration review | External audit (none) | No audit performed; code is a hackathon testnet demo | NOT DONE |
| 6.7 Web E2E browser test suite in CI | `package.json`, `apps/web/**` | 12 web unit tests (router + lib); no Playwright/Cypress suite | NOT DONE |
| 6.8 SQLite (or other durable DB) store migration | `apps/server/src/store.ts`, `BACKLOG.md` | JSON file store with atomic writes is used; fine for demo volume | NOT DONE (deferred) |
| 6.9 Telegram inline-mode group tips, subscriptions, SEP-24 ramp, etc. | `BACKLOG.md` | Deliberately deferred post-v1 | NOT DONE |
| 6.10 CI green run URL and release tag after push | `.github/workflows/ci.yml`, GitHub Actions | CI run green: <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> (2026-12-29T14:36:02Z, JS Node 22/24 + Rust `cargo test --lib`); workflow last changed in `efff581`; release tag still missing | PARTIAL (CI green; release tag missing) |

---

## 3. Known defects and workarounds (do not hide)

| Defect | Owner artifact | Evidence | Workaround / next action |
|---|---|---|---|
| Clean-clone fresh seed fails (`Bad union switch: 1`) | `apps/server/src/seed.ts`, `@stellar/stellar-base@13.1.0` | Fresh `pnpm seed -- --reset` in temp clone FAILED with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null | Canonical seeded demo store works locally; fresh-clone send/seed flows are untested. Fixing needs an SDK upgrade (out of scope for this round). |
| Windows GNU `cargo test` link failure (all targets) | `contracts/registry/.cargo/config.toml` | `rust-lld: error: too many exported symbols (got 84090, max 65535)` / MinGW `export ordinal too large`; `cargo test --lib` passes 11/11 locally | Run `cargo test --lib` locally, or run all-target contract tests on Linux/macOS or GitHub Actions `ubuntu-latest`; 11/11 passed earlier 2026-12-22 (D-013) |
| FundCard `Top up` state unreachable | `apps/web/src/components/FundCard.tsx`, pages | Card only rendered when `!balance.funded` | Future UI change: render FundCard for funded wallets on Home/Settings |
| Demo Mode has no Telegram authentication | `apps/server/src/routes/core.ts`, `apps/server/src/telegram-auth.ts` | initData HMAC is enforced only when `TELEGRAM_BOT_TOKEN` is configured; Demo Mode (no token) accepts client tgHash/tgId by design for local judging | Live deployment sets `TELEGRAM_BOT_TOKEN` so registration requires verified initData; keep Demo Mode local/private |
| Raw `G…` Send not recorded in activity | `apps/web/src/pages/Send.tsx` | `recorded = false` for raw address path | Documented in UI and guide; future: indexer picks up incoming payment for known users only |
| Split UI only creates equal splits | `apps/web/src/pages/Split.tsx` | `mode: 'equal'` hardcoded | Use bot `/split 30 40 30 ...` for per-person amounts; future form |
| No request cancel endpoint/UI | `apps/server/src/routes/payments.ts`, `apps/web/src/pages/Pay.tsx` | No cancel route; UI only displays status | Future feature; not claimed |

---

## 4. Resume/progress notes

- **Completed evidence:** P2-T2 DONE (17/20) at commit `c18721c`, trackers committed at `11fd959`;
  docs deliverables 5.1–5.11 committed in `efff581`/`cb31757` (plus fresh-clone fixes
  `edef903`, `b13dd27`; with a reconciliation pass uncommitted: initData/CORS/proxy counts, 10
  reference screenshots in `docs/assets/`, Judge Mode screenshot embedded in the tour); JS tests
  133/133
  (server 90, shared 31, web 12), typecheck,
  builds and secret sweep clean (143 files, 0 leaks); Vite dev proxy verified on an alternate port
  against `:8787` (HTTP 200 JSON); Telegram initData HMAC validation tests 3/3; `cargo test --lib`
  11/11 on Windows GNU; live e2e run (EVIDENCE §10); Judge Mode seed/status and contract
  registration (EVIDENCE §11); indexer live status/sync (EVIDENCE §9); interactive browser
  verification subset 7 routes (EVIDENCE §8) plus 10 headless-Edge reference screenshots
  (`docs/assets/`).
- **Current defects (updated 2027-01-02):** clean-clone fresh seed FAILED earlier with
  `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR`
  parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve`
  swallows the same error and returns null (canonical seeded demo store works locally); Windows
  GNU all-target Rust link failure (`cargo test --lib` passes 11/11); FundCard Top up unreachable;
  x402 not official v2; browser E2E suite absent; hosted Render demo live at
  <https://orbitpay-stellar-demo.onrender.com/> (Render Free, ephemeral disk, keepalive loops
  every ~4 min) with `@StellarPayOrbitBot` polling (`botMode: polling`), 8 commands, Mini App menu
  button set, `/api/bot/simulate` 403 and web chat read-only; real Telegram user `/start` reply
  not yet witnessed; DoraHacks page text/link updated 2027-01-02 (old trycloudflare link
  removed), video upload/edit pending (not confirmed); submission ID 63276 unverified/not visible
  on the public page; Render auto-deploy on later pushes did not trigger, so future app changes
  need manual deploy; code commit `3db9e4d` deployed as `dep-dcsjlh942hec73dks0vg`; tests 133 pass
  (server 90/90, web 12/12, shared 31/31).
- **Exact next actions (dependency order):**
  1. Send `/start` to `@StellarPayOrbitBot` in Telegram and verify the reply appears (bot is
     already polling on Render with the token configured; this is the only missing live chat
     proof). Do not print or commit the token.
  2. Upload/edit the committed `demo-video.mp4` (commit `98b1aa6`) on the DoraHacks BUIDL
     (<https://dorahacks.io/build/57508>); page text/link update is done (verified), video upload
     is still pending.
  3. Fix the clean-clone fresh seed defect (`Bad union switch: 1` in
     `@stellar/stellar-base@13.1.0`; likely needs an SDK upgrade) and record the log.
  4. Decide whether to disable `JUDGE_MODE`/`DEMO_MODE` on a production-like instance; note that
     with `TELEGRAM_BOT_TOKEN` set, registration already requires Telegram initData and browser
     simulation is off. Render auto-deploy is inactive; deploy manually after code changes.
  5. Post-v1: implement 6.2 secure key storage/passkey, 6.3 x402 v2 alignment, 6.5 real USDC
     support, 6.6 security audit, 6.7 browser E2E suite.
- **Decisions needed from user/lead:** custom domain/paid always-on host (Render Free is in use); whether to keep Judge/Demo Mode
  enabled on the public instance; whether to spend time on official Circle testnet USDC vs demo
  TUSD; whether to add a full browser E2E suite before submission.
