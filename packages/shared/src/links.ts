/** Encode Mini App `start_param` payloads using Telegram's allowed charset [A-Za-z0-9_-]. */
function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * `startapp` payload: `<route>_<base64url(json params)>` or just `<route>`.
 * Example: `tip_eyJ0byI6ImJvYiIsImFtb3VudCI6IjEuNSJ9`
 */
export function encodeStartParam(route: string, params: Record<string, string> = {}): string {
  const cleanRoute = route.replace(/[^a-z0-9]/gi, '').toLowerCase();
  if (!Object.keys(params).length) return cleanRoute;
  return `${cleanRoute}_${toBase64Url(JSON.stringify(params))}`;
}

export function decodeStartParam(param: string): { route: string; params: Record<string, string> } | null {
  const raw = String(param ?? '').trim();
  if (!raw) return null;
  const idx = raw.indexOf('_');
  const route = (idx === -1 ? raw : raw.slice(0, idx)).toLowerCase();
  if (!/^[a-z]+$/.test(route)) return null;
  if (idx === -1) return { route, params: {} };
  try {
    const parsed = JSON.parse(fromBase64Url(raw.slice(idx + 1))) as Record<string, unknown>;
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' || typeof v === 'number') params[k] = String(v);
    }
    return { route, params };
  } catch {
    return { route, params: {} };
  }
}

/** Build a link into the Mini App that works with or without a real Telegram bot username. */
export function miniAppLink(opts: {
  botUsername: string | null;
  publicBaseUrl: string;
  route: string;
  params?: Record<string, string>;
  hash?: string;
}): string {
  const { botUsername, publicBaseUrl, route, params = {}, hash = '' } = opts;
  const base = publicBaseUrl.replace(/\/$/, '');
  if (botUsername) {
    const payload = encodeStartParam(route, params);
    return `https://t.me/${botUsername.replace(/^@/, '')}?startapp=${payload}${hash ? `#${hash}` : ''}`;
  }
  const query = new URLSearchParams(params).toString();
  return `${base}/#/${route}${query ? `?${query}` : ''}`;
}

/** Telegram share button URL (lets a user forward a pay link to the group chat). */
export function shareUrl(url: string, text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}
