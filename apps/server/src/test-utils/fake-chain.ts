import { createHash } from 'node:crypto';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { formatStroops, parseAmount } from '@shared/money';
import type { Balance, WalletSnapshot } from '@shared/types';
import type {
  Chain,
  ChainHealth,
  PaymentRecord,
  RegistryRegisterInput,
  RegistryRenameInput,
  VerifyExpectation,
  VerifyResult,
} from '../stellar';
import type { ServerConfig } from '../env';

export interface RecordedPayment {
  hash: string;
  from: string;
  to: string;
  /** Decimal string with up to 7 decimals, e.g. "1.5". */
  amount: string;
  memo: string | null;
  assetCode: string;
  assetIssuer: string | null;
  successful: boolean;
  createdAt: string;
}

export interface RecordPaymentInput {
  /** Omit to get a deterministic generated 64-hex hash; return value tells you which was used. */
  hash?: string;
  from: string;
  to: string;
  amount: string;
  memo?: string | null;
  assetCode?: string;
  assetIssuer?: string | null;
  /** Set false to emulate a failed transaction (verifyPayment reports "failed on-chain"). */
  successful?: boolean;
  createdAt?: string;
}

export interface RegistryCall {
  fn: 'registryResolve' | 'registryRegister' | 'registryRename';
  input: unknown;
}

interface FakeAccountPrivate {
  address: string;
  /** Native balance in stroops. */
  xlm: bigint;
  trustlines: Map<string, { issuer: string; limit: bigint; balance: bigint }>;
  sequence: number;
}

export type FailKey =
  | 'getWallet'
  | 'submitXdr'
  | 'verifyPayment'
  | 'fundAccount'
  | 'sendAsset'
  | 'sendFromSecret'
  | 'hasTrustline'
  | 'registryResolve'
  | 'registryRegister'
  | 'registryRename'
  | 'recentPayments'
  | 'health';

/**
 * Offline, deterministic stand-in for StellarService.
 *
 * Tests record the payments they expect to be verified (`recordPayment`) and can make any
 * individual chain call fail (`failOn`) to exercise error paths without touching a network.
 */
export class FakeChain implements Chain {
  // Publicly accessible for test visibility
  readonly accounts = new Map<string, FakeAccountPrivate>();
  readonly payments: RecordedPayment[] = [];
  readonly registryCalls: RegistryCall[] = [];
  readonly submitXdrCalls: string[] = [];
  readonly recentPaymentsCalls: string[] = [];

  /** xdr string -> hash, pre-registered by tests so submitXdr can emulate a real submission. */
  readonly xdrRegistry = new Map<string, string>();
  /** username -> address, canned answers for registryResolve. */
  readonly registryNames = new Map<string, string>();
  readonly failures = new Map<FailKey, string | Error>();
  nextHashSeq = 0;

  /** Deterministic identities so snapshots and assertions are stable across runs. */
  readonly distributorAddress: string;
  readonly contractId: string;

  constructor(private readonly config: ServerConfig) {
    // Deterministic identities so snapshots and assertions are stable across runs.
    const seedBytes = (label: string) => createHash('sha256').update(`orbitpay:test:${label}`).digest();
    this.distributorAddress = Keypair.fromRawEd25519Seed(seedBytes('fake-distributor')).publicKey();
    this.contractId = StrKey.encodeContract(seedBytes('fake-registry'));
    this.ensureAccount(this.distributorAddress, { xlm: '1000000' });
    const dist = this.accounts.get(this.distributorAddress);
    dist?.trustlines.set(this.config.asset.code, {
      issuer: this.config.asset.issuer,
      limit: parseAmount('100000'),
      balance: parseAmount('10000'),
    });
  }

  // ------------------------------------------------------------- test controls

  /** Make the next call to `method` (and every call after) throw, or reject with the given error. */
  failOn(method: FailKey, error: string | Error = `${method} failed in FakeChain`): void {
    this.failures.set(method, error);
  }

  clearFailures(method?: FailKey): void {
    if (method) this.failures.delete(method);
    else this.failures.clear();
  }

  /** Pre-register a signed XDR string so submitXdr(xdr) resolves to `hash`. */
  registerXdr(xdr: string, hash: string): void {
    this.xdrRegistry.set(xdr, hash);
  }

