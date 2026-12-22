import type { PaymentRequest, Split, Tip } from '@shared/types';
import { parseAmount } from '@shared/money';
import { isValidAddress } from '@shared/validate';
import * as api from './api';
import { errorMessage, type WebConfig } from './api';
import { canonicalAmount, prepareMemo } from './format';
import { buildPaymentTx, changeTrust, sendPayment, StellarError, waitForAccount } from './stellar';

/**
 * End-to-end payment flows. Each one signs a real Stellar transaction with the local
 * wallet secret, submits it to Horizon, then (where relevant) records it with the API.
 * The secret never leaves this module's caller — it is passed in and used only to sign.
 */

export interface TipFlowResult {
  txHash: string;
  tip: Tip | null;
  /** Set when the payment landed on-chain but the API could not record it. */
  recordError: string | null;
}

/** Send a tip to a resolved @username, then record it via POST /api/tips. */
export async function sendTip(opts: {
  config: WebConfig;
  secret: string;
  fromAddress: string;
  toUsername: string;
  toAddress: string;
  stroops: bigint;
  memo: string | null;
}): Promise<TipFlowResult> {
  const amount = canonicalAmount(opts.stroops);
  const memo = prepareMemo(opts.memo);
  const txHash = await sendPayment({
    horizonUrl: opts.config.horizonUrl,
    networkPassphrase: opts.config.networkPassphrase,
    secret: opts.secret,
    destination: opts.toAddress,
    amount,
    assetCode: opts.config.asset.code,
    assetIssuer: opts.config.asset.issuer,
    memo,
  });
  try {
    const res = await api.recordTip({
      fromAddress: opts.fromAddress,
      toUsername: opts.toUsername,
      amount,
      txHash,
      memo,
      source: 'miniapp',
    });
    return { txHash, tip: res.tip, recordError: null };
  } catch (err) {
    return { txHash, tip: null, recordError: errorMessage(err) };
  }
}

export interface SplitPayResult {
  txHash: string;
  split: Split | null;
  recordError: string | null;
}

/** Pay one participant's share of a split, then mark it paid via POST /api/splits/:id/pay. */
export async function paySplitShare(opts: {
  config: WebConfig;
  secret: string;
  fromAddress: string;
  splitIdOrToken: string;
  username: string;
  pay: api.PayInfo;
  stroops: bigint;
}): Promise<SplitPayResult> {
  if (!opts.pay.to) {
    throw new StellarError('The split creator has no wallet address to receive payments yet.');
  }
  const amount = canonicalAmount(opts.stroops);
  // The server verifies the exact memo it issued (split:<token>); use it verbatim.
  const memo = opts.pay.memo ?? null;
  const txHash = await sendPayment({
    horizonUrl: opts.pay.horizonUrl || opts.config.horizonUrl,
    networkPassphrase: opts.pay.networkPassphrase || opts.config.networkPassphrase,
    secret: opts.secret,
    destination: opts.pay.to,
    amount,
    assetCode: opts.pay.asset.code || opts.config.asset.code,
    assetIssuer: opts.pay.asset.issuer || opts.config.asset.issuer,
    memo,
  });
  try {
    const res = await api.paySplit(opts.splitIdOrToken, {
      username: opts.username,
      fromAddress: opts.fromAddress,
      txHash,
    });
    return { txHash, split: res.split, recordError: null };
  } catch (err) {
    return { txHash, split: null, recordError: errorMessage(err) };
  }
}

export interface RequestPayResult {
  txHash: string;
  request: PaymentRequest | null;
  recordError: string | null;
}

