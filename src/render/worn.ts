// Softer buildings: sloped roofs, rounded towers and arches, and worn edges on stone and timber. Like the land in soften.ts,
// only how they're drawn changes, and everything still stands, aims, breaks and falls by the grid.
//
// Whole blocks, slabs, stairs and half blocks are rounded. Everything finer, such as windows, fences, doors and furniture,
// stays crisp, and so does whatever touches it. Each block is cut into eight, and its surface is drawn where those parts meet
// the open air. A box is slid along that, and the surface goes where the box is half full. How one block comes out depends
// only on the 27 blocks in and around it, so each arrangement is worked out once and used again.
import { MOST } from './soften';

/** Each side of a block: which way it faces, and its corners, anticlockwise from bottom left. */
export const SIDES = [
  { to: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { to: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { to: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { to: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { to: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { to: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const;
const FRAMES = SIDES.map(({ to, corners: [a, b, , d] }) => ({ to, from: a, u: b.map((n, i) => n - a[i]!), v: d.map((n, i) => n - a[i]!) }));

/**
 * How a block wears: not at all, so whatever touches it stays square too, or like timber, stone or a roof. Steps to walk up
 * only lose their sharp edges, like timber, whatever they meet, so they still look like steps.
 */
export const WEARS = { no: 0, timber: 1, stone: 2, roof: 3, square: 4, steps: 5 } as const;
/**
 * What the corners need to know about a block, in one number: which eighths of it are full, which of them hide whatever is
 * behind them, how it wears, and whether someone's head could be right under it.
 */
export const cellOf = (full: number, hides: number, wears: number, low = false) => full | (hides << 8) | (wears << 16) | (low ? LOW : 0);
export const LOW = 1 << 19;
export const wearOf = (cell: number) => (cell >> 16) & 7;
/** Which eighth a place in a block is in. `x`, `y` and `z` are 0 for the near half and 1 for the far one. */
export const eighth = (x: number, y: number, z: number) => 1 << (x + y * 2 + z * 4);

/**
 * Half the width and height of the box for timber, stone, roofs and steps, by their numbers in WEARS. A box one block wide turns a flight of steps into very
 * nearly a straight slope. A hair less, because the edge of the box must never line up with the edge of a block.
 */
const REACH = [[0, 0], [0.12, 0.12], [0.49, 0.24], [0.49, 0.49], [0, 0], [0.12, 0.12]] as const;
/** The most anything moves along each axis, which is just enough for a straight slope. Any more, and the two sides of half a block could pass through each other. */
const FURTHEST = Math.min(0.25, MOST);
/** How far inside corners fill in sideways, other than on a roof. Any more, and players could see into a wall they stand against. */
const OUT = 0.17;
const HAIR = 1e-6;
/** How far from a point anything can matter to it. */
const SEES = 0.74;

/** One flat piece of a block's surface. */
export interface Face {
  side: number;
  /** False if it's halfway into the block, like the step of a stair. */
  atEdge: boolean;
  /** For each point: where it is along and up its side of the block, where that is in the block, how far it moves, and which way it faces then. */
  points: { u: number; v: number; at: readonly number[]; move: readonly number[]; faces: readonly number[] }[];
  /** Its triangles, as places in `points`. */
  fill: number[];
}

/** The blocks around one, in the order the key has them. */
const index = (x: number, y: number, z: number) => (y + 1) * 9 + (z + 1) * 3 + x + 1;
type Cells = ArrayLike<number>;
/** The 27 blocks cut into halves each way, from -1 to 2. 1 for the halves that are full, and for the ones that hide what's behind them. */
const ACROSS = 6;
const [full, hides] = [new Uint8Array(ACROSS ** 3), new Uint8Array(ACROSS ** 3)];
const half = (x: number, y: number, z: number) => ((y + 2) * ACROSS + z + 2) * ACROSS + x + 2;
function cutUp(cells: Cells): void {
  for (let y = -2; y < 4; y++) for (let z = -2; z < 4; z++) for (let x = -2; x < 4; x++) {
    const [cell, bit] = [cells[index(x >> 1, y >> 1, z >> 1)]!, eighth(x & 1, y & 1, z & 1)];
    full[half(x, y, z)] = Number((cell & bit) !== 0);
    hides[half(x, y, z)] = Number(((cell >> 8) & bit) !== 0);
  }
}

/** 1 for the open halves that lead to the one a point is seen from. */
const open = new Uint8Array(ACROSS ** 3);
/** The first and last halves that can matter along each axis, and room for a list of halves. */
const [ends, todo] = [new Int32Array(6), new Int32Array(ACROSS ** 3)];
/**
 * Finds the open space on this side of something thin. What's on its other side counts as full, or a roof one step thick
 * would be pinched in wherever two steps only touch at an edge.
 */
function openFrom(at: readonly number[], seen: number): void {
  open.fill(0);
  for (let axis = 0; axis < 3; axis++) {
    ends[axis * 2] = Math.floor((at[axis]! - SEES) * 2) + 2;
    ends[axis * 2 + 1] = Math.ceil((at[axis]! + SEES) * 2) + 1;
  }
  todo[0] = seen;
  open[seen] = 1;
  const visit = (to: number, many: number) => { if (open[to] || full[to]) return many; open[to] = 1; todo[many] = to; return many + 1; };
  for (let many = 1; many > 0;) {
    const place = todo[--many]!;
    const [x, z, y] = [place % ACROSS, Math.floor(place / ACROSS) % ACROSS, Math.floor(place / ACROSS ** 2)];
    if (x > ends[0]!) many = visit(place - 1, many);
    if (x < ends[1]!) many = visit(place + 1, many);
    if (y > ends[2]!) many = visit(place - ACROSS ** 2, many);
    if (y < ends[3]!) many = visit(place + ACROSS ** 2, many);
    if (z > ends[4]!) many = visit(place - ACROSS, many);
    if (z < ends[5]!) many = visit(place + ACROSS, many);
  }
}

/** For each axis: how much of the box each half block covers, how fast that changes, and the first and last halves it touches. */
const [covers, changes, touches] = [new Float64Array(3 * ACROSS), new Float64Array(3 * ACROSS), new Int32Array(6)];
function share(axis: number, at: number, reach: number): void {
  const [from, to] = [at - reach, at + reach];
  let [first, last] = [-1, -2];
  for (let one = Math.floor(from * 2); one < to * 2; one++) {
    const [low, high] = [Math.max(from, one / 2), Math.min(to, (one + 1) / 2)];
    if (high - low <= HAIR) continue;
    const place = one + 2;
    if (first < 0) first = place;
    last = place;
    covers[axis * ACROSS + place] = (high - low) / (2 * reach);
    changes[axis * ACROSS + place] = (Number(to < (one + 1) / 2 - HAIR) - Number(from > one / 2 + HAIR)) / (2 * reach);
  }
  touches[axis * 2] = first;
  touches[axis * 2 + 1] = last;
}
/** How full the box is, and which way it gets fuller. */
function fullness(at: readonly number[], [wide, tall]: readonly [number, number]): [number, number, number, number] {
  share(0, at[0]!, wide);
  share(1, at[1]!, tall);
  share(2, at[2]!, wide);
  let [sum, dx, dy, dz] = [0, 0, 0, 0];
  for (let y = touches[2]!; y <= touches[3]!; y++) for (let z = touches[4]!; z <= touches[5]!; z++) {
    let [row, slope] = [0, 0];
    const start = (y * ACROSS + z) * ACROSS;
    for (let x = touches[0]!; x <= touches[1]!; x++) if (!open[start + x]) { row += covers[x]!; slope += changes[x]!; }
    const [b, c] = [covers[ACROSS + y]!, covers[2 * ACROSS + z]!];
    sum += row * b * c;
    dx += slope * b * c;
    dy += row * changes[ACROSS + y]! * c;
    dz += row * b * changes[2 * ACROSS + z]!;
  }
  return [sum, dx, dy, dz];
}

/** Where a point on the surface goes, and which way it faces there, or null if it stays as it is. `seen` is the open half in front of it. Every block that shares the point works out the same. */
function wornAt(cells: Cells, from: readonly number[], seen: number): { move: number[]; faces: number[] } | null {
  let [wears, low] = [0, false];
  const sides = from.map((v) => (Number.isInteger(v * 2) ? [v * 2 - 1, v * 2] : [Math.floor(v * 2)]));
  for (const x of sides[0]!) for (const y of sides[1]!) for (const z of sides[2]!) {
    const cell = cells[index(x >> 1, y >> 1, z >> 1)]!;
    const how = wearOf(cell);
    if (how === WEARS.square) return null;
    low ||= (cell & LOW) !== 0;
    if (how > wears && full[half(x, y, z)]) wears = how;
  }
  if (!wears) return null;
  const reach = REACH[wears]!;
  openFrom(from, seen);
  const was = fullness(from, reach);
  const inner = was[0] > 0.5 + 1e-3;
  const steep = Math.hypot(was[1], was[2], was[3]);
  if (Math.abs(was[0] - 0.5) < 0.011 || steep < 0.05) return null;
  /** How far an inside corner can go. */
  const down = was[2] / steep > 0.05;
  if (inner && down && low) return null;
  const at = [...from];
  let now = was;
  for (let go = 0; go < 8; go++) {
    const size = now[1] ** 2 + now[2] ** 2 + now[3] ** 2;
    if (size < 0.02 || Math.abs(now[0] - 0.5) < 1e-3) break;
    const by = Math.max(-0.2, Math.min(0.2, (0.5 - now[0]) / size));
    for (let axis = 0; axis < 3; axis++) {
      const most = inner && axis !== 1 && wears !== WEARS.roof ? OUT : FURTHEST;
      at[axis] = Math.max(from[axis]! - most, Math.min(from[axis]! + most, at[axis]! + now[axis + 1]! * by));
    }
    now = fullness(at, reach);
  }
  const size = Math.hypot(now[1], now[2], now[3]);
  const faces = size > 0.05 ? [now[1], now[2], now[3]].map((v) => -v / size) : [was[1], was[2], was[3]].map((v) => -v / steep);
  return { move: at.map((v, axis) => Math.round((v - from[axis]!) * 1e4) / 1e4), faces };
}

/** True if the middle of three moves isn't in line with the others. */
const bends = (a: readonly number[], b: readonly number[], c: readonly number[]) => a.some((v, axis) => Math.abs(v - 2 * b[axis]! + c[axis]!) > 4e-4);

/** One side, or a quarter of it, with its corner at u0, v0. `deep` is how far into the block it is. Points that make no difference are left out, the same ones on both sides of every edge. */
function faceOf(cells: Cells, side: number, deep: number, u0: number, v0: number, wide: number): Face {
  const { to, from, u, v } = FRAMES[side]!;
  const many = wide * 4 + 1;
  const all = Array.from({ length: many * many }, (_, i) => {
    const [a, b] = [u0 + (i % many) / 4, v0 + Math.floor(i / many) / 4];
    const at = from.map((n, axis) => n + u[axis]! * a + v[axis]! * b - to[axis]! * deep);
    // The half in front of it, going by the nearest part of this side.
    const [nearU, nearV] = [Math.min(Math.max(a, u0 + 0.1), u0 + wide - 0.1), Math.min(Math.max(b, v0 + 0.1), v0 + wide - 0.1)];
    const front = from.map((n, axis) => Math.floor((n + u[axis]! * nearU + v[axis]! * nearV - to[axis]! * (deep - 0.25)) * 2)) as [number, number, number];
    const worn = wornAt(cells, at, half(...front));
    return { u: a, v: b, at, move: worn?.move ?? [0, 0, 0], faces: worn?.faces ?? to };
  });
  const move = (row: number, column: number) => all[row * many + column]!.move;
  const last = many - 1;
  const lines = Array.from({ length: many }, (_, i) => i);
  const columns = lines.filter((i) => i === 0 || i === last || lines.some((row) => bends(move(row, i - 1), move(row, i), move(row, i + 1))));
  const rows = lines.filter((i) => i === 0 || i === last || lines.some((column) => bends(move(i - 1, column), move(i, column), move(i + 1, column))));
  // Along an edge, only what bends there is kept, because that's all the side next to it knows about.
  const along = (row: number) => columns.filter((i) => i === 0 || i === last || bends(move(row, i - 1), move(row, i), move(row, i + 1)));
  const up = (column: number) => rows.filter((i) => i === 0 || i === last || bends(move(i - 1, column), move(i, column), move(i + 1, column)));
  const snap = (to: number[], i: number) => (i * 2 < last || to.length < 3 && i * 2 === last ? to.filter((k) => k <= i).at(-1)! : to.find((k) => k >= i)!);
  const [bottom, top, left, right] = [along(0), along(last), up(0), up(last)];
  const place = new Map<number, number>();
  const points: Face['points'] = [];
  const point = (row: number, column: number) => {
    if (row === 0) column = snap(bottom, column);
    else if (row === last) column = snap(top, column);
    if (column === 0) row = snap(left, row);
    else if (column === last) row = snap(right, row);
    const key = row * many + column;
    if (!place.has(key)) { place.set(key, points.length); points.push(all[key]!); }
    return place.get(key)!;
  };
  const fill: number[] = [];
  const add = (...three: [number, number, number]) => { if (new Set(three).size === 3) fill.push(...three); };
  for (let j = 1; j < rows.length; j++) for (let i = 1; i < columns.length; i++) {
    const [a, b, c, d] = [point(rows[j - 1]!, columns[i - 1]!), point(rows[j - 1]!, columns[i]!), point(rows[j]!, columns[i]!), point(rows[j]!, columns[i - 1]!)];
    // Split towards the middle, so all four corners look alike.
    if ((rows[j - 1]! + rows[j]!) < last === (columns[i - 1]! + columns[i]!) < last) { add(a, b, c); add(a, c, d); } else { add(a, b, d); add(b, c, d); }
  }
  return { side, atEdge: deep === 0, points, fill };
}

/** Works out the surface of the block in the middle. */
function skin(cells: Cells): Face[] {
  cutUp(cells);
  const faces: Face[] = [];
  for (let side = 0; side < 6; side++) {
    const { to, from, u, v } = FRAMES[side]!;
    for (const deep of [0, 0.5]) {
      const open = [0, 1, 2, 3].map((i) => {
        // The eighth behind this quarter, and the one in front of it, in halves.
        const behind = from.map((n, axis) => Math.floor((n + u[axis]! * ((i & 1) / 2 + 0.25) + v[axis]! * ((i >> 1) / 2 + 0.25) - to[axis]! * (deep + 0.25)) * 2)) as [number, number, number];
        const front = behind.map((n, axis) => n + to[axis]!) as [number, number, number];
        return full[half(...behind)] && !hides[half(...front)];
      });
      if (open.every(Boolean)) faces.push(faceOf(cells, side, deep, 0, 0, 1));
      else open.forEach((yes, i) => { if (yes) faces.push(faceOf(cells, side, deep, (i & 1) / 2, (i >> 1) / 2, 0.5)); });
    }
  }
  return faces;
}

const skins = new Map<string, readonly Face[]>();
/** More arrangements than this are forgotten, so a long game doesn't fill up with them. */
const KEPT = 20_000;
const around = new Uint32Array(27);
/** The same numbers in halves, which make a short key. */
const pairs = new Uint16Array(around.buffer);
const NOTHING: readonly Face[] = [];
const AROUND = [-1, 0, 1].flatMap((y) => [-1, 0, 1].flatMap((z) => [-1, 0, 1].map((x) => [x, y, z] as const)));
/** The surface of the block at `here`, which has to be one that wears. `cells` has what cellOf says about each, and `steps` is how far apart they are in it along x, y and z. */
export function skinAt(cells: Uint32Array, here: number, steps: { x: number; y: number; z: number }): readonly Face[] {
  let buried = (cells[here]! & 255) === 255;
  for (let i = 0; i < 27; i++) {
    const [x, y, z] = AROUND[i]!;
    const cell = cells[here + x * steps.x + y * steps.y + z * steps.z]!;
    const beside = Math.abs(x) + Math.abs(y) + Math.abs(z) < 2;
    if (beside && ((cell >> 8) & 255) !== 255) buried = false;
    // What the others hide makes no difference, so it isn't part of the arrangement.
    around[i] = beside ? cell : cell & ~(255 << 8);
  }
  if (buried) return NOTHING;
  const key = String.fromCharCode(...pairs);
  let found = skins.get(key);
  if (!found) {
    if (skins.size >= KEPT) skins.clear();
    skins.set(key, (found = skin(around)));
  }
  return found;
}
