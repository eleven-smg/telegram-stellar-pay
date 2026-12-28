import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { backendAuthMessage } from '@shared/crypto';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import type { ServerConfig } from '../env';

/** Deterministic, StrKey-valid issuer for tests (same trick FakeChain uses for identities). */
const ISSUER = Keypair.fromRawEd25519Seed(createHash('sha256').update('orbitpay:test:tusd-issuer').digest()).publicKey();
const ASSET = { code: 'TUSD', issuer: ISSUER, sac: null, decimals: 7, label: 'Test USDC (TUSD)', official: false };

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return loadConfig({
    network: 'testnet',
    registryMode: 'backend',
    asset: ASSET,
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

async function registerUser(app: Awaited<ReturnType<typeof makeTestApp>>['app'], username: string) {
  const kp = Keypair.random();
  const address = kp.publicKey();
  const ts = Date.now();
  const signature = kp.sign(Buffer.from(backendAuthMessage('register', username, address, ts), 'utf8')).toString('base64');
  const resp = await app.inject({
    method: 'POST',
    url: '/api/registry/register',
    body: { username, address, signature, timestamp: ts },
  });
  expect(resp.statusCode).toBe(201);
  return { kp, address, username };
}

describe('Tips', () => {
  it('records a verified tip and fans out activity to both sides', async () => {
    const { app, chain } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    const bob = await registerUser(app, 'bob');
    const { hash } = chain.recordPayment({ from: alice.address, to: bob.address, amount: '1.5', memo: 'coffee' });

    const resp = await app.inject({
      method: 'POST',
      url: '/api/tips',
      body: { fromAddress: alice.address, toUsername: 'bob', amount: '1.5', txHash: hash, memo: 'coffee' },
    });
    expect(resp.statusCode).toBe(201);
    expect(resp.json().tip.toUsername).toBe('bob');

    const aliceFeed = (await app.inject({ method: 'GET', url: `/api/activity/${alice.address}` })).json().activity;
    const bobFeed = (await app.inject({ method: 'GET', url: `/api/activity/${bob.address}` })).json().activity;
    expect(aliceFeed.some((a: { kind: string; direction: string }) => a.kind === 'tip' && a.direction === 'out')).toBe(true);
    expect(bobFeed.some((a: { kind: string; direction: string; counterparty: string }) => a.kind === 'tip' && a.direction === 'in' && a.counterparty === '@alice')).toBe(true);
  });

  it('rejects an unverified transaction hash', async () => {
    const { app } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    const bob = await registerUser(app, 'bob');
    const fakeHash = 'f'.repeat(64);
    const resp = await app.inject({
      method: 'POST',
      url: '/api/tips',
      body: { fromAddress: alice.address, toUsername: 'bob', amount: '1.5', txHash: fakeHash },
    });
    expect(resp.statusCode).toBe(422);
    expect(resp.json().code).toBe('tx_unverified');
  });

  it('rejects a replayed tx hash', async () => {
    const { app, chain } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    const bob = await registerUser(app, 'bob');
    const { hash } = chain.recordPayment({ from: alice.address, to: bob.address, amount: '1.5' });
    const body = { fromAddress: alice.address, toUsername: 'bob', amount: '1.5', txHash: hash };
    expect((await app.inject({ method: 'POST', url: '/api/tips', body })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/tips', body })).statusCode).toBe(409);
  });

  it('404s when the recipient has no wallet', async () => {
    const { app, chain } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    const { hash } = chain.recordPayment({ from: alice.address, to: Keypair.random().publicKey(), amount: '1' });
    const resp = await app.inject({
      method: 'POST',
      url: '/api/tips',
      body: { fromAddress: alice.address, toUsername: 'ghost', amount: '1', txHash: hash },
    });
    expect(resp.statusCode).toBe(404);
  });

  it('upgrades an indexer receive placeholder when the tip is recorded', async () => {
    const { app, store, chain } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    const bob = await registerUser(app, 'bob');
    const { hash } = chain.recordPayment({ from: alice.address, to: bob.address, amount: '0.5', memo: 'p4t2-proof' });
    // Simulate the background indexer observing bob's incoming payment before POST /api/tips.
    const { addActivity } = await import('../db');
    await store.mutate((db) => {
      addActivity(db, {
        address: bob.address,
        kind: 'receive',
        direction: 'in',
        amount: '0.5000000',
        asset: 'TUSD',
        counterparty: alice.address,
        txHash: hash,
        refId: 'indexer',
      });
    });
    const body = { fromAddress: alice.address, toUsername: 'bob', amount: '0.5', txHash: hash, memo: 'p4t2-proof' };
    const resp = await app.inject({ method: 'POST', url: '/api/tips', body });
    expect(resp.statusCode).toBe(201);
    const bobFeed = (await app.inject({ method: 'GET', url: `/api/activity/${bob.address}` })).json().activity;
    const rows = bobFeed.filter((a: { txHash: string }) => a.txHash === hash);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe('tip');
    expect(rows[0].direction).toBe('in');
    // The transaction is still recorded only once: a replay is rejected.
    expect((await app.inject({ method: 'POST', url: '/api/tips', body })).statusCode).toBe(409);
  });

  it('skips on-chain verification when STRICT_TX_VERIFY is off', async () => {
    const { app } = await makeTestApp({ strictTxVerify: false });
    const alice = await registerUser(app, 'alice');
    const bob = await registerUser(app, 'bob');
    const resp = await app.inject({
      method: 'POST',
      url: '/api/tips',
      body: { fromAddress: alice.address, toUsername: 'bob', amount: '2', txHash: 'e'.repeat(64) },
    });
    expect(resp.statusCode).toBe(201);
  });
});

describe('Splits', () => {
  it('equal split of 30 across alice/bob/carol is 10/10/10 including the creator', async () => {
    const { app } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    await registerUser(app, 'bob');
    await registerUser(app, 'carol');
    const resp = await app.inject({
      method: 'POST',
      url: '/api/splits',
      body: { creatorUsername: 'alice', mode: 'equal', total: '30', usernames: ['bob', 'carol'] },
    });
    expect(resp.statusCode).toBe(201);
    const split = resp.json().split;
    expect(split.participants).toHaveLength(3);
    expect(split.participants.map((p: { amount: string }) => p.amount)).toEqual(['10', '10', '10']);
    // The creator's own share is kept (paid at creation, no tx) — the other two are pending.
    const aliceShare = split.participants.find((p: { username: string }) => p.username === 'alice');
    expect(aliceShare.status).toBe('paid');
    expect(aliceShare.txHash).toBeNull();
    expect(split.participants.filter((p: { status: string }) => p.status === 'pending')).toHaveLength(2);
    expect(resp.json().pay.memo).toBe(`split:${split.token}`);
  });

  it('equal split of 10 across 3 people distributes the remainder exactly (4/3/3)', async () => {
    const { app } = await makeTestApp();
    await registerUser(app, 'alice');
    await registerUser(app, 'bob');
    await registerUser(app, 'carol');
    const resp = await app.inject({
      method: 'POST',
      url: '/api/splits',
      body: { creatorUsername: 'alice', mode: 'equal', total: '10', usernames: ['bob', 'carol'] },
    });
    const amounts = resp.json().split.participants.map((p: { amount: string }) => p.amount);
    expect(amounts.reduce((sum: number, a: string) => sum + Number(a), 0)).toBe(10);
    expect(new Set(amounts).size).toBe(2); // 4/3/3 → two distinct values
  });

  it('pays shares one by one and settles only when everyone paid', async () => {
    const { app, chain } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    const bob = await registerUser(app, 'bob');
    await registerUser(app, 'carol');
    const split = (await app.inject({
      method: 'POST',
      url: '/api/splits',
      body: { creatorUsername: 'alice', mode: 'equal', total: '30', usernames: ['bob', 'carol'] },
    })).json().split;

    const bobPay = chain.recordPayment({ from: bob.address, to: alice.address, amount: '10', memo: `split:${split.token}` });
    const first = await app.inject({
      method: 'POST',
      url: `/api/splits/${split.token}/pay`,
      body: { username: 'bob', fromAddress: bob.address, txHash: bobPay.hash },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().split.status).toBe('open');
    // alice's kept share + bob's freshly paid share = 2 paid; carol still pending.
    const paidAfterBob = first.json().split.participants.filter((p: { status: string }) => p.status === 'paid');
    expect(paidAfterBob).toHaveLength(2);
    expect(paidAfterBob.filter((p: { txHash: string | null }) => p.txHash)).toHaveLength(1);

    // Replay the same tx → conflict.
    const replay = await app.inject({
      method: 'POST',
      url: `/api/splits/${split.token}/pay`,
      body: { username: 'bob', fromAddress: bob.address, txHash: bobPay.hash },
    });
    expect(replay.statusCode).toBe(409);

    const carol = (await app.inject({ method: 'GET', url: '/api/registry/entries' })).json();
    void carol;
    // Find carol's address through the split participants (hydrated on read).
    const detail = (await app.inject({ method: 'GET', url: `/api/splits/${split.token}` })).json().split;
    const carolParticipant = detail.participants.find((p: { username: string }) => p.username === 'carol');
    const carolPay = chain.recordPayment({ from: carolParticipant.address, to: alice.address, amount: '10', memo: `split:${split.token}` });
    const second = await app.inject({
      method: 'POST',
      url: `/api/splits/${split.token}/pay`,
      body: { username: 'carol', fromAddress: carolParticipant.address, txHash: carolPay.hash },
    });
    expect(second.statusCode).toBe(200);
    expect(second.json().split.status).toBe('settled');
    expect(second.json().split.settledAt).toBeTruthy();
  });

  it('rejects paying someone else’s share', async () => {
    const { app, chain } = await makeTestApp();
    const alice = await registerUser(app, 'alice');
    const bob = await registerUser(app, 'bob');
    const mallory = Keypair.random().publicKey();
    const split = (await app.inject({
      method: 'POST',
      url: '/api/splits',
      body: { creatorUsername: 'alice', mode: 'equal', total: '30', usernames: ['bob'] },
    })).json().split;
    const pay = chain.recordPayment({ from: mallory, to: alice.address, amount: '15', memo: `split:${split.token}` });
    const resp = await app.inject({
      method: 'POST',
      url: `/api/splits/${split.token}/pay`,
      body: { username: 'bob', fromAddress: mallory, txHash: pay.hash },
    });
    expect(resp.statusCode).toBe(403);
    void bob;
  });

  it('404s for an unknown split', async () => {
    const { app } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: '/api/splits/nope' });
    expect(resp.statusCode).toBe(404);
  });
});

describe('Payment requests', () => {
  it('creates, pays once, and rejects a second payment', async () => {
    const { app, chain } = await makeTestApp();
    const bob = await registerUser(app, 'bob');
    const alice = await registerUser(app, 'alice');
    const request = (await app.inject({
      method: 'POST',
      url: '/api/requests',
      body: { creatorUsername: 'bob', creatorAddress: bob.address, amount: '4.5', memo: 'movie tickets' },
    })).json().request;
    expect(request.status).toBe('open');

    const pay = chain.recordPayment({ from: alice.address, to: bob.address, amount: '4.5', memo: `req:${request.token}` });
    const paid = await app.inject({
      method: 'POST',
      url: `/api/requests/${request.token}/pay`,
      body: { fromAddress: alice.address, txHash: pay.hash },
    });
    expect(paid.statusCode).toBe(200);
    expect(paid.json().request.status).toBe('paid');
    expect(paid.json().request.paidByUsername).toBe('alice');

    const again = await app.inject({
      method: 'POST',
      url: `/api/requests/${request.token}/pay`,
      body: { fromAddress: alice.address, txHash: pay.hash },
    });
    expect(again.statusCode).toBe(409);
  });

  it('blocks paying your own request', async () => {
    const { app, chain } = await makeTestApp();
    const bob = await registerUser(app, 'bob');
    const request = (await app.inject({
      method: 'POST',
      url: '/api/requests',
      body: { creatorUsername: 'bob', creatorAddress: bob.address, amount: '2' },
    })).json().request;
    const pay = chain.recordPayment({ from: bob.address, to: bob.address, amount: '2', memo: `req:${request.token}` });
    const resp = await app.inject({
      method: 'POST',
      url: `/api/requests/${request.token}/pay`,
      body: { fromAddress: bob.address, txHash: pay.hash },
    });
    expect(resp.statusCode).toBe(400);
  });

  it('404s for an unknown token', async () => {
    const { app } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: '/api/requests/nope' });
    expect(resp.statusCode).toBe(404);
  });
});