  /** Canned on-chain username resolution for registryResolve. */
  setRegistryName(username: string, address: string | null): void {
    if (address === null) this.registryNames.delete(username.toLowerCase());
    else this.registryNames.set(username.toLowerCase(), address);
  }

  /**
   * Record a payment that verifyPayment can later confirm. Mirrors what Horizon would return
   * for a successful payment operation. Returns the hash the test must submit to the API.
   */
  recordPayment(input: RecordPaymentInput): { hash: string } {
    const hash = input.hash ?? this.nextHash();
    const payment: RecordedPayment = {
      hash: hash.toLowerCase(),
      from: input.from,
      to: input.to,
      amount: input.amount,
      memo: input.memo ?? null,
      assetCode: input.assetCode ?? this.config.asset.code,
      assetIssuer: input.assetIssuer === undefined ? this.config.asset.issuer : input.assetIssuer,
      successful: input.successful ?? true,
      createdAt: input.createdAt ?? new Date().toISOString(),
    };
    this.payments.push(payment);
    return { hash: payment.hash };
  }

  /** Create (or top up) an account so getWallet/hasTrustline have something to report. */
  createAccount(address: string, opts: { xlm?: string; asset?: string } = {}): FakeAccountPrivate {
    const account = this.ensureAccount(address);
    if (opts.xlm) account.xlm += parseAmount(opts.xlm);
    if (opts.asset) {
      const tl = account.trustlines.get(this.config.asset.code);
      if (tl) tl.balance += parseAmount(opts.asset);
    }
    return account;
  }

  // ------------------------------------------------------------- Chain impl

  async getWallet(address: string): Promise<WalletSnapshot> {
    this.fail('getWallet');
    const account = this.accounts.get(address);
    if (!account) return { address, balances: [], exists: false, sequence: null, funded: false };
    const balances: Balance[] = [
      { asset: 'XLM', balance: formatStroops(account.xlm), available: formatStroops(account.xlm), limit: null, isNative: true },
    ];
    for (const [code, tl] of account.trustlines) {
      balances.push({
        asset: code,
        balance: formatStroops(tl.balance),
        available: formatStroops(tl.balance),
        limit: formatStroops(tl.limit),
        isNative: false,
      });
    }
    return { address, balances, exists: true, sequence: String(account.sequence), funded: true };
  }

  async submitXdr(xdrBase64: string): Promise<{ hash: string }> {
    this.fail('submitXdr');
    this.submitXdrCalls.push(xdrBase64);
    const hash = this.xdrRegistry.get(xdrBase64);
    if (!hash) throw new Error('fake transaction was not submitted to the network (call chain.registerXdr first)');
    return { hash };
  }

  /** Mirrors StellarService.verifyPayment: memo must match, payment must be >= expected, etc. */
  async verifyPayment(hash: string, expect: VerifyExpectation): Promise<VerifyResult> {
    this.fail('verifyPayment');
    const payment = this.payments.find((p) => p.hash === hash.toLowerCase());
    if (!payment) return { ok: false, reason: 'Transaction not found on the network yet' };
    if (!payment.successful) return { ok: false, reason: 'Transaction failed on-chain' };
    if (expect.memo && payment.memo !== expect.memo) {
      return { ok: false, reason: `Memo mismatch (expected "${expect.memo}")` };
    }
    if (payment.to !== expect.to) return { ok: false, reason: 'No matching payment operation in that transaction' };
    if (payment.assetCode !== expect.assetCode) return { ok: false, reason: 'No matching payment operation in that transaction' };
    if (expect.assetIssuer && payment.assetIssuer !== expect.assetIssuer) {
      return { ok: false, reason: 'No matching payment operation in that transaction' };
    }
    if (expect.from && payment.from !== expect.from) return { ok: false, reason: 'No matching payment operation in that transaction' };
    // Real implementation accepts payments that are at least the expected amount.
    if (parseAmount(payment.amount) < parseAmount(expect.amount)) {
      return { ok: false, reason: 'No matching payment operation in that transaction' };
    }
    return { ok: true, payer: payment.from, amount: payment.amount };
  }

  /** Friendbot stand-in: creates the account with XLM and a trustline for the demo asset. */
  async fundAccount(address: string): Promise<{ funded: boolean; hash?: string }> {
    this.fail('fundAccount');
    if (this.accounts.has(address)) return { funded: false };
    this.ensureAccount(address);
    return { funded: true, hash: this.nextHash() };
  }

