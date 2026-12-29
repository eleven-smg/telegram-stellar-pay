import { useSyncExternalStore } from 'react';

/**
 * Hand-rolled hash router. Routes look like `#/send`, `#/tip?to=bob&amount=1.5`.
 * Unknown routes fall back to home. Telegram start_params are decoded by the caller
 * (see applyStartParam) and turned into the same hash shape.
 */

export const ROUTES = [
  'home',
  'send',
  'receive',
  'activity',
  'register',
  'tip',
  'split',
  'pay',
  'request',
  'chat',
  'judge',
  'settings',
] as const;

export type RouteName = (typeof ROUTES)[number];

export interface Route {
  name: RouteName;
  params: Record<string, string>;
  /** The raw hash without the leading '#'. */
  path: string;
}

function parseHash(hash: string): Route {
  let h = hash.replace(/^#/, '');
  const queryIndex = h.indexOf('?');
  let pathPart = queryIndex >= 0 ? h.slice(0, queryIndex) : h;
  const queryPart = queryIndex >= 0 ? h.slice(queryIndex + 1) : '';
  pathPart = pathPart.replace(/^\/+/, '').replace(/\/+$/, '');
  const segments = pathPart.split('/').filter(Boolean);
  const rawName = (segments[0] ?? '').toLowerCase();
  const name = (ROUTES as readonly string[]).includes(rawName) ? (rawName as RouteName) : 'home';
  const params: Record<string, string> = {};
  if (queryPart) {
    const search = new URLSearchParams(queryPart);
    search.forEach((value, key) => {
      params[key] = value;
    });
  }
  // Path-style links are accepted alongside query-style links so public links such as
  // `#/tip/bob`, `#/pay/<token>` and `#/split/<id>` open directly in a normal browser.
  const segment = segments[1] ? decodeURIComponent(segments[1]) : '';
  if (name === 'tip' && segment && params.to === undefined) params.to = segment.replace(/^@/, '');
  if (name === 'pay' && segment && params.token === undefined) params.token = segment;
  // Allow `#/split/new` as an alias for the create-split screen; `#/split/<id>` opens that split.
  if (name === 'split' && segment === 'new') params.__create = '1';
  else if (name === 'split' && segment && params.id === undefined && params.token === undefined) params.id = segment;
  return { name, params, path: h };
}

let cachedHash: string | null = null;
let cachedRoute: Route = parseHash('');

function getSnapshot(): Route {
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  if (hash !== cachedHash) {
    cachedHash = hash;
    cachedRoute = parseHash(hash);
  }
  return cachedRoute;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

/** Current route + query params, kept in sync with location.hash. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Parse a raw hash for tests and deep links (exported for verification). */
export function parseRouteHash(hash: string): Route {
  return parseHash(hash);
}

/** Build a hash string from a route name and params. */
export function buildHash(name: string, params?: Record<string, string | undefined>): string {
  const cleanName = name.replace(/^#\/?/, '');
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query.set(key, value);
  }
  const qs = query.toString();
  return `#/${cleanName}${qs ? `?${qs}` : ''}`;
}

/** Navigate to a route. Uses replaceState for in-place updates when asked. */
export function navigate(name: string, params?: Record<string, string | undefined>, opts: { replace?: boolean } = {}): void {
  const hash = buildHash(name, params);
  if (window.location.hash === hash) return;
  if (opts.replace) {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new Event('hashchange'));
  } else {
    window.location.hash = hash;
  }
}

/** Go back one step in history, falling back to home. */
export function goBack(): void {
  if (window.history.length > 1) window.history.back();
  else navigate('home');
}

/**
 * Map a decoded Telegram start_param route + params onto an in-app hash.
 * Returns null when the route is unknown.
 */
export function startParamToHash(route: string, params: Record<string, string>): string | null {
  const name = route.toLowerCase();
  if (!(ROUTES as readonly string[]).includes(name)) return null;
  // The bot encodes split ids as { id } and request tokens as { token }; pass everything through.
  return buildHash(name, params);
}