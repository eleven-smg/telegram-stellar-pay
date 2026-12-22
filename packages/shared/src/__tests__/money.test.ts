import { describe, expect, it } from 'vitest';
import { formatAmount, formatAmountShort, formatStroops, parseAmount, percentOf, sumStroops, tryParseAmount } from '../money';

describe('parseAmount', () => {
  it('parses whole numbers', () => {
    expect(parseAmount('1')).toBe(10_000_000n);
    expect(parseAmount('30')).toBe(300_000_000n);
    expect(parseAmount('0.1')).toBe(1_000_000n);
  });

  it('parses the smallest unit', () => {
    expect(parseAmount('0.0000001')).toBe(1n);
  });

  it('accepts numbers without float artefacts', () => {
    expect(parseAmount(0.3)).toBe(3_000_000n);
    expect(parseAmount(1.5)).toBe(15_000_000n);
  });

  it('rejects too many decimals', () => {
    expect(() => parseAmount('0.00000001')).toThrow(/invalid/i);
  });

  it('rejects negatives, zero and garbage', () => {
    expect(() => parseAmount('-1')).toThrow();
    expect(() => parseAmount('0')).toThrow(/greater than zero/);
    expect(() => parseAmount('abc')).toThrow();
    expect(() => parseAmount('1e5')).toThrow();
    expect(() => parseAmount('')).toThrow(/required/);
  });

  it('allows zero when asked (split line items)', () => {
    expect(parseAmount('0', { allowZero: true })).toBe(0n);
  });

  it('enforces the max', () => {
    expect(() => parseAmount('1000001')).toThrow(/too large/);
  });

  it('tryParseAmount returns null instead of throwing', () => {
    expect(tryParseAmount('nope')).toBeNull();
    expect(tryParseAmount('2')).toBe(20_000_000n);
  });
});

describe('format', () => {
  it('trims trailing zeros', () => {
    expect(formatStroops(15_000_000n)).toBe('1.5');
    expect(formatStroops(10_000_000n)).toBe('1');
    expect(formatStroops(1n)).toBe('0.0000001');
  });

  it('groups thousands', () => {
    expect(formatStroops(123_456_789_000_000n)).toBe('12,345,678.9');
    expect(formatStroops(123_456_789_000_000n, { group: false })).toBe('12345678.9');
  });

  it('formats money for display', () => {
    expect(formatAmount(150_000_000n)).toBe('15.00');
    expect(formatAmount(1_000_000n)).toBe('0.10');
    expect(formatAmount(0n)).toBe('0.00');
    expect(formatAmountShort(10_000_000n)).toBe('1');
    expect(formatAmountShort(12_500_000n)).toBe('1.25');
  });

  it('handles negatives for net balances', () => {
    expect(formatStroops(-15_000_000n)).toBe('-1.5');
  });
});

describe('sum + percent', () => {
  it('sums stroops', () => {
    expect(sumStroops([1n, 2n, 3n])).toBe(6n);
    expect(sumStroops([])).toBe(0n);
  });

  it('computes percentages with integer math', () => {
    expect(percentOf(100_000_000n, 10)).toBe(10_000_000n);
    expect(percentOf(1n, 50)).toBe(0n);
  });
});
