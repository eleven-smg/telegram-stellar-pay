import type { FastifyInstance } from 'fastify';
import { sendError } from '../lib';
import { parseBody, simulateBody } from '../schemas';
import type { AppContext } from '../context';
import { BotEngine } from '../bot/engine';
import { DemoChat } from '../bot/demo';

export function registerBotRoutes(app: FastifyInstance, ctx: AppContext): void {
  const engine = new BotEngine(ctx);
  const chat = new DemoChat(ctx, engine);

  app.get('/api/bot/feed', async (_req, reply) => {
    const db = await ctx.store.read();
    return reply.send({
      mode: ctx.config.botToken ? 'polling' : 'demo',
      botUsername: ctx.config.botUsername,
      feed: db.botFeed,
    });
  });

  /**
   * Demo Mode: run a chat message through the real bot engine without a Telegram token.
   * Disabled when a live bot token is configured, so judges always see genuine bot output.
   */
  app.post('/api/bot/simulate', async (req, reply) => {
    try {
      if (!ctx.config.demoMode || ctx.config.botToken) return reply.status(403).send({ error: 'Demo chat is disabled', code: 'forbidden' });
      const body = parseBody(simulateBody, req.body);
      const result = await chat.simulate({
        text: body.text,
        fromUsername: body.fromUsername,
        fromName: body.fromName,
        tgId: body.tgId !== undefined ? String(body.tgId) : undefined,
      });
      const db = await ctx.store.read();
      return reply.send({ ...result, feed: db.botFeed });
    } catch (err) {
      return sendError(reply, err);
    }
  });
}

export { BotEngine, DemoChat };
