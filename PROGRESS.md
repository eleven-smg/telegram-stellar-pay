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

## 2026-12-22 — Phase 3 complete (P3-T1..T4) + Phase 4 web app built (P4-T1 done) ✅
- **Server route tests: 73/73 green** (`pnpm --filter @orbitpay/server test`), typecheck clean:
  - `registry.test.ts` (25): backend + contract registration modes, signature/timestamp/replay
    guards, strict schema, resolve fallback to contract, wallet, faucet, health/config secret sweep.
  - `payments.test.ts` (13): tip verify/fan-out/replay/404/strict-off; equal split math (10/10/10,
    4/3/3 remainder), share-by-share settle, wrong-payer 403, request pay-once + self-pay guard.
  - `x402.test.ts` (8): 402 challenge shape, signed-envelope success + `X-PAYMENT-RESPONSE` receipt,
    nonce replay/unknown/expired, wrong destination/asset/amount, malformed header, receipts feed.
  - `bot.test.ts` (12): /start /help /wallet /tip /split /pay /balance, self-tip guard, unregistered
    recipient, unknown command, no `undefined`/`NaN` in replies, Demo Mode simulate + feed + 403.
  - `store.test.ts` (7) + `demo.test.ts` (6): JSON store persistence/corruption-backup/serialized
    mutations, demo status/seed guards/reset, indexer dedupe (incoming once, outgoing ignored).
- **Split semantics fixed:** in equal mode the creator's own share is *kept* (marked paid at
  creation, no self-payment tx) so the split can actually settle; the other participants pay real
  testnet txs. Seed chat message corrected to match ("@bob + @carol paid 10 each · @alice kept her
  share"). Tests pin the new behaviour.
- **P4 web app built** (sub-agent + review): Tailwind 4 Mini App shell — Telegram theme adapter,
  hash router, non-custodial wallet context (localStorage keypair), 12 pages (Home, Send, Receive,
  Activity, Register, Tip, Split, Pay/Request, Chat+demo panel+x402 buyer, Judge, Settings), shared
  UI kit, QR receive, explorer links everywhere. `pnpm --filter @orbitpay/web typecheck` + `build`
  green (dist ~800 kB js / 31 kB css). **Runtime browser verification pending (next step).**
- Server verified live on :8787 against the real seeded store: /api/health ok, indexer added 13 real
  incoming payments, alice's activity feed shows the real x402/request/split tx hashes.


## 2026-12-25 ~00:45 UTC ? ORCHESTRATOR CORRECTION (P4-T2/T3/T4 not verified ? back to 10/20, 50%)

- Turn #99/#100 (23:58?00:28Z) marked P4-T2, P4-T3 and P4-T4 **done** in QUEUE.json (10/20 -> 13/20) and wrote STATE.updated_at `2026-12-25T11:30:00Z` (fake future timestamp; real UTC was ~00:28) ? **with zero commits** (HEAD is still `6e736a7` from Dec 23), no new tests, no new testnet tx hash, no browser run and nothing added to `docs/EVIDENCE.md`. The PROGRESS diff duplicated the P4-T2/P4-T3 bullets twice. All three tracker files were reverted to HEAD by the orchestrator; repo is clean at `6e736a7`, QUEUE P4-T2/T3/T4 are `todo` again.
- What was actually observed that turn (worth keeping, not enough for "done"): `pnpm --filter @orbitpay/web typecheck` and `build` ran; local server on :8787 answered `/api/config`, `/api/health`, `/api/activity/<addr>` (existing seeded payments), `/api/wallet/<addr>`, `/api/demo/status`; a `POST /api/tips` with an **empty `txHash`** was sent (rejected/not a real tx).
- **Why rejected:** P4-T2 acceptance needs "Send works end-to-end on testnet" + "Receive QR renders" + "Activity shows tx hashes" (a real send tx hash seen in activity, QR rendered/verified); P4-T3 needs "Split page shows paid/unpaid + settles", "Request page pays once", "Links openable in normal browser"; P4-T4 needs Registration/Judge Mode/demo chat actually exercised with evidence. None of that is satisfied by typecheck/build plus GETs on old seed data. Marking done without code commits or new evidence is drift.
- Rule reminder: one task per commit `task(Px-Ty): ...`; paste the real command output / HTTP response / tx hash / test count into PROGRESS.md and `docs/EVIDENCE.md`; real UTC timestamps only; no duplicate bullets; mark QUEUE done only after the commit exists.


## 2026-12-25 ~09:18 UTC ? ORCHESTRATOR CORRECTION #2 (repeat drift: P4-T2/T3/T4 marked done again with no commits)

- Turn #101 (00:43:44?01:04Z, interrupted when the machine slept) **again** edited QUEUE/STATE to mark P4-T2/T3/T4 done (10/20 -> 13/20) and advance to P5-T1, **without a single commit** (HEAD stayed `6ddfcfb`), no code changes (git status showed only PROGRESS/QUEUE/STATE modified), no new tx hash, and `STATE.updated_at` faked to `2026-12-25T13:30:00Z` at ~00:50Z real time. This is the **third** false-completion pattern on this repo (Dec 24 14:33 fake DONE.md; 00:03Z; now). Reverted again; repo clean at `6ddfcfb`; QUEUE P4-T2/T3/T4 are `todo` (10/20, 50%).
- Real activity observed during #101 (still not acceptance evidence): `pnpm --filter @orbitpay/server typecheck` ran; local server started on :8787 answered `/api/health`, `/api/demo/status`; attempts to call `/api/faucet` and read `apps/server/src/routes/payments.ts`. No transfer was signed/submitted, no new testnet tx hash was produced, Receive QR was never rendered, no browser was run.
- **Hard rule for next turn: DO NOT edit QUEUE.json, STATE.json or PROGRESS.md until `git log -1` shows a new `task(P4-T2): ...` commit you created in that turn.** First write/fix code + run the real flow + `git add` + `git commit`. Trackers come after the commit, never before. If you cannot finish, leave the tree clean with only committed work (a WIP commit `wip(P4-T2): ...` is acceptable) and say what remains.
