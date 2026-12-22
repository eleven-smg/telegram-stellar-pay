/**
 * Shared helpers for the OrbitPay testnet scripts.
 *
 * These scripts talk to Stellar **testnet only** and never touch real funds. Secrets live in the
 * gitignored root `.env`; only public keys, contract ids and tx hashes are written to the
 * committed `deployment.json`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Memo,
  Operation,
  TransactionBuilder,
  type HorizonAccountResponse,
} from '@stellar/stellar-sdk';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ENV_PATH = path.join(ROOT_DIR, '.env');
export const DEPLOYMENT_PATH = path.join(ROOT_DIR, 'deployment.json');

export const NETWORK = 'testnet';
export const NETWORK_PASSPHRASE = 'Test SDF Network ; September 2015';
export const HORIZON_URL = 'https://horizon-testnet.stellar.org';
export const RPC_URL = 'https://soroban-testnet.stellar.org';
export const EXPLORER_URL = 'https://stellar.expert/explorer/testnet';
export const FRIENDBOT_URL = `${HORIZON_URL}/friendbot`;

export const ASSET_CODE = 'TUSD';
export const ASSET_LABEL = 'Test USDC (TUSD)';

export interface DeploymentFile {
  network: string;
  networkPassphrase: string;
  createdAt: string;
  updatedAt: string;
  asset: { code: string; issuer: string; sac: string | null; official: boolean; label: string };
  distributor: string;
  treasury: string;
  accounts: Record<string, { public: string }>;
  txs: Record<string, string>;
  registry: { contractId: string | null; wasmHash: string | null; deployTx: string | null; mode: 'contract' | 'backend' };
}

export function readDeployment(): DeploymentFile | null {
  try {
    return JSON.parse(fs.readFileSync(DEPLOYMENT_PATH, 'utf8')) as DeploymentFile;
  } catch {
    return null;
  }
}

export function writeDeployment(file: DeploymentFile): void {
  fs.writeFileSync(DEPLOYMENT_PATH, JSON.stringify(file, null, 2) + '\n', 'utf8');
}

/** Load `.env` into process.env (does not overwrite existing values). */
export function loadEnvFile(): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(ENV_PATH)) return out;
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && m[1] && m[2] !== undefined) out[m[1]] = m[2];
  }
  return out;
}

/** Merge new keys into `.env`, preserving everything already there. Never removes keys. */
export function mergeEnvFile(values: Record<string, string>): void {
  const existing = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
  const lines = existing.split(/\r?\n/);
  const seen = new Set<string>();
  const merged = lines
    .map((line) => {
      const m = /^([A-Z0-9_]+)=/.exec(line.trim());
      if (m && m[1] && values[m[1]] !== undefined) {
        seen.add(m[1]);
        return `${m[1]}=${values[m[1]]}`;
      }
      return line;
    })
    .filter((line, idx, arr) => !(line === '' && idx === arr.length - 1));
  const additions = Object.entries(values)
    .filter(([key]) => !seen.has(key))
    .map(([key, value]) => `${key}=${value}`);
  const next = [...merged, ...additions].join('\n').replace(/\n+$/, '') + '\n';
  fs.writeFileSync(ENV_PATH, next, 'utf8');
}

export const horizon = new Horizon.Server(HORIZON_URL);

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function accountExists(publicKey: string): Promise<boolean> {
  try {
    await horizon.loadAccount(publicKey);
    return true;
  } catch (err) {
    const status = (err as { response?: { status?: number } }).response?.status;
    if (status === 404) return false;
    throw err;
  }
}

/** Friendbot-fund an account if it does not exist yet. Returns the friendbot tx hash or null. */
export async function ensureFunded(publicKey: string, label: string): Promise<string | null> {
  if (await accountExists(publicKey)) {
    log(`  ${label}: already on testnet`);
    return null;
  }
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) {
    const body = await res.text();
    if (body.includes('createAccountAlreadyExist')) return null;
    throw new Error(`Friendbot failed for ${label} (${res.status}): ${body.slice(0, 200)}`);
  }
  const json = (await res.json()) as { hash?: string };
  log(`  ${label}: friendbot funded${json.hash ? ` (tx ${json.hash.slice(0, 16)}…)` : ''}`);
  // Friendbot takes a moment to land on-chain; wait so follow-up txs can load the account.
  for (let i = 0; i < 30; i++) {
    if (await accountExists(publicKey)) return json.hash ?? null;
    await sleep(2000);
  }
  throw new Error(`Friendbot did not create ${label} within 60s`);
}

export async function loadAccount(publicKey: string): Promise<HorizonAccountResponse> {
  return horizon.loadAccount(publicKey);
}

export interface SignSendResult {
  hash: string;
}

/** Build, sign and submit a transaction; waits for it to be included. */
export async function signAndSend(
  account: HorizonAccountResponse,
  operations: ReturnType<typeof Operation.payment>[],
  secret: string,
  memoText?: string | null,
): Promise<SignSendResult> {
  const kp = Keypair.fromSecret(secret);
  let builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE });
  for (const op of operations) builder = builder.addOperation(op);
  if (memoText) builder = builder.addMemo(Memo.text(memoText.slice(0, 28)));
  const tx = builder.setTimeout(120).build();
  tx.sign(kp);
  const res = await horizon.submitTransaction(tx);
  log(`    submitted tx ${res.hash.slice(0, 16)}…`);
  await waitForTransaction(res.hash);
  return { hash: res.hash };
}

/** Poll Horizon until the transaction is confirmed (or fails). */
export async function waitForTransaction(hash: string, timeoutMs = 120_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const record = await horizon.transactions().transaction(hash).call();
      if (record.successful) return;
      throw new Error(`Transaction ${hash} failed on-chain`);
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      if (status !== 404) throw err;
    }
    await sleep(2500);
  }
  throw new Error(`Transaction ${hash} was not confirmed within ${timeoutMs / 1000}s`);
}

export function tusdAsset(issuer: string): Asset {
  return new Asset(ASSET_CODE, issuer);
}

/** Run the stellar CLI, returning stdout+stderr and throwing on non-zero exit. */
export function stellarCli(args: string[], label: string): string {
  // Never echo secrets: mask the value that follows --source-account / -s.
  const masked = args.map((a, i) => (a === '--source-account' || a === '-s' ? '<secret>' : args[i - 1] === '--source-account' || args[i - 1] === '-s' ? '<secret>' : a));
  log(`  $ stellar ${masked.join(' ')}`.slice(0, 220));
  const res = spawnSync('stellar', args, {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    timeout: 10 * 60 * 1000,
    env: { ...process.env, STELLAR_NETWORK: NETWORK },
  });
  const output = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  if (res.status !== 0) {
    throw new Error(`stellar CLI failed for ${label} (exit ${res.status}):\n${output.slice(-2000)}`);
  }
  return output;
}

export function log(message: string): void {
  process.stdout.write(`${message}\n`);
}

export function banner(title: string): void {
  log(`\n=== ${title} ===`);
}
