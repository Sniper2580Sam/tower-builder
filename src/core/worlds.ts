// Which world is open, and the buttons on the start screen for making, switching, downloading and opening worlds.
// Changing world reloads the page, so the new one always starts clean.
import { LAND_VERSION } from '../world/land';
import { type About, BadSave, fromFile, newId, newWorld, type Save, seedFrom, toFile } from './save';
import type { Saver } from './saver';
import { openStore, type Store } from './store';

export interface Opened {
  save: Save;
  /** Where to save it, or null if this one isn't being saved. */
  store: Store | null;
  /** Something the player should know, such as why it isn't being saved. */
  trouble: string | null;
  note: string | null;
}

/** Only one tab at a time can save a world, or they'd undo each other's changes. Waits a moment for a closing tab. */
async function claim(id: string): Promise<boolean> {
  if (!navigator.locks) return true;
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), 1500);
  return new Promise((done) => {
    navigator.locks.request(`world ${id}`, { signal: giveUp.signal }, () => {
      clearTimeout(timer);
      done(true);
      // Held until the page closes.
      return new Promise(() => {});
    }).catch(() => done(false));
  });
}

/**
 * Opens the world they were last in, or makes their first one. `seed` opens that world just to look round, without
 * saving it: it's for playtesting.
 */
export async function openWorld(seed: number | null): Promise<Opened> {
  if (seed !== null) return { save: newWorld(seed), store: null, trouble: null, note: "You're just looking round this world. Nothing here is saved." };
  let store: Store;
  let save: Save | null = null;
  let mine = true;
  try {
    store = await openStore();
    const id = (await store.current()) ?? (await store.list())[0]?.id;
    // Nobody else may be saving it while it's read, or this would start from an old copy and undo what they did next.
    mine = !id || (await claim(id));
    if (id) save = await store.load(id);
    if (!save) {
      save = newWorld(seedFrom(''));
      await add(store, save);
      mine = await claim(save.id);
    }
    // Asks the browser not to clear it away when it runs short of room.
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    return { save: save ?? newWorld(seedFrom('')), store: null, trouble: "This browser isn't saving your world. Download it to keep it.", note: null };
  }
  if (!mine) return { save, store: null, trouble: "This world is open in another tab, so nothing you do in this one is saved.", note: null };
  const moved = save.land !== LAND_VERSION;
  return { save: { ...save, land: LAND_VERSION }, store, trouble: null, note: moved ? 'The land has changed in an update since you last played, so parts of what you built might be buried or floating.' : null };
}

/** Saves a whole world and makes it the one that opens next. */
async function add(store: Store, { chunks, ...about }: Save): Promise<void> {
  await store.write(about, chunks);
  await store.setCurrent(about.id);
}

/** Two worlds can't have the same name, or nobody could tell them apart. */
export function freeName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  for (let n = 2; ; n++) if (!taken.includes(`${name} ${n}`)) return `${name} ${n}`;
}

const find = <T extends Element>(what: string) => document.querySelector<T>(`#world ${what}`)!;

/** Brings the world part of the menu to life. */
export function createWorldMenu({ save, store, note }: Opened, saver: Saver): { show(trouble: string | null): void } {
  const box = document.querySelector<HTMLElement>('#world')!;
  const status = find<HTMLElement>('.status');
  const making = find<HTMLFormElement>('form');
  const worlds = find<HTMLSelectElement>('select');
  const file = find<HTMLInputElement>('input[type=file]');
  let message = note;

  const show = (trouble: string | null) => {
    status.textContent = [trouble, message].filter(Boolean).join(' ') || 'Saved in this browser as you play.';
    status.classList.toggle('trouble', !!trouble || !!message);
    box.dataset.trouble = trouble ?? '';
  };
  const say = (text: string) => { message = text; show(saver.trouble); };
  let leaving = false;
  let warned = false;
  /** Saves this world, then opens another. Does nothing if that's already under way, so a double click can't do it twice. */
  const leaveFor = async (next: () => Promise<void>) => {
    if (leaving) return;
    leaving = true;
    try {
      if (store && !(await saver.now()) && !warned) {
        warned = true;
        say("If you leave now, you'll lose what you've just done. Download this world first, or do that again to leave it.");
        return;
      }
      await next();
      location.assign(location.pathname);
    } catch {
      say("That didn't work: this browser won't store another world.");
    } finally {
      leaving = false;
    }
  };

  find('.name').textContent = save.name;
  find('.seed').textContent = `Seed ${save.seed}`;
  show(saver.trouble);
  // Clicking anywhere else on the menu starts the game.
  box.addEventListener('click', (e) => e.stopPropagation());

  const list = async (): Promise<About[]> => { try { return (await (store ?? (await openStore())).list()); } catch { return []; } };
  void list().then((all) => {
    const others = all.filter((about) => about.id !== save.id);
    find<HTMLElement>('.others').hidden = !others.length;
    worlds.append(...others.map(({ id, name, saved }) => new Option(`${name}, last played ${new Date(saved).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`, id)));
  });
  find('.switch').addEventListener('click', () => void leaveFor(async () => (await openStore()).setCurrent(worlds.value)));

  find('.new').addEventListener('click', () => {
    making.hidden = !making.hidden;
    if (!making.hidden) making.querySelector('input')!.focus();
  });
  making.addEventListener('submit', (e) => {
    e.preventDefault();
    const fresh = newWorld(seedFrom(making.querySelector('input')!.value));
    void leaveFor(async () => {
      fresh.name = freeName(fresh.name, (await list()).map((about) => about.name));
      await add(await openStore(), fresh);
    });
  });

  find('.download').addEventListener('click', () => {
    const now = saver.snapshot();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([toFile(now)], { type: 'application/json' }));
    link.download = `${now.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${now.saved.slice(0, 10)}.world.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  });

  find('.open').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen) return;
    let opened: Save;
    try { opened = fromFile(await chosen.text()); } catch (error) { say(error instanceof BadSave ? error.message : "That file couldn't be read."); return; }
    void leaveFor(async () => {
      // It's always added as its own world, so opening an old copy can never undo a newer one.
      const all = await list();
      if (all.some(({ id }) => id === opened.id)) opened.id = newId();
      opened.name = freeName(opened.name, all.map(({ name }) => name));
      await add(await openStore(), opened);
    });
  });
  return { show };
}
