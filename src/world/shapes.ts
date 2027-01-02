// The shapes a block can be built in besides a full cube. Plain numbers and boxes, so the rules and the graphics agree.
//
// A block's `form` is one byte: its shape in the low five bits, then which way it faces, then whether it's upside down.
// 0 is an ordinary full block, and so is anything natural.

/** A box inside one block, in sixteenths: from x, y, z to x, y, z. Parts that reach for a neighbour can go a little outside. */
export type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

/** Never change a number once a world might be saved with it. Add new ones at the end. */
export const SHAPE = { full: 0, slab: 1, stairs: 2, half: 3, post: 4, beam: 5, fence: 6, wall: 7, pane: 8, bars: 9,
  // Only in places the world makes, for now. Most stand in for something that isn't built yet: see convert.ts.
  lying: 10, layer: 11, panel: 12, tip: 13, pole: 14, ladder: 15, sheet: 16, braceLeft: 17, braceRight: 18, cross: 19, stud: 20,
  table: 21, seat: 22, shelf: 23, chest: 24, bed: 25, lantern: 26, bracket: 27, rod: 28 } as const;
export type ShapeName = keyof typeof SHAPE;
const SHAPES = Object.keys(SHAPE) as ShapeName[];

/** The ways a block can face, as steps in x and z. Each is a quarter turn to the left of the one before, seen from above. */
export const WAYS = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** The six sides of a block, as steps. The opposite of side n is n ^ 1. */
export const SIDE = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
export const UP = 2;
export const DOWN = 3;
/** Which of SIDE each of WAYS is. */
const SIDE_OF_WAY = [4, 0, 5, 1] as const;

export const formOf = (shape: number, way = 0, flipped = false) => shape | (way << 5) | (flipped ? 128 : 0);
export const shapeOf = (form: number) => form & 31;
export const wayOf = (form: number) => (form >> 5) & 3;
export const isFlipped = (form: number) => form > 127;
/** False for anything this version doesn't know. */
export const isForm = (form: number) => Number.isInteger(form) && form >= 0 && form < 256 && shapeOf(form) < SHAPES.length;

