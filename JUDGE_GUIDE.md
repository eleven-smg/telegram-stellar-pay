# OrbitPay - Judge Guide

A click-by-click walkthrough for **OrbitPay - Telegram Stellar Pay** on **Stellar testnet**.
Everything here is testnet only; the demo asset **TUSD** ("Test USDC (TUSD)") has no cash value and
is **not** Circle USDC.

- **Repo:** <https://github.com/eleven-smg/telegram-stellar-pay> (branch `orbit/telegram-stellar-pay-v1`)
- **Full evidence:** [`docs/EVIDENCE.md`](docs/EVIDENCE.md)
- **Video script / recording:** [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md) (`demo-video.mp4` is
  committed at the repo root, commit `98b1aa6`; DoraHacks video upload/edit pending, not confirmed)
- **Submission checklist:** [`SUBMISSION.md`](SUBMISSION.md)

---

## 1. Fastest check (no install): verify real testnet transactions

You do not need to run anything to confirm the product touched real Stellar testnet. Open these
stellar.expert links (all from the canonical 2026-12-22 21:06 UTC seed run in `docs/EVIDENCE.md`
section 4):

| What to verify | Tx hash | Explorer link |
|---|---|---|
| Username registry contract deployed | `57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc` | <https://stellar.expert/explorer/testnet/tx/57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc> |
| Contract page | `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` | <https://stellar.expert/explorer/testnet/contract/CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75> |
| Tip @alice -> @bob, 1.5 TUSD, memo `coffee` | `ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2` | <https://stellar.expert/explorer/testnet/tx/ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2> |
| Split share @bob -> @alice, 10 TUSD, memo `split:qra82pigu` | `a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86` | <https://stellar.expert/explorer/testnet/tx/a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86> |
| Split share @carol -> @alice, 10 TUSD, memo `split:qra82pigu` | `03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308` | <https://stellar.expert/explorer/testnet/tx/03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308> |
| Payment request paid, 4.5 TUSD, `movie tickets` | `b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd` | <https://stellar.expert/explorer/testnet/tx/b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd> |
| x402 insight purchase, 0.05 TUSD, memo `x402:<nonce>` | `49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2` | <https://stellar.expert/explorer/testnet/tx/49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2> |

On each transaction page confirm: **successful**, a real **ledger** number, **memo**, **asset
TUSD** issued by `GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB`, and the amount /
source / destination matching the row. Account public keys are in `docs/EVIDENCE.md` section 1.

Later live runs are also recorded with full hashes in `docs/EVIDENCE.md`:

- Section 7 (P4-T2, 2026-12-28): tip `c88416ea2344f43a4b860a610aa3ce179bd70c25239601f39aefeef2bf246a20` (alice -> bob, 0.5 TUSD, memo `p4t2-proof`, ledger 6494997).
- Section 8 (P4-T3, 2026-12-28): request pay tx `016273674c41e7cfb26b518c41d6f2ff0beaa5dc86723fe3ab18b3c257b64fdf`; split shares `90e1291f1d3a8182428a9d516ac3ec52ba65cd4829af1e711a1c1305f733bfc9` (bob) and `3dfc17ed6c010e8c81cd942631f6593695f7d649e1554a543384bde3792a511b` (carol), split settled.
- Section 10 (P5-T1, 2026-12-29, `pnpm e2e`): registration `a7085ec2ecc56dc72173e5ff4f8838dec09659e49f2976915cb089648114d53f`, tip `c47c935eaf696d824b5575ed4aad52c4f4269d8d3b8cc76efe79761c59a84bae`, split shares `ebba3f9179efd57ba2472c71e466af6cc84e0672f4f2d8eb880a4f2f225c9ebd` and `a7291e9b5c1349c7052161a502bf4d96781e858a8a21e8de55aeac473425f6b6`, request `778d843122df174848db86da6202db8fd54f1f02403f733bfd7945d2b48a2be3`, x402 `05acb89b9773cbcd031be9b376f63a01824e72a1c5b41d6d92b81b23b6e212b6`.
- Section 11 (P4-T4, 2026-12-29): contract-mode registration tx `b0a37d9d717426d6322f0d64c52e0cc7ece6c6aa5144de07d5db3dce3c61dea1`.

