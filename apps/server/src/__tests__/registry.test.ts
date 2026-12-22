import { describe, it, expect } from 'vitest';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { registryMessage } from '@shared/crypto';
import { backendAuthMessage } from '@shared/crypto';
import { buildApp } from '../app';
import { loadConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import type { ServerConfig } from '../env';

const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return loadConfig({
    network: 'testnet',
    registryMode: 'backend',
    asset: { code: 'TUSD', issuer: 'GTUSDDEMOISSUERAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', sac: null, decimals: 7, label: 'Test USDC (TUSD)', official: false },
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

/** Sign the exact backend-auth message the server verifies in backend mode. */
function backendSig(kp: ReturnType<typeof Keypair.random>, username: string, address: string, ts: number): string {
  return kp.sign(Buffer.from(backendAuthMessage('register', username, address, ts), 'utf8')).toString('base64');
}

/** Sign the exact bytes the Soroban contract verifies. */
function contractSig(kp: ReturnType<typeof Keypair.random>, username: string, tgHash: string, action: 'register' | 'rename' = 'register'): string {
  return Buffer.from(kp.sign(Buffer.from(registryMessage(username, tgHash, action)))).toString('hex');
}

describe('Health & config', () => {
  it('health reports chain status and never secrets', async () => {
    const { app, config } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: '/api/health' });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body.ok).toBe(true);
    expect(body.network).toBe('testnet');
    expect(body.demoMode).toBe(true);
    expect(body.registryMode).toBe('backend');
    expect(JSON.stringify(body)).not.toContain(config.serverSecret ?? '___none___');
  });

  it('config exposes the honest demo asset label and hides secrets', async () => {
    const { app } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: '/api/config' });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body.asset.label).toBe('Test USDC (TUSD)');
    expect(body.asset.code).toBe('TUSD');
    expect(body).not.toHaveProperty('serverSecret');
    expect(body).not.toHaveProperty('distributorSecret');
    expect(body).not.toHaveProperty('botToken');
    expect(body.botCommands).toContain('tip');
  });
});

describe('Registry — backend mode', () => {
  it('registers with a valid wallet signature', async () => {
    const { app } = await makeTestApp();
    const kp = Keypair.random();
    const address = kp.publicKey();
    const ts = Date.now();
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address, signature: backendSig(kp, 'alice', address, ts), timestamp: ts },
    });
    expect(resp.statusCode).toBe(201);
    const body = resp.json();
    expect(body.user.username).toBe('alice');
    expect(body.user.address).toBe(address);
    expect(body.mode).toBe('backend');
    expect(body.txHash).toBeNull();
  });

  it('rejects a signature from the wrong key', async () => {
    const { app } = await makeTestApp();
    const kp = Keypair.random();
    const impostor = Keypair.random();
    const ts = Date.now();
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address: kp.publicKey(), signature: backendSig(impostor, 'alice', kp.publicKey(), ts), timestamp: ts },
    });
    expect(resp.statusCode).toBe(401);
  });

  it('rejects a stale timestamp (> 10 minutes)', async () => {
    const { app } = await makeTestApp();
    const kp = Keypair.random();
    const address = kp.publicKey();
    const ts = Date.now() - 11 * 60 * 1000;
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address, signature: backendSig(kp, 'alice', address, ts), timestamp: ts },
    });
    expect(resp.statusCode).toBe(401);
  });

  it('re-registering the same name from the same wallet is a no-op', async () => {
    const { app } = await makeTestApp();
    const kp = Keypair.random();
    const address = kp.publicKey();
    const ts = Date.now();
    const body = { username: 'alice', address, signature: backendSig(kp, 'alice', address, ts), timestamp: ts };
    const first = await app.inject({ method: 'POST', url: '/api/registry/register', body });
    expect(first.statusCode).toBe(201);
    const second = await app.inject({ method: 'POST', url: '/api/registry/register', body });
    // Unchanged re-registration answers 200 (nothing was written) rather than 201.
    expect(second.statusCode).toBe(200);
    expect(second.json().unchanged).toBe(true);
  });

  it('rejects a username already owned by another wallet', async () => {
    const { app } = await makeTestApp();
    const first = Keypair.random();
    const second = Keypair.random();
    const ts = Date.now();
    await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address: first.publicKey(), signature: backendSig(first, 'alice', first.publicKey(), ts), timestamp: ts },
    });
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address: second.publicKey(), signature: backendSig(second, 'alice', second.publicKey(), ts), timestamp: ts },
    });
    expect(resp.statusCode).toBe(409);
  });

  it('rejects the same Telegram hash on a second wallet', async () => {
    const { app } = await makeTestApp();
    const first = Keypair.random();
    const second = Keypair.random();
    const tgHash = 'a'.repeat(64);
    const ts = Date.now();
    await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address: first.publicKey(), signature: backendSig(first, 'alice', first.publicKey(), ts), timestamp: ts, tgHash },
    });
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'bob', address: second.publicKey(), signature: backendSig(second, 'bob', second.publicKey(), ts), timestamp: ts, tgHash },
    });
    expect(resp.statusCode).toBe(409);
  });

  // Note: 'Alice' is NOT in this list — normalizeUsername lowercases input, so it is a valid
  // (case-insensitive) handle. Rejection cases below are genuinely invalid after normalization.
  it.each(['ab', '1alice', 'alice!', 'this_name_is_way_too_long', 'admin', 'al ice'])('rejects invalid username %s', async (username) => {
    const { app } = await makeTestApp();
    const kp = Keypair.random();
    const ts = Date.now();
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username, address: kp.publicKey(), signature: backendSig(kp, username, kp.publicKey(), ts), timestamp: ts },
    });
    expect(resp.statusCode).toBe(400);
  });

  it('rejects unknown fields (strict schema)', async () => {
    const { app } = await makeTestApp();
    const kp = Keypair.random();
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address: kp.publicKey(), signature: 'x', timestamp: Date.now(), evil: true },
    });
    expect(resp.statusCode).toBe(400);
  });

  it('resolve returns found:true after registration and found:false otherwise', async () => {
    const { app } = await makeTestApp();
    const kp = Keypair.random();
    const address = kp.publicKey();
    const ts = Date.now();
    await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address, signature: backendSig(kp, 'alice', address, ts), timestamp: ts },
    });
    const found = await app.inject({ method: 'GET', url: '/api/registry/resolve/alice' });
    expect(found.json().found).toBe(true);
    expect(found.json().user.address).toBe(address);
    const missing = await app.inject({ method: 'GET', url: '/api/registry/resolve/nobody' });
    expect(missing.json().found).toBe(false);
    expect(missing.json().user).toBeNull();
  });

  it('users endpoint 404s for an unknown wallet', async () => {
    const { app } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: `/api/users/${Keypair.random().publicKey()}` });
    expect(resp.statusCode).toBe(404);
  });
});

