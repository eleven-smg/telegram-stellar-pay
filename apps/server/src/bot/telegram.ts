import { Bot, GrammyError, HttpError, InlineKeyboard } from 'grammy';
import type { AppContext } from '../context';
import type { BotEngine, BotReply } from './engine';

function keyboardFor(reply: BotReply): InlineKeyboard | undefined {
  const urls = (reply.buttons ?? []).filter((b) => Boolean(b.url));
  if (!urls.length) return undefined;
  const kb = new InlineKeyboard();
  for (const b of urls) kb.url(b.text, b.url as string);
  return kb;
}

/**
 * grammY adapter. The bot runs in long-polling mode so no public webhook/HTTPS endpoint is needed.
 * All logic lives in BotEngine — this file only translates Telegram updates into engine calls.
 */
export function createTelegramBot(token: string, engine: BotEngine, ctx: AppContext) {
  const bot = new Bot(token);

  bot.on('message:text', async (msgCtx) => {
    const from = msgCtx.from;
    if (!from || from.is_bot) return;
    const result = await engine.handle({
      text: msgCtx.message.text,
      chatId: String(msgCtx.chat.id),
      tgId: String(from.id),
      username: from.username ?? null,
      displayName: from.first_name ?? null,
    });
    for (const reply of result.replies) {
      const kb = keyboardFor(reply);
      try {
        await msgCtx.reply(reply.text, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          ...(kb ? { reply_markup: kb } : {}),
        });
      } catch (err) {
        console.error('[bot] failed to send reply:', err instanceof Error ? err.message : err);
      }
    }
  });

  bot.catch((err) => {
    const e = err.error;
    if (e instanceof GrammyError) console.error('[bot] Telegram API error:', e.description);
    else if (e instanceof HttpError) console.error('[bot] network error:', e.message);
    else console.error('[bot] unexpected error:', e);
  });

  return bot;
}

export async function announceBotCommands(bot: Bot, ctx: AppContext): Promise<void> {
  await bot.api.setMyCommands([
    { command: 'start', description: 'Open OrbitPay wallet' },
    { command: 'wallet', description: 'Show address and balance' },
    { command: 'balance', description: 'XLM + Test USDC balance' },
    { command: 'register', description: 'Claim your @username' },
    { command: 'tip', description: 'Tip someone: /tip @bob 1.5' },
    { command: 'split', description: 'Split a bill: /split 30 @bob @carol' },
    { command: 'pay', description: 'Request money: /pay 12.5 pizza' },
    { command: 'help', description: 'How OrbitPay works' },
  ]);
  if (ctx.config.botUsername && ctx.config.publicBaseUrl.startsWith('https://')) {
    try {
      await bot.api.setChatMenuButton({
        menu_button: {
          type: 'web_app',
          text: 'Open OrbitPay',
          web_app: { url: ctx.config.publicBaseUrl },
        },
      });
    } catch (err) {
      console.warn('[bot] could not set chat menu button (needs HTTPS URL):', err instanceof Error ? err.message : err);
    }
  }
}
