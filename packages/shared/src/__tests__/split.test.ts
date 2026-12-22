import { describe, expect, it } from 'vitest';
import { parseAmount } from '../money';
import { buildSplitShares, isSplitSettled, parseSplitArgs, splitEqual, splitProgress, validateAmounts } from '../split';

const usdc = (n: string) => parseAmount(n);

describe('splitEqual', () => {
  it('splits evenly when divisible', () => {
    expect(splitEqual(30_000_000n, 3)).toEqual([10_000_000n, 10_000_000n, 10_000_000n]);
  });

  it('distributes the remainder so the sum is exact', () => {
    const parts = splitEqual(10_000_000n, 3);
    expect(parts).toEqual([3_333_334n, 3_333_333n, 3_333_333n]);
    expect(parts.reduce((a, b) => a + b, 0n)).toBe(10_000_000n);
  });

  it('handles the smallest amounts', () => {
    expect(splitEqual(2n, 2)).toEqual([1n, 1n]);
    expect(() => splitEqual(1n, 2)).toThrow(/too small/);
  });

  it('rejects bad participant counts', () => {
    expect(() => splitEqual(100n, 0)).toThrow();
    expect(() => splitEqual(100n, 21)).toThrow(/limited/);
    expect(() => splitEqual(0n, 2)).toThrow();
  });
});

describe('validateAmounts', () => {
  it('sums and checks the declared total', () => {
    expect(validateAmounts([1n, 2n, 3n])).toBe(6n);
    expect(validateAmounts([1n, 2n], 3n)).toBe(3n);
    expect(() => validateAmounts([1n, 2n], 4n)).toThrow(/add up/);
  });

  it('rejects zero and empty', () => {
    expect(() => validateAmounts([])).toThrow();
    expect(() => validateAmounts([0n])).toThrow(/greater than zero/);
  });
});

describe('parseSplitArgs', () => {
  it('parses per-person amounts', () => {
    const parsed = parseSplitArgs(['30', '40', '30', '@bob', '@carol', '@dave']);
    expect(parsed.mode).toBe('amounts');
    expect(parsed.total).toBe(usdc('100'));
    expect(parsed.usernames).toEqual(['bob', 'carol', 'dave']);
  });

  it('parses an equal split from one amount', () => {
    const parsed = parseSplitArgs(['30', '@bob', '@carol']);
    expect(parsed.mode).toBe('equal');
    expect(parsed.total).toBe(usdc('30'));
    expect(parsed.usernames).toEqual(['bob', 'carol']);
  });

  it('accepts usernames without @ and normalises case', () => {
    const parsed = parseSplitArgs(['10', 'Bob', '@CAROL']);
    expect(parsed.usernames).toEqual(['bob', 'carol']);
  });

  it('rejects mismatched counts', () => {
    expect(() => parseSplitArgs(['10', '20', '@bob'])).toThrow(/one amount per person/);
  });

  it('rejects duplicates and missing args', () => {
    expect(() => parseSplitArgs(['10', '@bob', '@bob'])).toThrow(/twice/);
    expect(() => parseSplitArgs(['@bob'])).toThrow(/Add an amount/);
    expect(() => parseSplitArgs(['10'])).toThrow(/Tag at least one/);
  });

  it('rejects invalid usernames with a readable message', () => {
    expect(() => parseSplitArgs(['10', '@a'])).toThrow(/at least 3/);
  });
});

describe('buildSplitShares', () => {
  it('includes the creator in equal mode', () => {
    const parsed = parseSplitArgs(['30', '@bob', '@carol']);
    const { shares, total } = buildSplitShares(parsed, '@alice');
    expect(total).toBe(usdc('30'));
    expect(shares).toEqual([
      { username: 'alice', amount: usdc('10') },
      { username: 'bob', amount: usdc('10') },
      { username: 'carol', amount: usdc('10') },
    ]);
  });

  it('includes only tagged people in amounts mode', () => {
    const parsed = parseSplitArgs(['30', '40', '30', '@bob', '@carol', '@dave']);
    const { shares } = buildSplitShares(parsed, '@alice');
    expect(shares.map((s) => s.username)).toEqual(['bob', 'carol', 'dave']);
    expect(shares.map((s) => s.amount)).toEqual([usdc('30'), usdc('40'), usdc('30')]);
  });

  it('keeps the exact total after rounding', () => {
    const parsed = parseSplitArgs(['10', '@bob', '@carol', '@dave']);
    const { shares, total } = buildSplitShares(parsed, '@alice');
    expect(shares.reduce((a, s) => a + s.amount, 0n)).toBe(total);
  });
});

describe('settlement helpers', () => {
  it('detects settled splits', () => {
    expect(isSplitSettled([{ status: 'paid' }, { status: 'paid' }])).toBe(true);
    expect(isSplitSettled([{ status: 'paid' }, { status: 'pending' }])).toBe(false);
    expect(isSplitSettled([])).toBe(false);
  });

  it('counts progress', () => {
    expect(splitProgress([{ status: 'paid' }, { status: 'pending' }])).toEqual({ paid: 1, total: 2 });
  });
});
