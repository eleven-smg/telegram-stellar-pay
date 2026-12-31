# OrbitPay - Demo Video Script (2-3 minutes)

**Status: RECORDED + COMMITTED.** `demo-video.mp4` is committed at the repo root (commit `98b1aa6`,
4,332,379 bytes): 1920x1080, 30 fps, H.264 + AAC, 137.661 s, 17 narrated scenes using Windows SAPI
Zira via the `demo-video` skill. It covers home, Judge Mode seed, chat `/help` + `/balance` + x402
buy, tip form, split, request, receive QR, activity filter, register and outro. DoraHacks video
upload/edit pending (not confirmed). The shot list below is the original planning script; the
recorded video follows the same flow in 17 shorter scenes. Status annotations below reflect the
current verified state (the recorded narration in `demo-video.mp4` was generated from the earlier
script text).

**Length target:** 2:45 (hard cap 3:00). **Format:** 1280x720 or 1920x1080 screen capture with
voiceover, plus two short cutaways to stellar.expert transaction pages.

## Verification labels used below

- **[BROWSER-VERIFIED]** - the page and behavior were observed in a real browser (headless Edge
  via CDP against the rebuilt web bundle served on `:8787`, recorded in `docs/EVIDENCE.md`
  section 8: `#/home`, `#/receive`, `#/activity`, `#/tip/bob`, `#/pay/yxirxh1wl`,
  `#/split/2pb1rruwf`, `#/send`; zero console errors/exceptions).
- **[EXPLORER-VERIFIED]** - the transaction hash was checked against Horizon testnet and recorded
  in `docs/EVIDENCE.md` with an explorer link.
- **[CODE-VERIFIED]** - the feature exists in source and has API/test evidence; `docs/EVIDENCE.md`
  section 8 does not record an interactive browser run for it, though a real headless-Edge still
  may exist in `docs/assets/` (see `docs/assets/README.md`). Verify on screen while recording.
- **[RECORDED]** - covered in `demo-video.mp4` (17 narrated scenes).

## Before you hit record

1. Run the app on `:8787` (the verified browser path; `pnpm dev` now proxies `/api` from Vite
   `:5173` to `:8787`; the local verification run and the recorded video used
   `http://127.0.0.1:8788`):
   ```bash
   pnpm install
   pnpm setup            # fresh clone only
   pnpm seed -- --reset  # optional if the store is already seeded; KEEP READING
   pnpm build
   pnpm start
   ```

   > **Known clean-clone fresh-seed defect:** fresh `pnpm seed -- --reset` in a clean clone FAILED
   > with `Bad union switch: 1` inside `@stellar/stellar-base@13.1.0`
   > (`SorobanDataBuilder.fromXDR` parsing protocol-23 `SorobanTransactionData` via
   > `rpc.simulateTransaction`); `registryResolve` swallows the same error and returns null. The
   > canonical seeded demo store works locally. Fixing needs an SDK upgrade (out of scope for this
   > round). Record against the canonical seeded store.
2. Open `http://localhost:8787` (or the port you started on; local verification used
   `http://127.0.0.1:8788`) in a clean browser window.
3. Pre-import the seeded @alice wallet **before recording**: menu (top-right) -> **Settings** ->
   **Import secret key** -> paste `ALICE_SECRET` from the local `.env`. Do not record the secret
   key, `.env`, or the export modal.
4. Pre-seed the store so the Judge Mode click is fast (~31 ms when already seeded). A fresh seed
   in a clean clone currently fails with the defect above, so do not plan a fresh-seed take
   without fixing it first.
5. Have these stellar.expert pages ready in tabs for cutaways:
   - Tip: <https://stellar.expert/explorer/testnet/tx/ed5ef34b136249dc9f3ae7675e687453699df158046c10ee98dfd01d64be43b2>
   - Split share (@bob): <https://stellar.expert/explorer/testnet/tx/a7fb33b4820657c4c2ecfc0864e2f8819fb740a0a28f13a44165c275e51b9e86>
   - Split share (@carol): <https://stellar.expert/explorer/testnet/tx/03997dff251fca06ed0d64149044c57435a52b18e8e9e27a6dc181a71110d308>
   - Request paid: <https://stellar.expert/explorer/testnet/tx/b33773e0d748b211e5e20bf03d308b05f803c3e385b762b1f9da610fe318e0dd>
   - x402 purchase: <https://stellar.expert/explorer/testnet/tx/49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2>
   - Registry contract: <https://stellar.expert/explorer/testnet/contract/CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75>

   These canonical hashes belong to the 2026-12-22 21:06 UTC seed run. If you record against a
   fresh seed, show the new hashes the UI prints instead; do not read the canonical hashes as if
   they were the new run's.

