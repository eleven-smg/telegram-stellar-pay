export function utf8(input: string): Uint8Array {
  return new TextEncoder().encode(input);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/, '');
  if (clean.length % 2 !== 0) throw new Error('Invalid hex string');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function sha256(data: Uint8Array | string): Promise<Uint8Array> {
  const bytes = typeof data === 'string' ? utf8(data) : data;
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return new Uint8Array(digest);
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  return bytesToHex(await sha256(data));
}

/**
 * Stable, non-reversible handle for a Telegram user id.
 * The raw id never reaches storage or the chain.
 */
export function tgIdToHash(tgId: string | number): Promise<string> {
  return sha256Hex(`orbitpay:tg:v1:${String(tgId)}`);
}

/** Exact bytes the registry contract verifies for register/rename. */
export function registryMessage(username: string, tgHashHex: string, action: 'register' | 'rename' = 'register'): Uint8Array {
  const prefix = utf8(`orbitpay:${action}:v1:`);
  const name = utf8(username);
  const hash = hexToBytes(tgHashHex.padEnd(64, '0').slice(0, 64));
  const out = new Uint8Array(prefix.length + name.length + hash.length);
  out.set(prefix, 0);
  out.set(name, prefix.length);
  out.set(hash, prefix.length + name.length);
  return out;
}

/** Canonical signed message for backend (non-contract) registration. */
export function backendAuthMessage(action: string, username: string, address: string, ts: number): string {
  return `orbitpay:${action}:v1:${username}:${address}:${ts}`;
}
