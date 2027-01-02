# MAP — OrbitPay (Telegram Stellar Pay)

> North star: **Send, split, tip and get paid in stablecoins without leaving Telegram.**

Hackathon: **Stellar Hacks: Full Orbit** — deadline **2026-12-29 20:00 UTC**.
Tracks targeted: **Telegram Stellar Pay** (primary), x402 / agent payments (secondary proof point).

---

## 1. Users & jobs

| User | Job to be done | Today's pain |
|---|---|---|
| **Telegram group member** (roommates, trip crew, friends) | Settle a shared bill in 2 taps | Wallet addresses, app switching, 7-day bank transfers |
| **Creator / community admin** | Tip a helpful member, collect for a gift | Copy-pasting addresses, no receipts, no "who paid" tracking |
| **Telegram-native crypto user** | Hold + send USDC from chat | TON-only mental model; Stellar wallets are desktop/browser-first |
| **AI agent / bot developer** | Pay per API call from chat | No chat-native x402 flow on Stellar |

**Wedge:** Telegram is a 1B-user distribution channel where money already moves socially (TON proved it).
Stellar has the rails (USDC/EURC, sub-cent fees, smart accounts, anchors, x402) but **no flagship
Telegram-native payment experience**. OrbitPay is that experience: a Mini App wallet + bot that turns
`@username` into a payable identity.

## 2. Product surface

1. **Telegram Mini App (mobile-first SPA)** — wallet home, send to `@username`, receive (address/QR),
   activity feed with tx hashes, username registration, split pages, payment-request pages, Judge Mode.
2. **Telegram bot** (grammY, long polling — no public webhook needed):
   `/start`, `/wallet`, `/balance`, `/tip @user 1`, `/split 30 40 30 @a @b @c`, `/split 30 @a @b`,
   `/pay 12.5 "pizza"`, `/register @name`, `/help`. Inline buttons open the Mini App on the right screen.
3. **Username registry** — Soroban contract on testnet (hash(tg id) + `@username` → Stellar address),
   wallet-signed writes, public reads, events. Backend mirror for fast lookups/indexing.
4. **x402 agent payment demo** — `GET /api/x402/insight` returns HTTP 402 with an x402-style
   `accepts` payload; paying it with a signed Stellar USDC transfer returns the insight plus an
   `X-PAYMENT-RESPONSE` receipt that shows up in the Mini App activity feed.
5. **Judge Mode** — one click seeds `@alice @bob @carol`, funded wallets, a tip, a completed 3-way
   split and an x402 receipt, so judges can see the whole story in 60 seconds without a bot token.

## 3. Architecture

```
                       ┌──────────────────────────────────────────────┐
  Telegram client      │  Telegram Bot API (long polling, grammY)     │
  ┌───────────────┐    │  /tip /split /pay /balance /register        │
  │  Bot chat     │◄───┤  inline buttons ──► t.me/<bot>?startapp=…   │
  └───────┬───────┘    └───────────────┬──────────────────────────────┘
          │ Mini App (WebApp SDK)      │ HTTPS JSON
  ┌───────▼────────────────┐   ┌───────▼───────────────────────────────┐
  │ apps/web  Vite+React   │──►│ apps/server  Fastify                  │
  │ · keypair in localStorage│  │ · REST API (users, tips, splits,     │
  │ · signs tx client-side  │  │   requests, activity, x402, demo)    │
  │ · @stellar/stellar-sdk  │  │ · bot handlers (shared with tests)   │
  └───────┬────────────────┘   │ · JSON store (atomic writes)         │
          │                    │ · indexer (Horizon payments → feed)  │
          │ Horizon / RPC      │ · x402 verifier + facilitator        │
          ▼                    └───────┬───────────────────────────────┘
  ┌──────────────────────────┐         │
  │ Stellar Testnet          │◄────────┘
  │ · USDC SAC (demo asset)  │
  │ · OrbitRegistry (Soroban)│
  │ · Horizon + Soroban RPC  │
  └──────────────────────────┘
```

**Non-custodial:** the Stellar secret key is generated in the browser and never leaves it (except an
explicit export/import the user triggers). The server stores public keys, usernames, split state and
tx hashes only. Every balance-moving action is signed client-side.

**Demo Mode:** with no `TELEGRAM_BOT_TOKEN`, the server exposes a simulated chat feed
(`/api/bot/simulate`) and the web app renders a Telegram-like chat panel next to the wallet, so the
exact bot messages and flows are visible without any human-only BotFather step.

## 4. Data model (server JSON store, collections)

```ts
User       { id, tgHash?, tgId?, username?, address, createdAt, source: 'bot'|'miniapp'|'seed' }
Tip        { id, from, to, amount, asset, memo?, txHash, createdAt }
Split      { id, creator, memo?, total, asset, mode:'amounts'|'equal',
             participants:[{ username, address?, amount, status:'pending'|'paid', txHash?, paidAt? }],
             createdAt, status:'open'|'settled' }
Request    { id, token, creator, amount, asset, memo?, status:'open'|'paid', paidBy?, txHash?, createdAt }
Activity   { id, address, kind:'tip'|'split'|'request'|'x402'|'receive'|'send', direction:'in'|'out',
             counterparty?, amount, asset, txHash, memo?, createdAt }
X402Receipt{ id, resource, payer, payTo, amount, asset, txHash, createdAt, nonce }
```

