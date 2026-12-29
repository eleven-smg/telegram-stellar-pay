import { Keypair } from '@stellar/stellar-sdk';
import { backendAuthMessage, registryMessage, tgIdToHash } from '@shared/crypto';
import { shortHash } from '@shared/format';
import { shortRef } from '@shared/ids';
import { findUserByName, upsertUser, type Db } from './db';
import type { AppContext } from './context';
import { HttpError } from './lib';
import { payRequest, paySplitShare, recordTipTx } from './payments';
import { handleX402Request, issueNonce, x402Memo, X402_NETWORK, X402_SCHEME, X402_VERSION } from './x402';
import { buildSignedPaymentXdr } from './stellar';
import { BotEngine } from './bot/engine';
import { DemoChat } from './bot/demo';

export interface SeedAccount {
  username: string;
  address: string;
  secret: string;
}

export interface SeedSummary {
  seededAt: string;
  alreadySeeded: boolean;
  accounts: SeedAccount[];
  txs: Record<string, string>;
  splitId: string | null;
  splitToken: string | null;
  tipId: string | null;
  x402ReceiptId: string | null;
  requestToken: string | null;
  feedCount: number;
}

const DEMO_NAMES = ['alice', 'bob', 'carol'] as const;
const TIP_AMOUNT = '1.5';
const TIP_MEMO = 'coffee';
const SPLIT_TOTAL = '30';
const REQUEST_AMOUNT = '4.5';
const REQUEST_MEMO = 'movie tickets';

let seedLock: Promise<SeedSummary> | null = null;

/** Seed the Judge Mode story with real testnet transactions (idempotent). */
export function seedDemo(ctx: AppContext, opts: { reset?: boolean; force?: boolean } = {}): Promise<SeedSummary> {
  if (seedLock) return seedLock;
  seedLock = runSeed(ctx, opts).finally(() => {
    seedLock = null;
  });
  return seedLock;
}

