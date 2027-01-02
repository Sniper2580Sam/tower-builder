// The plain data behind a concept build: which block is in each place, what shape it is and which way it faces.
// Nothing here touches the page or the graphics, so the game can use it later.

/** Ways to face: 0 south (+z), 1 east (+x), 2 north (-z), 3 west (-x). Turning a build by one adds one. */
export type Way = 0 | 1 | 2 | 3;
export const WAYS = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
export const turn = (way: number, by: number) => ((((way + by) % 4) + 4) % 4) as Way;

/**
 * Shapes that fit inside one block. Stairs, panels and lamps face outwards, towards their `way`: a stair's low side is
 * in front. Logs lie along their way, or stand up as a plain cube.
 */
export type Shape =
  | 'cube' | 'slab' | 'slabTop' | 'stairs' | 'stairsTop' | 'lying' | 'layer' | 'path'
  | 'fence' | 'wall' | 'pane' | 'post' | 'stake' | 'tip' | 'pole' | 'finial'
  | 'panel' | 'door' | 'ladder' | 'brace' | 'lamp' | 'hanging' | 'torch' | 'cloth' | 'flag' | 'plant' | 'beam' | 'sill' | 'table' | 'pyramid' | 'small' | 'rod'
  /** Furniture. Most carry a second block, such as "oakPlank+red" for a bed with a red blanket. */
  | 'bedHead' | 'bedFoot' | 'chair' | 'throne' | 'bench' | 'shelf' | 'chest' | 'rug' | 'candle' | 'desk' | 'keg' | 'armour' | 'arms' | 'stool' | 'pot'
  /** Half-depth walls, set back from their front. The last four carry a second block in front: "plaster+timber". */
  /** Fixed to a wall behind them: a candle on an arm, a wall lantern and a box of flowers. `sail` joins the spar beside it. */
  | 'branch' | 'sconce' | 'box' | 'cauldron' | 'sail'
  | 'half' | 'shutter' | 'braceLeft' | 'braceRight' | 'cross' | 'stud';

/** `braced` blocks have iron inside, which makes them reach as far as iron does. They look the same. */
export interface Kind { block: string; shape: Shape; way: Way; braced?: boolean }

/** A build: blocks at whole-number places. y 0 is the first layer above the ground. */
export class Build {
  readonly cells = new Map<number, Kind>();
  /** The height of natural ground at each place, if this stands on real land. Everything below it is solid. */
  land?: (x: number, z: number) => number;
  /** Places that were cleared on purpose, such as a cellar, if anyone needs to know. */
  cut?: Set<number>;

  static key(x: number, y: number, z: number): number { return ((x + 512) * 1024 + (z + 512)) * 256 + (y + 64); }
  static place(key: number): [number, number, number] {
    const y = (key % 256) - 64;
    const flat = Math.floor(key / 256);
    return [Math.floor(flat / 1024) - 512, y, (flat % 1024) - 512];
  }

  get(x: number, y: number, z: number): Kind | undefined { return this.cells.get(Build.key(x, y, z)); }
  has(x: number, y: number, z: number): boolean { return this.cells.has(Build.key(x, y, z)); }
  put(x: number, y: number, z: number, block: string, shape: Shape = 'cube', way: number = 0): this {
    const key = Build.key(Math.round(x), Math.round(y), Math.round(z));
    this.cells.set(key, { block, shape, way: turn(way, 0) });
    this.cut?.delete(key);
    return this;
  }
  /** Only where there's nothing yet. */
  add(x: number, y: number, z: number, block: string, shape: Shape = 'cube', way: number = 0): this {
    return this.has(x, y, z) ? this : this.put(x, y, z, block, shape, way);
  }
  /** Puts iron straps on a block, if there is one, so it reaches as far as iron. */
  strap(x: number, y: number, z: number): this { const key = Build.key(x, y, z); const kind = this.cells.get(key); if (kind) this.cells.set(key, { ...kind, braced: true }); return this; }
  clear(x: number, y: number, z: number): this { const key = Build.key(x, y, z); this.cells.delete(key); this.cut?.add(key); return this; }

  box([x0, y0, z0]: Spot, [x1, y1, z1]: Spot, block: string | ((x: number, y: number, z: number) => string | null)): this {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
      const what = typeof block === 'string' ? block : block(x, y, z);
      if (what) this.put(x, y, z, what);
    }
    return this;
  }
  hollow([x0, y0, z0]: Spot, [x1, y1, z1]: Spot): this {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.clear(x, y, z);
    return this;
  }

  /** Copies another build in, turned by quarter turns about its own middle line. `over` false keeps what's here. */
  join(other: Build, x: number, y: number, z: number, by = 0, over = true): this {
    for (const [key, kind] of other.cells) {
      let [ox, oy, oz] = Build.place(key);
      for (let i = 0; i < turn(by, 0); i++) [ox, oz] = [oz, -ox];
      if (kind.block === 'air') { if (over) this.clear(x + ox, y + oy, z + oz); continue; }
      // A window sill is only trim, so it never knocks out something that's already there.
      if ((!over || kind.shape === 'sill') && this.has(x + ox, y + oy, z + oz)) continue;
      this.put(x + ox, y + oy, z + oz, kind.block, kind.shape, kind.way + by);
      if (kind.braced) this.strap(x + ox, y + oy, z + oz);
    }
    return this;
  }

  bounds() {
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (const key of this.cells.keys()) Build.place(key).forEach((v, i) => { low[i] = Math.min(low[i]!, v); high[i] = Math.max(high[i]!, v); });
    return { low: low as Spot, high: high as Spot };
  }
}
export type Spot = [number, number, number];
/** Where to look at something from. */
export interface Shot { /** Where to look, in blocks. */ at: [number, number, number]; /** Degrees round from the south, and up from level. */ turn: number; up: number; far: number; wide?: number }

/** The same place always gives the same number from 0 to 1. */
export function chance(x: number, y: number, z: number, salt = 0): number {
  let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274, 2147483647 - 16) ^ Math.imul(z + 9187, 374761393) ^ Math.imul(salt + 77, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Smooth random patches about `size` blocks across, from 0 to 1. */
export function patchy(x: number, y: number, z: number, size: number, salt = 0): number {
  const [fx, fy, fz] = [x / size, y / size, z / size];
  const [ix, iy, iz] = [Math.floor(fx), Math.floor(fy), Math.floor(fz)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [tx, ty, tz] = [ease(fx - ix), ease(fy - iy), ease(fz - iz)];
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = [i & 1, (i >> 1) & 1, i >> 2];
    sum += chance(ix + a, iy + b, iz + c, salt) * (a ? tx : 1 - tx) * (b ? ty : 1 - ty) * (c ? tz : 1 - tz);
  }
  return sum;
}
