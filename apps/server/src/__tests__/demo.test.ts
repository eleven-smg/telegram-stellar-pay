import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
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
  return { config, store, chain, app };
}

describe('Demo / Judge Mode endpoints', () => {
  it('GET /api/demo/status reports mode, seed state and counts (never secrets)', async () => {
    const { app, config } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: '/api/demo/status' });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body.demoMode).toBe(true);
    expect(body.judgeMode).toBe(true);
    expect(body.seeded).toBe(false);
    expect(body.counts.users).toBe(0);
    const raw = JSON.stringify(body);
    expect(raw).not.toContain(config.serverSecret ?? '___none___');
    expect(raw).not.toContain('ALICE_SECRET');
  });

  it('POST /api/demo/seed is refused when Judge Mode is off', async () => {
    const { app } = await makeTestApp({ judgeMode: false });
    const resp = await app.inject({ method: 'POST', url: '/api/demo/seed', body: {} });
    expect(resp.statusCode).toBe(403);
  });

  it('POST /api/demo/seed fails loudly when demo secrets are missing', async () => {
    // NOTE: dotenv loads the real .env during tests, so explicitly blank the demo secrets —
    // otherwise this would try to seed against testnet with the developer's real keys.
    const { app } = await makeTestApp({ demoAccounts: { alice: null, bob: null, carol: null } });
    const resp = await app.inject({ method: 'POST', url: '/api/demo/seed', body: {} });
    // seedDemo throws a 503 demo_not_configured because no ALICE/BOB/CAROL secrets exist.
    expect(resp.statusCode).toBe(503);
    expect(resp.json().code).toBe('demo_not_configured');
  });

  it('POST /api/demo/reset clears the store while Demo Mode is on', async () => {
    const { app, store } = await makeTestApp();
    await store.mutate((db) => {
      db.users.push({
        id: 'usr_1',
        username: 'alice',
        address: 'G'.repeat(56),
        tgHash: null,
        source: 'demo',
        contractId: null,
        txHash: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });
    const resp = await app.inject({ method: 'POST', url: '/api/demo/reset', body: {} });
    expect(resp.statusCode).toBe(200);
    expect((await store.read()).users).toHaveLength(0);
  });

  it('POST /api/demo/reset is refused when Demo Mode is off', async () => {
    const { app } = await makeTestApp({ demoMode: false });
    const resp = await app.inject({ method: 'POST', url: '/api/demo/reset', body: {} });
    expect(resp.statusCode).toBe(403);
  });
});

describe('Indexer reconciliation', () => {
  it('adds incoming payments exactly once and ignores outgoing ones', async () => {
    const { chain, store, config } = await makeTestApp();
    const { syncPayments } = await import('../indexer');
    const alice = Keypair.random().publicKey();
    const stranger = Keypair.random().publicKey();
    chain.createAccount(alice, { xlm: '10' });
    await store.mutate((db) => {
      db.users.push({
        id: 'usr_alice',
        username: 'alice',
        address: alice,
        tgHash: null,
        source: 'demo',
        contractId: null,
        txHash: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });

    // One incoming payment (distributor → alice) and one outgoing (alice → stranger).
    chain.recordPayment({ from: chain.distributorAddress, to: alice, amount: '3' });
    chain.recordPayment({ from: alice, to: stranger, amount: '2' });

    const first = await syncPayments({ config, store, chain, clock: Date.now });
    expect(first.added).toBe(1);
    const db = await store.read();
    const received = db.activity.filter((a) => a.address === alice && a.kind === 'receive');
    expect(received).toHaveLength(1);
    expect(received[0]?.amount).toBe('3');

    // Running again must not duplicate (dedupe by address+txHash).
    const second = await syncPayments({ config, store, chain, clock: Date.now });
    expect(second.added).toBe(0);
    expect((await store.read()).activity.filter((a) => a.address === alice && a.kind === 'receive')).toHaveLength(1);
  });
});
