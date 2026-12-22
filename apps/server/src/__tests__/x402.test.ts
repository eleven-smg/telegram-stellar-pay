import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Memo,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-sdk';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import type { ServerConfig } from '../env';

/** Deterministic, StrKey-valid issuer for tests (Asset constructor validates it). */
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
    x402: {
      payTo: Keypair.random().publicKey(),
      price: '0.05',
      priceStroops: '500000',
      resourcePath: '/api/x402/insight',
      ttlSeconds: 180,
      description: 'test insight',
    },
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

/** Build + sign a real payment envelope the way an x402 client would. */
function buildSignedPayment(opts: {
  payer: ReturnType<typeof Keypair.random>;
  payTo: string;
  amount: string;
  issuer: string;
  memo: string;
}): { xdr: string; hash: string } {
  const account = {
    accountId: () => opts.payer.publicKey(),
    sequenceNumber: () => '100',
    incrementSequenceNumber: () => undefined,
  } as unknown as Horizon.AccountResponse;
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: 'Test SDF Network ; September 2015' })
    .addOperation(
      Operation.payment({
        destination: opts.payTo,
        asset: new Asset('TUSD', opts.issuer),
        amount: opts.amount,
      }),
    )
    .addMemo(Memo.text(opts.memo))
    .setTimeout(60)
    .build();
  tx.sign(opts.payer);
  return { xdr: tx.toXDR(), hash: tx.hash().toString('hex') };
}

function paymentHeader(xdr: string): string {
  return Buffer.from(
    JSON.stringify({ x402Version: 1, scheme: 'exact', network: 'stellar-testnet', payload: { transaction: xdr } }),
  ).toString('base64');
}

async function getChallenge(app: Awaited<ReturnType<typeof makeTestApp>>['app']) {
  const resp = await app.inject({ method: 'GET', url: '/api/x402/insight' });
  expect(resp.statusCode).toBe(402);
  const body = resp.json();
  expect(body.x402Version).toBe(1);
  const offer = body.accepts[0];
  expect(offer.scheme).toBe('exact');
  expect(offer.network).toBe('stellar-testnet');
  return { resp, body, offer };
}

