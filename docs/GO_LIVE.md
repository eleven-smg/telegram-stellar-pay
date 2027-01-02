# OrbitPay — Go-Live Runbook (Stellar testnet)

This runbook covers taking OrbitPay from a local checkout to a **public HTTPS demo with a live
Telegram bot** on **Stellar testnet**. It is written for a human operator. A public HTTPS demo is
now live on Render Free: <https://orbitpay-stellar-demo.onrender.com/> (verified 2027-01-02:
`/api/health` 200 with `botMode: polling`, Mini App + assets 200, `/api/config` 200 with Render
`publicBaseUrl` and `telegramAuthRequired: true`, `/api/demo/status` `seeded: true`,
`/api/x402/offer` 200). It runs the **live Telegram bot** `@StellarPayOrbitBot` in long-polling
mode (hidden `TELEGRAM_BOT_TOKEN` Render env var; 8 commands registered; Mini App menu button set;
no webhook) with `AUTO_SEED=1`, `HOST=0.0.0.0`, `REGISTRY_MODE=backend`; Render's free disk is
ephemeral and the service sleeps after 15 minutes idle, with GitHub Actions keepalive loops in
`eleven-smg/trustlayer` pinging `/api/health` every ~4 minutes (chained 5h45m runs). **Remaining
human-only step:** send `/start` to `@StellarPayOrbitBot` in Telegram and confirm the reply (a
real user message/reply has not yet been witnessed). The token is never committed. The steps
below remain the provider-neutral runbook; for the existing Render service, update env vars and
redeploy instead of re-hosting.

> **Testnet only.** The demo asset is **"Test USDC (TUSD)"** (symbol `TUSD`), a repo-issued test
> token with no cash value, **not** Circle USDC. Do not put real funds or mainnet keys into this
> deployment.
>
> **Known limitations before going public:** Telegram initData HMAC validation is enforced on
> Mini App registration only when `TELEGRAM_BOT_TOKEN` is set (the live-bot mode below); Demo
> Mode without a token has no Telegram authentication. The wallet secret is stored in browser
> `localStorage` for the demo; there is no independent security audit; the x402 endpoint is a
> 402-style Stellar testnet paywall, not official Stellar x402 v2. Run this as a testnet demo,
> not a custodial or production wallet.

---

## 1. What you need

- A machine or host with:
  - **Node.js >= 22.11** (verified locally on v24.18.0);
  - **pnpm 11.15.0**;
  - **Stellar CLI** (verified with 30.1.0) if you will run `pnpm setup` or `pnpm deploy:registry`;
  - outbound HTTPS access to Stellar testnet (`horizon-testnet.stellar.org`,
    `soroban-testnet.stellar.org`, friendbot) and to `api.telegram.org`;
  - a public **HTTPS** hostname (Telegram Mini Apps require HTTPS);
  - a persistent disk/directory for the JSON store and `.env`.
- A Telegram account and access to **@BotFather**.
- This repository (branch `orbit/telegram-stellar-pay-v1`):
  <https://github.com/eleven-smg/telegram-stellar-pay>.

---

## 2. Decide the deployment shape

| Decision | Recommended for a public testnet demo | Why |
|---|---|---|
| `JUDGE_MODE` | `0` on a public instance | With `JUDGE_MODE=1`, anyone can trigger `POST /api/demo/seed`, which submits real testnet transactions from the server's demo keys. Keep `1` only for a private judging instance. |
| `DEMO_MODE` | `0` on a public instance | With `DEMO_MODE=1`, anyone can call `POST /api/demo/reset`, which clears the local JSON store. Keep `1` only for a private judging instance. |
| `TELEGRAM_BOT_TOKEN` | Set from @BotFather | Enables the live grammY long-polling bot and disables `/api/bot/simulate` (returns 403). |
| `HOST` / `PORT` | `0.0.0.0` / provider's port (or `8787` behind a reverse proxy) | The default `127.0.0.1:8787` only listens locally. |
| `DATA_DIR` | A persistent directory outside the repo (e.g. `/var/lib/orbitpay/data`) | The JSON store must survive restarts/deploys. Default is `apps/server/data`. |
| `PUBLIC_BASE_URL` | Your HTTPS origin, e.g. `https://pay.example.com` | Used to build Mini App / share links and to allow your web origin in the server CORS allowlist. No hosted URL is invented here. |
| `REGISTRY_MODE` | `contract` if you deployed a registry contract; `backend` otherwise | Contract mode needs `SERVER_SECRET` (fee sponsor) and `REGISTRY_CONTRACT_ID`. |
| `ASSET_MODE` | `demo` (TUSD) | Official Circle testnet USDC (`ASSET_MODE=official`) is **not verified** by this repo (see §8). |

