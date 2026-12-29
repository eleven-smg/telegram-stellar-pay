import {
  Asset,
  BASE_FEE,
  Contract,
  Horizon,
  Keypair,
  Memo,
  Operation,
  StrKey,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
import { parseAmount } from '@shared/money';
import type { Balance, WalletSnapshot } from '@shared/types';
import type { ServerConfig } from './env';

export interface VerifyExpectation {
  to: string;
  amount: string;
  assetCode: string;
  assetIssuer: string;
  memo?: string | null;
  from?: string | null;
}

export interface VerifyResult {
  ok: boolean;
  reason?: string;
  payer?: string;
  amount?: string;
}

export interface PaymentRecord {
  txHash: string;
  from: string;
  to: string;
  amount: string;
  assetCode: string;
  assetIssuer: string | null;
  memo: string | null;
  createdAt: string;
}

export interface RegistryRegisterInput {
  pubkeyHex: string;
  tgHashHex: string;
  username: string;
  signatureHex: string;
}

export interface RegistryRenameInput {
  pubkeyHex: string;
  newUsername: string;
  signatureHex: string;
}

export interface ChainHealth {
  horizon: boolean;
  rpc: boolean;
  latestLedger: number | null;
  error: string | null;
}

/**
 * Everything the app needs from Stellar. Implemented by StellarService against testnet and by
 * FakeChain in tests, so route logic is testable without the network.
 */
export interface Chain {
  getWallet(address: string): Promise<WalletSnapshot>;
  submitXdr(xdrBase64: string): Promise<{ hash: string }>;
  verifyPayment(hash: string, expect: VerifyExpectation): Promise<VerifyResult>;
  fundAccount(address: string): Promise<{ funded: boolean; hash?: string }>;
  sendAsset(to: string, amount: string, memo?: string | null): Promise<string>;
  /** Sign and submit a payment with an arbitrary testnet secret (used only by seeding/e2e). */
  sendFromSecret(secret: string, to: string, amount: string, memo?: string | null): Promise<string>;
  hasTrustline(address: string): Promise<boolean>;
  registryResolve(username: string): Promise<string | null>;
  registryRegister(input: RegistryRegisterInput): Promise<{ txHash: string; contractId: string }>;
  registryRename(input: RegistryRenameInput): Promise<{ txHash: string; contractId: string }>;
  recentPayments(address: string, limit?: number): Promise<PaymentRecord[]>;
  health(): Promise<ChainHealth>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class StellarService implements Chain {
  readonly horizon: Horizon.Server;
  readonly rpc: rpc.Server;
  private readonly asset: Asset;
  private readonly serverKeypair: Keypair | null;
  private readonly distributorKeypair: Keypair | null;
  private readonly contract: Contract | null;
  private accountCache = new Map<string, { account: Horizon.AccountResponse; at: number }>();

  constructor(private readonly config: ServerConfig) {
    this.horizon = new Horizon.Server(config.horizonUrl, { allowHttp: config.horizonUrl.startsWith('http://') });
    this.rpc = new rpc.Server(config.rpcUrl, { allowHttp: config.rpcUrl.startsWith('http://') });
    this.asset = new Asset(config.asset.code, config.asset.issuer || undefined);
    this.serverKeypair = config.serverSecret ? Keypair.fromSecret(config.serverSecret) : null;
    this.distributorKeypair = config.distributorSecret ? Keypair.fromSecret(config.distributorSecret) : null;
    this.contract = config.registryContractId ? new Contract(config.registryContractId) : null;
  }

  async getWallet(address: string): Promise<WalletSnapshot> {
    try {
      const account = await this.horizon.loadAccount(address);
      const balances: Balance[] = account.balances.map((b) => {
        if (b.asset_type === 'native') {
          return { asset: 'XLM', balance: b.balance, available: b.balance, limit: null, isNative: true };
        }
        const credit = b as { asset_code: string; balance: string; limit?: string };
        return {
          asset: credit.asset_code,
          balance: credit.balance,
          available: credit.balance,
          limit: credit.limit ?? null,
          isNative: false,
        };
      });
      return { address, balances, exists: true, sequence: account.sequenceNumber(), funded: true };
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      if (status === 404) {
        return { address, balances: [], exists: false, sequence: null, funded: false };
      }
      throw err;
    }
  }

  async submitXdr(xdrBase64: string): Promise<{ hash: string }> {
    const tx = TransactionBuilder.fromXDR(xdrBase64, this.config.networkPassphrase);
    // Horizon connections through some networks drop mid-request ("socket hang up"); retry
    // transient failures, but never retry definitive rejections (they will not change).
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await this.horizon.submitTransaction(tx);
        return { hash: res.hash };
      } catch (err) {
        lastError = err;
        const message = `${(err as Error).message ?? ''}${JSON.stringify((err as { response?: { data?: unknown } }).response?.data ?? '')}`;
        if (/txBadSeq|txTooLate|txInsufficient|op_no_trustline|op_under|min_balance|tx_failed/i.test(message)) throw err;
        await sleep(1200 * (attempt + 1));
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Transaction submission failed');
  }

  async verifyPayment(hash: string, expect: VerifyExpectation): Promise<VerifyResult> {
    let txRecord: Horizon.ServerApi.TransactionRecord;
    try {
      txRecord = await this.horizon.transactions().transaction(hash).call();
    } catch {
      return { ok: false, reason: 'Transaction not found on the network yet' };
    }
    if (!txRecord.successful) return { ok: false, reason: 'Transaction failed on-chain' };

    const memo = txRecord.memo_type === 'text' ? txRecord.memo : null;
    if (expect.memo && memo !== expect.memo) {
      return { ok: false, reason: `Memo mismatch (expected "${expect.memo}")` };
    }

    const ops = await this.horizon.operations().forTransaction(hash).limit(200).call();
    const wanted = parseAmount(expect.amount);
    for (const op of ops.records) {
      if (op.type !== 'payment') continue;
      const payment = op as Horizon.ServerApi.PaymentOperationRecord;
      if (payment.to !== expect.to) continue;
      if (payment.asset_type === 'native') continue;
      if (payment.asset_code !== expect.assetCode) continue;
      if (expect.assetIssuer && payment.asset_issuer !== expect.assetIssuer) continue;
      if (expect.from && payment.from !== expect.from) continue;
      if (parseAmount(payment.amount) < wanted) continue;
      return { ok: true, payer: payment.from, amount: payment.amount };
    }
    return { ok: false, reason: 'No matching payment operation in that transaction' };
  }

  async fundAccount(address: string): Promise<{ funded: boolean; hash?: string }> {
    const wallet = await this.getWallet(address);
    if (wallet.exists) return { funded: false };
    const url = `${this.config.horizonUrl}/friendbot?addr=${encodeURIComponent(address)}`;
    const res = await fetch(url);
    if (!res.ok) {
      const body = await res.text();
      if (body.includes('createAccountAlreadyExist')) return { funded: false };
      throw new Error(`Friendbot failed (${res.status})`);
    }
    const json = (await res.json()) as { hash?: string };
    return { funded: true, hash: json.hash };
  }

  async hasTrustline(address: string): Promise<boolean> {
    const wallet = await this.getWallet(address);
    return wallet.balances.some((b) => !b.isNative && b.asset === this.config.asset.code);
  }

  /** Send the configured asset from the distributor account (demo faucet / seeding). */
  async sendAsset(to: string, amount: string, memo?: string | null): Promise<string> {
    if (!this.distributorKeypair) throw new Error('DISTRIBUTOR_SECRET is not configured');
    return this.sendFromSecret(this.distributorKeypair.secret(), to, amount, memo);
  }

  async sendFromSecret(secret: string, to: string, amount: string, memo?: string | null): Promise<string> {
    const signer = Keypair.fromSecret(secret);
    const source = signer.publicKey();
    const account = await this.loadSourceAccount(source);
    let builder = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.config.networkPassphrase,
    }).addOperation(Operation.payment({ destination: to, asset: this.asset, amount }));
    if (memo) builder = builder.addMemo(Memo.text(memo.slice(0, 28)));
    const tx = builder.setTimeout(60).build();
    tx.sign(signer);
    const res = await this.horizon.submitTransaction(tx);
    this.accountCache.delete(source);
    return res.hash;
  }

  async registryResolve(username: string): Promise<string | null> {
    if (!this.contract || !this.serverKeypair) return null;
    try {
      const account = await this.loadSourceAccount(this.serverKeypair.publicKey());
      const tx = new TransactionBuilder(account, {
        fee: BASE_FEE,
        networkPassphrase: this.config.networkPassphrase,
      })
        .addOperation(this.contract.call('resolve_name', nativeToScVal(username, { type: 'string' })))
        .setTimeout(30)
        .build();
      const sim = await this.rpc.simulateTransaction(tx);
      if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) return null;
      const native = scValToNative(sim.result.retval) as Uint8Array | null;
      if (!native) return null;
      return StrKey.encodeEd25519PublicKey(Buffer.from(native));
    } catch {
      return null;
    }
  }

  /** Fee-sponsored registry write: the server submits, the contract verifies the user's signature. */
  async registryRegister(input: RegistryRegisterInput): Promise<{ txHash: string; contractId: string }> {
    return this.invokeRegistry('register', registryRegisterArgs(input));
  }

  async registryRename(input: RegistryRenameInput): Promise<{ txHash: string; contractId: string }> {
    return this.invokeRegistry('rename', registryRenameArgs(input));
  }

  private async invokeRegistry(fn: string, args: xdr.ScVal[]): Promise<{ txHash: string; contractId: string }> {
    if (!this.contract) throw new Error('Registry contract is not configured');
    if (!this.serverKeypair) throw new Error('SERVER_SECRET is not configured (needed to sponsor registration)');
    const source = this.serverKeypair.publicKey();

    // Horizon can lag a ledger or two behind, which shows up as txBadSeq/txTooLate right after
    // previous submissions. Retry with a freshly loaded sequence before giving up.
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return await this.tryInvokeRegistry(source, fn, args, attempt > 0);
      } catch (err) {
        const message = (err as Error).message;
        lastError = err as Error;
        if (!/txBadSeq|txTooLate|BadSeq|TooLate/i.test(message) || attempt === 3) break;
        await sleep(2500);
      }
    }
    throw lastError ?? new Error('Registry invocation failed');
  }

  private async tryInvokeRegistry(
    source: string,
    fn: string,
    args: xdr.ScVal[],
    forceFreshAccount: boolean,
  ): Promise<{ txHash: string; contractId: string }> {
    const account = forceFreshAccount
      ? await this.horizon.loadAccount(source)
      : await this.loadSourceAccount(source);
    this.accountCache.set(source, { account, at: Date.now() });
    const op = this.contract!.call(fn, ...args);
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.config.networkPassphrase,
    })
      .addOperation(op)
      .setTimeout(60)
      .build();

    const sim = await this.rpc.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) {
      const error = rpc.Api.isSimulationError(sim) ? sim.error : 'unknown simulation error';
      throw new Error(`Registry simulation failed: ${error}`);
    }
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(this.serverKeypair!);
    this.accountCache.delete(source);
    const sent = await this.rpc.sendTransaction(prepared);
    if (sent.status === 'ERROR') throw new Error(`Registry submission failed: ${JSON.stringify(sent.errorResult)}`);
    const hash = sent.hash;
    // Poll inclusion via Horizon. (rpc.getTransaction's response for Soroban transactions
    // contains XDR unions that this SDK version cannot parse — "Bad union switch" — while
    // Horizon's classic transaction records parse reliably.)
    for (let i = 0; i < 60; i++) {
      await sleep(2000);
      try {
        const record = await this.horizon.transactions().transaction(hash).call();
        if (record.successful) {
          return { txHash: hash, contractId: this.config.registryContractId as string };
        }
        throw new Error(`Registry transaction failed: ${hash}`);
      } catch (err) {
        const status = (err as { response?: { status?: number } }).response?.status;
        if (status !== 404) throw err;
      }
    }
    throw new Error(`Registry transaction ${hash} is still pending — try again in a moment`);
  }

  async recentPayments(address: string, limit = 20): Promise<PaymentRecord[]> {
    const page = await this.horizon.payments().forAccount(address).order('desc').limit(limit).call();
    const out: PaymentRecord[] = [];
    for (const rec of page.records) {
      if (rec.type !== 'payment') continue;
      const p = rec as Horizon.ServerApi.PaymentOperationRecord;
      out.push({
        txHash: p.transaction_hash,
        from: p.from,
        to: p.to,
        amount: p.amount,
        assetCode: p.asset_type === 'native' ? 'XLM' : (p.asset_code ?? ''),
        assetIssuer: p.asset_type === 'native' ? null : (p.asset_issuer ?? null),
        memo: null,
        createdAt: p.created_at,
      });
    }
    return out;
  }

  async health(): Promise<ChainHealth> {
    const result: ChainHealth = { horizon: false, rpc: false, latestLedger: null, error: null };
    try {
      await this.horizon.ledgers().order('desc').limit(1).call();
      result.horizon = true;
    } catch (err) {
      result.error = `horizon: ${(err as Error).message}`;
    }
    try {
      const info = await this.rpc.getLatestLedger();
      result.rpc = true;
      result.latestLedger = info.sequence;
    } catch (err) {
      result.error = `${result.error ? `${result.error}; ` : ''}rpc: ${(err as Error).message}`;
    }
    return result;
  }

  private async loadSourceAccount(publicKey: string): Promise<Horizon.AccountResponse> {
    const cached = this.accountCache.get(publicKey);
    if (cached && Date.now() - cached.at < 5_000) return cached.account;
    const account = await this.horizon.loadAccount(publicKey);
    this.accountCache.set(publicKey, { account, at: Date.now() });
    return account;
  }
}

