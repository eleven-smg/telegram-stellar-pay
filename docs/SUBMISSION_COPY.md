# OrbitPay — Submission Copy

Copy-paste blocks for hackathon forms, README blurbs, and judge handouts. Everything here is
written from the shipped repository and the evidence in `docs/EVIDENCE.md`.

**Repo:** <https://github.com/eleven-smg/telegram-stellar-pay> (public, verified `private:false`
via GitHub API)
**Branch:** `orbit/telegram-stellar-pay-v1`
**Live demo (Render Free, verified 2027-01-02):** <https://orbitpay-stellar-demo.onrender.com/>
**Demo video:** <https://cdn.jsdelivr.net/gh/eleven-smg/telegram-stellar-pay@32f8153/demo-video.mp4>
(HTTP 200, `video/mp4`, 4,332,379 bytes; also committed at repo root as `demo-video.mp4`)
**DoraHacks BUIDL:** <https://dorahacks.io/build/57508> — application 63276, status 4, track 4848
(Default Track); verified public API fields: `demo_url` and `demo_video_url` set (2027-01-01).

---

## 1. One-line pitch

> OrbitPay — send, split, tip and get paid in a test stablecoin without leaving Telegram. Your
> @username is your Stellar address, usernames live on a Soroban registry, and every receipt links
> to a real Stellar testnet transaction.

## 2. Short description (about 50 words)

> OrbitPay is a non-custodial Stellar wallet and social payments Mini App for Telegram. `/tip`,
> `/split` and `/pay` work in chat while the Mini App handles signing, balances, QR receive and
> username registration against a Soroban contract. It also includes a 402-style x402 paywall for
> paid insights. Everything runs on Stellar testnet with a demo token, Test USDC (TUSD).

## 3. Medium description (about 150 words)

> OrbitPay brings social payments to Telegram on Stellar testnet. A `@username` is the address:
> users claim a handle through a Soroban registry contract (with fee-sponsored registrations), then
> tip, split bills, and create one-tap payment request links from the Mini App or bot commands.
> The browser wallet is non-custodial — keys are generated and kept on the device and never sent to
> the server — and every payment is a real Stellar testnet transaction verified on Horizon before
> it is recorded. Activity aggregates tips, split shares, requests, x402 purchases and
> registrations with explorer links. A Demo Chat runs the same bot engine without a Telegram token,
> and a Premium Insight card demonstrates an HTTP 402 payment challenge that returns paid content
> plus a receipt. Judge Mode seeds the whole story with real testnet transactions. The asset is a
> repo-issued demo token labelled "Test USDC (TUSD)" — testnet only, no real funds, not Circle
> USDC.

## 4. Long description (submission form body)

### The opportunity

Group chats are where people split bills, tip friends, and ask to get paid — but crypto wallets
are separate apps with long addresses. Typing a 56-character `G…` address in a chat is unusable,
and "who owes whom" lives in screenshots and memory. OrbitPay turns a `@username` into a Stellar
address and settles payments on Stellar testnet with verifiable receipts.

### What this addresses

- **`@username` identity on-chain.** A Rust/Soroban registry contract maps a username + a one-way
  hash of the Telegram id to an ed25519 Stellar public key. Registrations are fee-sponsored by the
  server: the wallet signs, the server pays the network fee, and a backend mirror keeps reads fast.
  The original deployment is contract
  `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` (deploy tx
  `57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc`).
- **Social payments in the Mini App.** Tip a registered `@username`; create an equal split (the
  creator keeps their own share, other participants pay with `split:<token>` memos until the split
  settles); create a payment request link that can be paid once (`req:<token>`, second attempt
  rejected with 409); send to a raw `G…` address; and show a QR code for your public address.
- **Telegram bot engine.** `/start`, `/help`, `/wallet`, `/balance`, `/register`, `/tip`, `/split`,
  `/pay` are implemented in a shared `BotEngine` with a grammY long-polling adapter. Without a
  Telegram token, the same engine is simulated in the in-app Demo Chat.
- **402-style x402 agent payment.** `/api/x402/insight` answers `402 Payment Required` with a
  challenge; the client signs a Stellar payment with memo `x402:<nonce>` and retries with
  `X-PAYMENT`; the server verifies, submits, records a receipt and returns the paid insight with
  `X-PAYMENT-RESPONSE`. Replays return 409.
- **Judge Mode.** One click seeds registrations, a tip, a settled 3-way split, a paid request and
  an x402 purchase with **real Stellar testnet transactions**, shows counts and public demo keys,
  and links every tx to stellar.expert. Reset clears only the local store.