If you are running a **private judge/demo instance**, you may keep `JUDGE_MODE=1` and
`DEMO_MODE=1` so the Judge Mode seed/reset buttons work. Do not expose those to untrusted users.

---

## 3. Prepare the app and testnet accounts

On the host (or locally before uploading the prepared files — but **never commit `.env` or
`deployment.json` secrets**; `.env` is gitignored, `deployment.json` contains public keys/txs
only):

```bash
git clone https://github.com/eleven-smg/telegram-stellar-pay.git
cd telegram-stellar-pay
git checkout orbit/telegram-stellar-pay-v1
pnpm install --frozen-lockfile
```

### Option A — Fresh testnet accounts on this host (recommended for a new deployment)

```bash
pnpm setup            # generates keys into .env, friendbot, issues TUSD, deploys TUSD SAC,
                      # adds trustlines, writes deployment.json (idempotent)
pnpm deploy:registry  # optional but recommended: build wasm, deploy a registry contract,
                      # verify resolve_name, write REGISTRY_CONTRACT_ID and REGISTRY_MODE=contract
```

`pnpm setup` writes secret values only to the gitignored `.env`. Back that file up securely on the
host; losing it loses the demo issuer/distributor/server keys. `deployment.json` is public info
(public keys and tx hashes).

### Option B — Reuse an existing `.env` / `deployment.json`

Copy the existing `.env` and `deployment.json` to the host over a secure channel, with file
permissions restricted to the service user (e.g. `chmod 600 .env`). If the deployment used
contract mode, keep `REGISTRY_MODE=contract` and `REGISTRY_CONTRACT_ID`; otherwise use
`backend`.

### Seed the demo (optional)

```bash
pnpm seed -- --reset
```

This submits real testnet transactions from the demo accounts (registration, tip, split,
request, x402). It is **slow** (multiple real ledger waits). If you do not seed now, you can click
**Seed demo transactions** in Judge Mode later (only if `JUDGE_MODE=1`), or set `AUTO_SEED=1` to
run the seed at server startup (hosted demo convenience; only when `JUDGE_MODE`/demo keys are
configured).

> **Known clean-clone fresh-seed defect:** fresh `pnpm seed -- --reset` in a clean clone FAILED
> with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR`
> parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve`
> swallows the same error and returns null. The canonical seeded demo store works locally.
> Fixing needs an SDK upgrade (out of scope for this round). Budget time for this before relying
> on a fresh seed on a new host.

---

## 4. Configure `.env` for the public host

Edit `.env` (never commit it). Minimal public-demo changes from `.env.example`:

```dotenv
# Network (testnet only)
NETWORK=testnet

# Server binding
PORT=8787
HOST=0.0.0.0
PUBLIC_BASE_URL=https://pay.example.com   # replace with your real HTTPS origin
DATA_DIR=/var/lib/orbitpay/data           # persistent directory writable by the service user

# Public-instance safety: turn off reset/seed endpoints for untrusted visitors
DEMO_MODE=0
JUDGE_MODE=0
STRICT_TX_VERIFY=1
RATE_LIMIT_MAX=240

# Telegram bot (from @BotFather — see §5)
TELEGRAM_BOT_TOKEN=<token from BotFather>
TELEGRAM_BOT_USERNAME=<bot username without @>

# Optional: auto-seed on boot (only if you want a seeded demo store and judge mode is on)
AUTO_SEED=0
```

