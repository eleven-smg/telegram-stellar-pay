/**
 * P1-T2 — Testnet bootstrap for OrbitPay.
 *
 * Idempotently:
 *   1. generates (or reuses from .env) the testnet keypairs: issuer, distributor, server,
 *      treasury, alice, bob, carol,
 *   2. friendbot-funds every account,
 *   3. issues the demo asset TUSD ("Test USDC (TUSD)") from the issuer account,
 *   4. deploys the Stellar Asset Contract (SAC) wrapping TUSD,
 *   5. gives distributor/trustlines + 500 TUSD to each demo user,
 *   6. writes public info to deployment.json and secrets/config to the gitignored .env.
 *
 * Testnet only. Never touches real funds. Re-running is safe: existing accounts, assets and
 * SACs are detected and reused.
 */
import { Asset, Keypair, Operation } from '@stellar/stellar-sdk';
import {
  ASSET_CODE,
  ASSET_LABEL,
  DEPLOYMENT_PATH,
  NETWORK,
  NETWORK_PASSPHRASE,
  RPC_URL,
  banner,
  ensureFunded,
  loadAccount,
  loadEnvFile,
  log,
  mergeEnvFile,
  readDeployment,
  signAndSend,
  stellarCli,
  tusdAsset,
  writeDeployment,
  type DeploymentFile,
} from './lib';

type Role = 'issuer' | 'distributor' | 'server' | 'treasury' | 'alice' | 'bob' | 'carol';
const ROLES: Role[] = ['issuer', 'distributor', 'server', 'treasury', 'alice', 'bob', 'carol'];
const SECRET_ENV: Record<Role, string> = {
  issuer: 'ISSUER_SECRET',
  distributor: 'DISTRIBUTOR_SECRET',
  server: 'SERVER_SECRET',
  treasury: 'TREASURY_SECRET',
  alice: 'ALICE_SECRET',
  bob: 'BOB_SECRET',
  carol: 'CAROL_SECRET',
};

const DEMO_BALANCE = '500';
const DISTRIBUTOR_BALANCE = '1000000';

