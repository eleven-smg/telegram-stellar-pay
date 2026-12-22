import { randomBytes } from 'node:crypto';
import { Asset, TransactionBuilder } from '@stellar/stellar-sdk';
import { formatStroops, parseAmount } from '@shared/money';
import { shortAddress } from '@shared/format';
import { newId } from '@shared/ids';
import type { X402Receipt } from '@shared/types';
import type { AppContext } from './context';
import { addActivity, findUserByAddress, type Db } from './db';

/**
 * x402 payment flow, wire-compatible with the x402 v1 HTTP flow:
 *
 *   1. Client requests the resource.
 *   2. Server answers `402 Payment Required` with a JSON body containing `accepts[]`.
 *      Each entry describes price, asset, payTo, timeout and a single-use `nonce`.
 *   3. Client signs a Stellar payment (destination = payTo, amount >= price, memo = "x402:<nonce>")
 *      and retries with `X-PAYMENT: base64(JSON { x402Version, scheme, network, payload })`.
 *   4. Server verifies the envelope, submits it, records a receipt and returns `200` with
 *      `X-PAYMENT-RESPONSE: base64(JSON receipt)`.
 *
 * The verifier/facilitator is implemented in-process (DECISIONS D-008) — no external facilitator
 * is required, and the resulting receipt is a real Stellar testnet transaction.
 */

export const X402_VERSION = 1;
export const X402_NETWORK = 'stellar-testnet';
export const X402_SCHEME = 'exact';
export const X402_MEMO_PREFIX = 'x402:';
export const X402_HEADER = 'x-payment';
export const X402_RESPONSE_HEADER = 'x-payment-response';

export interface PaymentEnvelopeInfo {
  hash: string;
  source: string;
  destination: string;
  amount: string;
  assetCode: string | null;
  assetIssuer: string | null;
  isNative: boolean;
  memo: string | null;
  operationCount: number;
}

export class EnvelopeError extends Error {}

/** Decode + sanity-check a signed Stellar payment envelope without touching the network. */
export function inspectPaymentEnvelope(xdrBase64: string, networkPassphrase: string): PaymentEnvelopeInfo {
  let tx;
  try {
    tx = TransactionBuilder.fromXDR(xdrBase64, networkPassphrase);
  } catch {
    throw new EnvelopeError('X-PAYMENT payload.transaction is not a valid Stellar transaction envelope');
  }
  const inner = 'innerTransaction' in tx ? tx.innerTransaction : tx;
  const ops = inner.operations;
  if (ops.length !== 1) throw new EnvelopeError('x402 payment must contain exactly one operation');
  const op = ops[0];
  if (!op || op.type !== 'payment') throw new EnvelopeError('x402 payment must be a classic payment operation');
  const asset = op.asset;
  const isNative = asset.isNative();
  const memo = inner.memo.type === 'text' ? String(inner.memo.value) : null;
  return {
    hash: tx.hash().toString('hex'),
    source: inner.source,
    destination: op.destination,
    amount: op.amount,
    assetCode: isNative ? null : asset.getCode(),
    assetIssuer: isNative ? null : asset.getIssuer(),
    isNative,
    memo,
    operationCount: ops.length,
  };
}

export interface X402PaymentPayload {
  x402Version: number;
  scheme: string;
  network: string;
  payload: { transaction: string };
}

