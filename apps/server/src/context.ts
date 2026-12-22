import type { ServerConfig } from './env';
import type { Store } from './store';
import type { Chain } from './stellar';

export interface AppContext {
  config: ServerConfig;
  store: Store;
  chain: Chain;
  clock: () => number;
}

/** Resolve a username to an address via the local mirror (which the contract keeps in sync). */
export function nowIso(ctx: AppContext): string {
  return new Date(ctx.clock()).toISOString();
}