async function runSeed(ctx: AppContext, opts: { reset?: boolean; force?: boolean }): Promise<SeedSummary> {
  const { config, store } = ctx;
  if (opts.reset) await store.reset();

  const existing = await store.read();
  // If the store is already seeded and force is not set, return early.
  // If force is set, still reset (if requested) and re-run the full seed.
  if (existing.meta.seededAt && !opts.force) {
    const summary = summaryFromDb(existing, true);
    summary.accounts = configuredAccounts(config.demoAccounts);
    return summary;
  }

  const accounts: SeedAccount[] = [];
  for (const name of DEMO_NAMES) {
    const secret = config.demoAccounts[name];
    if (!secret) {
      throw new HttpError(
        503,
        `Demo account "${name}" is not configured. Run "pnpm setup" to generate demo keys into .env, then retry.`,
        'demo_not_configured',
      );
    }
    let kp: Keypair;
    try {
      kp = Keypair.fromSecret(secret);
    } catch {
      throw new HttpError(503, `Demo secret for "${name}" is invalid. Re-run "pnpm setup".`, 'demo_not_configured');
    }
    accounts.push({ username: name, address: kp.publicKey(), secret });
  }
  const [alice, bob, carol] = accounts as [SeedAccount, SeedAccount, SeedAccount];
  const txs: Record<string, string> = {};

  // 1. Fund the demo accounts if a fresh testnet reset wiped them.
  for (const acc of accounts) {
    const funded = await ctx.chain.fundAccount(acc.address);
    if (funded.funded && funded.hash) txs[`fund_${acc.username}`] = funded.hash;
  }

  // 2. Register usernames in the registry (contract or backend) with real wallet signatures.
  for (const acc of accounts) {
    const hash = await registerDemoUser(ctx, acc.username, acc.secret, acc.address);
    if (hash) txs[`register_${acc.username}`] = hash;
  }

  // 3. Chat-driven split creation (same engine as the real bot) → 3-way equal split.
  const chat = new DemoChat(ctx, new BotEngine(ctx));
  await chat.simulate({ fromUsername: 'alice', text: '/start' });
  await chat.simulate({ fromUsername: 'alice', text: `/tip @bob ${TIP_AMOUNT} ${TIP_MEMO}` });

  // 4. Tip: alice → bob, real testnet payment.
  const tipHash = await ctx.chain.sendFromSecret(alice.secret, bob.address, TIP_AMOUNT, TIP_MEMO);
  const tip = await recordTipTx(ctx, {
    fromAddress: alice.address,
    toUsername: 'bob',
    amount: TIP_AMOUNT,
    txHash: tipHash,
    memo: TIP_MEMO,
    source: 'seed',
  });
  txs.tip = tipHash;
  await chat.recordBotReplies('demo-group', [
    {
      text: `✅ <b>Tip settled</b>\n@alice → @bob · ${TIP_AMOUNT} Test USDC (TUSD)\nMemo: ${TIP_MEMO}\nTx: <code>${shortHash(tipHash)}</code>`,
    },
  ]);

  // 5. 3-way split: alice, bob, carol each owe 10.
  const splitResult = await chat.simulate({ fromUsername: 'alice', text: `/split ${SPLIT_TOTAL} @bob @carol` });
  if (!splitResult.ok) throw new Error(`Seed split failed: ${splitResult.error ?? 'unknown error'}`);
  const dbAfterSplit = await store.read();
  const split = [...dbAfterSplit.splits].reverse().find((s) => s.creatorUsername === 'alice' && s.status === 'open');
  if (!split) throw new Error('Seed split was not created');

  // 6. bob and carol pay their shares on-chain.
  const bobShare = split.participants.find((p) => p.username === 'bob');
  const carolShare = split.participants.find((p) => p.username === 'carol');
  if (!bobShare || !carolShare) throw new Error('Seed split is missing participants');
  const memo = `split:${split.token}`;
  const bobHash = await ctx.chain.sendFromSecret(bob.secret, alice.address, bobShare.amount, memo);
  await paySplitShare(ctx, split.token, { username: 'bob', fromAddress: bob.address, txHash: bobHash });
  txs.split_bob = bobHash;
  const carolHash = await ctx.chain.sendFromSecret(carol.secret, alice.address, carolShare.amount, memo);
  const settled = await paySplitShare(ctx, split.token, { username: 'carol', fromAddress: carol.address, txHash: carolHash });
  txs.split_carol = carolHash;
  await chat.recordBotReplies('demo-group', [
    {
      text: `🎉 <b>Split ${shortRef(settled.id)} settled</b>\n@bob + @carol paid 10 Test USDC (TUSD) each · @alice kept her share · ${SPLIT_TOTAL} total\nTx: <code>${shortHash(carolHash)}</code>`,
    },
  ]);

  // 7. Payment request: bob asks for 4.5, alice pays.
  const reqResult = await chat.simulate({ fromUsername: 'bob', text: `/pay ${REQUEST_AMOUNT} ${REQUEST_MEMO}` });
  if (!reqResult.ok) throw new Error(`Seed request failed: ${reqResult.error ?? 'unknown error'}`);
  const dbAfterReq = await store.read();
  const request = [...dbAfterReq.requests].reverse().find((r) => r.creatorUsername === 'bob' && r.status === 'open');
  let requestToken: string | null = null;
  if (request) {
    requestToken = request.token;
    const reqHash = await ctx.chain.sendFromSecret(alice.secret, bob.address, request.amount, `req:${request.token}`);
    await payRequest(ctx, request.token, { fromAddress: alice.address, txHash: reqHash });
    txs.request = reqHash;
    await chat.recordBotReplies('demo-group', [
      {
        text: `✅ <b>Request ${shortRef(request.id)} paid</b>\n@alice → @bob · ${REQUEST_AMOUNT} Test USDC (TUSD) for “${REQUEST_MEMO}”\nTx: <code>${shortHash(reqHash)}</code>`,
      },
    ]);
  }

  // 8. x402 purchase by alice — goes through the real 402 → X-PAYMENT → receipt path.
  let x402ReceiptId: string | null = null;
  if (config.x402.payTo && config.asset.issuer) {
    const { nonce } = await issueNonce(ctx);
    const xdr = await buildSignedPaymentXdr({
      horizonUrl: config.horizonUrl,
      networkPassphrase: config.networkPassphrase,
      secret: alice.secret,
      destination: config.x402.payTo,
      amount: config.x402.price,
      assetCode: config.asset.code,
      assetIssuer: config.asset.issuer,
      memo: x402Memo(nonce),
    });
    const header = Buffer.from(
      JSON.stringify({ x402Version: X402_VERSION, scheme: X402_SCHEME, network: X402_NETWORK, payload: { transaction: xdr } }),
    ).toString('base64');
    const res = await handleX402Request(ctx, { 'x-payment': header });
    if (res.status !== 200) {
      throw new Error(`Seed x402 purchase failed (${res.status}): ${JSON.stringify((res.body as { error?: string }).error ?? res.body)}`);
    }
    const receipt = (res.body as { receipt: { id: string; txHash: string } }).receipt;
    x402ReceiptId = receipt.id;
    txs.x402 = receipt.txHash;
    await chat.recordBotReplies('demo-group', [
      {
        text: `🤖 <b>x402 payment settled</b>\n@alice paid ${config.x402.price} Test USDC (TUSD) for “Premium Insight”\nReceipt: <code>${shortHash(receipt.txHash)}</code>`,
      },
    ]);
  }

  // 9. Show bob's balance so the chat panel has a /balance example.
  await chat.simulate({ fromUsername: 'bob', text: '/balance' });

  const seededAt = new Date(ctx.clock()).toISOString();
  await store.mutate((db) => {
    db.meta.seededAt = seededAt;
    db.meta.seedTxs = { ...txs };
    db.botFeed.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  });

  const final = await store.read();
  const summary = summaryFromDb(final, false);
  summary.txs = { ...txs, ...summary.txs };
  summary.x402ReceiptId = x402ReceiptId ?? summary.x402ReceiptId;
  summary.requestToken = requestToken ?? summary.requestToken;
  summary.splitId = split.id;
  summary.splitToken = split.token;
  summary.tipId = tip.id;
  summary.accounts = accounts;
  return summary;
}

