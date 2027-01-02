// A few small buildings players can put down whole: see "Prefab buildings" in DESIGN.md. They're made from the same kit as
// everything else, in the stone and timber of the biome they stand in, but small enough to place one after another.
// The front faces south (+z), the middle is near 0, 0, and y 0 is the first layer above the ground.
//
// Every length of wall is 12 long, along x from -6 to 5, with its walkway 7 up and its front at z 1, so any of them join on
// to any other. A plain wall or either side of a corner can be made shorter, so that a ring of them always closes.
import { Build, turn } from './grid';
import { framed } from './buildings';
import { bracket, curtain, facing, hang, window } from './parts';
import { furnish } from './rooms';
import { type Region, type Style, styleFor } from './style';

export const READY = ['wall', 'corner', 'gate', 'tower', 'house'] as const;
export type Ready = (typeof READY)[number];
/** How high the walkway is. */
export const WALK = 7;
/** Where a wall goes on to the next: the last place on its front line, and the way it was going. `out` is the way its front faces. */
export interface End { x: number; z: number; way: number; out: number }
/** How long each side is. Only a corner has two, and both of them count the corner itself. */
export type Size = readonly [number, number];
export const FULL: Size = [12, 12];
/** The shortest a wall can be, and the shortest side of a corner. */
export const LEAST = { wall: 1, corner: 4 } as const;
export const endsOf = (kind: Ready, [a, b]: Size = FULL): readonly End[] =>
  kind === 'house' ? [] : kind === 'corner' ? [{ x: 6 - a, z: 5, way: 3, out: 0 }, { x: 5, z: 6 - b, way: 2, out: 1 }] : [{ x: -6, z: 0, way: 3, out: 0 }, { x: a - 7, z: 0, way: 1, out: 0 }];
/** The ground its stairs or its door lead to, and everywhere they should lead. The tests walk it. */
export const WAY_UP: Record<Ready, { from: [number, number, number]; to: [number, number, number][] }> = {
  wall: { from: [0, 7, 0], to: [[-6, 7, -1], [5, 7, -1]] },
  corner: { from: [-5, 0, -5], to: [[-6, 7, 4], [4, 7, -6], [4, 7, 4]] },
  gate: { from: [0, 0, 6], to: [[0, 0, -6], [-6, 7, -1], [5, 7, -1]] },
  tower: { from: [0, 0, -9], to: [[-6, 7, -1], [5, 7, -1], [0, 14, -1]] },
  house: { from: [0, 0, 9], to: [[0, 1, 0]] },
};

