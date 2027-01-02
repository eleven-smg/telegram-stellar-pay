# OrbitPay — Feature Guide

**Product:** OrbitPay — Telegram Stellar Pay
**Scope of this guide:** the shipped repository at `C:\Users\Devine\full-orbit\telegram-pay` (branch
`orbit/telegram-stellar-pay-v1`) as verified on **2026-12-29**. Every feature below exists in the
code in this repo; where something is limited, disabled, unreachable, or not verified, that is
stated next to it.

> **Testnet only.** No real funds are involved. The asset is the repo-issued demo token
> **"Test USDC (TUSD)"** (symbol `TUSD`). It is **not** Circle USDC. `ASSET_MODE=official` only
> changes configuration and was not verified against Circle's testnet faucet.

---

## 1. Quick start (how to open the app)

### Prerequisites

- **Node.js >= 22.11** (`package.json` `engines`; verified locally on v24.18.0).
- **pnpm 11.15.0** (`package.json` `packageManager`; e.g. `corepack enable` or
  `npm i -g pnpm@11.15.0`).
- **Stellar CLI** (verified with 30.1.0) — needed by `pnpm setup` to deploy the TUSD Stellar Asset
  Contract, and by `pnpm deploy:registry` to build/deploy the registry wasm.
- Network access to Stellar testnet (Horizon, Soroban RPC, friendbot).

### Commands

```bash
pnpm install
pnpm setup            # fresh clone: keys into .env, friendbot, TUSD issuance, SAC, deployment.json
pnpm seed -- --reset  # optional: run the Judge Mode seed against real testnet now
pnpm build            # build the web SPA and typecheck/build the server
pnpm start            # serve API + built Mini App on http://localhost:8787
```

Open **<http://localhost:8787>** (default `PORT`; local verification run used
<http://127.0.0.1:8788>).

> **Known clean-clone fresh-seed defect:** fresh `pnpm seed -- --reset` in a clean clone FAILED
> with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR`
> parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve`
> swallows the same error and returns null. The canonical seeded demo store works locally. Fixing
> needs an SDK upgrade (out of scope for this round).

- **Recommended: open `http://localhost:8787`.** `pnpm build && pnpm start` serves the built SPA and
  API on the same origin. `pnpm dev` starts the API on `:8787` and Vite on `:5173`; Vite proxies
  `/api` to `127.0.0.1:8787` (or `VITE_API_TARGET`), verified 2026-12-29 with a Vite dev server on
  an alternate port returning the API JSON for `/api/config`. `:8787` remains the browser-verified
  judging path.
- A fresh clone has no `.env` and no local store (`apps/server/data/*.json`, both gitignored), so
  `pnpm setup` is required before seeding. You can also skip `pnpm seed` and click **Seed demo
  transactions** in Judge Mode after starting the server.
- On a fresh clone `pnpm setup` writes `REGISTRY_MODE=backend` (backend mirror only). To use the
  on-chain Soroban registry locally, run `pnpm deploy:registry` (deploys a new contract and sets
  `REGISTRY_MODE=contract` + `REGISTRY_CONTRACT_ID` in `.env`). The original 2026-12-22 deployment
  used contract mode with contract `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`.
- There are **no app-specific keyboard shortcuts**; only browser defaults (Tab/Enter/Escape where
  the browser handles them). The guided tour at [`docs/tour/onboarding.html`](tour/onboarding.html)
  does have arrow-key navigation.

---

## 2. App shell and navigation

The web app is a mobile-width (`max-w-[460px]`) single-page app with a hand-rolled hash router
(`apps/web/src/lib/router.tsx`). It also works in a plain desktop browser without Telegram.

| Item | What it means | How to use it |
|---|---|---|
| Header logo | OrbitPay mark + wordmark; clicking it goes Home | Click the **OrbitPay** logo at top-left |
| `@username` badge | Shown in the header when this wallet has a registered username | Register/rename from Home, menu, or Settings |
| Menu button | Opens the menu sheet (dialog labelled "Menu") | Click the hamburger icon at top-right |
| Network badge | Shows `Stellar <network>` from server config (default `Stellar testnet`) | Read-only |
| Asset badge | Shows the configured asset label (`Test USDC (TUSD)` by default) | Read-only |
| Bottom tabs | **Home, Send, Receive, Activity** | Click the bottom tab bar |
| Back arrows | Page header back arrow returns Home on most pages | Click the left arrow in a page header |
| Toasts | Temporary success/error/info/warning messages | Click a toast to dismiss it |

### Menu sheet contents

| Menu item | Action |
|---|---|
| **Claim username** / **Rename username** | Opens `#/register` |
| **Demo chat** | Opens `#/chat` (simulated bot + x402 shop) |
| **Judge Mode** | Opens `#/judge` — **only shown when `JUDGE_MODE=1`** on the server |
| **Settings** | Opens `#/settings` |

### Hash routes

All routes are hash routes (`http://localhost:8787/#/...`); unknown routes fall back to Home.

| Route | Screen |
|---|---|
| `#/home` (or empty) | Home / Welcome |
| `#/send` | Send |
| `#/receive` | Receive QR |
| `#/activity` | Activity |
| `#/register` | Claim / rename username |
| `#/tip` or `#/tip/<username>` | Tip (also accepts `?to=&amount=&memo=`) |
| `#/split/new` or `#/split` | New split |
| `#/split/<id-or-token>` | Split detail |
| `#/request` or `#/pay` | Create payment request |
| `#/pay/<token>` | Pay a payment request |
| `#/chat` | Demo chat + x402 Premium insight |
| `#/judge` | Judge Mode |
| `#/settings` | Settings |

Telegram `start_param` deep links are decoded at startup and mapped onto the same hash routes
(`apps/web/src/main.tsx`, `startParamToHash` in `router.tsx`).

