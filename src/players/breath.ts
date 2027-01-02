import type { IsSolid } from '../world/solid';
import type { Tuning } from './player';

/** How high the top of still water is in its block: a little below the banks. */
export const WATER_TOP = 0.875;

/** True if someone's eyes, or anything else at this spot, are under water. */
export function isUnder(x: number, y: number, z: number, isWater: IsSolid): boolean {
  const [cx, cy, cz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  return isWater(cx, cy, cz) && (y - cy < WATER_TOP || isWater(cx, cy + 1, cz));
}

/** How long a player can stay under. Gear can give `most` more later. `from` is how much was left in a saved world, from 0 to 1. */
export function createBreath(t: Tuning, most = t.air, from = 1) {
  let left = most * Math.max(0, Math.min(1, from));
  /** Seconds until running out hurts again. */
  let next = 0;
  return {
    /** How much air is left, from 0 to 1. */
    get share(): number { return left / most; },
    /** Call every step. Returns how much running out of air hurts, which is almost always 0. */
    step(dt: number, under: boolean): number {
      if (!under) {
        left = Math.min(most, left + (most / t.airBack) * dt);
        next = t.drownEvery;
        return 0;
      }
      if (left > 0) {
        left = Math.max(0, left - dt);
        next = t.drownEvery;
        return 0;
      }
      next -= dt;
      if (next > 0) return 0;
      next += t.drownEvery;
      return t.drownHurts;
    },
    /** Call when the player gets back up. */
    refill(): void { left = most; },
  };
}
