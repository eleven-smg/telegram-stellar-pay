/**
 * P5-T1 — OrbitPay end-to-end testnet script.
 *
 * Exercises the real product against a live local server (default http://localhost:8787,
 * override with ORBITPAY_API) and Stellar TESTNET (never real funds):
 *
 *  1. Health check + demo status + server public config.
 *  2. Ensure the demo seed is ready (fast no-op POST /api/demo/seed when already seeded;
 *     a fresh seed only runs when the store is not seeded yet).
 *  3. Username registration with a fresh random ed25519 keypair (contract-mode signed
 *     payload, or backend-mode signed timestamp if the server runs in backend mode).
 *  4. Tip flow: real signed TUSD payment (alice -> bob) + POST /api/tips.
 *  5. 3-way equal split: create, bob pays his share, carol pays hers, split settles.
 *  6. Payment request: create, GET pay info memo, pay with a real tx, second pay -> 409.
 *  7. x402 paid insight: 402 challenge, signed payment envelope, 200 + receipt, replay 409.
 *
 * Run from the repo root:
 *   npx tsx scripts/e2e-testnet.ts      (or `pnpm e2e`)
 *
 * Demo secrets come from the repo `.env` (loaded by the server config loader; process.env
 * wins over `.env`). Secrets are never printed or written into the summary.
 */
import { randomBytes } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { backendAuthMessage, registryMessage, sha256Hex } from '@shared/crypto';
import { formatStroops, parseAmount } from '@shared/money';
import { loadConfig } from '../apps/server/src/env';
import { StellarService, buildSignedPaymentXdr } from '../apps/server/src/stellar';

const API = (process.env.ORBITPAY_API || 'http://localhost:8787').replace(/\/+$/, '');
const TX_HASH_RE = /^[0-9a-f]{64}$/;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface ApiResponse {
  status: number;
  json: any;
  headers: Headers;
}