const FULL: readonly Box[] = [[0, 0, 0, 16, 16, 16]];
/** A diagonal timber across the front of a half-depth wall, in small steps. */
const slant = (way: number): Box[] => Array.from({ length: 8 }, (_, i): Box => { const x = way > 0 ? i * 2 : 14 - i * 2; return [Math.max(0, x - 2), i * 2, 9, Math.min(16, x + 4), i * 2 + 2, 12.5]; });
/** Each shape facing the first way, with nothing around it. */
const BASE: Record<ShapeName, readonly Box[]> = {
  full: FULL,
  slab: [[0, 0, 0, 16, 8, 16]],
  // The high side is at the back, so you walk up towards the back.
  stairs: [[0, 0, 0, 16, 8, 16], [0, 8, 0, 16, 16, 8]],
  half: [[0, 0, 0, 16, 16, 8]],
  post: [[3, 0, 3, 13, 16, 13]],
  beam: [[4, 0, 0, 12, 16, 16]],
  fence: [[6, 0, 6, 10, 16, 10]],
  wall: [[4, 0, 4, 12, 16, 12]],
  pane: [[7, 0, 7, 9, 16, 9]],
  bars: [[7, 0, 7, 9, 16, 9]],
  // A log on its side, along the way it faces.
  lying: FULL,
  layer: [[0, 0, 0, 16, 3, 16]],
  panel: [[0, 0, 0, 16, 16, 3]],
  tip: [[1, 0, 1, 15, 4, 15], [3, 4, 3, 13, 8, 13], [5, 8, 5, 11, 12, 11], [7, 12, 7, 9, 16, 9]],
  pole: [[6.5, 0, 6.5, 9.5, 16, 9.5]],
  ladder: [[2, 0, 0, 4, 16, 2], [12, 0, 0, 14, 16, 2], [4, 2, 0, 12, 4, 1.5], [4, 6, 0, 12, 8, 1.5], [4, 10, 0, 12, 12, 1.5], [4, 14, 0, 12, 16, 1.5]],
  sheet: [[0, 0, 7.4, 16, 16, 8.6]],
  // Half-depth walls with timber on the front. The first box is the wall, and the rest are timber.
  braceLeft: [[0, 0, 0, 16, 16, 9], ...slant(1)], braceRight: [[0, 0, 0, 16, 16, 9], ...slant(-1)], cross: [[0, 0, 0, 16, 16, 9], ...slant(1), ...slant(-1)],
  stud: [[0, 0, 0, 16, 16, 9], [5, 0, 9, 11, 16, 12.5]],
  table: [[0, 13, 0, 16, 16, 16], [1, 0, 1, 4, 13, 4], [12, 0, 1, 15, 13, 4], [1, 0, 12, 4, 13, 15], [12, 0, 12, 15, 13, 15]],
  seat: [[3, 7, 3, 13, 9, 13], [3, 0, 3, 5, 7, 5], [11, 0, 3, 13, 7, 5], [3, 0, 11, 5, 7, 13], [11, 0, 11, 13, 7, 13], [3, 9, 3, 13, 16, 5]],
  shelf: [[0, 0, 0, 16, 16, 1], [0, 0, 0, 1, 16, 7], [15, 0, 0, 16, 16, 7], [0, 0, 0, 16, 1, 7], [0, 7.5, 0, 16, 8.5, 7], [0, 15, 0, 16, 16, 7], [1, 1, 1, 15, 6, 5], [1, 8.5, 1, 15, 14, 5]],
  chest: [[1, 0, 3, 15, 10, 13], [0.8, 6.2, 2.6, 15.2, 7, 13.4], [7, 4, 12.5, 9, 7.5, 14]],
  bed: [[0, 2, 0, 16, 5, 16], [0.5, 5, 0, 15.5, 8.5, 16]],
  lantern: [[5, 0, 5, 11, 7, 11], [4, 7, 4, 12, 8.5, 12], [6, 8.5, 6, 10, 10, 10]],
  rod: [[6, 6, 0, 10, 10, 16]],
  bracket: [[4, 12, 0, 12, 16, 16], [4, 8, 0, 12, 12, 12], [4, 4, 0, 12, 8, 8], [4, 0, 0, 12, 4, 4]],
};
/** The part that reaches out to one neighbour, for shapes that join up with what's beside them. Facing the first way. */
const ARMS: Partial<Record<ShapeName, readonly Box[]>> = {
  fence: [[7, 6, 10, 9, 9, 16], [7, 12, 10, 9, 15, 16]],
  wall: [[5, 0, 12, 11, 13, 16]],
  pane: [[7, 0, 9, 9, 16, 16]],
  bars: [[7.4, 1, 9, 8.6, 2.5, 16], [7.4, 13.5, 9, 8.6, 15, 16], [7.2, 0, 11, 8.8, 16, 12.6], [7.2, 0, 14.3, 8.8, 16, 15.9]],
};
/** How much of a full block each is, for its weight, how hard it is to smash, and later what it costs. */
const SHARE: Record<ShapeName, number> = { full: 1, slab: 0.5, stairs: 0.75, half: 0.5, post: 0.4, beam: 0.5, fence: 0.2, wall: 0.4, pane: 0.15, bars: 0.15,
  lying: 1, layer: 0.1, panel: 0.2, tip: 0.3, pole: 0.1, ladder: 0.1, sheet: 0.05, braceLeft: 0.5, braceRight: 0.5, cross: 0.5, stud: 0.5,
  table: 0.2, seat: 0.2, shelf: 0.3, chest: 0.3, bed: 0.3, lantern: 0.1, bracket: 0.4, rod: 0.1 };
export const shareOf = (form: number) => SHARE[SHAPES[shapeOf(form)]!];
/** Shapes that light can't get past. They fill a whole side of their block. */
const STOPS: readonly ShapeName[] = ['full', 'slab', 'stairs', 'half', 'lying', 'braceLeft', 'braceRight', 'cross', 'stud'];
export const stopsLight = (form: number) => STOPS.includes(SHAPES[shapeOf(form)]!);

const SLANTED: readonly ShapeName[] = ['braceLeft', 'braceRight', 'cross'];
/** Things that hang on to whatever is beside, above or below them, and carry nothing but each other. */
const HOLDS_ON: readonly ShapeName[] = ['layer', 'panel', 'tip', 'pole', 'ladder', 'sheet', 'table', 'seat', 'shelf', 'chest', 'bed', 'lantern', 'rod'];
/** The ones fixed to what's behind them. The rest stand on what's below, or hang from what's above if they're upside down. */
const HUNG: readonly ShapeName[] = ['panel', 'ladder', 'shelf', 'rod'];
/** 1 for each form that only holds on. */
export const FITTING = Uint8Array.from({ length: 256 }, (_, form) => Number(isForm(form) && HOLDS_ON.includes(SHAPES[shapeOf(form)]!)));