describe('Registry — contract mode', () => {
  const contractConfig = () => makeConfig({ registryMode: 'contract', registryContractId: CONTRACT_ID });

  it('verifies the contract signature and records the sponsored tx', async () => {
    const { app, chain, config } = await makeTestApp(contractConfig());
    expect(config.registryMode).toBe('contract');
    const kp = Keypair.random();
    const tgHash = 'b'.repeat(64);
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: {
        username: 'alice',
        address: kp.publicKey(),
        signature: contractSig(kp, 'alice', tgHash),
        tgHash,
      },
    });
    expect(resp.statusCode).toBe(201);
    const body = resp.json();
    expect(body.mode).toBe('contract');
    expect(body.txHash).toMatch(/^[0-9a-f]{64}$/);
    // FakeChain reports its own deterministic contract id for sponsored registry writes.
    expect(body.contractId).toBe(chain.contractId);
    expect(body.user.source).toBe('contract');
    const call = chain.registryCalls.find((c) => c.fn === 'registryRegister');
    expect(call).toBeDefined();
  });

  it('rejects a bad hex signature without touching the chain', async () => {
    const { app, chain } = await makeTestApp(contractConfig());
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address: Keypair.random().publicKey(), signature: 'nope', tgHash: 'c'.repeat(64) },
    });
    expect(resp.statusCode).toBe(401);
    expect(chain.registryCalls.filter((c) => c.fn === 'registryRegister')).toHaveLength(0);
  });

  it('maps a UsernameTaken contract error to 409', async () => {
    const { app, chain } = await makeTestApp(contractConfig());
    chain.failOn('registryRegister', new Error('HostError: contract error UsernameTaken'));
    const kp = Keypair.random();
    const tgHash = 'd'.repeat(64);
    const resp = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      body: { username: 'alice', address: kp.publicKey(), signature: contractSig(kp, 'alice', tgHash), tgHash },
    });
    expect(resp.statusCode).toBe(409);
  });

  it('resolve falls back to the contract when the mirror is empty', async () => {
    const { app, chain } = await makeTestApp(contractConfig());
    const target = Keypair.random().publicKey();
    chain.setRegistryName('onchain', target);
    const resp = await app.inject({ method: 'GET', url: '/api/registry/resolve/onchain' });
    expect(resp.json().found).toBe(true);
    expect(resp.json().user.address).toBe(target);
    expect(resp.json().source).toBe('contract');
  });
});

describe('Wallet & faucet', () => {
  it('wallet returns a snapshot for a funded account', async () => {
    const { app, chain } = await makeTestApp();
    const address = Keypair.random().publicKey();
    chain.createAccount(address, { xlm: '100' });
    const resp = await app.inject({ method: 'GET', url: `/api/wallet/${address}` });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body.wallet.exists).toBe(true);
    expect(body.wallet.balances.some((b: { asset: string }) => b.asset === 'TUSD')).toBe(true);
    expect(body.username).toBeNull();
  });

  it('wallet 400s for an invalid address', async () => {
    const { app } = await makeTestApp();
    const resp = await app.inject({ method: 'GET', url: '/api/wallet/NotAnAddress' });
    expect(resp.statusCode).toBe(400);
  });

  it('faucet funds a brand new account and sends demo asset when trusted', async () => {
    const { app } = await makeTestApp();
    const address = Keypair.random().publicKey();
    const resp = await app.inject({ method: 'POST', url: '/api/faucet', body: { address } });
    expect(resp.statusCode).toBe(200);
    const body = resp.json();
    expect(body.friendbot).toBe(true);
    expect(body.asset).toBe('Test USDC (TUSD)');
  });

  it('faucet rejects an invalid address', async () => {
    const { app } = await makeTestApp();
    const resp = await app.inject({ method: 'POST', url: '/api/faucet', body: { address: 'bad' } });
    expect(resp.statusCode).toBe(400);
  });
});