---

## Shot list

### Shot 1 - 0:00-0:12 - Hook and title

- **Status:** [RECORDED]; Home page content [BROWSER-VERIFIED].
- **UI path:** `http://localhost:8787/#/home` (after importing @alice).
- **On screen:** OrbitPay header, "Stellar testnet" and "Test USDC (TUSD)" badges, @alice badge,
  balance card (555.05 TUSD at the 2026-12-28 check in `docs/EVIDENCE.md` section 8; may differ
  if new txs ran), quick actions Send / Receive / Tip / Split / Request.
- **Action:** Hold on the wallet home, then move the cursor over the quick actions.
- **Voiceover:** "OrbitPay is a non-custodial Stellar wallet that lives inside Telegram. Your
  @username is your address, and every payment here is a real Stellar testnet transaction."

### Shot 2 - 0:12-0:34 - Judge Mode seeds the whole story

- **Status:** [RECORDED]; Judge Mode page [CODE-VERIFIED] (UI in `apps/web/src/pages/Judge.tsx`,
  API/timing evidence in `docs/EVIDENCE.md` sections 11 and 4).
- **UI path:** Home -> click the **Judge Mode** card (or menu top-right -> **Judge Mode**, or
  `#/judge`).
- **On screen:** badges `Judge on`, `Demo on`, `Demo accounts configured`, `Seeded ...`; counters
  Users / Tips / Splits / Requests / x402 / Activity; "Demo accounts (public keys only)" with
  @alice, @bob, @carol; buttons **Seed demo transactions** and **Reset**.
- **Action:** Click **Seed demo transactions**. On an already-seeded store the toast says
  "Demo already seeded - showing its transactions" and the tx list appears almost instantly
  (~31 ms measured in `docs/EVIDENCE.md` section 11). Hover one hash link, then click it to open
  stellar.expert.
- **Voiceover:** "Judge Mode creates the entire demo story with real testnet transactions: a tip,
  a settled three-way split, a paid payment request and an x402 purchase. Every hash is a link to
  stellar.expert - nothing is simulated. On a fresh clone the first seed is currently blocked by a
  known [`@stellar/stellar-base`](https://www.npmjs.com/package/@stellar/stellar-base) defect
  (`Bad union switch: 1`); this store was already seeded." *(Recorded narration from the earlier
  script says the fresh-clone seed runs the real transactions and takes longer; current verified
  status is the known clean-clone fresh-seed defect above.)*
- **Cutaway (5 s):** stellar.expert tx `ed5ef34b...` (tip @alice -> @bob, 1.5 TUSD, memo
  `coffee`, successful). **[EXPLORER-VERIFIED]**

### Shot 3 - 0:34-0:54 - Demo chat and the bot

- **Status:** [RECORDED]; feed/API behavior [CODE-VERIFIED] with live evidence in
  `docs/EVIDENCE.md` section 11 (14 seeded messages, `/help` reply, feed grew to 16).
- **UI path:** Home -> **Demo chat** card (or menu -> **Demo chat**, `#/chat`).
- **On screen:** "Demo chat" page, **Premium insight** x402 card at top, chat feed with bot/user
  bubbles, quick chips `/start`, `/tip @alice 5`, `/split 30 @bob @carol`, `/pay 12.5 pizza`,
  `/balance`, `/help`, message box + **Send**.
- **Action:** Click the `/help` chip (or type `/help` and click **Send**). Show the bot reply
  listing the commands. Click the `/balance` chip and show the reply.
- **Voiceover:** "Without a Telegram bot token the server runs in Demo Mode, and the exact bot
  engine is simulated right here. In production the same commands work through a long-polling
  Telegram bot - no webhook or public host required."

### Shot 4 - 0:54-1:14 - Tip @bob

- **Status:** [RECORDED]; `#/tip/bob` page title and form [BROWSER-VERIFIED]; live tip tx
  [EXPLORER-VERIFIED].
- **UI path:** Home -> **Tip** quick action (or `#/tip/bob`).
- **On screen:** "Tip @bob" page, **To** field, **Amount (Test USDC (TUSD))**, **Memo
  (optional)**, primary button "Tip <amount> Test USDC (TUSD)".
- **Action:** Enter `0.5`, memo `demo`, click the tip button, wait for the result card, click the
  explorer link. (This sends a new real testnet tx from the imported @alice key; show the new
  hash on screen.) Alternatively show the recorded P4-T2 tip tx in Activity.
- **Voiceover:** "Tipping is one tap. The browser signs the payment locally - OrbitPay never sees
  the secret key - and the server verifies the transaction on Horizon before recording it."