async function call(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<ApiResponse> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

interface HorizonOp {
  type: string;
  from?: string;
  to?: string;
  asset?: string;
  assetIssuer?: string | null;
  amount?: string;
}

interface HorizonTxInfo {
  hash: string;
  successful: true;
  ledger: number;
  createdAt: string;
  memo: string | null;
  memoType: string | null;
  ops: HorizonOp[];
}

/** Wait for Horizon to confirm a transaction and return its ledger/timestamp/operations. */
async function horizonTx(horizonUrl: string, txHash: string, label: string, timeoutMs = 75_000): Promise<HorizonTxInfo> {
  if (!TX_HASH_RE.test(txHash)) throw new Error(`${label}: invalid tx hash "${txHash}"`);
  const base = horizonUrl.replace(/\/+$/, '');
  const deadline = Date.now() + timeoutMs;
  let lastProblem = '';
  while (Date.now() < deadline) {
    const res = await fetch(`${base}/transactions/${txHash}`, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const tx: any = await res.json();
      if (tx.hash !== txHash) throw new Error(`${label}: Horizon returned a different hash (${tx.hash})`);
      if (tx.successful !== true) throw new Error(`${label}: transaction ${txHash} failed on-chain`);
      const ledger = tx.ledger ?? tx.ledger_attr;
      const ledgerNum = Number(ledger);
      if (!Number.isFinite(ledgerNum) || ledgerNum <= 0) {
        throw new Error(`${label}: Horizon transaction ${txHash} has no ledger number`);
      }
      const opsRes = await fetch(`${base}/transactions/${txHash}/operations`, { headers: { Accept: 'application/json' } });
      const opsJson: any = opsRes.ok ? await opsRes.json() : null;
      const ops: HorizonOp[] = (opsJson?._embedded?.records ?? []).map((op: any) => {
        if (op.type === 'payment') {
          return {
            type: 'payment',
            from: op.from,
            to: op.to,
            asset: op.asset_type === 'native' ? 'XLM' : op.asset_code,
            assetIssuer: op.asset_type === 'native' ? null : (op.asset_issuer ?? null),
            amount: op.amount,
          };
        }
        return { type: String(op.type) };
      });
      return {
        hash: tx.hash,
        successful: true,
        ledger: ledgerNum,
        createdAt: String(tx.created_at),
        memo: tx.memo_type === 'none' || tx.memo === undefined ? null : (tx.memo ?? null),
        memoType: tx.memo_type ?? null,
        ops,
      };
    }
    if (res.status !== 404) {
      const text = await res.text().catch(() => '');
      lastProblem = `HTTP ${res.status} ${text.slice(0, 160)}`;
    }
    await sleep(2000);
  }
  throw new Error(`${label}: Horizon did not confirm ${txHash} within ${timeoutMs / 1000}s${lastProblem ? ` (${lastProblem})` : ''}`);
}

function assertPaymentOp(
  tx: HorizonTxInfo,
  expect: { from: string; to: string; amount: string; code: string; issuer: string; memo?: string },
  label: string,
): void {
  if (expect.memo !== undefined && tx.memo !== expect.memo) {
    throw new Error(`${label}: memo mismatch on ${tx.hash} (got ${JSON.stringify(tx.memo)}, expected ${JSON.stringify(expect.memo)})`);
  }
  const wanted = parseAmount(expect.amount);
  const found = tx.ops.some(
    (op) =>
      op.type === 'payment' &&
      op.from === expect.from &&
      op.to === expect.to &&
      op.asset === expect.code &&
      op.assetIssuer === expect.issuer &&
      op.amount !== undefined &&
      parseAmount(op.amount) === wanted,
  );
  if (!found) {
    throw new Error(
      `${label}: no matching ${expect.code} payment op on ${tx.hash} (ops=${JSON.stringify(tx.ops)})`,
    );
  }
}

function errorDetail(err: unknown): string {
  const e = err as { message?: string; response?: { status?: number; data?: unknown } };
  const parts = [e?.message ?? String(err)];
  if (e?.response) parts.push(`status=${e.response.status} ${JSON.stringify(e.response.data ?? {})}`);
  return parts.join(' ');
}

async function main(): Promise<void> {
  const runStartedAt = new Date().toISOString();
  const runT0 = Date.now();
  const steps: Record<string, any> = {};
  let failedStep: string | null = null;
  let apiCfg: any = null;

  console.log(`=== OrbitPay E2E (Stellar TESTNET only) ===`);
  console.log(`API: ${API}`);
  console.log(`Started: ${runStartedAt}\n`);

  async function runStep<T extends Record<string, any>>(name: string, fn: () => Promise<T>): Promise<T> {
    const startedAt = new Date().toISOString();
    const t = Date.now();
    try {
      const data = await fn();
      const durationMs = Date.now() - t;
      steps[name] = { ok: true, startedAt, durationMs, ...data };
      const notes: string[] = [];
      if (data.username) notes.push(`@${data.username}`);
      if (data.token && !data.txHash) notes.push(`token=${data.token}`);
      if (data.txHash) notes.push(`tx=${data.txHash}`);
      if (data.ledger) notes.push(`ledger=${data.ledger}`);
      console.log(`[PASS] ${name} (${durationMs} ms)${notes.length ? ` ${notes.join(' ')}` : ''}`);
      return data;
    } catch (err) {
      const durationMs = Date.now() - t;
      const message = (err as Error)?.message ?? String(err);
      steps[name] = { ok: false, startedAt, durationMs, error: message };
      failedStep = name;
      console.error(`[FAIL] ${name} (${durationMs} ms): ${message}`);
      throw err;
    }
  }

  // Reuse the same signing paths the server/wallet use (real testnet transactions only).
  let chain: StellarService | null = null;
  // Next expected Horizon account sequence after each locally submitted tx (avoids stale seq races).
  const expectedSeq = new Map<string, bigint>();

  function requireChain(): StellarService {
    if (!chain) throw new Error('chain not initialized');
    return chain;
  }

  async function syncSequence(address: string): Promise<void> {
    const want = expectedSeq.get(address);
    if (want === undefined) return;
    const c = requireChain();
    for (let i = 0; i < 30; i++) {
      const acc = await c.horizon.loadAccount(address);
      if (BigInt(acc.sequenceNumber()) >= want) return;
      await sleep(1500);
    }
    throw new Error(`Horizon sequence for ${address} did not catch up to ${want}`);
  }

  async function sendPayment(
    signer: Keypair,
    secret: string,
    to: string,
    amount: string,
    memo: string,
    label: string,
  ): Promise<{ hash: string; horizon: HorizonTxInfo }> {
    const c = requireChain();
    const source = signer.publicKey();
    for (let attempt = 0; attempt < 3; attempt++) {
      await syncSequence(source);
      const before = await c.horizon.loadAccount(source);
      const seqBefore = BigInt(before.sequenceNumber());
      try {
        const hash = await c.sendFromSecret(secret, to, amount, memo);
        expectedSeq.set(source, seqBefore + 1n);
        if (!TX_HASH_RE.test(hash)) throw new Error(`${label}: Horizon returned invalid tx hash "${hash}"`);
        const horizon = await horizonTx(apiCfg.horizonUrl, hash, label);
        return { hash, horizon };
      } catch (err) {
        const detail = errorDetail(err);
        // Stale Horizon sequence view: wait for the account to advance and rebuild the tx.
        if (/txBadSeq|txTooLate|BadSeq|TooLate/i.test(detail) && attempt < 2) {
          expectedSeq.delete(source);
          await sleep(5600 * (attempt + 1));
          continue;
        }
        throw new Error(`${label}: payment failed: ${detail}`);
      }
    }
    throw new Error(`${label}: payment failed after retries`);
  }

  try {
    // Demo secrets come from the repo `.env` (process.env overrides). Never logged.
    const localConfig = loadConfig();
    const secrets = {
      alice: localConfig.demoAccounts.alice,
      bob: localConfig.demoAccounts.bob,
      carol: localConfig.demoAccounts.carol,
    };
    if (!secrets.alice || !secrets.bob || !secrets.carol) {
      throw new Error('ALICE_SECRET, BOB_SECRET and CAROL_SECRET must be configured in the repo .env (run pnpm setup)');
    }
    const alice = Keypair.fromSecret(secrets.alice);
    const bob = Keypair.fromSecret(secrets.bob);
    const carol = Keypair.fromSecret(secrets.carol);

    // ------------------------------------------------------------------ 1. health
    const healthStep = await runStep('health', async () => {
      const healthRes = await call('GET', '/api/health');
      if (healthRes.status !== 200) {
        throw new Error(`GET /api/health -> ${healthRes.status} ${JSON.stringify(healthRes.json)}`);
      }
      const h = healthRes.json;
      if (!h?.ok) throw new Error(`Server health not ok: ${JSON.stringify(h?.chain ?? h)}`);
      const configRes = await call('GET', '/api/config');
      if (configRes.status !== 200) {
        throw new Error(`GET /api/config -> ${configRes.status} ${JSON.stringify(configRes.json)}`);
      }
      const cfg = configRes.json;
      if (cfg.network !== 'testnet') {
        throw new Error(`Refusing to run: server network is "${cfg.network}", expected "testnet"`);
      }
      if (!cfg.networkPassphrase) throw new Error('Server config missing networkPassphrase');
      if (!cfg.horizonUrl) throw new Error('Server config missing horizonUrl');
      if (!cfg.asset?.code || !cfg.asset?.issuer) throw new Error('Server config missing asset code/issuer');
      apiCfg = cfg;
      chain = new StellarService(
        loadConfig({
          network: cfg.network,
          networkPassphrase: cfg.networkPassphrase,
          horizonUrl: cfg.horizonUrl,
          asset: { ...localConfig.asset, ...cfg.asset },
          registryMode: cfg.registryMode,
          registryContractId: cfg.registryContractId,
          x402: {
            ...localConfig.x402,
            payTo: cfg.x402.payTo,
            price: cfg.x402.price,
            priceStroops: cfg.x402.priceStroops,
            resourcePath: cfg.x402.resource || localConfig.x402.resourcePath,
          },
        }),
      );
      return {
        status: healthRes.status,
        version: h.version,
        network: h.network,
        registryMode: h.registryMode,
        demoMode: h.demoMode,
        judgeMode: h.judgeMode,
        botMode: h.botMode,
        chain: h.chain,
        asset: { code: cfg.asset.code, issuer: cfg.asset.issuer, label: cfg.asset.label },
        horizonUrl: cfg.horizonUrl,
        registryContractId: cfg.registryContractId,
        x402: { resource: cfg.x402.resource, price: cfg.x402.price, priceStroops: cfg.x402.priceStroops, payTo: cfg.x402.payTo },
      };
    });

    // ------------------------------------------------------------------ 2. demo seed
    const demoStep = await runStep('demo', async () => {
      const statusRes = await call('GET', '/api/demo/status');
      if (statusRes.status !== 200) {
        throw new Error(`GET /api/demo/status -> ${statusRes.status} ${JSON.stringify(statusRes.json)}`);
      }
      const st = statusRes.json;
      if (!st.configured) throw new Error('Demo accounts are not fully configured on the server (run pnpm setup)');
      const serverAccounts = new Map<string, string>(
        (st.accounts ?? []).map((a: { username: string; address: string }) => [a.username, a.address]),
      );
      for (const [name, kp] of [
        ['alice', alice],
        ['bob', bob],
        ['carol', carol],
      ] as const) {
        const onServer = serverAccounts.get(name);
        if (onServer !== kp.publicKey()) {
          throw new Error(
            `Demo account "${name}" on the server (${onServer ?? 'missing'}) does not match ${name.toUpperCase()}_SECRET in .env`,
          );
        }
      }

      let seedSummary: any = null;
      let seedCalled = false;
      if (!st.seeded) {
        // Not seeded yet — one seed run is necessary to prepare the demo story.
        seedCalled = true;
        const seedRes = await call('POST', '/api/demo/seed', {});
        if (seedRes.status !== 200) {
          throw new Error(`POST /api/demo/seed -> ${seedRes.status} ${JSON.stringify(seedRes.json)}`);
        }
        seedSummary = seedRes.json;
      } else if (st.judgeMode) {
        // Already seeded: POST /api/demo/seed must take the fast idempotent path (no new txs).
        seedCalled = true;
        const seedRes = await call('POST', '/api/demo/seed', {});
        if (seedRes.status !== 200) {
          throw new Error(`POST /api/demo/seed (already seeded) -> ${seedRes.status} ${JSON.stringify(seedRes.json)}`);
        }
        seedSummary = seedRes.json;
        if (seedSummary?.alreadySeeded !== true) {
          throw new Error('POST /api/demo/seed unexpectedly ran a fresh seed on an already-seeded store');
        }
      }

      const afterRes = await call('GET', '/api/demo/status');
      if (afterRes.status !== 200 || !afterRes.json?.seeded) {
        throw new Error(`Demo store is not seeded after ensure step: ${afterRes.status} ${JSON.stringify(afterRes.json)}`);
      }
      return {
        status: statusRes.status,
        seeded: true,
        alreadySeededBefore: Boolean(st.seeded),
        seedEndpointCalled: seedCalled,
        seedFastPath: seedSummary ? Boolean(seedSummary.alreadySeeded) : null,
        triggeredFreshSeed: Boolean(seedSummary && seedSummary.alreadySeeded === false),
        seededAt: afterRes.json.seededAt,
        accounts: {
          alice: alice.publicKey(),
          bob: bob.publicKey(),
          carol: carol.publicKey(),
        },
        countsBefore: st.counts ?? null,
        countsAfter: afterRes.json.counts ?? null,
        seedTxs: seedSummary?.txs ?? null,
      };
    });

    // ------------------------------------------------------------------ 3. registration
    const registerStep = await runStep('register', async () => {
      const kp = Keypair.random();
      const address = kp.publicKey();
      const username = `e2e_${randomBytes(4).toString('hex')}`;
      // Deterministic web tgHash outside Telegram: sha256("orbitpay:web:v1:" + address).
      const tgHash = await sha256Hex(`orbitpay:web:v1:${address}`);
      const mode: 'contract' | 'backend' = apiCfg.registryMode;

      let payload: Record<string, unknown>;
      if (mode === 'contract') {
        const signature = kp.sign(Buffer.from(registryMessage(username, tgHash))).toString('hex');
        payload = { username, address, signature, tgHash, source: 'miniapp' };
      } else {
        const timestamp = Date.now();
        const signature = kp
          .sign(Buffer.from(backendAuthMessage('register', username, address, timestamp), 'utf8'))
          .toString('base64');
        payload = { username, address, signature, timestamp, tgHash, source: 'miniapp' };
      }

      const res = await call('POST', '/api/registry/register', payload);
      if (res.status !== 201 && res.status !== 200) {
        throw new Error(`POST /api/registry/register -> ${res.status} ${JSON.stringify(res.json)}`);
      }
      const body = res.json;
      if (body?.user?.username !== username) {
        throw new Error(`Register response username mismatch: ${body?.user?.username}`);
      }
      if (body?.user?.address !== address) throw new Error('Register response address mismatch');
      if (body?.mode !== mode) throw new Error(`Register response mode ${body?.mode} != ${mode}`);

      let horizon: HorizonTxInfo | null = null;
      if (mode === 'contract') {
        if (!TX_HASH_RE.test(String(body.txHash ?? ''))) {
          throw new Error(`Contract registration txHash is not 64-hex: ${JSON.stringify(body.txHash)}`);
        }
        const envContractId = localConfig.registryContractId;
        if (!envContractId) throw new Error('REGISTRY_CONTRACT_ID is missing from the repo .env');
        if (apiCfg.registryContractId !== envContractId) {
          throw new Error(`Server registryContractId ${apiCfg.registryContractId} != env REGISTRY_CONTRACT_ID ${envContractId}`);
        }
        if (body.contractId !== envContractId) {
          throw new Error(`Registration contractId ${body.contractId} != env REGISTRY_CONTRACT_ID ${envContractId}`);
        }
        horizon = await horizonTx(apiCfg.horizonUrl, body.txHash, 'register');
      } else if (body.txHash !== null && body.txHash !== undefined) {
        throw new Error(`Backend-mode registration unexpectedly returned txHash ${body.txHash}`);
      }

      const resolveRes = await call('GET', `/api/registry/resolve/${encodeURIComponent(username)}`);
      if (resolveRes.status !== 200 || !resolveRes.json?.found || resolveRes.json?.user?.address !== address) {
        throw new Error(`GET /api/registry/resolve/${username} failed: ${resolveRes.status} ${JSON.stringify(resolveRes.json)}`);
      }

      return {
        status: res.status,
        username,
        address,
        mode,
        txHash: body.txHash ?? null,
        contractId: body.contractId ?? null,
        ledger: horizon?.ledger ?? null,
        horizonCreatedAt: horizon?.createdAt ?? null,
        horizonOpTypes: horizon?.ops.map((o) => o.type) ?? [],
        source: body.user.source ?? null,
        resolveFound: true,
      };
    });

    // ------------------------------------------------------------------ 4. tip
    const tipMemo = `e2e-tip-${randomBytes(3).toString('hex')}`;
    const tipAmount = '0.2';
    const tipStep = await runStep('tip', async () => {
      const sent = await sendPayment(alice, secrets.alice!, bob.publicKey(), tipAmount, tipMemo, 'tip');
      assertPaymentOp(
        sent.horizon,
        {
          from: alice.publicKey(),
          to: bob.publicKey(),
          amount: tipAmount,
          code: apiCfg.asset.code,
          issuer: apiCfg.asset.issuer,
          memo: tipMemo,
        },
        'tip',
      );
      const res = await call('POST', '/api/tips', {
        fromAddress: alice.publicKey(),
        toUsername: 'bob',
        amount: tipAmount,
        txHash: sent.hash,
        memo: tipMemo,
        source: 'e2e',
      });
      if (res.status !== 201) {
        throw new Error(`POST /api/tips -> ${res.status} ${JSON.stringify(res.json)}`);
      }
      const tip = res.json?.tip;
      if (!tip) throw new Error('POST /api/tips response missing tip');
      if (tip.txHash !== sent.hash) throw new Error(`Recorded tip txHash ${tip.txHash} != ${sent.hash}`);
      if (tip.toUsername !== 'bob') throw new Error(`Recorded tip toUsername ${tip.toUsername} != bob`);
      if (tip.fromAddress !== alice.publicKey()) throw new Error('Recorded tip fromAddress mismatch');
      if (parseAmount(tip.amount) !== parseAmount(tipAmount)) {
        throw new Error(`Recorded tip amount ${tip.amount} != ${tipAmount}`);
      }
      return {
        status: res.status,
        tipId: tip.id,
        txHash: sent.hash,
        ledger: sent.horizon.ledger,
        createdAt: sent.horizon.createdAt,
        memo: sent.horizon.memo,
        amount: tip.amount,
        asset: apiCfg.asset.code,
        from: '@alice',
        to: '@bob',
        opType: sent.horizon.ops.find((o) => o.type === 'payment')?.type ?? null,
      };
    });

    // ------------------------------------------------------------------ 5. 3-way split
    const splitStep = await runStep('split', async () => {
      const createRes = await call('POST', '/api/splits', {
        creatorUsername: 'alice',
        creatorAddress: alice.publicKey(),
        mode: 'equal',
        total: '0.9',
        usernames: ['bob', 'carol'],
        memo: 'e2e-split',
        source: 'e2e',
      });
      if (createRes.status !== 201) {
        throw new Error(`POST /api/splits -> ${createRes.status} ${JSON.stringify(createRes.json)}`);
      }
      const split = createRes.json?.split;
      const pay = createRes.json?.pay;
      const token: string = split?.token;
      if (!token) throw new Error('POST /api/splits response missing token');
      const memo = `split:${token}`;
      if (pay?.memo !== memo) throw new Error(`Split pay.memo ${pay?.memo} != ${memo}`);
      if (pay?.to !== alice.publicKey()) throw new Error('Split pay.to is not alice');
      if (split.status !== 'open') throw new Error(`New split status ${split.status} != open`);
      const participants: any[] = split.participants ?? [];
      if (participants.length !== 3) throw new Error(`Split has ${participants.length} participants, expected 3`);
      const aliceShare = participants.find((p) => p.username === 'alice');
      const bobShare = participants.find((p) => p.username === 'bob');
      const carolShare = participants.find((p) => p.username === 'carol');
      if (!aliceShare || !bobShare || !carolShare) throw new Error('Split missing expected participants');
      if (aliceShare.status !== 'paid' || aliceShare.txHash !== null) {
        throw new Error('Creator share should be marked paid/kept without a txHash');
      }
      if (bobShare.status !== 'pending' || carolShare.status !== 'pending') {
        throw new Error('Bob and carol shares should start pending');
      }
      if (parseAmount(bobShare.amount) !== parseAmount('0.3') || parseAmount(carolShare.amount) !== parseAmount('0.3')) {
        throw new Error(`Split shares are not 0.3 each (bob=${bobShare.amount}, carol=${carolShare.amount})`);
      }

      // Bob pays his share.
      const bobSent = await sendPayment(bob, secrets.bob!, alice.publicKey(), bobShare.amount, memo, 'split-bob');
      assertPaymentOp(
        bobSent.horizon,
        {
          from: bob.publicKey(),
          to: alice.publicKey(),
          amount: bobShare.amount,
          code: apiCfg.asset.code,
          issuer: apiCfg.asset.issuer,
          memo,
        },
        'split-bob',
      );
      const bobPayRes = await call('POST', `/api/splits/${encodeURIComponent(token)}/pay`, {
        username: 'bob',
        fromAddress: bob.publicKey(),
        txHash: bobSent.hash,
      });
      if (bobPayRes.status !== 200) {
        throw new Error(`POST /api/splits/:id/pay (bob) -> ${bobPayRes.status} ${JSON.stringify(bobPayRes.json)}`);
      }
      if (bobPayRes.json?.split?.status !== 'open') {
        throw new Error(`Split should stay open after one share, got ${bobPayRes.json?.split?.status}`);
      }
      const bobPatched = (bobPayRes.json?.split?.participants ?? []).find((p: any) => p.username === 'bob');
      if (bobPatched?.status !== 'paid' || bobPatched?.txHash !== bobSent.hash) {
        throw new Error('Bob participant not marked paid with the right tx hash');
      }

      // Carol pays her share -> split settles.
      const carolSent = await sendPayment(carol, secrets.carol!, alice.publicKey(), carolShare.amount, memo, 'split-carol');
      assertPaymentOp(
        carolSent.horizon,
        {
          from: carol.publicKey(),
          to: alice.publicKey(),
          amount: carolShare.amount,
          code: apiCfg.asset.code,
          issuer: apiCfg.asset.issuer,
          memo,
        },
        'split-carol',
      );
      const carolPayRes = await call('POST', `/api/splits/${encodeURIComponent(token)}/pay`, {
        username: 'carol',
        fromAddress: carol.publicKey(),
        txHash: carolSent.hash,
      });
      if (carolPayRes.status !== 200) {
        throw new Error(`POST /api/splits/:id/pay (carol) -> ${carolPayRes.status} ${JSON.stringify(carolPayRes.json)}`);
      }
      const settled = carolPayRes.json?.split;
      if (settled?.status !== 'settled') {
        throw new Error(`Split did not settle after carol paid (status=${settled?.status})`);
      }
      if (!settled.settledAt || Number.isNaN(Date.parse(settled.settledAt))) {
        throw new Error(`Split settledAt is not a valid timestamp: ${JSON.stringify(settled.settledAt)}`);
      }
      if (!(settled.participants ?? []).every((p: any) => p.status === 'paid')) {
        throw new Error('Not all split participants are paid after settlement');
      }

      const finalRes = await call('GET', `/api/splits/${encodeURIComponent(token)}`);
      if (finalRes.status !== 200 || finalRes.json?.split?.status !== 'settled') {
        throw new Error(`GET /api/splits/:token final status failed: ${finalRes.status} ${JSON.stringify(finalRes.json)}`);
      }

      return {
        status: createRes.status,
        token,
        memo,
        creator: '@alice',
        total: finalRes.json.split.total,
        shares: { alice: aliceShare.amount, bob: bobShare.amount, carol: carolShare.amount },
        bob: {
          status: 'paid',
          txHash: bobSent.hash,
          ledger: bobSent.horizon.ledger,
          createdAt: bobSent.horizon.createdAt,
        },
        carol: {
          status: 'paid',
          txHash: carolSent.hash,
          ledger: carolSent.horizon.ledger,
          createdAt: carolSent.horizon.createdAt,
        },
        statusAfterBob: bobPayRes.json.split.status,
        finalStatus: finalRes.json.split.status,
        settledAt: finalRes.json.split.settledAt,
      };
    });

    // ------------------------------------------------------------------ 6. payment request
    const requestAmount = '0.4';
    const requestStep = await runStep('request', async () => {
      const createRes = await call('POST', '/api/requests', {
        creatorUsername: 'bob',
        creatorAddress: bob.publicKey(),
        amount: requestAmount,
        memo: 'e2e-request',
        source: 'e2e',
      });
      if (createRes.status !== 201) {
        throw new Error(`POST /api/requests -> ${createRes.status} ${JSON.stringify(createRes.json)}`);
      }
      const token: string = createRes.json?.request?.token;
      if (!token) throw new Error('POST /api/requests response missing token');

      const getRes = await call('GET', `/api/requests/${encodeURIComponent(token)}`);
      if (getRes.status !== 200) {
        throw new Error(`GET /api/requests/:token -> ${getRes.status} ${JSON.stringify(getRes.json)}`);
      }
      const memo = `req:${token}`;
      if (getRes.json?.pay?.memo !== memo) {
        throw new Error(`Request pay.memo ${getRes.json?.pay?.memo} != ${memo}`);
      }
      if (getRes.json?.pay?.to !== bob.publicKey()) throw new Error('Request pay.to is not bob');
      if (getRes.json?.request?.status !== 'open') throw new Error('New request status is not open');
      const amount = getRes.json.request.amount;

      const sent = await sendPayment(alice, secrets.alice!, bob.publicKey(), amount, memo, 'request-pay');
      assertPaymentOp(
        sent.horizon,
        {
          from: alice.publicKey(),
          to: bob.publicKey(),
          amount,
          code: apiCfg.asset.code,
          issuer: apiCfg.asset.issuer,
          memo,
        },
        'request-pay',
      );
      const payRes = await call('POST', `/api/requests/${encodeURIComponent(token)}/pay`, {
        fromAddress: alice.publicKey(),
        txHash: sent.hash,
      });
      if (payRes.status !== 200) {
        throw new Error(`POST /api/requests/:token/pay -> ${payRes.status} ${JSON.stringify(payRes.json)}`);
      }
      const paid = payRes.json?.request;
      if (paid?.status !== 'paid') throw new Error(`Request status after pay is ${paid?.status}, expected paid`);
      if (paid.txHash !== sent.hash) throw new Error(`Request txHash ${paid.txHash} != ${sent.hash}`);
      if (paid.paidByAddress !== alice.publicKey() || paid.paidByUsername !== 'alice') {
        throw new Error(`Request payer mismatch: ${paid.paidByUsername} / ${paid.paidByAddress}`);
      }
      if (!paid.paidAt || Number.isNaN(Date.parse(paid.paidAt))) {
        throw new Error(`Request paidAt is invalid: ${JSON.stringify(paid.paidAt)}`);
      }

      // Second pay attempt with a fresh (unused) hash must still be rejected 409: already paid.
      const secondHash = await sha256Hex(`orbitpay:e2e:v1:second-pay:${token}`);
      const secondRes = await call('POST', `/api/requests/${encodeURIComponent(token)}/pay`, {
        fromAddress: alice.publicKey(),
        txHash: secondHash,
      });
      if (secondRes.status !== 409) {
        throw new Error(`Second request pay expected 409, got ${secondRes.status} ${JSON.stringify(secondRes.json)}`);
      }

      const finalRes = await call('GET', `/api/requests/${encodeURIComponent(token)}`);
      if (finalRes.status !== 200 || finalRes.json?.request?.status !== 'paid') {
        throw new Error(`GET /api/requests/:token final status failed: ${finalRes.status} ${JSON.stringify(finalRes.json)}`);
      }

      return {
        status: createRes.status,
        token,
        memo,
        amount: paid.amount,
        txHash: sent.hash,
        ledger: sent.horizon.ledger,
        createdAt: sent.horizon.createdAt,
        paidAt: paid.paidAt,
        paidBy: paid.paidByUsername,
        secondPayStatus: secondRes.status,
        secondPayError: secondRes.json?.error ?? null,
      };
    });

    // ------------------------------------------------------------------ 7. x402 paid insight
    const x402Step = await runStep('x402', async () => {
      // 402 challenge without payment.
      const challengeRes = await call('GET', '/api/x402/insight');
      if (challengeRes.status !== 402) {
        throw new Error(`GET /api/x402/insight without payment expected 402, got ${challengeRes.status}`);
      }
      const challenge = challengeRes.json;
      const offer = challenge?.accepts?.[0];
      if (!offer) throw new Error('402 challenge missing accepts[0]');
      if (challenge.x402Version !== 1) throw new Error(`Unexpected x402Version ${challenge.x402Version}`);
      if (offer.scheme !== 'exact' || offer.network !== 'stellar-testnet') {
        throw new Error(`Unexpected x402 offer scheme/network: ${offer.scheme}/${offer.network}`);
      }
      const extra = offer.extra ?? {};
      if (!/^[0-9a-f]{16}$/.test(String(extra.nonce ?? ''))) {
        throw new Error(`x402 nonce is not 16 hex chars: ${JSON.stringify(extra.nonce)}`);
      }
      if (extra.memo !== `x402:${extra.nonce}`) {
        throw new Error(`x402 memo ${extra.memo} != x402:${extra.nonce}`);
      }
      if (offer.payTo !== apiCfg.x402.payTo) {
        throw new Error(`x402 payTo ${offer.payTo} != server config payTo ${apiCfg.x402.payTo}`);
      }
      if (!/^\d+$/.test(String(offer.maxAmountRequired ?? ''))) {
        throw new Error(`x402 maxAmountRequired invalid: ${JSON.stringify(offer.maxAmountRequired)}`);
      }
      const price = formatStroops(BigInt(String(offer.maxAmountRequired)), { group: false });

      // Build + sign the payment envelope client-side (same flow an x402 agent client uses).
      await syncSequence(alice.publicKey());
      const before = await requireChain().horizon.loadAccount(alice.publicKey());
      const seqBefore = BigInt(before.sequenceNumber());
      const xdr = await buildSignedPaymentXdr({
        horizonUrl: apiCfg.horizonUrl,
        networkPassphrase: apiCfg.networkPassphrase,
        secret: secrets.alice!,
        destination: offer.payTo,
        amount: price,
        assetCode: apiCfg.asset.code,
        assetIssuer: apiCfg.asset.issuer,
        memo: extra.memo,
      });
      const header = Buffer.from(
        JSON.stringify({
          x402Version: 1,
          scheme: 'exact',
          network: 'stellar-testnet',
          payload: { transaction: xdr },
        }),
      ).toString('base64');

      const paidRes = await call('GET', '/api/x402/insight', undefined, { 'X-PAYMENT': header });
      if (paidRes.status !== 200) {
        throw new Error(`Paid GET /api/x402/insight -> ${paidRes.status} ${JSON.stringify(paidRes.json)}`);
      }
      expectedSeq.set(alice.publicKey(), seqBefore + 1n);

      const body = paidRes.json;
      const receipt = body?.receipt;
      if (!receipt) throw new Error('Paid x402 response missing receipt');
      if (!TX_HASH_RE.test(String(receipt.txHash ?? ''))) {
        throw new Error(`x402 receipt txHash is not 64-hex: ${JSON.stringify(receipt.txHash)}`);
      }
      if (receipt.payer !== alice.publicKey()) throw new Error(`x402 receipt payer ${receipt.payer} != alice`);
      if (receipt.payTo !== offer.payTo) throw new Error('x402 receipt payTo mismatch');
      if (!Array.isArray(body.sections) || body.sections.length === 0) {
        throw new Error('Paid x402 response missing insight sections');
      }
      const receiptHeader = paidRes.headers.get('x-payment-response');
      if (!receiptHeader) throw new Error('Paid x402 response missing X-PAYMENT-RESPONSE header');
      let decoded: any;
      try {
        decoded = JSON.parse(Buffer.from(receiptHeader, 'base64').toString('utf8'));
      } catch {
        throw new Error('X-PAYMENT-RESPONSE header is not base64 JSON');
      }
      if (decoded?.success !== true || decoded?.transaction !== receipt.txHash) {
        throw new Error(`X-PAYMENT-RESPONSE mismatch: ${JSON.stringify(decoded)}`);
      }

      const horizon = await horizonTx(apiCfg.horizonUrl, receipt.txHash, 'x402');
      assertPaymentOp(
        horizon,
        {
          from: alice.publicKey(),
          to: offer.payTo,
          amount: price,
          code: apiCfg.asset.code,
          issuer: apiCfg.asset.issuer,
          memo: extra.memo,
        },
        'x402',
      );

      // Replaying the same paid envelope must be rejected (single-use nonce).
      const replayRes = await call('GET', '/api/x402/insight', undefined, { 'X-PAYMENT': header });
      if (replayRes.status !== 409) {
        throw new Error(`x402 replay expected 409, got ${replayRes.status} ${JSON.stringify(replayRes.json)}`);
      }

      return {
        challengeStatus: 402,
        status: 200,
        price: `${price} ${apiCfg.asset.code}`,
        priceStroops: String(offer.maxAmountRequired),
        payTo: offer.payTo,
        nonce: extra.nonce,
        memo: extra.memo,
        receiptId: receipt.id,
        txHash: receipt.txHash,
        ledger: horizon.ledger,
        createdAt: horizon.createdAt,
        settlementHeader: { success: decoded.success, transaction: decoded.transaction },
        insightSections: body.sections.length,
        replayStatus: replayRes.status,
      };
    });

    const summary = {
      ok: true,
      script: 'scripts/e2e-testnet.ts',
      api: API,
      network: apiCfg.network,
      horizonUrl: apiCfg.horizonUrl,
      asset: { code: apiCfg.asset.code, issuer: apiCfg.asset.issuer, label: apiCfg.asset.label },
      registryMode: apiCfg.registryMode,
      registryContractId: apiCfg.registryContractId,
      startedAt: runStartedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - runT0,
      steps,
    };
    console.log('\n=== E2E SUMMARY (JSON) ===');
    console.log(JSON.stringify(summary, null, 2));
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    console.error(`\nE2E_FAILED step=${failedStep ?? 'setup'}: ${message}`);
    const summary = {
      ok: false,
      script: 'scripts/e2e-testnet.ts',
      api: API,
      startedAt: runStartedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - runT0,
      failedStep: failedStep ?? 'setup',
      error: message,
      steps,
    };
    console.log('\n=== E2E SUMMARY (JSON) ===');
    console.log(JSON.stringify(summary, null, 2));
    process.exit(1);
  }
}

main().catch((err) => {
  // Setup failures (missing .env secrets, etc.) before any step ran.
  console.error('E2E_FAILED:', (err as Error)?.message ?? err);
  process.exit(1);
});
