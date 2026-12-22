import { MAX_AMOUNT_STROOPS, MoneyError, isAmountLike, parseAmount, sumStroops } from './money';
import { normalizeUsername, usernameError } from './validate';

export type SplitMode = 'amounts' | 'equal';

export interface SplitShare {
  username: string;
  amount: bigint;
}

export interface ParsedSplit {
  mode: SplitMode;
  total: bigint;
  amounts: bigint[];
  usernames: string[];
}

export const MAX_SPLIT_PARTICIPANTS = 20;

/**
 * Divide `total` stroops across `n` participants so the sum is exact.
 * The first `total % n` participants receive one extra stroop.
 */
export function splitEqual(total: bigint, n: number): bigint[] {
  if (!Number.isInteger(n) || n < 1) throw new MoneyError('Split needs at least one participant');
  if (n > MAX_SPLIT_PARTICIPANTS) throw new MoneyError(`Split is limited to ${MAX_SPLIT_PARTICIPANTS} people`);
  if (total <= 0n) throw new MoneyError('Split total must be greater than zero');
  if (total > MAX_AMOUNT_STROOPS) throw new MoneyError('Split total is too large');
  const base = total / BigInt(n);
  if (base === 0n) throw new MoneyError('Split total is too small for that many people');
  const remainder = total - base * BigInt(n);
  return Array.from({ length: n }, (_, i) => base + (BigInt(i) < remainder ? 1n : 0n));
}

/** Validate explicit per-person amounts against a declared total. */
export function validateAmounts(amounts: readonly bigint[], total?: bigint): bigint {
  if (amounts.length === 0) throw new MoneyError('Split needs at least one amount');
  if (amounts.length > MAX_SPLIT_PARTICIPANTS) throw new MoneyError(`Split is limited to ${MAX_SPLIT_PARTICIPANTS} people`);
  for (const a of amounts) {
    if (a <= 0n) throw new MoneyError('Every split amount must be greater than zero');
  }
  const sum = sumStroops(amounts);
  if (total !== undefined && sum !== total) {
    throw new MoneyError(`Amounts add up to ${sum} but the total is ${total}`);
  }
  return sum;
}

/**
 * Parse `/split` arguments.
 *  - `/split 30 40 30 @bob @carol @dave` → amounts mode (per-person amounts)
 *  - `/split 30 @bob @carol`             → equal mode (30 split between you, bob and carol)
 */
export function parseSplitArgs(tokens: readonly string[]): ParsedSplit {
  const amounts: bigint[] = [];
  const usernames: string[] = [];
  for (const raw of tokens) {
    const token = raw.trim();
    if (!token) continue;
    if (isAmountLike(token)) {
      amounts.push(parseAmount(token, { label: 'Split amount' }));
      continue;
    }
    if (token.startsWith('@') || /^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(token)) {
      const name = normalizeUsername(token);
      const err = usernameError(name);
      if (err) throw new MoneyError(err);
      if (usernames.includes(name)) throw new MoneyError(`@${name} is listed twice`);
      usernames.push(name);
      continue;
    }
    throw new MoneyError(`Don't understand "${token}" — use amounts then @usernames, e.g. /split 30 @bob @carol`);
  }
  if (amounts.length === 0) throw new MoneyError('Add an amount, e.g. /split 30 @bob @carol');
  if (usernames.length === 0) throw new MoneyError('Tag at least one person, e.g. /split 30 @bob @carol');

  if (amounts.length === 1) {
    return { mode: 'equal', total: amounts[0] as bigint, amounts, usernames };
  }
  if (amounts.length !== usernames.length) {
    throw new MoneyError(
      `You gave ${amounts.length} amounts but tagged ${usernames.length} people. Give one amount per person, or one total for an equal split.`,
    );
  }
  const total = validateAmounts(amounts);
  return { mode: 'amounts', total, amounts, usernames };
}

/**
 * Build the final participant list for a parsed split.
 * Equal mode includes the creator automatically; amounts mode includes exactly the tagged people
 * (tag yourself to take a share).
 */
export function buildSplitShares(
  parsed: ParsedSplit,
  creatorUsername: string,
): { shares: SplitShare[]; total: bigint } {
  if (parsed.mode === 'equal') {
    const names = [normalizeUsername(creatorUsername), ...parsed.usernames];
    const parts = splitEqual(parsed.total, names.length);
    return {
      total: parsed.total,
      shares: names.map((username, i) => ({ username, amount: parts[i] as bigint })),
    };
  }
  return {
    total: parsed.total,
    shares: parsed.usernames.map((username, i) => ({ username, amount: parsed.amounts[i] as bigint })),
  };
}

/** True when every share is paid. */
export function isSplitSettled(shares: readonly { status: string }[]): boolean {
  return shares.length > 0 && shares.every((s) => s.status === 'paid');
}

export function splitProgress(shares: readonly { status: string }[]): { paid: number; total: number } {
  return { paid: shares.filter((s) => s.status === 'paid').length, total: shares.length };
}
