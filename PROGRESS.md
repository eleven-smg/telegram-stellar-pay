# PROGRESS

Reverse-chronological log. One entry per completed task (Definition of Done).

## 2026-12-20 — Phase 0 (P0-T1) ✅
- Repo created at `C:\Users\Devine\full-orbit\telegram-pay`, git initialised.
- Wrote `MAP.md` (north star, users, architecture, data model, registry interface, primitives, demo
  script, scope lock, risks, Definition of Done).
- Wrote `QUEUE.json` (18 tasks across P0–P8), `STATE.json`, `DECISIONS.md`, `BACKLOG.md`,
  `SUBMISSION.md`, `PROGRESS.md`.
- **Scope frozen.** New ideas go to `BACKLOG.md` only.
- Environment probe: Node 24.18, pnpm 11.15, stellar CLI 30.1.0, Horizon testnet reachable (200),
  friendbot reachable (400 without address = expected), Rust toolchain syncing in background.

## 2026-12-22 — Phase 1 complete (P1-T1, P1-T2, P1-T3) + P2-T1 shared core verified ✅
- **P1-T1 done.** Monorepo skeleton committed (`1f4d7ec`) and finished (`e593c33`): pnpm workspace,
  Fastify server (config/store/routes/bot/x402/seed/indexer), shared package (money/split/validate/
  crypto/format/links/types + 31 tests), Vite React web shell (lib layer: api/wallet/stellar/flows/
  router/telegram/register + vite config). Server typecheck clean; `pnpm --filter @orbitpay/server
  test` 25/25 green (registry backend+contract modes, wallet, faucet, health, config).
- **Demo asset renamed** USDC -> **TUSD**, label **"Test USDC (TUSD)"** everywhere (env/seed/docs/
  DECISIONS D-004) so nothing implies official Circle USDC.
- **P1-T2 done.** `scripts/setup-testnet.ts` (idempotent): generated issuer/distributor/server/
  treasury/alice/bob/carol keypairs into gitignored .env, friendbot-funded all, issued 1,000,000
  TUSD from the issuer (tx afbbfe02...), deployed the TUSD SAC via stellar CLI
  (CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72, tx e9f8aa48...), trustlines + 500 TUSD
  to each demo user, treasury trustline for x402. Wrote deployment.json + .env.
- **P1-T3 done.** Registry contract tests fixed (11/11 green; try_* Result shape, extern crate std
  for host tests). Windows host-cdylib MinGW "export ordinal too large" bug documented (D-013);
  wasm builds with `stellar contract build` (wasm32v1-none, 8,562 bytes, sha256 3f24ce96...).
  `scripts/deploy-registry.ts` deployed it: contract
  **CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75**, deploy tx
  **57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc**, upload tx 2dfdd361...,
  resolve_name simulation verified post-deploy.
- **Real end-to-end seed (P3/P5 proof).** `scripts/seed-demo.ts` ran the server seedDemo() against
  testnet: on-chain registrations for @alice/@bob/@carol (sponsored txs dc087ee1/274e6b1a/9f887e1c/
  850002dc; contract stats registrations=4 incl. one debug name), tip fb8a04b6..., split shares
  d60b629b... + d290aacb..., request 8f435daf..., x402 purchase d91ddfed.... All hashes + balances
  recorded in **docs/EVIDENCE.md**; SUBMISSION.md checklist updated truthfully.
- Fixed along the way: RPC getTransaction "Bad union switch" -> poll Horizon instead (stellar.ts,
  D-014); txBadSeq retry with fresh sequence; submitXdr transient retry; seed idempotency via
  on-chain resolve_name check; root tsconfig.json so tsx scripts resolve @shared/*.
- **P2-T1 verified done:** 31/31 shared tests green (money/split/validate rounding + edge cases).
