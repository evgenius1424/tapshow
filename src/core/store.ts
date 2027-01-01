import {
  createStore,
  delMany,
  entries,
  get,
  getMany,
  keys,
  set,
  update,
} from "idb-keyval";
import { BlobCache } from "./blob-cache";
import { hashBlob } from "./ids";
import { deckHashes, mergeStored, mergeRooms } from "./deck";
import type { DeckRecord, RoomState, Store, StoredDeck } from "./types";
type Bytes = { buffer: ArrayBuffer; type: string };

const LOCK = "spielenium-v2-store";
const DECKS = "spielenium-v2-decks";
const BLOBS = "spielenium-v2-blobs";
const DEFAULT_CACHE_BYTES = 64 * 1024 * 1024;

export function createBrowserStore(cacheBytes = DEFAULT_CACHE_BYTES): Store {
  const cache = new BlobCache(cacheBytes);
  const decks = resilient<DeckRecord>(DECKS, mergeStored);
  const rooms = resilient<RoomState>("spielenium-v2-rooms", mergeRooms);
  const blobs = resilient<Bytes>(BLOBS);
  const legacyDecks = resilient<StoredDeck>("spielenium-decks");
  const legacyRooms = resilient<RoomState>("spielenium-rooms");
  const legacyBlobs = resilient<Bytes>("spielenium-blobs");
  const migration = resilient<boolean>("spielenium-v2-migration");
  const borrowed = new Set<string>();
  let release = () => {};
  let clean = false;
  void navigator.storage?.persist?.().catch(() => false);
  return {
    async prepare(restore) {
      if (navigator.locks) {
        const held = new Promise<void>((resolve) => {
          release = resolve;
        });
        await new Promise<void>((resolve) => {
          const share = () =>
            navigator.locks.request(LOCK, { mode: "shared" }, () => {
              resolve();
              return held;
            });
          void navigator.locks
            .request(LOCK, { ifAvailable: true }, async (lock) => {
              if (lock) {
                clean = true;
                await migrate();
                await restore(decks.healthy() && blobs.healthy());
              }
              void share().catch(() => {
                clean = false;
                resolve();
              });
            })
            .catch(() => {
              clean = false;
              resolve();
            });
        });
      }
      if (!clean) {
        await migrate();
        await restore(false);
      }
    },
    close: () => release(),
    loadDecks: async () => (await decks.entries()).map(([, value]) => value),
    saveDeck: (deck, usedAt, presented) =>
      decks.set(deck.id, { deck, usedAt, presented }),
    deleteDeck: (id, deletion) => decks.set(id, { id, ...deletion }, true),
    forgetDeck: (id) => decks.delete([id]),
    loadRoom: (key) => rooms.get(key),
    saveRoom: (key, state) => rooms.set(key, state),
    blobKeys: async () => [...new Set([...(await blobs.keys()), ...borrowed])],
    peekBlob: (hash) => cache.peek(hash),
    warmBlobs: async (hashes) => {
      const cold = hashes.filter((hash) => !cache.peek(hash));
      (await blobs.getMany(cold)).forEach((bytes, index) => {
        if (bytes) cache.set(cold[index]!, toBlob(bytes));
      });
    },
    getBlob: async (hash) => {
      const cached = cache.peek(hash);
      if (cached) return cached;
      const bytes =
        (await blobs.get(hash)) ??
        (borrowed.has(hash) ? await legacyBlobs.get(hash) : undefined);
      if (!bytes) return undefined;
      const blob = toBlob(bytes);
      cache.set(hash, blob);
      return blob;
    },
    putBlob: async (hash, blob) => {
      await blobs.set(hash, {
        buffer: await blob.arrayBuffer(),
        type: blob.type,
      });
      cache.set(hash, blob);
    },
    deleteBlobs: async (hashes) => {
      hashes.forEach((hash) => cache.delete(hash));
      if (clean && decks.healthy() && blobs.healthy())
        await blobs.delete(hashes);
    },
  };

  async function migrate() {
    if (await migration.get("done")) return;
    for (const [id, entry] of await legacyDecks.entries()) {
      const items = entry.deck.items.map((item, index) => ({
        ...item,
        position: item.position ?? index + 1,
      }));
      if (!(await decks.get(id)))
        await decks.insert(id, { ...entry, deck: { ...entry.deck, items } });
    }
    for (const [key, state] of await legacyRooms.entries()) {
      if (!(await rooms.get(key))) await rooms.insert(key, state);
    }
    const seen = new Set<string>();
    for (const [, record] of await decks.entries()) {
      if ("deleted" in record) continue;
      for (const { media, thumb } of record.deck.items)
        for (const ref of [media, thumb]) {
          if (!ref || seen.has(ref.hash)) continue;
          seen.add(ref.hash);
          if (await blobs.get(ref.hash)) continue;
          const bytes = await legacyBlobs.get(ref.hash);
          if (
            bytes &&
            (await hashBlob(new Blob([bytes.buffer]))) === ref.hash
          ) {
            if (!blobs.healthy()) {
              borrowed.add(ref.hash);
              continue;
            }
            try {
              await blobs.set(ref.hash, bytes, true);
            } catch {
              borrowed.add(ref.hash);
            }
          }
        }
    }
    if (
      [legacyDecks, legacyRooms, legacyBlobs, decks, rooms, blobs].every((db) =>
        db.healthy(),
      )
    )
      await migration.set("done", true);
  }
}