---

## 3. Wallet and keys

| Feature | What it means | How to use it |
|---|---|---|
| Create wallet | Generates an ed25519 Stellar keypair in the browser; stores the secret in `localStorage` under `orbitpay:secret:v1`; never sends the secret to the server | Home (no wallet) -> **Create wallet**; or Tip/Pay/Chat inline create buttons |
| Import secret key | Restores a wallet from an `S…` secret; **replaces** any wallet already on this device | Menu -> **Settings** -> **Import secret key** -> paste `S…` -> **Import** |
| Export secret key | Reveals the secret after an explicit warning | Settings -> **Export secret key** -> **I understand — show it** -> **Copy secret** |
| New wallet | Generates a fresh keypair, replacing the current one after confirmation | Settings -> **New wallet** -> **Create new wallet** |
| Disconnect | Removes the wallet from this device's `localStorage`; username/on-chain history stay | Settings -> **Disconnect** -> **Disconnect** |
| Copy address | Copies the public `G…` address | Home address chip / Receive / Settings -> **Copy address** |
| Explorer link | Opens the account on stellar.expert for the configured network | Settings -> **Explorer**; Home address chip |
| Connection info | Shows network, asset label + code, registry mode, app version | Settings -> **Connection** |

**Honest limits**

- The secret is stored **unencrypted in browser `localStorage`** for this demo. It is non-custodial
  (the server never receives it), but it is **not production custody** and there is no recovery.
  A passkey/WebAuthn smart wallet or encrypted keystore is deferred (see `BACKLOG.md`).
- Export/Disconnect are disabled when there is no wallet on the device.
- The import dialog validates that the key parses as a Stellar secret (starts with `S`, 56 chars).

---

## 4. Getting test funds

- The **Get test funds** card appears on Home, Tip, and Pay when the current wallet is not funded
  (and on Tip/Pay while a wallet has no funded balance).
- Clicking **Get test funds** runs the browser-side funding flow (`fundWallet` in
  `apps/web/src/lib/flows.ts`):
  1. friendbot-funds the account with test XLM (if not yet on-chain);
  2. creates the TUSD trustline if needed (browser signs with the local key);
  3. calls `POST /api/faucet` so the server sends the demo asset from the configured distributor.
- The button shows live step text while working; on success a toast reports the amount received
  (`Received <n> Test USDC (TUSD)`) or `Wallet funded with test XLM`.
- **Limit / dead control:** the component also contains a `Top up` label for an already-funded
  wallet, but the shipped pages only render the card while the wallet is unfunded, so **Top up is
  not reachable in the current UI**. Funded wallets are topped up by sending TUSD to their address.

---

## 5. Home

### Welcome (no wallet on this device)

- Card: **"Payments at the speed of Telegram"** with the asset label and network, a
  **Create wallet** button, and a note that the key is generated on the device.
- **Claim your @username** card -> `#/register`.
- **Non-custodial by design** information card.

### Wallet home

| Item | What it means | How to use it |
|---|---|---|
| Balance card | Shows TUSD balance (grouped) + XLM "network fees" line; refresh icon | Click the refresh icon (`aria-label="Refresh balance"`) |
| Trustline warning | Shown if the account exists but has no TUSD trustline | Use **Get test funds** (sets up the trustline) |
| Address chip + username badge | Public address / `@username`; if no username, a **Claim @username** link | Click the address chip to copy/open explorer; click **Claim @username** |
| Quick actions | 5 tiles: **Send, Receive, Tip, Split, Request** | Click a tile (Split opens `#/split/new`) |
| Recent activity | Latest 5 activity rows, with **View all** | Click **View all** -> `#/activity` |
| Claim your @username | Shown when no username is registered | Click the card -> `#/register` |
| Judge Mode card | Shown when `JUDGE_MODE=1`; "Seed a full demo with real, verifiable testnet transactions." | Click -> `#/judge` |
| Demo chat card | Opens the simulated bot chat + x402 shop | Click -> `#/chat` |

---

## 6. Send

**Path:** bottom tab **Send**, Home -> **Send** quick action, or `#/send`. Requires a wallet
(otherwise a "Create wallet" card is shown).

1. **Recipient** — enter a registered `@username` (resolved after a 350 ms debounce) or a raw `G…`
   Stellar address. The field hint shows the resolved `@username`/short address or
   `Unregistered address`.
   - A registered username is paid through the tip flow and recorded via `POST /api/tips`.
   - A raw `G…` address that is not registered is paid directly on Horizon. It **settles
     on-chain but is not recorded** (`recorded=false`), so it does **not** appear in the activity
     feed. The UI warns about this before and after sending.
2. **Amount (Test USDC (TUSD))** — up to 7 decimals; a **Max** button fills the current TUSD
   balance. An amount above the balance shows a warning and disables **Review**.
3. **Memo (optional)** — up to 28 characters (Stellar text memo limit); prepared/validated by
   `prepareMemo`.
4. Click **Review** -> **Review payment** shows To, Amount, Memo, Network -> **Confirm & pay**
   signs and submits the transaction.
5. **Payment sent** screen shows the amount, recipient, tx hash explorer link, and either
   "Send another" / "View activity" or the unrecorded-payment note.

---

## 7. Receive

**Path:** bottom tab **Receive**, Home -> **Receive**, or `#/receive`. Requires a wallet.

- Renders a **QR code for the public `G…` address** using `qrcode` with `width: 480`, `margin: 1`,
  error correction `M`, dark `#10142b`, light `#ffffff`, displayed at 220x220 px.
  **The QR encodes the raw public address, not a payment URI.**
