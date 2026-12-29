import type {
  Activity,
  ActivityDirection,
  ActivityKind,
  BotMessage,
  PaymentRequest,
  Split,
  Tip,
  X402Receipt,
} from '@shared/types';
import { newId } from '@shared/ids';

export interface UserRecord {
  id: string;
  username: string;
  address: string;
  tgHash: string | null;
  source: 'contract' | 'demo' | 'seed';
  contractId: string | null;
  txHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NonceRecord {
  nonce: string;
  resource: string;
  amount: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  payer: string | null;
  txHash: string | null;
}

export interface Db {
  version: 1;
  users: UserRecord[];
  tips: Tip[];
  splits: Split[];
  requests: PaymentRequest[];
  activity: Activity[];
  x402: X402Receipt[];
  nonces: NonceRecord[];
  botFeed: BotMessage[];
  meta: {
    seededAt: string | null;
    lastIndexerAt: string | null;
    indexerCursor: string | null;
    lastIndexerError: string | null;
    /** Transaction links from the canonical seed run (fund/register/tip/split/request/x402). */
    seedTxs?: Record<string, string> | null;
  };
}

export function emptyDb(): Db {
  return {
    version: 1,
    users: [],
    tips: [],
    splits: [],
    requests: [],
    activity: [],
    x402: [],
    nonces: [],
    botFeed: [],
    meta: { seededAt: null, lastIndexerAt: null, indexerCursor: null, lastIndexerError: null, seedTxs: null },
  };
}

export function findUserByName(db: Db, username: string): UserRecord | undefined {
  const name = username.replace(/^@/, '').toLowerCase();
  return db.users.find((u) => u.username === name);
}

export function findUserByAddress(db: Db, address: string): UserRecord | undefined {
  return db.users.find((u) => u.address === address);
}

export function findUserByTgHash(db: Db, tgHash: string): UserRecord | undefined {
  return db.users.find((u) => u.tgHash === tgHash);
}

/**
 * Any tx hash can only be recorded once as an app-level payment (idempotency).
 *
 * Indexer-generated `receive` rows are only derived placeholders for on-chain payments that
 * have not been claimed by an app flow yet. They deliberately do NOT count as "seen" here:
 * the background indexer can observe and record an incoming payment seconds before the client
 * calls POST /api/tips, /splits/:id/pay or /requests/:token/pay. When the app flow records the
 * transaction it upgrades those placeholders (see dropIndexerPlaceholders) instead of failing.
 */
export function txHashSeen(db: Db, hash: string): boolean {
  if (!hash) return false;
  return (
    db.tips.some((t) => t.txHash === hash) ||
    db.splits.some((s) => s.participants.some((p) => p.txHash === hash)) ||
    db.requests.some((r) => r.txHash === hash) ||
    db.x402.some((x) => x.txHash === hash)
  );
}

/** Remove derived indexer placeholders for a tx hash once an app flow records it properly. */
export function dropIndexerPlaceholders(db: Db, hash: string): number {
  if (!hash) return 0;
  const before = db.activity.length;
  db.activity = db.activity.filter((a) => !(a.txHash === hash && a.refId === 'indexer'));
  return before - db.activity.length;
}

export interface ActivityInput {
  address: string;
  kind: ActivityKind;
  direction: ActivityDirection;
  amount: string;
  asset: string;
  counterparty?: string | null;
  memo?: string | null;
  txHash?: string | null;
  refId?: string | null;
  createdAt?: string;
}

export function addActivity(db: Db, input: ActivityInput): Activity {
  const activity: Activity = {
    id: newId('act'),
    address: input.address,
    kind: input.kind,
    direction: input.direction,
    counterparty: input.counterparty ?? null,
    amount: input.amount,
    asset: input.asset,
    memo: input.memo ?? null,
    txHash: input.txHash ?? null,
    refId: input.refId ?? null,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  db.activity.push(activity);
  return activity;
}

export function upsertUser(db: Db, record: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'> & Partial<Pick<UserRecord, 'id'>>): UserRecord {
  const now = new Date().toISOString();
  const existing = db.users.find((u) => u.address === record.address || u.username === record.username);
  if (existing) {
    // Free the old username slot if the address renamed itself.
    if (existing.username !== record.username) {
      db.users = db.users.filter((u) => u !== existing);
    }
    const updated: UserRecord = {
      ...existing,
      ...record,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: now,
    };
    const idx = db.users.indexOf(existing);
    if (idx >= 0) db.users[idx] = updated;
    else db.users.push(updated);
    return updated;
  }
  const created: UserRecord = {
    id: record.id ?? newId('usr'),
    username: record.username,
    address: record.address,
    tgHash: record.tgHash,
    source: record.source,
    contractId: record.contractId,
    txHash: record.txHash,
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(created);
  return created;
}

export function recordTip(
  db: Db,
  input: Omit<Tip, 'id' | 'createdAt'> & { createdAt?: string },
): Tip {
  const tip: Tip = { ...input, id: newId('tip'), createdAt: input.createdAt ?? new Date().toISOString() };
  db.tips.push(tip);
  return tip;
}

export function findSplit(db: Db, idOrToken: string): Split | undefined {
  return db.splits.find((s) => s.id === idOrToken || s.token === idOrToken);
}

export function findRequest(db: Db, idOrToken: string): PaymentRequest | undefined {
  return db.requests.find((r) => r.id === idOrToken || r.token === idOrToken);
}

export function splitStatus(split: Split): Split['status'] {
  return split.participants.length > 0 && split.participants.every((p) => p.status === 'paid') ? 'settled' : 'open';
}

/** Recompute + persist derived split status. */
export function refreshSplit(split: Split): Split {
  split.status = splitStatus(split);
  if (split.status === 'settled' && !split.settledAt) split.settledAt = new Date().toISOString();
  return split;
}

export function activityFor(db: Db, address: string, limit = 50): Activity[] {
  return db.activity
    .filter((a) => a.address === address)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, limit);
}