- **Reference tx if showing Activity instead:** `c88416ea2344f43a4b860a610aa3ce179bd70c25239601f39aefeef2bf246a20` (alice -> bob, 0.5 TUSD, memo `p4t2-proof`, ledger 6494997, `docs/EVIDENCE.md` section 7). **[EXPLORER-VERIFIED]**

### Shot 5 - 1:14-1:34 - Settled 3-way split

- **Status:** [RECORDED]; `#/split/2pb1rruwf` **Settled** with bob/carol tx links
  [BROWSER-VERIFIED] (`docs/EVIDENCE.md` section 8); canonical split txs [EXPLORER-VERIFIED].
- **UI path:** Home -> **Split** quick action opens **New split** (`#/split/new`); then open the
  seeded split `#/split/2pb1rruwf` (or `#/split/qra82pigu` on the original 2026-12-22 store).
- **On screen:** First the New split form ("Split a total equally - you're included automatically",
  Total, Participants, Memo). Then the seeded split page: "Split", "Created by @alice", participants
  with paid state, **Settled** badge, @bob and @carol tx links.
- **Action:** Briefly show the New split form, then navigate to `#/split/2pb1rruwf`. Click the @bob
  share link to open stellar.expert (`90e1291f...`, 0.3 TUSD, memo `split:2pb1rruwf`). Back.
- **Voiceover:** "Splits are equal and on-chain. The creator keeps their own share - they never
  pay themselves - and the split only settles after every other participant pays with a
  transaction tagged to the split."
- **Hashes:**
  - Browser-verified P4-T3 split `2pb1rruwf`: @bob `90e1291f1d3a8182428a9d516ac3ec52ba65cd4829af1e711a1c1305f733bfc9`, @carol `3dfc17ed6c010e8c81cd942631f6593695f7d649e1554a543384bde3792a511b`. **[EXPLORER-VERIFIED]**
  - Canonical seed split `qra82pigu` (30 TUSD): @bob `a7fb33b4...`, @carol `03997dff...`. **[EXPLORER-VERIFIED]**

### Shot 6 - 1:34-1:52 - Payment request link

- **Status:** [RECORDED]; `#/pay/yxirxh1wl` **Paid** + tx link [BROWSER-VERIFIED]
  (`docs/EVIDENCE.md` section 8).
- **UI path:** Home -> **Request** quick action (`#/request`) to show the form; then open
  `#/pay/yxirxh1wl` (browser-verified) or the seeded canonical request token `g6yptp4v3`.
- **On screen:** "Payment request" page with **Paid** badge, amount `0.4 Test USDC (TUSD)`, memo,
  "Paid by ..." and tx link; or the open request form with amount + memo + share link.
- **Action:** Show the share link format, open the paid request, click the tx link (`01627367...`).
- **Voiceover:** "A payment request is just a share link. The payer opens it, pays once with a
  transaction memo tagged to the request, and a second payment attempt is rejected with HTTP 409."
- **Hashes:** P4-T3 request pay tx `016273674c41e7cfb26b518c41d6f2ff0beaa5dc86723fe3ab18b3c257b64fdf` (0.4 TUSD, ledger 6495033; second pay returned 409). Canonical seed request `b33773e0...` (4.5 TUSD, `movie tickets`). **[EXPLORER-VERIFIED]**

### Shot 7 - 1:52-2:12 - x402 agent payment

- **Status:** [RECORDED]; x402 card and button [CODE-VERIFIED]; 402 flow covered by server
  tests and live P5-T1 run (`docs/EVIDENCE.md` section 10).
- **UI path:** **Demo chat** (`#/chat`) -> **Premium insight** card -> button
  **Buy insight - 0.05 Test USDC (TUSD)**.
- **On screen:** Card text "paid with an HTTP 402 payment challenge: 0.05 Test USDC (TUSD),
  settled on Stellar testnet"; after buying: insight sections appear and a "Receipt:" tx link.
- **Action:** Click the buy button, wait for "x402 payment settled" toast, show the insight and
  click the receipt link. If short on time, show the recorded canonical x402 tx instead.
- **Voiceover:** "This is the x402 flow: the API answers 402 with a challenge, the client signs a
  Stellar payment carrying the nonce in the memo, and retries with the payment header. The server
  verifies and submits it, returns the paid content plus a receipt - and replaying the same
  payment is rejected."
- **Hashes:** canonical seed x402 tx `49a36c9e0854b7496452826d2a7f6cbaea3c2bc2d090b17551aa279f3444a1b2` (alice -> treasury, 0.05 TUSD, memo `x402:<nonce>`); P5-T1 x402 tx `05acb89b9773cbcd031be9b376f63a01824e72a1c5b41d6d92b81b23b6e212b6` (receipt `x4r_my84yzcm96ui7e`, replay 409). **[EXPLORER-VERIFIED]**

