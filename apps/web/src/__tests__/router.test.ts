import { describe, expect, it } from 'vitest';
import { parseRouteHash } from '../lib/router';

describe('parseRouteHash public links', () => {
  it('parses path-style tip, pay and split links used by share URLs', () => {
    expect(parseRouteHash('#/tip/bob')).toMatchObject({ name: 'tip', params: { to: 'bob' } });
    expect(parseRouteHash('#/tip/@bob')).toMatchObject({ name: 'tip', params: { to: 'bob' } });
    expect(parseRouteHash('#/pay/yxirxh1wl')).toMatchObject({ name: 'pay', params: { token: 'yxirxh1wl' } });
    expect(parseRouteHash('#/split/2pb1rruwf')).toMatchObject({ name: 'split', params: { id: '2pb1rruwf' } });
    expect(parseRouteHash('#/split/new')).toMatchObject({ name: 'split', params: { __create: '1' } });
  });

  it('keeps query-style links working alongside path-style links', () => {
    expect(parseRouteHash('#/tip?to=bob')).toMatchObject({ name: 'tip', params: { to: 'bob' } });
    expect(parseRouteHash('#/pay?token=abc')).toMatchObject({ name: 'pay', params: { token: 'abc' } });
    expect(parseRouteHash('#/split?id=spl_1')).toMatchObject({ name: 'split', params: { id: 'spl_1' } });
  });

  it('routes empty or unknown hashes to home', () => {
    expect(parseRouteHash('')).toMatchObject({ name: 'home' });
    expect(parseRouteHash('#/nope')).toMatchObject({ name: 'home' });
  });
});
