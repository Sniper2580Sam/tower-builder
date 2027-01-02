import { Build, type Kind, type Shape, turn, WAYS } from './grid';

/** A box inside one block, in sixteenths: from x, y, z to x, y, z. */
export type Box = readonly [number, number, number, number, number, number];

/** A diagonal timber across the front of a half-depth wall, in small steps. */
const slant = (way: number): Box[] => Array.from({ length: 8 }, (_, i): Box => { const x = way > 0 ? i * 2 : 14 - i * 2; return [Math.max(0, x - 2), i * 2, 9, Math.min(16, x + 4), i * 2 + 2, 12.5]; });
const FULL: Box[] = [[0, 0, 0, 16, 16, 16]];
/** Each shape facing south. Shapes that join their neighbours are worked out in boxesAt. */
const PLAIN: Partial<Record<Shape, Box[]>> = {
  cube: FULL, lying: FULL, plant: FULL,
  slab: [[0, 0, 0, 16, 8, 16]], slabTop: [[0, 8, 0, 16, 16, 16]],
  layer: [[0, 0, 0, 16, 3, 16]], path: [[0, 0, 0, 16, 15, 16]],
  post: [[3, 0, 3, 13, 16, 13]], pole: [[6.5, 0, 6.5, 9.5, 16, 9.5]],
  stake: [[1, 0, 1, 15, 16, 15]], tip: [[1, 0, 1, 15, 4, 15], [3, 4, 3, 13, 8, 13], [5, 8, 5, 11, 12, 11], [7, 12, 7, 9, 15, 9]],
  pyramid: [[0, 0, 0, 16, 4, 16], [2, 4, 2, 14, 8, 14], [4, 8, 4, 12, 12, 12], [6, 12, 6, 10, 16, 10]],
  finial: [[5, 0, 5, 11, 3, 11], [7, 3, 7, 9, 16, 9], [6, 7, 6, 10, 11, 10]],
  panel: [[0, 0, 0, 16, 16, 3]], door: [[0, 0, 0, 16, 16, 3]],
  ladder: [[2, 0, 0, 4, 16, 2], [12, 0, 0, 14, 16, 2], [4, 2, 0, 12, 4, 1.5], [4, 6, 0, 12, 8, 1.5], [4, 10, 0, 12, 12, 1.5], [4, 14, 0, 12, 16, 1.5]],
  // Holds up something that sticks out to the front: thick at the top, tapering back to the wall.
  brace: [[4, 12, 0, 12, 16, 16], [4, 8, 0, 12, 12, 12], [4, 4, 0, 12, 8, 8], [4, 0, 0, 12, 4, 4]],
  lamp: [[5, 0, 5, 11, 7, 11], [4, 7, 4, 12, 8.5, 12], [6, 8.5, 6, 10, 10, 10]],
  hanging: [[5, 3, 5, 11, 10, 11], [4, 10, 4, 12, 11.5, 12], [7, 11.5, 7, 9, 16, 9]],
  torch: [[7, 0, 7, 9, 10, 9], [6.5, 10, 6.5, 9.5, 13, 9.5]],
  cloth: [[1, 0, 0, 15, 16, 1.2]], flag: [[7.4, 0, 0, 8.6, 16, 16]],
  beam: [[4, 4, 0, 12, 12, 16]], rod: [[5, 5, 0, 11, 11, 16]], sill: [[0, 0, 0, 16, 5, 6]],
  table: [[0, 13, 0, 16, 16, 16], [1, 0, 1, 4, 13, 4], [12, 0, 1, 15, 13, 4], [1, 0, 12, 4, 13, 15], [12, 0, 12, 15, 13, 15]],
  small: [[3, 0, 3, 13, 10, 13]],
  // Beds lie with the pillow at the back. The first box of each is the frame, and the rest the second block.
  bedHead: [[0, 2, 0, 16, 5, 16], [1, 5, 2, 15, 8, 16], [2, 8, 2, 14, 10, 7], [0, 0, 0, 2, 2, 2], [14, 0, 0, 16, 2, 2]], bedFoot: [[0, 2, 0, 16, 5, 16], [0.5, 5, 0, 15.5, 8.5, 15], [0, 0, 14, 2, 2, 16], [14, 0, 14, 16, 2, 16]],
  chair: [[3, 7, 3, 13, 9, 13], [3, 0, 3, 5, 7, 5], [11, 0, 3, 13, 7, 5], [3, 0, 11, 5, 7, 13], [11, 0, 11, 13, 7, 13], [3, 9, 3, 13, 16, 5]],
  throne: [[1, 0, 1, 15, 8, 15], [2, 8, 3, 14, 9, 15], [1, 8, 1, 15, 16, 3], [1, 9, 3, 3, 13, 14], [13, 9, 3, 15, 13, 14]],
  bench: [[0, 6, 4, 16, 8.5, 12], [1, 0, 5, 3, 6, 11], [13, 0, 5, 15, 6, 11]], stool: [[4, 6, 4, 12, 8, 12], [5, 0, 5, 7, 6, 7], [9, 0, 9, 11, 6, 11], [9, 0, 5, 11, 6, 7], [5, 0, 9, 7, 6, 11]],
  shelf: [[0, 0, 0, 16, 16, 1], [0, 0, 0, 1, 16, 7], [15, 0, 0, 16, 16, 7], [0, 0, 0, 16, 1, 7], [0, 7.5, 0, 16, 8.5, 7], [0, 15, 0, 16, 16, 7], [1, 1, 1, 15, 6, 5], [1, 8.5, 1, 15, 14, 5]],
  chest: [[1, 0, 3, 15, 10, 13], [0.8, 6.2, 2.6, 15.2, 7, 13.4], [7, 4, 12.5, 9, 7.5, 14]], rug: [[0, 0, 0, 16, 0.8, 16]], candle: [[7, 0, 7, 9, 5, 9], [7.3, 5, 7.3, 8.7, 7.5, 8.7]],
  desk: [[0, 13.6, 0, 16, 15.6, 16], [1, 0, 1, 3, 13.6, 15], [13, 0, 1, 15, 13.6, 15], [2, 15.6, 3, 13, 16, 12]], keg: [[2, 3, 0, 14, 15, 16], [1, 0, 2, 15, 3, 5], [1, 0, 11, 15, 3, 14]],
  armour: [[6, 0, 6, 10, 12, 10], [3, 0, 7, 13, 1.5, 9], [4, 7, 5.5, 12, 15, 10.5], [5.5, 15, 5.5, 10.5, 16, 10.5]], arms: [[0, 1, 0, 16, 15, 1.5], [2, 3, 1.5, 3.2, 14, 3], [6, 3, 1.5, 7.2, 14, 3], [9, 4, 1.5, 15, 12, 3]], pot: [[4, 0, 4, 12, 7, 12], [5, 7, 5, 11, 8, 11]],
  branch: [[7.2, 3, 0, 8.8, 5, 11], [6, 5, 8, 10, 7, 12], [7.2, 7, 9.2, 8.8, 12, 10.8], [7.5, 12, 9.5, 8.5, 14, 10.5]],
  sconce: [[7, 3, 0, 9, 5, 6], [5.5, 5, 3, 10.5, 7, 8], [6.8, 7, 4.3, 9.2, 12, 6.7]],
  box: [[1, 8, 0, 15, 16, 8]], cauldron: [[4, 2, 4, 12, 9, 12], [5, 9, 5, 11, 10, 11], [7.4, 10, 7.4, 8.6, 16, 8.6]], sail: [[0, 0, 7.2, 16, 16, 8.4]],
  half: [[0, 0, 0, 16, 16, 9]], shutter: [[0, 0, 0, 16, 16, 9], [1, 0, 9, 15, 16, 11]], stud: [[0, 0, 0, 16, 16, 9], [5, 0, 9, 11, 16, 13]],
  braceLeft: [[0, 0, 0, 16, 16, 9], ...slant(1)], braceRight: [[0, 0, 0, 16, 16, 9], ...slant(-1)], cross: [[0, 0, 0, 16, 16, 9], ...slant(1), ...slant(-1)],
};

