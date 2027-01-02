# OrbitPay - Telegram Stellar Pay

> **Send, split, tip and get paid in stablecoins without leaving Telegram.**

OrbitPay is a non-custodial Stellar wallet and social payments layer built for the
**Stellar Hacks: Full Orbit** hackathon (track: **Telegram Stellar Pay**, secondary proof point:
**x402 / agent payments**). A `@username` is the address. `/tip`, `/split` and `/pay` work in chat;
the Mini App handles signing, balances, receipts and username registration against a Soroban
registry on **Stellar testnet**. Agents can pay for chat-native services over an HTTP 402 flow
where every receipt is backed by a real testnet transaction hash.

**Everything in this repository targets Stellar testnet only. No real funds are involved.**
The demo asset is a repo-issued test token labelled **"Test USDC (TUSD)"** (symbol `TUSD`); it is
**not** Circle USDC.

---

## What works on testnet (verified)

Each item below is backed by code, tests, or a recorded testnet transaction in
[`docs/EVIDENCE.md`](docs/EVIDENCE.md).

| Area | What works | Where |
|---|---|---|
| Non-custodial wallet | Create / import / export a Stellar keypair in the browser; the secret stays in `localStorage` and is never sent to the server | Mini App: Home, Settings (`#/settings`) |
| Send | Send TUSD to a registered `@username` or a `G...` address; the server verifies the transaction on Horizon before recording it | Mini App: Send (`#/send`) |
| Receive QR | QR code for the public address (480 px PNG rendered at 220 px), copy address, share link | Mini App: Receive (`#/receive`); evidence: `docs/evidence-receive-qr.svg`, `docs/evidence-receive-qr.png`, `docs/evidence-receive-page.png` |
| Tip | Tip a registered `@username` with an optional memo; verified on-chain and fanned out to both activity feeds | Mini App: Tip (`#/tip/<username>`), Bot `/tip` |
| Split | Equal 3-way split: the creator keeps their own share at creation, other participants pay their shares with real txs carrying memo `split:<token>`; the split settles when every share is paid | Mini App: Split (`#/split/new`, `#/split/<id>`), Bot `/split` |
| Payment requests | Create a request, share the `#/pay/<token>` link, payer pays once with memo `req:<token>`; a second payment attempt is rejected (HTTP 409) | Mini App: Request (`#/request`, `#/pay/<token>`), Bot `/pay` |
| Username registry | `@handle` + hashed Telegram id -> Stellar public key on a Soroban contract; registrations are fee-sponsored by the server (the wallet only signs); backend mirror kept for fast reads. When `TELEGRAM_BOT_TOKEN` is set, registration also requires a server-verified Telegram initData HMAC (`X-Telegram-Init-Data`, verified user id -> `tgHash`, 401 otherwise) | Contract `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` (deploy tx `57bbe844...`), Mini App: Username (`#/register`) |
| x402 agent payments | Wire-compatible HTTP 402 flow: `402` challenge -> signed Stellar payment with memo `x402:<nonce>` -> retry with `X-PAYMENT` -> `200` + `X-PAYMENT-RESPONSE` receipt; replay returns 409. Paid resource: `/api/x402/insight` for 0.05 TUSD | Server `apps/server/src/x402.ts`; Mini App: Demo chat "Premium insight" card |
| Telegram bot | grammY long-polling bot with `/start`, `/help`, `/wallet`, `/balance`, `/register`, `/tip`, `/split`, `/pay`; live on Render as `@StellarPayOrbitBot` in long-polling mode with all 8 commands registered and the Mini App menu button set | Server `apps/server/src/bot/`; **live bot polling verified; a real Telegram user message/reply is not yet witnessed end-to-end** |
| Demo chat | In-app simulated bot chat when no live token is configured (`/api/bot/simulate` + `/api/bot/feed`). When the live token is set, the page becomes read-only and links to `@StellarPayOrbitBot` | Mini App: Demo chat (`#/chat`) |
| Judge / Demo Mode | One click seeds the whole story with **real testnet transactions** (registrations, tip, settled 3-way split, paid request, x402 purchase); shows counts, demo public keys and explorer links; Reset clears the local store | Mini App: Judge Mode (`#/judge`) |
| Background indexer | Polls Horizon for incoming TUSD payments and records activity; `GET /api/indexer/status`, `POST /api/indexer/sync` | Server `apps/server/src/indexer.ts` |

