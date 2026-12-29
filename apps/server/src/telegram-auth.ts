import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Telegram Mini App initData verification (HMAC-SHA256, WebAppData scheme).
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */

export interface TelegramInitUser {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface VerifyInitDataResult {
  ok: boolean;
  user?: TelegramInitUser;
  authDate?: number;
  reason?: string;
}

export interface VerifyInitDataOptions {
  /** Current unix time in seconds (defaults to Date.now()). */
  now?: number;
  /** Maximum age of auth_date in seconds (default 24 hours). */
  maxAgeSeconds?: number;
}

export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  opts: VerifyInitDataOptions = {},
): VerifyInitDataResult {
  if (!botToken) return { ok: false, reason: 'Telegram bot token is not configured' };
  if (!initData || typeof initData !== 'string') return { ok: false, reason: 'Telegram initData is required' };

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return { ok: false, reason: 'Telegram initData is malformed' };
  }

  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    return { ok: false, reason: 'Telegram initData hash is missing or malformed' };
  }

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key !== 'hash') pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: 'Telegram initData signature mismatch' };
  }

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, reason: 'Telegram auth_date is missing' };
  }
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const maxAge = opts.maxAgeSeconds ?? 24 * 60 * 60;
  if (now - authDate > maxAge) return { ok: false, reason: 'Telegram initData has expired' };
  if (authDate - now > 300) return { ok: false, reason: 'Telegram auth_date is in the future' };

  let user: TelegramInitUser | undefined;
  const userRaw = params.get('user');
  if (userRaw) {
    try {
      const parsed = JSON.parse(userRaw) as Partial<TelegramInitUser>;
      if (!parsed || (typeof parsed.id !== 'number' && typeof parsed.id !== 'string')) {
        return { ok: false, reason: 'Telegram user id is missing' };
      }
      user = parsed as TelegramInitUser;
    } catch {
      return { ok: false, reason: 'Telegram user field is not valid JSON' };
    }
  }

  return { ok: true, user, authDate };
}

/** Build a signed initData string. Useful for tests and local bot tooling. */
export function signTelegramInitData(
  fields: Record<string, string>,
  botToken: string,
): string {
  const params = new URLSearchParams(fields);
  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key !== 'hash') pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex');
  params.set('hash', hash);
  return params.toString();
}
