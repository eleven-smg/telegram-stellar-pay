import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Keypair, Transaction, TransactionBuilder } from '@stellar/stellar-base';
import { backendAuthMessage, registryMessage, tgIdToHash } from '@shared/crypto';
import * as api from '../lib/api';
import { buildPaymentTx, submitTransaction, StellarError } from '../lib/stellar';
import { buildRegisterBody } from '../lib/register';
import {
  getStartParam,
  getTelegram,
  getTelegramInitData,
  getTelegramUser,
  haptic,
  initTelegram,
  isTelegram,
} from '../lib/telegram';
import {
  SECRET_STORAGE_KEY,
  clearWallet,
  createWallet,
  importWallet,
  loadWallet,
  secretToWallet,
} from '../lib/wallet';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  } as Storage;
}

function setWindow(value: unknown): void {
  (globalThis as unknown as { window?: unknown }).window = value;
}

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
  delete (globalThis as unknown as { document?: unknown }).document;
  vi.restoreAllMocks();
});

describe('browser wallet store', () => {
  let storage: Storage;
  beforeEach(() => {
    storage = memoryStorage();
    setWindow({ localStorage: storage });
  });

  it('creates, persists, reloads, imports and clears a wallet secret locally', () => {
    const created = createWallet();
    expect(created.address).toMatch(/^G[A-Z2-7]{55}$/);
    expect(created.secret).toMatch(/^S[A-Z2-7]{55}$/);
    expect(storage.getItem(SECRET_STORAGE_KEY)).toBe(created.secret);

    const loaded = loadWallet();
    expect(loaded).toEqual(created);

    const imported = importWallet(created.secret);
    expect(imported).toEqual(created);
    expect(importWallet('not-a-secret')).toBeNull();
    expect(secretToWallet('')).toBeNull();

    clearWallet();
    expect(loadWallet()).toBeNull();
  });

  it('degrades gracefully when storage is unavailable', () => {
    setWindow({});
    const wallet = createWallet();
    expect(wallet.address).toMatch(/^G/);
    expect(loadWallet()).toBeNull();
    clearWallet();
  });
});

describe('Telegram Mini App adapter', () => {
  it('reads initData, user and start_param, and binds theme/haptics safely', () => {
    const ready = vi.fn();
    const expand = vi.fn();
    const setProperty = vi.fn();
    const dataset: Record<string, string> = {};
    setWindow({
      Telegram: {
        WebApp: {
          initData: 'auth_date=1&hash=abc',
          initDataUnsafe: {
            user: { id: 42, first_name: 'Ada', username: 'ada_tg' },
            start_param: 'tip_bob',
          },
          themeParams: { bg_color: '#10142b' },
          colorScheme: 'dark',
          ready,
          expand,
          onEvent: vi.fn(),
          HapticFeedback: { notificationOccurred: vi.fn() },
        },
      },
    });
    (globalThis as unknown as { document?: unknown }).document = {
      documentElement: { style: { setProperty }, dataset },
    };

    expect(getTelegramInitData()).toBe('auth_date=1&hash=abc');
    expect(getTelegramUser()).toMatchObject({ id: 42, username: 'ada_tg' });
    expect(getStartParam()).toBe('tip_bob');
    expect(isTelegram()).toBe(true);
    expect(getTelegram()).not.toBeNull();

    initTelegram();
    expect(ready).toHaveBeenCalledOnce();
    expect(expand).toHaveBeenCalledOnce();
    expect(setProperty).toHaveBeenCalledWith('--tg-bg', '#10142b');
    expect(dataset.colorScheme).toBe('dark');
    expect(() => haptic({ type: 'success' })).not.toThrow();
  });

  it('returns null/no-ops outside Telegram', () => {
    setWindow({});
    expect(getTelegram()).toBeNull();
    expect(getTelegramUser()).toBeNull();
    expect(getTelegramInitData()).toBeNull();
    expect(getStartParam()).toBeNull();
    expect(isTelegram()).toBe(false);
    expect(() => initTelegram()).not.toThrow();
    expect(() => haptic({ style: 'light' })).not.toThrow();
  });
});