- **Non-custodial browser wallet.** Create/import/export/new/disconnect in Settings; the secret is
  generated in the browser and stored only in `localStorage` for this demo, never sent to the
  server.
- **Telegram auth for registration.** When a live bot token is configured,
  `POST /api/registry/register` requires a server-verified Telegram `X-Telegram-Init-Data` header
  (HMAC-SHA256 WebAppData scheme, 24 h max age, verified user id -> `tgHash`; missing/invalid
  returns 401 `telegram_auth_failed`). The Mini App client attaches the header automatically. In
  tokenless Demo Mode, local judging registration does not require initData.

### Verified on Stellar testnet

Canonical 2026-12-22 seed run (all successful on Horizon, full hashes in `docs/EVIDENCE.md` §4):

| Flow | Tx hash |
|---|---|
| Tip @alice -> @bob, 1.5 TUSD, memo `coffee` | `ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2` |
| Split share @bob -> @alice, 10 TUSD, `split:qra82pigu` | `a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86` |
| Split share @carol -> @alice, 10 TUSD, `split:qra82pigu` | `03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308` |
| Payment request @alice -> @bob, 4.5 TUSD, `movie tickets` | `b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd` |
| x402 insight @alice -> treasury, 0.05 TUSD | `49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2` |

Later live runs (full hashes in `docs/EVIDENCE.md` §7–§11): P4-T2 tip `c88416ea...`; P4-T3 request
`01627367...` + split `2pb1rruwf`; P4-T4 contract-mode registration `b0a37d9d...`; P5-T1 end-to-end
run `ok: true` in 31,321 ms (`a7085ec2...`, `c47c935e...`, `bd1fmnv35`, `va69r0has`,
`05acb89b...`).

### Tech stack

- **Web:** React 19, Vite 6, Tailwind 4, TypeScript, `qrcode`, `@stellar/stellar-sdk`/`stellar-base`
  in the browser.
- **Server:** Node.js >= 22.11, Fastify, zod validation, `@fastify/rate-limit`, grammY bot adapter,
  JSON file store with atomic writes and serialized mutations.
- **Shared:** pure TypeScript money (integer stroops), split math, validation, crypto messages,
  formatting, links, types (31 tests).
- **Contract:** Rust / Soroban username registry (11 unit tests in `src/test.rs`; wasm built with
  `stellar contract build`).
- **Tooling:** pnpm 11.15.0 workspaces, tsx scripts, secret-sweep script, GitHub Actions workflow
  (JS + Rust jobs).

### Local test status (verified 2026-12-29)

- `pnpm typecheck` — PASS.
- Server tests — **90/90** (12 files); shared — **31/31** (2 files); web — **12/12** (2 files);
  **133 JS tests** total.
- Web build — PASS (799.06 kB JS / 220.24 kB gzip); server build — PASS.
- `pnpm secret-sweep` — clean (143 tracked files, 7 `.env` secret values, 0 leaks).
- Vite dev proxy — `/api` proxied to `127.0.0.1:8787`; verified 2026-12-29 on an alternate dev
  port against the live API.
- `pnpm e2e` — recorded live run PASS (`ok: true`, 31,321 ms; requires live server + `.env` +
  testnet; not in CI).
- `cargo test --lib --manifest-path contracts/registry/Cargo.toml` — PASS, 11/11 on Windows GNU
  (2026-12-29). Plain `cargo test` (all targets) currently fails at the Windows host-cdylib link
  step. CI runs `cargo test --lib` on `ubuntu-latest`, and GitHub Actions run
  <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> completed success
  2026-12-29T14:36:02Z: JS Node 22, JS Node 24 and Rust `cargo test --lib` all success.
  Branch `orbit/telegram-stellar-pay-v1` is pushed to `origin`; repo public (verified
  `private:false` via GitHub API).
- Fresh-clone verification (2026-12-29) in temp clone
  `C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2`: install, typecheck, tests and
  build passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s)
  succeeded; fresh `deploy-registry` succeeded with new contract
  `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE`, deploy tx
  `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`, and `resolve_name` simulation
  OK. **Fresh `pnpm seed -- --reset` FAILED** with `Bad union switch: 1` inside
  `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23
  `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same
  error and returns null. Known clean-clone fresh-seed defect; canonical seeded demo store works
  locally. Local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11; clean-clone
  install/typecheck/build passed; clean-clone seed failed as above. A dependency upgrade attempt
  was not validated, so it is not included.

### Links