- Shows the full address in monospace below the QR.
- **Copy address** copies the address.
- **Share** opens the OS/browser share URL (or a prefilled share link) with the text
  "Send me Test USDC (TUSD) on OrbitPay (Stellar testnet)" and the app link built from
  `PUBLIC_BASE_URL` / `TELEGRAM_BOT_USERNAME`.
- Info card explains the asset is a demo asset with no cash value and shows the registered
  `@username` badge when present.
- Evidence images: `docs/assets/receive.png` (headless-Edge capture, 2026-12-29, 1280x900),
  `docs/evidence-receive-page.png`, `docs/evidence-receive-qr.png`,
  `docs/evidence-receive-qr.svg`.

---

## 8. Tip

**Paths:** Home -> **Tip** quick action, `#/tip`, `#/tip/<username>`, or a Telegram/bot deep link
with `?to=&amount=&memo=`. The page title is **Tip @<username>** and the subtitle is "One-tap
Stellar payments for registered friends".

1. **To** — a **registered** OrbitPay username (looked up after 350 ms; unregistered names show
   "@name has not registered a wallet yet"). The `@` prefix is shown outside the input.
2. **Amount (Test USDC (TUSD))** — up to 7 decimals; **Max** fills the TUSD balance; over-balance
   shows "More than your balance." and disables the button.
3. **Memo (optional)** — up to 28 characters.
4. Primary button label: `Tip <amount> Test USDC (TUSD)` (or `Paying…`).
5. Success screen **Tip sent** shows the amount, `@recipient`, tx explorer link, **Tip someone
   else**, and **View activity**.
6. If there is no wallet, an inline **Create wallet** button keeps the tip intent; after creating,
   the same page shows **Get test funds** and the tip form.

---

## 9. Split

### Create a split (Mini App)

**Path:** Home -> **Split** quick action (`#/split/new`). Requires a wallet and a registered
`@username` (otherwise it prompts to create/claim one).

- **Total (Test USDC (TUSD))** — amount to divide equally; up to 7 decimals.
- **Participants** — other `@usernames`, separated by spaces or commas. The creator is added
  automatically; duplicates and the creator's own name are ignored; each name is validated.
- **Preview** — shows each person's equal share using the exact shared split math (`splitEqual`,
  integer stroops; remainders are distributed deterministically).
- **Memo (optional)** — up to 28 characters.
- **Create split** -> **Split created** card shows the total, participant count, the share link
  (`#/split/<id>` / `?id=`), **Share**, **Copy link**, and **View split**.
- Server limit: `maxSplitParticipants` is **20** (from `publicConfig`).
- **UI limitation:** the Mini App form only creates **equal** splits. The server and bot also
  support per-person `amounts` mode (e.g. `/split 30 40 30 @bob @carol @dave`), but there is no
  per-person-amounts form in the web UI.

### Split detail

**Path:** `#/split/<id-or-token>`.

- Header badge **Open** or **Settled**; subtitle "Created by @creator".
- Total, optional memo, `paid/total paid` count, and a progress bar.
- Participant list: each row shows `@username` (with `(you)` for the current username), amount,
  **Paid** (with date) or **Pending**, and the tx explorer link when paid.
- If the current wallet's username is a **pending** participant and the split is not settled, a
  **Pay my share (<amount> Test USDC (TUSD))** button appears; paying signs and submits the
  participant's share with memo `split:<token>`.
- The creator's own share is **kept** (marked paid at creation — the creator never pays
  themselves), so the split settles when every other participant has paid.
- Share row at the bottom shows the share link with **Share** and **Copy**.
- Without a wallet, a "Create a wallet to join in" card is shown for open splits.

---

## 10. Payment requests

### Create a request

**Path:** Home -> **Request** quick action (`#/request`), or `#/pay` with no token. Requires a
wallet and a registered `@username`.

- **Amount (Test USDC (TUSD))** — up to 7 decimals.
- **What's it for? (optional)** — up to 28 characters, shown on the pay screen.
- **Create request** -> **Request ready** card shows the amount + memo, the pay link
  (`#/pay/<token>`), **Share**, **Copy link**, and **View request**.

### Pay a request

**Path:** `#/pay/<token>`.

- Header badge **Open**, **Paid**, or **Cancelled**; subtitle "From @creator"; shows amount and
  memo.
- **Open** and not your own request:
  - No wallet -> inline **Create wallet** card; wallet unfunded -> **Get test funds** card.
  - With a wallet -> **Pay <amount> Test USDC (TUSD)** button; signs and submits the payment with
    memo `req:<token>`, then records it via `POST /api/requests/:token/pay`.
  - Insufficient balance shows a warning and disables the button.
- **Open** and your own request: "This is your own request — sharing the link is the way to get
  paid." (No pay button.)
- **Paid**: shows "Paid by @username" (when known), the tx explorer link, and **View activity**.
- Server enforces pay-once: a second payment attempt is rejected with **HTTP 409**.
- **Note:** the UI can display a **Cancelled** badge if a request has that status, but the
  shipped server exposes no cancel endpoint and the Mini App has no cancel button.

---

## 11. Activity

**Path:** bottom tab **Activity**, Home -> **View all**, or `#/activity`. Requires a wallet.

- Fetches up to **100** activity rows for the wallet (`GET /api/activity/:address?limit=100`).
- Refresh icon (`aria-label="Refresh activity"`).
- Filter chips: **All, tips, splits, requests, x402, registers**. Counts appear next to chips
  when greater than zero.
- Each row shows: direction icon (in/out/neutral), counterparty (`@username`, short address, or
  kind label), signed amount in the configured asset label, optional memo, `timeAgo`, and an
  explorer tx link when present.
- Activity kinds recorded: tips, split shares, request payments, x402 purchases, username
  registrations. Incoming TUSD payments discovered by the background indexer also appear;
  recording the real payment later upgrades the placeholder row instead of duplicating it.
