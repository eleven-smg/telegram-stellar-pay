/**
 * P4-T2 evidence script — performs a REAL testnet send (alice -> bob), records the tip
 * via the live server API, then verifies the transaction on Horizon and in the activity feed.
 *
 * Run from the repo root:  npx tsx scripts/p4t2-evidence.ts
 *
 * Uses the server-side StellarService signing path (apps/server/src/stellar.ts) so there are
 * no browser-only imports and no relative-URL fetch patching required. The server must be
 * running on 127.0.0.1:8787 (see /api/health).
 */
import { Keypair } from '@stellar/stellar-sdk';
import { loadConfig } from '../apps/server/src/env';
import { StellarService } from '../apps/server/src/stellar';

const API = 'http://127.0.0.1:8787';
const HORIZON_TX = 'https://horizon-testnet.stellar.org/transactions';

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

async function main(): Promise<void> {
  const config = loadConfig();
  console.log('=== P4-T2 EVIDENCE ===');
  console.log('network:', config.network, '| asset:', config.asset.code, config.asset.label);
  console.log('horizon:', config.horizonUrl);

  const aliceSecret = config.demoAccounts.alice;
  const bobSecret = config.demoAccounts.bob;
  if (!aliceSecret || !bobSecret) {
    throw new Error('ALICE_SECRET / BOB_SECRET missing from apps/server/.env — run pnpm setup');
  }
  const aliceKp = Keypair.fromSecret(aliceSecret);
  const bobKp = Keypair.fromSecret(bobSecret);
  const aliceAddress = aliceKp.publicKey();
  const bobAddress = bobKp.publicKey();
  console.log('alice:', aliceAddress);
  console.log('bob:  ', bobAddress);

  const chain = new StellarService(config);

  // Health check.
  const health = await getJson(`${API}/api/health`);
  console.log('server /api/health:', health.status, JSON.stringify(health.body));
  if (!health.body?.ok) throw new Error('server not healthy');

  // 1) Send a REAL testnet payment: alice -> bob, 0.5 TUSD, memo p4t2-proof.
  const amount = '0.5';
  const memo = 'p4t2-proof';
  console.log(`\n--- sending ${amount} ${config.asset.code} alice -> bob (memo "${memo}") ---`);
  const txHash = await chain.sendFromSecret(aliceSecret, bobAddress, amount, memo);
  console.log('TX_HASH:', txHash);

  // 2) Record the tip via the live server API (server verifies on-chain, fans out activity).
  const tipBody = {
    fromAddress: aliceAddress,
    toUsername: 'bob',
    amount: '0.5000000',
    txHash,
    memo,
    source: 'e2e' as const,
  };
  const tipRes = await fetch(`${API}/api/tips`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tipBody),
  });
  const tipJson = await tipRes.json().catch(() => null);
  console.log('\n--- POST /api/tips ---');
  console.log('status:', tipRes.status);
  console.log('body:', JSON.stringify(tipJson));

  // 3) Verify the transaction on Horizon (wait for inclusion).
  console.log('\n--- Horizon transaction verification ---');
  let txRecord: any = null;
  for (let i = 0; i < 20; i++) {
    const r = await getJson(`${HORIZON_TX}/${txHash}`);
    if (r.status === 200 && r.body) {
      txRecord = r.body;
      break;
    }
    await new Promise((res) => setTimeout(res, 2000));
  }
  if (!txRecord) {
    console.log('Horizon: transaction not found yet');
  } else {
    console.log('successful:', txRecord.successful);
    console.log('ledger:', txRecord.ledger ?? txRecord.ledger_attr, '| hash:', txRecord.hash);
    console.log('created_at:', txRecord.created_at);
    console.log('memo:', txRecord.memo, '(type', txRecord.memo_type + ')');
    // Operations
    const opsRes = await getJson(`https://horizon-testnet.stellar.org/transactions/${txHash}/operations`);
    const ops = opsRes.body?._embedded?.records ?? [];
    for (const op of ops) {
      console.log(`op: type=${op.type} from=${op.from} to=${op.to} asset=${op.asset_code} amount=${op.amount}`);
    }
  }

  // 4) Verify the tip appears in alice's activity feed.
  console.log('\n--- GET /api/activity/<alice> ---');
  const actRes = await getJson(`${API}/api/activity/${encodeURIComponent(aliceAddress)}?limit=10`);
  console.log('status:', actRes.status);
  const activity = actRes.body?.activity ?? actRes.body?._embedded?.records ?? [];
  const tipRow = activity.find((a: any) => a.txHash === txHash);
  console.log('activity rows:', activity.length);
  if (tipRow) {
    console.log('TIP ROW FOUND in activity:');
    console.log(JSON.stringify(tipRow, null, 2));
  } else {
    console.log('tip row not found; first rows:');
    console.log(JSON.stringify(activity.slice(0, 3), null, 2));
  }

  console.log('\n=== DONE ===');
  console.log('TX_HASH:', txHash);
}

main().catch((err) => {
  console.error('P4T2_FAILED:', err?.message ?? err);
  if (err?.response) {
    console.error('response:', err.response?.status, JSON.stringify(err.response?.data ?? {}));
  }
  process.exit(1);
});