- Repo: <https://github.com/eleven-smg/telegram-stellar-pay> (public; branch
  `orbit/telegram-stellar-pay-v1`)
- Live demo: <https://orbitpay-stellar-demo.onrender.com/> (Render Free, verified 2027-01-02:
  HTTP 200 Mini App + assets; `/api/health` 200; `/api/config` 200 JSON with Render
  `publicBaseUrl`; `/api/demo/status` seeded true; `/api/x402/offer` 200)
- Demo video: <https://cdn.jsdelivr.net/gh/eleven-smg/telegram-stellar-pay@32f8153/demo-video.mp4>
  (HTTP 200 `video/mp4`, 4,332,379 bytes)
- Judge Guide: [`JUDGE_GUIDE.md`](../JUDGE_GUIDE.md)
- Evidence: [`docs/EVIDENCE.md`](EVIDENCE.md)
- Feature Guide: [`docs/FEATURE-GUIDE.md`](FEATURE-GUIDE.md)
- Guided tour: [`docs/tour/onboarding.html`](tour/onboarding.html)
- Reference screenshots: [`docs/assets/README.md`](assets/README.md) (10 real headless-Edge
  captures, 2026-12-29)
- Roadmap: [`ROADMAP.md`](../ROADMAP.md)
- Go-live runbook: [`docs/GO_LIVE.md`](GO_LIVE.md)
- Video script / recording: [`docs/VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md) (`demo-video.mp4` committed
  at repo root, commit `98b1aa6`)
- Submission checklist: [`SUBMISSION.md`](../SUBMISSION.md)
- DoraHacks BUIDL: <https://dorahacks.io/build/57508> (application 63276, status 4, track 4848;
  `demo_url` and `demo_video_url` verified in the public API 2027-01-01)

---

## 5. Track and category answers

- **Primary track:** Telegram Stellar Pay (hackathon track 4848).
- **Secondary proof point:** x402 / agent payments (implemented as a 402-style Stellar testnet
  paywall, not official x402 v2).
- **Network:** Stellar testnet (`Test SDF Network ; September 2015`). No mainnet.
- **Asset:** repo-issued demo token `TUSD`, displayed as **"Test USDC (TUSD)"** — not Circle USDC.
- **Live demo URL:** <https://orbitpay-stellar-demo.onrender.com/> (Render Free, verified
  2027-01-02; serves the Mini App root and assets, `/api/config` with `demoMode: true`,
  `registryMode: backend` and the Render `publicBaseUrl`, `/api/health` 200, `/api/demo/status`
  `seeded: true`, `/api/x402/offer` 200; local run also works).
- **Video URL:** <https://cdn.jsdelivr.net/gh/eleven-smg/telegram-stellar-pay@32f8153/demo-video.mp4>
  (HTTP 200 `video/mp4`, 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated
  scenes; also at repo root `demo-video.mp4`, commit `98b1aa6`).
- **Submission:** DoraHacks BUIDL <https://dorahacks.io/build/57508> (application 63276, status 4,
  track 4848); description rewritten with "The opportunity", "What this addresses" and "Production
  readiness"; `demo_url` and `demo_video_url` verified via the public API.
- **Team/contact:** not specified in the repository; fill in from the submission portal.

---

## 6. Production readiness

- **Testnet only, demo asset.** `TUSD` / "Test USDC (TUSD)" is a repo-issued test token with no
  cash value, not Circle USDC. `ASSET_MODE=official` is only a config switch and was not verified
  against Circle's testnet faucet. No mainnet, fiat ramp, or custody.
- **Live Telegram bot chat reply not yet witnessed end-to-end.** `@StellarPayOrbitBot` is
  configured on Render with hidden `TELEGRAM_BOT_TOKEN` and runs in long-polling mode
  (`botMode: polling`); Telegram API shows 8 commands and the Mini App menu button, webhook empty.
  A real user message/reply has not been observed. Bot code, handler tests, and tokenless Demo
  Chat simulation are included.
- **Telegram initData HMAC validation is conditional.** It is enforced on Mini App registration
  only when `TELEGRAM_BOT_TOKEN` is configured (the hosted Render demo sets it); the client
  attaches `X-Telegram-Init-Data` automatically inside Telegram. Outside Telegram, the Register
  page shows a "Registration requires Telegram" notice and the API returns 401. In Demo Mode
  without a token, registration does not require initData and Telegram identity is not
  authenticated. Verified by unit/API tests and a live 401 check; not yet by a full Telegram
  client round-trip.
- **Wallet secret is stored unencrypted in browser `localStorage`** for this demo — not production
  custody; no passkey/WebAuthn or encrypted keystore yet.
- **No independent security audit.**
- **x402 is a 402-style Stellar testnet paywall** wire-compatible with the x402 v1 HTTP flow using
  an in-process verifier/submitter — not official Stellar x402 v2 and not a public facilitator.
- **CI is green; repo is public** (run
  <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, completed success
  2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib` all success). The Windows
  GNU all-target `cargo test` link failure is documented (`cargo test --lib` passes 11/11); CI
  targets `ubuntu-latest`.