const LOW: Box = [0, 0, 0, 16, 8, 16];
const HIGH: Box = [0, 8, 0, 16, 16, 16];

const spin = ([x0, y0, z0, x1, y1, z1]: Box, way: number): Box => {
  let box: Box = [x0, y0, z0, x1, y1, z1];
  for (let i = 0; i < way; i++) {
    const [a, b, c, d, e, f] = box;
    box = [c, b, 16 - d, f, e, 16 - a];
  }
  return box;
};

const cache = new Map<string, Box[]>();
const remember = (name: string, make: () => Box[]): Box[] => {
  let boxes = cache.get(name);
  if (!boxes) cache.set(name, (boxes = make()));
  return boxes;
};

const isStairs = (kind: Kind | undefined, shape: Shape) => kind?.shape === shape;
const SOLID = new Set<Shape>(['cube', 'lying', 'path']);
/** Glass and bars reach across to any of these. */
const FRAMES = new Set<Shape>(['stairs', 'stairsTop', 'half', 'shutter', 'stud', 'braceLeft', 'braceRight', 'cross']);
/** True if this fills its whole block. */
export const isFull = (kind: Kind | undefined) => !!kind && SOLID.has(kind.shape);

/** Hung on whatever is behind: moved back until it touches. */
const HUNG = new Set<Shape>(['cloth', 'arms', 'shelf']);
/** Fixed to whatever is behind, by a part that reaches back to it. */
const FIXED = new Set<Shape>(['sill', 'brace', 'flag', 'branch', 'sconce', 'box', 'rod', 'beam']);
/** Reaches forwards too. */
const THROUGH = new Set<Shape>(['rod', 'beam']);
/** Stands on whatever is below: moved down until it touches. */
const STANDS = new Set<Shape>(['candle', 'pot', 'small', 'lamp', 'finial', 'stool', 'chest']);
/** Stretches down to whatever is below, and up to whatever is above. */
const TALL = new Set<Shape>(['post', 'pole']);
/** Hangs from whatever is above, by a chain that reaches up to it. */
const CHAINED = new Set<Shape>(['hanging', 'cauldron']);