export function isTransactionLike(tx: unknown): tx is Transaction {
  return tx instanceof Transaction;
}

/**
 * Soroban argument encoding for the registry contract:
 * register(pubkey: BytesN<32>, tg_hash: BytesN<32>, username: String, signature: BytesN<64>)
 */
export function registryRegisterArgs(input: RegistryRegisterInput): xdr.ScVal[] {
  return [
    xdr.ScVal.scvBytes(Buffer.from(input.pubkeyHex, 'hex')),
    xdr.ScVal.scvBytes(Buffer.from(input.tgHashHex, 'hex')),
    nativeToScVal(input.username, { type: 'string' }),
    xdr.ScVal.scvBytes(Buffer.from(input.signatureHex, 'hex')),
  ];
}

/**
 * Soroban argument encoding for the registry contract:
 * rename(pubkey: BytesN<32>, new_username: String, signature: BytesN<64>)
 */
export function registryRenameArgs(input: RegistryRenameInput): xdr.ScVal[] {
  return [
    xdr.ScVal.scvBytes(Buffer.from(input.pubkeyHex, 'hex')),
    nativeToScVal(input.newUsername, { type: 'string' }),
    xdr.ScVal.scvBytes(Buffer.from(input.signatureHex, 'hex')),
  ];
}

/** Build + sign a classic payment envelope client-side style (used by seeding and e2e scripts). */
export async function buildSignedPaymentXdr(opts: {
  horizonUrl: string;
  networkPassphrase: string;
  secret: string;
  destination: string;
  amount: string;
  assetCode: string;
  assetIssuer: string;
  memo?: string | null;
}): Promise<string> {
  const horizon = new Horizon.Server(opts.horizonUrl, { allowHttp: opts.horizonUrl.startsWith('http://') });
  const kp = Keypair.fromSecret(opts.secret);
  const account = await horizon.loadAccount(kp.publicKey());
  let builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: opts.networkPassphrase }).addOperation(
    Operation.payment({ destination: opts.destination, asset: new Asset(opts.assetCode, opts.assetIssuer), amount: opts.amount }),
  );
  if (opts.memo) builder = builder.addMemo(Memo.text(opts.memo.slice(0, 28)));
  const tx = builder.setTimeout(120).build();
  tx.sign(kp);
  return tx.toXDR();
}

/** Build + sign a changeTrust envelope for the configured asset. */
export async function buildTrustlineXdr(opts: {
  horizonUrl: string;
  networkPassphrase: string;
  secret: string;
  assetCode: string;
  assetIssuer: string;
}): Promise<string> {
  const horizon = new Horizon.Server(opts.horizonUrl, { allowHttp: opts.horizonUrl.startsWith('http://') });
  const kp = Keypair.fromSecret(opts.secret);
  const account = await horizon.loadAccount(kp.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: opts.networkPassphrase })
    .addOperation(Operation.changeTrust({ asset: new Asset(opts.assetCode, opts.assetIssuer), limit: '1000000000' }))
    .setTimeout(120)
    .build();
  tx.sign(kp);
  return tx.toXDR();
}