IDs are ULIDs-ish (time-sortable). Amounts stored as **string decimal** (7-dp stroop precision) to avoid
float drift; all arithmetic in `packages/shared/money.ts` on integer stroops.

## 5. Registry contract interface (Soroban, `contracts/registry`)

```rust
fn register(env, owner: Address, tg_hash: BytesN<32>, username: String)   // owner.require_auth()
fn update_username(env, owner: Address, username: String)
fn resolve_tg(env, tg_hash: BytesN<32>) -> Option<Address>
fn resolve_name(env, username: String) -> Option<Address>               // input lowercased by caller
fn profile(env, owner: Address) -> Option<Profile>                      // { tg_hash, username }
fn count(env) -> u32
```

Events: `("registry", "register") -> (tg_hash, username, owner)`, `("registry","update")`.
Storage: `DataKey::Tg(BytesN<32>)`, `DataKey::Name(String)`, `DataKey::Profile(Address)`; TTL extended
on write. Username rules: 3–20 chars, `[a-z0-9_]`, unique, one name per address (rename frees old key).

**Auth model:** the registry only trusts `owner.require_auth()`. The Mini App builds a Soroban
invocation of `register` and signs it with the user's keypair. Backend mirror is written only after the
contract call succeeds (contract id + tx hash recorded), or by the backend's own registry key in Demo
Mode with an explicit `source: "demo"` marker.

## 6. Stellar primitives used

- **Assets:** `ASSET_MODE=demo` (default) → `USDC:GD…` issued by a repo-generated demo issuer, wrapped as
  a Stellar Asset Contract so it moves with the same code path as real USDC. `ASSET_MODE=official` →
  Circle testnet USDC issuer, requires trustline + Circle faucet (documented, human step). UI always
  labels the demo asset **“Test USDC (TUSD)”**; never “official USDC”.
- **Payments:** classic `Payment` ops (0.00001 XLM fee) for wallet sends, tips, split shares.
- **Soroban:** registry contract; contract events indexed into the backend for the activity feed.
- **x402:** HTTP 402 + `X-PAYMENT` (base64 JSON, `scheme:"exact"`, `network:"stellar-testnet"`) +
  `X-PAYMENT-RESPONSE` receipt. Own facilitator (verify envelope → submit → confirm).
- **Fee sponsoring:** out of scope for v1.0 (BACKLOG) — every demo account is friendbot-funded.

## 7. Demo script (≤3 min, also in SUBMISSION.md)

1. `/start` in bot → Mini App opens on wallet home, "Test USDC (TUSD)" balance visible.
2. Register `@alice` (wallet-signed) → registry tx hash on screen, contract link.
3. `/tip @bob 1.5` → receipt card in chat + activity feed with tx hash.
4. `/split 30 40 30 @bob @carol` → split page: bob paid, carol owes 30, one-tap pay.
5. Agent buys the x402 "premium insight" → 402 challenge → signed payment → receipt in feed.
6. Judge Mode: reset + seed, show all receipts and the contract on stellar.expert.

## 8. Scope lock (v1.0)

**In:** the 7 items in the brief, testnet only, demo asset fallback, Judge Mode, CI, docs, video script.
**Out (BACKLOG.md):** mainnet, fiat ramps, custody, inline-mode tips, subscriptions/allowance cards,
passkey smart accounts, MCP tool server, production moderation, native apps.

## 9. Risks & fallbacks

| Risk | Mitigation / pre-approved fallback |
|---|---|
| Soroban toolchain too slow | Backend registry with identical API, keep tested Rust source, document honestly (DECISIONS D-002) |
| Bot token / live chat | Resolved 2027-01-02: `@StellarPayOrbitBot` token set as hidden Render env var, long-polling active (`botMode: polling`), 8 commands + Mini App menu button verified; real user `/start` reply still pending; tokenless Demo Mode covers local judging |
| Official USDC unobtainable | Clearly-labeled demo USDC SAC + faucet script; `ASSET_MODE` switch |
| No HTTPS host credential | Local run + `JUDGE_GUIDE.md`; hosting listed as human follow-up |
| Native module build issues on Windows | `node:sqlite` avoided; JSON store with atomic writes (no native deps) |
| Testnet resets / RPC flakiness | Idempotent seed script, retries with backoff, cached reads |

## 10. Definition of Done (v1.0)

- [ ] `pnpm install && pnpm setup && pnpm dev` works from a clean clone (documented, tested on Windows).
- [ ] Registry contract deployed to testnet with contract id + deploy/register tx hashes in README.
- [ ] All tests green: contract unit tests, shared money/split tests, server API tests, bot handler tests with mocked Telegram API.
- [ ] CI workflow runs typecheck + tests on push.
- [ ] Mini App: wallet, send, receive, tip, split, request, register, activity, Judge Mode — all wired to real testnet txs.
- [ ] x402 endpoint returns a real 402 challenge and accepts a real testnet payment.
- [ ] README (architecture, 5-min judge walkthrough, limitations, roadmap, go-live-with-a-real-bot), JUDGE_GUIDE, SUBMISSION, demo video script.
- [ ] No secret keys, tokens or `.env` files committed.
