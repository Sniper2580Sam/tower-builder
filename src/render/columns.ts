import type { Piece } from '../world/falling';
import type { IsSolid } from '../world/solid';

/** Gaps up to this many blocks tall are joined up, which covers windows and doorways. */
const FILLS = 6;
/** The tallest gap in a wall to fill with stone. Past taller ones, rows go by too slowly to flicker. */
const TALLEST = 8;
/** A gap this low is filled however thick the wall is. It's too low to be a room. */
const LOW = 2;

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

/** The widest opening, in blocks, that counts as a window. Anything wider is a room or a gap between buildings. */
const WIDEST = 4;
/** A wall is at most this many blocks thick. Anything thicker is a floor or a roof. */
const THIN = 2;
/** Along a wall, either way it can run. */
const WAYS = [[1, 0], [0, 1]] as const;
/** How fast a wall has to be falling for its windows to be filled right up. */
export const FILLED_AT = 7;

/** Windows being filled, by the block above each one, and how many blocks tall they are. */
export type Windows = ReadonlyMap<number, number>;

/** One number for each place in the world, because making words for thousands of blocks every frame is slow. */
const spot = (x: number, y: number, z: number) => (Math.round(y) * 8192 + x) * 8192 + z;

/**
 * Broken blocks that pour down into the windows of falling walls as they pick up speed. Otherwise bright sky and dark
 * stone stream past like a strobe light when a wall full of windows falls close by. They start out hidden inside the
 * blocks above, and a window that isn't filled by the time it's falling fast never is, so they never pop into view.
 * They're only for show, and the rules know nothing about them. Pass the `windows` from the last call back in.
 * `thin` is anything falling that isn't drawn any more, such as glass and fences. Wherever one was part of a wall, it's
 * filled in like a window, however wide the row of them was.
 */
export function fillWindows(pieces: readonly Piece[], isSolid: IsSolid, windows: Windows, thin: readonly Piece[] = []): { filling: Piece[]; windows: Windows } {
  const filling: Piece[] = [];
  const still = new Map<number, number>();
  const falling = new Set(pieces.map(({ x, y, z }) => spot(x, y, z)));
  const open = new Set(thin.map(({ x, y, z }) => spot(x, y, z)));
  const at = (x: number, y: number, z: number) => falling.has(spot(x, y, z));
  const walled = (x: number, y: number, z: number) => WAYS.some(([dx, dz]) => {
    const wall = (way: number) => {
      for (let i = 1; i <= WIDEST; i++) if (at(x + dx * way * i, y, z + dz * way * i)) return i;
      return Infinity;
    };
    return wall(1) + wall(-1) - 1 <= WIDEST;
  });
  const alone = (x: number, y: number, z: number) => !WAYS.some(([dx, dz]) => at(x + dx, y, z + dz) || at(x - dx, y, z - dz));
  /** More is falling just above or below this block. Two decks of a bridge are no wall, and can't flicker by themselves. */
  const near = (x: number, y: number, z: number, way: 1 | -1) => {
    for (let i = 1; i <= TALLEST; i++) if (at(x, y + i * way, z)) return true;
    return false;
  };
  /** Under a wall whose whole row is open: there's more wall along it, it's thin, and there's only air in front and behind. */
  const row = (x: number, y: number, z: number) => WAYS.some(([dx, dz]) => {
    if (!at(x + dx, y + 1, z + dz) && !at(x - dx, y + 1, z - dz)) return false;
    let thick = 1;
    for (const way of [1, -1]) {
      for (let i = 1; i <= THIN; i++) {
        if (at(x + dz * way * i, y, z + dx * way * i)) return false;
        if (!at(x + dz * way * i, y + 1, z + dx * way * i)) break;
        thick++;
      }
    }
    return thick <= THIN;
  });
  for (const piece of pieces) {
    const { x, y, z, speed, from } = piece;
    const under = Math.round(y) - 1;
    if (falling.has(spot(x, under, z))) continue;
    const window = spot(x, from, z);
    const tall = windows.get(window);
    if (tall === undefined && speed >= FILLED_AT) continue;
    let gap = 0;
    while (gap <= (tall ?? TALLEST) && !falling.has(spot(x, under - gap, z)) && !isSolid(x, under - gap, z)) gap++;
    // Once it's being filled, it stays filled when the wall under it has landed.
    if (tall === undefined && !(gap && gap <= TALLEST && falling.has(spot(x, under - gap, z)) && (open.has(spot(x, under, z)) || (gap <= LOW && !alone(x, under + 1, z)) || walled(x, under, z) || (row(x, under, z) && (near(x, under + 1, z, 1) || near(x, under - gap, z, -1)))))) continue;
    still.set(window, tall ?? gap);
    for (let i = 1; i <= Math.min(gap, tall ?? gap); i++) filling.push({ ...piece, form: 0, y: y - i * Math.min(1, speed / FILLED_AT) });
  }
  return { filling, windows: still };
}