/** Turns a box a quarter to the left, `way` times. */
const spin = (box: Box, way: number): Box => {
  let [x0, y0, z0, x1, y1, z1] = box;
  for (let i = 0; i < way; i++) [x0, z0, x1, z1] = [z0, 16 - x1, z1, 16 - x0];
  return [x0, y0, z0, x1, y1, z1];
};
const flip = ([x0, y0, z0, x1, y1, z1]: Box): Box => [x0, 16 - y1, z0, x1, 16 - y0, z1];
const place = (boxes: readonly Box[], form: number) => boxes.map((box) => spin(isFlipped(form) ? flip(box) : box, wayOf(form)));

/** What one side of a form can hold on to: how far back from the edge it is, if it can reach out, and where it touches. */
interface Grip { inset: number; reaches: boolean; touches: number }
/** Cut into a 4 by 4 grid, the squares of a side that these boxes line up with, as bits. */
function squares(boxes: readonly Box[], side: number): number {
  const axis = side >> 1;
  const [u, v] = [0, 1, 2].filter((a) => a !== axis) as [number, number];
  let bits = 0;
  for (const box of boxes) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if (box[u]! < i * 4 + 4 && box[u + 3]! > i * 4 && box[v]! < j * 4 + 4 && box[v + 3]! > j * 4) bits |= 1 << (i * 4 + j);
  }
  return bits;
}
const GRIPS: Grip[][] = Array.from({ length: 256 }, (_, form) => {
  if (!isForm(form)) return [];
  const name = SHAPES[shapeOf(form)]!;
  // Slanting timber on the front of a wall is only for show: what matters is the wall.
  const boxes = place(SLANTED.includes(name) ? BASE[name].slice(0, 1) : BASE[name], form);
  // They reach whatever is there, on any side.
  if (FITTING[form]) return SIDE.map((): Grip => ({ inset: 0, reaches: true, touches: 0xffff }));
  return SIDE.map((_step, side): Grip => {
    const axis = side >> 1;
    const back = (box: Box) => (side & 1 ? box[axis]! : 16 - box[axis + 3]!);
    const arms = ARMS[name];
    if (arms && axis !== 1) return { inset: 0, reaches: true, touches: squares(arms.map((box) => spin(box, SIDE_OF_WAY.indexOf(side as 0 | 1 | 4 | 5))), side) };
    const inset = Math.min(...boxes.map(back));
    // Posts stretch up and down, and beams along their length, to meet whatever is there.
    const reaches = (name === 'post' && axis === 1) || (name === 'beam' && inset === 0 && axis !== 1);
    return { inset, reaches, touches: squares(boxes.filter((box) => back(box) === inset), side) };
  });
});

/** True if these two blocks touch, or one reaches out to the other. `side` is the side of `a` that `b` is on. Only then can one hold up the other. */
export function joins(a: number, b: number, side: number): boolean {
  if (a === 0 && b === 0) return true;
  const [mine, theirs] = [GRIPS[a]![side]!, GRIPS[b]![side ^ 1]!];
  return (mine.touches & theirs.touches) !== 0 && (mine.inset + theirs.inset === 0 || mine.reaches || theirs.reaches);
}

/** What boxesAt needs to know about the world. `joinable` is false for air, water, plants and leaves. */
export interface Formed { form(x: number, y: number, z: number): number; joinable(x: number, y: number, z: number): boolean }

const known = new Map<string, readonly Box[]>();
const remember = (key: string, make: () => readonly Box[]): readonly Box[] => {
  let boxes = known.get(key);
  if (!boxes) known.set(key, (boxes = make()));
  return boxes;
};

/**
 * The boxes a block is made of. Posts and beams stretch to meet their neighbours, fences, walls and glass join up with
 * what's beside them, and stairs turn corners.
 */