function configuredAccounts(secrets: Record<'alice' | 'bob' | 'carol', string | null>): SeedAccount[] {
  const out: SeedAccount[] = [];
  for (const name of DEMO_NAMES) {
    const secret = secrets[name];
    if (!secret) continue;
    try {
      out.push({ username: name, address: Keypair.fromSecret(secret).publicKey(), secret });
    } catch {
      // Invalid demo secret — ignore; the next seed attempt will surface the configuration error.
    }
  }
  return out;
}

async function registerDemoUser(ctx: AppContext, username: string, secret: string, address: string): Promise<string | null> {
  const { config, store, chain } = ctx;
  const tgHash = await tgIdToHash(DemoChat.tgIdFor(username));
  const db = await store.read();
  const existing = findUserByName(db, username);
  if (existing && existing.address === address && existing.tgHash === tgHash) {
    if (config.registryMode !== 'contract') return existing.txHash;
    const onChain = await chain.registryResolve(username).catch(() => null);
    if (onChain === address) return existing.txHash;
  }

  // The name may already be registered on-chain for this wallet even when the mirror does not
  // know it (e.g. a previous run submitted the tx but crashed before writing the store).
  // Mirror it instead of submitting a duplicate that the contract would reject.
  if (config.registryMode === 'contract') {
    const onChainFirst = await chain.registryResolve(username).catch(() => null);
    if (onChainFirst === address) {
      await store.mutate((d) => {
        upsertUser(d, {
          username,
          address,
          tgHash,
          source: 'contract',
          contractId: config.registryContractId,
          txHash: existing?.txHash ?? null,
        });
      });
      return existing?.txHash ?? null;
    }
  }

  const kp = Keypair.fromSecret(secret);
  if (config.registryMode === 'contract') {
    const sigHex = kp.sign(Buffer.from(registryMessage(username, tgHash))).toString('hex');
    const res = await chain.registryRegister({
      pubkeyHex: Buffer.from(kp.rawPublicKey()).toString('hex'),
      tgHashHex: tgHash,
      username,
      signatureHex: sigHex,
    });
    await store.mutate((d) => {
      upsertUser(d, { username, address, tgHash, source: 'contract', contractId: res.contractId, txHash: res.txHash });
    });
    return res.txHash;
  }

  const now = Date.now();
  const sig = kp.sign(Buffer.from(backendAuthMessage('register', username, address, now), 'utf8')).toString('base64');
  // Exercise the same verification path as the public endpoint.
  const { verifyBackendProof } = await import('./lib');
  const proof = verifyBackendProof({ address, username, timestamp: now, signatureBase64: sig });
  if (!proof.ok) throw new Error(`Seed signature self-check failed: ${proof.reason}`);
  await store.mutate((d) => {
    upsertUser(d, { username, address, tgHash, source: 'seed', contractId: null, txHash: null });
  });
  return null;
}

function summaryFromDb(db: Db, alreadySeeded: boolean): SeedSummary {
  // Prefer the links persisted by the canonical seed run, then fall back to the newest matching
  // records (the store may also contain later user-created tips/splits/requests).
  const txs: Record<string, string> = { ...(db.meta.seedTxs ?? {}) };
  const tip = db.tips.find((t) => t.memo === TIP_MEMO) ?? db.tips[db.tips.length - 1];
  if (tip?.txHash) txs.tip = tip.txHash;

  const split =
    [...db.splits].reverse().find((s) => s.status === 'settled' && s.participants.length === 3 && s.creatorUsername === 'alice') ??
    [...db.splits].reverse().find((s) => s.status === 'settled') ??
    db.splits[db.splits.length - 1];
  if (split) {
    const bobShare = split.participants.find((p) => p.username === 'bob' && p.txHash);
    const carolShare = split.participants.find((p) => p.username === 'carol' && p.txHash);
    if (bobShare?.txHash) txs.split_bob = bobShare.txHash;
    if (carolShare?.txHash) txs.split_carol = carolShare.txHash;
  }

  const req = [...db.requests].reverse().find((r) => r.status === 'paid') ?? db.requests[db.requests.length - 1];
  if (req?.txHash) txs.request = req.txHash;
  const x402 = db.x402[db.x402.length - 1];
  if (x402?.txHash) txs.x402 = x402.txHash;
  for (const u of db.users) if (u.txHash) txs[`register_${u.username}`] = u.txHash;

  return {
    seededAt: db.meta.seededAt ?? new Date().toISOString(),
    alreadySeeded,
    accounts: [],
    txs,
    splitId: split?.id ?? null,
    splitToken: split?.token ?? null,
    tipId: tip?.id ?? null,
    x402ReceiptId: x402?.id ?? null,
    requestToken: req?.token ?? null,
    feedCount: db.botFeed.length,
  };
}