Keep all other values (`ASSET_MODE=demo`, `ASSET_CODE=TUSD`, `ASSET_ISSUER`, `ASSET_SAC`,
`REGISTRY_MODE`, `REGISTRY_CONTRACT_ID`, `X402_*`, and the `*_SECRET` keys) as written by
`pnpm setup` / `pnpm deploy:registry`.

> `PUBLIC_BASE_URL` matters: it is used in bot buttons, share links, the x402 offer URL, and the
> server's CORS allowlist (only this origin plus localhost dev origins are allowed). If it is left
> unset, the code fallback is `http://localhost:5173`, which will produce broken links on a public
> host.

Build and start:

```bash
pnpm build
pnpm start
```

`pnpm start` runs `tsx apps/server/src/index.ts` and serves both the API and the built Mini App
(`apps/web/dist`) on the configured `HOST:PORT`. The server starts the background indexer; if
`TELEGRAM_BOT_TOKEN` is set it also starts grammY long-polling (no webhook/ingress route is
required).

### Keep it running (template — verify on your host)

The repo has no bundled service manager or Dockerfile. Common approaches:

- **systemd** on a Linux VPS: create a unit that runs `pnpm start` as a non-root user with
  `WorkingDirectory` = repo root, `Restart=always`, and the environment loaded from `.env`
  (the app loads `.env` itself via dotenv). Example skeleton (not verified in this repo):

  ```ini
  [Unit]
  Description=OrbitPay testnet demo
  After=network-online.target

  [Service]
  Type=simple
  User=orbitpay
  WorkingDirectory=/opt/telegram-pay
  ExecStart=/usr/bin/env pnpm start
  Restart=always
  RestartSec=5

  [Install]
  WantedBy=multi-user.target
  ```

- **PaaS/container hosts** (e.g. Fly.io, Render, Railway, a VPS with a process manager): use the
  provider's Node 22+ runtime, set the same environment variables, run `pnpm install
  --frozen-lockfile && pnpm build && pnpm start`, mount a persistent volume at `DATA_DIR`, and
  expose the HTTP port. These are generic options; no provider-specific config exists in this
  repo and none was tested.

---

## 5. Create the Telegram bot with @BotFather

These are the human-only steps. Nothing here is automated in the repository.

1. Open Telegram and start a chat with **@BotFather** (verified account).
2. Send `/newbot`, choose a display name and a username ending in `bot` (e.g.
   `your_orbitpay_bot`). BotFather returns a **token** — keep it secret.
3. Put the token in `.env` as `TELEGRAM_BOT_TOKEN=...` and the username (without `@`) as
   `TELEGRAM_BOT_USERNAME=...`.
4. Restart the server (`pnpm start`). Check the logs for "Telegram bot started in long-polling
   mode (no webhook required)" and verify `GET /api/bot/feed` reports `"mode":"polling"`.
5. Register the Mini App URL with BotFather so users can open it from the bot:
   - Send `/newapp` to BotFather, select your bot, and provide the HTTPS URL
     (`PUBLIC_BASE_URL`) and a title/short description; **or**
   - Use the Bot API `setChatMenuButton` / menu-button configuration with the same HTTPS URL.
   The bot's inline buttons already open `PUBLIC_BASE_URL/#/...` routes, so the Mini App must be
   reachable at that origin.
6. Optional: send `/setcommands` to BotFather and paste the command list (`start`, `help`,
   `wallet`, `balance`, `register`, `tip`, `split`, `pay`). The server also attempts to register
   commands on startup via `announceBotCommands` (errors are logged as warnings).
7. In Telegram, send `/start` to your bot. It should reply with the welcome message and buttons
   **Open OrbitPay** / **Claim your @username**. Tapping **Open OrbitPay** should open the Mini App
   at your HTTPS host.

> Long polling means no public webhook URL is needed, but the server must be able to reach
> `api.telegram.org` outbound. Only one process may poll a given bot token at a time.