/** Steps two wide that climb from y 0 to the walkway, filled in underneath. The first step is at x, z, and they go `way`. */
function steps(b: Build, x: number, z: number, way: number, beside: number, s: Style): void {
  const [dx, dz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[turn(way, 0)]!;
  const [sx, sz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[turn(beside, 0)]!;
  for (let i = 0; i < WALK; i++) for (const k of [0, 1]) {
    const [px, pz] = [x + dx * i + sx * k, z + dz * i + sz * k];
    for (let y = 0; y < i; y++) b.put(px, y, pz, s.wall(px, y, pz, y, WALK));
    b.put(px, i, pz, s.smooth, 'stairs', way + 2);
    for (let y = i + 1; y < i + 4; y++) b.clear(px, y, pz);
  }
}

/** A wall with a rail along the back, but no piers there, so stairs can stand against it. */
function length(b: Build, from: [number, number], to: [number, number], out: number, s: Style): void {
  const before = new Map(b.cells);
  curtain(b, from, to, 0, WALK, out, s, { deep: 0, lamps: false });
  const [fx, fz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[turn(out, 0)]!;
  for (let x = Math.min(from[0], to[0]); x <= Math.max(from[0], to[0]); x++) for (let z = Math.min(from[1], to[1]); z <= Math.max(from[1], to[1]); z++) for (let y = -2; y < WALK; y++) {
    const key = Build.key(x - fx * 3, y, z - fz * 3);
    // Anything that was there already stays, such as the other wall at a corner.
    const old = before.get(key);
    if (old) b.cells.set(key, old); else b.cells.delete(key);
  }
}

function wall(b: Build, s: Style, [long]: Size): void {
  curtain(b, [-6, 0], [long - 7, 0], 0, WALK, 0, s, { deep: 0, lamps: false });
  // No arrow slit right at the end, where the next piece joins on.
  if (long === 7) { for (const y of [2, 3]) b.put(0, y, 0, s.wall(0, y, 0, y, WALK)); b.clear(0, 1, 1).put(0, 1, 1, s.wall(0, 1, 1, 1, WALK)); }
  if (long > 7) b.put(0, WALK, -2, s.smooth).put(0, WALK + 1, -2, 'iron', 'lamp');
}

/** How long a side of a corner has to be to have room for the steps. */
export const CLIMB = 11;
function corner(b: Build, s: Style, [a, c]: Size): void {
  length(b, [6 - a, 5], [5, 5], 0, s);
  length(b, [5, 6 - c], [5, 5], 1, s);
  // The two walkways meet, and the parapet turns the corner.
  for (const x of [3, 4, 5]) for (const z of [3, 4, 5]) for (let y = 0; y < WALK + 4; y++) { if (y < WALK) b.put(x, y, z, y === WALK - 1 ? s.smooth : s.wall(x, y, z, y, WALK)); else b.clear(x, y, z); }
  for (let i = 3; i <= 6; i++) for (const [x, z] of [[i, 6], [6, i]] as const) {
    for (let y = 0; y < WALK + 2; y++) b.put(x, y, z, y < WALK - 1 ? s.wall(x, y, z, y, WALK) : y === WALK - 1 ? s.smooth : s.brick);
    if (i !== 4) b.put(x, WALK + 2, z, s.smooth, 'slab');
  }
  b.put(6, WALK + 2, 6, s.smooth).put(6, WALK + 3, 6, 'iron', 'lamp');
  // Steps in the sheltered side, along whichever wall is long enough for them.
  if (a < CLIMB && c < CLIMB) return;
  const spot = (along: number, beside: number): [number, number] => (a >= CLIMB ? [along, beside] : [beside, along]);
  if (a >= CLIMB) steps(b, -5, 2, 1, 2, s); else steps(b, 2, -5, 0, 3, s);
  for (const i of [1, 2]) {
    const [x, z] = spot(2, i);
    for (let y = 0; y < WALK; y++) b.put(x, y, z, y === WALK - 1 ? s.smooth : s.wall(x, y, z, y, WALK));
    for (let y = WALK; y < WALK + 4; y++) b.clear(x, y, z);
    for (const [along, beside] of [[3, i], [i, 3]] as const) { const [cx, cz] = spot(along, beside); b.clear(cx, WALK, cz); }
  }
}

function gate(b: Build, s: Style): void {
  length(b, [-6, 0], [5, 0], 0, s);
  // Two thicker piers, a step forward of the wall, with the arch between them.
  for (const [x0, x1] of [[-5, -3], [2, 4]] as const) for (let x = x0; x <= x1; x++) for (let z = 0; z <= 2; z++) {
    for (let y = 0; y < 11; y++) if (z > 0 || y < WALK) b.put(x, y, z, y === 10 || y === WALK - 1 ? s.smooth : s.wall(x, y, z, y, 11));
    if (z > 0) b.put(x, 11, z, s.brick, 'wall');
  }
  for (let x = -2; x <= 1; x++) for (let z = -2; z <= 2; z++) for (let y = 0; y < 5; y++) b.clear(x, y, z);
  for (let z = -2; z <= 2; z++) for (let x = -3; x <= 2; x++) for (const y of [5, 6]) b.put(x, y, z, y === 6 ? s.smooth : s.brick).strap(x, y, z);
  // The corners of the opening are rounded off.
  for (let z = -2; z <= 2; z++) b.put(-2, 4, z, s.smooth, 'stairsTop', 1).put(1, 4, z, s.smooth, 'stairsTop', 3);
  // The parapet over it, and a gate that's drawn up inside.
  for (let x = -2; x <= 1; x++) { b.put(x, WALK, 2, s.brick).put(x, WALK + 1, 2, s.brick, x % 2 ? 'slab' : 'cube').clear(x, WALK, 1).clear(x, WALK + 1, 1).clear(x, WALK + 2, 1); }
  for (let x = -1; x <= 0; x++) b.put(x, 4, 0, 'iron', 'pane');
  for (const x of [-4, 3]) { hang(b, x, 8, 0, 3, 0, s); bracket(b, [x, 3, 2], 0); }
  steps(b, 4, -9, 0, 3, s);
  for (const x of [3, 4]) b.clear(x, WALK, -2);
}

function tower(b: Build, s: Style): void {
  length(b, [-6, 0], [5, 0], 0, s);
  const TALL = 14;
  const [x0, x1, z0, z1] = [-4, 3, -5, 2];
  for (let x = x0 - 1; x <= x1 + 1; x++) for (let z = z0 - 1; z <= z1 + 1; z++) {
    const shell = x === x0 || x === x1 || z === z0 || z === z1;
    const outside = x < x0 || x > x1 || z < z0 || z > z1;
    if (outside) {
      // A battlement that sticks out on corbels all the way round.
      const way = facing((x + 0.5) / 5, (z + 1.5) / 5);
      const corner = (x < x0 || x > x1) && (z < z0 || z > z1);
      const merlon = corner || (x < x0 || x > x1 ? z - z0 + 1 : x - x0 + 1) % 3 !== 2;
      b.put(x, TALL - 1, z, s.smooth, 'stairsTop', way).put(x, TALL, z, s.brick).put(x, TALL + 1, z, s.brick, merlon ? 'cube' : 'slab');
      if (merlon) b.put(x, TALL + 2, z, s.smooth, corner ? 'cube' : 'slab');
      continue;
    }
    for (let y = 0; y < TALL; y++) {
      if (shell) b.put(x, y, z, (x === x0 || x === x1) && (z === z0 || z === z1) ? s.smooth : s.wall(x, y, z, y, TALL));
      else if (y === WALK - 1 || y === TALL - 1) b.put(x, y, z, s.plank);
      else b.clear(x, y, z);
    }
    for (let y = TALL; y < TALL + 3; y++) b.clear(x, y, z);
  }
  // A door at the foot, on the safe side, and one on to the walkway each side.
  for (let y = 0; y < 3; y++) for (const x of [-1, 0]) b.clear(x, y, z0);
  for (const x of [-2, 1]) b.put(x, 3, z0, s.smooth);
  for (const x of [-1, 0]) b.put(x, 3, z0, s.smooth);
  for (const x of [x0, x1]) for (const z of [-1, 0]) for (let y = WALK; y < WALK + 3; y++) b.clear(x, y, z);
  // Nothing outside is in the way of them.
  for (const x of [-6, -5, 4, 5]) for (const z of [-1, 0]) for (let y = WALK; y < WALK + 4; y++) b.clear(x, y, z);
  // The stairs go round the walls: up the west side and along the south to the walkway, then along the north and back up the west.
  const climb = (cells: readonly (readonly [x: number, y: number, z: number, way: number | null])[]) => {
    for (const [x, y, z, way] of cells) {
      if (way === null) b.put(x, y, z, s.plank); else b.put(x, y, z, s.plank, 'stairs', way);
      for (let up = y + 1; up < y + 4; up++) b.clear(x, up, z);
    }
  };
  climb([[-3, 0, -3, 2], [-3, 1, -2, 2], [-3, 2, -1, 2], [-3, 3, 0, 2], [-3, 3, 1, null], [-2, 4, 1, 3], [-1, 5, 1, 3], [0, 6, 1, 3]]);
  climb([[2, 7, -4, 0], [1, 8, -4, 1], [0, 9, -4, 1], [-1, 10, -4, 1], [-2, 11, -4, 1], [-3, 11, -4, null], [-3, 12, -3, 2], [-3, 13, -2, 2]]);
  // Solid under the lowest few, so it doesn't look as if they hang there.
  for (const [x, z, top] of [[-3, -2, 1], [-3, -1, 2], [-3, 0, 3], [-3, 1, 3]] as const) for (let y = 0; y < top; y++) b.put(x, y, z, s.plankDark);
  // Somewhere to shoot from, and a little light.
  for (const y of [3, 10]) for (const x of [-1, 0]) b.clear(x, y, z1).put(x, y, z1, 'window', 'pane').clear(x, y + 1, z1).put(x, y + 1, z1, 'window', 'pane');
  b.put(1, 4, 1, 'cream', 'sconce', 2).put(1, 9, 1, 'cream', 'sconce', 2);
  hang(b, -2, 8, z1, 1, 0, s);
  hang(b, 1, 8, z1, 1, 0, s);
}

function house(b: Build, s: Style): void {
  // A low stone step all round, and a timber frame on it.
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) b.put(x, 0, z, s.rough);
  framed(b, 0, 0, 0, 4, 4, s, { floors: 1, pitch: 1, over: 1, attic: true, lit: 1 });
  for (let x = -4; x <= 4; x++) for (const z of [-4, 4]) b.put(x, 0, z, s.rough).put(z, 0, x, s.rough);
  // One tall room, open to the rafters.
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (b.get(x, 5, z)?.shape === 'cube') b.clear(x, 5, z);
  // The front door.
  for (const x of [-1, 0, 1]) for (let y = 1; y < 4; y++) b.clear(x, y, 4);
  for (let y = 1; y < 4; y++) b.put(-1, y, 4, s.timber).put(1, y, 4, s.timber);
  b.put(0, 0, 5, s.smooth, 'stairs', 0);
  bracket(b, [-1, 3, 4], 0);
  window(b, [-3, 2, 4], 0, s, { shutters: false });
  window(b, [3, 2, 4], 0, s, { shutters: false });
  furnish(b, { x0: -3, z0: -3, x1: 3, z1: 3, y: 1, door: [0, 3] }, 'home', s, 5);
}

const MAKE = { wall, corner, gate, tower, house };
/** Makes one in the style of a biome. The same one always comes out the same. Only walls and corners come in other sizes. */
export function readyMade(kind: Ready, region: Region, size: Size = FULL): Build {
  const b = new Build();
  // Keeps a note of every space that has to be empty, so the ground and trees are cleared out of rooms and gateways.
  b.cut = new Set();
  MAKE[kind](b, styleFor(region, 3), size);
  // Foundations are added to suit the ground it stands on.
  for (const key of [...b.cells.keys()]) if (Build.place(key)[1] < 0) b.cells.delete(key);
  return b;
}
