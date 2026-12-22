import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { ROOT_DIR } from './env';
import type { AppContext } from './context';
import { HttpError } from './lib';
import { registerCoreRoutes } from './routes/core';
import { registerPaymentRoutes } from './routes/payments';
import { registerX402Routes } from './routes/x402';
import { registerDemoRoutes } from './routes/demo';
import { registerBotRoutes } from './routes/bot';

export interface BuildAppOptions extends AppContext {
  logger?: boolean;
  /** Disable rate limiting in tests. */
  rateLimit?: boolean;
  /** Serve apps/web/dist when present (default true). */
  serveWeb?: boolean;
}

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger ? { level: process.env.LOG_LEVEL || 'info' } : false,
    bodyLimit: 200 * 1024,
    trustProxy: true,
  });

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-PAYMENT'],
    exposedHeaders: ['X-PAYMENT-RESPONSE'],
  });

  if (opts.rateLimit !== false) {
    await app.register(rateLimit, {
      max: opts.config.rateLimitMax,
      timeWindow: '1 minute',
      allowList: (req) => req.url === '/api/health',
      errorResponseBuilder: () => ({ error: 'Too many requests — slow down a little', code: 'rate_limited' }),
    });
  }

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) {
      return reply.status(err.status).send({ error: err.message, code: err.code, details: err.details });
    }
    const e = err as Error & { statusCode?: number };
    const status = typeof e.statusCode === 'number' ? e.statusCode : 500;
    if (status >= 500) app.log.error({ err: { message: e.message, name: e.name } }, 'unhandled error');
    return reply.status(status).send({
      error: status >= 500 ? 'Internal server error' : e.message,
      code: status === 429 ? 'rate_limited' : 'error',
    });
  });

  const ctx: AppContext = { config: opts.config, store: opts.store, chain: opts.chain, clock: opts.clock };

  registerCoreRoutes(app, ctx);
  registerPaymentRoutes(app, ctx);
  registerX402Routes(app, ctx);
  registerDemoRoutes(app, ctx);
  registerBotRoutes(app, ctx);

  app.get('/api', async () => ({
    name: 'OrbitPay — Telegram Stellar Pay API',
    version: opts.config.version,
    docs: 'See README.md and JUDGE_GUIDE.md',
  }));

  if (opts.serveWeb !== false) {
    const indexFile = path.join(ROOT_DIR, 'apps/web/dist/index.html');
    if (fs.existsSync(indexFile)) {
      await app.register(fastifyStatic, { root: path.dirname(indexFile), prefix: '/', wildcard: false });
      app.setNotFoundHandler((req, reply) => {
        if (req.url.startsWith('/api/')) {
          return reply.status(404).send({ error: 'Endpoint not found', code: 'not_found' });
        }
        return reply.type('text/html').send(fs.readFileSync(indexFile));
      });
    } else {
      app.setNotFoundHandler((req, reply) => {
        if (req.url.startsWith('/api/')) {
          return reply.status(404).send({ error: 'Endpoint not found', code: 'not_found' });
        }
        return reply
          .status(404)
          .type('text/html')
          .send('<h1>OrbitPay API is running</h1><p>The Mini App bundle was not found. Run <code>pnpm build</code> and restart, or use the Vite dev server on :5173.</p>');
      });
    }
  }

  return app;
}