- Unrecorded raw-address **Send** payments do not appear (see Send).

---

## 12. Username registry

**Paths:** Home -> **Claim your @username**, menu -> **Claim username** / **Rename username**, or
`#/register`. Requires a wallet.

- **Rules:** 3–20 characters, letters/numbers/underscores, must start with a letter
  (`^[a-z][a-z0-9_]{2,19}$` after lowercasing and stripping leading `@`).
- Live availability check after a 450 ms debounce: "Checking availability…", "@name is
  available", "@name is already taken", "You already own @name", or an error.
- Primary button **Claim @name** (or **Rename to @name** when the wallet already has a different
  username). Disabled until the name is valid, available/mine, and different from the current one.
- Registration proves wallet ownership with an ed25519 signature:
  - **backend mode** (`REGISTRY_MODE=backend`): signs the backend auth message and stores the
    username in the local mirror.
  - **contract mode** (`REGISTRY_MODE=contract`): signs the registry message; the server submits a
    **fee-sponsored Soroban `register` call** to the registry contract (the wallet only signs and
    the server pays the network fee) and keeps the mirror in sync.
- The result screen **You're on the registry!** / **Renamed!** shows the tx explorer link (when
  there is a tx), the contract link (contract mode), and the mode (`backend`/`contract`).
- A repeat registration of the same name returns `unchanged` rather than failing.
- Inside Telegram, the Telegram user id is hashed (`tgIdToHash`) into `tgHash`; outside Telegram a
  deterministic web hash over the wallet address is used.
- **Telegram initData HMAC validation (conditional):** when `TELEGRAM_BOT_TOKEN` is configured,
  `POST /api/registry/register` requires the `X-Telegram-Init-Data` header (the web client
  attaches `Telegram.WebApp.initData` automatically). The server verifies the HMAC-SHA256
  WebAppData signature, requires a valid `auth_date` (max 24 h old, at most 5 min in the future),
  requires a `user` with an id, derives `tgHash` from the verified Telegram user id, and returns
  HTTP **401** `telegram_auth_failed` when missing/invalid. The hosted Render demo sets the token,
  so opening the Register page in a normal browser shows a **Registration requires Telegram**
  notice with an **Open @StellarPayOrbitBot in Telegram** button instead of the form (verified:
  live registration POST without initData returns 401). In Demo Mode (no bot token) no initData is
  required for local judging and client-supplied Telegram ids are not authenticated.
- On-chain evidence: contract
  `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`, deploy tx `57bbe844...`; live
  contract-mode registration tx `b0a37d9d...` (`docs/EVIDENCE.md` §3, §11).

---

## 13. Demo chat, Telegram bot, and x402

### Demo chat (`#/chat`)

- Header **Demo chat**; subtitle shows `@<botUsername> · simulated right here` when a bot username
  is configured, otherwise "Simulated bot commands"; when the live bot is polling it shows
  `@<botUsername> · live on Telegram`; refresh icon.
- **Live bot notice (polling mode):** the page shows "Live Telegram bot is running", an **Open
  @StellarPayOrbitBot** button linking to `https://t.me/StellarPayOrbitBot`, and a read-only feed.
  Quick chips, input, Send, and callback command buttons are disabled.
- **Premium insight** card (x402 shop) at the top — see below.
- Chat feed loads from `GET /api/bot/feed`; bubbles render message text (HTML stripped) and any
  inline buttons (URL buttons open links; callback buttons send the callback/text as a command in
  Demo Mode).
- Quick chips: `/start`, `/tip @alice 5`, `/split 30 @bob @carol`, `/pay 12.5 pizza`, `/balance`,
  `/help` (Demo Mode only).
- Message input (max 500 characters) + **Send** button; while sending, the bot shows
  "bot is typing…" (Demo Mode only).
- Sending calls `POST /api/bot/simulate` with the current username/Telegram name. **This endpoint
  returns 403 when `DEMO_MODE` is off or when `TELEGRAM_BOT_TOKEN` is configured**; the live Render
  service sets the token, so the page stays in read-only live mode instead of showing a failing
  send control.

### Telegram bot commands (engine + grammY adapter)

The same `BotEngine` (`apps/server/src/bot/engine.ts`) powers Demo Mode and the real grammY bot.
Supported commands:

| Command | What it does |
|---|---|
| `/start` | Welcome message, command examples, buttons to open the Mini App / claim a username |
| `/help` | Command list |
| `/wallet` | Shows the linked wallet address and TUSD/XLM balances, or prompts to create a wallet |
| `/balance` | XLM + TUSD balance lines, or prompts to create/fund a wallet |
| `/register [name]` | Checks name availability/ownership and returns a Mini App registration button |
| `/tip @user <amount> [memo]` | Validates recipient/amount, blocks self-tip, returns a Mini App tip link |
| `/split <total> @a @b …` | Equal split including the creator (also supports per-person amounts `/split 30 40 30 @a @b @c`); creates the split and returns open/share links |
| `/pay <amount> [memo]` | Creates a payment request and returns open/share links |

- Non-command text like `tip @bob 1` is nudged to `/tip @bob 1`; other text gets a friendly
  "I work with commands" reply.
- Unknown commands return a friendly error with a link to open the app.
- **Live bot (verified live on Render 2027-01-02):** `@StellarPayOrbitBot` is configured on the
  Render Free service with a hidden `TELEGRAM_BOT_TOKEN` env var and runs grammY **long-polling**
  (no webhook). `/api/health` reports `botMode: polling`, `/api/config` reports `botMode: polling`
  and `telegramAuthRequired: true`, `/api/bot/simulate` returns 403, and the web chat page is
  read-only with a Telegram link. Telegram API `getMyCommands` shows 8 commands
  (`/start /wallet /balance /register /tip /split /pay /help`); `getChatMenuButton` shows a
  `web_app` button "Open OrbitPay" at `https://orbitpay-stellar-demo.onrender.com/`; webhook URL
  is empty. **Not yet witnessed end-to-end:** a real Telegram user sending `/start` and receiving
  a reply. The token is stored only in Render env vars and is never committed.

