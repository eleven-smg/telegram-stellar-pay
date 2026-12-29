# OrbitPay submission assets

Real browser screenshots captured on **2026-12-29** with headless Microsoft Edge
(`--headless=new`, 1280x900) against the built OrbitPay web bundle served by the local API on
`http://127.0.0.1:8787` (seeded testnet store). No image is edited or synthesized; each is the
rendered app at the hash route named below.

| File | Route | What it shows |
|---|---|---|
| `home.png` | `#/home` | Landing / wallet home before a wallet is created (testnet + Test USDC (TUSD) badges, Create wallet, Claim username, non-custodial note) |
| `judge.png` | `#/judge` | Judge Mode page with real seeded counts (6 users, 4 tips, 4 splits, 4 requests, 3 x402, 59 activity), demo public keys, Seed / Reset buttons |
| `receive.png` | `#/receive` | Receive page with public address, QR, Copy address / Share |
| `activity.png` | `#/activity` | Activity feed with filter chips and explorer links |
| `tip-bob.png` | `#/tip/bob` | Tip screen opened from a path-style deep link |
| `split.png` | `#/split/2pb1rruwf` | Seeded settled 3-way split with share tx links |
| `pay.png` | `#/pay/yxirxh1wl` | Paid payment request with tx link |
| `chat.png` | `#/chat` | Demo chat with bot commands and the x402 Premium insight card |
| `register.png` | `#/register` | Username registration page |
| `settings.png` | `#/settings` | Wallet / export / import / disconnect settings |

Older evidence images remain in `docs/`:

- `docs/evidence-receive-page.png` - browser screenshot of the Receive page (750x438).
- `docs/evidence-receive-qr.png`, `docs/evidence-receive-qr.svg` - QR generated for the demo
  public address.

The demo video itself is **not recorded yet**; see `docs/VIDEO_SCRIPT.md` and `SUBMISSION.md`.
These stills are reference assets for the recording and for the submission form, not a video.