---

## 2. Run locally (fresh clone)

### Prerequisites

- Node.js **>= 22.11** (verified locally on v24.18.0; Node 20 is below the declared engine range).
- pnpm **11.15.0** (`packageManager` field; `corepack enable` or `npm i -g pnpm@11.15.0`).
- Stellar CLI (verified with 30.1.0): needed by `pnpm setup` to deploy the TUSD Stellar Asset
  Contract, and by `pnpm deploy:registry` if you want on-chain registry mode.
- Internet access to Stellar testnet (Horizon, Soroban RPC, friendbot).

### Steps

Open a terminal in the repository root.

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Create testnet accounts and the TUSD asset**

   ```bash
   pnpm setup
   ```

   What it does (idempotent): generates or reuses `ISSUER`, `DISTRIBUTOR`, `SERVER`, `TREASURY`,
   `ALICE`, `BOB`, `CAROL` keypairs into the gitignored `.env`; friendbot-funds them; issues
   1,000,000 TUSD from the issuer; deploys the TUSD SAC with the Stellar CLI; adds trustlines and
   gives each demo user 500 TUSD; writes public info to `deployment.json`.

   On a fresh clone `.env` has `REGISTRY_MODE=backend` (backend mirror only). The original
   deployment's contract id `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` is recorded
   in `deployment.json` and `docs/EVIDENCE.md`. To use **on-chain registry mode** with your own
   fresh accounts, run the optional step:

   ```bash
   pnpm deploy:registry
   ```

   This builds the registry wasm, deploys a new contract, verifies `resolve_name`, records the new
   ids in `deployment.json`, and switches `.env` to `REGISTRY_MODE=contract` +
   `REGISTRY_CONTRACT_ID=<new id>`.

3. **Seed the demo (optional; you can also click the button later)**

   ```bash
   pnpm seed -- --reset
   ```

   This runs the server's `seedDemo()` against **real Stellar testnet**: registers @alice/@bob/
   @carol, sends a 1.5 TUSD tip (`coffee`), creates a 3-way 30 TUSD split where @bob and @carol
   each pay 10 TUSD (`split:<token>`), creates and pays a 4.5 TUSD payment request (`movie
   tickets`), and buys the 0.05 TUSD x402 insight. It prints every tx hash with an explorer link
   plus the split/request links. A fresh seed is **slow** (multiple real testnet transactions);
   budget a few minutes. If the store is already seeded, it returns immediately with
   `alreadySeeded` (`--force` re-runs, `--reset` clears the local store first).

   > **Known defect — clean-clone fresh seed fails.** In the fresh-clone verification run
   > (2026-12-29), this command failed with `Bad union switch: 1` inside
   > `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23
   > `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same
   > error and returns null. The canonical seeded demo store works locally. Fixing needs an SDK
   > upgrade (out of scope for this round).

4. **Build the web app and start the server**

   ```bash
   pnpm build
   pnpm start
   ```

5. **Open <http://localhost:8787>** in a browser.

> **Recommended: judge on `http://localhost:8787`** (default `PORT`; the local verification run was
> performed at `http://127.0.0.1:8788`). `pnpm build && pnpm start` serves the built SPA
> and the API on the same origin (this is the path used for the browser verification in
> `docs/EVIDENCE.md` section 8). `pnpm dev` starts the API on `:8787` and Vite on `:5173`, and
> `apps/web/vite.config.ts` proxies `/api` to `http://127.0.0.1:8787` (override with
> `VITE_API_TARGET`) — verified 2026-12-29 against a Vite dev server on an alternate port
> (`/api/config` returned HTTP 200 JSON). Use `:8787` for judging so you are on the verified
> single-origin path.