### x402 Premium insight

- **Path:** `#/chat` -> **Premium insight** card (`x402` badge).
- Description: "OrbitPay Premium Insight — Telegram stablecoin payments briefing — paid with an
  HTTP 402 payment challenge: 0.05 Test USDC (TUSD), settled on Stellar testnet."
- Without a wallet: **Create wallet first** button (creates a wallet, then the buy button
  appears).
- With a wallet: **Buy insight · 0.05 Test USDC (TUSD)**. The browser performs:
  1. `GET /api/x402/insight` -> `402 Payment Required` with a JSON challenge (`accepts[]` with
     price, asset, `payTo`, timeout, single-use `nonce`);
  2. signs a Stellar payment to `payTo` with amount >= price and memo `x402:<nonce>`;
  3. retries with `X-PAYMENT: base64(JSON { x402Version, scheme, network, payload })`;
  4. server verifies the envelope, submits it, records a receipt, returns `200` with the insight
     and `X-PAYMENT-RESPONSE: base64(JSON receipt)`.
- On success the page shows the insight sections, title/subtitle/action, and a **Receipt:** tx
  explorer link; a toast says "x402 payment settled".
- Replaying the same payment/challenge returns **HTTP 409**; unknown/expired nonces and
  wrong destination/asset/amount are rejected.
- Defaults: price `0.05`, `X402_PRICE_STROOPS=500000` (0.05 TUSD at 7 decimals), challenge TTL
  `180` seconds, resource `/api/x402/insight`. `GET /api/x402/offer` exposes the offer;
  `GET /api/x402/receipts` lists receipts.
- **Honest limit:** this is a **402-style Stellar testnet paywall** wire-compatible with the
  x402 v1 HTTP flow using an in-process verifier/submitter — **not** the official Stellar x402 v2
  protocol or a public facilitator. See `DECISIONS.md` D-008.

---

## 14. Judge Mode

**Paths:** Home -> **Judge Mode** card (only when `JUDGE_MODE=1`), menu -> **Judge Mode**, or
`#/judge`.

- Page title **Judge Mode**, subtitle "Real Stellar testnet transactions, verifiable by anyone",
  back arrow, and refresh icon (`aria-label="Refresh demo status"`).
- "What Judge Mode does" card: explains that one click creates the whole OrbitPay story with real
  transactions on Stellar testnet (funding, registration, tip, 3-way split, payment request, x402
  purchase) and that every hash opens on stellar.expert.
- Status badges:
  - **Judge on** / **Judge off** (`JUDGE_MODE`);
  - **Demo on** / **Demo off** (`DEMO_MODE`);
  - **Demo accounts configured** / **Demo accounts missing** (`ALICE_SECRET`, `BOB_SECRET`,
    `CAROL_SECRET` present and parseable);
  - **Seeded <time ago>** when the local store has `meta.seededAt`.
- Counters: **Users, Tips, Splits, Requests, x402, Activity**.
- **Demo accounts (public keys only)**: `@alice`, `@bob`, `@carol` with short public addresses
  linking to stellar.expert; note that secret keys exist only server-side and are never exposed.
- Buttons:
  - **Seed demo transactions** — disabled when `JUDGE_MODE` is off or another action is running;
    shows `Seeding…` while working.
    - Already-seeded store: toast "Demo already seeded — showing its transactions" and an
      **Existing demo transactions** card lists the stored tx links (measured **31 ms** in
      `docs/EVIDENCE.md` §11).
    - Fresh store: submits real testnet transactions (friendbot funding if needed, registrations,
      tip, split shares, request, x402 purchase); toast "Seeded real testnet transactions". This
      is **slow** (multiple real ledger waits; budget tens of seconds to a few minutes depending on
      testnet). **Known defect:** on a clean clone with a fresh store, seeding currently fails with
      `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR`
      parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); the canonical
      seeded demo store works locally.
  - **Reset** — disabled when `DEMO_MODE` is off or another action is running; calls
    `POST /api/demo/reset`, clears the **local JSON store only** (public testnet history remains),
    toast "Demo data cleared".
- Seeded/Existing transactions card: shows the tx count, chat message count, and rows labelled
  Tip, Split share, Request paid, x402 purchase, Registration, Funding (where present) with
  explorer tx links, plus **Refresh status**.
- Footer note: "Testnet assets have no cash value. Reset clears the demo database; the on-chain
  testnet history remains (testnet is public and immutable)."
- If Judge Mode is disabled, the page still shows live demo status and explains seeding is
  unavailable; if Demo Mode is disabled it explains reset is unavailable.
- **Screenshot:** `docs/assets/judge.png` (headless Edge capture, 2026-12-29, 1280x900) shows the
  seeded Judge Mode page with real counts, demo public keys and Seed / Reset controls. Controls are
  also verified in `apps/web/src/pages/Judge.tsx` and the live API responses in `docs/EVIDENCE.md`
  §11.

---

## 15. Settings

**Path:** menu -> **Settings** (`#/settings`).

- **This device**: address, `@username` badge or **Claim @username** link, **Copy address**,
  **Explorer**.
- **Non-custodial** information card.
- Actions list: **Export secret key** (disabled without wallet), **Import secret key**,
  **New wallet**, **Disconnect** (disabled without wallet; danger style).
