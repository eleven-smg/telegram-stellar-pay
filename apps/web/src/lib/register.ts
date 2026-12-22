import { backendAuthMessage, registryMessage, sha256Hex, tgIdToHash } from '@shared/crypto';
import type { RegisterResponseBody, WebConfig } from './api';
import { signBase64, signHex } from './stellar';
import { getTelegramUser } from './telegram';

/**
 * Build the signed registration body for POST /api/registry/register.
 *
 * - contract mode: hex ed25519 signature over registryMessage(username, tgHash, 'register')
 * - backend mode:  base64 ed25519 signature over backendAuthMessage(...) + timestamp
 *
 * The tgHash is 32 bytes of hex. Inside Telegram we derive it from the Telegram user id
 * (the same hash the bot uses); otherwise we use the deterministic web hash over the address.
 */
export async function buildRegisterBody(opts: {
  config: WebConfig;
  secret: string;
  address: string;
  username: string;
  /** Force a specific action (used for renames). */
  action?: 'register' | 'rename';
}): Promise<RegisterResponseBody> {
  const { config, secret, address, username } = opts;
  const action = opts.action ?? 'register';
  const tgUser = getTelegramUser();

  let tgHash: string;
  if (tgUser?.id !== undefined) {
    tgHash = await tgIdToHash(tgUser.id);
  } else {
    tgHash = await sha256Hex(`orbitpay:web:v1:${address}`);
  }

  if (config.registryMode === 'contract') {
    const message = registryMessage(username, tgHash, action);
    const signature = signHex(secret, message);
    return { username, address, signature, tgHash, source: 'miniapp' };
  }

  const timestamp = Date.now();
  const message = backendAuthMessage(action, username, address, timestamp);
  const signature = signBase64(secret, message);
  return { username, address, signature, timestamp, tgHash, source: 'miniapp' };
}