### If the local server is already running with an existing store

On the original build machine, `apps/server/data/store.json` (gitignored) already contains the
2026-12-22 seed and later evidence rows. Clicking **Seed demo transactions** then returns in about
**31 ms** with `alreadySeeded: true` (measured in `docs/EVIDENCE.md` section 11) and shows the
existing tx links. On a fresh clone there is no store, so the first seed runs real testnet
transactions and takes longer.

---

## 3. Click-by-click: Judge / Demo Mode

1. Open <http://localhost:8787>.
2. On Home, find the **Judge Mode** card ("Seed a full demo with real, verifiable testnet
   transactions") and click it. (Alternative: open the menu icon top-right -> **Judge Mode**, or
   go to `http://localhost:8787/#/judge`.)
3. The **Judge Mode** page ("Real Stellar testnet transactions, verifiable by anyone") shows:
   - badges: `Judge on`, `Demo on`, `Demo accounts configured` (or `Demo accounts missing`), and
     `Seeded ...` when the store has a seed timestamp;
   - counters: **Users, Tips, Splits, Requests, x402, Activity**;
   - **Demo accounts (public keys only)**: @alice, @bob, @carol addresses linking to stellar.expert;
   - buttons **Seed demo transactions** and **Reset**.
4. Click **Seed demo transactions**.
   - **Already-seeded store:** toast `Demo already seeded - showing its transactions`; the
     "Existing demo transactions" card lists each tx with an explorer link. This path is fast
     (~31 ms measured).
   - **Fresh store:** button shows `Seeding...`; the server submits real testnet transactions
     (friendbot funding if needed, registrations, tip, split shares, request, x402 purchase). When
     done the toast says `Seeded real testnet transactions` and the card lists the new tx hashes.
     This can take a while because it waits for real ledger inclusion. **Known defect:** on a clean
     clone with a fresh store, seeding currently fails with `Bad union switch: 1` inside
     `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23
     `SorobanTransactionData` via `rpc.simulateTransaction`); the canonical seeded demo store works
     locally (see section 8).
   - If the button is disabled and the page says Judge Mode is disabled, `JUDGE_MODE` is not `1`
     on the server (the endpoint returns 403). If it says Demo accounts missing, `.env` has no
     demo account secrets - run `pnpm setup` and restart the server.
5. Click any transaction hash link in the card (for example the `Tip @bob`, `Split share @bob`,
   `Split share @carol`, `Request paid` or `x402 purchase` row). It opens the transaction on
   `stellar.expert/explorer/testnet`. Confirm successful status, memo, asset `TUSD`, and amounts.
6. Click **Reset** to clear the local JSON store (`POST /api/demo/reset`, requires `DEMO_MODE=1`;
   toast `Demo data cleared`). This clears the local database only - the public testnet history
   remains. `Reset` is disabled when Demo Mode is off.

What the seed creates (canonical run hashes in section 1 above):

- @alice, @bob, @carol registered as usernames (in contract mode these are fee-sponsored Soroban
  transactions submitted by the server account; in backend mode they are backend-mirror entries);
- tip @alice -> @bob, 1.5 TUSD, memo `coffee`;
- equal 3-way split of 30 TUSD between @alice/@bob/@carol: @alice keeps her own 10 TUSD share at
  creation, @bob and @carol each pay 10 TUSD with memo `split:<token>`; the split is **settled**;
- payment request for 4.5 TUSD, memo `movie tickets`, paid once;
- x402 insight purchase for 0.05 TUSD from @alice to the treasury;
- a seeded demo chat feed showing the bot commands and replies.

---

## 4. Click-by-click: walk the product

The web app is a hash-routed single-page app served on `:8787`. Bottom tabs: **Home, Send,
Receive, Activity**. The top-right menu icon opens **Claim/Rename username, Demo chat, Judge Mode,
Settings**.

### Demo chat + x402

1. Home -> **Demo chat** card (or menu -> **Demo chat**, or `#/chat`).
2. The feed shows the seeded conversation. Quick chips: `/start`, `/tip @alice 5`,
   `/split 30 @bob @carol`, `/pay 12.5 pizza`, `/balance`, `/help`. Type `/help` in the message box
   and press **Send**; the bot replies with its command list (Demo Mode uses
   `POST /api/bot/simulate`).
