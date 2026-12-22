import { loadConfig } from './env';
import { createStore } from './store';
import { StellarService } from './stellar';
import { buildApp } from './app';
import type { AppContext } from './context';
import { BotEngine } from './bot/engine';
import { announceBotCommands, createTelegramBot } from './bot/telegram';
import { startIndexer } from './indexer';
import { seedDemo } from './seed';

const config = loadConfig();
const store = createStore({ dataDir: config.dataDir });
const chain = new StellarService(config);
const ctx: AppContext = { config, store, chain, clock: Date.now };

const app = await buildApp({ ...ctx, logger: true });

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

app.log.info(
  {
    network: config.network,
    asset: `${config.asset.code} (${config.asset.label})`,
    registry: config.registryMode === 'contract' ? config.registryContractId : 'backend-mirror',
    bot: config.botToken ? 'long-polling' : 'demo-mode',
    judgeMode: config.judgeMode,
  },
  'OrbitPay server ready',
);

let stopBot: (() => Promise<void>) | null = null;
if (config.botToken) {
  const bot = createTelegramBot(config.botToken, new BotEngine(ctx), ctx);
  try {
    await announceBotCommands(bot, ctx);
  } catch (err) {
    app.log.warn({ err: (err as Error).message }, 'could not register bot commands');
  }
  // Long polling: start() resolves when the bot stops.
  void bot
    .start({
      onStart: (info) => app.log.info({ username: info.username }, 'Telegram bot polling started'),
    })
    .catch((err) => app.log.error({ err: (err as Error).message }, 'Telegram bot stopped with an error'));
  stopBot = async () => {
    await bot.stop();
  };
  app.log.info('Telegram bot started in long-polling mode (no webhook required)');
} else {
  app.log.info('TELEGRAM_BOT_TOKEN not set — running in Demo Mode (simulated chat via /api/bot/simulate)');
}

const stopIndexer = startIndexer(ctx, app.log);

// Optional auto-seed for hosted demo environments (JUDGE_MODE stays read-only otherwise).
if (process.env.AUTO_SEED === '1') {
  seedDemo(ctx)
    .then((s) => app.log.info({ txs: Object.keys(s.txs).length, alreadySeeded: s.alreadySeeded }, 'auto-seed complete'))
    .catch((err) => app.log.warn({ err: (err as Error).message }, 'auto-seed skipped/failed'));
}

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'shutting down');
  stopIndexer();
  try {
    await stopBot?.();
  } catch {
    /* ignore */
  }
  await app.close().catch(() => undefined);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
