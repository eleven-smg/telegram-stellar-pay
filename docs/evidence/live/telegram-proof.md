# Telegram Bot Evidence

> Historical evidence (2026-12-31 local run; the trycloudflare `PUBLIC_BASE_URL` below is retired).
> The current hosted demo is Render Free at <https://orbitpay-stellar-demo.onrender.com/> and runs
> in Demo Mode without a bot token (verified 2027-01-02; see `docs/EVIDENCE.md`).

## Status: DEMO MODE ACTIVE with available token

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

### Current Status
- **Bot Status:** Running in demo-mode (no live Telegram)
- **Bot Commands:** Available via demo simulation
- **Webhook:** Not configured (long-polling mode)

### Server Configuration
From `/api/config` endpoint:
```json
{
  "botUsername": null,
  "publicBaseUrl": "http://localhost:8787",
  "demoMode": true,
  "botCommands": ["start","wallet","balance","register","tip","split","pay","help"]
}
```

## Next Steps to Enable Live Bot
1. Configure server with Telegram token from secure vault:
   ```bash
   TELEGRAM_BOT_TOKEN=<from secured vault>
   PUBLIC_BASE_URL=https://planner-governments-trout-spectacular.trycloudflare.com
   ```

2. Server will auto-configure long-polling and respond to bot commands

**Timestamp:** 2027-01-01T00:06:39Z
**Verified by:** Environment variables, server config endpoint