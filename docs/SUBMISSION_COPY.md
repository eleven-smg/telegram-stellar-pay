# OrbitPay — Submission Copy

Copy-paste blocks for hackathon forms, README blurbs, and judge handouts. Everything here is
written from the shipped repository and the evidence in `docs/EVIDENCE.md`. **No hosted deployment
URL, public video URL, prize, award, user count, or benchmark is claimed** because none exists
yet. The demo video is committed at the repo root as `demo-video.mp4` (commit `98b1aa6`;
DoraHacks video upload/edit pending, not confirmed). The public DoraHacks BUIDL page
<https://dorahacks.io/build/57508> exists (OrbitPay - Telegram Stellar Pay, hackathon Stellar
Hacks: Full Orbit), but its text is stale and the signed-in submission/update could not be
confirmed (browser session/auth blocked); the earlier submission ID `63276` is unverified and not
visible on the public page.

**Repo:** <https://github.com/eleven-smg/telegram-stellar-pay> (public, verified `private:false`
via GitHub API)
**Branch:** `orbit/telegram-stellar-pay-v1`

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

### The problem

Group chats are where people split bills, tip friends, and ask to get paid — but crypto wallets
are separate apps with long addresses. Typing a 56-character `G…` address in a chat is unusable,
and "who owes whom" lives in screenshots and memory.

### What OrbitPay does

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

### Local test status (2026-12-29)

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
  `.github/workflows/ci.yml` was last changed in `efff581`; branch
  `orbit/telegram-stellar-pay-v1` is pushed to `origin` at `d948662`; repo public (verified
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
  install/typecheck/build passed; clean-clone seed failed as above.

### Links

- Repo: <https://github.com/eleven-smg/telegram-stellar-pay> (public; branch
  `orbit/telegram-stellar-pay-v1`)
- Judge Guide: [`JUDGE_GUIDE.md`](../JUDGE_GUIDE.md)
- Evidence: [`docs/EVIDENCE.md`](EVIDENCE.md)
- Feature Guide: [`docs/FEATURE-GUIDE.md`](FEATURE-GUIDE.md)
- Guided tour: [`docs/tour/onboarding.html`](tour/onboarding.html)
- Reference screenshots: [`docs/assets/README.md`](assets/README.md) (10 real headless-Edge
  captures, 2026-12-29)
