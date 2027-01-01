// Keeps worlds in this browser, in IndexedDB. Each world is one record about it, plus one small record for each chunk
// that has changed, so saving a big base only writes the part that changed since last time.
import { type About, SAVE_VERSION } from './save';

export interface Store {
  /** Newest first. */
  list(): Promise<About[]>;
  /** Exactly as it was written, which might have been by an older version: see fromStore. */
  load(id: string): Promise<{ about: About; chunks: Map<string, string> } | null>;
  /** Saves all of this or none of it, so a world is never half written. */
  write(about: About, chunks: Iterable<readonly [key: string, packed: string]>): Promise<void>;
  /** Which world to open next time. */
  current(): Promise<string | null>;
  setCurrent(id: string): Promise<void>;
}

const WORLDS = 'worlds';
const CHUNKS = 'chunks';
const SETTINGS = 'settings';

const answer = <T>(request: IDBRequest<T>) => new Promise<T>((done, fail) => { request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });
const finished = (work: IDBTransaction) => new Promise<void>((done, fail) => { work.oncomplete = () => done(); work.onerror = work.onabort = () => fail(work.error ?? new Error('The browser stopped the save.')); });

/**
 * Previews of a pull request share the live game's address, so they'd share its worlds too, and could put blocks in them
 * that the live game doesn't know yet. Each one keeps its own instead.
 */
export const storeName = (path: string) => { const pr = /\/pr\/(\d+)\//.exec(path); return pr ? `tower-builder-pr-${pr[1]}` : 'tower-builder'; };

/** Asks the browser not to clear worlds away when it runs short of room. Some browsers check with the player. */
export const askToKeep = () => void navigator.storage?.persist?.().catch(() => {});

/** Fails if this browser won't keep anything, as some private windows won't, or doesn't answer. */
export async function openStore(): Promise<Store> {
  const request = indexedDB.open(storeName(location.pathname), 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(WORLDS, { keyPath: 'id' });
    // The key is [world, chunk], so one world's chunks sit together.
    request.result.createObjectStore(CHUNKS);
    request.result.createObjectStore(SETTINGS);
  };
  const db = await Promise.race([answer(request), new Promise<never>((_, fail) => { setTimeout(() => fail(new Error('The browser never answered.')), 8000); })]);
  // Lets a newer version of the game in another tab change how worlds are kept, instead of leaving it waiting.
  db.onversionchange = () => db.close();
  const chunksOf = (id: string) => IDBKeyRange.bound([id], [id, []]);
  return {
    async list() {
      const all = await answer<About[]>(db.transaction(WORLDS).objectStore(WORLDS).getAll());
      return all.sort((a, b) => b.saved.localeCompare(a.saved));
    },
    async load(id) {
      const work = db.transaction([WORLDS, CHUNKS]);
      const [about, keys, packed] = await Promise.all([
        answer<About | undefined>(work.objectStore(WORLDS).get(id)),
        answer(work.objectStore(CHUNKS).getAllKeys(chunksOf(id))) as Promise<[string, string][]>,
        answer<string[]>(work.objectStore(CHUNKS).getAll(chunksOf(id))),
      ]);
      return about ? { about, chunks: new Map(keys.map(([, key], i) => [key, packed[i]!])) } : null;
    },
    write(about, chunks) {
      const work = db.transaction([WORLDS, CHUNKS], 'readwrite');
      work.objectStore(WORLDS).put({ ...about, version: SAVE_VERSION });
      for (const [key, packed] of chunks) work.objectStore(CHUNKS).put(packed, [about.id, key]);
      // Finish it now instead of when the browser gets round to it, in case the page is closing.
      const done = finished(work);
      work.commit();
      return done;
    },
    async current() { return (await answer<string | undefined>(db.transaction(SETTINGS).objectStore(SETTINGS).get('current'))) ?? null; },
    setCurrent(id) {
      const work = db.transaction(SETTINGS, 'readwrite');
      work.objectStore(SETTINGS).put(id, 'current');
      return finished(work);
    },
  };
}
