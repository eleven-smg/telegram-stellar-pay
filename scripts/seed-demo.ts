/**
 * P3/P5 — Judge Mode seed: runs the server's own seedDemo() against real testnet.
 *
 * Creates (idempotently): @alice/@bob/@carol on-chain registrations (sponsored Soroban txs),
 * a real tip, a settled 3-way split, a paid payment request and an x402 insight purchase —
 * every one a real Stellar testnet transaction. Prints the tx hashes with explorer links.
 */
import { loadConfig } from '../apps/server/src/env';
import { createStore } from '../apps/server/src/store';
import { StellarService } from '../apps/server/src/stellar';
import { seedDemo } from '../apps/server/src/seed';
import { EXPLORER_URL, banner, log } from './lib';

async function main(): Promise<void> {
  banner('OrbitPay Judge Mode seed (real Stellar testnet transactions)');
  const config = loadConfig();
  if (!config.demoAccounts.alice || !config.demoAccounts.bob || !config.demoAccounts.carol) {
    throw new Error('Demo account secrets missing from .env — run `pnpm setup` first.');
  }
  const store = createStore({ dataDir: config.dataDir });
  const chain = new StellarService(config);
  const ctx = { config, store, chain, clock: Date.now };

  const health = await chain.health();
  log(`  horizon: ${health.horizon ? 'ok' : 'DOWN'} · rpc: ${health.rpc ? 'ok' : 'DOWN'} (ledger ${health.latestLedger ?? '?'})`);
  if (!health.horizon) throw new Error('Horizon is unreachable — cannot seed.');

  log(`  registry mode: ${config.registryMode}${config.registryContractId ? ` (${config.registryContractId})` : ''}`);
  log(`  asset: ${config.asset.code} — ${config.asset.label}`);

  const force = process.argv.includes('--force');
  const reset = process.argv.includes('--reset');
  const summary = await seedDemo(ctx, { force, reset });

  banner('Seeded transactions');
  const labels: Record<string, string> = {
    fund_alice: 'friendbot @alice',
    fund_bob: 'friendbot @bob',
    fund_carol: 'friendbot @carol',
    register_alice: 'on-chain register @alice',
    register_bob: 'on-chain register @bob',
    register_carol: 'on-chain register @carol',
    tip: 'tip @alice → @bob (1.5 TUSD, memo "coffee")',
    split_bob: 'split share @bob → @alice (10 TUSD)',
    split_carol: 'split share @carol → @alice (10 TUSD)',
    request: 'payment request @alice → @bob (4.5 TUSD, "movie tickets")',
    x402: 'x402 insight purchase @alice → treasury (0.05 TUSD)',
  };
  for (const [key, hash] of Object.entries(summary.txs)) {
    const label = labels[key] ?? key;
    log(`  ${label}`);
    log(`    ${hash}`);
    log(`    ${EXPLORER_URL}/tx/${hash}`);
  }
  if (summary.splitToken) {
    log(`\n  split page:  ${config.publicBaseUrl}/#/split?id=${summary.splitToken}`);
  }
  if (summary.requestToken) {
    log(`  request page: ${config.publicBaseUrl}/#/pay?token=${summary.requestToken}`);
  }
  log(`\n  seededAt: ${summary.seededAt}${summary.alreadySeeded ? ' (already seeded — use --force to re-run)' : ''}`);
  log('  Start the server with `pnpm dev:api` and open the Mini App → Judge Mode to see it all.');
}

main().catch((err) => {
  log(`\nSEED FAILED: ${(err as Error).message}`);
  process.exit(1);
});
