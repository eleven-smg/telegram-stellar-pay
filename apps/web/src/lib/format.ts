import { formatAmount, formatStroops, parseAmount, STROOP_FACTOR } from '@shared/money';
import { truncateMemo } from '@shared/validate';
import type { ActivityKind } from '@shared/types';
import type { WebConfig } from './api';

/**
 * Display helpers. User input is always parsed with `parseAmount` (never parseFloat);
 * stored amounts (stroop strings from the API) are displayed with `formatStroops`.
 */

/** Canonical decimal string for an API body or a Stellar operation amount. */
export function canonicalAmount(stroops: bigint): string {
  return formatStroops(stroops, { group: false });
}

/**
 * Parse an arbitrary stroop-string balance (possibly larger than the app's input cap)
 * for display only. Returns null when the value is not a valid decimal.
 */
export function unitsToStroops(value: string | null | undefined): bigint | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(raw);
  if (!m) return null;
  const whole = BigInt(m[1] as string);
  const frac = BigInt((m[2] ?? '').padEnd(7, '0') || '0');
  return whole * STROOP_FACTOR + frac;
}

/** Display a stored stroop string ("1.5", "100.0000000") as a human amount. */
export function formatUnits(value: string | null | undefined, fallback = '0'): string {
  const stroops = unitsToStroops(value);
  if (stroops === null) return fallback;
  return formatAmount(stroops);
}

/** Display a bigint amount of stroops. */
export function formatStroopString(stroops: bigint, opts?: { group?: boolean }): string {
  return formatStroops(stroops, opts ? { group: opts.group } : {});
}

/** The honest asset label for a balance/activity row: always config.asset.label for our asset. */
export function assetLabel(config: WebConfig | null, code: string): string {
  if (!config) return code;
  return code === config.asset.code ? config.asset.label : code;
}

/** Trim a memo to the Stellar 28-byte text-memo limit; null when empty. */
export function prepareMemo(raw: string | null | undefined): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  const truncated = truncateMemo(trimmed);
  return truncated || null;
}

/** Byte length of a memo (Stellar text memos are limited to 28 bytes). */
export function memoBytes(raw: string | null | undefined): number {
  return new TextEncoder().encode(String(raw ?? '')).length;
}

export interface KindMeta {
  label: string;
  icon: string;
}

const KIND_META: Record<ActivityKind, KindMeta> = {
  tip: { label: 'Tip', icon: 'tip' },
  split: { label: 'Split', icon: 'split' },
  request: { label: 'Request', icon: 'request' },
  x402: { label: 'x402', icon: 'sparkles' },
  send: { label: 'Send', icon: 'send' },
  receive: { label: 'Receive', icon: 'receive' },
  register: { label: 'Username', icon: 'at' },
};

export function kindMeta(kind: ActivityKind): KindMeta {
  return KIND_META[kind] ?? { label: kind, icon: 'activity' };
}

/** Prefix for the amount cell: + for money in, − for money out. */
export function directionSign(direction: 'in' | 'out' | 'none'): string {
  if (direction === 'in') return '+';
  if (direction === 'out') return '−';
  return '';
}