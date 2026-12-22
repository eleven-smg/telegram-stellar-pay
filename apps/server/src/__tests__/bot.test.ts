import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { backendAuthMessage, tgIdToHash } from '@shared/crypto';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import { BotEngine } from '../bot/engine';
import { DemoChat } from '../bot/demo';
import type { ServerConfig } from '../env';

const ISSUER = Keypair.fromRawEd25519Seed(createHash('sha256').update('orbitpay:test:tusd-issuer').digest()).publicKey();

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return loadConfig({
    network: 'testnet',
    registryMode: 'backend',
    asset: { code: 'TUSD', issuer: ISSUER, sac: null, decimals: 7, label: 'Test USDC (TUSD)', official: false },
    strictTxVerify: true,
    demoMode: true,
    judgeMode: true,
    rateLimitMax: 999_999,
    x402: { payTo: Keypair.random().publicKey(), price: '0.05', priceStroops: '500000', resourcePath: '/api/x402/insight', ttlSeconds: 180, description: 'test' },
    ...overrides,
  });
}

async function makeTestApp(overrides: Partial<ServerConfig> = {}) {
  const config = makeConfig(overrides);
  const store = new MemoryStore();
  const chain = new FakeChain(config);
  const app = await buildApp({ config, store, chain, clock: Date.now, logger: false, rateLimit: false, serveWeb: false });
  const ctx = { config, store, chain, clock: Date.now };
  return { config, store, chain, app, ctx, engine: new BotEngine(ctx) };
}

/** Register a user through the API so the bot engine can link them by tgId. */
async function registerLinked(app: Awaited<ReturnType<typeof makeTestApp>>['app'], username: string, tgId: string) {
  const kp = Keypair.random();
  const address = kp.publicKey();
  const ts = Date.now();
  const signature = kp.sign(Buffer.from(backendAuthMessage('register', username, address, ts), 'utf8')).toString('base64');
  const resp = await app.inject({
    method: 'POST',
    url: '/api/registry/register',
    body: { username, address, signature, timestamp: ts, tgId },
  });
  expect(resp.statusCode).toBe(201);
  return { kp, address };
}

