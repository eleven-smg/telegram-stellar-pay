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

  it('POST /api/demo/seed returns the already-seeded summary without leaking demo secrets', async () => {
    const alice = Keypair.random();
    const bob = Keypair.random();
    const carol = Keypair.random();
    const { app, store } = await makeTestApp({
      demoAccounts: { alice: alice.secret(), bob: bob.secret(), carol: carol.secret() },
    });
    const now = new Date().toISOString();
    const user = (username: string, address: string, txHash: string) => ({
      id: `usr_${username}`,
      username,
      address,
      tgHash: null,
      source: 'contract' as const,
      contractId: null,
      txHash,
      createdAt: now,
      updatedAt: now,
    });
    await store.mutate((db) => {
      db.meta.seededAt = '2026-12-22T21:06:47.664Z';
      db.meta.seedTxs = { fund_alice: 'f'.repeat(64) };
      db.users.push(user('alice', alice.publicKey(), '1'.repeat(64)), user('bob', bob.publicKey(), '2'.repeat(64)), user('carol', carol.publicKey(), '3'.repeat(64)));
      // An older unrelated tip plus the canonical seed tip ("coffee").
      db.tips.push(
        {
          id: 'tip_old', fromAddress: bob.publicKey(), fromUsername: 'bob', toUsername: 'alice', toAddress: alice.publicKey(),
          amount: '1', asset: 'TUSD', memo: 'later-user-tip', txHash: 'a'.repeat(64), createdAt: now, source: 'e2e',
        },
        {
          id: 'tip_seed', fromAddress: alice.publicKey(), fromUsername: 'alice', toUsername: 'bob', toAddress: bob.publicKey(),
          amount: '1.5', asset: 'TUSD', memo: 'coffee', txHash: 'b'.repeat(64), createdAt: now, source: 'seed',
        },
      );
      db.splits.push({
        id: 'spl_seed', token: 'seedtok', creatorUsername: 'alice', creatorAddress: alice.publicKey(), mode: 'equal',
        total: '30', asset: 'TUSD', memo: null, status: 'settled', createdAt: now, settledAt: now, source: 'seed',
        participants: [
          { username: 'alice', address: alice.publicKey(), amount: '10', status: 'paid', txHash: null, paidAt: now },
          { username: 'bob', address: bob.publicKey(), amount: '10', status: 'paid', txHash: 'c'.repeat(64), paidAt: now },
          { username: 'carol', address: carol.publicKey(), amount: '10', status: 'paid', txHash: 'd'.repeat(64), paidAt: now },
        ],
      });
      db.requests.push({
        id: 'req_seed', token: 'reqtok', creatorUsername: 'bob', creatorAddress: bob.publicKey(), amount: '4.5', asset: 'TUSD',
        memo: 'movie tickets', status: 'paid', paidByAddress: alice.publicKey(), paidByUsername: 'alice',
        txHash: 'e'.repeat(64), createdAt: now, paidAt: now, source: 'seed',
      });
      db.x402.push({
        id: 'x402_seed', resource: '/api/x402/insight', payer: alice.publicKey(), payTo: bob.publicKey(), amount: '0.05',
        asset: 'TUSD', txHash: '9'.repeat(64), nonce: 'n1', createdAt: now,
      });
    });

    const resp = await app.inject({ method: 'POST', url: '/api/demo/seed', body: {} });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body.alreadySeeded).toBe(true);
    expect(body.accounts.map((a: { username: string }) => a.username)).toEqual(['alice', 'bob', 'carol']);
    expect(body.txs).toMatchObject({
      fund_alice: 'f'.repeat(64),
      tip: 'b'.repeat(64),
      split_bob: 'c'.repeat(64),
      split_carol: 'd'.repeat(64),
      request: 'e'.repeat(64),
      x402: '9'.repeat(64),
      register_alice: '1'.repeat(64),
    });
    const raw = resp.body;
    for (const secret of [alice.secret(), bob.secret(), carol.secret()]) {
      expect(raw).not.toContain(secret);
    }
    expect(raw).not.toContain('"secret"');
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