export function boxesAt(world: Formed, x: number, y: number, z: number, form = world.form(x, y, z)): readonly Box[] {
  if (form === 0) return FULL;
  const name = SHAPES[shapeOf(form)] ?? 'full';
  if (name === 'stairs') return stairsAt(world, x, y, z, form);
  const grips = GRIPS[form]!;
  /** How far to stretch on each side: nothing unless there's something to reach. -1 where there's nothing at all. */
  const gaps = grips.map((grip, side) => {
    if (!grip.reaches) return -1;
    const [dx, dy, dz] = SIDE[side]!;
    if (!world.joinable(x + dx, y + dy, z + dz)) return -1;
    const next = world.form(x + dx, y + dy, z + dz);
    return joins(form, next, side) ? GRIPS[next]![side ^ 1]!.inset : -1;
  });
  if (FITTING[form]) {
    // Stands on, or is fixed to, whatever is there, even if that stops short of its edge.
    const side = HUNG.includes(name) ? SIDE_OF_WAY[(wayOf(form) + 2) & 3]! : isFlipped(form) ? UP : DOWN;
    const by = Math.max(0, gaps[side]!) * (side & 1 ? -1 : 1);
    return remember(`${form},${side},${by}`, () => place(BASE[name], form).map((box) => box.map((v, i) => (i % 3 === side >> 1 ? v + by : v)) as unknown as Box));
  }
  const arms = ARMS[name];
  if (!arms) {
    return remember(`${form},${gaps}`, () => place(BASE[name], form).map((box) => {
      const long: [number, number, number, number, number, number] = [...box];
      gaps.forEach((gap, side) => { if (gap > 0) long[(side >> 1) + (side & 1 ? 0 : 3)]! += side & 1 ? -gap : gap; });
      return long;
    }));
  }
  const above = name === 'wall' && world.joinable(x, y + 1, z);
  return remember(`${name},${gaps},${above}`, () => {
    const joined = SIDE_OF_WAY.map((side) => gaps[side]! >= 0);
    const count = joined.filter(Boolean).length;
    // A straight run has no post in the middle, apart from fences.
    const straight = count === 2 && joined[0] === joined[2];
    const middle = BASE[name][0]!;
    const post = name === 'fence' || !straight || above;
    const boxes: Box[] = post ? [middle] : [];
    joined.forEach((yes, way) => {
      if (!yes) return;
      const gap = Math.max(0, gaps[SIDE_OF_WAY[way]!]!);
      // With no post, whatever would have met it carries on to the middle.
      for (const [x0, y0, z0, x1, y1, z1] of arms) boxes.push(spin([x0, y0, post || z0 > middle[5] ? z0 : 8, x1, above ? 16 : y1, z1 === 16 ? 16 + gap : z1], way));
    });
    return boxes;
  });
}

const LOW: Box = [0, 0, 0, 16, 8, 16];
const turned = (way: number) => (way + 4) & 3;
function stairsAt(world: Formed, x: number, y: number, z: number, form: number): readonly Box[] {
  const way = wayOf(form);
  /** The stairs on one side of here, if they're the same way up. Otherwise -1. */
  const beside = (to: number): number => {
    const [dx, dz] = WAYS[turned(to)]!;
    const next = world.form(x + dx, y, z + dz);
    return shapeOf(next) === SHAPE.stairs && isFlipped(next) === isFlipped(form) ? wayOf(next) : -1;
  };
  let corner = '';
  // Stairs behind that face sideways make an outer corner, and ones in front an inner corner. Not in the middle of a
  // straight flight, though.
  const [back, front] = [beside(way + 2), beside(way)];
  const across = (other: number) => other >= 0 && (other - way) % 2 !== 0;
  if (across(back) && beside(back) !== way) corner = turned(back - way) === 1 ? 'out east' : 'out west';
  else if (across(front) && beside(front + 2) !== way) corner = turned(front - way) === 1 ? 'in west' : 'in east';
  return remember(`stairs ${form} ${corner}`, () => {
    const steps: Box[] = corner === 'out east' ? [[0, 8, 0, 8, 16, 8]] : corner === 'out west' ? [[8, 8, 0, 16, 16, 8]]
      : corner === 'in west' ? [[0, 8, 0, 16, 16, 8], [0, 8, 8, 8, 16, 16]] : corner === 'in east' ? [[0, 8, 0, 16, 16, 8], [8, 8, 8, 16, 16, 16]]
        : [[0, 8, 0, 16, 16, 8]];
    return place([LOW, ...steps], form);
  });
}

/** What a form looks like by itself, such as while it falls. Fences and the like are shown as part of a straight run. */
export function boxesAlone(form: number): readonly Box[] {
  return boxesAt({ form: () => 0, joinable: (x, y, z) => x === 0 && y === 0 && z !== 0 }, 0, 0, 0, form);
}