3. The **Premium insight** card at the top is the x402 shop: "paid with an HTTP 402 payment
   challenge: 0.05 Test USDC (TUSD), settled on Stellar testnet".
   - Without a wallet: click **Create wallet first**.
   - With a funded wallet: click **Buy insight - 0.05 Test USDC (TUSD)**. The browser signs a
     Stellar payment to the treasury, sends it in the `X-PAYMENT` header, the server submits it and
     returns the insight plus a receipt tx link.
4. To act as the seeded @alice in your own browser: menu -> **Settings** -> **Import secret key**
   -> paste the value of `ALICE_SECRET` from your local `.env` (never commit it or paste it into
   chat). Home should show @alice and her TUSD balance. On the original store this was 555.05 TUSD
   at the 2026-12-28 check (`docs/EVIDENCE.md` section 8); balances change as new testnet txs run.

### Tip

1. Home -> **Tip** quick action (or open `#/tip/bob` directly).
2. The page title is **Tip @bob** ("One-tap Stellar payments for registered friends").
3. Fill **To** (registered username, e.g. `bob`), **Amount (Test USDC (TUSD))**, optional
   **Memo** (up to 28 characters), then click **Tip <amount> Test USDC (TUSD)**.
4. The browser signs and submits a real Stellar payment; the server verifies it on Horizon
   (`STRICT_TX_VERIFY=1`) before recording the tip. The result card shows the tx hash and explorer
   link.
5. Canonical seeded tip: `ed5ef34b...` (1.5 TUSD, `coffee`). Live P4-T2 tip: `c88416ea...`
   (0.5 TUSD, `p4t2-proof`).

### Split

1. Home -> **Split** quick action opens **New split** (`#/split/new`):
   "Split a total equally - you're included automatically".
2. Enter **Total (Test USDC (TUSD))**, add registered **Participants** (e.g. `bob`, `carol`),
   optional **Memo**, then create the split. The creator's own share is kept (marked paid at
   creation - the creator never pays themselves).
3. The **Split created** screen gives a share link (`#/split/<id>` or `#/split?id=<id>`). Each
   participant opens the link, imports/creates their wallet, and clicks to pay their share; the tx
   carries memo `split:<token>`. The split shows **Settled** once every other participant has paid.
4. Seeded split from the canonical store: token `qra82pigu` (`#/split/qra82pigu`), 30 TUSD total,
   @bob paid `a7fb33b4...`, @carol paid `03997dff...`. Browser-verified example from
   `docs/EVIDENCE.md` section 8: `#/split/2pb1rruwf` showed **Settled** with @bob tx
   `90e1291f...` and @carol tx `3dfc17ed...`. A fresh seed creates a new token and new hashes.

### Payment request

1. Home -> **Request** quick action (`#/request`, or `#/pay` with no token) shows the "Request a
   payment" form.
2. Enter amount and memo, create it, and copy the share link (`#/pay/<token>`).
3. The payer opens the link: **Payment request** page ("From @<creator>"), clicks **Pay <amount>
   Test USDC (TUSD)**. The payment carries memo `req:<token>`. The request becomes **Paid** with
   the tx link; a second payment attempt is rejected with HTTP 409.
