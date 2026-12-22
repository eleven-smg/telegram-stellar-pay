import type { Network } from './types';

export const EXPLORER_BASE: Record<Network, string> = {
  testnet: 'https://stellar.expert/explorer/testnet',
  mainnet: 'https://stellar.expert/explorer/public',
  futurenet: 'https://stellar.expert/explorer/futurenet',
};

export function explorerTx(hash: string, network: Network = 'testnet'): string {
  return `${EXPLORER_BASE[network]}/tx/${hash}`;
}

export function explorerAccount(address: string, network: Network = 'testnet'): string {
  return `${EXPLORER_BASE[network]}/account/${address}`;
}

export function explorerContract(id: string, network: Network = 'testnet'): string {
  return `${EXPLORER_BASE[network]}/contract/${id}`;
}

/** GABC…WXYZ — keeps the first 4 and last 4 characters. */
export function shortAddress(address: string, head = 4, tail = 4): string {
  if (!address) return '';
  if (address.length <= head + tail + 1) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function shortHash(hash: string): string {
  if (!hash) return '';
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}

const UNITS: Array<[number, string]> = [
  [60, 's'],
  [60, 'm'],
  [24, 'h'],
  [7, 'd'],
  [4.35, 'w'],
];

/** Compact relative time: "just now", "3m ago", "2h ago", "5d ago". */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffSec = Math.max(0, Math.round((now - then) / 1000));
  if (diffSec < 10) return 'just now';
  let value = diffSec;
  let unit = 's';
  for (const [factor, label] of UNITS) {
    if (value < factor) break;
    value = value / factor;
    unit = label;
  }
  return `${Math.floor(value)}${unit} ago`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Telegram Mini App deep link: https://t.me/<bot>?startapp=<payload> */
export function startAppLink(botUsername: string | null, payload: string, fallbackBase: string): string {
  if (botUsername) return `https://t.me/${botUsername.replace(/^@/, '')}?startapp=${encodeURIComponent(payload)}`;
  return `${fallbackBase.replace(/\/$/, '')}/#/${payload}`;
}

/** Escapes text for Telegram MarkdownV2 (used by bot messages). */
export function escapeMd(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, (m) => `\\${m}`);
}
