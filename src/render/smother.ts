import type { Blast } from '../players/tnt';
import { momentAt } from './day';
import tuning from '../data/tuning.json';

/** A blast this close, in blocks, swallows the player in smoke. Past `FAR` there's none, and it thins out in between. */
const CLOSE = 5;
const FAR = 8;
/** How much of the view the thickest smoke hides. */
const THICK = 0.62;
/** Seconds it takes to close in, how long it hangs about after the last blast, and how long it takes to clear. */
const CLOSES = 0.12;
const HANGS = 0.45;
const CLEARS = 1.3;
/** The colour of the smoke by day, from 0 to 255. */
const SMOKE = [112, 100, 88] as const;
/** It's never quite black at night. */
const DARKEST = 0.18;

interface Place { x: number; y: number; z: number }

/** How thick the smoke is around someone with their eyes here, from 0 to 1. */
export function smokeFrom(blasts: readonly Pick<Blast, 'at'>[], eye: Place): number {
  const nearest = Math.min(Infinity, ...blasts.map(({ at }) => Math.hypot(at.x + 0.5 - eye.x, at.y + 0.5 - eye.y, at.z + 0.5 - eye.z)));
  return Math.max(0, Math.min(1, (FAR - nearest) / (FAR - CLOSE)));
}

/**
 * Smoke that swallows the player when TNT goes off beside them. Fireballs, dirt, snow and sky swapping places right in
 * front of their eyes would flash like a strobe light, so one cloud hides it all, then clears. More blasts only keep it
 * there for longer, so however many go off, it comes and goes once.
 */
export function createSmoke() {
  let thick = 0;
  let wanted = 0;
  let since = Infinity;
  return {
    step(dt: number, blasts: readonly Pick<Blast, 'at'>[], eye: Place): void {
      const now = blasts.length ? smokeFrom(blasts, eye) : 0;
      since += dt;
      if (now > 0) {
        wanted = Math.max(since < HANGS ? wanted : thick, now);
        since = 0;
      }
      if (since < HANGS) thick = Math.min(wanted, thick + dt / CLOSES);
      else thick = Math.max(0, thick - dt / CLEARS);
    },
    /** From 0 to 1. */
    get thick(): number { return thick; },
  };
}

export function createSmokeView(page: Document) {
  const found = page.querySelector<HTMLElement>('#smoke');
  if (!found) throw new Error('index.html is missing #smoke');
  const smoke = createSmoke();
  return {
    step: smoke.step,
    /** `time` is in seconds since the first sunrise, because smoke is darker at night. */
    draw(time: number): void {
      const { thick } = smoke;
      found.style.opacity = (thick * thick * (3 - 2 * thick) * THICK).toFixed(3);
      if (!thick) return;
      const light = DARKEST + (1 - DARKEST) * momentAt(time, tuning).bright;
      found.style.backgroundColor = `rgb(${SMOKE.map((part) => Math.round(part * light)).join(' ')})`;
    },
  };
}
