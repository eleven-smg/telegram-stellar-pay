import { describe, it, expect } from 'vitest';
import { Keypair } from '@stellar/stellar-sdk';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import type { ServerConfig } from '../env';

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return loadConfig({
    network: 'testnet',
    registryMode: 'backend',
    asset: {
      code: 'TUSD',
      issuer: 'GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB',
      sac: null,
      decimals: 7,
      label: 'Test USDC (TUSD)',
      official: false,
    },
    strictTxVerify: true,
    demoMode: true,
    judgeMode: true,
    rateLimitMax: 2,
    x402: {
      payTo: Keypair.random().publicKey(),
      price: '0.05',
      priceStroops: '500000',
      resourcePath: '/api/x402/insight',
      ttlSeconds: 180,
      description: 'test',
    },
    ...overrides,
  });
}

describe('Hardening: rate limits & bot guard (P6-T1)', () => {
  it('returns 429 rate_limited after exceeding RATE_LIMIT_MAX, while /api/health stays exempt', async () => {
    const config = makeConfig({ rateLimitMax: 2 });
    const store = new MemoryStore();
    const chain = new FakeChain(config);
    const app = await buildApp({ config, store, chain, clock: Date.now, logger: false, rateLimit: true, serveWeb: false });

    for (let i = 0; i < 2; i++) {
      const ok = await app.inject({ method: 'GET', url: '/api/config' });
      expect(ok.statusCode).toBe(200);
    }
    const limited = await app.inject({ method: 'GET', url: '/api/config' });
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toMatchObject({ code: 'rate_limited' });

    // Health checks are allow-listed so monitors never get throttled.
    for (let i = 0; i < 3; i++) {
      const health = await app.inject({ method: 'GET', url: '/api/health' });
      expect(health.statusCode).toBe(200);
    }
  });

  it('POST /api/bot/simulate is refused when a live bot token is configured', async () => {
    const config = makeConfig({ demoMode: true, botToken: '123456:TEST-TOKEN' });
    const store = new MemoryStore();
    const chain = new FakeChain(config);
    const app = await buildApp({ config, store, chain, clock: Date.now, logger: false, rateLimit: false, serveWeb: false });
    const resp = await app.inject({
      method: 'POST',
      url: '/api/bot/simulate',
      body: { text: '/start', fromUsername: 'judge' },
    });
    expect(resp.statusCode).toBe(403);
    expect(resp.json().code).toBe('forbidden');
    // The feed endpoint reports polling mode, not demo mode.
    const feed = await app.inject({ method: 'GET', url: '/api/bot/feed' });
    expect(feed.statusCode).toBe(200);
    expect(feed.json().mode).toBe('polling');
    // Public config tells the web app to link to Telegram instead of simulating chat.
    const cfg = await app.inject({ method: 'GET', url: '/api/config' });
    expect(cfg.statusCode).toBe(200);
    expect(cfg.json().botMode).toBe('polling');
    expect(cfg.json().telegramAuthRequired).toBe(true);
  });

  it('rejects oversized bodies and malformed JSON without leaking internals', async () => {
    const config = makeConfig({ rateLimitMax: 999 });
    const store = new MemoryStore();
    const chain = new FakeChain(config);
    const app = await buildApp({ config, store, chain, clock: Date.now, logger: false, rateLimit: false, serveWeb: false });
    const big = await app.inject({
      method: 'POST',
      url: '/api/bot/simulate',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ text: 'x'.repeat(250_000), fromUsername: 'judge' }),
    });
    expect(big.statusCode).toBe(413);
    const bad = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      headers: { 'content-type': 'application/json' },
      payload: '{"username":',
    });
    expect(bad.statusCode).toBeGreaterThanOrEqual(400);
    expect(bad.statusCode).toBeLessThan(500);
    expect(bad.body).not.toMatch(/at .*\.ts:\d+/);
  });

  it('allows configured CORS origins and withholds the header for unknown origins', async () => {
    const config = makeConfig({ rateLimitMax: 999 });
    const store = new MemoryStore();
    const chain = new FakeChain(config);
    const app = await buildApp({ config, store, chain, clock: Date.now, logger: false, rateLimit: false, serveWeb: false });
    const allowed = await app.inject({ method: 'GET', url: '/api/config', headers: { origin: 'http://localhost:5173' } });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const evil = await app.inject({ method: 'GET', url: '/api/config', headers: { origin: 'https://evil.example' } });
    expect(evil.statusCode).toBe(200);
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });
});
