import type { FastifyInstance } from 'fastify';
import { indexerStatus, syncPayments } from '../indexer';
import { sendError } from '../lib';
import type { AppContext } from '../context';

export function registerIndexerRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/indexer/status', async (_req, reply) => {
    try {
      return reply.send(await indexerStatus(ctx));
    } catch (err) {
      return sendError(reply, err);
    }
  });

  /** Manual reconciliation run (the background indexer also runs every interval). */
  app.post('/api/indexer/sync', async (_req, reply) => {
    try {
      const result = await syncPayments(ctx);
      const status = await indexerStatus(ctx);
      return reply.send({ ok: result.errors.length === 0, ...result, status });
    } catch (err) {
      return sendError(reply, err);
    }
  });
}