### Shot 8 - 2:12-2:28 - Receive QR and Activity

- **Status:** [RECORDED]; `#/receive` QR and `#/activity` 16 rows [BROWSER-VERIFIED]
  (`docs/EVIDENCE.md` section 8); evidence images committed in `docs/`.
- **UI path:** Bottom tab **Receive** (`#/receive`), then bottom tab **Activity** (`#/activity`).
- **On screen:** Receive page with QR for the public `G...` address, address text, **Copy address**
  and **Share**; then Activity with filter chips all/tip/split/request/x402/register and rows
  including tx `c88416ea...` with memo `p4t2-proof`.
- **Action:** Hold on the QR, click **Activity**, click the **tip** filter, point at the explorer
  link on a row.
- **Voiceover:** "Receiving is a QR code and a share link for your public address. Activity
  aggregates every tip, split, request, x402 payment and registration, each with a link to the
  chain."
- **Evidence files:** `docs/evidence-receive-qr.svg`, `docs/evidence-receive-qr.png`,
  `docs/evidence-receive-page.png` (browser screenshot, 750x438).

### Shot 9 - 2:28-2:45 - On-chain identity and close

- **Status:** [RECORDED]; registry page [CODE-VERIFIED]; contract/deploy/registration txs
  [EXPLORER-VERIFIED].
- **UI path:** Home -> **Claim your @username** card (`#/register`); cutaway to the registry
  contract page on stellar.expert.
- **On screen:** Username registration page; then cutaway to stellar.expert contract
  `CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75` showing deploy tx `57bbe844...`.
- **Action:** Show the registration page briefly, cut to the contract page, end on the README /
  repo URL.
- **Voiceover:** "Usernames live on a Soroban registry contract, deployed on testnet with
  fee-sponsored registrations. Everything in this demo is testnet only - the asset is a demo token
  called Test USDC, not Circle USDC. Links to the code, the judge guide and every transaction hash
  are in the repo. A hosted public HTTPS link and an end-to-end live Telegram chat proof are the
  main human follow-ups still pending." *(Recorded narration from the earlier script says the live
  bot token and public host are the only follow-ups left; current verified status: bot token for
  `@StellarPayOrbitBot` validated but no chat updates/webhook, no hosted public HTTPS live URL yet,
  local run verified at `http://127.0.0.1:8788`, DoraHacks video upload/edit pending/not
  confirmed, clean-clone fresh seed known defect.)*
- **On-screen end card:** repo `https://github.com/eleven-smg/telegram-stellar-pay` (branch
  `orbit/telegram-stellar-pay-v1`), `JUDGE_GUIDE.md`, `docs/EVIDENCE.md`.

---

## Shot summary

| # | Time | Shot | Status |
|---|---|---|---|
| 1 | 0:00-0:12 | Title + wallet home | Recorded in `demo-video.mp4`; Home browser-verified |
| 2 | 0:12-0:34 | Judge Mode seed + tip cutaway | Recorded; API/explorer evidence |
| 3 | 0:34-0:54 | Demo chat `/help`, `/balance` | Recorded; live API evidence |
| 4 | 0:54-1:14 | Tip @bob | Recorded; Tip page browser-verified |
| 5 | 1:14-1:34 | Settled 3-way split | Recorded; split page browser-verified |
| 6 | 1:34-1:52 | Payment request link | Recorded; pay page browser-verified |
| 7 | 1:52-2:12 | x402 insight purchase | Recorded; flow API/test evidence |
| 8 | 2:12-2:28 | Receive QR + Activity | Recorded; both pages browser-verified |
| 9 | 2:28-2:45 | Registry contract + close | Recorded; explorer evidence |

Total: **2:45** planned; the recorded file `demo-video.mp4` (committed at repo root, commit
`98b1aa6`) runs 137.661 s in 17 narrated scenes. DoraHacks video upload/edit pending (not
confirmed).

## Reference stills (real browser screenshots, 2026-12-29)

The `docs/assets/` folder is populated with real headless-Edge captures of the built app served on
`http://127.0.0.1:8787` (1280x900): `home.png`, `judge.png`, `receive.png`, `activity.png`,
`tip-bob.png`, `split.png`, `pay.png`, `chat.png`, `register.png`, `settings.png`. See
`docs/assets/README.md` for the route behind each image. These are stills for planning and for
the submission form; the demo video itself is committed at the repo root as `demo-video.mp4`
(commit `98b1aa6`, 4,332,379 bytes, 137.661 s).
