import type { WalletSnapshot } from '@shared/types';
import { unitsToStroops } from './format';

/** Stroops of the app's demo asset in a wallet snapshot, or null when there is no trustline. */
export function assetBalance(snapshot: WalletSnapshot | null, code: string): bigint | null {
  const row = snapshot?.balances.find((b) => !b.isNative && b.asset === code);
  if (!row) return null;
  return unitsToStroops(row.available || row.balance);
}

/** Stroops of native XLM in a wallet snapshot (0 when the account is unfunded). */
export function xlmBalance(snapshot: WalletSnapshot | null): bigint {
  const row = snapshot?.balances.find((b) => b.isNative);
  if (!row) return 0n;
  return unitsToStroops(row.balance) ?? 0n;
}