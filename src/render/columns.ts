import type { Piece } from '../world/falling';
import type { IsSolid } from '../world/solid';

/** Gaps up to this many blocks tall are filled in, which covers windows and doorways. */
const FILLS = 6;

/** One solid shape from `bottom` to `top`, in the column of blocks at x, z. */
export interface Column { x: number; z: number; bottom: number; top: number }

/**
 * Joins falling blocks into solid columns, for drawing them with effects reduced. Gaps between them, and under the lowest
 * as it nears the ground, are filled in, so sky never flickers through a window as it falls past. A column always stops
 * at the first solid block below, so it never shows through a roof. `ahead` is how far we are towards the next step.
 */
export function joinColumns(pieces: readonly Piece[], isSolid: IsSolid, ahead: number): Column[] {
  const stacks = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const key = `${piece.x},${piece.z}`;
    const stack = stacks.get(key);
    if (stack) stack.push(piece);
    else stacks.set(key, [piece]);
  }
  const columns: Column[] = [];
  for (const stack of stacks.values()) {
    stack.sort((a, b) => b.y - a.y);
    let open: Column | null = null;
    stack.forEach(({ x, y, z, speed }, i) => {
      // Look down from where the rules have it, because the drawing may already be past a thin roof.
      const next = stack[i + 1];
      const reach = Math.max(y - FILLS, next ? next.y + 1 : -Infinity);
      let under = Math.ceil(y) - 1;
      while (under + 1 > reach && under >= 0 && !isSolid(x, under, z)) under--;
      const floor = under + 1 > reach || under < 0 ? under + 1 : null;
      const joins = floor === null && next !== undefined && next.y + 1 >= y - FILLS;

      const top = y + 1 - speed * ahead;
      open ??= { x, z, top, bottom: top };
      open.bottom = floor ?? y - speed * ahead;
      if (joins) return;
      if (open.top > open.bottom) columns.push(open);
      open = null;
    });
  }
  return columns;
}

/** How fast a wall has to be falling for its windows to be filled right up. */
const FILLED_AT = 7;

/**
 * Broken blocks that pour down into the windows of falling walls as they pick up speed. Otherwise bright sky and dark
 * stone stream past like a strobe light when a wall full of windows falls close by. They start out hidden inside the
 * blocks above. `landing` says whether something has just landed in a column, because then the last window is filled down
 * to the ground. They're only for show, and the rules know nothing about them.
 */
export function fillWindows(pieces: readonly Piece[], isSolid: IsSolid, landing: (x: number, z: number) => boolean): Piece[] {
  const filling: Piece[] = [];
  const key = (x: number, y: number, z: number) => `${x},${z},${Math.round(y)}`;
  const falling = new Set(pieces.map(({ x, y, z }) => key(x, y, z)));
  for (const piece of pieces) {
    const { x, y, z, speed } = piece;
    const under = Math.round(y) - 1;
    let gap = 0;
    while (gap <= FILLS && !falling.has(key(x, under - gap, z)) && !isSolid(x, under - gap, z)) gap++;
    if (gap > FILLS || !(falling.has(key(x, under - gap, z)) || landing(x, z))) continue;
    for (let i = 1; i <= gap; i++) filling.push({ ...piece, y: y - i * Math.min(1, speed / FILLED_AT) });
  }
  return filling;
}