---

## 6. Put HTTPS in front of the server

Telegram requires HTTPS for Mini Apps. Use your host's TLS termination or a reverse proxy (Caddy,
Nginx, Traefik, or the platform's built-in TLS) forwarding to `127.0.0.1:8787` (or your configured
port). Example Nginx location block (template, not verified here):

```nginx
location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Set `PUBLIC_BASE_URL=https://<your-host>` (no trailing slash needed; the server strips one). Do not
expose the `.env` file or `DATA_DIR` over HTTP. Restrict firewall ingress to 80/443 (and SSH for
administration); the Node process can stay bound to localhost behind the proxy, or `0.0.0.0` if
the platform requires it.

---

## 7. Verify the live deployment

Run these checks after starting (replace `https://pay.example.com` with your origin):

```bash
curl -s https://pay.example.com/api/health
curl -s https://pay.example.com/api/config
curl -s https://pay.example.com/api/bot/feed | head -c 400
```

Expected observations:

- `/api/health` returns `ok: true` (when Horizon/RPC are reachable), `network: "testnet"`,
  `registryMode`, `demoMode`, `botMode: "polling"` (when a token is configured), and chain health.
- `/api/config` returns the asset label **"Test USDC (TUSD)"**, `asset.code: "TUSD"`,
  `judgeMode: false`, `demoMode: false` (if you disabled them), and your `publicBaseUrl`.
- `/api/bot/feed` returns `mode: "polling"` when the token is configured.
- Open `https://pay.example.com` in a browser: the Mini App loads, header shows `Stellar testnet`
  and `Test USDC (TUSD)` badges.
- In Telegram: `/start` gets a reply; **Open OrbitPay** opens the Mini App; `/help` lists commands.
- Create a wallet in the Mini App, **Get test funds**, **Claim @username**, send a small tip to a
  registered demo account (e.g. `@bob` if seeded), open the tx link on stellar.expert, and confirm
  `successful: true`, memo, asset `TUSD`, amount.
- Check the Activity tab shows the tip, and the server logs show no errors.
- In live bot mode (`TELEGRAM_BOT_TOKEN` set), Mini App registration requires the Telegram-signed
  `X-Telegram-Init-Data` header (verified server-side with HMAC-SHA256, 24 h max age). Opening the
  Mini App from Telegram supplies it automatically; a plain desktop browser registration returns
  `401 telegram_auth_failed` — that is expected in live mode.
- If `JUDGE_MODE=1` on a private instance, open `#/judge`, click **Seed demo transactions**, and
  verify the returned tx links on stellar.expert.

Also confirm:

- `pnpm secret-sweep` is clean before pushing any changes.
- `apps/server/data` (or `DATA_DIR`) is on persistent storage and backed up.
- No secrets appear in logs or API responses (Judge Mode already redacts account secrets).

---

## 8. Optional: official testnet USDC (not verified)

The code has `ASSET_MODE=official` (label "USDC (testnet)", `official: true`), but this repo has
**not** verified a Circle testnet USDC run. To attempt it you would need to:

