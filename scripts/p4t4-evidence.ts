/**
 * P4-T4 evidence script — live verification of Registration (contract + mirror), Judge Mode
 * already-seeded fast path, and the Demo chat panel against the local server + Stellar testnet.
 *
 * Run from repo root with the server live on 127.0.0.1:8787:
 *   npx tsx scripts/p4t4-evidence.ts
 */
import { randomBytes } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { registryMessage, sha256Hex } from '@shared/crypto';
import { loadConfig } from '../apps/server/src/env';

const API = (process.env.ORBITPAY_API || 'http://127.0.0.1:8787').replace(/\/+$/, '');
const HORIZON_TX = 'https://horizon-testnet.stellar.org/transactions';

async function call(method: string, path: string, body?: unknown): Promise<{ status: number; json: any; text: string; ms: number }> {
  const started = Date.now();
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
  return { status: res.status, json, text, ms: Date.now() - started };
}

async function horizonTx(txHash: string): Promise<any> {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${HORIZON_TX}/${txHash}`, { headers: { Accept: 'application/json' } });
    if (res.ok) return res.json();
    await new Promise((r) => setTimeout(r, 2000));
  }
  return null;
}

async function main(): Promise<void> {
  const config = loadConfig();
  console.log('=== P4-T4 EVIDENCE ===');
  const health = await call('GET', '/api/health');
  console.log('health:', health.status, JSON.stringify(health.json));
  if (health.status !== 200 || !health.json?.ok) throw new Error('server not healthy');

  // 1. Demo status
  const status = await call('GET', '/api/demo/status');
  console.log('GET /api/demo/status:', status.status, JSON.stringify(status.json));
  if (status.status !== 200 || !status.json?.seeded) throw new Error('demo store is not seeded');

  // 2. Judge Mode already-seeded fast path (<10s) and no secret leakage
  const seed = await call('POST', '/api/demo/seed', {});
  console.log('POST /api/demo/seed:', seed.status, `durationMs=${seed.ms}`, JSON.stringify(seed.json));
  if (seed.status !== 200 || !seed.json?.alreadySeeded) throw new Error('expected already-seeded fast path');
  if (seed.ms >= 10_000) throw new Error(`already-seeded Judge Mode took ${seed.ms}ms (expected <10s)`);
  if (/"secret"\s*:/.test(seed.text)) throw new Error('seed response leaked a secret field');
  const demoSecrets = [config.demoAccounts.alice, config.demoAccounts.bob, config.demoAccounts.carol].filter(Boolean) as string[];
  for (const secret of demoSecrets) {
    if (secret && seed.text.includes(secret)) throw new Error('seed response leaked a demo secret value');
  }
  if (!seed.json.txs?.tip || !seed.json.txs?.split_bob || !seed.json.txs?.split_carol || !seed.json.txs?.request || !seed.json.txs?.x402) {
    throw new Error('seed summary is missing canonical tx links');
  }
  console.log('judge-seed tx links:', JSON.stringify({
    tip: seed.json.txs.tip,
    split_bob: seed.json.txs.split_bob,
    split_carol: seed.json.txs.split_carol,
    request: seed.json.txs.request,
    x402: seed.json.txs.x402,
    register_alice: seed.json.txs.register_alice,
  }));

  // 3. Demo chat feed + simulate
  const feed = await call('GET', '/api/bot/feed');
  const botMessages = (feed.json?.feed ?? []).filter((m: any) => m.kind === 'out');
  const userMessages = (feed.json?.feed ?? []).filter((m: any) => m.kind === 'in');
  const startMsg = botMessages.find((m: any) => /OrbitPay/.test(m.text) && /\/start/.test(m.text)) ?? botMessages[0];
  console.log('GET /api/bot/feed:', feed.status, JSON.stringify({ mode: feed.json?.mode, feedCount: feed.json?.feed?.length, inCount: userMessages.length, outCount: botMessages.length, firstBotText: startMsg?.text, firstBotButtons: startMsg?.buttons }));
  if (feed.status !== 200 || !Array.isArray(feed.json?.feed) || feed.json.feed.length === 0) throw new Error('bot feed empty');
  const help = await call('POST', '/api/bot/simulate', { text: '/help', fromUsername: 'judge', fromName: 'Judge' });
  console.log('POST /api/bot/simulate /help:', help.status, JSON.stringify({ ok: help.json?.ok, messages: help.json?.messages?.map((m: any) => ({ kind: m.kind, text: m.text?.slice(0, 160), buttons: m.buttons?.length ?? 0 })) }));
  if (help.status !== 200 || !help.json?.ok) throw new Error('bot simulate /help failed');
  const replyText = help.json.messages?.find((m: any) => m.kind === 'out')?.text ?? '';
  if (!/\/tip/.test(replyText) || !/\/split/.test(replyText)) throw new Error('help reply missing commands');
  const feedAfter = await call('GET', '/api/bot/feed');
  console.log('GET /api/bot/feed after simulate:', feedAfter.status, JSON.stringify({ feedCount: feedAfter.json?.feed?.length }));

  // 4. Fresh wallet registration -> Soroban contract tx + mirror
  const username = `p4t4_${randomBytes(4).toString('hex')}`;
  const kp = Keypair.random();
  const address = kp.publicKey();
  const tgHash = await sha256Hex(`orbitpay:web:v1:${address}`);
  const signature = Buffer.from(kp.sign(Buffer.from(registryMessage(username, tgHash)))).toString('hex');
  const reg = await call('POST', '/api/registry/register', { username, address, signature, tgHash, source: 'miniapp' });
  console.log('POST /api/registry/register:', reg.status, JSON.stringify({ username, address, txHash: reg.json?.txHash, contractId: reg.json?.contractId, mode: reg.json?.mode, renamed: reg.json?.renamed, user: reg.json?.user }));
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status} ${reg.text}`);
  if (!/^[0-9a-f]{64}$/.test(reg.json?.txHash ?? '')) throw new Error('register txHash is not 64-hex');
  if (reg.json?.contractId !== config.registryContractId) throw new Error('contractId mismatch');
  if (reg.json?.mode !== 'contract' || reg.json?.user?.source !== 'contract' || reg.json?.user?.txHash !== reg.json.txHash) {
    throw new Error('mirror user record not written as contract source');
  }
  if ('id' in (reg.json?.user ?? {})) throw new Error('response user leaked internal id field');

  const tx = await horizonTx(reg.json.txHash);
  console.log('Horizon register tx:', JSON.stringify({ successful: tx?.successful, ledger: tx?.ledger, created_at: tx?.created_at, memo: tx?.memo }));
  if (tx?.successful !== true) throw new Error('registration tx not successful on Horizon');

  const resolved = await call('GET', `/api/registry/resolve/${username}`);
  console.log('GET /api/registry/resolve:', resolved.status, JSON.stringify({ found: resolved.json?.found, source: resolved.json?.source, user: resolved.json?.user }));
  if (resolved.status !== 200 || !resolved.json?.found || resolved.json?.user?.address !== address) throw new Error('resolve mirror failed');

  const activity = await call('GET', `/api/activity/${address}`);
  const regRow = (activity.json?.activity ?? []).find((a: any) => a.kind === 'register' && a.txHash === reg.json.txHash);
  console.log('GET /api/activity register row:', activity.status, JSON.stringify(regRow));
  if (!regRow) throw new Error('register activity row missing');

  const again = await call('POST', '/api/registry/register', { username, address, signature, tgHash, source: 'miniapp' });
  console.log('repeat POST (unchanged):', again.status, JSON.stringify({ unchanged: again.json?.unchanged, user: again.json?.user, txHash: again.json?.txHash }));
  if (again.status !== 200 || again.json?.unchanged !== true) throw new Error('repeat registration should be 200 unchanged');
  if ('id' in (again.json?.user ?? {})) throw new Error('unchanged user leaked internal id field');

  console.log('\n=== SUMMARY ===');
  console.log(JSON.stringify({
    ok: true,
    alreadySeededMs: seed.ms,
    feedCountBefore: feed.json.feed.length,
    feedCountAfter: feedAfter.json?.feed?.length,
    registerUsername: username,
    registerAddress: address,
    registerTx: reg.json.txHash,
    registerLedger: tx?.ledger,
    contractId: reg.json.contractId,
    resolvedSource: resolved.json.source,
    activityRowId: regRow.id,
    unchangedStatus: again.status,
  }, null, 2));
}

main().catch((err) => {
  console.error('P4T4_FAILED:', err?.message ?? err);
  process.exit(1);
});
