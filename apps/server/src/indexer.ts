import type { FastifyBaseLogger } from 'fastify';
import { addActivity } from './db';
import type { AppContext } from './context';

export interface IndexerResult {
  added: number;
  scanned: number;
  errors: Array<{ address: string; error: string }>;
}

/**
 * Reconcile on-chain incoming payments for every registered wallet into the activity feed.
 * Idempotent: an activity row is keyed by (address, txHash) so app-recorded payments and
 * previously indexed rows are never duplicated.
 */
export async function syncPayments(ctx: AppContext): Promise<IndexerResult> {
  const db = await ctx.store.read();
  const addresses = [...new Set(db.users.map((u) => u.address))];
  const result: IndexerResult = { added: 0, scanned: 0, errors: [] };

  for (const address of addresses) {
    try {
      const payments = await ctx.chain.recentPayments(address, 20);
      result.scanned += payments.length;
      await ctx.store.mutate((d) => {
        for (const p of payments) {
          if (p.to !== address) continue;
          if (p.assetCode !== ctx.config.asset.code) continue;
          if (p.assetIssuer && ctx.config.asset.issuer && p.assetIssuer !== ctx.config.asset.issuer) continue;
          const known = d.activity.some((a) => a.address === address && a.txHash === p.txHash);
          if (known) continue;
          addActivity(d, {
            address,
            kind: 'receive',
            direction: 'in',
            amount: p.amount,
            asset: p.assetCode,
            counterparty: p.from,
            memo: p.memo,
            txHash: p.txHash,
            refId: 'indexer',
            createdAt: p.createdAt,
          });
          result.added += 1;
        }
      });
    } catch (err) {
      result.errors.push({ address, error: (err as Error).message });
    }
  }

  await ctx.store.mutate((d) => {
    d.meta.lastIndexerAt = new Date(ctx.clock()).toISOString();
    d.meta.lastIndexerError = result.errors.length ? result.errors.map((e) => e.error).join('; ') : null;
  });
  return result;
}

/** Run the indexer on an interval. Returns a stop function. */
export function startIndexer(ctx: AppContext, log?: Pick<FastifyBaseLogger, 'info' | 'warn'>, intervalMs = 20_000): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const res = await syncPayments(ctx);
      if (res.added > 0) log?.info({ added: res.added, scanned: res.scanned }, 'indexer added activity');
      if (res.errors.length) log?.warn({ errors: res.errors.length }, 'indexer had errors');
    } catch (err) {
      log?.warn({ err: (err as Error).message }, 'indexer tick failed');
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
  void tick();
  return () => clearInterval(timer);
}
