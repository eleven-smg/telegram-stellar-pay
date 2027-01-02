# Telegram Bot Live Proof - OrbitPay

> **Update 2027-01-02:** the bot is now live on Render Free in long-polling mode
> (`https://orbitpay-stellar-demo.onrender.com/`, `/api/health` reports `botMode: polling`). The
> token is stored only as a hidden `TELEGRAM_BOT_TOKEN` Render env var. The menu button now opens
> `https://orbitpay-stellar-demo.onrender.com/` (verified via `getChatMenuButton`). `getUpdates`
> was still empty, so no real Telegram user chat has been witnessed yet.

## Bot Token Validation
**Location:** local secret vault only for the initial validation (never printed); now configured as a hidden Render env var

### getMe Response
```
{
    "ok": true,
    "result": {
        "id": 9096306872,
        "is_bot": true,
        "first_name": "Telegram Stellar Pay",
        "username": "StellarPayOrbitBot",
        "active_usernames": ["StellarPayOrbitBot"],
        "can_join_groups": true,
        "can_read_all_group_messages": false,
        "supports_inline_queries": false,
        "supports_guest_queries": false,
        "can_connect_to_business": false,
        "has_main_web_app": false,
        "has_topics_enabled": false,
        "allows_users_to_create_topics": true,
        "can_manage_bots": false
    }
}
```

### Bot Username
`@StellarPayOrbitBot`

### Webhook Info
```
{
    "ok": true,
    "result": {
        "url": "",
        "has_custom_certificate": false,
        "pending_update_count": 0
    }
}
```
**Status:** No webhook set (long-polling mode)

### getUpdates (Live Chat)
```
{
    "ok": true,
    "result": []
}
```
**Status:** No live user updates available. Bot runs in long-polling mode with no active chat.

## Server Configuration
When `TELEGRAM_BOT_TOKEN` is set:
- Server starts **long-polling** bot (no webhook required)
- `/api/bot/simulate` returns 403 (disabled)
- Registration requires `X-Telegram-Init-Data` header

## Bot Commands Registered
From `getMyCommands`:
1. `/start` — Open OrbitPay wallet
2. `/wallet` — Show address and balance
3. `/balance` — XLM + Test USDC balance
4. `/register` — Claim your @username
5. `/tip` — Tip someone: /tip @bob 1.5
6. `/split` — Split a bill: /split 30 @bob @carol
7. `/pay` — Request money: /pay 12.5 pizza
8. `/help` — How OrbitPay works

## Chat Menu Button (Web App)
```
{
    "ok": true,
    "result": {
        "type": "web_app",
        "text": "Open OrbitPay",
        "web_app": {
            "url": "https://orbitpay-stellar-demo.onrender.com/"
        }
    }
}
```

## Blocker: No Real User Chat
**Evidence:**
- `getUpdates` returns empty array (0 results)
- No chat ID discoverable from the bot API
- Bot not added to any group or private chat by a user
- `/api/bot/simulate` endpoint disabled when live token is set

**Result:** Cannot exercise real Telegram messages (tip, split, request, x402) via Bot API.

## Demo Mode Fallback
When `TELEGRAM_BOT_TOKEN` is NOT set:
- Server runs in Demo Mode
- `/api/bot/simulate` accepts POST with `{text, fromUsername, fromName, tgId}`
- Returns simulated bot responses with `http://localhost:8788` URLs

**Demo Feed Evidence** (`.tmp/evidence/server-live-final.log`):
- 36 bot feed entries from demo interactions
- Example: `/tip @bob 1.5 coffee` → Tip ready with payment link
- Example: `/split 30 @bob @carol` → Split created with participants