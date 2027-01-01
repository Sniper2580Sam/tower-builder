import type { IsSolid } from '../world/solid';

interface Place { x: number; y: number; z: number }

/** After a blast, the view takes about this many seconds to catch up with the player. */
const SLOW = 0.8;
/** How long it stays that slow, and then how long it takes to get back to normal. */
const HOLD = 2;
const EASE = 1;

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
 * Where to look from when effects are reduced. It's the player's eyes, except just after a blast throws them. Being
 * thrown along a row of blocks makes light and dark sweep past like a strobe light, so the view follows gently. Only the
 * view is slow: the player still moves by the same rules.
 */
export function createFollow(isSolid: IsSolid) {
  let at: Place | null = null;
  let last = 0;
  let thrownAt = -Infinity;
  return {
    /** Call when a blast throws the player. Times are in seconds. */
    thrown(time: number): void {
      thrownAt = time;
    },
    from(eye: Place, time: number): Place {
      const passed = Math.max(0, time - last);
      last = time;
      const slow = SLOW * Math.min(1, 1 - (time - thrownAt - HOLD) / EASE);
      if (!at || !(slow > 0.01)) return (at = { ...eye });
      const closer = 1 - Math.exp(-passed / slow);
      const next = { x: at.x + (eye.x - at.x) * closer, y: at.y + (eye.y - at.y) * closer, z: at.z + (eye.z - at.z) * closer };
      return (at = clearWay(eye, next, isSolid));
    },
  };
}
