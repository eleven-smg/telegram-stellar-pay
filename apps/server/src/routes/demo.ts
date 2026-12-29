import type { FastifyInstance } from 'fastify';
import { Keypair } from '@stellar/stellar-sdk';
import { sendError } from '../lib';
import { parseBody, seedBody } from '../schemas';
import { seedDemo } from '../seed';
import type { AppContext } from '../context';

export function registerDemoRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { config, store } = ctx;

  app.get('/api/demo/status', async (_req, reply) => {
    const db = await store.read();
    const accounts: Array<{ username: string; address: string }> = [];
    for (const name of ['alice', 'bob', 'carol'] as const) {
      const secret = config.demoAccounts[name];
      if (!secret) continue;
      try {
        accounts.push({ username: name, address: Keypair.fromSecret(secret).publicKey() });
      } catch {
        /* ignore malformed secret */
      }
    }
    return reply.send({
      demoMode: config.demoMode,
      judgeMode: config.judgeMode,
      configured: accounts.length === 3,
      seeded: Boolean(db.meta.seededAt),
      seededAt: db.meta.seededAt,
      accounts,
      counts: {
        users: db.users.length,
        tips: db.tips.length,
        splits: db.splits.length,
        requests: db.requests.length,
        x402: db.x402.length,
        activity: db.activity.length,
      },
    });
  });

  /** Judge Mode one-click seed: creates real testnet txs for the whole story. */
  app.post('/api/demo/seed', async (req, reply) => {
    try {
      if (!config.judgeMode) return reply.status(403).send({ error: 'Judge Mode is disabled', code: 'forbidden' });
      const body = parseBody(seedBody, req.body ?? {}) ?? {};
      const summary = await seedDemo(ctx, { reset: body.reset, force: body.force });
      reply.header('cache-control', 'no-store');
      // Strip demo account secrets from the HTTP response; they are kept only for
      // internal seed logic and never sent to callers or logged.
      const safeAccounts = summary.accounts.map(({ username, address, secret }) => ({ username, address }));
      return reply.send({ ...summary, accounts: safeAccounts });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.post('/api/demo/reset', async (_req, reply) => {
    try {
      if (!config.demoMode) return reply.status(403).send({ error: 'Demo Mode is disabled', code: 'forbidden' });
      await store.reset();
      return reply.send({ ok: true, resetAt: new Date(ctx.clock()).toISOString() });
    } catch (err) {
      return sendError(reply, err);
    }
  });
}
