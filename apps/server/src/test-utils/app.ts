import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../env';
import { createStore } from '../store';
import { FakeChain } from './fake-chain';
import { buildApp } from '../app';
import { Keypair } from '@stellar/stellar-sdk';
import type { ServerConfig } from '../env';

const here = path.dirname(fileURLToPath(import.meta.url));

// A real G address and a distributor address for x402 payTo.
const payToAddr = Keypair.random().publicKey();

export type MakeAppResult = {
  config: ServerConfig;
  store: any; // MemoryStore
  chain: FakeChain;
  app: any; // Fastify instance with inject
};

/**
 * Build a Fastify app instance wired for testing.
 *
 * Creates real keypairs so that signatures are real Stellar messages,
 * and returns `{app, store, chain, config}` ready for `app.inject()` calls.
 *
 * The returned config uses registryMode: 'backend' by default; pass
 * registryMode: 'contract' to test that branch.
 */
export async function makeApp(overrides: Partial<{
  registryMode: 'backend' | 'contract';
  assetCode: string;
  assetIssuer: string;
  sac: string | null;
  demoAccounts?: Record<'alice' | 'bob' | 'carol', string | null>;
  rateLimitMax?: number;
}> = {}): Promise<MakeAppResult> {
  // ───────── resolve base config
  const config: ServerConfig = {
    version: '1.0.0',
    network: 'testnet',
    networkPassphrase: 'Test SDF Network ; September 2015',
    horizonUrl: 'https://horizon-testnet.stellar.org',
    rpcUrl: 'https://soroban-testnet.stellar.org',
    explorerUrl: 'https://stellar.expert/explorer/testnet',
    port: 8787,
    host: '127.0.0.1',
    dataDir: path.join('/tmp', 'fake-orbitpay-data'),
    publicBaseUrl: 'http://localhost:5173',
    asset: {
      code: overrides.assetCode ?? 'USDC',
      issuer: overrides.assetIssuer ?? 'GDEMOISSUER...',
      sac: overrides.sac,
      decimals: 7,
      label: 'Test USDC (demo)',
      official: false,
    },
    registryMode: overrides.registryMode ?? 'backend',
    serverSecret: null,
    distributorSecret: null,
    botToken: null,
    demoAccounts: {
      alice: null,
      bob: null,
      carol: null,
      ...(overrides.demoAccounts ?? {}),
    },
    strictTxVerify: true,
    demoMode: true,
    judgeMode: true,
    rateLimitMax: overrides.rateLimitMax ?? 999999,
    x402: {
      payTo: payToAddr,
      price: '0.05',
      priceStroops: '500000',
      resourcePath: '/api/x402/insight',
      ttlSeconds: 180,
      description: 'OrbitPay Premium Insight — Telegram stablecoin payments briefing',
    },
  } as ServerConfig;

  // ───────── create in-memory store
  const store = new (await import('../store')).MemoryStore();

  // ───────── instantiate FakeChain
  const chain = new FakeChain(config);

  // ───────── build Fastify app
  // BuildAppOptions requires config, store, chain, clock. We provide all four.
  const app = await buildApp({
    config,
    logger: false,
    rateLimit: false,
    serveWeb: false,
    store,
    chain,
    clock: Date.now,
  } as any);

  return { config, store, chain, app };
}
