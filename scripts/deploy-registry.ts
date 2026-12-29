/**
 * P1-T3 — Build (if needed) and deploy the OrbitPay username registry contract to Stellar
 * testnet, then verify it answers a `resolve_name` simulation.
 *
 * Records the real contract id, wasm hash and deploy tx hash in deployment.json and .env.
 * Testnet only; re-running redeploys a fresh instance if the previous one cannot be verified.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
} from '@stellar/stellar-sdk';
import {
  banner,
  loadEnvFile,
  log,
  mergeEnvFile,
  readDeployment,
  stellarCli,
  writeDeployment,
  NETWORK,
  NETWORK_PASSPHRASE,
  RPC_URL,
  HORIZON_URL,
  horizon,
  ROOT_DIR,
} from './lib';

const MANIFEST = path.join(ROOT_DIR, 'contracts', 'registry', 'Cargo.toml');
const WASM_DIR = path.join(ROOT_DIR, 'contracts', 'registry', 'target', 'wasm32v1-none', 'release');

function toolchainEnv(): NodeJS.ProcessEnv {
  const rustupHome = path.join(ROOT_DIR, '.toolchain', 'rustup');
  const cargoHome = path.join(ROOT_DIR, '.toolchain', 'cargo');
  // Only use the repo-local toolchain when its rustup home and cargo binaries actually exist
  // (the original build machine). A fresh clone may contain partial cache folders such as
  // `.toolchain/cargo/registry`; forcing CARGO_HOME there would make offline builds fail.
  if (!fs.existsSync(rustupHome) || !fs.existsSync(path.join(cargoHome, 'bin'))) {
    return { ...process.env, CARGO_BUILD_JOBS: '1' };
  }
  return {
    ...process.env,
    RUSTUP_HOME: rustupHome,
    CARGO_HOME: cargoHome,
    RUSTUP_TOOLCHAIN: 'stable-x86_64-pc-windows-gnu',
    RUSTUP_AUTO_INSTALL: '0',
    CARGO_BUILD_JOBS: '1',
    PATH: `${path.join(cargoHome, 'bin')};${process.env.PATH}`,
  };
}

function buildWasm(): string {
  banner('Building registry wasm (stellar contract build)');
  const res = spawnSync(
    'stellar',
    [
      'contract',
      'build',
      '--manifest-path',
      MANIFEST,
      '--profile',
      'release',
      '--out-dir',
      WASM_DIR,
    ],
    { cwd: ROOT_DIR, encoding: 'utf8', env: toolchainEnv(), timeout: 30 * 60 * 1000 },
  );
  const output = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  if (res.status !== 0) {
    throw new Error(`stellar contract build failed (exit ${res.status}):\n${output.slice(-3000)}`);
  }
  const wasmPath = path.join(WASM_DIR, 'orbit_registry.wasm');
  if (!fs.existsSync(wasmPath)) {
    throw new Error(`Build finished but ${wasmPath} does not exist.\n${output.slice(-1500)}`);
  }
  const size = fs.statSync(wasmPath).size;
  log(`  wasm built: ${wasmPath} (${size} bytes)`);
  return wasmPath;
}

async function verifyContract(contractId: string, serverSecret: string): Promise<boolean> {
  try {
    const server = new rpc.Server(RPC_URL);
    const account = await horizon.loadAccount(Keypair.fromSecret(serverSecret).publicKey());
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(new Contract(contractId).call('resolve_name', nativeToScVal('alice', { type: 'string' })))
      .setTimeout(60)
      .build();
    const sim = await server.simulateTransaction(tx);
    return rpc.Api.isSimulationSuccess(sim);
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  banner('OrbitPay registry deploy (Stellar testnet)');
  const env = loadEnvFile();
  const deployment = readDeployment();
  if (!deployment) throw new Error('deployment.json not found — run `pnpm setup` first.');

  const serverSecret = env.SERVER_SECRET ?? process.env.SERVER_SECRET;
  if (!serverSecret) throw new Error('SERVER_SECRET missing from .env — run `pnpm setup` first.');
  const serverKeypair = Keypair.fromSecret(serverSecret);
  const serverPublic = serverKeypair.publicKey();

  // Idempotency: verify an existing deployment before redeploying.
  if (deployment.registry.contractId && (await verifyContract(deployment.registry.contractId, serverSecret))) {
    banner('Registry already deployed and responding — nothing to do');
    log(`  contract id: ${deployment.registry.contractId}`);
    log(`  deploy tx:   ${deployment.registry.deployTx ?? 'n/a'}`);
    return;
  }

  const wasmPath = fs.existsSync(path.join(WASM_DIR, 'orbit_registry.wasm'))
    ? path.join(WASM_DIR, 'orbit_registry.wasm')
    : buildWasm();
  const wasmHash = createHash('sha256').update(fs.readFileSync(wasmPath)).digest('hex');
  log(`  wasm sha256: ${wasmHash}`);

  banner('Deploying to testnet');
  const output = stellarCli(
    [
      'contract',
      'deploy',
      '--wasm',
      wasmPath,
      '--source-account',
      serverSecret,
      '--network',
      NETWORK,
      '--rpc-url',
      RPC_URL,
      '--network-passphrase',
      NETWORK_PASSPHRASE,
    ],
    'contract deploy',
  );
  log(output.trim().split('\n').slice(-6).join('\n'));
  const match = /C[A-Z2-7]{55}/.exec(output);
  if (!match) throw new Error(`Could not parse a contract id from deploy output:\n${output.slice(-1500)}`);
  const contractId = match[0];
  log(`  contract id: ${contractId}`);

  // The deploy tx is the newest transaction from the sponsor account (this script is the only
  // writer of that key during setup/deploy).
  let deployTx: string | null = null;
  try {
    const page = await horizon.transactions().forAccount(serverPublic).order('desc').limit(1).call();
    deployTx = page.records[0]?.id ?? null;
  } catch {
    /* best effort */
  }
  log(`  deploy tx:   ${deployTx ?? 'could not resolve (check stellar.expert)'}`);

  banner('Verifying the deployed contract answers resolve_name');
  const ok = await verifyContract(contractId, serverSecret);
  if (!ok) throw new Error(`Contract ${contractId} did not pass the post-deploy simulation check`);
  log('  resolve_name simulation: OK');

  deployment.registry = { contractId, wasmHash, deployTx, mode: 'contract' };
  deployment.updatedAt = new Date().toISOString();
  writeDeployment(deployment);
  mergeEnvFile({ REGISTRY_MODE: 'contract', REGISTRY_CONTRACT_ID: contractId });
  log('\nDeployment recorded in deployment.json + .env');
  log(`  explorer: https://stellar.expert/explorer/testnet/contract/${contractId}`);
}

main().catch((err) => {
  log(`\nDEPLOY FAILED: ${(err as Error).message}`);
process.exit(1);
});
