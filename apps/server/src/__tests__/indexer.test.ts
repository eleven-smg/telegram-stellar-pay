import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import type { ServerConfig } from '../env';
import type { UserRecord } from '../db';

const ISSUER = Keypair.fromRawEd25519Seed(createHash('sha256').update('orbitpay:test:tusd-issuer').digest()).publicKey();
const OTHER_ISSUER = Keypair.fromRawEd25519Seed(createHash('sha256').update('orbitpay:test:other-issuer').digest()).publicKey();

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

function userRecord(username: string, address: string): UserRecord {
  const now = '2026-12-29T00:00:00.000Z';
  return {
    id: `usr_${username}`,
    username,
    address,
    tgHash: null,
    source: 'demo',
    contractId: null,
    txHash: null,
    createdAt: now,
    updatedAt: now,
  };
}

async function makeTestApp(nowMs = Date.parse('2026-12-29T08:00:00.000Z')) {
  const config = makeConfig();
  const store = new MemoryStore();
  const chain = new FakeChain(config);
  const app = await buildApp({ config, store, chain, clock: () => nowMs, logger: false, rateLimit: false, serveWeb: false });
  return { config, store, chain, app };
}

/** Fixture "Horizon pages": returns payments sorted desc, newest first (mirrors Horizon shape). */
describe('Indexer reconciliation + status endpoints (P5-T2)', () => {
  it('GET /api/indexer/status reports idle state before the first sync', async () => {
    const { app } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: '/api/indexer/status' });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body).toMatchObject({
      running: false,
      intervalMs: 20000,
      lastIndexerAt: null,
      lastIndexerError: null,
      indexerCursor: null,
      lastResult: null,
    });
  });

  it('maps incoming TUSD payments to activity, filters other assets/issuers/outgoing, and dedupes across runs', async () => {
    const nowMs = Date.parse('2026-12-29T08:00:00.000Z');
    const { app, store, chain } = await makeTestApp(nowMs);
    const alice = Keypair.random().publicKey();
    const bob = Keypair.random().publicKey();
    const stranger = Keypair.random().publicKey();
    await store.mutate((db) => {
      db.users.push(userRecord('alice', alice), userRecord('bob', bob));
    });

    // Page 1 fixture: one valid incoming for alice, two invalid assets, and one outgoing alice -> stranger.
    const p1 = chain.recordPayment({
      from: chain.distributorAddress,
      to: alice,
      amount: '4.2',
      memo: 'coffee',
      createdAt: '2026-12-29T07:10:00Z',
    });
    chain.recordPayment({
      from: chain.distributorAddress,
      to: alice,
      amount: '9',
      assetCode: 'USDC',
      assetIssuer: OTHER_ISSUER,
      createdAt: '2026-12-29T07:11:00Z',
    });
    chain.recordPayment({
      from: chain.distributorAddress,
      to: alice,
      amount: '7',
      assetCode: 'TUSD',
      assetIssuer: OTHER_ISSUER,
      createdAt: '2026-12-29T07:12:00Z',
    });
    chain.recordPayment({
      from: alice,
      to: stranger,
      amount: '1',
      memo: 'outgoing',
      createdAt: '2026-12-29T07:13:00Z',
    });

    const first = await app.inject({ method: 'POST', url: '/api/indexer/sync', body: {} });
    expect(first.statusCode).toBe(200);
    const firstBody = first.json();
    expect(firstBody.ok).toBe(true);
    expect(firstBody.added).toBe(1);
    expect(firstBody.errors).toEqual([]);
    expect(firstBody.status.lastIndexerAt).toBe('2026-12-29T08:00:00.000Z');
    expect(firstBody.status.lastResult).toMatchObject({ added: 1, errors: 0 });
    expect(firstBody.status.indexerCursor).toBe('2026-12-29T07:13:00Z');

    const aliceFeed = (await app.inject({ method: 'GET', url: `/api/activity/${alice}` })).json();
    expect(aliceFeed.activity).toHaveLength(1);
    expect(aliceFeed.activity[0]).toMatchObject({
      kind: 'receive',
      direction: 'in',
      amount: '4.2',
      asset: 'TUSD',
      counterparty: chain.distributorAddress,
      memo: 'coffee',
      txHash: p1.hash,
      refId: 'indexer',
      createdAt: '2026-12-29T07:10:00Z',
    });

    // Outgoing payment from alice must not create a receive row.
    const bobFeed = (await app.inject({ method: 'GET', url: `/api/activity/${bob}` })).json();
    expect(bobFeed.activity).toHaveLength(0);

    // Re-running over the same page adds nothing (dedupe by address + txHash).
    const second = await app.inject({ method: 'POST', url: '/api/indexer/sync', body: {} });
    expect(second.json().added).toBe(0);
    expect((await app.inject({ method: 'GET', url: `/api/activity/${alice}` })).json().activity).toHaveLength(1);

    // Page 2 fixture: newer incoming payments for alice and bob.
    const p2 = chain.recordPayment({
      from: chain.distributorAddress,
      to: alice,
      amount: '2',
      memo: 'page2-alice',
      createdAt: '2026-12-29T07:20:00Z',
    });
    const p3 = chain.recordPayment({
      from: chain.distributorAddress,
      to: bob,
      amount: '0.5',
      memo: 'page2-bob',
      createdAt: '2026-12-29T07:21:00Z',
    });
    const third = await app.inject({ method: 'POST', url: '/api/indexer/sync', body: {} });
    expect(third.json().added).toBe(2);
    expect(third.json().status.indexerCursor).toBe('2026-12-29T07:21:00Z');

    const aliceAfter = (await app.inject({ method: 'GET', url: `/api/activity/${alice}` })).json().activity;
    expect(aliceAfter).toHaveLength(2);
    expect(aliceAfter.map((a: { txHash: string }) => a.txHash)).toEqual(expect.arrayContaining([p1.hash, p2.hash]));
    const bobAfter = (await app.inject({ method: 'GET', url: `/api/activity/${bob}` })).json().activity;
    expect(bobAfter).toHaveLength(1);
    expect(bobAfter[0]).toMatchObject({ kind: 'receive', amount: '0.5', txHash: p3.hash, memo: 'page2-bob' });
  });

  it('records Horizon errors in status and clears them after recovery', async () => {
    const { app, store, chain } = await makeTestApp();
    const alice = Keypair.random().publicKey();
    await store.mutate((db) => {
      db.users.push(userRecord('alice', alice));
    });

    chain.failOn('recentPayments', 'horizon timeout');
    const failed = await app.inject({ method: 'POST', url: '/api/indexer/sync', body: {} });
    expect(failed.statusCode).toBe(200);
    expect(failed.json().ok).toBe(false);
    expect(failed.json().added).toBe(0);
    expect(failed.json().errors).toEqual([{ address: alice, error: 'horizon timeout' }]);

    const status = (await app.inject({ method: 'GET', url: '/api/indexer/status' })).json();
    expect(status.lastIndexerError).toContain('horizon timeout');
    expect(status.lastResult.errors).toBe(1);

    chain.clearFailures('recentPayments');
    chain.recordPayment({ from: chain.distributorAddress, to: alice, amount: '1', memo: 'recovered' });
    const recovered = await app.inject({ method: 'POST', url: '/api/indexer/sync', body: {} });
    expect(recovered.json().ok).toBe(true);
    expect(recovered.json().added).toBe(1);
    expect(recovered.json().status.lastIndexerError).toBeNull();
  });

  it('coalesces concurrent sync requests into one Horizon scan', async () => {
    const { app, store, chain } = await makeTestApp();
    const alice = Keypair.random().publicKey();
    await store.mutate((db) => {
      db.users.push(userRecord('alice', alice));
    });
    chain.recordPayment({ from: chain.distributorAddress, to: alice, amount: '1', memo: 'once' });

    const original = chain.recentPayments.bind(chain);
    chain.recentPayments = async (address: string, limit?: number) => {
      await new Promise((r) => setTimeout(r, 25));
      return original(address, limit);
    };

    const [a, b] = await Promise.all([
      app.inject({ method: 'POST', url: '/api/indexer/sync', body: {} }),
      app.inject({ method: 'POST', url: '/api/indexer/sync', body: {} }),
    ]);
    expect(a.statusCode).toBe(200);
    expect(b.statusCode).toBe(200);
    expect(chain.recentPaymentsCalls).toHaveLength(1);
    const activity = (await app.inject({ method: 'GET', url: `/api/activity/${alice}` })).json().activity;
    expect(activity).toHaveLength(1);
  });
});