- Modals:
  - Export: warning panel + **Cancel** / **I understand — show it**, then secret + **Copy secret**.
  - Import: warning if a wallet already exists (importing replaces it), secret textarea, **Cancel**
    / **Import**.
  - New wallet: confirmation that the current key will be gone; **Create new wallet**.
  - Disconnect: explains removal from device; **Disconnect**.
- **Connection**: Network (`Stellar testnet`), Asset (`Test USDC (TUSD) (TUSD)` style label + code),
  Registry (`backend` or `contract`), Version (`1.0.0` by default).
- Footer: "OrbitPay is a demo for the Stellar ecosystem. Testnet assets have no cash value."

---

## 16. Background indexer (server-side)

- No dedicated Mini App screen. The server starts a background indexer on boot
  (`startIndexer` in `apps/server/src/index.ts`) that polls Horizon every **20,000 ms** (from live
  status evidence) for incoming TUSD payments to known wallets, dedupes by tx hash, and records
  activity rows (upgrading placeholders when the real payment is later recorded).
- `GET /api/indexer/status` returns `{running, intervalMs, lastIndexerAt, lastIndexerError,
  indexerCursor, lastResult}`.
- `POST /api/indexer/sync` runs a manual reconciliation and returns `{ok, added, scanned, errors,
  durationMs, status}`. Concurrent background/manual syncs are coalesced per store.
- Verified live in `docs/EVIDENCE.md` §9 (`intervalMs: 20000`, manual sync 200 with `ok:true`).

---

## 17. HTTP API surface

All routes are served by `apps/server` (default `http://127.0.0.1:8787`). Mutating bodies are
validated with zod; rate limiting defaults to **240 requests** per window (health exempt); body
limit is **200 KB**; errors return `{error, code, details?}`. CORS allows only the configured
`PUBLIC_BASE_URL` origin plus `http://localhost:5173`, `http://127.0.0.1:5173`,
`http://localhost:8787` and `http://127.0.0.1:8787` (unknown origins receive no
`Access-Control-Allow-Origin` header); allowed headers include `X-Telegram-Init-Data`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Health, version, network, registry mode, bot mode, Horizon/RPC health |
| GET | `/api/config` | Public web config (network, asset, x402 offer, judge/demo flags, maxSplitParticipants 20) |
| POST | `/api/registry/register` | Register/rename a username (backend or contract mode) |
| GET | `/api/registry/resolve/:username` | Resolve a username to an address |
| GET | `/api/registry/entries` | List registry entries |
| GET | `/api/users/:address` | Look up a registered user by address |
| GET | `/api/wallet/:address` | Wallet snapshot (exists, XLM/TUSD balances) |
| POST | `/api/faucet` | Send demo TUSD from distributor to an address |
| GET | `/api/activity/:address?limit=` | Activity rows for an address (max 100 from UI) |
| POST | `/api/tips` | Record a verified tip transaction |
| GET | `/api/tips?address=&limit=` | List tips |
| GET | `/api/tips/target/:username` | Resolve a tip target |
| POST | `/api/splits` | Create an equal or per-person split |
| GET | `/api/splits?address=&limit=` | List splits |
| GET | `/api/splits/:id` | Split detail + pay info (accepts id or token) |
| POST | `/api/splits/:id/pay` | Record a verified split share payment |
| POST | `/api/requests` | Create a payment request |
| GET | `/api/requests?address=&limit=` | List requests |
| GET | `/api/requests/:token` | Request detail + pay info |
| POST | `/api/requests/:token/pay` | Record a verified request payment (second attempt 409) |
| GET/POST | `/api/x402/insight` | 402-style paywalled insight (402 -> `X-PAYMENT` -> 200 receipt) |
| GET | `/api/x402/offer` | x402 offer metadata |
| GET | `/api/x402/receipts?address=&limit=` | List x402 receipts |
| GET | `/api/demo/status` | Judge/demo flags, seeded state, public demo accounts, counters |
| POST | `/api/demo/seed` | Run Judge Mode seed (403 if `JUDGE_MODE` off); secrets redacted |
| POST | `/api/demo/reset` | Clear local store (403 if `DEMO_MODE` off) |
| GET | `/api/bot/feed` | Bot mode + chat feed |
| POST | `/api/bot/simulate` | Run a Demo Mode chat message (403 if `DEMO_MODE` off or bot token set) |
| GET | `/api/indexer/status` | Indexer status |
| POST | `/api/indexer/sync` | Manual indexer sync |

---

## 18. Configuration defaults (`.env.example` / `env.ts`)

