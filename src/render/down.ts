import type { Cause } from '../players/health';
import type { Effects } from './effects';

/** How things look to someone who has gone down or just got back up. All from 0 to 1. */
export interface DownLook {
  /** How far the view has tipped over onto its side, and how far it has sunk to the ground. */
  tip: number;
  sink: number;
  /** How much of the colour has drained away. */
  drain: number;
  /** How black the screen is. */
  black: number;
}

/** The colour goes slowly. The screen fades to black just before they get up, and back again after. In seconds. */
const TIPS = 1;
const DRAINS = 2.2;
const FADES = 1.3;
const WAKES = 1.6;
/** How high the eyes are when someone is lying on the ground, in blocks. */
export const LYING = 0.45;
/** How far the view tips over, in radians. */
export const TIPPED = 1.05;

const share = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => share(x) ** 2 * (3 - 2 * share(x));
/** Slow to start and quick at the end, like something toppling. */
const topple = (x: number) => share(x) ** 2.2;

/**
 * `since` is how many seconds ago they went down and `left` is how long until they're back up, both 0 if they're up.
 * `back` is how long ago they got up. Everything fades gently, so it can never flash. With effects reduced, the view stays still.
 */
export function downLook(since: number, left: number, back: number, reduced: boolean): DownLook {
  if (left > 0) return { tip: reduced ? 0 : topple(since / TIPS), sink: reduced ? 0 : topple(since / (TIPS * 0.85)), drain: ease(since / DRAINS), black: ease(1 - left / FADES) };
  const asleep = 1 - ease(back / WAKES);
  return { tip: 0, sink: reduced ? 0 : asleep * 0.6, drain: asleep, black: asleep };
}

/** For going down again while still waking up. The darkness left from `last` time fades away too, instead of vanishing at once. */
export function keepFading(now: DownLook, last: DownLook, since: number): DownLook {
  const fade = 1 - ease(since / WAKES);
  return { ...now, drain: Math.max(now.drain, last.drain * fade), black: Math.max(now.black, last.black * fade) };
}

const WORDS: Record<Cause, string> = { fall: 'You fell too far', blast: 'The TNT got you', crush: 'Flattened by falling blocks', raider: 'A raider got you', drown: 'You ran out of air' };
export const downWords = (from: Cause | null): string => (from ? WORDS[from] : 'You went down');

/** Fades the picture and shows what got the player, with the wait until they're back. */
export function createDownView(page: Document, canvas: HTMLCanvasElement, effects: Effects) {
  const find = (id: string) => {
    const found = page.querySelector<HTMLElement>(id);
    if (!found) throw new Error(`index.html is missing ${id}`);
    return found;
  };
  const [box, what, count, black] = [find('#down'), find('#down b'), find('#down span'), find('#black')];
  let filter = '';
  /** How it looked when the player was last up. */
  let last: DownLook = { tip: 0, sink: 0, drain: 0, black: 0 };
  return {
    look(since: number, left: number, back: number): DownLook {
      const now = downLook(since, left, back, effects.reduced);
      if (left <= 0) return last = now;
      return keepFading(now, last, since);
    },
    draw({ drain, black: dark }: DownLook, since: number, left: number, from: Cause | null): void {
      const now = drain > 0.005 ? `saturate(${(1 - drain * 0.85).toFixed(2)}) brightness(${(1 - drain * 0.35).toFixed(2)})` : '';
      if (now !== filter) canvas.style.filter = filter = now;
      black.style.opacity = dark.toFixed(3);
      box.classList.toggle('shown', left > 0);
      page.body.classList.toggle('is-down', left > 0);
      if (left <= 0) return;
      // The words wait until the view has nearly settled.
      box.style.opacity = (ease((since - 0.5) / 0.8) * (1 - dark)).toFixed(3);
      what.textContent = downWords(from);
      count.textContent = `Back up in ${Math.ceil(left)}`;
    },
  };
}