/** Pay a payment request, then mark it paid via POST /api/requests/:token/pay. */
export async function payRequestFlow(opts: {
  config: WebConfig;
  secret: string;
  fromAddress: string;
  token: string;
  pay: api.PayInfo;
  stroops: bigint;
}): Promise<RequestPayResult> {
  if (!opts.pay.to) {
    throw new StellarError('This payment request has no destination address yet.');
  }
  const amount = canonicalAmount(opts.stroops);
  const memo = opts.pay.memo ?? null; // req:<token>
  const txHash = await sendPayment({
    horizonUrl: opts.pay.horizonUrl || opts.config.horizonUrl,
    networkPassphrase: opts.pay.networkPassphrase || opts.config.networkPassphrase,
    secret: opts.secret,
    destination: opts.pay.to,
    amount,
    assetCode: opts.pay.asset.code || opts.config.asset.code,
    assetIssuer: opts.pay.asset.issuer || opts.config.asset.issuer,
    memo,
  });
  try {
    const res = await api.payRequest(opts.token, { fromAddress: opts.fromAddress, txHash });
    return { txHash, request: res.request, recordError: null };
  } catch (err) {
    return { txHash, request: null, recordError: errorMessage(err) };
  }
}

export interface FaucetFlowResult {
  funded: boolean;
  friendbotTx: string | null;
  trustlineCreated: boolean;
  trustlineTx: string | null;
  sent: string;
  txHash: string | null;
  assetLabel: string;
}

/**
 * Fund a wallet on testnet: friendbot for XLM, create the demo-asset trustline if needed,
 * then collect the demo asset. Returns the tx hashes so the UI can link to the explorer.
 */
export async function fundWallet(opts: {
  config: WebConfig;
  secret: string;
  address: string;
  onStep?: (step: string) => void;
}): Promise<FaucetFlowResult> {
  const { config, secret, address } = opts;
  const step = opts.onStep ?? (() => undefined);

  step('Requesting test funds…');
  const first = await api.faucet(address);

  let trustlineCreated = false;
  let trustlineTx: string | null = null;
  let res = first;

  if (!first.hasTrustline) {
    step('Waiting for the account to appear on Stellar testnet…');
    const appeared = await waitForAccount(config.horizonUrl, address);
    if (!appeared) {
      throw new StellarError('Testnet funding is taking longer than expected. Wait a few seconds and try again.');
    }
    step(`Setting up the ${config.asset.label} trustline…`);
    trustlineTx = await changeTrust({
      horizonUrl: config.horizonUrl,
      networkPassphrase: config.networkPassphrase,
      secret,
      assetCode: config.asset.code,
      assetIssuer: config.asset.issuer,
    });
    trustlineCreated = true;
    step(`Depositing ${config.asset.label}…`);
    res = await api.faucet(address);
  }

  return {
    funded: first.friendbot,
    friendbotTx: first.friendbotTx,
    trustlineCreated,
    trustlineTx,
    sent: res.sent,
    txHash: res.txHash,
    assetLabel: res.asset || config.asset.label,
  };
}

export interface InsightPurchaseResult {
  insight: api.X402InsightBody;
  receipt: api.X402ResponseHeaderInfo | null;
  challenge: api.X402Challenge;
}

/**
 * The x402 flow: GET the resource (402 challenge) → sign a Stellar payment to payTo with
 * the challenge memo → retry with the X-PAYMENT header → receive the insight + receipt.
 */
export async function buyInsight(opts: {
  config: WebConfig;
  secret: string;
}): Promise<InsightPurchaseResult> {
  const challenge = await api.fetchX402Challenge();
  const accept = challenge.accepts?.[0];
  if (!accept) throw new api.ApiError(402, 'The server returned an empty payment challenge.');
  const extra = accept.extra;
  if (!extra?.nonce || !extra?.memo) {
    throw new api.ApiError(402, 'The payment challenge is missing its nonce or memo.');
  }
  if (!isValidAddress(accept.payTo)) {
    throw new api.ApiError(402, 'The payment challenge has an invalid destination address.');
  }
  const stroops = parseAmount(accept.maxAmountRequired, { label: 'x402 price' });
  const amount = canonicalAmount(stroops);
  const memo = prepareMemo(extra.memo) ?? extra.memo;
  const signed = await buildPaymentTx({
    horizonUrl: opts.config.horizonUrl,
    networkPassphrase: extra.networkPassphrase || opts.config.networkPassphrase,
    secret: opts.secret,
    destination: accept.payTo,
    amount,
    assetCode: opts.config.asset.code,
    assetIssuer: opts.config.asset.issuer,
    memo,
  });
  const result = await api.submitX402Payment(signed.xdr);
  return { insight: result.insight, receipt: result.receipt, challenge };
}