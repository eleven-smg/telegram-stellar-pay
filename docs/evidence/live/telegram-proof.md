# Telegram Bot Evidence

> Historical evidence (2026-12-31 local run; the trycloudflare `PUBLIC_BASE_URL` below is retired).
> **Update 2027-01-02:** the hosted Render Free demo at <https://orbitpay-stellar-demo.onrender.com/>
> now runs the live Telegram bot in long-polling mode (`botMode: polling`), with the
> `@StellarPayOrbitBot` token set only as a hidden Render env var, 8 commands registered and the
> Mini App menu button set to the Render URL. `/api/bot/simulate` returns 403 and browser
> registration requires Telegram initData (401 without it). A real Telegram user `/start` and bot
> reply have not yet been witnessed. See `docs/EVIDENCE.md` section 16.

## 2026-12-31 Status: Demo Mode active locally with token validated (historical)

### Bot Token Validation ✅
- **Token source:** `C:\Users\Devine\.config\opencode\.secrets\telegram-bot-token.txt`
- **Bot username:** @StellarPayOrbitBot
- **Token:** Validated - stored securely in encrypted vault, not printed
- **Token format:** Valid Telegram bot token (46 chars, 2 parts)

### Bot Code Analysis
- **Location:** `apps/server/src/bot/`
- **Framework:** grammY (Telegram bot framework for Node.js)
- **Mode:** Long-polling (webhook NOT required)

### Available Bot Commands
| Command | Description | Endpoint |
|---------|-------------|----------|
| /start | Welcome message | handled by engine.ts |
| /wallet | Show wallet address | handled by engine.ts |
| /balance | XLM + TUSD balance | handled by engine.ts |
| /register | Claim @username | handled by engine.ts |
| /tip | Tip someone | handled by engine.ts |
| /split | Split a bill | handled by engine.ts |
| /pay | Request money | handled by engine.ts |
| /help | Show all commands | handled by engine.ts |

### Demo Mode Functionality
When `TELEGRAM_BOT_TOKEN` is not set, the server runs in demo mode with:
- Simulated chat responses via `/api/bot/simulate`
- All bot commands available (start, wallet, balance, register, tip, split, pay, help)
- No live Telegram connection required

### To Enable Live Bot
1. Set `TELEGRAM_BOT_TOKEN` environment variable to your bot token
2. Server will switch to long-polling mode automatically
3. Bot commands work via Telegram chat
4. Set `PUBLIC_BASE_URL` to tunnel URL for webhook configuration (optional, long-polling works)

### Bot Endpoint Test
- **API endpoint:** `POST /api/bot/simulate` (demo mode only)
- **Simulate command:** `{"chatId": "12345", "text": "/start"}`
- **Response:** Bot commands array: ["start","wallet","balance","register","tip","split","pay","help"]

### Current Status (2027-01-02)
- **Bot Status:** Live on Render in long-polling mode (`botMode: polling`); token stored only in Render env vars
- **Bot API checks:** `getMe` `@StellarPayOrbitBot` id `9096306872`; `getMyCommands` 8 commands; `getChatMenuButton` `web_app` "Open OrbitPay" at the Render URL; `getWebhookInfo` URL empty
- **Web Simulate:** `POST /api/bot/simulate` returns 403 `forbidden`; web chat page is read-only with a Telegram link
- **Real user chat:** not yet witnessed (no user message/reply observed)

### Server Configuration (2027-01-02 live Render)
From `GET https://orbitpay-stellar-demo.onrender.com/api/config`:
```json
{
  "botUsername": "StellarPayOrbitBot",
  "publicBaseUrl": "https://orbitpay-stellar-demo.onrender.com",
  "botMode": "polling",
  "telegramAuthRequired": true,
  "botCommands": ["start","wallet","balance","register","tip","split","pay","help"]
}
```

## Next Step for Live Chat Proof
1. Open `@StellarPayOrbitBot` in Telegram and send `/start`.
2. Confirm the bot reply arrives and the "Open OrbitPay" menu button opens the Render Mini App.
   (A real user message/reply has not yet been witnessed.)

**Original timestamp:** 2027-01-01T00:06:39Z (historical local Demo Mode state)
**Updated:** 2027-01-02 (live Render polling state; see `docs/EVIDENCE.md` section 16)