### What is not done (honest status)

- **Live Telegram bot chat reply is not yet witnessed end-to-end.** The `@StellarPayOrbitBot` token
  is configured only as a hidden `TELEGRAM_BOT_TOKEN` Render env var (never committed). The live
  service reports `botMode: polling`; Telegram's API shows the bot's 8 commands and its Mini App
  menu button, with no webhook. A real user message and bot reply have not yet been observed.
  Without a token, the server still runs Demo Mode simulated chat for local judging.
- **Hosted public HTTPS demo (verified 2027-01-02):** <https://orbitpay-stellar-demo.onrender.com/>
  runs on a Render Free web service in its own Hobby workspace (no card). Verified live:
  `/api/health` 200 (`botMode: polling`, `registryMode: backend`), `/` 200 (Mini App + JS/CSS
  assets 200), `/api/config` 200 with `publicBaseUrl` set to the Render URL and
  `telegramAuthRequired: true`, `/api/demo/status` `seeded: true` (3 users, 1 tip, 1 settled
  3-way split, 1 paid request, 1 x402 row), and `/api/x402/offer` 200. The service runs the live
  Telegram bot in long-polling mode with `AUTO_SEED=1`; Render's free disk is ephemeral and the
  server re-seeds real testnet transactions on cold start. GitHub Actions keepalive loops in
  `eleven-smg/trustlayer` ping `/api/health` every ~4 minutes (chained 5h45m runs). Because the
  token is set, `/api/bot/simulate` returns 403, the web chat page is read-only with a link to
  Telegram, and username registration outside Telegram returns 401 `telegram_auth_failed` (the
  UI shows a "Registration requires Telegram" notice). The earlier tunnel URLs are retired.
- **Demo video is committed at the repo root; DoraHacks video upload/edit pending (not confirmed).**
  `demo-video.mp4` (commit `98b1aa6`, 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s,
  17 narrated scenes using Windows SAPI Zira via the `demo-video` skill) covers home, Judge Mode
  seed, chat `/help` + `/balance` + x402 buy, tip form, split, request, receive QR, activity filter,
  register and outro. Shot list: [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md).
- **Clean-clone fresh seed fails (known defect).** In a fresh clone, install/typecheck/tests/build,
  `setup-testnet.ts` (105.3 s, new issuer/SAC) and `deploy-registry` succeeded, but
  `pnpm seed -- --reset` failed with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0`
  (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via
  `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. The
  canonical seeded demo store works locally. Fixing needs an SDK upgrade (out of scope for this
  round).
- **No Circle USDC run.** `ASSET_MODE=official` switches the configuration, but it needs the Circle
  testnet faucet and trustlines (human step). The default TUSD asset is a demo token.
- **No mainnet, no fiat ramp, no custody** (see [`BACKLOG.md`](BACKLOG.md)).
- **Rust contract tests on Windows GNU host (verified 2026-12-29).** `cargo test --lib` passes all
  11 unit tests (`contracts/registry/src/test.rs`). Plain `cargo test` (all targets) currently fails
  at the link step on this Windows GNU toolchain (`rust-lld: error: too many exported symbols (got
  84090, max 65535)` for the host cdylib; MinGW `ld.exe` fails with "export ordinal too large").
  CI runs the contract tests on `ubuntu-latest`; an earlier 11/11 pass on 2026-12-22 is recorded
  in `DECISIONS.md` (D-013).
- **CI is green; repo is public.** <https://github.com/eleven-smg/telegram-stellar-pay> is public
  (verified `private:false` via the GitHub API). Branch `orbit/telegram-stellar-pay-v1` is pushed
  to `origin` at `d948662`. GitHub Actions run
  <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> completed success
  on 2026-12-29T14:36:02Z: JS Node 22, JS Node 24 and Rust `cargo test --lib` all success.
  `.github/workflows/ci.yml` was last changed in `efff581` (not `55f3b42`).
- **Hackathon submission:** public DoraHacks BUIDL page
  <https://dorahacks.io/build/57508> exists (OrbitPay - Telegram Stellar Pay, hackathon Stellar
  Hacks: Full Orbit). On 2027-01-02 the signed-in Chrome session updated its live demo link,
  description, Render deployment evidence, and Telegram bot status (old trycloudflare link
  removed); the saved public page was verified in the browser. Video upload/edit remains not
  confirmed. The earlier submission ID `63276` is unverified and not visible on the public page.
