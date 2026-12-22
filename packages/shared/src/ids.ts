const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

function randomChars(n: number): string {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

/**
 * Time-sortable id: `<prefix>_<base36 ms><6 random chars>`.
 * Sortable by creation time without a database sequence, collision-safe for demo volume.
 */
export function newId(prefix: string, now: number = Date.now()): string {
  return `${prefix}_${now.toString(36).padStart(8, '0')}${randomChars(6)}`;
}

/** URL-safe random token for public pay/split links. */
export function newToken(bytes = 9): string {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  return Array.from(arr, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Short human reference shown in chat, e.g. `#A7K2`. */
export function shortRef(id: string): string {
  const tail = id.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase();
  return `#${tail}`;
}
