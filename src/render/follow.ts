import type { IsSolid } from '../world/solid';

interface Place { x: number; y: number; z: number }

/**
 * After a blast, the view takes about `slow` seconds to catch up with the player. It stays that slow for `hold` seconds,
 * then takes `ease` seconds to get back to normal.
 */
interface Pace { slow: number; hold: number; ease: number }
export const PACES = {
  /** With effects reduced, after every blast. */
  reduced: { slow: 0.8, hold: 2, ease: 1 },
  /** Otherwise only in a chain of blasts, and shorter, because aiming is harder while the view trails behind. */
  chain: { slow: 0.8, hold: 1, ease: 1 },
} satisfies Record<string, Pace>;

/** How far along the way from `from` to `to` you can go without touching a block, as a place. */
function clearWay(from: Place, to: Place, isSolid: IsSolid): Place {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const steps = Math.ceil(Math.hypot(dx, dy, dz) / 0.1);
  // A little room on every side, so the view never cuts into a wall.
  const blocked = (x: number, y: number, z: number) =>
    [-0.15, 0.15].some((i) => [-0.15, 0.15].some((j) => [-0.15, 0.15].some((k) => isSolid(Math.floor(x + i), Math.floor(y + j), Math.floor(z + k)))));
  let clear = from;
  for (let i = 1; i <= steps; i++) {
    const at = { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps, z: from.z + (dz * i) / steps };
    if (blocked(at.x, at.y, at.z)) return clear;
    clear = at;
  }
  return clear;
}

/**
 * Where to look from. It's the player's eyes, except just after some blasts throw them: see PACES. Being
 * thrown along a row of blocks makes light and dark sweep past like a strobe light, so the view follows gently. Only the
 * view is slow: the player still moves by the same rules.
 */
export function createFollow(isSolid: IsSolid) {
  let at: Place | null = null;
  let last = 0;
  let thrownAt = -Infinity;
  let pace: Pace = PACES.reduced;
  return {
    /** Call when a blast throws the player. Times are in seconds. */
    thrown(time: number, how: Pace): void {
      thrownAt = time;
      pace = how;
    },
    from(eye: Place, time: number): Place {
      const passed = Math.max(0, time - last);
      last = time;
      const slow = pace.slow * Math.min(1, 1 - (time - thrownAt - pace.hold) / pace.ease);
      if (!at || !(slow > 0.01)) return (at = { ...eye });
      const closer = 1 - Math.exp(-passed / slow);
      const next = { x: at.x + (eye.x - at.x) * closer, y: at.y + (eye.y - at.y) * closer, z: at.z + (eye.z - at.z) * closer };
      return (at = clearWay(eye, next, isSolid));
    },
  };
}