| Group | Variable | Default / behavior |
|---|---|---|
| Network | `NETWORK` | `testnet` |
| | `NETWORK_PASSPHRASE` | `Test SDF Network ; September 2015` |
| | `HORIZON_URL` | `https://horizon-testnet.stellar.org` |
| | `RPC_URL` | `https://soroban-testnet.stellar.org` |
| | `EXPLORER_URL` | `https://stellar.expert/explorer/testnet` |
| Asset | `ASSET_MODE` | `demo` (TUSD, label "Test USDC (TUSD)"); `official` switches label to "USDC (testnet)" and `official: true` |
| | `ASSET_CODE` | `TUSD` (or `deployment.json` value) |
| | `ASSET_ISSUER`, `ASSET_SAC` | Written by `pnpm setup` / read from `deployment.json` |
| Secrets | `ISSUER_SECRET`, `DISTRIBUTOR_SECRET`, `SERVER_SECRET`, `TREASURY_SECRET`, `ALICE_SECRET`, `BOB_SECRET`, `CAROL_SECRET` | Gitignored `.env` only; written by `pnpm setup` |
| Registry | `REGISTRY_MODE` | `backend` in `.env.example`; `pnpm deploy:registry` switches to `contract` |
| | `REGISTRY_CONTRACT_ID` | Written by `pnpm deploy:registry`; original deployment `CBG7LS2...` |
| x402 | `X402_PAY_TO` | Treasury public key (falls back to deployment alice public key) |
| | `X402_PRICE` / `X402_PRICE_STROOPS` / `X402_TTL_SECONDS` | `0.05` / `500000` / `180` |
| Server | `PORT` / `HOST` | `8787` / `127.0.0.1` |
| | `PUBLIC_BASE_URL` | `http://localhost:8787` in `.env.example`; code fallback if unset is `http://localhost:5173` - set it explicitly for links and the CORS allowlist |
| | `APP_VERSION` | `1.0.0` |
| | `DATA_DIR` | `apps/server/data` |
| | `LOG_LEVEL` | `info` |
| | `DEMO_MODE` / `JUDGE_MODE` / `STRICT_TX_VERIFY` | `1` / `1` / `1` |
| | `RATE_LIMIT_MAX` | `240` |
| Telegram | `TELEGRAM_BOT_TOKEN` | Empty -> Demo Mode; set -> grammY long-polling, `/api/bot/simulate` returns 403, and Mini App registration requires a verified `X-Telegram-Init-Data` header (401 otherwise) |
| | `TELEGRAM_BOT_USERNAME` | Used to build Mini App links |
| Seeding | `AUTO_SEED` | `0`; `1` runs `seedDemo()` on server start |

---

## 19. Controls that are disabled, conditional, or dead

| Control / behavior | Condition |
|---|---|
| Menu -> **Judge Mode**, Home **Judge Mode** card | Hidden unless `JUDGE_MODE=1` |
| Judge **Seed demo transactions** | Disabled when `JUDGE_MODE` is off or an action is busy; `POST /api/demo/seed` returns 403 when off |
| Judge **Reset** | Disabled when `DEMO_MODE` is off or busy; `POST /api/demo/reset` returns 403 when off |
| Chat message send / `/api/bot/simulate` | Returns 403 when `DEMO_MODE` is off or `TELEGRAM_BOT_TOKEN` is set; the UI shows an error toast |
| Settings **Export secret key**, **Disconnect** | Disabled when no wallet is on the device |
| Send **Review** / **Confirm & pay** | Disabled until recipient resolves, amount valid, and amount <= balance |
| Tip pay button | Disabled until recipient resolves, amount valid, and not over balance |
| Split **Create split** | Disabled until total valid, at least one other valid participant, no name errors |
| Pay request button | Disabled when balance is insufficient |
| FundCard **Top up** | Present in component code but not reachable in current pages (card only renders while unfunded) |
| Split per-person amounts form | Not in Mini App UI; supported by API/bot only |
| Request cancel | No server endpoint or UI button; only displays a Cancelled badge if data has that status |
| Raw `G…` Send recording | Settles on-chain but `recorded=false`; not in activity |
| Telegram initData authentication | Required and HMAC-verified on registration when `TELEGRAM_BOT_TOKEN` is set (401 `telegram_auth_failed` if missing/invalid); not required in Demo Mode (no token) |
| `pnpm dev` UI on `:5173` | Works via Vite `/api` proxy to `127.0.0.1:8787` (verified 2026-12-29 on an alternate port); `pnpm build && pnpm start` on `:8787` remains the verified judging path |
| Windows GNU `cargo test` (all targets) | Fails at host cdylib link step on this Windows toolchain; `cargo test --lib` passes 11/11 locally; CI runs `cargo test --lib` on `ubuntu-latest` |

---

## 20. Honest limitations and not-done items

- **Testnet only; demo asset.** `TUSD` / "Test USDC (TUSD)" is a repo-issued test token, not
  Circle USDC. No mainnet, no fiat ramp, no custody.
- **Live Telegram bot chat reply not yet witnessed end-to-end.** `@StellarPayOrbitBot` is
  configured on Render and polling; commands and Mini App menu button are registered and
  `/api/bot/simulate` is 403. A real user message and bot reply have not yet been observed; send
  `/start` to `@StellarPayOrbitBot` to confirm. Bot code, handler tests, and tokenless Demo Mode
  chat simulation are present. `TELEGRAM_BOT_TOKEN` is stored only in Render env vars.
- **Hosted public HTTPS demo (verified 2027-01-02):** <https://orbitpay-stellar-demo.onrender.com/>
  on Render Free in its own Hobby workspace (no card). `/api/health` 200 (`botMode: polling`),
  `/` 200 with JS/CSS assets 200, `/api/config` 200 with `publicBaseUrl` set to the Render URL and
  `telegramAuthRequired: true`, `/api/demo/status` `seeded: true`, and `/api/x402/offer` 200.
  Render's free disk is ephemeral and the instance sleeps after 15 minutes idle; `AUTO_SEED=1`
  re-seeds real testnet demo transactions after cold starts, and GitHub Actions keepalive loops in
  `eleven-smg/trustlayer` ping `/api/health` every ~4 minutes (chained 5h45m runs). The earlier
  tunnel URLs are retired. Code commit `3db9e4d` is deployed (deploy `dep-dcsjlh942hec73dks0vg`).
- **Telegram initData HMAC validation is conditional.** It is enforced on `POST
  /api/registry/register` only when `TELEGRAM_BOT_TOKEN` is configured (the hosted Render demo);
  the web client sends `X-Telegram-Init-Data` automatically inside Telegram. Outside Telegram the
  hosted Register page shows a "Registration requires Telegram" notice with a link to the bot and
  the API returns 401 if called directly. In Demo Mode (no bot token) there is no Telegram
  authentication, and no other server endpoint establishes a Telegram user session.
