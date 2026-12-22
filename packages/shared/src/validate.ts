export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_RE = /^[a-z][a-z0-9_]{2,19}$/;
export const ADDRESS_RE = /^G[A-Z2-7]{55}$/;
export const CONTRACT_RE = /^C[A-Z2-7]{55}$/;
export const TX_HASH_RE = /^[0-9a-f]{64}$/;
/** Stellar text memos are limited to 28 bytes. */
export const MEMO_MAX_BYTES = 28;

/** Lowercase and strip a leading @. */
export function normalizeUsername(input: string): string {
  return String(input ?? '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export function isValidUsername(input: string): boolean {
  return USERNAME_RE.test(normalizeUsername(input));
}

/** Human-readable reason a username is invalid, or null when valid. */
export function usernameError(input: string): string | null {
  const name = normalizeUsername(input);
  if (!name) return 'Username is required';
  if (name.length < USERNAME_MIN) return `Username must be at least ${USERNAME_MIN} characters`;
  if (name.length > USERNAME_MAX) return `Username must be at most ${USERNAME_MAX} characters`;
  if (!/^[a-z]/.test(name)) return 'Username must start with a letter';
  if (!/^[a-z0-9_]+$/.test(name)) return 'Username can only contain letters, numbers and underscores';
  if (name.includes('__')) return 'Username cannot contain double underscores';
  if (RESERVED_USERNAMES.has(name)) return `@${name} is reserved`;
  return null;
}

export const RESERVED_USERNAMES = new Set([
  'admin', 'orbitpay', 'stellar', 'support', 'help', 'bot', 'system', 'root', 'you', 'me', 'null', 'undefined',
]);

export function isValidAddress(input: string): boolean {
  return ADDRESS_RE.test(String(input ?? '').trim());
}

export function isValidContractId(input: string): boolean {
  return CONTRACT_RE.test(String(input ?? '').trim());
}

export function isValidTxHash(input: string): boolean {
  return TX_HASH_RE.test(String(input ?? '').trim());
}

const encoder = new TextEncoder();

export function utf8Length(s: string): number {
  return encoder.encode(s).length;
}

/** Trim a memo to the Stellar text-memo byte limit without splitting a UTF-8 sequence. */
export function truncateMemo(input: string, maxBytes = MEMO_MAX_BYTES): string {
  const s = String(input ?? '').trim();
  if (utf8Length(s) <= maxBytes) return s;
  let out = '';
  for (const ch of s) {
    if (utf8Length(out + ch) > maxBytes) break;
    out += ch;
  }
  return out;
}

/** Telegram usernames: 5-32 chars, letters/digits/underscore, must start with a letter. */
export function isTelegramUsername(input: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(String(input ?? '').replace(/^@/, ''));
}

export function normalizeMemo(input: string | undefined | null): string | null {
  const s = String(input ?? '').trim();
  return s ? truncateMemo(s) : null;
}
