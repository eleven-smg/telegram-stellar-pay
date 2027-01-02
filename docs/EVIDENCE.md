# EVIDENCE — real Stellar testnet deployments & transactions

Everything below happened on **Stellar testnet** (`Test SDF Network ; September 2015`) on
**2026-12-22**, produced by the scripts in `scripts/` from a clean state. Nothing here is
simulated. Every hash links to stellar.expert (testnet). The demo asset is honestly labelled
**"Test USDC (TUSD)"** — a repo-issued test token, **not** Circle USDC.

Public RPC endpoints used:
- Horizon: `https://horizon-testnet.stellar.org`
- Soroban RPC: `https://soroban-testnet.stellar.org`
- Explorer: `https://stellar.expert/explorer/testnet`

---

## 1. Accounts (public keys only — secrets live in the gitignored `.env`)

| Role | Address | Purpose |
|---|---|---|
| issuer | `GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB` | issues TUSD, deploys the TUSD SAC |
| distributor | `GB36ZK6NXMQJOCUECYDA45FYPVSPETW5MGR26HV7QLS7EHSOD2N6WWX7` | faucet / demo funding |
| server | `GD7KDPHIDXZ23JJMGWRMQ7ZTDMJGN4O7HYWCOZKGKYOY4OYTWGJJFFT2` | deploys + sponsors registry txs |
| treasury | `GBPXX4Q36DREM5DIHPYIZK6NARTOLGSV63HOZYDUKXGY4UOZSLCZLC2T` | x402 `payTo` |
| @alice | `GAAP55F5JBYZMTHIOLBSMIQKI7ZOAONTSAIUQZDBUSFXBA64QA5ZS3JV` | demo user |
| @bob | `GCLUYD2QCN7CXXBWUGERMGJEYWG6EBWFQZEGPEZ7EOBYUV4KSUSY45YY` | demo user |
| @carol | `GB7TRBFQSXUBVFMWO24PZ3VWCA5OPHNT3ZCYWUALJQCEHRDQQBWOK6HZ` | demo user |

Friendbot funding txs (create_account) are recorded per account in `deployment.json` → `txs`.

## 2. Demo asset: TUSD ("Test USDC (TUSD)")

