/**
 * Money helpers. All Stellar amounts are integers in stroops (1 XLM/USDC = 10^7 stroops).
 * We never use floats for balances or splits — only for display.
 */

export const STROOP_DECIMALS = 7;
export const STROOP_FACTOR = 10_000_000n;

/** Max amount accepted by the app (1,000,000 units) — demo sanity limit, not a protocol limit. */
export const MAX_AMOUNT_STROOPS = 1_000_000n * STROOP_FACTOR;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

const AMOUNT_RE = /^(\d+)(?:\.(\d{1,7}))?$/;

export interface ParseOptions {
  /** Allow "0" (used for split line items). Default false. */
  allowZero?: boolean;
  /** Cap, defaults to MAX_AMOUNT_STROOPS. */
  max?: bigint;
  /** Field name used in error messages. */
  label?: string;
}

/** Parse a human decimal string ("1", "1.5", "0.0000001") into integer stroops. */
export function parseAmount(input: string | number | bigint, opts: ParseOptions = {}): bigint {
  const label = opts.label ?? 'Amount';
  if (typeof input === 'bigint') {
    if (input < 0n) throw new MoneyError(`${label} must not be negative`);
    if (input > (opts.max ?? MAX_AMOUNT_STROOPS)) throw new MoneyError(`${label} is too large`);
    if (input === 0n && !opts.allowZero) throw new MoneyError(`${label} must be greater than zero`);
    return input;
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) throw new MoneyError(`${label} must be a number`);
    if (input < 0) throw new MoneyError(`${label} must not be negative`);
    // Convert via fixed-point string to avoid binary float artefacts.
    input = input.toFixed(STROOP_DECIMALS).replace(/0+$/, '').replace(/\.$/, '');
  }
  const raw = String(input).trim().replace(/_/g, '');
  if (!raw) throw new MoneyError(`${label} is required`);
  if (raw.startsWith('-')) throw new MoneyError(`${label} must not be negative`);
  const m = AMOUNT_RE.exec(raw);
  if (!m) throw new MoneyError(`${label} "${raw}" is invalid (use up to 7 decimals, e.g. 1.5)`);
  const whole = BigInt(m[1] as string);
  const frac = (m[2] ?? '').padEnd(STROOP_DECIMALS, '0');
  const stroops = whole * STROOP_FACTOR + BigInt(frac);
  if (stroops === 0n && !opts.allowZero) throw new MoneyError(`${label} must be greater than zero`);
  if (stroops > (opts.max ?? MAX_AMOUNT_STROOPS)) throw new MoneyError(`${label} is too large`);
  return stroops;
}

/** Parse without throwing; returns null for invalid input. */
export function tryParseAmount(input: string | number | bigint, opts: ParseOptions = {}): bigint | null {
  try {
    return parseAmount(input, opts);
  } catch {
    return null;
  }
}

/** True when the string looks like a decimal amount (used by the bot parser). */
export function isAmountLike(token: string): boolean {
  return AMOUNT_RE.test(token.trim());
}

export interface FormatOptions {
  /** Minimum fraction digits (default 0). */
  minDp?: number;
  /** Maximum fraction digits (default 7). */
  maxDp?: number;
  /** Thousands separators for the integer part (default true). */
  group?: boolean;
}

/** Format stroops as a decimal string, trimming trailing zeros. */
export function formatStroops(stroops: bigint, opts: FormatOptions = {}): string {
  const minDp = Math.min(opts.minDp ?? 0, STROOP_DECIMALS);
  const maxDp = Math.min(opts.maxDp ?? STROOP_DECIMALS, STROOP_DECIMALS);
  if (minDp > maxDp) throw new MoneyError('minDp cannot exceed maxDp');
  const negative = stroops < 0n;
  const abs = negative ? -stroops : stroops;
  const whole = abs / STROOP_FACTOR;
  let frac = (abs % STROOP_FACTOR).toString().padStart(STROOP_DECIMALS, '0');
  frac = frac.slice(0, maxDp).replace(/0+$/, '');
  if (frac.length < minDp) frac = frac.padEnd(minDp, '0');
  const wholeStr = opts.group === false ? whole.toString() : groupDigits(whole.toString());
  return `${negative ? '-' : ''}${wholeStr}${frac ? `.${frac}` : ''}`;
}

/** Display helper: 2 decimals when the amount is >= 0.01, otherwise up to 7. */
export function formatAmount(stroops: bigint): string {
  const abs = stroops < 0n ? -stroops : stroops;
  const dp = abs >= 10_000n || abs === 0n ? 2 : 7;
  return formatStroops(stroops, { minDp: dp, maxDp: dp, group: false });
}

/** Compact display for chat: "1.50", "0.25", "10" (no forced decimals above 2). */
export function formatAmountShort(stroops: bigint): string {
  const abs = stroops < 0n ? -stroops : stroops;
  if (abs >= STROOP_FACTOR && abs % STROOP_FACTOR === 0n) {
    return formatStroops(stroops, { group: false });
  }
  return formatAmount(stroops);
}

function groupDigits(s: string): string {
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function sumStroops(values: readonly bigint[]): bigint {
  return values.reduce((acc, v) => acc + v, 0n);
}

export function percentOf(stroops: bigint, pct: number): bigint {
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw new MoneyError('Percent must be 0-100');
  return (stroops * BigInt(Math.round(pct * 100))) / 10_000n;
}
