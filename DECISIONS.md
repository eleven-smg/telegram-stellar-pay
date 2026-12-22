# DECISIONS

Every non-obvious call, with date and rationale. Fallbacks are labelled honestly and never
misrepresented in the UI or submission.

| # | Date | Decision | Rationale | Status |
|---|---|---|---|---|
| D-001 | 2026-12-20 | Monorepo with pnpm workspaces: `apps/server` (Fastify), `apps/web` (Vite+React+Tailwind), `packages/shared` (pure TS), `contracts/registry` (Rust). | One repo = one-command setup for judges; Vite is faster/lighter than Next.js for a Mini App SPA served by the same Fastify process. | accepted |
| D-002 | 2026-12-20 | Registry primary = Soroban contract. Backend mirror kept for fast reads; contract remains source of truth for names. If toolchain blocks >45 min, backend registry with identical API ships and Rust source stays tested. | On-chain identity is the differentiator vs a plain database app; mirror keeps UX fast. | accepted |
| D-003 | 2026-12-20 | JSON file store with atomic writes + serialized mutation queue instead of SQLite. | Zero native deps on Windows (better-sqlite3/node-gyp risk), trivially inspectable by judges, plenty fast for demo volume. Interface is store-shaped so SQLite can drop in later. | accepted |
| D-004 | 2026-12-20 | Asset default = `ASSET_MODE=demo`: a Stellar asset `TUSD` issued by a repo-generated demo issuer, wrapped as a SAC. UI labels it **"Test USDC (TUSD)"** everywhere. (Renamed from `USDC`/"Test USDC (demo)" on 2026-12-22 per orchestrator review: the symbol must not impersonate Circle's USDC.) | Official Circle testnet USDC needs a manual faucet step and trustlines we cannot mint; demo asset exercises the identical code path. `ASSET_MODE=official` switches config only. | accepted |
| D-005 | 2026-12-20 | Bot runs in **long-polling** mode (no public webhook). No token → **Demo Mode** with `/api/bot/simulate` + in-app chat panel. | No public host required; judges can see exact bot messages without BotFather. | accepted |
| D-006 | 2026-12-20 | Non-custodial: secret key generated and kept in browser `localStorage`; server never receives it. Export/import with explicit warning. | Requirement + trust story. Server stores public keys only. | accepted |
| D-007 | 2026-12-20 | Registration auth = ed25519 signed challenge `orbitpay:register:<username>:<address>:<ts>` (backend) and `owner.require_auth()` (contract). | Proves wallet ownership without a session system; same keypair for both layers. | accepted |
| D-008 | 2026-12-20 | x402 implementation is wire-compatible (`402` + `X-PAYMENT` base64 JSON + `X-PAYMENT-RESPONSE`) with an **own facilitator/verifier** rather than depending on a public facilitator. | Public facilitator availability is outside our control; the protocol shape stays correct and the receipt is a real testnet tx. | accepted |
| D-009 | 2026-12-20 | Amounts stored as decimal strings, arithmetic in integer stroops (`1e7`). | Avoids float drift in splits (e.g. 10/3). | accepted |
| D-010 | 2026-12-20 | Judge Mode uses a server-side demo keypair to seed real testnet txs (tips, split payments, x402). Seeded entities are marked `source: "seed"`. | Judges must see a populated product instantly; all seeded value is testnet-only. | accepted |
| D-011 | 2026-12-20 | Rate limiting + zod validation on every mutating route; no secrets in logs/responses. | Code-quality criterion; cheap to do properly. | accepted |
| D-012 | 2026-12-20 | The web app also works in a plain browser (no Telegram) with an embedded keypair wallet. | Judges may open the link on desktop; also required for local demo. | accepted |