4. Seeded request from the canonical store: token `g6yptp4v3`, 4.5 TUSD, `movie tickets`, paid by
   tx `b33773e0...`. Browser-verified example from `docs/EVIDENCE.md` section 8:
   `#/pay/yxirxh1wl` showed **Paid** + tx link (`01627367...`). A fresh seed creates a new token.

### Receive QR

1. Bottom tab **Receive** (or Home -> **Receive**), `#/receive`.
2. The page renders a QR code for your public `G...` address (generated with `qrcode` at 480 px,
   shown at 220 px), the address text, **Copy address**, and **Share** (share link).
3. The QR encodes the raw public address, not a payment URI. Evidence files:
   `docs/evidence-receive-qr.svg`, `docs/evidence-receive-qr.png`,
   `docs/evidence-receive-page.png`. Browser-verified: `#/receive` rendered a 480 px PNG QR data
   URL (`docs/EVIDENCE.md` section 8).

### Activity

1. Bottom tab **Activity** (or Home -> **View all**), `#/activity`.
2. Filter chips: **all, tip, split, request, x402, register**. Rows show direction, counterparty,
   amount, asset, memo, and an explorer tx link.
3. Browser-verified: `#/activity` listed 16 rows including tx `c88416ea...` and memo `p4t2-proof`
   (`docs/EVIDENCE.md` section 8).

### Username registry

1. Home -> **Claim your @username** (or menu -> **Claim username** / **Rename username**),
   `#/register`.
2. Enter a username, sign the registration message with the wallet, and submit. In **backend**
   mode the server verifies the signed message; in **contract** mode the server submits a
   fee-sponsored Soroban `register` call to the registry contract (the wallet only signs). The
   result screen shows mode, contract id (contract mode), and tx hash with explorer link.
   When `TELEGRAM_BOT_TOKEN` is configured, the server also requires a Telegram-signed
   `X-Telegram-Init-Data` header (HMAC-SHA256 WebAppData scheme, 24 h max age, verified user id ->
   `tgHash`; missing/invalid returns 401 `telegram_auth_failed`). The frontend attaches the header
   automatically inside Telegram. The hosted Render demo sets the token, so browser registration
   outside Telegram returns 401 and the Register page shows a "Registration requires Telegram"
   notice with a link to `@StellarPayOrbitBot`. In Demo Mode (no bot token) registration works
   without initData for local judging.
3. On-chain evidence: contract `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`, deploy
   tx `57bbe844...`; @alice/@bob/@carol resolve on-chain; live contract-mode registration tx
   `b0a37d9d...` (`docs/EVIDENCE.md` section 11).

### Send

1. Bottom tab **Send** (or Home -> **Send**), `#/send`.
2. Enter a registered `@username` or a `G...` address, amount, optional memo; review, sign and
   submit. The server verifies the payment on Horizon before recording it.
3. Browser-verified: `#/send` rendered the form (`docs/EVIDENCE.md` section 8).

### Settings

1. Menu icon top-right -> **Settings** (`#/settings`).
2. **This device**: address + **Copy address**, **Export secret key** (explicit warning),
   **Import secret key**, **New wallet**, **Disconnect**.
3. **Connection**: network, asset label, registry mode/contract, version.

---

## 5. Demo Mode vs live behavior

Defaults come from `apps/server/src/env.ts` and `.env.example`:

| Flag / condition | Default | Behavior |
|---|---|---|
| `DEMO_MODE` | `1` | Enables `POST /api/demo/reset` and, when no bot token is set, the simulated bot chat (`/api/bot/simulate`). If `0`, reset returns 403 and the Reset button is disabled. |
| `JUDGE_MODE` | `1` | Enables `POST /api/demo/seed` and the Judge Mode seed button. If `0`, the route returns 403 and the button is disabled; status is still readable. |
| `STRICT_TX_VERIFY` | `1` | Server verifies submitted tip/split/request/x402 transactions on Horizon before recording them. |
| `TELEGRAM_BOT_TOKEN` empty | empty | Bot runs in **Demo Mode**: no Telegram polling; chat is simulated in-app via `/api/bot/feed` + `/api/bot/simulate`. |
| `TELEGRAM_BOT_TOKEN` set | - | grammY bot starts **long-polling** (no webhook needed); `/api/bot/simulate` returns 403, `/api/bot/feed` reports mode `polling`, and the web chat page becomes read-only with a Telegram link. **Verified live on Render 2027-01-02:** `/api/health` `botMode: polling`, Telegram `getMyCommands` 8 commands, `getChatMenuButton` web_app URL set, webhook empty. Token is stored only in Render env vars; a real `/start` reply is still not witnessed. |
| `REGISTRY_MODE` | `backend` in `.env.example` | `backend`: signed registration stored in the local mirror. `contract`: fee-sponsored Soroban registry call + mirror. `pnpm deploy:registry` writes `contract` + the new id to `.env`. Original deployment used contract mode with `CBG7LS2...`. |
| `ASSET_MODE` | `demo` | `demo`: TUSD ("Test USDC (TUSD)") issued by the repo's issuer. `official`: Circle testnet USDC config (needs Circle faucet; human step, not verified). |
| `X402_PRICE` / `X402_PRICE_STROOPS` / `X402_TTL_SECONDS` | `0.05` / `500000` / `180` | Price shown to the buyer, integer stroops charged, challenge validity window. |
| `RATE_LIMIT_MAX` | `240` | Mutating/API requests are rate-limited (zod validation on bodies); `/api/health` is exempt. |
| `AUTO_SEED` | `0` | Set to `1` to run the seed on server start (hosted demo convenience). |

**Demo Mode is not fake money movement.** The seeded tip, split shares, request payment and x402
purchase are real Stellar testnet transactions verified on Horizon. "Demo" refers to the simulated
Telegram chat and local reset/seed controls.

---

## 6. Timing notes

| Action | Time | Evidence |
|---|---|---|
| `POST /api/demo/seed` when the store is already seeded | **31 ms**, `alreadySeeded: true` | `docs/EVIDENCE.md` section 11 (2026-12-29) |
| Fresh `pnpm seed -- --reset` / Judge Mode seed on an unseeded store | **Slow**, and **currently fails on a clean clone** with `Bad union switch: 1` (see section 8); canonical seeded store works locally | Known clean-clone fresh-seed defect; seed code `apps/server/src/seed.ts`; no hard timing claimed |
| Page loads / balance / activity | Depend on Horizon testnet latency | - |
| `pnpm --filter @orbitpay/server test` | ~90 s locally on Windows (12 files, 90 tests; parallel worker load can vary) | Local run 2026-12-29 |
| `pnpm --filter @orbitpay/web test` | ~8 s (2 files, 12 tests) | Local run 2026-12-29 |
| `pnpm --filter @orbitpay/shared test` | ~10 s (2 files, 31 tests) | Local run 2026-12-29 |
| `pnpm --filter @orbitpay/web build` | ~7 s | Local run 2026-12-29 |
| `pnpm e2e` against a live seeded server | **31,321 ms**, `ok: true` | `docs/EVIDENCE.md` section 10 (2026-12-29) |

---

## 7. Run the tests yourself

From the repo root:

```bash
pnpm typecheck
pnpm --filter @orbitpay/server test
pnpm --filter @orbitpay/web test
pnpm --filter @orbitpay/shared test
pnpm --filter @orbitpay/web build
cargo test --lib --manifest-path contracts/registry/Cargo.toml
```

Last verified locally on **2026-12-29** (Node v24.18.0, pnpm 11.15.0, rustc 1.100.1; P2-T2
changes — server hardening/CORS allowlist, Telegram initData HMAC validation, web lib tests, Vite
dev proxy — are committed in `c18721c`, trackers in `11fd959`, CI workflow last changed in
`efff581`; branch `orbit/telegram-stellar-pay-v1` is pushed to `origin` at `d948662` and CI is
green):

