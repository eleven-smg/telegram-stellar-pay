import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keypair } from '@stellar/stellar-sdk';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';

const ISSUER = Keypair.random().publicKey();
const ASSET = { code: 'TUSD', issuer: ISSUER, sac: null, decimals: 7, label: 'Test USDC (TUSD)', official: false };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitpay-static-'));

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function makeApp() {
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><div id="root"></div><script type="module" src="./assets/app.js"></script></body></html>');
  fs.writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log("orbitpay asset");');
  const config = loadConfig({
    network: 'testnet',
    registryMode: 'backend',
    asset: ASSET,
    strictTxVerify: false,
    demoMode: true,
    judgeMode: true,
    rateLimitMax: 999_999,
    x402: { payTo: Keypair.random().publicKey(), price: '0.05', priceStroops: '500000', resourcePath: '/api/x402/insight', ttlSeconds: 180, description: 'test' },
  });
  return buildApp({
    config,
    store: new MemoryStore(),
    chain: new FakeChain(config),
    clock: Date.now,
    logger: false,
    rateLimit: false,
    serveWeb: true,
    webDistDir: dir,
  });
}

describe('Static web bundle serving', () => {
  it('serves JS assets with a JavaScript MIME type, 404s missing assets, and falls back to index.html for SPA routes', async () => {
    const app = await makeApp();
    try {
      const js = await app.inject({ method: 'GET', url: '/assets/app.js' });
      expect(js.statusCode).toBe(200);
      expect(js.headers['content-type']).toContain('javascript');
      expect(js.body).toContain('orbitpay asset');

      const missing = await app.inject({ method: 'GET', url: '/assets/missing-abc123.js' });
      expect(missing.statusCode).toBe(404);
      expect(missing.headers['content-type']).not.toContain('text/html');

      const spa = await app.inject({ method: 'GET', url: '/tip/bob' });
      expect(spa.statusCode).toBe(200);
      expect(spa.headers['content-type']).toContain('text/html');
      expect(spa.body).toContain('<div id="root">');
    } finally {
      await app.close();
    }
  });
});