describe('x402 paid insight', () => {
  it('GET without payment returns a well-formed 402 challenge', async () => {
    const { app, config } = await makeTestApp();
    const { body, offer } = await getChallenge(app);
    expect(offer.maxAmountRequired).toBe('500000');
    expect(offer.payTo).toBe(config.x402.payTo);
    expect(offer.asset).toContain('TUSD');
    expect(offer.extra.nonce).toMatch(/^[0-9a-f]{16}$/);
    expect(offer.extra.memo).toBe(`x402:${offer.extra.nonce}`);
    expect(body.error).toBeTruthy();
  });

  it('pays with a signed envelope and returns the insight + receipt header', async () => {
    const { app, chain, config } = await makeTestApp();
    const payer = Keypair.random();
    const { offer } = await getChallenge(app);
    const { xdr, hash } = buildSignedPayment({
      payer,
      payTo: config.x402.payTo,
      amount: '0.05',
      issuer: ISSUER,
      memo: offer.extra.memo,
    });
    chain.registerXdr(xdr, hash);
    chain.recordPayment({ hash, from: payer.publicKey(), to: config.x402.payTo, amount: '0.05', memo: offer.extra.memo });

    const resp = await app.inject({
      method: 'POST',
      url: '/api/x402/insight',
      headers: { 'X-PAYMENT': paymentHeader(xdr) },
    });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body.title).toContain('Telegram');
    expect(body.receipt.txHash).toBe(hash);
    expect(body.receipt.amount).toContain('0.05');

    const receiptHeader = resp.headers['x-payment-response'];
    expect(receiptHeader).toBeTruthy();
    const decoded = JSON.parse(Buffer.from(String(receiptHeader), 'base64').toString('utf8'));
    expect(decoded.success).toBe(true);
    expect(decoded.transaction).toBe(hash);
    expect(decoded.nonce).toBe(offer.extra.nonce);
  });

  it('rejects a replayed nonce', async () => {
    const { app, chain, config } = await makeTestApp();
    const payer = Keypair.random();
    const { offer } = await getChallenge(app);
    const { xdr, hash } = buildSignedPayment({
      payer,
      payTo: config.x402.payTo,
      amount: '0.05',
      issuer: ISSUER,
      memo: offer.extra.memo,
    });
    chain.registerXdr(xdr, hash);
    chain.recordPayment({ hash, from: payer.publicKey(), to: config.x402.payTo, amount: '0.05', memo: offer.extra.memo });
    const header = paymentHeader(xdr);
    expect((await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': header } })).statusCode).toBe(200);
    const replay = await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': header } });
    expect(replay.statusCode).toBe(409);
  });

  it('rejects the wrong destination, asset and amount', async () => {
    const { app, chain, config } = await makeTestApp();
    const payer = Keypair.random();
    const { offer } = await getChallenge(app);

    // Wrong destination (rejected before any submission).
    const wrongPayTo = Keypair.random().publicKey();
    const wrongTo = buildSignedPayment({ payer, payTo: wrongPayTo, amount: '0.05', issuer: ISSUER, memo: offer.extra.memo });
    chain.registerXdr(wrongTo.xdr, wrongTo.hash);
    const r1 = await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': paymentHeader(wrongTo.xdr) } });
    expect(r1.statusCode).toBe(400);
    expect(r1.json().error).toMatch(/destination/i);

    // Wrong asset (native XLM instead of TUSD).
    const account = { accountId: () => payer.publicKey(), sequenceNumber: () => '100', incrementSequenceNumber: () => undefined } as unknown as Horizon.AccountResponse;
    const nativeTx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: 'Test SDF Network ; September 2015' })
      .addOperation(Operation.payment({ destination: config.x402.payTo, asset: Asset.native(), amount: '0.05' }))
      .addMemo(Memo.text(offer.extra.memo))
      .setTimeout(60)
      .build();
    nativeTx.sign(payer);
    const nativeXdr = nativeTx.toXDR();
    chain.registerXdr(nativeXdr, nativeTx.hash().toString('hex'));
    const r2 = await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': paymentHeader(nativeXdr) } });
    expect(r2.statusCode).toBe(400);

    // Too small.
    const small = buildSignedPayment({ payer, payTo: config.x402.payTo, amount: '0.01', issuer: ISSUER, memo: offer.extra.memo });
    chain.registerXdr(small.xdr, small.hash);
    chain.recordPayment({ hash: small.hash, from: payer.publicKey(), to: config.x402.payTo, amount: '0.01', memo: offer.extra.memo });
    const r3 = await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': paymentHeader(small.xdr) } });
    expect(r3.statusCode).toBe(400);
    void config;
  });

  it('rejects an unknown nonce', async () => {
    const { app, chain, config } = await makeTestApp();
    const payer = Keypair.random();
    const { xdr } = buildSignedPayment({ payer, payTo: config.x402.payTo, amount: '0.05', issuer: ISSUER, memo: 'x402:deadbeefdeadbeef' });
    chain.registerXdr(xdr, 'a'.repeat(64));
    const resp = await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': paymentHeader(xdr) } });
    expect(resp.statusCode).toBe(400);
    expect(resp.json().error).toMatch(/nonce/i);
  });

  it('rejects an expired nonce', async () => {
    // ttlSeconds -5 → the nonce is already expired when the challenge is issued.
    const { app, chain, config } = await makeTestApp({
      x402: { payTo: Keypair.random().publicKey(), price: '0.05', priceStroops: '500000', resourcePath: '/api/x402/insight', ttlSeconds: -5, description: 'test' },
    });
    const payer = Keypair.random();
    const { offer } = await getChallenge(app);
    const { xdr, hash } = buildSignedPayment({ payer, payTo: config.x402.payTo, amount: '0.05', issuer: ISSUER, memo: offer.extra.memo });
    chain.registerXdr(xdr, hash);
    chain.recordPayment({ hash, from: payer.publicKey(), to: config.x402.payTo, amount: '0.05', memo: offer.extra.memo });
    const resp = await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': paymentHeader(xdr) } });
    expect(resp.statusCode).toBe(400);
    expect(resp.json().error).toMatch(/expir/i);
  });

  it('rejects a malformed X-PAYMENT header', async () => {
    const { app } = await makeTestApp();
    await getChallenge(app);
    const bad = await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': 'not-base64-json' } });
    expect(bad.statusCode).toBe(400);
    const wrongVersion = await app.inject({
      method: 'POST',
      url: '/api/x402/insight',
      headers: { 'X-PAYMENT': Buffer.from(JSON.stringify({ x402Version: 99, scheme: 'exact', network: 'stellar-testnet', payload: { transaction: 'x'.repeat(40) } })).toString('base64') },
    });
    expect(wrongVersion.statusCode).toBe(400);
  });

  it('stores the receipt and exposes it via /api/x402/receipts', async () => {
    const { app, chain, config } = await makeTestApp();
    const payer = Keypair.random();
    const { offer } = await getChallenge(app);
    const { xdr, hash } = buildSignedPayment({ payer, payTo: config.x402.payTo, amount: '0.05', issuer: ISSUER, memo: offer.extra.memo });
    chain.registerXdr(xdr, hash);
    chain.recordPayment({ hash, from: payer.publicKey(), to: config.x402.payTo, amount: '0.05', memo: offer.extra.memo });
    await app.inject({ method: 'POST', url: '/api/x402/insight', headers: { 'X-PAYMENT': paymentHeader(xdr) } });

    const receipts = (await app.inject({ method: 'GET', url: '/api/x402/receipts' })).json();
    expect(receipts.receipts).toHaveLength(1);
    expect(receipts.receipts[0].txHash).toBe(hash);
    expect(receipts.offer.price).toBe('0.05');
  });
});