- **Live Telegram bot chat conversation is still unproven.** Hosted link is live at
  <https://orbitpay-stellar-demo.onrender.com/> and the bot is polling; a Telegram user sending
  `/start` to `@StellarPayOrbitBot` and receiving a reply has not yet been recorded. See
  [`docs/GO_LIVE.md`](docs/GO_LIVE.md).

---

## Quickstart (local, testnet)

### Prerequisites

- **Node.js >= 22.11** (`package.json` `engines`; verified locally on v24.18.0). Node 20 is below
  the declared engine range and is not used in CI.
- **pnpm 11.15.0** (`packageManager` field; e.g. `corepack enable` or `npm i -g pnpm@11.15.0`).
- **Stellar CLI** (verified with 30.1.0): required by `pnpm setup` to deploy the TUSD Stellar Asset
  Contract, and by the optional `pnpm deploy:registry` to build/deploy the registry wasm.
- Network access to Stellar testnet (Horizon, Soroban RPC, friendbot).

### Commands

```bash
pnpm install
pnpm setup            # generates testnet keys into gitignored .env, friendbot-funds accounts,
                      # issues TUSD, deploys the TUSD SAC, writes deployment.json (idempotent)
pnpm seed -- --reset  # optional: create the Judge Mode seed txs now with real testnet transactions
pnpm build            # builds the web SPA (apps/web/dist) and typechecks the server
pnpm start            # serves API + built Mini App on http://localhost:8787
```

Open **<http://localhost:8787>** (default `PORT`; the local verification run used
<http://127.0.0.1:8788>). A fresh clone has no `.env` and no `apps/server/data/*.json`
store (both are gitignored), so `pnpm setup` is required before seeding. Note: fresh
`pnpm seed -- --reset` currently fails in a clean clone with the known `Bad union switch: 1`
defect (see "What is not done" above); the canonical seeded demo store works locally. You can also skip
`pnpm seed` and click **Seed demo transactions** in Judge Mode after starting the server (the
button runs the same `seedDemo()` code).

> `pnpm setup` generates new testnet accounts on a fresh clone and overwrites the public
> `deployment.json` with that run's public keys/txs. The contract ID and tx hashes in this README
> and `docs/EVIDENCE.md` belong to the original 2026-12-22 deployment. To use on-chain registry
> mode locally, run `pnpm deploy:registry` (builds the wasm, deploys a registry contract, and sets
> `REGISTRY_MODE=contract` + `REGISTRY_CONTRACT_ID` in `.env`). Without that step a fresh setup
> runs with `REGISTRY_MODE=backend` (backend mirror only).

### Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Starts API (`:8787`) and Vite (`:5173`) together. Vite proxies `/api` to `http://127.0.0.1:8787` (override with `VITE_API_TARGET`); live probe returned HTTP 200 JSON (verified 2026-12-29); `pnpm build && pnpm start` on `:8787` remains the recommended, browser-verified judging path. |
| `pnpm dev:api` / `pnpm dev:web` | Start only the API / only Vite |
| `pnpm build` | `vite build` for the web app, then server TypeScript build check |
| `pnpm start` | Starts the Fastify server (`tsx apps/server/src/index.ts`); serves `apps/web/dist` if built |
| `pnpm setup` | `scripts/setup-testnet.ts` - keys, friendbot, TUSD issuance, SAC, trustlines, `deployment.json` |
| `pnpm deploy:registry` | `scripts/deploy-registry.ts` - builds the wasm, deploys the registry contract, verifies `resolve_name`, records IDs, switches `.env` to contract mode |
| `pnpm seed -- --reset` | `scripts/seed-demo.ts` - runs the server seed against testnet (`--reset` clears the local store first; `--force` re-runs) |
| `pnpm e2e` | `scripts/e2e-testnet.ts` - end-to-end testnet run **against a live local server** on `:8787` with real `.env` accounts (not part of CI). Last recorded run: `docs/EVIDENCE.md` section 10 (`ok: true`, 31,321 ms) |
| `pnpm test` | Runs every workspace test (`pnpm -r --if-present test`) |
| `pnpm typecheck` | `tsc --noEmit` across all workspaces |
| `pnpm secret-sweep` | Scans tracked files for `.env` secret values or Stellar secret seeds (`scripts/secret-sweep.mjs`) |
| `pnpm check` | `pnpm typecheck && pnpm test` |

