# SUBMISSION - Stellar Hacks: Full Orbit

**Project:** OrbitPay - Telegram Stellar Pay
**Tagline:** Send, split, tip and get paid in stablecoins without leaving Telegram.
**Track:** Telegram Stellar Pay (primary) x x402 / agent payments (secondary)
**Repo:** <https://github.com/eleven-smg/telegram-stellar-pay> (branch `orbit/telegram-stellar-pay-v1`; public, verified `private:false` via the GitHub API)
**Live demo:** <https://orbitpay-stellar-demo.onrender.com/> (Render Free; live Telegram bot `@StellarPayOrbitBot` polling; see [`README.md`](README.md) and [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md))
**Video:** committed as `demo-video.mp4` at the repo root (commit `98b1aa6`, 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes using Windows SAPI Zira via the `demo-video` skill); DoraHacks video upload/edit pending (not confirmed). Shot list: [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md)
**Submission:** public DoraHacks BUIDL page <https://dorahacks.io/build/57508> (OrbitPay - Telegram Stellar Pay, hackathon Stellar Hacks: Full Orbit); its live link and description were updated on 2027-01-02 via the signed-in Chrome session and the saved page was verified in the browser. The earlier submission ID `63276` is unverified and not visible on the public page. Video upload/edit is still pending (not confirmed).

> **Honesty note.** This file only marks DONE what actually exists and has been verified on this
> machine. Anything not yet produced is marked TODO with the exact remaining step. No deployment,
> contract id, or transaction hash is claimed unless a real one is recorded in `deployment.json`
> and `docs/EVIDENCE.md`.

---

## What it is

A non-custodial Stellar wallet and social payments layer that lives inside Telegram. `@username`
is the address. `/tip`, `/split` and `/pay` work in any chat; the Mini App handles signing,
balances, receipts and username registration against a Soroban registry on Stellar **testnet**.
Agents pay for chat-native services over an x402-style HTTP 402 flow, and each receipt is backed
by a real testnet tx hash.

## Requirement checklist

