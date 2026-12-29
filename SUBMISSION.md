# SUBMISSION - Stellar Hacks: Full Orbit

**Project:** OrbitPay - Telegram Stellar Pay
**Tagline:** Send, split, tip and get paid in stablecoins without leaving Telegram.
**Track:** Telegram Stellar Pay (primary) x x402 / agent payments (secondary)
**Repo:** <https://github.com/eleven-smg/telegram-stellar-pay> (branch `orbit/telegram-stellar-pay-v1`)
**Live demo:** local run documented in [`README.md`](README.md) and [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md) (a hosted HTTPS link is a human follow-up - see below)
**Video:** script in [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md); recording is a human step (no video file exists yet)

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
| Public repo + README | PARTIAL | `README.md` written locally (pitch, what works, quickstart, env vars, architecture, testnet IDs, links). Pushing the branch and confirming the GitHub repo is public are lead/human steps. |
| Deployed on Stellar **testnet** with contract IDs / tx hashes | DONE | Registry contract `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` (deploy tx [`57bbe844...`](https://stellar.expert/explorer/testnet/tx/57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc)), TUSD SAC `CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72`, plus real tip/split/request/x402 txs - all listed in [`docs/EVIDENCE.md`](docs/EVIDENCE.md) and `deployment.json` |
| Run instructions **or** live link | DONE (local run) / TODO (hosted link) | [`README.md`](README.md) quickstart and [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md) click-by-click guide exist; local web build + tests verified 2026-12-29. Hosted HTTPS link is a human follow-up. |
| Demo video | TODO (human) | Shot-by-shot script ready at [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md); recording is a human step. |
| Work done Dec 14-29 only | DONE | Git history starts 2026-12-21 (`P0-T1`), within the window. |
| CI workflow | PARTIAL | `.github/workflows/ci.yml` is committed locally (commit `55f3b42`; independent `js` and `contracts` jobs, no secrets) but not pushed to `origin`. No GitHub Actions run has happened yet; no CI run URL exists. |
| Telegram initData HMAC validation | DONE (bot-token mode) | `apps/server/src/telegram-auth.ts` verifies HMAC-SHA256 WebAppData initData and `POST /api/registry/register` requires it when `TELEGRAM_BOT_TOKEN` is set (401 `telegram_auth_failed` otherwise); 3 tests pass in server suite. Tokenless Demo Mode intentionally does not require it. |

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

Open <http://localhost:8787>, click **Judge Mode -> Seed demo transactions**, then walk the
receipts (tip, split, request, x402) and the Demo chat. If the local store is already seeded, the
seed click returns in ~31 ms (`alreadySeeded: true`); on a fresh clone it submits real testnet
transactions and takes longer. Full click-by-click steps are in [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md).

> Recommended judging path: `http://localhost:8787` after `pnpm build && pnpm start`. `pnpm dev`
> starts Vite on `:5173` and the API on `:8787`; Vite proxies `/api` to `http://127.0.0.1:8787`
> (override with `VITE_API_TARGET`) — live probe returned HTTP 200 JSON (verified 2026-12-29) —
> and `:8787` remains the browser-verified path.

## Docs index

- [`README.md`](README.md) - pitch, what works, quickstart, env vars, architecture, deployed ids.
- [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md) - click-by-click judge guide, demo-vs-live, timing, tests.
- [`docs/EVIDENCE.md`](docs/EVIDENCE.md) - real testnet hashes, Horizon checks, browser evidence.
- [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md) - 2-3 minute demo video shot list (not recorded).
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
- **No live bot** unless a `TELEGRAM_BOT_TOKEN` is supplied: bot code, handler tests and a Demo
  Mode chat simulation are included; going live needs BotFather (human step) and is not verified
  live here.
- **No hosted URL** unless a hosting credential is supplied; everything runs locally.
- **No fiat ramp, no custody, no mainnet** (see `BACKLOG.md`).
- **Docs completed:** `docs/FEATURE-GUIDE.md`, `docs/tour/onboarding.html`, `ROADMAP.md`,
  `docs/GO_LIVE.md` and `docs/SUBMISSION_COPY.md` are present (written 2026-12-29); remaining
  gaps are tracked in `ROADMAP.md` (clean-clone verification, CI run, hosted URL, live bot,
  recorded video, security audit).
- **CI not yet run:** `.github/workflows/ci.yml` is committed locally (commit `55f3b42`) but not
  pushed to `origin`, and has no run URL; it is written to run Node 22 and 24 (Node 20 is below
  the declared `engines.node >=22.11`).
- **Windows Rust host test issue:** `cargo test --lib --manifest-path contracts/registry/Cargo.toml`
  passes 11/11 locally on this Windows GNU toolchain (2026-12-29). Plain `cargo test` (all
  targets) fails at the link step for the host cdylib (`too many exported symbols`, max 65535);
  CI runs `cargo test --lib` on `ubuntu-latest`. An earlier 11/11 pass on 2026-12-22 is
  recorded in `DECISIONS.md` D-013.
- **Telegram initData HMAC validation is conditional:** enforced on Mini App registration when
  `TELEGRAM_BOT_TOKEN` is configured (WebAppData HMAC-SHA256, 24 h max age, verified user id ->
  `tgHash`, 401 `telegram_auth_failed` on failure; tested in `telegram-auth.test.ts`). Tokenless
  Demo Mode does not require initData and does not authenticate Telegram identity. Not verified
  against a live Telegram client here.
- **Local test counts** (2026-12-29; P2-T2 code/tests committed in `c18721c`, trackers in
  `11fd959`, CI in `55f3b42`; branch not pushed so remote is stale): server 90/90 (12 files), web
  12/12 (2 files), shared 31/31 (2 files) = **133 JS tests**, typecheck PASS, web build PASS
  (799.06 kB JS / 220.24 kB gzip), secret sweep clean (143 tracked files, 7 `.env` secret values,
  0 leaks); `cargo test --lib` 11/11 on Windows GNU, while plain `cargo test` (all targets) fails
  at the Windows host-cdylib link step (see above); `pnpm e2e` last recorded PASS in
  `docs/EVIDENCE.md` section 10 (requires live server + `.env` + testnet, not in CI).

## Human-only follow-ups (cannot be automated here)

1. Create the bot with **@BotFather** -> set `TELEGRAM_BOT_TOKEN`, set the Mini App URL via
   `/newapp` or `setChatMenuButton` to the HTTPS host.
2. Host `apps/server` (serves the built SPA + API) on any HTTPS host (Fly/Render/Railway/VPS) and
   set `PUBLIC_BASE_URL`. Long polling means no webhook/ingress config is required.
3. Record the demo video using [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md).
4. Push branch `orbit/telegram-stellar-pay-v1`, confirm the GitHub repo is public, and check the
   first GitHub Actions CI run URL (not available yet).
5. Optional: switch to official testnet USDC (`ASSET_MODE=official`) and fund via Circle's faucet.
6. Follow [`docs/GO_LIVE.md`](docs/GO_LIVE.md) for the BotFather/HTTPS setup checklist and
   [`docs/SUBMISSION_COPY.md`](docs/SUBMISSION_COPY.md) for submission text; record the video
   from [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md).

## Self-score against judging criteria

Self-assessment only - not a judge result. Scores reflect what is verified in this repository as
of 2026-12-29, including the gaps listed above.

| Criterion | Weight | Self-score | Why |
|---|---|---|---|
| Working product | 30 | 25 | Real testnet txs for tip, settled split, paid request, x402 purchase and contract-mode registration; one-click Judge Mode seed (31 ms when already seeded); Demo chat; 133 JS tests pass locally. Gaps: live Telegram bot and hosted HTTPS link not delivered; all-target Rust contract tests not passing locally on Windows (`cargo test --lib` passes 11/11); no CI run yet. |
| Innovation | 25 | 21 | Telegram-native social payments with an on-chain Soroban username registry and fee-sponsored registration; chat-native x402 HTTP 402 flow with real Stellar receipts; non-custodial browser wallet. Limitation: TUSD is a demo token, not real stablecoin rails. |
| Market fit | 25 | 20 | Targets Telegram's distribution for group bill splitting, tipping and agent micropayments; local Demo Mode makes judging easy. Limitation: no live Telegram deployment, hosted demo, or user adoption yet. |
| Code quality | 20 | 17 | Typed pnpm monorepo, zod validation, rate limiting, CORS allowlist, secret sweep, Telegram initData HMAC validation on registration (bot-token mode), 133 JS tests + 11 Rust unit tests, CI workflow with independent JS/Rust jobs. Gaps: CI not yet run, Windows host all-target Rust link failure (`cargo test --lib` passes). |
| **Total** | **100** | **83** | Self-assessment (not a judge score). |