- `pnpm typecheck` - PASS (shared, server, web).
- `pnpm --filter @orbitpay/server test` - PASS, 12 files, **90/90 tests** (includes
  `telegram-auth.test.ts` 3 tests and `hardening.test.ts` 4 tests).
- `pnpm --filter @orbitpay/web test` - PASS, 2 files, **12/12 tests** (router 3, lib 9).
- `pnpm --filter @orbitpay/shared test` - PASS, 2 files, **31/31 tests**.
- `pnpm --filter @orbitpay/web build` - PASS (Vite 6.4.6, 336 modules; 799.06 kB JS / 220.24 kB
  gzip, 31.39 kB CSS / 6.57 kB gzip; chunk-size warning only).
- `pnpm secret-sweep` - PASS, clean (143 tracked files scanned, 7 `.env` secret values, 0 leaks).
- `cargo test --lib --manifest-path contracts/registry/Cargo.toml` - PASS, 11/11 tests on this
  Windows GNU host (2026-12-29). Plain `cargo test` (all targets) is **not passing on this Windows
  GNU host**: linking the host cdylib fails (`rust-lld: error: too many exported symbols (got
  84090, max 65535)`; MinGW `ld.exe` fails with "export ordinal too large"). CI
  (`.github/workflows/ci.yml`) runs `cargo test --lib` on `ubuntu-latest`. An earlier 11/11 pass
  on 2026-12-22 is recorded in `DECISIONS.md` (D-013).
- `pnpm e2e` - requires a live server on `http://localhost:8787` plus `.env` accounts and real
  testnet; last recorded run passed in 31.3 s (`docs/EVIDENCE.md` section 10). It is not part of CI.
- **GitHub Actions CI is green; repo is public.**
  <https://github.com/eleven-smg/telegram-stellar-pay> is public (verified `private:false` via the
  GitHub API). `.github/workflows/ci.yml` was last changed in `efff581`. Run
  <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> completed success
  on 2026-12-29T14:36:02Z: JS Node 22, JS Node 24 and Rust `cargo test --lib` all success.
- **Fresh-clone verification (2026-12-29)** in temp clone
  `C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2`: install, typecheck, tests and build
  passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s) succeeded;
  fresh `deploy-registry` succeeded with new contract
  `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE` (deploy tx
  `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`) and `resolve_name` simulation
  OK. **Fresh `pnpm seed -- --reset` in the clean clone FAILED** with `Bad union switch: 1` inside
  `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23
  `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same
  error and returns null. This is a known clean-clone fresh-seed defect; the canonical seeded demo
  store works locally. Test counts above are from the local run / CI, not necessarily re-run in
  the clean clone: local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11;
  clean-clone install/typecheck/build passed; clean-clone seed failed as above.

CI workflow jobs (independent, so a Rust failure does not hide JS results):

- `js`: Node 22 and Node 24 matrix (Node 20 is excluded because `package.json` requires
  `>=22.11`), pnpm 11.15.0, `pnpm install --frozen-lockfile`, `pnpm typecheck`, shared/server/web
  tests, web build, server build, and `pnpm secret-sweep`.
- `contracts`: `cargo test --lib --manifest-path contracts/registry/Cargo.toml` on `ubuntu-latest`.

No secrets are required by CI.

---