| Fact | Value |
|---|---|
| Asset | `TUSD` issued by `GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB` |
| Stellar Asset Contract (SAC) | `CA2QB5IPABPJSPKQSFNVQEU45Y6KN2SL457QPEZUNJU5FHNWJCM74V72` |
| SAC deploy tx (CreateContract, from issuer) | [`e9f8aa48a52914ffd7797b468dbd7c777cfa441349d9b32dc7f282613060d294`](https://stellar.expert/explorer/testnet/tx/e9f8aa48a52914ffd7797b468dbd7c777cfa441349d9b32dc7f282613060d294) |
| Initial issuance tx (1,000,000 TUSD → distributor) | [`afbbfe029beb274d6582faee0c9bc1e2f29ace811b821bb2b0895fe05edd4e2c`](https://stellar.expert/explorer/testnet/tx/afbbfe029beb274d6582faee0c9bc1e2f29ace811b821bb2b0895fe05edd4e2c) |
| Re-issuance (second `pnpm setup` run, idempotency check) | [`56632493d7aecb8b085198f2ba376c6fcb73d0f8e7db9855fd369da951cc13da`](https://stellar.expert/explorer/testnet/tx/56632493d7aecb8b085198f2ba376c6fcb73d0f8e7db9855fd369da951cc13da) |

## 3. Username registry (Soroban contract)

| Fact | Value |
|---|---|
| Contract id | `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` |
| WASM sha256 | `3f24ce96e984df016b2c9816a18b38e811d57997dc5578d56b830de47b6b7a84` (8,562 bytes, `opt-level=z` + LTO) |
| WASM upload tx (UploadContractWasm) | [`2dfdd36188bcb9a7a53c83444ee84fc6311ef74fa1c38079251e88c23d4a0800`](https://stellar.expert/explorer/testnet/tx/2dfdd36188bcb9a7a53c83444ee84fc6311ef74fa1c38079251e88c23d4a0800) |
| **Deploy tx (CreateContract)** | [`57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc`](https://stellar.expert/explorer/testnet/tx/57bbe844f9718a852ae57f832134ffbffe2892ef38a50a4dc9da14e3252f49fc) |
| Contract page | <https://stellar.expert/explorer/testnet/contract/CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75> |
| Post-deploy check | `resolve_name` simulation returned successfully (script `scripts/deploy-registry.ts`) |

### On-chain registrations (verified by `resolve_name` simulation at collection time)

| Username | Resolves to |
|---|---|
| `alice` | `GAAP55F5JBYZMTHIOLBSMIQKI7ZOAONTSAIUQZDBUSFXBA64QA5ZS3JV` |
| `bob` | `GCLUYD2QCN7CXXBWUGERMGJEYWG6EBWFQZEGPEZ7EOBYUV4KSUSY45YY` |
| `carol` | `GB7TRBFQSXUBVFMWO24PZ3VWCA5OPHNT3ZCYWUALJQCEHRDQQBWOK6HZ` |

Contract `stats()` at collection time: `{ registrations: 4, renames: 0 }` — the 4th registration
is `debugtest`, a deliberate throwaway registration used while debugging the sponsored-tx path.

Sponsored registration txs (InvokeContract from the server account; the user's wallet only
signs, the server pays the fee):

| Tx | When (UTC) |
|---|---|
| [`dc087ee1315bacebc38c62a200f566c2903bc33ec9266eb1db35f7bccadfcc20`](https://stellar.expert/explorer/testnet/tx/dc087ee1315bacebc38c62a200f566c2903bc33ec9266eb1db35f7bccadfcc20) | 2026-12-22 17:47:02 |
| [`274e6b1a5d24da517e7fc2c6a27532eb2893fb46e1db4815bb77e0c0920985d9`](https://stellar.expert/explorer/testnet/tx/274e6b1a5d24da517e7fc2c6a27532eb2893fb46e1db4815bb77e0c0920985d9) | 2026-12-22 17:51:22 |
| [`9f887e1cb1105e6cde8e05f0df46828d632404b4da859de0313e62b0a271c2ae`](https://stellar.expert/explorer/testnet/tx/9f887e1cb1105e6cde8e05f0df46828d632404b4da859de0313e62b0a271c2ae) | 2026-12-22 18:08:47 |
| [`850002dc28ed8f021c10c74d19961c08963dca51ef617bf0280023070a3f8f3f`](https://stellar.expert/explorer/testnet/tx/850002dc28ed8f021c10c74d19961c08963dca51ef617bf0280023070a3f8f3f) | 2026-12-22 18:09:02 |

## 4. Judge Mode seed — real payment transactions (canonical run 2026-12-22 21:06 UTC)

Produced by `pnpm seed -- --reset` (`scripts/seed-demo.ts` → server `seedDemo()`), every payment
verified on-chain by the server before being recorded:

| Flow | Tx |
|---|---|
| Tip @alice → @bob · 1.5 TUSD · memo "coffee" | [`ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2`](https://stellar.expert/explorer/testnet/tx/ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2) |
| Split share @bob → @alice · 10 TUSD · memo `split:qra82pigu` | [`a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86`](https://stellar.expert/explorer/testnet/tx/a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86) |
| Split share @carol → @alice · 10 TUSD · memo `split:qra82pigu` | [`03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308`](https://stellar.expert/explorer/testnet/tx/03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308) |
| Payment request @alice → @bob · 4.5 TUSD · "movie tickets" | [`b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd`](https://stellar.expert/explorer/testnet/tx/b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd) |
| x402 insight purchase @alice → treasury · 0.05 TUSD · memo `x402:<nonce>` | [`49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2`](https://stellar.expert/explorer/testnet/tx/49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2) |

The 3-way equal split (30 TUSD between @alice/@bob/@carol) is **settled**: @bob and @carol paid
their 10 TUSD shares in real txs above; @alice *kept* her own share (marked paid at creation —
she never pays herself). The payment request (`g6yptp4v3`) is paid. Both are live in the server
store and linked from the Mini App's Judge Mode screen.

An earlier seed run (18:28 UTC, before the split-semantics fix) produced txs
`fb8a04b6…`, `d60b629b…`, `d290aacb…`, `8f435daf…`, `d91ddfed…` — also real, superseded by the
canonical run above.

## 5. TUSD balances at evidence-collection time (proof value moved)

| Account | TUSD balance |
|---|---|
| @alice | 555.85 |
| @bob | 984.0 |
| @carol | 960.0 |
| treasury | 0.15 (three x402 receipts across seed runs) |
| distributor | 1,997,500.0 |

## 6. Reproduce

```bash
pnpm install
pnpm setup            # scripts/setup-testnet.ts  — keys, friendbot, TUSD issuance, SAC, trustlines
pnpm deploy:registry  # scripts/deploy-registry.ts — builds wasm, deploys, verifies, records ids
pnpm seed -- --reset  # scripts/seed-demo.ts      — register/tip/split/request/x402 with real txs
```

All three scripts are idempotent and refuse to touch anything but testnet.

## 7. P4-T2 live send + tip recording (2026-12-28 22:57 UTC)

Command run from the repo root: `npx tsx scripts/p4t2-evidence.ts`
(live server on `127.0.0.1:8787` in contract registry mode; asset label `Test USDC (TUSD)`).

```text
server /api/health: 200 {"ok":true,"version":"1.0.0","network":"testnet","registryMode":"contract","demoMode":true,"botMode":"demo","chain":{"horizon":true,"rpc":true,"latestLedger":6494996,"error":null},"time":"2026-12-28T22:57:23.551Z"}
TX_HASH: c88416ea2344f43a4b860a610aa3ce179bd70c25239601f39aefeef2bf246a20
POST /api/tips -> status: 201
body: {"tip":{"fromAddress":"GAAP55F5JBYZMTHIOLBSMIQKI7ZOAONTSAIUQZDBUSFXBA64QA5ZS3JV","fromUsername":"alice","toUsername":"bob","toAddress":"GCLUYD2QCN7CXXBWUGERMGJEYWG6EBWFQZEGPEZ7EOBYUV4KSUSY45YY","amount":"0.5","asset":"TUSD","memo":"p4t2-proof","txHash":"c88416ea2344f43a4b860a610aa3ce179bd70c25239601f39aefeef2bf246a20","source":"e2e","id":"tip_my7vnqsj5nbq4r","createdAt":"2026-12-28T22:57:28.676Z"}}
Horizon GET /transactions/c88416ea... -> successful: true, ledger: 6494997, created_at: 2026-12-28T22:57:26Z, memo: p4t2-proof (type text)
op: type=payment from=GAAP55F5JBYZMTHIOLBSMIQKI7ZOAONTSAIUQZDBUSFXBA64QA5ZS3JV to=GCLUYD2QCN7CXXBWUGERMGJEYWG6EBWFQZEGPEZ7EOBYUV4KSUSY45YY asset=TUSD amount=0.5000000
GET /api/activity/<alice> -> status 200, 1 matching row:
  {"id":"act_my7vnqsk933cv7","address":"GAAP55F5JBYZMTHIOLBSMIQKI7ZOAONTSAIUQZDBUSFXBA64QA5ZS3JV","kind":"tip","direction":"out","counterparty":"@bob","amount":"0.5","asset":"TUSD","memo":"p4t2-proof","txHash":"c88416ea2344f43a4b860a610aa3ce179bd70c25239601f39aefeef2bf246a20","refId":"tip_my7vnqsj5nbq4r","createdAt":"2026-12-28T22:57:28.677Z"}
GET /api/activity/<bob> -> 1 matching row (the indexer's receive placeholder was upgraded, not duplicated):
  {"id":"act_my7vnqsl86xknr","address":"GCLUYD2QCN7CXXBWUGERMGJEYWG6EBWFQZEGPEZ7EOBYUV4KSUSY45YY","kind":"tip","direction":"in","counterparty":"@alice","amount":"0.5","asset":"TUSD","memo":"p4t2-proof","txHash":"c88416ea2344f43a4b860a610aa3ce179bd70c25239601f39aefeef2bf246a20","refId":"tip_my7vnqsj5nbq4r","createdAt":"2026-12-28T22:57:28.677Z"}
GET /api/tips?address=<alice> -> 200, 1 matching tip record (id tip_my7vnqsj5nbq4r)
```

Receive QR evidence: `docs/evidence-receive-qr.svg` (1,582 bytes) and `docs/evidence-receive-qr.png`
(3,216 bytes) were generated with the installed `qrcode` package and the exact options used by
`apps/web/src/pages/Receive.tsx` (`width: 480, margin: 1, errorCorrectionLevel: 'M', dark: '#10142b', light: '#ffffff'`)
for alice's public address `GAAP55F5JBYZMTHIOLBSMIQKI7ZOAONTSAIUQZDBUSFXBA64QA5ZS3JV`.

Bug fixed in this task: the background indexer can observe an incoming payment before the app
records the business payment, so `txHashSeen()` no longer treats `receive`/`indexer` placeholder
activity rows as an already-recorded transaction; app flows upgrade the placeholder (see
`apps/server/src/db.ts` `dropIndexerPlaceholders` and the regression test in
`apps/server/src/__tests__/payments.test.ts`).

## 8. P4-T3 live payment request + 3-way split (2026-12-28 23:00 UTC)

Command run from repo root: `npx tsx scripts/p4t3-evidence.ts` (live server on `127.0.0.1:8787`,
contract registry mode). Real output recorded at the time:

- Payment request token `yxirxh1wl`: `GET /api/requests/yxirxh1wl` returned pay memo `req:yxirxh1wl`;
  alice paid `0.4 TUSD` to bob with tx
  `016273674c41e7cfb26b518c41d6f2ff0beaa5dc86723fe3ab18b3c257b64fdf`
  (Horizon `successful: true`, ledger `6495033`, op asset `TUSD` amount `0.4000000`).
  Second pay attempt returned HTTP `409`.
- 3-way equal split token `2pb1rruwf` (total `0.9 TUSD`, 0.3 each; alice kept her own share):
  - bob share tx `90e1291f1d3a8182428a9d516ac3ec52ba65cd4829af1e711a1c1305f733bfc9`
    (Horizon successful, ledger `6495034`, memo `split:2pb1rruwf`, 0.3000000 TUSD bob → alice)
  - carol share tx `3dfc17ed6c010e8c81cd942631f6593695f7d649e1554a543384bde3792a511b`
    (Horizon successful, ledger `6495035`, memo `split:2pb1rruwf`, 0.3000000 TUSD carol → alice)
  - split status became `settled`, `settledAt: 2026-12-28T23:00:39.015Z`.

Browser verification (headless Edge via CDP against the rebuilt web bundle served on `:8787`):
`#/home` showed `@alice` and balance `555.05`; `#/receive` rendered a 480px PNG QR data URL;
`#/activity` listed 16 rows including tx `c88416ea...` and memo `p4t2-proof`; `#/tip/bob` showed
`Tip @bob`; `#/pay/yxirxh1wl` showed Paid + tx link; `#/split/2pb1rruwf` showed Settled + bob/carol
tx links; `#/send` rendered the form; zero console errors/exceptions. Screenshot:
`docs/evidence-receive-page.png` (78,431 bytes, 750x438 PNG). Tests: server 76/76 at that commit
(`request-memo`, `static`, `bot`, `demo`, `payments`, `registry`, `store`, `x402`), web router 3/3,
web build + workspace typecheck exit 0.

## 9. P5-T2 live indexer status + manual sync (2026-12-29 03:11 UTC)

Against the live server on `127.0.0.1:8787` (real testnet store):
`GET /api/indexer/status` -> `200`:

```json
{"running":false,"intervalMs":20000,"lastIndexerAt":"2026-12-29T03:10:49.483Z","lastIndexerError":null,"indexerCursor":"2026-12-28T23:00:36Z","lastResult":{"added":0,"scanned":50,"errors":0,"durationMs":1152,"finishedAt":"2026-12-29T03:10:49.483Z"}}
```

`POST /api/indexer/sync` -> `200`: `{"ok":true,"added":0,"scanned":50,"errors":[],"durationMs":706,"status":{"running":false,"intervalMs":20000,"lastIndexerAt":"2026-12-29T03:11:12.358Z","lastIndexerError":null,"indexerCursor":"2026-12-28T23:00:36Z","lastResult":{"added":0,"scanned":50,"errors":0,"durationMs":706,"finishedAt":"2026-12-29T03:11:12.358Z"}}}`

Tests: `apps/server/src/__tests__/indexer.test.ts` 4/4 green (fixture Horizon pages: incoming TUSD
mapped to activity, other asset/issuer/outgoing filtered, dedupe across repeated runs, page-2 new
payments added, error capture + recovery, concurrent sync coalescing); full server suite **80/80**
green.

## 10. P5-T1 end-to-end testnet script (2026-12-29 03:17–03:18 UTC)

Command run from repo root: `pnpm e2e` (`tsx scripts/e2e-testnet.ts`) against the live server on
`http://localhost:8787` (contract registry mode, asset `TUSD` / `Test USDC (TUSD)`, registry
contract `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`). Started
`2026-12-29T03:17:39.304Z`, finished `2026-12-29T03:18:10.627Z`, total `31,321 ms`, `ok: true`.

```text
[PASS] health (1779 ms)
[PASS] demo (55 ms)                      alreadySeeded:true (no fresh seed)
[PASS] register (4099 ms)  @e2e_a86721fd  tx=a7085ec2ecc56dc72173e5ff4f8838dec09659e49f2976915cb089648114d53f  ledger=6498120
[PASS] tip (5175 ms)       memo=e2e-tip-080881  tx=c47c935eaf696d824b5575ed4aad52c4f4269d8d3b8cc76efe79761c59a84bae  ledger=6498121
[PASS] split (10097 ms)    token=bd1fmnv35  memo=split:bd1fmnv35  total=0.9 (0.3 each)
        bob   tx=ebba3f9179efd57ba2472c71e466af6cc84e0672f4f2d8eb880a4f2f225c9ebd  ledger=6498122  (status stayed open)
        carol tx=a7291e9b5c1349c7052161a502bf4d96781e858a8a21e8de55aeac473425f6b6  ledger=6498123  (settled 2026-12-29T03:18:00.504Z)
[PASS] request (3935 ms)   token=va69r0has  memo=req:va69r0has  amount=0.4
        tx=778d843122df174848db86da6202db8fd54f1f02403f733bfd7945d2b48a2be3  ledger=6498124  paidBy=alice  secondPay=409
[PASS] x402 (6172 ms)      402 challenge nonce=e96f39587cf1474f  memo=x402:e96f39587cf1474f
        tx=05acb89b9773cbcd031be9b376f63a01824e72a1c5b41d6d92b81b23b6e212b6  ledger=6498125
        receipt=x4r_my84yzcm96ui7e  X-PAYMENT-RESPONSE success=true, insight sections=5, replay=409
```

Every hash above was fetched from Horizon testnet (`successful: true` + ledger + timestamp checked
by the script before printing). The script prints a machine-readable JSON summary and exits non-zero
on any failed assertion. A previous independent run at `03:13:08Z` also passed (`ok: true`, 31.393 s)
with register tx `42aec29d...`, tip tx `36ca15f3...`, split token `ady17e472`, request token
`q5upbbjw7`, x402 tx `3dbca66b...`.

## 11. P4-T4 live registration (contract + mirror), Judge Mode timing, demo chat (2026-12-29 03:24 UTC)

Command run from repo root: `npx tsx scripts/p4t4-evidence.ts` against the live server on
`127.0.0.1:8787` (contract registry mode).

- `GET /api/demo/status` -> `200`: `seeded:true`, `seededAt:"2026-12-22T21:06:47.664Z"`,
  accounts alice/bob/carol with public addresses only, counts `{users:5,tips:4,splits:4,requests:4,x402:3,activity:58}`.
- `POST /api/demo/seed` (already seeded) -> `200` in **31 ms** (<10 s), `alreadySeeded:true`,
  accounts `{username,address}` only, **no secret field or secret value** in the raw response,
  canonical tx links returned (`tip ed5ef34b...`, `split_bob ebba3f91...`, `split_carol a7291e9b...`,
  `request 778d8431...`, `x402 05acb89b...`, `register_e2e_*`).
- `GET /api/bot/feed` -> `200`: mode `demo`, 14 messages (5 in / 9 out), `/start` bot reply with
  buttons `🚀 Open OrbitPay` and `🏷️ Claim your @username`; `POST /api/bot/simulate {"text":"/help"}`
  -> `200 ok:true` with `/help` reply listing `/tip` and `/split`; feed grew to 16.
- Fresh random wallet registration `@p4t4_1f3d7ac1`
  (`GCYIU3CGMFFEVTB2WGUJELMDJDYCU54XAR5DDGQSWVF5DASHNRDVUAMZ`):
  `POST /api/registry/register` -> `201`, mode `contract`, contractId
  `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75`,
  tx `b0a37d9d717426d6322f0d64c52e0cc7ece6c6aa5144de07d5db3dce3c61dea1`; Horizon
  `successful:true`, ledger `6498198`, created_at `2026-12-29T03:24:11Z`. Mirror user stored with
  `source:"contract"`, `contractId`, `txHash`; response user has no internal `id`.
  `GET /api/registry/resolve/p4t4_1f3d7ac1` -> `found:true, source:"contract"`; activity row
  `act_my856szbzcmzg6` (`kind:"register"`, same txHash). Repeat POST -> `200 {unchanged:true}`.

## 12. P6-T1 hardening, CI, secret sweep (2026-12-29 03:53 UTC)

Commands run from repo root on Windows (Node 22, pnpm 11.15.0):

- `pnpm --filter @orbitpay/server test` -> **84/84 passed**, 10 test files, 56.82 s.
  Includes new `hardening.test.ts` (3 tests): 429 `rate_limited` after `RATE_LIMIT_MAX` with
  `/api/health` exempt; `/api/bot/simulate` returns 403 when a bot token is configured; oversized
  body returns 413 and malformed JSON returns 4xx without leaking internals. `demo.test.ts` now
  7/7 with already-seeded `/api/demo/seed` secret redaction + persisted `seedTxs` summary selection.
- `pnpm --filter @orbitpay/shared test` -> **31/31 passed** (2 files).
- `pnpm --filter @orbitpay/web test` -> **3/3 passed** (1 file).
- `pnpm typecheck` -> exit **0** (shared, server, web all Done).
- `pnpm --filter @orbitpay/server build` -> exit **0** (`tsc -p tsconfig.json --noEmit`).
- `pnpm --filter @orbitpay/web build` -> exit **0**; `dist/index.html` 0.64 kB,
  `dist/assets/index-BaEGq_8C.css` 31.39 kB, `dist/assets/index-Cwa5CQQ1.js` 798.92 kB
  (gzip 220.29 kB), built in 32.22 s (chunk-size warning only).
- `node scripts/secret-sweep.mjs` -> `SECRET SWEEP CLEAN: scanned 120 tracked files, 7 .env
  secret values, 0 leaks` (scans tracked + untracked non-ignored files; fails on any `.env`
  SECRET/TOKEN value, Stellar `S...` 56-char seed, or private-key block).
- CI workflow added at `.github/workflows/ci.yml`: JS job (pnpm install frozen, typecheck,
  shared/server/web tests, web+server build, secret sweep) and Soroban job
  (`cargo test --manifest-path contracts/registry/Cargo.toml`) on Ubuntu with Rust stable.
  Local Windows `cargo test` is not the CI target; see DECISIONS D-013 for the Windows linker
  configuration in `contracts/registry/.cargo/config.toml`.
- `.env.example` now documents `APP_VERSION`, `DATA_DIR`, and `LOG_LEVEL` alongside existing vars.

## 13. P2-T2 tests + security hardening (2026-12-29 04:11 UTC)

- **Server-side Telegram initData HMAC validation** added in `apps/server/src/telegram-auth.ts`
  (`verifyTelegramInitData` + `signTelegramInitData` test helper): HMAC-SHA256 with
  `HMAC("WebAppData", bot_token)`, sorted `key=value` data-check string, constant-time hash
  compare, `auth_date` freshness (24 h max, rejects future >5 min), user JSON parse. When
  `TELEGRAM_BOT_TOKEN` is configured, `POST /api/registry/register` requires the
  `X-Telegram-Init-Data` header (401 `telegram_auth_failed` otherwise) and derives `tgHash` from
  the verified Telegram user id. The web client sends `X-Telegram-Init-Data` automatically when
  inside Telegram (`apps/web/src/lib/telegram.ts` + `api.ts`).
- **CORS allowlist** (`apps/server/src/app.ts`): allows `PUBLIC_BASE_URL` plus local
  `:5173`/`:8787` origins; unknown browser origins get no `Access-Control-Allow-Origin` header.
  `X-Telegram-Init-Data` added to allowed headers. Tested in `hardening.test.ts` (4/4).
- **Vite dev proxy fixed** (`apps/web/vite.config.ts`): `/api` proxies to
  `http://127.0.0.1:8787` (override with `VITE_API_TARGET`). Live probe against Vite on
  `127.0.0.1:5188`: `GET /api/config` -> `STATUS=200 CT=application/json; charset=utf-8`,
  `NAME=Test USDC (TUSD) NETWORK=testnet REGISTRY=contract` (previously returned `index.html`).
- **P2-T2 tests:** `apps/web/src/__tests__/lib.test.ts` covers wallet storage/import/clear,
  Telegram adapter, API header injection, registration signatures, `buildPaymentTx` against
  mocked Horizon (decoded XDR: sequence 12346, TUSD payment, amount `1.2500000`, memo, valid
  ed25519 signature, hash match) and Horizon error mapping. `stellar-args.test.ts` covers
  Soroban `register`/`rename` arg order and ScVal types. Web tests **12/12** (2 files).
- **Server tests:** **90/90** (12 files, 23.24 s), including `telegram-auth.test.ts` 3/3,
  `stellar-args.test.ts` 2/2, `hardening.test.ts` 4/4. Shared **31/31**.
  `pnpm typecheck` exit 0.
- **Soroban contract tests:** `cargo test --lib` in `contracts/registry` -> **11 passed; 0 failed**
  (0.21 s) on Windows GNU with `rust-lld`. Plain `cargo test` (all targets) fails on Windows at
  the host cdylib link step (`too many exported symbols (got 84090, max 65535)`); CI should run
  `cargo test --lib`.

## 14. P6-T2 docs + P7-T1 assets (2026-12-29 05:22 UTC)

- **Docs committed:** `README.md`, `JUDGE_GUIDE.md`, `LICENSE` (MIT), `ROADMAP.md`,
  `SUBMISSION.md`, `docs/FEATURE-GUIDE.md`, `docs/GO_LIVE.md`, `docs/tour/onboarding.html`
  (self-contained offline tour with embedded real Receive screenshot, Back/Next and arrow-key
  navigation, no network calls/forms), and `.github/workflows/ci.yml` (Node 22/24 JS job; Rust job
  now runs the locally verified `cargo test --lib`).
- **Docs reconciled with committed P2-T2 fixes:** server **90/90** (12 files), web **12/12**
  (2 files), shared **31/31** = 133 JS tests; Vite `/api` proxy verified 200 JSON; initData HMAC
  validation documented as conditional on `TELEGRAM_BOT_TOKEN`; CORS allowlist; branch still
  unpushed so remote is stale and has no CI run URL.
- **P7-T1 assets populated:** `docs/assets/` contains 10 real browser screenshots captured with
  headless Microsoft Edge (`--headless=new`, 1280x900, `--virtual-time-budget=6000`) against the
  built app served on `http://127.0.0.1:8787` on 2026-12-29: `home.png`, `judge.png`,
  `receive.png`, `activity.png`, `tip-bob.png`, `split.png`, `pay.png`, `chat.png`,
  `register.png`, `settings.png`, plus `docs/assets/README.md` mapping each file to its hash route.
  `docs/VIDEO_SCRIPT.md` (2:45 shot-by-shot script, marked **NOT RECORDED**) references the stills.
- **Secret sweep:** `SECRET SWEEP CLEAN: scanned 143 tracked files, 7 .env secret values, 0 leaks`.
- **Blind judge (fresh, read-only, local working tree): 72/100 BLOCK** (Working product 23/30,
  Innovation 18/25, Market fit 17/25, Code quality 14/20). Remaining gaps: push/public remote + CI
  run URL, true clean-clone run, hosted HTTPS Mini App + live BotFather bot, recorded video,
  official x402 v2/Circle USDC/security audit, browser E2E suite.


## 15. P6-T2 / P7-T1 / P8-T1 release evidence (2026-12-29T19:53:45Z)

- **GitHub repo public:** `https://github.com/eleven-smg/telegram-stellar-pay` (`private: false` verified via GitHub API).
- **CI green:** `https://github.com/eleven-smg/telegram-stellar-pay/actions/runs/52542616692` completed success `2026-12-29T14:36:02Z`; jobs JS Node 22, JS Node 24, Rust `cargo test --lib` all success.
- **Demo video:** `demo-video.mp4` at repo root, commit `98b1aa6`, 4,332,379 bytes, 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 scenes, Windows SAPI Zira narration. DoraHacks portal upload/edit NOT confirmed.
- **Clean clone (temp dir `orbitpay-clean2`):** install/typecheck passed; local reported server 90/90, shared 31/31, web 12/12; web build exit 0. Fresh `setup-testnet.ts` exit 0 in 105.3 s (issuer `GBR74NU2U52W4PW5QJEBUKUXCFJ2Z6CE44JWUYWVX2ME5VNTW6CITGG`, SAC `CDTVOG7AID356XAHUMFHDAOU2XUOWVSTFHIGBNVUQOJXDMUDLAQIC6F4`). `deploy-registry` exit 0: contract `CA3D4DW3EQ5BZ5TP2XVEWVOT3N4ZYFLRIJN3WTNX3RKATVQSF7YMSTFE`, deploy tx `8baa63878d4f10a164e7b7ca7c451ada7e64d18ba8ebd35af89fa23e4eb1dcef`, `resolve_name simulation: OK`.
- **Known clean-clone fresh-seed defect:** `pnpm seed -- --reset` FAILED with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0` `SorobanDataBuilder.fromXDR` when parsing protocol-23 `SorobanTransactionData` from `rpc.simulateTransaction`; `registryResolve` swallows the same error and returns null. Canonical seeded demo store works locally. Not fixed in this round (SDK upgrade out of scope).
- **Local run:** `GET http://127.0.0.1:8788/api/health` 200, demoMode true, registry contract mode, ledger 6509479.
- **Hosted public HTTPS URL (2027-01-02):** <https://orbitpay-stellar-demo.onrender.com/> — Render Free web service, Hobby workspace `OrbitPay Demo`, no card. This supersedes the earlier "none / tunnels failed" note. Verified live: `/api/health` 200 (`ok: true`, `demoMode: true`, `registryMode: backend`, later `botMode: polling`), `/` 200 with JS/CSS assets 200, `/api/config` 200 with `publicBaseUrl` set to the Render URL, `/api/demo/status` `seeded: true`, `/api/x402/offer` 200. The service uses `AUTO_SEED=1` with an ephemeral disk; GitHub Actions keepalive loops in `eleven-smg/trustlayer` ping `/api/health` every ~4 minutes (chained 5h45m runs). Live arbitrary payment flows were not re-exercised on Render; seeded testnet txs in `store.json` were confirmed `successful: true` on Horizon. Earlier 2026-12-31 trycloudflare tunnel evidence under `docs/evidence/live/` is historical and retired.
- **Telegram bot (updated 2027-01-02):** `@StellarPayOrbitBot` token set as hidden Render env var; long-polling active (`botMode: polling`); see section 16. Earlier state (token validated, no chat updates/webhook) is historical.
- **DoraHacks BUIDL (updated 2027-01-02):** public page `https://dorahacks.io/build/57508` text/link updated via signed-in Chrome; see section 16. Video upload/edit not confirmed. Earlier submission ID 63276 is not visible on the public page and is treated as unverified.
- **Release:** tag `v1.0.0`; `DONE.md` added.

## 16. Live Telegram bot + read-only chat UI + DoraHacks (2027-01-02)

- **Render env update:** service `srv-dcsghnn40ujc73f3b5sg` env vars replaced with the existing list plus `TELEGRAM_BOT_TOKEN` (hidden; from local vault) and `TELEGRAM_BOT_USERNAME=StellarPayOrbitBot` (29 vars total). Secret values were not printed.
- **Deploys:** `dep-dcsjgivb9u1s73dmlbug` (commit `a4c2fd5`) went live 2027-01-02T17:49:03Z; `dep-dcsjlh942hec73dks0vg` (commit `3db9e4d`, UI/read-only mode) went live 2027-01-02T17:59:38Z. Re-checked after that deploy: `/api/health` 200 (`ok: true`, `botMode: polling`, `demoMode: true`, `registryMode: backend`); `/api/config` 200 (`botMode: polling`, `telegramAuthRequired: true`, `botUsername: StellarPayOrbitBot`, `publicBaseUrl: https://orbitpay-stellar-demo.onrender.com`); `/api/bot/feed` 200 mode `polling`; `POST /api/bot/simulate` 403; `POST /api/registry/register` with a syntactically valid body and no initData 401 `telegram_auth_failed`; `/` 200; JS asset `assets/index-B9bcjjn2.js` 200 and contains both notices.
- **Live endpoints after bot deploy:** `/api/health` 200 with `botMode: polling`, `demoMode: true`, `ok: true`, `chain.horizon: true`, `chain.rpc: true`; `/api/demo/status` `seeded: true` (3 users, 1 tip, 1 split, 1 request, 32 activity); `/api/config` 200 with `publicBaseUrl: https://orbitpay-stellar-demo.onrender.com`, `botUsername: StellarPayOrbitBot`, `botMode: polling`, `telegramAuthRequired: true`; `/api/bot/feed` 200 mode `polling`; `POST /api/bot/simulate` 403 `forbidden`; `POST /api/registry/register` without initData 401 `telegram_auth_failed`.
- **Telegram Bot API checks (token not printed):** `getMe` ok, username `StellarPayOrbitBot`, id `9096306872`; `getMyCommands` 8 commands (`/start /wallet /balance /register /tip /split /pay /help`); `getChatMenuButton` `type: web_app`, text `Open OrbitPay`, URL `https://orbitpay-stellar-demo.onrender.com/`; `getWebhookInfo` URL empty, pending 0. These server-side settings confirm the running bot authenticated to Telegram; an actual user message/reply is not yet witnessed.
- **UI verification:** built bundle `assets/index-B9bcjjn2.js` contains "Live Telegram bot is running" and "Registration requires Telegram". Local smoke with dummy token on port 8799 verified `botMode=polling`, `telegramAuthRequired=True`, feed mode `polling`, simulate 403, register 401, root HTML + JS 200; test server stopped and port 8799 closed.
- **Tests:** `pnpm check` pass: server 90/90 (12 files), web 12/12 (2 files), shared 31/31 (2 files) = 133; `pnpm build` pass (web bundle 801.12 kB / 220.77 kB gzip).
- **DoraHacks:** signed-in Chrome browsed and edited BUIDL pages 57979 (TrustLayer), 57816 (PayPerPage), 57508 (OrbitPay) via Edit -> replace links/descriptions -> Save. OrbitPay page now shows Render URL, polling bot status, current Render testnet txs and seeds; old trycloudflare link absent. Video upload/edit not attempted.
- **Evidence files:** screenshots of saved DoraHacks pages are not saved; verification was done by reading page DOM text after save (`old: false`, `render: true`, `longPolling: true`).