/** Parse the `X-PAYMENT` header. Accepts the standard JSON shape and a bare base64 envelope. */
export function parsePaymentHeader(header: string): X402PaymentPayload {
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
  } catch {
    throw new EnvelopeError('X-PAYMENT is not valid base64 JSON');
  }
  const obj = decoded as Partial<X402PaymentPayload>;
  if (!obj || obj.x402Version !== X402_VERSION) throw new EnvelopeError(`Unsupported x402Version (expected ${X402_VERSION})`);
  if (obj.scheme !== X402_SCHEME) throw new EnvelopeError(`Unsupported scheme "${String(obj.scheme)}" (expected "${X402_SCHEME}")`);
  if (obj.network !== X402_NETWORK) throw new EnvelopeError(`Unsupported network "${String(obj.network)}" (expected "${X402_NETWORK}")`);
  const transaction = obj.payload?.transaction;
  if (typeof transaction !== 'string' || transaction.length < 32) {
    throw new EnvelopeError('X-PAYMENT payload.transaction is missing');
  }
  return { x402Version: obj.x402Version, scheme: obj.scheme, network: obj.network, payload: { transaction } };
}

export function x402Memo(nonce: string): string {
  return `${X402_MEMO_PREFIX}${nonce}`;
}

function resourceUrl(ctx: AppContext): string {
  return `${ctx.config.publicBaseUrl.replace(/\/$/, '')}${ctx.config.x402.resourcePath}`;
}

function assetId(ctx: AppContext): string {
  if (ctx.config.asset.sac) return ctx.config.asset.sac;
  return `${ctx.config.asset.code}:${ctx.config.asset.issuer}`;
}

/** Create a single-use nonce and return the x402 `accepts` entry for it. */
export async function issueNonce(ctx: AppContext): Promise<{ nonce: string; memo: string; expiresAt: string }> {
  const nonce = randomBytes(8).toString('hex');
  const now = ctx.clock();
  const expiresAt = new Date(now + ctx.config.x402.ttlSeconds * 1000).toISOString();
  await ctx.store.mutate((db: Db) => {
    // Opportunistic cleanup: drop nonces that expired more than an hour ago.
    const cutoff = now - 3_600_000;
    db.nonces = db.nonces.filter((n) => new Date(n.expiresAt).getTime() > cutoff);
    db.nonces.push({
      nonce,
      resource: ctx.config.x402.resourcePath,
      amount: ctx.config.x402.priceStroops,
      createdAt: new Date(now).toISOString(),
      expiresAt,
      usedAt: null,
      payer: null,
      txHash: null,
    });
  });
  return { nonce, memo: x402Memo(nonce), expiresAt };
}

export async function buildChallenge(ctx: AppContext, error?: string) {
  const { nonce, memo, expiresAt } = await issueNonce(ctx);
  return {
    x402Version: X402_VERSION,
    error: error ?? 'X-PAYMENT header is required',
    accepts: [
      {
        scheme: X402_SCHEME,
        network: X402_NETWORK,
        maxAmountRequired: ctx.config.x402.priceStroops,
        resource: resourceUrl(ctx),
        description: ctx.config.x402.description,
        mimeType: 'application/json',
        payTo: ctx.config.x402.payTo,
        maxTimeoutSeconds: ctx.config.x402.ttlSeconds,
        asset: assetId(ctx),
        extra: {
          name: ctx.config.asset.code,
          assetCode: ctx.config.asset.code,
          assetIssuer: ctx.config.asset.issuer,
          assetSac: ctx.config.asset.sac,
          assetLabel: ctx.config.asset.label,
          nonce,
          memo,
          expiresAt,
          networkPassphrase: ctx.config.networkPassphrase,
          areFeesSponsored: false,
          facilitator: 'orbitpay-in-process',
        },
      },
    ],
  };
}