## 8. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| "Can't reach the OrbitPay server" in the UI | The API is not running on `:8787`. Start it with `pnpm start` (or `pnpm dev`). If using `pnpm dev`, Vite proxies `/api` to `127.0.0.1:8787`; for judging use `pnpm build && pnpm start` and open `http://localhost:8787`. |
| Registration returns 401 `telegram_auth_failed` | `TELEGRAM_BOT_TOKEN` is set, so registration requires a valid Telegram-signed `X-Telegram-Init-Data` header. Open the Mini App inside Telegram (the client attaches it) or unset the token for local Demo Mode. |
| Judge Mode says "Demo accounts missing" | `.env` has no `ALICE_SECRET` / `BOB_SECRET` / `CAROL_SECRET`. Run `pnpm setup`, then restart `pnpm start`. |
| `pnpm setup` fails at "deploying SAC via stellar CLI" | Install Stellar CLI (verified with 30.1.0) and make sure `stellar` is on `PATH`. |
| Seed fails with Horizon unreachable | Check internet access to `https://horizon-testnet.stellar.org`; testnet can be flaky. |
| Fresh `pnpm seed -- --reset` fails with `Bad union switch: 1` | Known clean-clone fresh-seed defect in `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` returns null for the same reason. Canonical seeded demo store works locally; fix needs an SDK upgrade (out of scope). |
| Seed says already seeded | The store already has `meta.seededAt`. Use `pnpm seed -- --reset` or click **Reset** in Judge Mode, or click **Seed demo transactions** to show existing txs. |
| Balance / activity looks empty after Reset | Reset clears the local store; click **Seed demo transactions** again (real testnet txs) or import a funded key in Settings. |
| `cargo test` link error on Windows GNU | Known host-cdylib PE export limit; run `cargo test --lib` (passes 11/11 locally); CI runs `cargo test --lib` on `ubuntu-latest`. See `DECISIONS.md` D-013. |
| Demo asset looks like USDC | It is **Test USDC (TUSD)**, a repo-issued test token with no cash value, not Circle USDC. |

---

## 9. Human-only items (not verifiable in this repo)

1. **Live Telegram bot chat reply:** `@StellarPayOrbitBot` is configured on Render with hidden
   `TELEGRAM_BOT_TOKEN` and runs in long-polling mode (`botMode: polling`). Telegram API shows 8
   commands and the Mini App menu button pointing at the Render URL, with no webhook. A real
   Telegram user message/reply is still not witnessed; send `/start` to `@StellarPayOrbitBot` to
   confirm. Without a token, Demo Mode covers local judging.
2. **Public HTTPS host:** hosted on Render Free at <https://orbitpay-stellar-demo.onrender.com/>
   (verified 2027-01-02: `/api/health` 200 with `botMode: polling`, Mini App + assets 200,
   `/api/config` 200 with Render `publicBaseUrl` and `telegramAuthRequired: true`, auto-seed
   `seeded: true`, `/api/x402/offer` 200; GitHub Actions keepalive loops pinging every ~4 minutes
   in chained 5h45m runs). The service runs `AUTO_SEED=1` on an ephemeral disk with the live bot
   attached. The earlier tunnel URLs are retired.
3. **Demo video:** committed as `demo-video.mp4` at the repo root (commit `98b1aa6`, 4,332,379
   bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes using Windows SAPI Zira via
   the `demo-video` skill); DoraHacks BUIDL page text/link was updated 2027-01-02, video
   upload/edit still pending (not confirmed). Script/reference:
   [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md).
4. **Optional official testnet USDC:** set `ASSET_MODE=official` and fund accounts via Circle's
   faucet (needs trustlines; not verified here).
5. **Docs:** feature guide, guided tour, roadmap, go-live runbook, submission copy and reference
   screenshots are present: [`docs/FEATURE-GUIDE.md`](docs/FEATURE-GUIDE.md),
   [`docs/tour/onboarding.html`](docs/tour/onboarding.html), [`ROADMAP.md`](ROADMAP.md),
   [`docs/GO_LIVE.md`](docs/GO_LIVE.md), [`docs/SUBMISSION_COPY.md`](docs/SUBMISSION_COPY.md),
   [`docs/assets/README.md`](docs/assets/README.md) (10 real headless-Edge captures, 2026-12-29).
   Open the tour by double-clicking the HTML file (no network needed).
