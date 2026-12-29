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
import { registerIndexerRoutes } from './routes/indexer';

export interface BuildAppOptions extends AppContext {
  logger?: boolean;
  /** Disable rate limiting in tests. */
  rateLimit?: boolean;
  /** Serve apps/web/dist when present (default true). */
  serveWeb?: boolean;
  /** Override the built web bundle directory (used by tests). */
  webDistDir?: string;
}

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger ? { level: process.env.LOG_LEVEL || 'info' } : false,
    bodyLimit: 200 * 1024,
    trustProxy: true,
  });

  const allowedOrigins = new Set<string>();
  for (const candidate of [
    opts.config.publicBaseUrl,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:8787',
    'http://127.0.0.1:8787',
  ]) {
    try {
      allowedOrigins.add(new URL(candidate).origin);
    } catch {
      // ignore malformed publicBaseUrl
    }
  }
  await app.register(cors, {
    origin: (origin, cb) => {
      // Non-browser clients omit Origin; allow same-origin/dev origins only.
      if (!origin || allowedOrigins.has(origin)) return cb(null, true);
      cb(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-PAYMENT', 'X-Telegram-Init-Data'],
    exposedHeaders: ['X-PAYMENT-RESPONSE'],
  });

  if (opts.rateLimit !== false) {
    await app.register(rateLimit, {
      max: opts.config.rateLimitMax,
      timeWindow: '1 minute',
      allowList: (req) => req.url === '/api/health',
      // @fastify/rate-limit throws the returned error; attach statusCode so the global error
      // handler answers 429 (a plain object without statusCode would surface as a 500).
      errorResponseBuilder: (_req, context) => {
        const err = new Error('Too many requests — slow down a little') as Error & { statusCode: number; code: string };
        err.statusCode = context.statusCode;
        err.code = 'rate_limited';
        return err;
      },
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
  registerIndexerRoutes(app, ctx);

  app.get('/api', async () => ({
    name: 'OrbitPay — Telegram Stellar Pay API',
    version: opts.config.version,
    docs: 'See README.md and JUDGE_GUIDE.md',
  }));

  if (opts.serveWeb !== false) {
    const webDist = opts.webDistDir ?? path.join(ROOT_DIR, 'apps/web/dist');
    const indexFile = path.join(webDist, 'index.html');
    if (fs.existsSync(indexFile)) {
      // wildcard: true serves assets present on disk even if the bundle was rebuilt after server
      // start (wildcard: false snapshots filenames at boot). Missing asset paths must 404 as
      // real 404s — falling back to index.html with 200 makes module scripts fail MIME checks.
      await app.register(fastifyStatic, { root: webDist, prefix: '/', wildcard: true });
      app.setNotFoundHandler((req, reply) => {
        const pathname = (req.url.split('?')[0] ?? '').toLowerCase();
        if (req.url.startsWith('/api/')) {
          return reply.status(404).send({ error: 'Endpoint not found', code: 'not_found' });
        }
        if (pathname.startsWith('/assets/') || /\.[a-z0-9]{2,8}$/.test(pathname)) {
          return reply.status(404).type('text/plain').send('Asset not found');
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