export interface X402Result {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

const INSIGHT = {
  title: 'Telegram Stablecoin Payments Brief',
  subtitle: 'OrbitPay Premium Insight — illustrative briefing for demo purposes',
  sections: [
    {
      heading: 'Why chat is the distribution channel',
      body: 'Telegram has roughly a billion monthly users and already normalises sending money inside a conversation. A payment button in a chat thread removes the two biggest drop-offs in crypto payments: copying addresses and switching apps.',
    },
    {
      heading: 'Stablecoins are the product',
      body: 'Users do not want volatility in a group expense. USDC on Stellar settles in about five seconds for a fraction of a cent, which makes a $3 lunch split economically sensible — something card rails and L1 fees cannot say.',
    },
    {
      heading: 'Usernames beat addresses',
      body: 'A registry that maps @handle to a Stellar key turns "what is your address?" into "@bob". OrbitPay keeps that mapping on-chain (Soroban) with wallet signatures and fee-sponsored writes, so onboarding never requires XLM.',
    },
    {
      heading: 'Agents pay per answer',
      body: 'HTTP 402 (x402) lets an agent buy a single API response with a signed stablecoin transfer and receive a receipt it can show the user. In chat, that receipt becomes trust: a hash, an amount, and a link to the explorer.',
    },
    {
      heading: 'What to measure',
      body: 'Track settled volume per active chat, share of splits paid within 24h, and repeat tips per user. These three metrics tell you whether the product is a utility or a novelty.',
    },
  ],
  action: 'Try it: /tip @bob 1, /split 30 @bob @carol, or call this endpoint from an agent loop.',
};

export function x402ReceiptHeader(receipt: { txHash: string; payer: string; amount: string; nonce: string; network: string }) {
  return Buffer.from(
    JSON.stringify({
      success: true,
      transaction: receipt.txHash,
      network: receipt.network,
      payer: receipt.payer,
      amount: receipt.amount,
      nonce: receipt.nonce,
    }),
    'utf8',
  ).toString('base64');
}

/**
 * Handle a request to the paid resource, with or without an X-PAYMENT header.
 */
export async function handleX402Request(
  ctx: AppContext,
  headers: Record<string, string | string[] | undefined>,
): Promise<X402Result> {
  const rawHeader = headers[X402_HEADER] ?? headers['X-PAYMENT'];
  const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  if (!header) {
    const challenge = await buildChallenge(ctx);
    return {
      status: 402,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: challenge,
    };
  }

  const reject = async (status: number, message: string): Promise<X402Result> => {
    const challenge = await buildChallenge(ctx, message);
    return {
      status,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: { ...challenge, error: message },
    };
  };

  if (!ctx.config.x402.payTo) return reject(503, 'x402 payTo address is not configured');

  let envelope: PaymentEnvelopeInfo;
  try {
    const payment = parsePaymentHeader(header);
    envelope = inspectPaymentEnvelope(payment.payload.transaction, ctx.config.networkPassphrase);
  } catch (err) {
    return reject(400, (err as Error).message);
  }

  const expectedStroops = parseAmount(ctx.config.x402.price, { allowZero: true });
  const paidStroops = parseAmount(envelope.amount);

  if (envelope.isNative || envelope.assetCode !== ctx.config.asset.code || envelope.assetIssuer !== ctx.config.asset.issuer) {
    return reject(400, `Payment must be in ${ctx.config.asset.code} issued by ${ctx.config.asset.issuer}`);
  }
  if (envelope.destination !== ctx.config.x402.payTo) {
    return reject(400, 'Payment destination does not match payTo');
  }
  if (paidStroops < expectedStroops) {
    return reject(400, `Payment is too small: need ${ctx.config.x402.price} ${ctx.config.asset.code}`);
  }
  const nonce = envelope.memo?.startsWith(X402_MEMO_PREFIX) ? envelope.memo.slice(X402_MEMO_PREFIX.length) : null;
  if (!nonce) return reject(400, 'Payment memo must contain the x402 nonce from the 402 challenge');

  // Nonce must exist, be unused and unexpired at verification time.
  const db = await ctx.store.read();
  const record = db.nonces.find((n) => n.nonce === nonce);
  if (!record) return reject(400, 'Unknown x402 nonce — request a fresh 402 challenge');
  if (record.usedAt) return reject(409, 'This x402 nonce has already been used');
  if (new Date(record.expiresAt).getTime() < ctx.clock()) return reject(400, 'This x402 nonce has expired — request a fresh 402 challenge');

  // If the transaction is already recorded anywhere, it is a replay.
  const alreadyRecorded = await ctx.store.read().then((d) => d.x402.some((r) => r.txHash === envelope.hash));
  if (alreadyRecorded) return reject(409, 'This transaction has already been redeemed');

  // Submit (or recognize an already-submitted identical transaction from a prior partial attempt).
  let txHash = envelope.hash;
  try {
    const submitted = await ctx.chain.submitXdr(parsePaymentHeader(header).payload.transaction);
    txHash = submitted.hash;
  } catch (err) {
    const verified = await ctx.chain.verifyPayment(envelope.hash, {
      to: ctx.config.x402.payTo,
      amount: ctx.config.x402.price,
      assetCode: ctx.config.asset.code,
      assetIssuer: ctx.config.asset.issuer,
      memo: x402Memo(nonce),
    });
    if (!verified.ok) return reject(402, `Payment could not be settled: ${(err as Error).message}`);
  }

  const verified = await ctx.chain.verifyPayment(txHash, {
    to: ctx.config.x402.payTo,
    amount: ctx.config.x402.price,
    assetCode: ctx.config.asset.code,
    assetIssuer: ctx.config.asset.issuer,
    memo: x402Memo(nonce),
  });
  if (!verified.ok) return reject(402, `Payment verification failed: ${verified.reason ?? 'unknown'}`);

  const payer = verified.payer ?? envelope.source;
  const amount = formatStroops(paidStroops);
  const receipt: X402Receipt = {
    id: newId('x4r'),
    resource: resourceUrl(ctx),
    payer,
    payTo: ctx.config.x402.payTo,
    amount,
    asset: ctx.config.asset.code,
    txHash,
    nonce,
    createdAt: new Date(ctx.clock()).toISOString(),
  };

  const stored = await ctx.store.mutate((d) => {
    const nonceRec = d.nonces.find((n) => n.nonce === nonce);
    if (!nonceRec) throw new EnvelopeError('Nonce disappeared during settlement');
    if (nonceRec.usedAt) throw new EnvelopeError('Nonce was already redeemed');
    if (d.x402.some((r) => r.txHash === txHash)) throw new EnvelopeError('Transaction was already redeemed');
    nonceRec.usedAt = receipt.createdAt;
    nonceRec.payer = payer;
    nonceRec.txHash = txHash;
    d.x402.push(receipt);

    const payerName = findUserByAddress(d, payer);
    addActivity(d, {
      address: payer,
      kind: 'x402',
      direction: 'out',
      amount,
      asset: ctx.config.asset.code,
      counterparty: 'Premium Insight',
      memo: 'x402 purchase',
      txHash,
      refId: receipt.id,
      createdAt: receipt.createdAt,
    });
    addActivity(d, {
      address: receipt.payTo,
      kind: 'x402',
      direction: 'in',
      amount,
      asset: ctx.config.asset.code,
      counterparty: payerName ? `@${payerName.username}` : shortAddress(payer),
      memo: 'x402 purchase',
      txHash,
      refId: receipt.id,
      createdAt: receipt.createdAt,
    });
    return receipt;
  });

  return {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      [X402_RESPONSE_HEADER]: x402ReceiptHeader({
        txHash: stored.txHash,
        payer: stored.payer,
        amount: stored.amount,
        nonce: stored.nonce,
        network: X402_NETWORK,
      }),
    },
    body: {
      ...INSIGHT,
      receipt: {
        id: stored.id,
        payer: stored.payer,
        payTo: stored.payTo,
        amount: `${stored.amount} ${stored.asset}`,
        asset: stored.asset,
        assetIssuer: ctx.config.asset.issuer,
        txHash: stored.txHash,
        nonce: stored.nonce,
        settledAt: stored.createdAt,
        network: X402_NETWORK,
      },
    },
  };
}

export const X402_TEST_ASSET = (code: string, issuer: string) => new Asset(code, issuer);
