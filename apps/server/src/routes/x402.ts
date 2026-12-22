import type { FastifyInstance } from 'fastify';
import { sendError } from '../lib';
import { handleX402Request } from '../x402';
import type { AppContext } from '../context';

export function registerX402Routes(app: FastifyInstance, ctx: AppContext): void {
  const handler = async (req: { headers: Record<string, string | string[] | undefined> }, reply: import('fastify').FastifyReply) => {
    try {
      const result = await handleX402Request(ctx, req.headers);
      reply.status(result.status);
      for (const [key, value] of Object.entries(result.headers)) reply.header(key, value);
      return reply.send(result.body);
    } catch (err) {
      return sendError(reply, err);
    }
  };

  app.get('/api/x402/insight', handler);
  app.post('/api/x402/insight', handler);

  app.get('/api/x402/offer', async (_req, reply) => {
    return reply.send({
      x402Version: 1,
      resource: `${ctx.config.publicBaseUrl.replace(/\/$/, '')}${ctx.config.x402.resourcePath}`,
      method: 'GET',
      description: ctx.config.x402.description,
      price: ctx.config.x402.price,
      priceStroops: ctx.config.x402.priceStroops,
      payTo: ctx.config.x402.payTo,
      asset: { code: ctx.config.asset.code, issuer: ctx.config.asset.issuer, sac: ctx.config.asset.sac, label: ctx.config.asset.label },
      network: 'stellar-testnet',
      scheme: 'exact',
      flow: [
        'GET /api/x402/insight → 402 with accepts[0].extra.nonce',
        'Sign a Stellar payment to payTo for maxAmountRequired with memo = extra.memo',
        'Retry with header X-PAYMENT: base64(JSON {x402Version:1, scheme:"exact", network:"stellar-testnet", payload:{transaction:<signed XDR>}})',
        'Receive 200 + X-PAYMENT-RESPONSE receipt header',
      ],
    });
  });

  app.get<{ Querystring: { address?: string; limit?: string } }>('/api/x402/receipts', async (req, reply) => {
    try {
      const db = await ctx.store.read();
      const address = req.query.address;
      const limit = Math.min(100, Number(req.query.limit ?? 25) || 25);
      const receipts = db.x402
        .filter((r) => !address || r.payer === address || r.payTo === address)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .slice(0, limit);
      return reply.send({
        receipts,
        offer: {
          resource: `${ctx.config.publicBaseUrl.replace(/\/$/, '')}${ctx.config.x402.resourcePath}`,
          price: ctx.config.x402.price,
          priceStroops: ctx.config.x402.priceStroops,
          payTo: ctx.config.x402.payTo,
          asset: { code: ctx.config.asset.code, issuer: ctx.config.asset.issuer, sac: ctx.config.asset.sac, label: ctx.config.asset.label },
          description: ctx.config.x402.description,
          network: 'stellar-testnet',
        },
      });
    } catch (err) {
      return sendError(reply, err);
    }
  });
}
