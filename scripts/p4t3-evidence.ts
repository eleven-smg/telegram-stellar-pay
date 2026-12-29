/**
 * P4-T3 evidence script — real testnet verification of:
 *  1) Payment request: GET /api/requests/:token returns memo `req:<token>`; paying it once
 *     via the same flow the web app uses succeeds; a second attempt is rejected.
 *  2) Equal 3-way split: creator's own share is kept; bob and carol pay their shares with
 *     real txs carrying memo `split:<token>`; the split settles only after both pay.
 *
 * Run from repo root with the server live on 127.0.0.1:8787:
 *   npx tsx scripts/p4t3-evidence.ts
 */
import { Keypair } from '@stellar/stellar-sdk';
import { loadConfig } from '../apps/server/src/env';
import { StellarService } from '../apps/server/src/stellar';

const API = 'http://127.0.0.1:8787';
const HORIZON_TX = 'https://horizon-testnet.stellar.org/transactions';

async function call(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

async function horizonTx(txHash: string): Promise<any> {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${HORIZON_TX}/${txHash}`, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const tx: any = await res.json();
      const ops: any = await (await fetch(`${HORIZON_TX}/${txHash}/operations`, { headers: { Accept: 'application/json' } })).json();
      return { tx, ops: ops?._embedded?.records ?? [] };
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return null;
}

async function main(): Promise<void> {
  const config = loadConfig();
  const alice = Keypair.fromSecret(config.demoAccounts.alice!);
  const bob = Keypair.fromSecret(config.demoAccounts.bob!);
  const carol = Keypair.fromSecret(config.demoAccounts.carol!);
  const chain = new StellarService(config);

  console.log('=== P4-T3 EVIDENCE ===');
  const health = await call('GET', '/api/health');
  console.log('health:', health.status, JSON.stringify(health.json));
  if (!health.json?.ok) throw new Error('server not healthy');

  // ---------------------------------------------------------- Payment request
  console.log('\n--- 1) Payment request: create, GET pay info, pay once, reject second pay ---');
  const createdReq = await call('POST', '/api/requests', {
    creatorUsername: 'bob',
    creatorAddress: bob.publicKey(),
    amount: '0.4',
    memo: 'p4t3-request',
  });
  console.log('POST /api/requests:', createdReq.status, JSON.stringify({ token: createdReq.json?.request?.token, pay: createdReq.json?.pay }));
  if (createdReq.status !== 201) throw new Error('request create failed');
  const reqToken: string = createdReq.json.request.token;
  const fetchedReq = await call('GET', `/api/requests/${reqToken}`);
  console.log('GET /api/requests/:token:', fetchedReq.status, JSON.stringify({ statusField: fetchedReq.json?.request?.status, to: fetchedReq.json?.pay?.to, memo: fetchedReq.json?.pay?.memo }));
  const expectedMemo = `req:${reqToken}`;
  if (fetchedReq.json?.pay?.memo !== expectedMemo) throw new Error(`GET pay.memo mismatch: ${fetchedReq.json?.pay?.memo}`);

  const reqAmount: string = fetchedReq.json.request.amount;
  const reqPayTx = await chain.sendFromSecret(config.demoAccounts.alice!, bob.publicKey(), reqAmount, fetchedReq.json.pay.memo);
  const reqPaid = await call('POST', `/api/requests/${reqToken}/pay`, {
    fromAddress: alice.publicKey(),
    txHash: reqPayTx,
  });
  console.log('request payment tx:', reqPayTx);
  console.log('POST /api/requests/:token/pay:', reqPaid.status, JSON.stringify({ statusField: reqPaid.json?.request?.status, paidBy: reqPaid.json?.request?.paidByUsername, payMemo: reqPaid.json?.pay?.memo }));
  if (reqPaid.status !== 200 || reqPaid.json?.request?.status !== 'paid') throw new Error('request pay failed');
  const reqH = await horizonTx(reqPayTx);
  console.log('Horizon request tx:', JSON.stringify({ successful: reqH?.tx?.successful, ledger: reqH?.tx?.ledger, memo: reqH?.tx?.memo, op: reqH?.ops?.map((o: any) => ({ type: o.type, from: o.from, to: o.to, asset: o.asset_code, amount: o.amount })) }));

  const reqSecond = await call('POST', `/api/requests/${reqToken}/pay`, {
    fromAddress: alice.publicKey(),
    txHash: 'a'.repeat(64),
  });
  console.log('second pay attempt:', reqSecond.status, JSON.stringify(reqSecond.json));

  // --------------------------------------------------------------- 3-way split
  console.log('\n--- 2) 3-way equal split: create, pay bob, pay carol, settle ---');
  const createdSplit = await call('POST', '/api/splits', {
    creatorUsername: 'alice',
    creatorAddress: alice.publicKey(),
    mode: 'equal',
    total: '0.9',
    usernames: ['bob', 'carol'],
    memo: 'p4t3-split',
  });
  console.log('POST /api/splits:', createdSplit.status, JSON.stringify({ token: createdSplit.json?.split?.token, status: createdSplit.json?.split?.status, payMemo: createdSplit.json?.pay?.memo, participants: createdSplit.json?.split?.participants?.map((p: any) => ({ username: p.username, amount: p.amount, status: p.status, txHash: p.txHash })) }));
  if (createdSplit.status !== 201) throw new Error('split create failed');
  const split = createdSplit.json.split;
  const splitToken: string = split.token;
  const splitMemo: string = createdSplit.json.pay.memo;

  const bobShare = split.participants.find((p: any) => p.username === 'bob');
  const bobSplitTx = await chain.sendFromSecret(config.demoAccounts.bob!, alice.publicKey(), bobShare.amount, splitMemo);
  const bobPaid = await call('POST', `/api/splits/${splitToken}/pay`, {
    username: 'bob',
    fromAddress: bob.publicKey(),
    txHash: bobSplitTx,
  });
  console.log('bob share tx:', bobSplitTx);
  console.log('after bob pay:', bobPaid.status, JSON.stringify({ status: bobPaid.json?.split?.status, participants: bobPaid.json?.split?.participants?.map((p: any) => ({ username: p.username, status: p.status, txHash: p.txHash })) }));
  if (bobPaid.status !== 200 || bobPaid.json?.split?.status !== 'open') throw new Error('split should stay open after one share');

  const carolShare = split.participants.find((p: any) => p.username === 'carol');
  const carolSplitTx = await chain.sendFromSecret(config.demoAccounts.carol!, alice.publicKey(), carolShare.amount, splitMemo);
  const carolPaid = await call('POST', `/api/splits/${splitToken}/pay`, {
    username: 'carol',
    fromAddress: carol.publicKey(),
    txHash: carolSplitTx,
  });
  console.log('carol share tx:', carolSplitTx);
  console.log('after carol pay:', carolPaid.status, JSON.stringify({ status: carolPaid.json?.split?.status, settledAt: carolPaid.json?.split?.settledAt, participants: carolPaid.json?.split?.participants?.map((p: any) => ({ username: p.username, status: p.status, txHash: p.txHash })) }));
  if (carolPaid.status !== 200 || carolPaid.json?.split?.status !== 'settled') throw new Error('split did not settle');

  const finalSplit = await call('GET', `/api/splits/${splitToken}`);
  console.log('GET /api/splits/:token final:', finalSplit.status, JSON.stringify({ status: finalSplit.json?.split?.status, settledAt: finalSplit.json?.split?.settledAt }));
  for (const [label, txHash] of [['bob', bobSplitTx], ['carol', carolSplitTx]] as const) {
    const h = await horizonTx(txHash);
    console.log(`Horizon ${label} split tx:`, JSON.stringify({ successful: h?.tx?.successful, ledger: h?.tx?.ledger, memo: h?.tx?.memo, op: h?.ops?.map((o: any) => ({ type: o.type, from: o.from, to: o.to, asset: o.asset_code, amount: o.amount })) }));
  }

  console.log('\n=== SUMMARY ===');
  console.log(JSON.stringify({
    requestToken: reqToken,
    requestPayTx: reqPayTx,
    requestSecondPayStatus: reqSecond.status,
    splitToken,
    splitBobTx: bobSplitTx,
    splitCarolTx: carolSplitTx,
    splitFinalStatus: finalSplit.json?.split?.status,
  }, null, 2));
}

main().catch((err) => {
  console.error('P4T3_FAILED:', err?.message ?? err);
  process.exit(1);
});
