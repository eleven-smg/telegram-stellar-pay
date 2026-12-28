import { formatStroops, parseAmount } from '@shared/money';
import { buildSplitShares, type SplitMode } from '@shared/split';
import { shortAddress } from '@shared/format';
import { newId, newToken, shortRef } from '@shared/ids';
import type { PaymentRequest, Split, Tip } from '@shared/types';
import type { AppContext } from './context';
import {
  addActivity,
  dropIndexerPlaceholders,
  findRequest,
  findSplit,
  findUserByAddress,
  findUserByName,
  recordTip,
  refreshSplit,
  txHashSeen,
  type Db,
  type UserRecord,
} from './db';
import { HttpError, badRequest, conflict, notFound } from './lib';

function counterpartyFor(db: Db, address: string): string {
  const user = findUserByAddress(db, address);
  return user ? `@${user.username}` : shortAddress(address);
}

function requireUser(db: Db, username: string, label = 'User'): UserRecord {
  const user = findUserByName(db, username);
  if (!user) throw notFound(`${label} @${username.replace(/^@/, '')} has not registered a wallet yet`);
  return user;
}

async function verifyOrThrow(
  ctx: AppContext,
  txHash: string,
  expect: { to: string; amount: string; memo?: string | null; from?: string | null },
): Promise<void> {
  if (!ctx.config.strictTxVerify) return;
  const result = await ctx.chain.verifyPayment(txHash, {
    to: expect.to,
    amount: expect.amount,
    memo: expect.memo ?? null,
    from: expect.from ?? null,
    assetCode: ctx.config.asset.code,
    assetIssuer: ctx.config.asset.issuer,
  });
  if (!result.ok) {
    throw new HttpError(422, result.reason ?? 'Payment could not be verified on-chain', 'tx_unverified');
  }
}

async function ensureTxUnused(ctx: AppContext, txHash: string): Promise<void> {
  const db = await ctx.store.read();
  if (txHashSeen(db, txHash)) throw conflict('This transaction has already been recorded', { txHash });
}

export interface RecordTipInput {
  fromAddress: string;
  toUsername: string;
  amount: string;
  txHash: string;
  memo?: string | null;
  source?: Tip['source'];
}

/** Record a tip after verifying (or skipping verification for tests/seeding). */
export async function recordTipTx(ctx: AppContext, input: RecordTipInput): Promise<Tip> {
  await ensureTxUnused(ctx, input.txHash);
  const db = await ctx.store.read();
  const to = requireUser(db, input.toUsername, 'Recipient');
  const fromUser = findUserByAddress(db, input.fromAddress);
  const fromUsername = fromUser ? `@${fromUser.username}` : shortAddress(input.fromAddress);

  await verifyOrThrow(ctx, input.txHash, {
    to: to.address,
    amount: input.amount,
    from: input.fromAddress,
    memo: input.memo ?? null,
  });

  return ctx.store.mutate((d) => {
    if (txHashSeen(d, input.txHash)) throw conflict('This transaction has already been recorded');
    dropIndexerPlaceholders(d, input.txHash);
    const tip = recordTip(d, {
      fromAddress: input.fromAddress,
      fromUsername: fromUser?.username ?? null,
      toUsername: to.username,
      toAddress: to.address,
      amount: input.amount,
      asset: ctx.config.asset.code,
      memo: input.memo ?? null,
      txHash: input.txHash,
      source: input.source ?? 'miniapp',
    });
    addActivity(d, {
      address: input.fromAddress,
      kind: 'tip',
      direction: 'out',
      amount: input.amount,
      asset: ctx.config.asset.code,
      counterparty: `@${to.username}`,
      memo: input.memo ?? null,
      txHash: input.txHash,
      refId: tip.id,
    });
    addActivity(d, {
      address: to.address,
      kind: 'tip',
      direction: 'in',
      amount: input.amount,
      asset: ctx.config.asset.code,
      counterparty: fromUsername,
      memo: input.memo ?? null,
      txHash: input.txHash,
      refId: tip.id,
    });
    return tip;
  });
}

export interface CreateSplitInput {
  creatorUsername: string;
  creatorAddress?: string | null;
  mode: SplitMode;
  total?: string | null;
  amounts?: string[] | null;
  usernames: string[];
  memo?: string | null;
  source?: Split['source'];
}

