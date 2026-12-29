import type { FastifyBaseLogger } from 'fastify';
import { addActivity } from './db';
import type { AppContext } from './context';
import type { Store } from './store';

export interface IndexerResult {
  added: number;
  scanned: number;
  errors: Array<{ address: string; error: string }>;
  durationMs?: number;
}

export interface IndexerStatus {
  running: boolean;
  intervalMs: number;
  lastIndexerAt: string | null;
  lastIndexerError: string | null;
  indexerCursor: string | null;
  lastResult: {
    added: number;
    scanned: number;
    errors: number;
    durationMs: number;
    finishedAt: string;
  } | null;
}

interface IndexerState {
  current: Promise<IndexerResult> | null;
  lastResult: IndexerStatus['lastResult'];
  intervalMs: number;
}

/** Per-store state so overlapping background + manual syncs share one run instead of duplicating. */
const states = new WeakMap<Store, IndexerState>();

function stateFor(store: Store): IndexerState {
  let state = states.get(store);
  if (!state) {
    state = { current: null, lastResult: null, intervalMs: 20_000 };
    states.set(store, state);
  }
  return state;
}

/**
 * Reconcile on-chain incoming payments for every registered wallet into the activity feed.
 * Idempotent: an activity row is keyed by (address, txHash) so app-recorded payments and
 * previously indexed rows are never duplicated. Concurrent calls for the same store share
 * the in-flight run.
 */
export function syncPayments(ctx: AppContext): Promise<IndexerResult> {
  const state = stateFor(ctx.store);
  if (state.current) return state.current;
  const run = doSync(ctx).finally(() => {
    if (state.current === run) state.current = null;
  });
  state.current = run;
  return run;
}

async function doSync(ctx: AppContext): Promise<IndexerResult> {
  const startedAt = Date.now();
  const db = await ctx.store.read();
  const addresses = [...new Set(db.users.map((u) => u.address))];
  const result: IndexerResult = { added: 0, scanned: 0, errors: [], durationMs: 0 };
  let newestCursor: string | null = db.meta.indexerCursor;

  for (const address of addresses) {
    try {
      const payments = await ctx.chain.recentPayments(address, 50);
      result.scanned += payments.length;
      for (const p of payments) {
        if (!newestCursor || p.createdAt > newestCursor) newestCursor = p.createdAt;
      }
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

  const finishedAt = new Date(ctx.clock()).toISOString();
  result.durationMs = Date.now() - startedAt;
  await ctx.store.mutate((d) => {
    d.meta.lastIndexerAt = finishedAt;
    d.meta.indexerCursor = newestCursor;
    d.meta.lastIndexerError = result.errors.length ? result.errors.map((e) => e.error).join('; ') : null;
  });

  const state = stateFor(ctx.store);
  state.lastResult = {
    added: result.added,
    scanned: result.scanned,
    errors: result.errors.length,
    durationMs: result.durationMs ?? 0,
    finishedAt,
  };
  return result;
}

/** Current indexer health/cursor status, combining persisted meta with in-process run state. */
export async function indexerStatus(ctx: AppContext): Promise<IndexerStatus> {
  const db = await ctx.store.read();
  const state = stateFor(ctx.store);
  return {
    running: state.current !== null,
    intervalMs: state.intervalMs,
    lastIndexerAt: db.meta.lastIndexerAt,
    lastIndexerError: db.meta.lastIndexerError,
    indexerCursor: db.meta.indexerCursor,
    lastResult: state.lastResult,
  };
}

/** Run the indexer on an interval. Returns a stop function. */
export function startIndexer(ctx: AppContext, log?: Pick<FastifyBaseLogger, 'info' | 'warn'>, intervalMs = 20_000): () => void {
  const state = stateFor(ctx.store);
  state.intervalMs = intervalMs;
  const tick = async () => {
    try {
      const res = await syncPayments(ctx);
      if (res.added > 0) log?.info({ added: res.added, scanned: res.scanned }, 'indexer added activity');
      if (res.errors.length) log?.warn({ errors: res.errors.length }, 'indexer had errors');
    } catch (err) {
      log?.warn({ err: (err as Error).message }, 'indexer tick failed');
    }
  };
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
  void tick();
  return () => clearInterval(timer);
}