export async function deleteUnusedFiles(waitMs: number): Promise<void> {
  await navigator.locks?.request(
    LOCK,
    { signal: AbortSignal.timeout(waitMs) },
    async () => {
      const decks = resilient<DeckRecord>(DECKS, mergeStored);
      const blobs = resilient<Bytes>(BLOBS);
      const used = new Set(
        (await decks.entries()).flatMap(([, record]) =>
          "deleted" in record ? [] : deckHashes(record.deck),
        ),
      );
      const unused = (await blobs.keys()).filter((hash) => !used.has(hash));
      if (decks.healthy() && blobs.healthy()) await blobs.delete(unused);
    },
  );
}

function toBlob({ buffer, type }: Bytes): Blob {
  return new Blob([buffer], { type });
}

function resilient<T>(name: string, merge?: (a: T, b: T) => T) {
  const memory = new Map<string, T>();
  const database = open(name);
  let healthy = !!database;
  function combine(a: T | undefined, b: T) {
    return a !== undefined && merge ? merge(a, b) : b;
  }
  function failed() {
    healthy = false;
  }
  return {
    healthy: () => healthy,
    async get(key: string) {
      const disk = database
        ? await get<T>(key, database).catch(() => {
            failed();
            return undefined;
          })
        : undefined;
      const local = memory.get(key);
      return local === undefined ? disk : combine(disk, local);
    },
    async getMany(ids: string[]) {
      if (!database || ids.length === 0) return [];
      return getMany<T | undefined>(ids, database).catch(() => []);
    },
    async insert(key: string, value: T) {
      try {
        if (!database) throw Error("unavailable");
        await update<T>(key, (old) => old ?? value, database);
      } catch {
        failed();
        memory.set(key, value);
      }
    },
    async set(key: string, value: T, durable = false) {
      const next = combine(memory.get(key), value);
      try {
        if (!database) throw Error("unavailable");
        if (merge) await update<T>(key, (old) => combine(old, next), database);
        else await set(key, next, database);
        memory.delete(key);
      } catch {
        failed();
        if (database && durable) throw Error("Storage write failed");
        memory.set(key, next);
      }
    },
    async delete(ids: string[]) {
      ids.forEach((id) => memory.delete(id));
      if (database && ids.length) await delMany(ids, database).catch(failed);
    },
    async keys() {
      const stored = database
        ? await keys<string>(database).catch(() => {
            failed();
            return [];
          })
        : [];
      return [...new Set([...stored, ...memory.keys()])];
    },
    async entries() {
      const result = new Map<string, T>(
        database
          ? await entries<string, T>(database).catch(() => {
              failed();
              return [];
            })
          : [],
      );
      for (const [k, v] of memory) result.set(k, combine(result.get(k), v));
      return [...result.entries()];
    },
  };
}

function open(name: string) {
  try {
    return createStore(name, "items");
  } catch {
    return null;
  }
}
