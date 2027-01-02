// Saves the world now and then while it's being played.
import type { About, Place, Save, Spot } from './save';
import { packChunk, unpackChunk } from './save';
import type { Store } from './store';

/** Seconds between saves. Leaving the page or pausing saves straight away. */
const EVERY = 2;

/** What the saver needs from the running game. */
export interface Running {
  player(): Place;
  heartstone(): Spot | null;
  time(): number;
  /** Everything else that a saved world carries on from. */
  rest(): Pick<About, 'unsettled' | 'heart' | 'condition' | 'motion' | 'raid' | 'siege' | 'shapes'>;
  /** Chunks changed since this was last called. */
  edits(): { cx: number; cz: number; changes: ReadonlyMap<number, number> }[];
}

export interface Saver {
  /** Call every step while playing. */
  step(dt: number): void;
  /** Saves anything that's changed. Resolves to true once everything is safely stored. */
  now(): Promise<boolean>;
  /** Call when the page might be closing. Starts saving straight away, even if an older save hasn't finished. */
  leave(): void;
  /** The whole world as it is right now, for downloading. Works even if the browser won't store anything. */
  snapshot(): Save;
  /** Why the world isn't being saved, or null if it is. */
  readonly trouble: string | null;
}

/** With no store, or while another tab has this world open, it keeps track of changes but doesn't save them. */
export function createSaver(save: Save, running: Running, store: Store | null, trouble: string | null, onChange: (trouble: string | null) => void): Saver {
  const { chunks: saved, ...first } = save;
  /** Everything that's changed in this world, ready to download. */
  const chunks = new Map(saved);
  let about: About = first;
  /** Chunks that still have to be written. They stay here if a save fails, and go with the next one. */
  const unwritten = new Set<string>();
  let wait = EVERY;
  let busy: Promise<boolean> | null = null;
  let again = false;
  let lastWritten = '';

  function gather(): void {
    for (const { cx, cz, changes } of running.edits()) {
      chunks.set(`${cx},${cz}`, packChunk(changes));
      unwritten.add(`${cx},${cz}`);
    }
    about = { ...about, player: running.player(), heartstone: running.heartstone(), time: running.time(), ...running.rest(), saved: new Date().toISOString() };
  }
  const report = (next: string | null) => {
    if (next === trouble) return;
    trouble = next;
    onChange(trouble);
  };

  async function write(): Promise<boolean> {
    gather();
    const { saved: _, ...rest } = about;
    const same = JSON.stringify(rest);
    if (!unwritten.size && same === lastWritten) return true;
    const going = [...unwritten];
    unwritten.clear();
    try {
      await store!.write(about, going.map((key) => [key, chunks.get(key)!] as const));
      lastWritten = same;
      report(null);
      return true;
    } catch (error) {
      for (const key of going) unwritten.add(key);
      const full = error instanceof DOMException && error.name === 'QuotaExceededError';
      report(full ? "This browser has run out of room, so your world isn't being saved. Download it to keep it." : "This browser isn't saving your world. Download it to keep it.");
      return false;
    }
  }
  async function now(): Promise<boolean> {
    if (!store) return false;
    // One at a time. If something changes meanwhile, save once more straight after.
    if (busy) { again = true; return busy; }
    busy = (async () => {
      let fine = await write();
      while (again) { again = false; fine = await write(); }
      return fine;
    })();
    try { return await busy; } finally { busy = null; }
  }

  return {
    step(dt) {
      wait -= dt;
      if (wait > 0) return;
      wait = EVERY;
      void now();
    },
    now,
    // There's no time to wait for a turn. The browser keeps overlapping saves in order, so the newest still wins.
    leave() { if (store) void write(); },
    snapshot() { gather(); return { ...about, chunks: new Map(chunks) }; },
    get trouble() { return trouble; },
  };
}

/** Puts a saved world's changes back. Returns where the player was, if they've played it before. */
export function restoreInto(world: { restore(cx: number, cz: number, changes: Iterable<readonly [number, number]>): void }, save: Save): Place | null {
  for (const [key, packed] of save.chunks) {
    const [cx, cz] = key.split(',').map(Number) as [number, number];
    world.restore(cx, cz, unpackChunk(packed));
  }
  return save.player;
}