### Verification status (run locally on 2026-12-29)

Environment: Node v24.18.0, pnpm 11.15.0, rustc/cargo 1.100.1. The P2-T2 changes (server-side
Telegram initData HMAC validation, CORS allowlist, web lib tests, Vite dev proxy) are committed in
`c18721c`; trackers are committed in `11fd959`; CI workflow last changed in `efff581`. The branch
`orbit/telegram-stellar-pay-v1` is pushed to `origin` at `d948662`, and GitHub Actions run
<https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> is green
(2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib`).

**Fresh-clone verification (2026-12-29)** in temp clone
`C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2`: install, typecheck, tests and build
passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s) succeeded;
fresh `deploy-registry` succeeded with new contract
`CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE` (deploy tx
`8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`) and `resolve_name` simulation
OK. **Fresh `pnpm seed -- --reset` in the clean clone FAILED** with `Bad union switch: 1` inside
`@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23
`SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same error
and returns null. This is a known clean-clone fresh-seed defect; the canonical seeded demo store
works locally. Test counts below are from the local run / CI, not necessarily re-run in the clean
clone: local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11; clean-clone
install/typecheck/build passed; clean-clone seed failed as above.

| Command | Result |
|---|---|
| `pnpm typecheck` | PASS (shared, server, web) |
| `pnpm --filter @orbitpay/server test` | PASS - 12 files, **90/90 tests** (includes `telegram-auth.test.ts` 3 tests and `hardening.test.ts` 4 tests) |
| `pnpm --filter @orbitpay/web test` | PASS - 2 files, **12/12 tests** (router 3, lib 9) |
| `pnpm --filter @orbitpay/shared test` | PASS - 2 files, **31/31 tests** |
| `pnpm --filter @orbitpay/web build` | PASS - Vite 6.4.6, 336 modules, `dist/assets/index-*.js` 799.06 kB (gzip 220.24 kB), CSS 31.39 kB (gzip 6.57 kB); chunk-size warning only |
| `pnpm secret-sweep` | PASS - clean (143 tracked files scanned, 7 `.env` secret values, 0 leaks) |
| Vite dev proxy | PASS - Vite dev server on an alternate port proxied `/api/config` to the live API on `:8787` (HTTP 200 JSON), 2026-12-29 |
| `cargo test --lib --manifest-path contracts/registry/Cargo.toml` | PASS - 11/11 tests on Windows GNU (2026-12-29); plain `cargo test` (all targets) fails at the host cdylib link step (see above); CI runs on `ubuntu-latest` |
| `pnpm e2e` | Not re-run by this docs pass; recorded PASS in `docs/EVIDENCE.md` section 10 (requires a live server + `.env` + testnet) |

---

## Environment variables

Copy `.env.example` to `.env` (or let `pnpm setup` write `.env`). `.env` is gitignored; never commit
secret values. Secrets are listed here by name only.

| Group | Variable | Purpose / default |
|---|---|---|
| Network | `NETWORK` | `testnet` |
| | `NETWORK_PASSPHRASE` | `Test SDF Network ; September 2015` |
| | `HORIZON_URL` | `https://horizon-testnet.stellar.org` |
| | `RPC_URL` | `https://soroban-testnet.stellar.org` |
| | `EXPLORER_URL` | `https://stellar.expert/explorer/testnet` |
| Asset | `ASSET_MODE` | `demo` (default, TUSD) or `official` (Circle testnet USDC, human step) |
| | `ASSET_CODE` | `TUSD` |
| | `ASSET_ISSUER` | TUSD issuer public key, written by `pnpm setup` |
| | `ASSET_SAC` | TUSD Stellar Asset Contract id, written by `pnpm setup` |
| Secrets (gitignored `.env` only) | `ISSUER_SECRET` | TUSD issuer keypair (written by `pnpm setup`) |
| | `DISTRIBUTOR_SECRET` | Faucet / demo funding keypair (written by `pnpm setup`) |
| | `SERVER_SECRET` | Server keypair; deploys and fee-sponsors registry txs (written by `pnpm setup`) |
| | `TREASURY_SECRET` | x402 `payTo` keypair (written by `pnpm setup`) |
| | `ALICE_SECRET`, `BOB_SECRET`, `CAROL_SECRET` | Demo user keypairs used by Judge Mode seeding (written by `pnpm setup`) |
| Registry | `REGISTRY_MODE` | `backend` (mirror only, `.env.example` default) or `contract` (Soroban registry + mirror); `pnpm deploy:registry` switches `.env` to `contract` |
| | `REGISTRY_CONTRACT_ID` | Deployed registry contract id (set by `pnpm deploy:registry`; original deployment: `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`) |
| x402 | `X402_PAY_TO` | Treasury public key that receives x402 payments |
| | `X402_PRICE` | `0.05` (display price) |
| | `X402_PRICE_STROOPS` | `500000` (0.05 TUSD at 7 decimals) |
| | `X402_TTL_SECONDS` | `180` (challenge validity) |
| Server | `PORT` | `8787` |
| | `HOST` | `127.0.0.1` |
| | `PUBLIC_BASE_URL` | `http://localhost:8787` (used in share / Mini App links and the server CORS allowlist) |
| | `APP_VERSION` | `1.0.0` |
| | `DATA_DIR` | Defaults to `apps/server/data` (JSON store location) |
| | `LOG_LEVEL` | `info` |
| | `DEMO_MODE` | `1` (enables `/api/demo/reset` and demo chat simulation) |
| | `JUDGE_MODE` | `1` (enables `/api/demo/seed` and the Judge Mode button) |
| | `STRICT_TX_VERIFY` | `1` (server verifies every submitted payment tx on Horizon before recording) |
| | `RATE_LIMIT_MAX` | `240` requests per window (health is exempt; verified by hardening tests) |
| Telegram | `TELEGRAM_BOT_TOKEN` | **Secret; set only in Render env vars on the hosted demo (never committed).** Without it the server runs in Demo Mode (simulated chat); with it the grammY bot starts long-polling, `/api/bot/simulate` is refused (403), and registration requires Telegram initData |
| | `TELEGRAM_BOT_USERNAME` | Bot username used to build Mini App links |
| Seeding | `AUTO_SEED` | `0`; set to `1` to run the seed on server start (hosted demo convenience) |

---

## Architecture

```text
 Telegram user / judge (browser)                Telegram Bot API (long-polling, grammY)
        |                                                     |
        v                                                     v
 React + Vite + Tailwind Mini App                BotEngine (apps/server/src/bot)
 (apps/web, also works in a plain browser)         /start /help /wallet /balance
 - non-custodial keypair in localStorage            /register /tip /split /pay
 - signs Stellar txs, QR receive                   Demo Mode: /api/bot/simulate + feed
 - hash routes: #/send #/receive #/tip #/split
   #/pay #/request #/chat #/judge #/settings
        |                                                     |
        +-------------------------+---------------------------+
                                  | same-origin JSON / HTTP
                                  v
                    Fastify API (apps/server, :8787)
                    /api/health /api/config /api/wallet
                    /api/tips /api/splits /api/requests
                    /api/registry/* /api/faucet /api/activity
                    /api/x402/insight (402 -> X-PAYMENT -> 200 receipt)
                    /api/demo/* /api/bot/* /api/indexer/*
                    serves apps/web/dist when built
                                  |
             +--------------------+---------------------+-------------------+
             v                    v                     v                   v
       JSON store            Horizon testnet       Soroban RPC        background indexer
       apps/server/data      TUSD payments:        registry contract  polls Horizon for
       atomic writes,        verify submitted      CBG7LS2UPURXQ...   incoming TUSD,
       serialized mutations  txs, submit signed    @handle + tg hash  dedupes into
                             payments              -> ed25519 pubkey  activity
             |
             v
       TUSD Stellar Asset Contract (SAC): CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72
       TUSD issuer: GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB
```

Workspace layout:

- `apps/server` - Fastify API, Stellar/Horizon/Soroban service, bot engine, x402 facilitator,
  Judge Mode seeding, background indexer, JSON store.
- `apps/web` - React 19 + Vite 6 + Tailwind 4 Mini App SPA (hash router, no server-side rendering).
- `packages/shared` - pure TypeScript money (integer stroops), split math, validation, crypto
  messages, formatting, links, types.
- `contracts/registry` - Rust/Soroban username registry contract (11 unit tests in `src/test.rs`).
- `scripts/` - testnet setup, registry deploy, Judge Mode seed, evidence scripts, e2e script,
  secret sweep.

---

## Deployed on Stellar testnet

All values below were verified on Stellar testnet (`Test SDF Network ; September 2015`) and are
recorded with explorer links in [`docs/EVIDENCE.md`](docs/EVIDENCE.md) and `deployment.json`.

| Item | Value |
|---|---|
| Username registry contract (Soroban) | `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` |
| Contract page | <https://stellar.expert/explorer/testnet/contract/CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75> |
| Deploy tx (CreateContract) | `57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc` ([stellar.expert](https://stellar.expert/explorer/testnet/tx/57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc)) |
| WASM upload tx (UploadContractWasm) | `2dfdd36188bcb9a7a53c83444ee84fc6311ef74fa1c38079251e88c23d4a0800` |
| WASM sha256 | `3f24ce96e984df016b2c9816a18b38e811d57997dc5578d56b830de47b6b7a84` (8,562 bytes) |
| TUSD Stellar Asset Contract (SAC) | `CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72` (deploy tx `e9f8aa48a52914ffd7797b468dbd7c777cfa441349d9b32dc7f282613060d294`) |
| TUSD issuer | `GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB` |
| @alice / @bob / @carol | `GAAP55F5JBYZMTHIOLBSMIQKI7ZOAONTSAIUQZDBUSFXBA64QA5ZS3JV` / `GCLUYD2QCN7CXXBWUGERMGJEYWG6EBWFQZEGPEZ7EOBYUV4KSUSY45YY` / `GB7TRBFQSXUBVFMWO24PZ3VWCA5OPHNT3ZCYWUALJQCEHRDQQBWOK6HZ` |

Canonical Judge Mode seed run (2026-12-22 21:06 UTC, `pnpm seed -- --reset`):

| Flow | Tx hash |
|---|---|
| Tip @alice -> @bob, 1.5 TUSD, memo `coffee` | `ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2` |
| Split share @bob -> @alice, 10 TUSD, memo `split:qra82pigu` | `a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86` |
| Split share @carol -> @alice, 10 TUSD, memo `split:qra82pigu` | `03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308` |
| Payment request @alice -> @bob, 4.5 TUSD, `movie tickets` | `b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd` |
| x402 insight purchase @alice -> treasury, 0.05 TUSD | `49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2` |

Later live evidence (all in `docs/EVIDENCE.md`):

- P4-T2 live send + tip recording (2026-12-28): tip tx `c88416ea2344f43a4b860a610aa3ce179bd70c25239601f39aefeef2bf246a20` (alice -> bob, 0.5 TUSD, memo `p4t2-proof`).
- P4-T3 live payment request + 3-way split (2026-12-28): request tx `016273674c41e7cfb26b518c41d6f2ff0beaa5dc86723fe3ab18b3c257b64fdf`; split shares `90e1291f1d3a8182428a9d516ac3ec52ba65cd4829af1e711a1c1305f733bfc9` (bob) and `3dfc17ed6c010e8c81cd942631f6593695f7d649e1554a543384bde3792a511b` (carol), split settled.
- P4-T4 live registration (2026-12-29): contract-mode registration tx `b0a37d9d717426d6322f0d64c52e0cc7ece6c6aa5144de07d5db3dce3c61dea1`; Judge Mode already-seeded response in 31 ms.
- P5-T1 end-to-end run (2026-12-29, `pnpm e2e`): `ok: true` in 31,321 ms; registration `a7085ec2...`, tip `c47c935e...`, split `bd1fmnv35`, request `va69r0has`, x402 `05acb89b...` (full hashes in `docs/EVIDENCE.md` section 10).

---

## Docs and links

- **[`JUDGE_GUIDE.md`](JUDGE_GUIDE.md)** - click-by-click judge walkthrough, local run, demo-vs-live
  behavior, timing notes, and how to verify real tx hashes on stellar.expert.
- **[`docs/EVIDENCE.md`](docs/EVIDENCE.md)** - every real testnet contract id, deploy tx, seed tx,
  Horizon check, and browser verification note.
- **[`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md)** - demo video shot list and recording status
  (`demo-video.mp4` committed at repo root; DoraHacks upload pending, not confirmed).
- **[`SUBMISSION.md`](SUBMISSION.md)** - hackathon submission checklist, limitations, human-only
  follow-ups, and self-assessment.
- **[`docs/FEATURE-GUIDE.md`](docs/FEATURE-GUIDE.md)** - every shipped feature grouped by area:
  exact click paths/routes, defaults, limits, disabled/dead controls, and honest limitations.
- **[`docs/tour/onboarding.html`](docs/tour/onboarding.html)** - offline guided tour (single
  self-contained HTML file; open by double-click): real Receive and Judge Mode screenshots with
  numbered callouts, Back/Next + arrow keys, main user flow and Judge Mode walkthrough.
- **[`docs/assets/README.md`](docs/assets/README.md)** - 10 real headless-Edge reference
  screenshots of the built app (home, judge, receive, activity, tip, split, pay, chat, register,
  settings; captured 2026-12-29) and the route behind each image.
- **[`ROADMAP.md`](ROADMAP.md)** - product vision, acceptance criteria and numbered roadmap steps
  with owner artifact, verification command/observation and DONE/PARTIAL/NOT DONE/BROKEN status.
- **[`docs/GO_LIVE.md`](docs/GO_LIVE.md)** - human runbook for BotFather, HTTPS hosting,
  `PUBLIC_BASE_URL`, verification, security checklist and rollback (testnet only).
- **[`docs/SUBMISSION_COPY.md`](docs/SUBMISSION_COPY.md)** - copy-ready submission text, verified
  transaction table, honest limitations and a do-not-claim list (no invented URLs or prizes).
- **[`DECISIONS.md`](DECISIONS.md)** - architecture decisions and fallbacks (D-001 to D-014).
- **[`BACKLOG.md`](BACKLOG.md)** - deliberately deferred post-v1.0 work.
- **[`MAP.md`](MAP.md)** - product map, users, data model, scope lock.
- **[`PROGRESS.md`](PROGRESS.md)** - reverse-chronological work log with evidence.
- **[`LICENSE`](LICENSE)** - MIT (Copyright 2026 OrbitPay contributors).

---

## Honest limitations

- **Testnet only.** Demo asset `TUSD` ("Test USDC (TUSD)") is a repo-issued test token, not Circle
  USDC. `ASSET_MODE=official` only switches configuration and needs a manual Circle faucet step.
- **Live bot chat proof still pending:** `@StellarPayOrbitBot` is configured on Render and
  long-polling (`botMode: polling`), with commands and Mini App menu button set; a real Telegram
  user message/reply is not yet witnessed. Hosted public URL is live at
  <https://orbitpay-stellar-demo.onrender.com/>. The demo video is committed at `demo-video.mp4`;
  DoraHacks BUIDL page text was updated 2027-01-02, video upload/edit is pending (not confirmed).
- **x402 facilitator is in-process** (`apps/server/src/x402.ts`): wire-compatible with the x402 v1
  HTTP flow (`402`, `X-PAYMENT`, `X-PAYMENT-RESPONSE`) with our own verifier/submitter instead of
  depending on a public facilitator (see `DECISIONS.md` D-008).
- **JSON file store** (`apps/server/data/*.json`, gitignored) instead of a database; fine for demo
  volume, inspectable by judges.
- **Telegram initData HMAC validation is conditional.** `POST /api/registry/register` requires and
  verifies a Telegram-signed `X-Telegram-Init-Data` header (HMAC-SHA256 WebAppData scheme, 24 h max
  age, verified user id -> `tgHash`) whenever `TELEGRAM_BOT_TOKEN` is configured; the frontend
  attaches the header automatically inside Telegram. The hosted Render demo has the token set, so
  browser registration outside Telegram returns 401 and the web UI shows a "Registration requires
  Telegram" notice with a link to `@StellarPayOrbitBot`. In Demo Mode (no bot token) registration
  does not require initData and client-supplied Telegram ids are not authenticated.
- **Windows GNU `cargo test --lib` caveat:** `cargo test --lib` passes 11/11 locally; plain
  `cargo test` (all targets) fails at the host cdylib link step (see "What is not done" above).
  Web tests cover router, wallet storage, Telegram adapter, API header, registration proofs and
  transaction building (12 tests) but there is no browser E2E suite.
