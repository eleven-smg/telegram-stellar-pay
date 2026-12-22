import fs from 'node:fs/promises';
import path from 'node:path';
import { emptyDb, type Db } from './db';

export interface Store {
  read(): Promise<Db>;
  /** Serialized read-modify-write. The callback must be synchronous or awaited before returning. */
  mutate<T>(fn: (db: Db) => T | Promise<T>): Promise<T>;
  reset(): Promise<void>;
  /** Path for debugging/tests; null for in-memory stores. */
  readonly file: string | null;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

/** In-memory store used by tests and Demo Mode fallback. */
export class MemoryStore implements Store {
  readonly file = null;
  private db: Db;
  private chain: Promise<unknown> = Promise.resolve();

  constructor(initial?: Db) {
    this.db = initial ? clone(initial) : emptyDb();
  }

  async read(): Promise<Db> {
    return clone(this.db);
  }

  async mutate<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const result = await fn(this.db);
      return result;
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  async reset(): Promise<void> {
    await this.mutate((db) => {
      const fresh = emptyDb();
      Object.assign(db, fresh);
    });
  }
}

/** JSON file store with atomic replace + serialized mutations (no native deps). */
export class JsonStore implements Store {
  readonly file: string;
  private db: Db | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private tmpCounter = 0;

  constructor(file: string) {
    this.file = file;
  }

  private async load(): Promise<Db> {
    if (this.db) return this.db;
    try {
      const raw = await fs.readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as Db;
      this.db = { ...emptyDb(), ...parsed, meta: { ...emptyDb().meta, ...(parsed.meta ?? {}) } };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        // Corrupt file: keep a backup instead of silently destroying data.
        await fs.rename(this.file, `${this.file}.corrupt-${Date.now()}`).catch(() => undefined);
      }
      this.db = emptyDb();
    }
    return this.db;
  }

  private async persist(db: Db): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.${this.tmpCounter++}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmp, this.file);
  }

  async read(): Promise<Db> {
    return clone(await this.load());
  }

  async mutate<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const db = await this.load();
      const result = await fn(db);
      await this.persist(db);
      return result;
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  async reset(): Promise<void> {
    await this.mutate((db) => {
      Object.assign(db, emptyDb());
    });
  }
}

export function createStore(opts: { dataDir?: string; memory?: boolean; file?: string }): Store {
  if (opts.memory) return new MemoryStore();
  const file = opts.file ?? path.join(opts.dataDir ?? 'data', 'store.json');
  return new JsonStore(file);
}
