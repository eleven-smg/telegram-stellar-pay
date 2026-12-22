import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JsonStore, MemoryStore, createStore } from '../store';
import { emptyDb } from '../db';

const tempDirs: string[] = [];

function tempFile(name = 'store.json'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitpay-store-'));
  tempDirs.push(dir);
  return path.join(dir, name);
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('MemoryStore', () => {
  it('starts empty and supports mutate/read', async () => {
    const store = new MemoryStore();
    expect((await store.read()).users).toEqual([]);
    await store.mutate((db) => {
      db.users.push({
        id: 'usr_1',
        username: 'alice',
        address: 'G'.repeat(56),
        tgHash: null,
        source: 'demo',
        contractId: null,
        txHash: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });
    expect((await store.read()).users).toHaveLength(1);
  });

  it('serializes concurrent mutations', async () => {
    const store = new MemoryStore();
    await Promise.all(
      Array.from({ length: 50 }, () =>
        store.mutate((db) => {
          db.meta.indexerCursor = String(Number(db.meta.indexerCursor ?? '0') + 1);
        }),
      ),
    );
    expect((await store.read()).meta.indexerCursor).toBe('50');
  });

  it('reset() empties the store', async () => {
    const store = new MemoryStore();
    await store.mutate((db) => db.tips.push({} as never));
    await store.reset();
    const db = await store.read();
    expect(db.tips).toHaveLength(0);
    expect(db.version).toBe(1);
  });
});

describe('JsonStore', () => {
  it('persists across instances', async () => {
    const file = tempFile();
    const first = new JsonStore(file);
    await first.mutate((db) => {
      db.users.push({
        id: 'usr_1',
        username: 'alice',
        address: 'G'.repeat(56),
        tgHash: null,
        source: 'demo',
        contractId: null,
        txHash: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });

    const second = new JsonStore(file);
    const db = await second.read();
    expect(db.users).toHaveLength(1);
    expect(db.users[0]?.username).toBe('alice');
  });

  it('returns a copy — mutating the result does not corrupt the store', async () => {
    const file = tempFile();
    const store = new JsonStore(file);
    const db = await store.read();
    db.users.push({} as never);
    const again = await store.read();
    expect(again.users).toHaveLength(0);
  });

  it('survives a corrupt file by backing it up and starting fresh', async () => {
    const file = tempFile();
    fs.writeFileSync(file, '{ this is not json', 'utf8');
    const store = new JsonStore(file);
    const db = await store.read();
    expect(db).toEqual(emptyDb());
    const backups = fs.readdirSync(path.dirname(file)).filter((f) => f.includes('.corrupt-'));
    expect(backups).toHaveLength(1);
  });

  it('createStore({memory}) returns an in-memory store', () => {
    const store = createStore({ memory: true });
    expect(store).toBeInstanceOf(MemoryStore);
    expect(store.file).toBeNull();
  });
});
