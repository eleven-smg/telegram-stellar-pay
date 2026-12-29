import { describe, it, expect } from 'vitest';
import { Keypair } from '@stellar/stellar-sdk';
import { backendAuthMessage, tgIdToHash } from '@shared/crypto';
import { buildApp } from '../app';
import { loadConfig, type ServerConfig } from '../env';
import { MemoryStore } from '../store';
import { FakeChain } from '../test-utils/fake-chain';
import { signTelegramInitData, verifyTelegramInitData } from '../telegram-auth';

const BOT_TOKEN = '123456:TEST-TOKEN';

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return loadConfig({
    network: 'testnet',
    registryMode: 'backend',
    asset: {
      code: 'TUSD',
      issuer: 'GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB',
      sac: null,
      decimals: 7,
      label: 'Test USDC (TUSD)',
      official: false,
    },
    strictTxVerify: true,
    demoMode: true,
    judgeMode: true,
    rateLimitMax: 999,
    botToken: BOT_TOKEN,
    x402: {
      payTo: Keypair.random().publicKey(),
      price: '0.05',
      priceStroops: '500000',
      resourcePath: '/api/x402/insight',
      ttlSeconds: 180,
      description: 'test',
    },
    ...overrides,
  });
}

function makeInitData(nowSeconds = Math.floor(Date.now() / 1000), token = BOT_TOKEN): string {
  return signTelegramInitData(
    {
      auth_date: String(nowSeconds),
      query_id: 'AAHtest',
      user: JSON.stringify({ id: 123456, first_name: 'Tess', username: 'tess_tg' }),
    },
    token,
  );
}

describe('Telegram Mini App initData validation (HMAC-SHA256)', () => {
  it('accepts a correctly signed payload and extracts the Telegram user', () => {
    const now = 1_800_000_000;
    const result = verifyTelegramInitData(makeInitData(now), BOT_TOKEN, { now });
    expect(result.ok).toBe(true);
    expect(result.user).toMatchObject({ id: 123456, username: 'tess_tg' });
    expect(result.authDate).toBe(now);
  });

  it('rejects tampered, expired, future and wrongly signed payloads', () => {
    const now = 1_800_000_000;
    const valid = makeInitData(now);

    const tampered = valid.replace('tess_tg', 'mallory');
    expect(verifyTelegramInitData(tampered, BOT_TOKEN, { now })).toMatchObject({ ok: false });

    const expired = makeInitData(now - 25 * 60 * 60);
    expect(verifyTelegramInitData(expired, BOT_TOKEN, { now })).toMatchObject({ ok: false, reason: 'Telegram initData has expired' });

    const future = makeInitData(now + 3600);
    expect(verifyTelegramInitData(future, BOT_TOKEN, { now })).toMatchObject({ ok: false, reason: 'Telegram auth_date is in the future' });

    const wrongKey = makeInitData(now, '999:OTHER-TOKEN');
    expect(verifyTelegramInitData(wrongKey, BOT_TOKEN, { now })).toMatchObject({ ok: false });
    expect(verifyTelegramInitData('', BOT_TOKEN, { now })).toMatchObject({ ok: false });
  });

  it('requires verified initData for registration when a bot token is configured', async () => {
    const config = makeConfig();
    const store = new MemoryStore();
    const chain = new FakeChain(config);
    const app = await buildApp({ config, store, chain, clock: Date.now, logger: false, rateLimit: false, serveWeb: false });

    const kp = Keypair.random();
    const username = 'tg_guard';
    const timestamp = Date.now();
    const signature = kp.sign(Buffer.from(backendAuthMessage('register', username, kp.publicKey(), timestamp))).toString('base64');
    const body = { username, address: kp.publicKey(), signature, timestamp, source: 'miniapp' };

    const missing = await app.inject({ method: 'POST', url: '/api/registry/register', body });
    expect(missing.statusCode).toBe(401);
    expect(missing.json().code).toBe('telegram_auth_failed');

    const forged = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      headers: { 'x-telegram-init-data': makeInitData(Math.floor(Date.now() / 1000), '999:OTHER-TOKEN') },
      body,
    });
    expect(forged.statusCode).toBe(401);

    const ok = await app.inject({
      method: 'POST',
      url: '/api/registry/register',
      headers: { 'x-telegram-init-data': makeInitData() },
      body,
    });
    expect(ok.statusCode).toBe(201);
    const json = ok.json();
    expect(json.user.username).toBe(username);
    expect(json.user.tgHash).toBe(await tgIdToHash(123456));
  });
});