- Roadmap: [`ROADMAP.md`](../ROADMAP.md)
- Go-live runbook: [`docs/GO_LIVE.md`](GO_LIVE.md)
- Video script / recording: [`docs/VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md) (`demo-video.mp4` committed
  at repo root, commit `98b1aa6`; DoraHacks upload/edit pending, not confirmed)
- Submission checklist: [`SUBMISSION.md`](../SUBMISSION.md)
- DoraHacks BUIDL: <https://dorahacks.io/build/57508> (public page exists; text stale; signed-in
  edit/video upload not confirmed; earlier submission ID 63276 unverified/not visible on the
  public page)

---

## 5. Track and category answers

- **Primary track:** Telegram Stellar Pay.
- **Secondary proof point:** x402 / agent payments (implemented as a 402-style Stellar testnet
  paywall, not official x402 v2).
- **Network:** Stellar testnet (`Test SDF Network ; September 2015`). No mainnet.
- **Asset:** repo-issued demo token `TUSD`, displayed as **"Test USDC (TUSD)"** — not Circle USDC.
- **Live demo URL:** **none** — no hosted public HTTPS live URL yet; local run verified at
  <http://127.0.0.1:8788> (tunnels tried failed: trycloudflare NXDOMAIN, localtunnel HTTP 408,
  localhost.run URL not captured). Local run instructions are in `README.md` / `JUDGE_GUIDE.md`; a
  hosted HTTPS link is a human follow-up (`docs/GO_LIVE.md`).
- **Video URL:** **none (public URL pending)** — the demo video is committed as `demo-video.mp4`
  at the repo root (commit `98b1aa6`; 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s,
  17 narrated scenes using Windows SAPI Zira via the `demo-video` skill; covers home, Judge Mode
  seed, chat `/help` + `/balance` + x402 buy, tip form, split, request, receive QR, activity
  filter, register, outro); DoraHacks video upload/edit pending (not confirmed).
- **Submission:** public DoraHacks BUIDL page <https://dorahacks.io/build/57508> exists (OrbitPay -
  Telegram Stellar Pay, hackathon Stellar Hacks: Full Orbit), but its text is stale and the
  signed-in submission/update could not be confirmed (browser session/auth blocked); the earlier
  submission ID `63276` is unverified and not visible on the public page.
- **Team/contact:** not specified in the repository; fill in from the submission portal.

---

## 6. Honest limitations (include these; do not hide them)

- **Testnet only, demo asset.** `TUSD` / "Test USDC (TUSD)" is a repo-issued test token with no
  cash value, not Circle USDC. `ASSET_MODE=official` is only a config switch and was not verified
  against Circle's testnet faucet. No mainnet, fiat ramp, or custody.
- **No hosted demo or live bot end-to-end proof.** No hosted public HTTPS live URL yet; local run
  verified at <http://127.0.0.1:8788>; tunnels tried failed (trycloudflare NXDOMAIN, localtunnel
  HTTP 408, localhost.run URL not captured). The token for `@StellarPayOrbitBot` was validated,
  but no chat updates/webhook were received and no end-to-end chat flow was exercised. Bot code,
  handler tests, and Demo Chat simulation are included.
- **Telegram initData HMAC validation is conditional.** It is enforced on Mini App registration
  only when `TELEGRAM_BOT_TOKEN` is configured (live-bot mode); the client attaches
  `X-Telegram-Init-Data` automatically. In Demo Mode without a token, registration does not
  require initData and Telegram identity is not authenticated. Verified by unit/API tests, not
  against a live Telegram client here.
- **Wallet secret is stored unencrypted in browser `localStorage`** for this demo — not production
  custody; no passkey/WebAuthn or encrypted keystore yet.
- **No independent security audit.**
- **x402 is a 402-style Stellar testnet paywall** wire-compatible with the x402 v1 HTTP flow using
  an in-process verifier/submitter — not official Stellar x402 v2 and not a public facilitator.
- **CI is green; repo is public** (run
  <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, completed success
  2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib` all success; workflow last
  changed in `efff581`; branch `orbit/telegram-stellar-pay-v1` pushed at `d948662`; repo public
  verified `private:false` via GitHub API). The Windows GNU all-target `cargo test` link failure
  is documented (`cargo test --lib` passes 11/11); CI targets `ubuntu-latest`.
- **No hosted public HTTPS live URL yet; local run verified at <http://127.0.0.1:8788>.** Live
  Telegram bot end-to-end chat proof is still pending: token validated for `@StellarPayOrbitBot`,
  but no chat updates or webhook received.
- **Clean-clone fresh seed fails (known defect):** fresh `pnpm seed -- --reset` in a clean clone
  FAILED with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0`
  (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via
  `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. The
  canonical seeded demo store works locally. The measured **31 ms** is only the already-seeded
  fast path.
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

- A hosted live demo URL or custom domain, or any trycloudflare / loca.lt / localhost.run tunnel
  URL.
- A public YouTube/Loom/demo video URL (the local `demo-video.mp4` is committed; DoraHacks upload
  is pending, so do not claim a video is uploaded yet).
- That the DoraHacks BUIDL was updated or its video uploaded, or that submission ID 63276 is
  verified/visible on the public page (the public page text is stale; signed-in edit not
  confirmed).
- That the live Telegram bot has an end-to-end chat proof (token for `@StellarPayOrbitBot` was
  validated, but no chat updates/webhook were received).
- That a clean-clone fresh seed works (it FAILED with `Bad union switch: 1` in
  `@stellar/stellar-base@13.1.0`; canonical seeded demo store works locally).
- Any GitHub Actions run URL or green CI badge other than the verified run
  <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, or a release tag.
- That the DoraHacks BUIDL is approved or a winner.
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
> Repo: https://github.com/eleven-smg/telegram-stellar-pay (branch
> `orbit/telegram-stellar-pay-v1`).