async function main(): Promise<void> {
  banner('OrbitPay testnet setup (TUSD demo asset)');
  const env = loadEnvFile();
  const previous = readDeployment();

  // ---------------------------------------------------------------- 1. keypairs
  banner('1/6 Key pairs');
  const secrets = {} as Record<Role, string>;
  const publics = {} as Record<Role, string>;
  for (const role of ROLES) {
    const envName = SECRET_ENV[role];
    let secret = env[envName] ?? process.env[envName];
    if (secret) {
      try {
        publics[role] = Keypair.fromSecret(secret).publicKey();
        log(`  ${role}: reused from .env (${publics[role].slice(0, 8)}…)`);
      } catch {
        log(`  ${role}: .env secret invalid — generating a fresh key pair`);
        secret = undefined;
      }
    }
    if (!secret) {
      const kp = Keypair.random();
      secret = kp.secret();
      publics[role] = kp.publicKey();
      log(`  ${role}: generated (${publics[role].slice(0, 8)}…)`);
    }
    secrets[role] = secret;
  }

  // A fresh clone has no .env, so new keypairs are generated even though the committed
  // deployment.json describes the original 2026-12-22 deployment. Only reuse the old SAC,
  // txs and registry when the issuer public key matches this run; otherwise start clean.
  const sameDeployment = previous?.asset.issuer === publics.issuer;
  const existing = sameDeployment ? previous : null;

  // ---------------------------------------------------------------- 2. friendbot funding
  banner('2/6 Friendbot funding');
  const txs: Record<string, string> = { ...(existing?.txs ?? {}) };
  for (const role of ROLES) {
    const hash = await ensureFunded(publics[role], role);
    if (hash) txs[`fund_${role}`] = hash;
  }

  // ---------------------------------------------------------------- 3. issue TUSD
  banner(`3/6 Issue ${ASSET_CODE} (${ASSET_LABEL}) from the issuer account`);
  const asset = tusdAsset(publics.issuer);
  const distributorAccount = await loadAccount(publics.distributor);

  // 3a. distributor trustline (required before anyone can hold TUSD)
  const hasTrust = distributorAccount.balances.some(
    (b) => 'asset_code' in b && b.asset_type !== 'native' && (b as { asset_code: string }).asset_code === ASSET_CODE,
  );
  if (!hasTrust) {
    log('  creating distributor trustline…');
    const { hash } = await signAndSend(
      distributorAccount,
      [Operation.changeTrust({ asset, limit: '10000000' })],
      secrets.distributor,
    );
    txs.trust_distributor = hash;
  } else {
    log('  distributor already trusts TUSD');
  }

  // 3b. issuer mints DISTRIBUTOR_BALANCE to the distributor
  const issuerAccount = await loadAccount(publics.issuer);
  const distributorHolds = distributorAccount.balances.find(
    (b) => 'asset_code' in b && b.asset_type !== 'native' && (b as { asset_code: string }).asset_code === ASSET_CODE,
  ) as { balance: string } | undefined;
  if (!distributorHolds || Number(distributorHolds.balance) < Number(DISTRIBUTOR_BALANCE)) {
    log(`  minting ${DISTRIBUTOR_BALANCE} ${ASSET_CODE} to the distributor…`);
    const { hash } = await signAndSend(
      issuerAccount,
      [Operation.payment({ destination: publics.distributor, asset, amount: DISTRIBUTOR_BALANCE })],
      secrets.issuer,
      'orbitpay-issue',
    );
    txs.issue_distributor = hash;
  } else {
    log(`  distributor already holds ${distributorHolds.balance} ${ASSET_CODE}`);
  }

  // ---------------------------------------------------------------- 4. SAC
  banner('4/6 Stellar Asset Contract for TUSD');
  const envSacMatchesIssuer = env.ASSET_ISSUER === publics.issuer;
  let sac = existing?.asset.sac ?? (envSacMatchesIssuer ? env.ASSET_SAC : null) ?? null;
  if (!sac) {
    log('  deploying SAC via stellar CLI (this can take a minute)…');
    const output = stellarCli(
      [
        'contract',
        'asset',
        'deploy',
        '--asset',
        `${ASSET_CODE}:${publics.issuer}`,
        '--source-account',
        secrets.issuer,
        '--network',
        NETWORK,
        '--rpc-url',
        RPC_URL,
        '--network-passphrase',
        NETWORK_PASSPHRASE,
      ],
      'asset deploy',
    );
    const match = /C[A-Z2-7]{55}/.exec(output);
    if (!match) throw new Error(`Could not parse a contract id from stellar CLI output:\n${output.slice(-1500)}`);
    sac = match[0];
    log(`  SAC deployed: ${sac}`);
  } else {
    log(`  SAC already deployed: ${sac}`);
  }
  // Sanity check: the deterministic SAC id derived from the asset must match.
  const derivedSac = new Asset(ASSET_CODE, publics.issuer).contractId(NETWORK_PASSPHRASE);
  if (derivedSac !== sac) {
    log(`  note: deterministic SAC id is ${derivedSac}; recorded ${sac}`);
  }

  // ---------------------------------------------------------------- 5. demo users
  banner(`5/6 Demo users (alice/bob/carol): trustline + ${DEMO_BALANCE} ${ASSET_CODE}`);
  const distributorFresh = await loadAccount(publics.distributor);

  // 5a. treasury needs a trustline so it can receive x402 payments (no balance required).
  {
    const treasuryAccount = await loadAccount(publics.treasury);
    const trusted = treasuryAccount.balances.some(
      (b) => 'asset_code' in b && b.asset_type !== 'native' && (b as { asset_code: string }).asset_code === ASSET_CODE,
    );
    if (!trusted) {
      const { hash } = await signAndSend(treasuryAccount, [Operation.changeTrust({ asset, limit: '1000000' })], secrets.treasury);
      txs.trust_treasury = hash;
      log('  treasury: trustline created');
    } else {
      log('  treasury: already trusts TUSD');
    }
  }

  // 5b. demo users
  for (const role of ['alice', 'bob', 'carol'] as const) {
    const account = await loadAccount(publics[role]);
    const trusted = account.balances.some(
      (b) => 'asset_code' in b && b.asset_type !== 'native' && (b as { asset_code: string }).asset_code === ASSET_CODE,
    );
    if (!trusted) {
      const { hash } = await signAndSend(account, [Operation.changeTrust({ asset, limit: '1000000' })], secrets[role]);
      txs[`trust_${role}`] = hash;
    }
    const holds = account.balances.find(
      (b) => 'asset_code' in b && b.asset_type !== 'native' && (b as { asset_code: string }).asset_code === ASSET_CODE,
    ) as { balance: string } | undefined;
    if (!holds || Number(holds.balance) < Number(DEMO_BALANCE)) {
      const { hash } = await signAndSend(
        distributorFresh,
        [Operation.payment({ destination: publics[role], asset, amount: DEMO_BALANCE })],
        secrets.distributor,
        `orbitpay-${role}`,
      );
      txs[`fund_${role}_tusd`] = hash;
    } else {
      log(`  ${role}: already holds ${holds.balance} ${ASSET_CODE}`);
    }
  }

  // ---------------------------------------------------------------- 6. write outputs
  banner('6/6 deployment.json + .env');
  const deployment: DeploymentFile = {
    network: NETWORK,
    networkPassphrase: NETWORK_PASSPHRASE,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    asset: { code: ASSET_CODE, issuer: publics.issuer, sac, official: false, label: ASSET_LABEL },
    distributor: publics.distributor,
    treasury: publics.treasury,
    accounts: Object.fromEntries(ROLES.map((role) => [role, { public: publics[role] }])),
    txs,
    registry: existing?.registry ?? { contractId: null, wasmHash: null, deployTx: null, mode: 'backend' },
  };
  writeDeployment(deployment);
  log(`  wrote ${DEPLOYMENT_PATH}`);

  mergeEnvFile({
    NETWORK,
    NETWORK_PASSPHRASE,
    HORIZON_URL: 'https://horizon-testnet.stellar.org',
    RPC_URL,
    EXPLORER_URL: 'https://stellar.expert/explorer/testnet',
    ASSET_CODE,
    ASSET_ISSUER: publics.issuer,
    ASSET_SAC: sac,
    ISSUER_SECRET: secrets.issuer,
    DISTRIBUTOR_SECRET: secrets.distributor,
    SERVER_SECRET: secrets.server,
    TREASURY_SECRET: secrets.treasury,
    ALICE_SECRET: secrets.alice,
    BOB_SECRET: secrets.bob,
    CAROL_SECRET: secrets.carol,
    X402_PAY_TO: publics.treasury,
    X402_PRICE: '0.05',
    X402_PRICE_STROOPS: '500000',
    PUBLIC_BASE_URL: 'http://localhost:8787',
    DEMO_MODE: '1',
    JUDGE_MODE: '1',
    REGISTRY_MODE: deployment.registry.contractId ? 'contract' : 'backend',
    ...(deployment.registry.contractId ? { REGISTRY_CONTRACT_ID: deployment.registry.contractId } : {}),
  });
  log('  merged secrets + config into .env (gitignored)');

  banner('Done — public facts');
  log(`  network:        ${NETWORK}`);
  log(`  asset:          ${ASSET_CODE} issued by ${publics.issuer} (${ASSET_LABEL})`);
  log(`  SAC:            ${sac}`);
  log(`  distributor:    ${publics.distributor}`);
  log(`  treasury:       ${publics.treasury} (x402 payTo)`);
  for (const role of ['alice', 'bob', 'carol'] as const) {
    log(`  @${role}:`.padEnd(17) + ` ${publics[role]}`);
  }
  log(`  explorer:       ${'https://stellar.expert/explorer/testnet/account/' + publics.issuer}`);
  log('\nNext: pnpm deploy:registry  (deploys the Soroban username registry)');
}

main().catch((err) => {
  log(`\nSETUP FAILED: ${(err as Error).message}`);
  process.exit(1);
});