export async function createSplit(ctx: AppContext, input: CreateSplitInput): Promise<Split> {
  if (input.usernames.length > 20) {
    throw badRequest('Too many participants');
  }
  const db = await ctx.store.read();
  const creator = findUserByName(db, input.creatorUsername);
  const creatorAddress = creator?.address ?? input.creatorAddress ?? null;
  if (!creatorAddress) {
    throw badRequest(`@${input.creatorUsername} needs a registered wallet before creating a split`);
  }

  let parsed;
  try {
    const total = input.mode === 'equal' ? parseAmount(input.total ?? '') : undefined;
    const amounts = input.mode === 'amounts' ? (input.amounts ?? []).map((a) => parseAmount(a)) : [];
    parsed = buildSplitShares(
      {
        mode: input.mode,
        total: total ?? 0n,
        amounts,
        usernames: input.usernames.map((u) => u.toLowerCase()),
      },
      input.creatorUsername,
    );
  } catch (err) {
    throw badRequest((err as Error).message);
  }
  if (parsed.shares.length < 2) throw badRequest('A split needs at least two people');
  if (parsed.shares.length > 20) throw badRequest('A split supports at most 20 people');

  const token = newToken(9);
  const split: Split = {
    id: newId('spl'),
    token,
    creatorUsername: input.creatorUsername.toLowerCase(),
    creatorAddress,
    mode: input.mode,
    total: formatStroops(parsed.total),
    asset: ctx.config.asset.code,
    memo: input.memo ?? null,
    participants: parsed.shares.map((s) => {
      // Equal splits always include the creator. Their own share is "kept", not paid: marking
      // it pending forever would make the split unsettleable, and paying yourself is a no-op.
      // It is marked paid at creation with no tx hash (the UI shows "you — kept your share").
      const keepsOwnShare = input.mode === 'equal' && s.username === input.creatorUsername.toLowerCase();
      return {
        username: s.username,
        address: findUserByName(db, s.username)?.address ?? null,
        amount: formatStroops(s.amount),
        status: (keepsOwnShare ? 'paid' : 'pending') as 'paid' | 'pending',
        txHash: null,
        paidAt: keepsOwnShare ? new Date(ctx.clock()).toISOString() : null,
      };
    }),
    status: 'open',
    createdAt: new Date(ctx.clock()).toISOString(),
    settledAt: null,
    source: input.source ?? 'miniapp',
  };
  refreshSplit(split);
  await ctx.store.mutate((d) => {
    d.splits.push(split);
  });
  return split;
}

/** Fill in participant addresses that were registered after the split was created. */
export function hydrateSplit(db: Db, split: Split): Split {
  for (const p of split.participants) {
    if (!p.address) p.address = findUserByName(db, p.username)?.address ?? null;
  }
  if (!split.creatorAddress) split.creatorAddress = findUserByName(db, split.creatorUsername)?.address ?? null;
  return split;
}

export function splitMemo(split: { token: string }): string {
  return `split:${split.token}`;
}

export function requestMemo(req: { token: string }): string {
  return `req:${req.token}`;
}

export interface PaySplitInput {
  username: string;
  fromAddress: string;
  txHash: string;
}

export async function paySplitShare(ctx: AppContext, idOrToken: string, input: PaySplitInput): Promise<Split> {
  await ensureTxUnused(ctx, input.txHash);
  const db = await ctx.store.read();
  const split = findSplit(db, idOrToken);
  if (!split) throw notFound('Split not found');
  hydrateSplit(db, split);
  if (split.status === 'settled') throw conflict('This split is already settled');
  const participant = split.participants.find((p) => p.username === input.username);
  if (!participant) throw notFound(`@${input.username} is not part of this split`);
  if (participant.status === 'paid') throw conflict('This share is already paid');
  if (!split.creatorAddress) throw conflict('The split creator has no wallet to receive payments');
  if (participant.address && participant.address !== input.fromAddress) {
    throw new HttpError(403, `Only @${participant.username} can pay this share`, 'wrong_payer');
  }

  await verifyOrThrow(ctx, input.txHash, {
    to: split.creatorAddress,
    amount: participant.amount,
    from: input.fromAddress,
    memo: splitMemo(split),
  });

  return ctx.store.mutate((d) => {
    const fresh = findSplit(d, idOrToken);
    if (!fresh) throw notFound('Split not found');
    const share = fresh.participants.find((p) => p.username === input.username);
    if (!share) throw notFound('Participant not found');
    if (share.status === 'paid') throw conflict('This share is already paid');
    if (txHashSeen(d, input.txHash)) throw conflict('This transaction has already been recorded');
    dropIndexerPlaceholders(d, input.txHash);
    share.address = share.address ?? input.fromAddress;
    share.status = 'paid';
    share.txHash = input.txHash;
    share.paidAt = new Date(ctx.clock()).toISOString();
    refreshSplit(fresh);

    addActivity(d, {
      address: input.fromAddress,
      kind: 'split',
      direction: 'out',
      amount: share.amount,
      asset: ctx.config.asset.code,
      counterparty: `@${fresh.creatorUsername}`,
      memo: fresh.memo,
      txHash: input.txHash,
      refId: fresh.id,
    });
    if (fresh.creatorAddress && fresh.creatorAddress !== input.fromAddress) {
      addActivity(d, {
        address: fresh.creatorAddress,
        kind: 'split',
        direction: 'in',
        amount: share.amount,
        asset: ctx.config.asset.code,
        counterparty: `@${share.username}`,
        memo: fresh.memo,
        txHash: input.txHash,
        refId: fresh.id,
      });
    }
    return fresh;
  });
}

