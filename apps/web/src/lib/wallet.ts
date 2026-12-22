import { Keypair } from '@stellar/stellar-base';

/**
 * Non-custodial wallet store. The ed25519 secret key is generated in the browser
 * and stored ONLY in localStorage. It is never sent to the OrbitPay server and never
 * logged. The public address is derived from the secret on demand.
 */

export const SECRET_STORAGE_KEY = 'orbitpay:secret:v1';

export interface WalletState {
  /** The secret key (S…). Held in memory + localStorage only. */
  secret: string;
  /** The public address (G…). Safe to share. */
  address: string;
}

function safeLocal(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Derive a WalletState from a secret key, or null when the secret is invalid. */
export function secretToWallet(secret: string): WalletState | null {
  const trimmed = String(secret ?? '').trim();
  if (!trimmed) return null;
  try {
    const kp = Keypair.fromSecret(trimmed);
    const address = kp.publicKey();
    return { secret: kp.secret(), address };
  } catch {
    return null;
  }
}

/** Read the stored wallet, or null when there is none / it is corrupt. */
export function loadWallet(): WalletState | null {
  const store = safeLocal();
  if (!store) return null;
  try {
    const secret = store.getItem(SECRET_STORAGE_KEY);
    if (!secret) return null;
    return secretToWallet(secret);
  } catch {
    return null;
  }
}

function saveSecret(secret: string): void {
  const store = safeLocal();
  if (!store) return;
  try {
    store.setItem(SECRET_STORAGE_KEY, secret);
  } catch {
    // Storage may be unavailable (private mode); the wallet still works in memory.
  }
}

/** Generate a fresh wallet and persist its secret. */
export function createWallet(): WalletState {
  const kp = Keypair.random();
  const secret = kp.secret();
  saveSecret(secret);
  return { secret, address: kp.publicKey() };
}

/** Import an existing wallet from its secret key. Returns null when invalid. */
export function importWallet(secret: string): WalletState | null {
  const wallet = secretToWallet(secret);
  if (wallet) saveSecret(wallet.secret);
  return wallet;
}

/** Remove the wallet from this device. */
export function clearWallet(): void {
  const store = safeLocal();
  if (!store) return;
  try {
    store.removeItem(SECRET_STORAGE_KEY);
  } catch {
    // ignore
  }
}