- **Wallet secret is in browser `localStorage`** (unencrypted) for the demo — not production
  custody; no passkey/WebAuthn or encrypted keystore yet.
- **No independent security audit.**
- **x402 is a 402-style Stellar testnet paywall** wire-compatible with the x402 v1 HTTP flow using
  an in-process verifier; not official Stellar x402 v2 and not a public facilitator.
- **Demo video is committed** as `demo-video.mp4` at the repo root (commit `98b1aa6`, 4,332,379
  bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes using Windows SAPI Zira via
  the `demo-video` skill; covers home, Judge Mode seed, chat `/help` + `/balance` + x402 buy, tip
  form, split, request, receive QR, activity filter, register, outro). DoraHacks BUIDL page text
  and live link were updated 2027-01-02 via signed-in Chrome; video upload/edit still pending
  (not confirmed).
- **CI is green; repo is public** (run
  <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, completed success
  2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib` all success; workflow last
  changed in `efff581`; branch `orbit/telegram-stellar-pay-v1` pushed at `d948662`; repo public
  verified `private:false` via GitHub API).
- **DoraHacks BUIDL public page updated 2027-01-02** at <https://dorahacks.io/build/57508>
  (OrbitPay - Telegram Stellar Pay, hackathon Stellar Hacks: Full Orbit): signed-in Chrome
  replaced the old trycloudflare link with the Render URL and updated the description with current
  deployment/bot/transaction evidence; the saved page was verified in the browser. Earlier
  submission ID `63276` is unverified and not visible on the public page. DoraHacks video
  upload/edit pending (not confirmed).
- **Hosted demo is live on Render; live Telegram bot chat reply is still pending.** Hosted URL:
  <https://orbitpay-stellar-demo.onrender.com/> with `@StellarPayOrbitBot` polling
  (`botMode: polling`), 8 commands and Mini App menu button set; a real user `/start` reply has not
  yet been witnessed.
- **Clean-clone fresh seed fails (known defect):** fresh `pnpm seed -- --reset` in a clean clone
  failed with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0`
  (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via
  `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. The
  canonical seeded demo store works locally. Measured **31 ms** figure is only for an
  already-seeded store.
- **JSON file store** (`apps/server/data/*.json`) for demo volume; inspectable and gitignored.
- **Web tests cover the lib layer, not full browser flows** (12/12 across 2 files: router, wallet
  storage, Telegram adapter, API header, registration proofs) and there is **no browser E2E test
  suite**; browser evidence is recorded manually in `docs/EVIDENCE.md` §8 for a subset of pages.

---

## 21. Verification status (2026-12-29)

| Check | Result |
|---|---|
| `pnpm typecheck` | PASS (shared, server, web) |
| `pnpm --filter @orbitpay/server test` | PASS — 12 files, 90/90 tests (includes `telegram-auth.test.ts` 3 tests, `hardening.test.ts` 4 tests) |
| `pnpm --filter @orbitpay/shared test` | PASS — 2 files, 31/31 tests |
| `pnpm --filter @orbitpay/web test` | PASS — 2 files, 12/12 tests (router 3, lib 9) |
| `pnpm --filter @orbitpay/web build` | PASS (Vite 6.4.6, 336 modules; 799.06 kB JS / 220.24 kB gzip; chunk-size warning only) |
| `pnpm --filter @orbitpay/server build` | PASS (`tsc --noEmit`) |
| `pnpm secret-sweep` | PASS — clean (143 tracked files scanned, 7 `.env` secret values, 0 leaks) |
| Vite dev proxy | PASS — Vite dev server on an alternate port proxied `/api/config` to the live API on `:8787` (200 JSON), 2026-12-29 |
| `cargo test --lib --manifest-path contracts/registry/Cargo.toml` | PASS — 11/11 tests on Windows GNU (2026-12-29); plain `cargo test` (all targets) FAILED locally at host-cdylib link step; CI runs `cargo test --lib` on `ubuntu-latest`; earlier 11/11 pass 2026-12-22 recorded in `DECISIONS.md` D-013 |
| `pnpm e2e` | Last recorded live run PASS (`ok: true`, 31,321 ms, `docs/EVIDENCE.md` §10); requires live server + `.env` + testnet; not in CI |
| GitHub Actions CI run | PASS — <https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692> completed success 2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib` all success (`ci.yml` last changed in `efff581`; branch pushed at `d948662`); repo public (verified `private:false` via GitHub API) |
| Fresh-clone verification | Temp clone `C:\Users\Devine\AppData\Local\Temp\opencode\orbitpay-clean2` (2026-12-29): install, typecheck, tests and build passed; fresh `setup-testnet` (new issuer `GBR74NU...`, new SAC `CDTVOG...`, 105.3 s) succeeded; fresh `deploy-registry` succeeded with new contract `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE`, deploy tx `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`, `resolve_name` simulation OK. **Fresh `pnpm seed -- --reset` FAILED** with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. Known clean-clone fresh-seed defect; canonical seeded demo store works locally. Local run reported server 90/90, shared 31/31, web 12/12; Rust 11/11 |
| Demo video | COMMITTED — `demo-video.mp4` at repo root (commit `98b1aa6`; 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes, Windows SAPI Zira); DoraHacks upload/edit pending (not confirmed) |

Related docs: [`README.md`](../README.md), [`JUDGE_GUIDE.md`](../JUDGE_GUIDE.md),
[`docs/EVIDENCE.md`](EVIDENCE.md), [`docs/tour/onboarding.html`](tour/onboarding.html),
[`ROADMAP.md`](../ROADMAP.md), [`docs/GO_LIVE.md`](GO_LIVE.md),
[`docs/VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md), [`docs/SUBMISSION_COPY.md`](SUBMISSION_COPY.md).