describe('BotEngine commands', () => {
  it('/start welcomes and offers the Mini App', async () => {
    const { engine } = await makeTestApp();
    const result = await engine.handle({ text: '/start', chatId: 'c1', tgId: '1', username: 'judge' });
    expect(result.ok).toBe(true);
    expect(result.replies[0]?.text).toContain('OrbitPay');
    expect(result.replies[0]?.buttons?.some((b) => b.url)).toBe(true);
  });

  it('/help lists the commands', async () => {
    const { engine } = await makeTestApp();
    const result = await engine.handle({ text: '/help', chatId: 'c1', tgId: '1', username: 'judge' });
    expect(result.replies[0]?.text).toContain('/tip');
    expect(result.replies[0]?.text).toContain('/split');
  });

  it('/wallet without a wallet offers creation', async () => {
    const { engine } = await makeTestApp();
    const result = await engine.handle({ text: '/wallet', chatId: 'c1', tgId: '999', username: 'stranger' });
    expect(result.replies[0]?.text).toContain('wallet');
  });

  it('/tip prepares a payment link for a registered recipient', async () => {
    const { app, engine } = await makeTestApp();
    await registerLinked(app, 'bob', 'demo:bob');
    const result = await engine.handle({ text: '/tip @bob 1.5 coffee', chatId: 'c1', tgId: '1', username: 'judge' });
    expect(result.ok).toBe(true);
    const text = result.replies[0]?.text ?? '';
    expect(text).toContain('1.5');
    expect(text).toContain('@bob');
    expect(result.replies[0]?.buttons?.[0]?.url).toContain('tip');
  });

  it('/tip to an unregistered user explains why', async () => {
    const { engine } = await makeTestApp();
    const result = await engine.handle({ text: '/tip @ghost 1', chatId: 'c1', tgId: '1', username: 'judge' });
    expect(result.replies[0]?.text).toContain('ghost');
  });

  it('/tip to yourself is refused', async () => {
    const { app, engine } = await makeTestApp();
    await registerLinked(app, 'alice', 'demo:alice');
    const result = await engine.handle({ text: '/tip @alice 1', chatId: 'c1', tgId: 'demo:alice', username: 'alice' });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/yourself/i);
  });

  it('/split 30 @bob @carol creates an equal split including the creator', async () => {
    const { app, engine, store } = await makeTestApp();
    await registerLinked(app, 'alice', 'demo:alice');
    await registerLinked(app, 'bob', 'demo:bob');
    await registerLinked(app, 'carol', 'demo:carol');
    const result = await engine.handle({ text: '/split 30 @bob @carol', chatId: 'c1', tgId: 'demo:alice', username: 'alice' });
    expect(result.ok).toBe(true);
    const db = await store.read();
    const split = db.splits[db.splits.length - 1];
    expect(split).toBeDefined();
    expect(split?.mode).toBe('equal');
    expect(split?.participants.map((p) => p.username)).toEqual(['alice', 'bob', 'carol']);
    expect(result.replies[0]?.text).toContain('Split');
  });

  it('/pay creates a payment request with a shareable link', async () => {
    const { app, engine, store } = await makeTestApp();
    await registerLinked(app, 'alice', 'demo:alice');
    const result = await engine.handle({ text: '/pay 12.5 pizza', chatId: 'c1', tgId: 'demo:alice', username: 'alice' });
    expect(result.ok).toBe(true);
    const db = await store.read();
    expect(db.requests).toHaveLength(1);
    expect(db.requests[0]?.amount).toBe('12.5');
    expect(result.replies[0]?.buttons?.[0]?.url).toContain('pay');
  });

  it('unknown commands and plain text get helpful replies', async () => {
    const { engine } = await makeTestApp();
    const unknown = await engine.handle({ text: '/frobnicate', chatId: 'c1', tgId: '1', username: 'judge' });
    expect(unknown.ok).toBe(false);
    const plain = await engine.handle({ text: 'hey everyone', chatId: 'c1', tgId: '1', username: 'judge' });
    expect(plain.replies[0]?.text).toContain('/tip');
  });

  it('replies never contain undefined or NaN', async () => {
    const { engine } = await makeTestApp();
    for (const text of ['/start', '/help', '/wallet', '/balance', '/register me', '/tip', '/split', '/pay', '/nope']) {
      const result = await engine.handle({ text, chatId: 'c1', tgId: '1', username: 'judge' });
      for (const reply of result.replies) {
        expect(reply.text).not.toContain('undefined');
        expect(reply.text).not.toContain('NaN');
      }
    }
  });
});

describe('Demo Mode chat simulation', () => {
  it('POST /api/bot/simulate records the conversation and GET /api/bot/feed returns it', async () => {
    const { app } = await makeTestApp();
    const sim = await app.inject({
      method: 'POST',
      url: '/api/bot/simulate',
      body: { text: '/start', fromUsername: 'judge', fromName: 'Judge' },
    });
    expect(sim.statusCode).toBe(200);
    const body = sim.json();
    expect(body.ok).toBe(true);
    expect(body.messages.length).toBeGreaterThanOrEqual(2); // user message + bot reply
    expect(body.messages[0].kind).toBe('in');
    expect(body.messages[1].kind).toBe('out');

    const feed = (await app.inject({ method: 'GET', url: '/api/bot/feed' })).json();
    expect(feed.mode).toBe('demo');
    expect(feed.feed.length).toBe(body.messages.length);
  });

  it('simulation is disabled when Demo Mode is off', async () => {
    const { app } = await makeTestApp({ demoMode: false });
    const resp = await app.inject({
      method: 'POST',
      url: '/api/bot/simulate',
      body: { text: '/start', fromUsername: 'judge' },
    });
    expect(resp.statusCode).toBe(403);
  });

  it('DemoChat derives a stable tgId per username', () => {
    expect(DemoChat.tgIdFor('@Judge')).toBe('demo:judge');
  });

  it('tgId hashing matches the shared helper used at registration', async () => {
    const hash = await tgIdToHash('demo:alice');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(await tgIdToHash('demo:bob'));
  });
});