- **Live demo is hosted on Render Free** (`https://orbitpay-stellar-demo.onrender.com/`, verified
  2027-01-02) with the live Telegram bot polling (`botMode: polling`, 8 commands, Mini App menu
  button) and code commit `3db9e4d` deployed. It has an ephemeral disk, sleeps after 15 minutes
  idle, and is kept awake by GitHub Actions keepalive loops pinging every ~4 minutes in chained
  5h45m runs; `AUTO_SEED=1` re-seeds real testnet demo transactions after cold starts. There is
  no paid always-on SLA or custom domain. The earlier quick-tunnel URL is retired. The repo
  includes the full local start path (`pnpm install && pnpm build && pnpm start`).
- **Clean-clone fresh seed currently fails.** Fresh `pnpm seed -- --reset` in a clean clone FAILED
  with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (protocol-23
  `SorobanTransactionData` parsing via `rpc.simulateTransaction`); `registryResolve` swallows the
  same error and returns null. The canonical seeded demo store works locally.
- **Web tests cover the lib layer, not full browser flows** (12/12 across 2 files: router, wallet
  storage, Telegram adapter, API header, registration proofs, transaction building); browser
  verification is recorded for 7 routes in `docs/EVIDENCE.md` §8, not every screen, and there is
  no Playwright/Cypress E2E suite.
- **Recommended run path is `:8787`** (`pnpm build && pnpm start`; default `PORT`). The local
  verification run used `http://127.0.0.1:8788`. `pnpm dev` proxies `/api` from Vite `:5173` to
  `http://127.0.0.1:8787` (override `VITE_API_TARGET`; live probe HTTP 200 JSON verified
  2026-12-29), but `:8787` is the browser-verified judging path.
- **JSON file store** (`apps/server/data/*.json`) is used for demo volume; no database.

---

## 7. Do-not-claim list (for reviewers/editors)

Do **not** add any of these unless they become real and are recorded in `docs/EVIDENCE.md`:

- A custom domain for the live demo, or a permanent-hosting guarantee for Render Free (15-minute
  idle sleep, ephemeral disk, no SLA).
- A public YouTube/Loom video URL (the video is hosted on jsDelivr from the repo's committed
  `demo-video.mp4`).
- That the live Telegram bot has an end-to-end chat reply proof (`@StellarPayOrbitBot` is
  configured and polling, commands and menu button are set, but no user message/reply has been
  observed yet).
- That a clean-clone fresh seed works (it FAILED with `Bad union switch: 1` in
  `@stellar/stellar-base@13.1.0`; the canonical seeded demo store works locally).
- A Circle USDC run, mainnet deployment, fiat on/off-ramp, or custody service.
- An independent security audit, penetration test, or "production-ready" claim.
- User numbers, adoption metrics, benchmark timings beyond the measured 31 ms already-seeded seed
  and 31,321 ms e2e run.
- Prizes, awards, rankings, or guarantees.
- That the x402 endpoint is official Stellar x402 v2 or uses a public facilitator.
- That Telegram initData is authenticated server-side in Demo Mode / without a bot token, or that
  any endpoint beyond Mini App registration authenticates Telegram identity.

---

## 8. Social / README blurb (short)

> OrbitPay — Telegram Stellar Pay. Non-custodial Stellar wallet + social payments in a Telegram
> Mini App: @username registry on Soroban, tips, equal splits, one-tap payment requests, QR
> receive, a 402-style x402 paid insight, and one-click Judge Mode seeding real Stellar testnet
> transactions. Testnet only; demo asset Test USDC (TUSD), not Circle USDC.
> Live demo (Render Free): https://orbitpay-stellar-demo.onrender.com/
> Video: https://cdn.jsdelivr.net/gh/eleven-smg/telegram-stellar-pay@32f8153/demo-video.mp4
> Repo: https://github.com/eleven-smg/telegram-stellar-pay (branch
> `orbit/telegram-stellar-pay-v1`).