describe('API client', () => {
  it('attaches X-Telegram-Init-Data when running inside Telegram and maps API errors', async () => {
    setWindow({ Telegram: { WebApp: { initData: 'auth_date=1&hash=abc', ready: vi.fn(), expand: vi.fn() } } });
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers['X-Telegram-Init-Data']).toBe('auth_date=1&hash=abc');
      return new Response(JSON.stringify({ ok: true, version: '1.0.0' }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const health = await api.getHealth();
    expect(health.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();

    const err = api.toApiError(429, { error: 'Slow down', code: 'rate_limited' });
    expect(err.status).toBe(429);
    expect(err.code).toBe('rate_limited');
    expect(err.message).toBe('Slow down');
  });
});

describe('registration proof builder', () => {
  const baseConfig = {
    network: 'testnet' as const,
    networkPassphrase: 'Test SDF Network ; September 2015',
    horizonUrl: 'https://horizon-testnet.stellar.org',
    rpcUrl: 'https://soroban-testnet.stellar.org',
    explorerUrl: 'https://stellar.expert/explorer/testnet',
    asset: { code: 'TUSD', issuer: 'GBUBF6EDPL7PMGC3LS74MFCRMHLUXCTSYQCPTV7DGNHLS2YSCLAEBVVB', sac: null, decimals: 7, label: 'Test USDC (TUSD)', official: false },
    xlmLabel: 'XLM',
    registryContractId: null,
    registryMode: 'backend' as const,
    botUsername: null,
    publicBaseUrl: 'http://localhost:5173',
    demoMode: true,
    judgeMode: true,
    version: '1.0.0',
    maxSplitParticipants: 20,
    assetMode: 'demo' as const,
    x402: { resource: '/api/x402/insight', price: '0.05', priceStroops: '500000', payTo: '', asset: null, description: '' },
    botCommands: [],
  };

  it('signs a backend-mode registration and derives tgHash from the Telegram user id', async () => {
    const kp = Keypair.random();
    setWindow({
      Telegram: {
        WebApp: {
          initData: 'x=1',
          initDataUnsafe: { user: { id: 777, username: 'tg_user' } },
          ready: vi.fn(),
          expand: vi.fn(),
        },
      },
    });
    const body = await buildRegisterBody({
      config: baseConfig,
      secret: kp.secret(),
      address: kp.publicKey(),
      username: 'tg_user',
    });
    expect(body.tgHash).toBe(await tgIdToHash(777));
    expect(body.timestamp).toBeTypeOf('number');
    const message = backendAuthMessage('register', 'tg_user', kp.publicKey(), body.timestamp!);
    expect(kp.verify(Buffer.from(message), Buffer.from(body.signature, 'base64'))).toBe(true);
  });

  it('signs a contract-mode registration over the registry message', async () => {
    const kp = Keypair.random();
    setWindow({});
    const body = await buildRegisterBody({
      config: { ...baseConfig, registryMode: 'contract', registryContractId: 'CBG7LS2UPURXQPYUAQMGSGP6HUHL2RB7YI7JAANFUXCTALOBPN5TLI75' },
      secret: kp.secret(),
      address: kp.publicKey(),
      username: 'alice',
    });
    expect(body.timestamp).toBeUndefined();
    expect(body.tgHash).toMatch(/^[0-9a-f]{64}$/);
    const message = registryMessage('alice', body.tgHash!, 'register');
    expect(kp.verify(Buffer.from(message), Buffer.from(body.signature, 'hex'))).toBe(true);
  });
});

describe('Stellar client transaction building (P2-T2)', () => {
  it('builds, signs and verifies a classic TUSD payment with memo', async () => {
    const kp = Keypair.random();
    const dest = Keypair.random();
    const issuer = Keypair.random().publicKey();
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ account_id: kp.publicKey(), sequence: '12345', balances: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const passphrase = 'Test SDF Network ; September 2015';
    const signed = await buildPaymentTx({
      horizonUrl: 'https://horizon-testnet.stellar.org',
      networkPassphrase: passphrase,
      secret: kp.secret(),
      destination: dest.publicKey(),
      amount: '1.25',
      assetCode: 'TUSD',
      assetIssuer: issuer,
      memo: 'orbitpay-test',
    });

    const tx = TransactionBuilder.fromXDR(signed.xdr, passphrase) as Transaction;
    expect(tx.sequence).toBe('12346');
    expect(tx.memo.type).toBe('text');
    expect(tx.memo.value?.toString()).toBe('orbitpay-test');
    expect(tx.signatures).toHaveLength(1);
    const op = tx.operations[0]!;
    expect(op.type).toBe('payment');
    if (op.type === 'payment') {
      expect(op.destination).toBe(dest.publicKey());
      expect(op.asset.code).toBe('TUSD');
      expect(op.asset.issuer).toBe(issuer);
      expect(op.amount).toBe('1.2500000');
    }
    expect(signed.hash).toBe(Buffer.from(tx.hash()).toString('hex'));
    expect(kp.verify(tx.hash(), tx.signatures[0]!.signature())).toBe(true);
  });

  it('maps Horizon rejection codes into a readable StellarError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            title: 'Transaction Failed',
            extras: { result_codes: { transaction: 'tx_failed', operations: ['op_underfunded'] } },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    await expect(submitTransaction('https://horizon-testnet.stellar.org', 'AAAA')).rejects.toMatchObject({
      name: 'StellarError',
      status: 400,
      codes: ['tx_failed', 'op_underfunded'],
    });
    await expect(submitTransaction('https://horizon-testnet.stellar.org', 'AAAA')).rejects.toBeInstanceOf(StellarError);
  });
});
