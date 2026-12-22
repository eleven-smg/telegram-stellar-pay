import {
  Account,
  Asset,
  BASE_FEE,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-base';
import { parseAmount } from '@shared/money';
import type { Balance } from '@shared/types';
import { toBase64, toHex } from './bytes';

/**
 * Client-side Stellar helpers: load accounts from Horizon, build + sign + submit
 * classic payments with @stellar/stellar-base, and turn Horizon 400s into readable
 * errors (from `extras.result_codes`).
 */

export class StellarError extends Error {
  readonly status?: number;
  readonly codes?: string[];

  constructor(message: string, opts: { status?: number; codes?: string[] } = {}) {
    super(message);
    this.name = 'StellarError';
    this.status = opts.status;
    this.codes = opts.codes;
  }
}

const NETWORK_ERROR = "Can't reach Stellar Horizon. Check your connection and try again.";

interface HorizonBalance {
  asset_type: string;
  balance?: string;
  asset_code?: string;
  asset_issuer?: string;
  limit?: string;
}

export interface HorizonAccount {
  address: string;
  sequence: string;
  balances: Balance[];
}

/** Load an account from Horizon. Returns null when the account does not exist (404). */
export async function loadHorizonAccount(horizonUrl: string, address: string): Promise<HorizonAccount | null> {
  const base = horizonUrl.replace(/\/$/, '');
  let res: Response;
  try {
    res = await fetch(`${base}/accounts/${encodeURIComponent(address)}`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new StellarError(NETWORK_ERROR);
  }
  if (res.status === 404) return null;
  if (!res.ok) {
    const detail = await readHorizonError(res);
    throw new StellarError(detail.message, { status: res.status, codes: detail.codes });
  }
  const data = (await res.json().catch(() => null)) as
    | { sequence?: string; account_id?: string; balances?: HorizonBalance[] }
    | null;
  if (!data?.sequence) throw new StellarError('Horizon returned an unexpected account response');
  return {
    address: data.account_id ?? address,
    sequence: data.sequence,
    balances: parseBalances(data.balances ?? []),
  };
}

function parseBalances(raw: HorizonBalance[]): Balance[] {
  const out: Balance[] = [];
  for (const b of raw) {
    if (b.asset_type === 'native') {
      out.push({ asset: 'XLM', balance: b.balance ?? '0', available: b.balance ?? '0', limit: null, isNative: true });
    } else {
      out.push({
        asset: b.asset_code ?? '?',
        balance: b.balance ?? '0',
        available: b.balance ?? '0',
        limit: b.limit ?? null,
        isNative: false,
      });
    }
  }
  return out;
}

/** XLM balance (stroops) of a loaded account, or 0. */
export function xlmBalance(account: HorizonAccount): bigint {
  const native = account.balances.find((b) => b.isNative);
  return native ? parseAmount(native.balance, { allowZero: true }) : 0n;
}

/** Balance (stroops) of a specific asset code, or null when there is no trustline. */
export function assetBalance(account: HorizonAccount, code: string): bigint | null {
  const found = account.balances.find((b) => !b.isNative && b.asset === code);
  return found ? parseAmount(found.balance, { allowZero: true }) : null;
}

// ------------------------------------------------------------------ build + sign + submit

export interface PaymentRequestOptions {
  horizonUrl: string;
  networkPassphrase: string;
  secret: string;
  destination: string;
  /** Decimal amount string, e.g. "1.5". */
  amount: string;
  assetCode: string;
  assetIssuer: string;
  memo?: string | null;
  timeoutSeconds?: number;
}

export interface SignedTransaction {
  xdr: string;
  hash: string;
}

/** Build + sign a classic asset payment. Throws StellarError when the source is unfunded. */
export async function buildPaymentTx(opts: PaymentRequestOptions): Promise<SignedTransaction> {
  const source = Keypair.fromSecret(opts.secret);
  const account = await loadHorizonAccount(opts.horizonUrl, source.publicKey());
  if (!account) {
    throw new StellarError('This wallet has not been funded on Stellar testnet yet. Use “Get test funds” first.');
  }
  const asset = new Asset(opts.assetCode, opts.assetIssuer);
  let builder = new TransactionBuilder(new Account(source.publicKey(), account.sequence), {
    fee: BASE_FEE,
    networkPassphrase: opts.networkPassphrase || Networks.TESTNET,
  })
    .addOperation(Operation.payment({ destination: opts.destination, asset, amount: opts.amount }))
    .setTimeout(opts.timeoutSeconds ?? 120);
  if (opts.memo) builder = builder.addMemo(Memo.text(opts.memo));
  const tx = builder.build();
  tx.sign(source);
  return { xdr: tx.toXDR(), hash: toHex(tx.hash()) };
}

export interface ChangeTrustOptions {
  horizonUrl: string;
  networkPassphrase: string;
  secret: string;
  assetCode: string;
  assetIssuer: string;
  limit?: string;
}

/** Build + sign a changeTrust operation so the wallet can hold the demo asset. */
export async function buildChangeTrustTx(opts: ChangeTrustOptions): Promise<SignedTransaction> {
  const source = Keypair.fromSecret(opts.secret);
  const account = await loadHorizonAccount(opts.horizonUrl, source.publicKey());
  if (!account) {
    throw new StellarError('Fund the wallet with test XLM first, then set up the trustline.');
  }
  const asset = new Asset(opts.assetCode, opts.assetIssuer);
  const tx = new TransactionBuilder(new Account(source.publicKey(), account.sequence), {
    fee: BASE_FEE,
    networkPassphrase: opts.networkPassphrase || Networks.TESTNET,
  })
    .addOperation(Operation.changeTrust({ asset, limit: opts.limit ?? '1000000000' }))
    .setTimeout(120)
    .build();
  tx.sign(source);
  return { xdr: tx.toXDR(), hash: toHex(tx.hash()) };
}

interface HorizonErrorBody {
  title?: string;
  detail?: string;
  extras?: { result_codes?: { transaction?: string; operations?: string[] } };
}

async function readHorizonError(res: Response): Promise<{ message: string; codes: string[] }> {
  let body: HorizonErrorBody | null = null;
  try {
    body = (await res.json()) as HorizonErrorBody;
  } catch {
    body = null;
  }
  const codes: string[] = [];
  const txCode = body?.extras?.result_codes?.transaction;
  if (txCode && txCode !== 'tx_success') codes.push(txCode);
  for (const op of body?.extras?.result_codes?.operations ?? []) codes.push(op);
  return { message: describeHorizonError(body, res.status, codes), codes };
}

const RESULT_CODE_MESSAGES: Record<string, string> = {
  tx_bad_seq: 'The wallet fell out of sync (bad sequence). Try again — the app will reload the latest sequence.',
  tx_bad_auth: 'The network rejected this wallet’s signature.',
  tx_insufficient_balance: 'Not enough XLM to pay the network fee. Get test funds first.',
  tx_insufficient_fee: 'The network fee was too low. Try again.',
  tx_too_late: 'The transaction expired before it reached the network. Try again.',
  tx_too_early: 'The transaction was submitted too early. Try again.',
  tx_missing_operation: 'The transaction had no operations.',
  tx_bad_mirror_auth: 'Network authentication problem — try again.',
  tx_failed: 'The transaction failed on the network.',
  tx_internal_error: 'Horizon hit an internal error. Try again in a moment.',
  op_underfunded: 'Insufficient balance for this payment.',
  op_src_no_trust: 'This wallet has no trustline for the asset yet — set one up first.',
  op_no_trust: 'The sender has no trustline for this asset.',
  op_no_trustline: 'A trustline for this asset does not exist yet.',
  op_no_destination: 'The recipient account does not exist on Stellar yet (they need to be funded first).',
  op_no_issuer: 'The asset issuer does not exist on this network.',
  op_line_full: 'The recipient cannot hold any more of this asset.',
  op_malformed: 'The network rejected the payment details.',
  op_low_reserve: 'Not enough XLM to cover the account reserve.',
  op_not_supported: 'This operation is not supported by the network.',
  opTooManySignatures: 'Too many signatures on this transaction.',
  op_inner_transaction_Malformed: 'The inner transaction was malformed.',
};

/** Turn a Horizon error body into one readable sentence. */
export function describeHorizonError(body: HorizonErrorBody | null, status: number, codes: string[]): string {
  for (const code of codes) {
    const mapped = RESULT_CODE_MESSAGES[code];
    if (mapped) return mapped;
  }
  if (codes.length) return `The network rejected the transaction (${codes.join(', ')}).`;
  if (body?.detail) return body.detail;
  if (body?.title) return body.title;
  if (status === 429) return 'Stellar Horizon is rate limiting right now — wait a few seconds and try again.';
  return `Stellar transaction failed (HTTP ${status}).`;
}

/** Submit a signed XDR envelope to Horizon. Returns the transaction hash. */
export async function submitTransaction(horizonUrl: string, xdr: string): Promise<string> {
  const base = horizonUrl.replace(/\/$/, '');
  let res: Response;
  try {
    res = await fetch(`${base}/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ tx: xdr }).toString(),
    });
  } catch {
    throw new StellarError(NETWORK_ERROR);
  }
  if (!res.ok) {
    const detail = await readHorizonError(res);
    throw new StellarError(detail.message, { status: res.status, codes: detail.codes });
  }
  const data = (await res.json().catch(() => null)) as { hash?: string } | null;
  if (!data?.hash) throw new StellarError('Horizon accepted the transaction but returned no hash.');
  return data.hash;
}

/** Build, sign and submit a payment in one step. */
export async function sendPayment(opts: PaymentRequestOptions): Promise<string> {
  const signed = await buildPaymentTx(opts);
  return submitTransaction(opts.horizonUrl, signed.xdr);
}

/** Build, sign and submit a changeTrust in one step. */
export async function changeTrust(opts: ChangeTrustOptions): Promise<string> {
  const signed = await buildChangeTrustTx(opts);
  return submitTransaction(opts.horizonUrl, signed.xdr);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Poll Horizon until the account exists (friendbot can take a few seconds). */
export async function waitForAccount(horizonUrl: string, address: string, attempts = 15, delayMs = 1200): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    const account = await loadHorizonAccount(horizonUrl, address);
    if (account) return true;
    await sleep(delayMs);
  }
  return false;
}

/** Signature helpers used by the registry flow (hex + base64 of an ed25519 signature). */
export function signHex(secret: string, message: Uint8Array): string {
  return toHex(Keypair.fromSecret(secret).sign(message as any));
}

export function signBase64(secret: string, message: string): string {
  const bytes = new TextEncoder().encode(message);
  return toBase64(Keypair.fromSecret(secret).sign(bytes as any));
}