const overlaps = (a: Box, b: Box, i: number) => Math.min(a[i + 3]!, b[i + 3]!) - Math.max(a[i]!, b[i]!) > 0.05;
/**
 * The boxes that make up the block here. Stairs turn corners, fences, walls and panes reach for what's beside them,
 * and things that hang, stand or are fixed to something reach it even if it doesn't fill its block.
 */
export function boxesAt(build: Pick<Build, 'get'>, x: number, y: number, z: number, kind: Kind, depth = 0): Box[] {
  const { shape, way } = kind;
  const plain = PLAIN[shape];
  if (plain && depth < 5 && (HUNG.has(shape) || FIXED.has(shape) || STANDS.has(shape) || TALL.has(shape) || CHAINED.has(shape) || shape === 'sail' || shape === 'bedHead' || shape === 'bedFoot')) {
    /** How far short of its edge the neighbour on one side stops, going by the parts of it that line up with this. */
    const gap = (dx: number, dy: number, dz: number): number => {
      const next = build.get(x + dx, y + dy, z + dz);
      if (!next || next.shape === 'plant') return 0;
      const mine = plain.map((box) => spin(box, way));
      const axis = dx ? 0 : dy ? 1 : 2;
      const towards = dx + dy + dz > 0;
      const lined = boxesAt(build, x + dx, y + dy, z + dz, next, depth + 1).filter((box) => mine.some((m) => [0, 1, 2].every((i) => i === axis || overlaps(m, box, i))));
      if (!lined.length) return 0;
      return Math.max(0, towards ? Math.min(...lined.map((box) => box[axis]!)) : 16 - Math.max(...lined.map((box) => box[axis + 3]!)));
    };
    const [fx, fz] = WAYS[way]!;
    const back = HUNG.has(shape) || FIXED.has(shape) ? gap(-fx, 0, -fz) : 0;
    const front = THROUGH.has(shape) ? gap(fx, 0, fz) : 0;
    const down = STANDS.has(shape) || TALL.has(shape) ? gap(0, -1, 0) : 0;
    const up = TALL.has(shape) || CHAINED.has(shape) ? gap(0, 1, 0) : 0;
    const spars = shape === 'sail' ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => { const [sx, sz] = WAYS[turn(way, 1)]!; const k = build.get(x + sx * u!, y + v!, z + sz * u!)?.shape; return k === 'pole' || k === 'rod' ? 7 : 0; }) : [];
    const upper = shape.startsWith('bed') && !!build.get(x, y - 1, z)?.shape.startsWith('bed');
    if (!back && !front && !down && !up && !spars.some(Boolean) && !upper) return remember(`${shape}${way}`, () => plain.map((box) => spin(box, way)));
    return remember([shape, way, back, front, down, up, ...spars, upper].join(), () => {
      const boxes = plain.map(([x0, y0, z0, x1, y1, z1]): Box => {
        if (HUNG.has(shape)) return [x0, y0, z0 - back, x1, y1, z1 - back];
        if (STANDS.has(shape)) return [x0, y0 - down, z0, x1, y1 - down, z1];
        if (shape === 'sail') return [x0 - spars[1]!, y0 - spars[3]!, z0, x1 + spars[0]!, y1 + spars[2]!, z1];
        return [x0, y0 === 0 ? -down : y0, z0 === 0 ? -back : z0, x1, y1 === 16 ? 16 + up : y1, z1 === 16 ? 16 + front : z1];
      });
      // The top half of a bunk bed stands on legs.
      if (upper) for (const px of [0, 14]) boxes.push(shape === 'bedHead' ? [px, -14, 0, px + 2, 9, 2] : [px, -14, 14, px + 2, 9, 16]);
      return boxes.map((box) => spin(box, way));
    });
  }
  const beside = (to: number, up = 0) => { const [dx, dz] = WAYS[turn(to, 0)]!; return build.get(x + dx, y + up, z + dz); };

  if (shape === 'stairs' || shape === 'stairsTop') {
    const same = (k: Kind | undefined) => isStairs(k, shape);
    const across = (k: Kind | undefined) => same(k) && (k!.way - way) % 2 !== 0;
    // The high side is at the back. A stair behind that's turned makes an outer corner, and one in front an inner corner.
    let corner = '';
    const back = beside(way + 2);
    const front = beside(way);
    if (across(back)) {
      const side = back!.way;
      const next = beside(side);
      if (!(same(next) && next!.way === way)) corner = turn(side - way, 0) === 1 ? 'outEast' : 'outWest';
    }
    if (!corner && across(front)) {
      const side = front!.way;
      const next = beside(side + 2);
      if (!(same(next) && next!.way === way)) corner = turn(side - way, 0) === 1 ? 'inWest' : 'inEast';
    }
    return remember(`${shape}${way}${corner}`, () => {
      const [y0, y1] = shape === 'stairs' ? [8, 16] : [0, 8];
      const base = shape === 'stairs' ? LOW : HIGH;
      const steps: Box[] = corner === 'outEast' ? [[0, y0, 0, 8, y1, 8]] : corner === 'outWest' ? [[8, y0, 0, 16, y1, 8]]
        : corner === 'inWest' ? [[0, y0, 0, 16, y1, 8], [0, y0, 8, 8, y1, 16]] : corner === 'inEast' ? [[0, y0, 0, 16, y1, 8], [8, y0, 8, 16, y1, 16]]
          : [[0, y0, 0, 16, y1, 8]];
      return [base, ...steps].map((box) => spin(box, way));
    });
  }
  if (shape === 'fence' || shape === 'wall' || shape === 'pane') {
    const joins = [0, 1, 2, 3].map((to) => { const k = beside(to); return !!k && (k.shape === shape || isFull(k) || (shape === 'pane' && FRAMES.has(k.shape))); });
    const above = build.get(x, y + 1, z);
    return remember(`${shape}${joins.map(Number).join('')}${above ? 1 : 0}`, () => {
      const count = joins.filter(Boolean).length;
      const straight = count === 2 && joins[0] === joins[2];
      const boxes: Box[] = [];
      if (shape === 'fence') boxes.push([6, 0, 6, 10, 16, 10]);
      if (shape === 'wall' && (!straight || above)) boxes.push([4, 0, 4, 12, 16, 12]);
      if (shape === 'pane' && !straight) boxes.push([7, 0, 7, 9, 16, 9]);
      joins.forEach((joined, to) => {
        if (!joined) return;
        if (shape === 'fence') boxes.push(spin([7, 6, 10, 9, 9, 16], to), spin([7, 12, 10, 9, 15, 16], to));
        if (shape === 'wall') boxes.push(spin([5, 0, straight && !above ? 8 : 12, 11, above ? 16 : 13, 16], to));
        if (shape === 'pane') boxes.push(spin([7, 0, straight ? 8 : 9, 9, 16, 16], to));
      });
      return boxes;
    });
  }
  return remember(`${shape}${way}`, () => (plain ?? FULL).map((box) => spin(box, way)));
}