1. Obtain Circle testnet USDC from Circle's faucet for your accounts;
2. Set `ASSET_MODE=official`, `ASSET_CODE=USDC`, and the correct `ASSET_ISSUER` / `ASSET_SAC`
   (the setup script's TUSD flow does not issue or fund official USDC);
3. Add trustlines and fund the distributor/treasury/demo accounts with official testnet USDC;
4. Re-run the verification steps in §7.

Do not present an official-USDC run as verified until you have recorded the real tx hashes. The
default and documented deployment is the demo asset **TUSD**.

---

## 9. Security and operations checklist

- [ ] `.env` is gitignored, owned by the service user, mode `600`, and never served over HTTP.
- [ ] `DEMO_MODE=0` and `JUDGE_MODE=0` on any public instance (or restrict access to the host).
- [ ] `STRICT_TX_VERIFY=1` (the server verifies submitted transactions on Horizon before recording).
- [ ] HTTPS only; HTTP redirects to HTTPS.
- [ ] `DATA_DIR` persistent and backed up (copy the JSON store regularly; test a restore).
- [ ] Logs monitored; no secret values in logs/responses.
- [ ] Only one bot poller process per token.
- [ ] `TELEGRAM_BOT_TOKEN` is set so Mini App registration enforces Telegram initData HMAC
  validation (the header is attached automatically inside Telegram); do not run a public instance
  in tokenless Demo Mode where registration accepts client-supplied Telegram ids.
- [ ] `PUBLIC_BASE_URL` is set to the exact HTTPS origin so links and the CORS allowlist are correct.
- [ ] Understand the remaining known gaps: wallet secret in browser `localStorage` (demo only),
  **no security audit**, 402-style x402 not official v2, testnet only, TUSD is not Circle USDC.
- [ ] Do not put real funds, mainnet keys, or production secrets into this deployment.

---

## 10. Updating and rollback

### Update

```bash
git fetch origin
git checkout orbit/telegram-stellar-pay-v1
git pull --ff-only
pnpm install --frozen-lockfile
pnpm build
# restart the service (systemd: sudo systemctl restart orbitpay; or your platform's restart)
```

Restarting does not clear `DATA_DIR`; the store and indexer cursor persist.

### Rollback

1. Stop the service.
2. Check out the previous known-good commit and rebuild (`pnpm install --frozen-lockfile && pnpm build`).
3. Restore the backed-up `DATA_DIR` JSON store if the newer version changed data.
4. Restart and verify `/api/health` and the Mini App.

### Clearing demo data

On a private instance with `DEMO_MODE=1`, Judge Mode **Reset** (or `POST /api/demo/reset`) clears
the **local** JSON store only; public Stellar testnet history is immutable and remains. On a public
instance with `DEMO_MODE=0` the endpoint returns 403 — stop the service and clear/restore `DATA_DIR`
manually if needed.

---

## 11. What is still human-only after go-live

- Hosted public HTTPS demo is live on Render Free at <https://orbitpay-stellar-demo.onrender.com/>
  (verified 2027-01-02, `botMode: polling`, `telegramAuthRequired: true`). `@StellarPayOrbitBot`
  token is set only as a hidden Render env var; Telegram shows 8 commands and the Mini App menu
  button, webhook empty. A real Telegram user message/reply is still pending: send `/start` to
  `@StellarPayOrbitBot` to confirm.
- Optional post-v1 hardening: passkey/encrypted key storage, official x402 v2 alignment, real
  USDC support, security audit (`ROADMAP.md` Phase 6). Server-side Telegram initData HMAC
  validation for registration is already implemented for bot-token mode (see `ROADMAP.md` 2.9 /
  6.1); it was verified by unit/API tests, not against a live Telegram client in this repo.
- Known clean-clone fresh-seed defect: fresh `pnpm seed -- --reset` in a clean clone failed with
  `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` (`SorobanDataBuilder.fromXDR`
  parsing protocol-23 `SorobanTransactionData` via `rpc.simulateTransaction`); `registryResolve`
  swallows the same error and returns null. Canonical seeded demo store works locally.

Already done (recorded 2026-12-29): repo is public (verified `private:false` via GitHub API) and
branch `orbit/telegram-stellar-pay-v1` is pushed to `origin` at `d948662` with green CI
(<https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692>, completed success
2026-12-29T14:36:02Z: JS Node 22, JS Node 24, Rust `cargo test --lib`); demo video committed as
`demo-video.mp4` at repo root (commit `98b1aa6`; 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC,
137.661 s, 17 scenes, Windows SAPI Zira); DoraHacks video upload/edit pending (not confirmed).
Public DoraHacks BUIDL page <https://dorahacks.io/build/57508> was updated 2027-01-02 via the
signed-in Chrome session (Render URL, bot polling status, current transaction evidence; old
trycloudflare link removed). Video upload/edit remains unconfirmed; earlier submission ID `63276`
is unverified/not visible on the public page.