export interface CreateRequestInput {
  creatorUsername: string;
  creatorAddress?: string | null;
  amount: string;
  memo?: string | null;
  source?: PaymentRequest['source'];
}

export async function createRequest(ctx: AppContext, input: CreateRequestInput): Promise<PaymentRequest> {
  let amount: string;
  try {
    amount = formatStroops(parseAmount(input.amount));
  } catch (err) {
    throw badRequest((err as Error).message);
  }
  const db = await ctx.store.read();
  const creator = findUserByName(db, input.creatorUsername);
  const creatorAddress = creator?.address ?? input.creatorAddress;
  if (!creatorAddress) throw badRequest(`@${input.creatorUsername} needs a registered wallet to request payments`);

  const request: PaymentRequest = {
    id: newId('req'),
    token: newToken(9),
    creatorUsername: input.creatorUsername.toLowerCase(),
    creatorAddress,
    amount,
    asset: ctx.config.asset.code,
    memo: input.memo ?? null,
    source: input.source ?? 'miniapp',
    status: 'open',
    paidByAddress: null,
    paidByUsername: null,
    txHash: null,
    createdAt: new Date(ctx.clock()).toISOString(),
    paidAt: null,
  };
  await ctx.store.mutate((d) => {
    d.requests.push(request);
  });
  return request;
}

export async function payRequest(ctx: AppContext, token: string, input: { fromAddress: string; txHash: string }): Promise<PaymentRequest> {
  await ensureTxUnused(ctx, input.txHash);
  const db = await ctx.store.read();
  const request = findRequest(db, token);
  if (!request) throw notFound('Payment request not found');
  if (request.status === 'paid') throw conflict('This request has already been paid');
  if (request.status === 'cancelled') throw conflict('This request was cancelled');
  if (request.creatorAddress === input.fromAddress) throw badRequest('You cannot pay your own request');

  await verifyOrThrow(ctx, input.txHash, {
    to: request.creatorAddress,
    amount: request.amount,
    from: input.fromAddress,
    memo: requestMemo(request),
  });

  const payer = findUserByAddress(db, input.fromAddress);
  return ctx.store.mutate((d) => {
    const fresh = findRequest(d, token);
    if (!fresh) throw notFound('Payment request not found');
    if (fresh.status !== 'open') throw conflict('This request has already been paid');
    if (txHashSeen(d, input.txHash)) throw conflict('This transaction has already been recorded');
    dropIndexerPlaceholders(d, input.txHash);
    fresh.status = 'paid';
    fresh.paidByAddress = input.fromAddress;
    fresh.paidByUsername = payer?.username ?? null;
    fresh.txHash = input.txHash;
    fresh.paidAt = new Date(ctx.clock()).toISOString();

    addActivity(d, {
      address: input.fromAddress,
      kind: 'request',
      direction: 'out',
      amount: fresh.amount,
      asset: ctx.config.asset.code,
      counterparty: `@${fresh.creatorUsername}`,
      memo: fresh.memo,
      txHash: input.txHash,
      refId: fresh.id,
    });
    addActivity(d, {
      address: fresh.creatorAddress,
      kind: 'request',
      direction: 'in',
      amount: fresh.amount,
      asset: ctx.config.asset.code,
      counterparty: counterpartyFor(d, input.fromAddress),
      memo: fresh.memo,
      txHash: input.txHash,
      refId: fresh.id,
    });
    return fresh;
  });
}