  async hasTrustline(address: string): Promise<boolean> {
    this.fail('hasTrustline');
    return this.accounts.get(address)?.trustlines.has(this.config.asset.code) ?? false;
  }

  /** Send the configured asset from the fake distributor account. */
  async sendAsset(to: string, amount: string, memo: string | null = null): Promise<string> {
    this.fail('sendAsset');
    return this.send(this.distributorAddress, to, amount, memo);
  }

  async sendFromSecret(secret: string, to: string, amount: string, memo: string | null = null): Promise<string> {
    this.fail('sendFromSecret');
    const signer = Keypair.fromSecret(secret); // throws on an invalid secret, like the real service
    return this.send(signer.publicKey(), to, amount, memo);
  }

  async registryResolve(username: string): Promise<string | null> {
    this.fail('registryResolve');
    this.registryCalls.push({ fn: 'registryResolve', input: username });
    return this.registryNames.get(username.toLowerCase()) ?? null;
  }

  async registryRegister(input: RegistryRegisterInput): Promise<{ txHash: string; contractId: string }> {
    this.fail('registryRegister');
    this.registryCalls.push({ fn: 'registryRegister', input });
    return { txHash: this.nextHash(), contractId: this.contractId };
  }

  async registryRename(input: RegistryRenameInput): Promise<{ txHash: string; contractId: string }> {
    this.fail('registryRename');
    this.registryCalls.push({ fn: 'registryRename', input });
    return { txHash: this.nextHash(), contractId: this.contractId };
  }

  async recentPayments(address: string, limit = 20): Promise<PaymentRecord[]> {
    this.fail('recentPayments');
    this.recentPaymentsCalls.push(address);
    return this.payments
      .filter((p) => p.from === address || p.to === address)
      .slice(-limit)
      .reverse()
      .map((p) => ({
        txHash: p.hash,
        from: p.from,
        to: p.to,
        amount: p.amount,
        assetCode: p.assetCode,
        assetIssuer: p.assetIssuer,
        memo: p.memo,
        createdAt: p.createdAt,
      }));
  }

  async health(): Promise<ChainHealth> {
    this.fail('health');
    return { horizon: true, rpc: true, latestLedger: 1234567, error: null };
  }

  // ------------------------------------------------------------- internal helpers

  /** Convenience so tests can write `chain.fail('getWallet')` but internal methods use it too. */
  fail(method: FailKey): void {
    const failure = this.failures.get(method);
    if (!failure) return;
    if (failure instanceof Error) throw failure;
    throw new Error(failure);
  }

  /** Deterministic, schema-valid (64 lowercase hex) transaction hashes. */
  nextHash(): string {
    this.nextHashSeq += 1;
    return this.nextHashSeq.toString(16).padStart(64, '0');
  }

  /** Ensure an account exists (deterministic initial balances). Returns the existing one if created. */
  ensureAccount(address: string, opts: { xlm?: string } = {}): FakeAccountPrivate {
    let account = this.accounts.get(address);
    if (account) return account;
    account = {
      address,
      xlm: parseAmount(opts.xlm ?? '10000'),
      trustlines: new Map(),
      sequence: 100,
    };
    account.trustlines.set(this.config.asset.code, {
      issuer: this.config.asset.issuer,
      limit: parseAmount('1000000'),
      balance: 0n,
    });
    this.accounts.set(address, account);
    return account;
  }

  /** Send a payment from one account to another, recording it as a transaction. */
  send(from: string, to: string, amount: string, memo: string | null): string {
    const sender = this.ensureAccount(from);
    const recipient = this.ensureAccount(to);
    const stroops = parseAmount(amount);
    const tl = sender.trustlines.get(this.config.asset.code);
    if (tl && tl.balance >= stroops) tl.balance -= stroops;
    const recipientTl = recipient.trustlines.get(this.config.asset.code) ?? {
      issuer: this.config.asset.issuer,
      limit: parseAmount('1000000'),
      balance: 0n,
    };
    recipient.trustlines.set(this.config.asset.code, { ...recipientTl, balance: recipientTl.balance + stroops });
    sender.sequence += 1;
    const hash = this.nextHash();
    this.payments.push({
      hash,
      from,
      to,
      amount: formatStroops(stroops),
      memo,
      assetCode: this.config.asset.code,
      assetIssuer: this.config.asset.issuer,
      successful: true,
      createdAt: new Date().toISOString(),
    });
    return hash;
  }
}
