import type { Piece } from '../world/falling';
import type { IsSolid } from '../world/solid';

/** Gaps up to this many blocks tall are joined up, which covers windows and doorways. */
const FILLS = 6;
/** The tallest gap in a wall to fill. Floors further apart than this still flicker, but few people build that way. */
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
/** A building with this many floors, one above another with open space between, goes past quickly enough to flicker. */
const FLOORS = 4;
/** Along a wall, either way it can run. */
const WAYS = [[1, 0], [0, 1]] as const;
/** How fast a wall has to be falling for its windows to be filled right up. */
export const FILLED_AT = 7;

/** The palest a block may look while it's falling fast, from 0 to 1. */
const PALEST = 0.18;
/** And the darkest, because dust settles on dark blocks too. */
const DARKEST = 0.1;
/** A fall of this many blocks is big enough for them all to go dusty. */
const BIG = 40;
/** How much darker it may be between the floors than the floors themselves. */
const BETWEEN = 0.06;

/**
 * How much to darken a falling block: 1 leaves it alone, less is darker and more is lighter. In a big fall, pale and dark
 * blocks all get dusty as they pick up speed. Otherwise the lines between planks, or stripes of light and dark, would
 * stream past like a strobe light when a big wall falls close by. `pale` is how light the block is, and `many` is how many
 * are falling: one or two by themselves keep their colour. `inside` is for the broken blocks between the floors of a tall
 * building, so its floors still show.
 */
export function fallingShade(pale: number, speed: number, many: number, inside = false): number {
  const light = Math.max(pale, 0.01);
  const dusty = 1 + (Math.min(PALEST, Math.max(DARKEST, light)) / light - 1) * Math.min(1, speed / FILLED_AT) * Math.min(1, many / BIG);
  return inside ? dusty - Math.min(0.28 * dusty, BETWEEN / Math.max(pale, 0.01)) : dusty;
}

/** How tall a window is, in blocks, and whether it's really the open side of a tall building. */
interface Window { tall: number; storey: boolean }
/** Windows being filled, by the block above each one. */
export type Windows = ReadonlyMap<number, Window>;
/** A broken block that fills a gap. `storey` is true in the open side of a tall building. */
export interface Filling extends Piece { storey: boolean }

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
export function fillWindows(pieces: readonly Piece[], isSolid: IsSolid, windows: Windows, thin: readonly Piece[] = []): { filling: Filling[]; windows: Windows } {
  const filling: Filling[] = [];
  const still = new Map<number, Window>();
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
  /** At the open side of a tall building: nothing beside it at this height, and plenty of floors above and below. */
  const side = (x: number, y: number, z: number, gap: number) => {
    if (!WAYS.some(([dx, dz]) => !at(x + dx, y, z + dz) || !at(x - dx, y, z - dz))) return false;
    let floors = 2;
    for (const [way, start] of [[1, y], [-1, y - gap - 1]] as const) {
      let level = start;
      while (floors < FLOORS) {
        while (at(x, level + way, z)) level += way;
        let open = 1;
        while (open <= TALLEST && !at(x, level + way * (open + 1), z)) open++;
        if (open > TALLEST) break;
        level += way * (open + 1);
        floors++;
      }
    }
    return floors >= FLOORS;
  };
  for (const piece of pieces) {
    const { x, y, z, speed, from } = piece;
    const under = Math.round(y) - 1;
    if (falling.has(spot(x, under, z))) continue;
    const window = spot(x, from, z);
    const old = windows.get(window);
    if (!old && speed >= FILLED_AT) continue;
    let gap = 0;
    while (gap <= (old?.tall ?? TALLEST) && !falling.has(spot(x, under - gap, z)) && !isSolid(x, under - gap, z)) gap++;
    // Once it's being filled, it stays filled when the wall under it has landed.
    const walls = () => open.has(spot(x, under, z)) || (gap <= LOW && !alone(x, under + 1, z)) || walled(x, under, z) || (row(x, under, z) && (near(x, under + 1, z, 1) || near(x, under - gap, z, -1)));
    const found = (): Window | null => {
      if (!gap || gap > TALLEST || !falling.has(spot(x, under - gap, z))) return null;
      return walls() ? { tall: gap, storey: false } : side(x, under + 1, z, gap) ? { tall: gap, storey: true } : null;
    };
    const fill = old ?? found();
    if (!fill) continue;
    still.set(window, fill);
    for (let i = 1; i <= Math.min(gap, fill.tall); i++) filling.push({ ...piece, form: 0, y: y - i * Math.min(1, speed / FILLED_AT), storey: fill.storey });
  }
  return { filling, windows: still };
}
