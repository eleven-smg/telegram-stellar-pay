import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { backendAuthMessage } from '@shared/crypto';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import type { ServerConfig } from '../env';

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

async function makeTestApp() {
  const config = makeConfig();
  const store = new MemoryStore();
  const chain = new FakeChain(config);
  const app = await buildApp({ config, store, chain, clock: Date.now, logger: false, rateLimit: false, serveWeb: false });
  return { app, chain };
}

type TestApp = Awaited<ReturnType<typeof makeTestApp>>['app'];

async function registerUser(app: TestApp, username: string) {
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

describe('Payment request pay info', () => {
  it('returns req:<token> as the pay memo on GET and after payment, and pays only once', async () => {
    const { app, chain } = await makeTestApp();
    const bob = await registerUser(app, 'bob');
    const alice = await registerUser(app, 'alice');
    const created = (await app.inject({
      method: 'POST',
      url: '/api/requests',
      body: { creatorUsername: 'bob', creatorAddress: bob.address, amount: '4.5', memo: 'movie tickets' },
    })).json();
    expect(created.pay.memo).toBe(`req:${created.request.token}`);

    const fetched = await app.inject({ method: 'GET', url: `/api/requests/${created.request.token}` });
    expect(fetched.statusCode).toBe(200);
    expect(fetched.json().pay.to).toBe(bob.address);
    expect(fetched.json().pay.memo).toBe(`req:${created.request.token}`);

    // Pay using the memo returned by GET (the real web client flow).
    const pay = chain.recordPayment({ from: alice.address, to: bob.address, amount: '4.5', memo: fetched.json().pay.memo });
    const paid = await app.inject({
      method: 'POST',
      url: `/api/requests/${created.request.token}/pay`,
      body: { fromAddress: alice.address, txHash: pay.hash },
    });
    expect(paid.statusCode).toBe(200);
    expect(paid.json().request.status).toBe('paid');
    expect(paid.json().pay.memo).toBe(`req:${created.request.token}`);

    // A second payment (new tx) is rejected because the request is already paid.
    const second = chain.recordPayment({ from: alice.address, to: bob.address, amount: '4.5', memo: fetched.json().pay.memo });
    const again = await app.inject({
      method: 'POST',
      url: `/api/requests/${created.request.token}/pay`,
      body: { fromAddress: alice.address, txHash: second.hash },
    });
    expect(again.statusCode).toBe(409);
  });
});