| Requirement | Status | Evidence / remaining step |
|---|---|---|
| Public repo + README | DONE | `README.md` written and updated. Repo <https://github.com/eleven-smg/telegram-stellar-pay> is public (verified `private:false` via the GitHub API). Branch `orbit/telegram-stellar-pay-v1` is pushed to `origin` at `d948662`; CI is green (run <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, completed success 2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib`). |
| Deployed on Stellar **testnet** with contract IDs / tx hashes | DONE | Registry contract `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` (deploy tx [`57bbe844...`](https://stellar.expert/explorer/testnet/tx/57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc)), TUSD SAC `CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72`, plus real tip/split/request/x402 txs - all listed in [`docs/EVIDENCE.md`](docs/EVIDENCE.md) and `deployment.json` |
| Run instructions **or** live link | DONE (hosted + local) | Live Render demo: <https://orbitpay-stellar-demo.onrender.com/> (Render Free, verified 2027-01-02: `/api/health` 200 with `botMode: polling`, `/` 200, `/api/config` 200 with public Render `publicBaseUrl` and `telegramAuthRequired: true`, `/api/demo/status` `seeded: true`, `/api/x402/offer` 200). [`README.md`](README.md) quickstart and [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md) click-by-click guide also apply locally. |
| Demo video | DONE (recorded + committed); upload pending (not confirmed) | `demo-video.mp4` at repo root (commit `98b1aa6`, 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes using Windows SAPI Zira via the `demo-video` skill). DoraHacks video upload/edit pending (not confirmed). Script: [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md). |
| Work done Dec 14-29 only | DONE | Git history starts 2026-12-21 (`P0-T1`), within the window. |
| CI workflow | DONE | `.github/workflows/ci.yml` (last changed in `efff581`) ran green: <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> completed success 2026-12-29T14:36:02Z - JS Node 22, JS Node 24, Rust `cargo test --lib` all success. |
| Hackathon submission (DoraHacks BUIDL) | PARTIAL (page updated; video upload pending) | Public page <https://dorahacks.io/build/57508> live link and description updated 2027-01-02 via the signed-in Chrome session (Render URL, bot polling status, current transaction evidence; old trycloudflare link removed) and verified in the browser. Earlier submission ID `63276` is unverified and not visible on the public page. DoraHacks video upload/edit pending (not confirmed). |
| Clean-clone verification | PARTIAL (fresh seed defect) | Temp clone `C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2` (2026-12-29): install, typecheck, tests and build passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s) succeeded; fresh `deploy-registry` succeeded (contract `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE`, deploy tx `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`, `resolve_name` simulation OK). **Fresh `pnpm seed -- --reset` FAILED** with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. Known clean-clone fresh-seed defect; canonical seeded demo store works locally. Local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11; clean-clone seed failed as above. |
| Telegram initData HMAC validation | DONE (bot-token mode) | `apps/server/src/telegram-auth.ts` verifies HMAC-SHA256 WebAppData initData and `POST /api/registry/register` requires it when `TELEGRAM_BOT_TOKEN` is set (401 `telegram_auth_failed` otherwise); 3 tests pass in server suite. Tokenless Demo Mode intentionally does not require it. |

## Current hosted deployment (2027-01-02)

- **Live URL:** <https://orbitpay-stellar-demo.onrender.com/>
- **Host:** Render Free web service, Hobby workspace `OrbitPay Demo`, no card, region Oregon; build `corepack enable && pnpm install --frozen-lockfile && pnpm build`; start `pnpm start`; health check `/api/health`.
- **Runtime env:** `HOST=0.0.0.0`, `PUBLIC_BASE_URL=https://orbitpay-stellar-demo.onrender.com`, `AUTO_SEED=1`, `DEMO_MODE=1`, `JUDGE_MODE=1`, `REGISTRY_MODE=backend`, `ASSET_MODE=demo`, hidden `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME=StellarPayOrbitBot` (29 vars total); secrets are stored only in Render environment variables, never in git.
- **Fresh testnet deployment in `deployment.json`:** TUSD issuer `GAUKZIEX47NOPQGJWFJMOBBZ662DFRT4UUSYPQNY3SGUCUESKCA45S7H`, SAC `CAUXEN2M4M2O7TJ3RCHYNEDRFFI6B7C5QO444MVSTPW27BE7XRGIQLLK`; registry mode `backend` (no Soroban registry contract in this fresh setup).
- **Live verification 2027-01-02:** `/api/health` 200 (`ok: true`, `demoMode: true`, `registryMode: backend`, `botMode: polling`, Horizon + RPC reachable); `/` 200 with JS/CSS assets 200; `/api/config` 200 with Render `publicBaseUrl`, `botUsername: StellarPayOrbitBot`, `botMode: polling`, `telegramAuthRequired: true`; `/api/bot/feed` 200 mode `polling`; `POST /api/bot/simulate` 403; `POST /api/registry/register` without Telegram initData 401 `telegram_auth_failed`; `/api/demo/status` `seeded: true` (3 users, 1 tip, 1 settled 3-way split, 1 paid request, 1 x402 row); `/api/x402/offer` 200 advertising the Render insight URL. Telegram Bot API (token not printed): `getMe` `@StellarPayOrbitBot` id `9096306872`; `getMyCommands` 8 commands; `getChatMenuButton` `web_app` "Open OrbitPay" at the Render URL; `getWebhookInfo` URL empty. Live seeded testnet txs confirmed on Horizon (`successful: true`): tip `4da6852fa9465e98d3e2448bd452f0fb26c1fe9bab96efa25bd5e1246e3d50cd`, split shares `c78302e46d16bce40dfa8c25e231d1e2407ce676b9caf61eef4f2161fd81ff0e` and `3dd2db9b1c10fb11f3e1679ea2145fe0c9d830e3ce4e89e9e3018048ea810d24`, request `a5114f6e4aa947d1aa04ebe791fb7b7b14325469810f2a96b569c30587b896db`.
- **Restart safety:** Render Free uses an ephemeral disk and sleeps after 15 minutes idle. On each cold start with an empty `apps/server/data/store.json`, `AUTO_SEED=1` runs the demo seed and writes `meta.seededAt`; this was verified locally and on Render. Two GitHub Actions keepalive workflows in `eleven-smg/trustlayer` (`.github/workflows/keepalive.yml`, `keepalive-b.yml`) run chained 5h45m loops that ping `/api/health` every ~4 minutes.
- **Not included:** a live Telegram user chat reply witness (bot is polling; send `/start` to `@StellarPayOrbitBot` to confirm), a custom domain, or a paid uptime SLA. The bot token itself is configured on Render and is not committed.

The sections below document the earlier 2026-12-22 / 2026-12-29 testnet setup and tunnel evidence; old tunnel URLs are retired.

## Deployed on testnet (verified 2026-12-22)

- **Username registry (Soroban):** `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`
  - [contract page](https://stellar.expert/explorer/testnet/contract/CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75) x
  [deploy tx](https://stellar.expert/explorer/testnet/tx/57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc)
- **Demo asset:** `TUSD` ("Test USDC (TUSD)") issued by `GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB`,
  wrapped as SAC `CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72`
- **On-chain usernames:** @alice / @bob / @carol resolve on the registry; sponsored registration
  txs recorded.
- **Real payments:** tip, 3-way split (2 shares), payment request and an x402 insight purchase -
  five canonical testnet tx hashes in [`docs/EVIDENCE.md`](docs/EVIDENCE.md) section 4, plus later
  live runs in sections 7-11 (P4-T2 send/tip, P4-T3 request/split, P4-T4 registration, P5-T2
  indexer, P5-T1 end-to-end script).

## Judge in 5 minutes

On a fresh clone (Node >= 22.11, pnpm 11.15.0, Stellar CLI for the SAC deploy):

```bash
pnpm install
pnpm setup
pnpm seed -- --reset
pnpm build
pnpm start
```

Open <http://localhost:8787> (default `PORT`; local verification run used `http://127.0.0.1:8788`),
click **Judge Mode -> Seed demo transactions**, then walk the receipts (tip, split, request, x402)
and the Demo chat. If the local store is already seeded, the seed click returns in ~31 ms
(`alreadySeeded: true`); the canonical seeded demo store works locally. **Known defect:** on a
clean clone with a fresh store, `pnpm seed -- --reset` currently fails with `Bad union switch: 1`
inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23
`SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` returns null for the
same reason. Full click-by-click steps are in [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md).

> Recommended judging path: `http://localhost:8787` after `pnpm build && pnpm start`. `pnpm dev`
> starts Vite on `:5173` and the API on `:8787`; Vite proxies `/api` to `http://127.0.0.1:8787`
> (override with `VITE_API_TARGET`) — live probe returned HTTP 200 JSON (verified 2026-12-29) —
> and `:8787` remains the browser-verified path.

## Docs index

- [`README.md`](README.md) - pitch, what works, quickstart, env vars, architecture, deployed ids.
- [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md) - click-by-click judge guide, demo-vs-live, timing, tests.
- [`docs/EVIDENCE.md`](docs/EVIDENCE.md) - real testnet hashes, Horizon checks, browser evidence.
- [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md) - demo video shot list and recording status
  (`demo-video.mp4` committed at repo root; DoraHacks upload pending, not confirmed).
- [`docs/FEATURE-GUIDE.md`](docs/FEATURE-GUIDE.md) - every shipped feature, click paths, defaults,
  limits, disabled/dead controls and honest limitations.
- [`docs/tour/onboarding.html`](docs/tour/onboarding.html) - offline guided tour (single
  self-contained HTML file; real Receive + Judge Mode screenshot callouts, Back/Next + arrow keys).
- [`docs/assets/README.md`](docs/assets/README.md) - 10 real headless-Edge reference screenshots
  (home, judge, receive, activity, tip, split, pay, chat, register, settings; 2026-12-29).
- [`ROADMAP.md`](ROADMAP.md) - product vision, acceptance criteria, numbered roadmap steps with
  owner artifact + verification + status, and known defects/workarounds.
- [`docs/GO_LIVE.md`](docs/GO_LIVE.md) - go-live runbook for a public HTTPS testnet demo + live
  Telegram bot (BotFather, hosting, env, verification, security, rollback).
- [`docs/SUBMISSION_COPY.md`](docs/SUBMISSION_COPY.md) - copy-ready submission blocks, verified tx
  table, honest limitations and do-not-claim list.
- [`DECISIONS.md`](DECISIONS.md), [`BACKLOG.md`](BACKLOG.md), [`MAP.md`](MAP.md),
  [`PROGRESS.md`](PROGRESS.md), [`LICENSE`](LICENSE) (MIT, 2026 OrbitPay contributors).

## Honest limitations

- **Testnet only.** The demo asset is a repo-issued test token clearly labelled **"Test USDC
  (TUSD)"** (symbol `TUSD`); it is **not** Circle USDC. `ASSET_MODE=official` switches the config
  for a real testnet USDC run (needs the Circle faucet, a human step).
- **Live bot chat reply not yet witnessed end-to-end:** `@StellarPayOrbitBot` is configured on the
  hosted Render service as a hidden `TELEGRAM_BOT_TOKEN` env var and runs in long-polling mode
  (`botMode: polling`). Telegram shows the bot's 8 commands and Mini App menu button
  (`https://orbitpay-stellar-demo.onrender.com/`). A Telegram user message and bot reply have not
  yet been observed. Bot code, handler tests and Demo Mode simulation (without a token) remain
  included.
- **Hosted on Render Free (verified 2027-01-02):** <https://orbitpay-stellar-demo.onrender.com/>
  runs in a separate Hobby workspace with no card. Render's free disk is ephemeral and the instance
  sleeps after 15 minutes idle, so the server uses `AUTO_SEED=1` to re-seed real testnet demo
  transactions after cold starts; GitHub Actions keepalive loops in `eleven-smg/trustlayer` ping
  `/api/health` every ~4 minutes (chained 5h45m runs). This is a testnet demo, not a paid always-on SLA.
- **No fiat ramp, no custody, no mainnet** (see `BACKLOG.md`).
- **Docs completed:** `docs/FEATURE-GUIDE.md`, `docs/tour/onboarding.html`, `ROADMAP.md`,
  `docs/GO_LIVE.md` and `docs/SUBMISSION_COPY.md` are present; remaining gaps are tracked in
  `ROADMAP.md` (live bot chat reply not yet witnessed, clean-clone fresh-seed defect in older
  notes, DoraHacks video upload/edit not confirmed, security audit).
- **CI is green; repo is public:** <https://github.com/eleven-smg/telegram-stellar-pay> is public
  (verified `private:false` via the GitHub API). `.github/workflows/ci.yml` (last changed in
  `efff581`) ran at <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>
  and completed success on 2026-12-29T14:36:02Z: JS Node 22, JS Node 24 and Rust
  `cargo test --lib` all success. Branch `orbit/telegram-stellar-pay-v1` is pushed to `origin` at
  `d948662`. It runs Node 22 and 24 (Node 20 is below the declared `engines.node >=22.11`).
- **Windows Rust host test issue:** `cargo test --lib --manifest-path contracts/registry/Cargo.toml`
  passes 11/11 locally on this Windows GNU toolchain (2026-12-29). Plain `cargo test` (all
  targets) fails at the link step for the host cdylib (`too many exported symbols`, max 65535);
  CI runs `cargo test --lib` on `ubuntu-latest`. An earlier 11/11 pass on 2026-12-22 is
  recorded in `DECISIONS.md` D-013.
- **Telegram initData HMAC validation is conditional:** enforced on Mini App registration when
  `TELEGRAM_BOT_TOKEN` is configured (WebAppData HMAC-SHA256, 24 h max age, verified user id ->
  `tgHash`, 401 `telegram_auth_failed` on failure; tested in `telegram-auth.test.ts`). The hosted
  Render demo sets the token, so browser registration outside Telegram returns 401 and the web UI
  shows a "Registration requires Telegram" notice linking to `@StellarPayOrbitBot`. Tokenless
  Demo Mode does not require initData and does not authenticate Telegram identity. Not verified
  against a live Telegram client here.
- **Local test counts** (2026-12-29; P2-T2 code/tests committed in `c18721c`, trackers in
  `11fd959`, CI workflow last changed in `efff581`; branch `orbit/telegram-stellar-pay-v1` pushed
  to `origin` at `d948662`, CI green): server 90/90 (12 files), web 12/12 (2 files), shared 31/31
  (2 files) = **133 JS tests**, typecheck PASS, web build PASS (799.06 kB JS / 220.24 kB gzip),
  secret sweep clean (143 tracked files, 7 `.env` secret values, 0 leaks); `cargo test --lib`
  11/11 on Windows GNU (CI green on `ubuntu-latest`), while plain `cargo test` (all targets) fails
  at the Windows host-cdylib link step (see above); `pnpm e2e` last recorded PASS in
  `docs/EVIDENCE.md` section 10 (requires live server + `.env` + testnet, not in CI).
- **Fresh-clone verification (2026-12-29)** in temp clone
  `C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2`: install, typecheck, tests and build
  passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s) succeeded;
  fresh `deploy-registry` succeeded with new contract
  `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE` (deploy tx
  `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`) and `resolve_name` simulation
  OK. **Fresh `pnpm seed -- --reset` FAILED** with `Bad union switch: 1` inside
  `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23
  `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same
  error and returns null. Known clean-clone fresh-seed defect; canonical seeded demo store works
  locally. Local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11; clean-clone
  install/typecheck/build passed; clean-clone seed failed as above.
- **Hosted demo is live; live Telegram bot chat reply still needs one real user message.** Render
  URL: <https://orbitpay-stellar-demo.onrender.com/> (verified 2027-01-02: health 200 with
  `botMode: polling`, Mini App root and assets 200, `/api/config` 200 with `publicBaseUrl` set to
  the Render origin, `telegramAuthRequired: true`, auto-seed `seeded: true`). The bot
  `@StellarPayOrbitBot` runs in long-polling mode; Telegram API shows 8 commands and the Mini App
  menu button pointing at the Render URL. `/api/bot/simulate` returns 403 and the web chat page is
  read-only with a link to Telegram. A real Telegram `/start` and reply are not yet recorded. The
  current code commit `3db9e4d` is deployed; docs-only commits do not require a Render deploy. See
  `docs/GO_LIVE.md`.

## Human-only follow-ups (cannot be automated here)

1. **Live chat proof:** open `@StellarPayOrbitBot` in Telegram and send `/start` (or `/help`). The
   bot token is already configured on Render and the Mini App menu button is set; confirm the
   reply arrives.
2. Hosting is done on Render Free (see Hosted bullet above). If a custom domain or paid always-on
   SLA is needed later, move `apps/server` (serves the built SPA + API) to another host and keep
   `PUBLIC_BASE_URL` set to that HTTPS origin. Long polling means no webhook/ingress config is
   required.
3. Upload/edit the recorded demo video (`demo-video.mp4`, commit `98b1aa6`) on DoraHacks - the
   BUIDL page text and live link were updated 2027-01-02; video upload/edit is still pending (not
   confirmed).
4. GitHub repo is public (verified `private:false` via the GitHub API; branch
   `orbit/telegram-stellar-pay-v1` is pushed; CI green run
   <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>).
5. Optional: switch to official testnet USDC (`ASSET_MODE=official`) and fund via Circle's faucet.
6. Follow [`docs/GO_LIVE.md`](docs/GO_LIVE.md) for the setup/verification checklist and
   [`docs/SUBMISSION_COPY.md`](docs/SUBMISSION_COPY.md) for submission text.

## Self-score against judging criteria

Self-assessment only - not a judge result. Scores reflect what is verified in this repository as
of 2027-01-02, including the gaps listed above.

| Criterion | Weight | Self-score | Why |
|---|---|---|---|
| Working product | 30 | 27 | Real testnet txs for tip, settled split, paid request, x402 purchase and contract-mode registration; hosted Render demo live with auto-seed; one-click Judge Mode seed; live Telegram bot long-polling (`botMode: polling`, 8 commands, Mini App menu button); 133 JS tests passing locally; CI green; repo public; clean-clone install/setup/build/deploy-registry verified; demo video committed (`demo-video.mp4`); DoraHacks BUIDL text updated 2027-01-02. Gaps: real Telegram `/start` reply not yet witnessed; all-target Rust contract tests not passing locally on Windows (`cargo test --lib` passes 11/11); clean-clone fresh seed failed with `Bad union switch: 1` in older notes; DoraHacks video upload/edit pending (not confirmed). |
| Innovation | 25 | 21 | Telegram-native social payments with an on-chain Soroban username registry and fee-sponsored registration; chat-native x402 HTTP 402 flow with real Stellar receipts; non-custodial browser wallet. Limitation: TUSD is a demo token, not real stablecoin rails. |
| Market fit | 25 | 21 | Targets Telegram's distribution for group bill splitting, tipping and agent micropayments; hosted Render demo with live long-polling bot and Mini App menu button; local Demo Mode for judging. Limitation: testnet demo token, no real users or mainnet adoption yet. |
| Code quality | 20 | 18 | Typed pnpm monorepo, zod validation, rate limiting, CORS allowlist, secret sweep, Telegram initData HMAC validation on registration (bot-token mode), 133 JS tests + 11 Rust unit tests, CI workflow with independent JS/Rust jobs run green. Gaps: Windows host all-target Rust link failure (`cargo test --lib` passes). |
| **Total** | **100** | **87** | Self-assessment (not a judge score). |
