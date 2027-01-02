import { BIOMES, type Biome, type BiomeName, SEA } from './biomes';
import { BLOCK } from './blocks';
import { blockIndex, HALF, HEIGHT } from './generate';
import { stored } from './kit/convert';
import { Build } from './kit/grid';
import { landmark, LANDMARKS } from './kit/landmarks';
import { type Cell, settle } from './kit/settle';
import { steady } from './kit/stands';
import { hash } from './noise';

// Places the world makes by itself: small landmarks, for now. Following "Small landmarks" in DESIGN.md, the map is split
// into squares, and the seed decides which of them get one, which kind, and where. Each stands on the real land, which
// is shaped a little to suit it and eases back at its edges.

/** One landmark or none in each square of this many blocks, and how many squares in four get one. */
const SQUARE = 256;
const SHARE = 3;
/** No place reaches further than this from its middle, so none can cross into the next square. */
const MOST = 38;
/** How far they keep from where players start, and from the edge of the world. */
const FROM_START = 90;
const FROM_EDGE = 60;
/** How many spots to try in a square before leaving it wild. */
const TRIES = 12;
/** The most the land can rise and fall across a place, unless it suits rougher ground. */
const LEVEL = 7;
const ROUGHER: Record<string, number> = { beacon: 16, archway: 11, lodge: 9, treehouse: 9 };
/** How much more often a biome's own landmark turns up than each of the others. */
const OWN = 3;

export interface Wild { height: number; biome: Biome }
/** A place that hasn't been made yet: what it is and where its middle is. `base` is the height its plan counts from, and `way` is how many quarter turns it's turned. */
export interface Place { kind: string; name: string; seed: number; x: number; z: number; base: number; way: number; biome: BiomeName; /** The ground it covers: from x, z to x, z. */ reach: readonly [number, number, number, number] }
/** A finished place. Each list covers its reach, one row of x after another. Plain arrays, so it can be made in the background. */
export interface Made {
  reach: Place['reach'];
  /** The height of the land, and of any water on it, or 0. */
  ground: Int16Array;
  water: Int16Array;
  /** 1 where trees can't grow, and 2 where nothing can. */
  bare: Uint8Array;
  /** Every block of it, by chunk. `at` is from blockIndex. Air is there on purpose: something was dug out. */
  chunks: Map<number, { at: Uint16Array; block: Uint8Array; form: Uint8Array }>;
}

const chunkKey = (cx: number, cz: number) => (cx + 4096) * 8192 + cz + 4096;
const BIOME_NAME = new Map(Object.entries(BIOMES).map(([name, biome]) => [biome as Biome, name as BiomeName]));
/** Turns a place on a plan by quarter turns, as Build.join does. */
const turned = (x: number, z: number, way: number): [number, number] => (way === 1 ? [z, -x] : way === 2 ? [-x, -z] : way === 3 ? [-z, x] : [x, z]);
const middleOf = (list: number[]): number => list.sort((a, b) => a - b)[list.length >> 1]!;

/** Makes a place. The same one always comes out the same. `wild` is the land as it would be without it. */
export function makePlace({ kind, seed, x: px, z: pz, base, way, biome, reach }: Place, wild: (x: number, z: number) => Wild): Made {
  const { build, site, open } = landmark(kind, seed, biome, (x, z) => { const [wx, wz] = turned(x, z, way); return wild(px + wx, pz + wz).height - base; });
  // Hides iron straps wherever something reaches out too far.
  steady(build);
  const [x0, z0, x1, z1] = reach;
  const wide = x1 - x0 + 1;
  const size = wide * (z1 - z0 + 1);
  const made: Made = { reach, ground: new Int16Array(size), water: new Int16Array(size), bare: new Uint8Array(size), chunks: new Map() };
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const [lx, lz] = turned(x - px, z - pz, (4 - way) & 3);
    const at = (z - z0) * wide + x - x0;
    const ground = site.ground(lx, lz);
    made.ground[at] = base + ground;
    if (ground < site.sea && site.wet(lx, lz)) made.water[at] = base + site.sea;
    made.bare[at] = open(lx, lz) ? 0 : 1;
  }
  const list: Cell[] = [];
  const put = (key: number, block: number, form: number) => {
    const [lx, ly, lz] = Build.place(key);
    const [dx, dz] = turned(lx, lz, way);
    const [x, y, z] = [px + dx, base + ly, pz + dz];
    if (x < x0 || z < z0 || x > x1 || z > z1 || y < 1 || y >= HEIGHT) return;
    const at = (z - z0) * wide + x - x0;
    const up = y - made.ground[at]!;
    if (!block && up >= 0) return;
    if (up >= -1 && up < 3) made.bare[at] = 2;
    list.push({ x, y, z, block, form });
  };
  for (const key of build.cut ?? []) if (!build.cells.has(key)) put(key, BLOCK.air, 0);
  for (const [key, kindOf] of build.cells) {
    const found = kindOf.block === 'air' ? null : stored(kindOf, way);
    if (found) put(key, found.block, found.form);
  }
  const byChunk = new Map<number, Cell[]>();
  for (const cell of settle(list, (x, z) => (x < x0 || z < z0 || x > x1 || z > z1 ? 0 : made.ground[(z - z0) * wide + x - x0]!))) {
    const chunk = chunkKey(cell.x >> 4, cell.z >> 4);
    const some = byChunk.get(chunk);
    if (some) some.push(cell);
    else byChunk.set(chunk, [cell]);
  }
  for (const [chunk, some] of byChunk) made.chunks.set(chunk, {
    at: Uint16Array.from(some, ({ x, y, z }) => blockIndex(x & 15, y, z & 15)), block: Uint8Array.from(some, ({ block }) => block), form: Uint8Array.from(some, ({ form }) => form),
  });
  return made;
}

/** The world's places. `start` is where players begin. */
export function createPlaces(seed: number, wild: (x: number, z: number) => Wild, start: { x: number; z: number }) {
  const squares = new Map<number, Place | null>();
  const finished = new Map<Place, Made>();

  /** Where a place of this kind would stand here, or null if the land doesn't suit it. */
  function fit(kind: string, x: number, z: number, own: number): Place | null {
    const plan = LANDMARKS[kind]!;
    const middle = wild(x, z);
    if (plan.home && BIOMES[plan.home] !== middle.biome) return null;
    const land = plan.land(own);
    const [x0, z0, x1, z1] = plan.reach;
    /** The real height at a place on the plan. */
    const real = (lx: number, lz: number, way: number) => { const [dx, dz] = turned(lx, lz, way); return wild(x + dx, z + dz); };
    let way = hash(seed + 433, x, z) & 3;
    let base: number;
    if (plan.sea !== undefined) {
      // On a shore: the sea on one side and land on the other.
      base = SEA - plan.sea;
      const shore = [0, 1, 2, 3].map((i) => (way + i) & 3).find((w) => [-18, 0, 18].every((lx) => real(lx, z1, w).height < SEA - 2 && real(lx, z0, w).height > SEA) && Math.abs(real(0, -8, w).height - base) < LEVEL);
      if (shore === undefined) return null;
      way = shore;
    } else {
      const [edgeReal, edgeOwn]: [number[], number[]] = [[], []];
      let [low, high] = [Infinity, -Infinity];
      for (let lx = x0; lx <= x1; lx += 6) for (let lz = z0; lz <= z1; lz += 6) {
        const { height } = real(lx, lz, way);
        [low, high] = [Math.min(low, height), Math.max(high, height)];
        if (height <= SEA || high - low > (ROUGHER[kind] ?? LEVEL)) return null;
        if (lx === x0 || lz === z0 || lx + 6 > x1 || lz + 6 > z1) { edgeReal.push(height); edgeOwn.push(land(lx, lz)); }
      }
      base = middleOf(edgeReal) - Math.round(middleOf(edgeOwn));
      if (base + land(0, 0) < SEA + 1) return null;
    }
    if (base > HEIGHT - 42) return null;
    const corners = [turned(x0, z0, way), turned(x1, z1, way)] as const;
    const reach = [x + Math.min(corners[0][0], corners[1][0]), z + Math.min(corners[0][1], corners[1][1]), x + Math.max(corners[0][0], corners[1][0]), z + Math.max(corners[0][1], corners[1][1])] as const;
    return { kind, name: plan.name, seed: own, x, z, base, way, biome: BIOME_NAME.get(middle.biome)!, reach };
  }

  function choose(sx: number, sz: number): Place | null {
    if ((hash(seed + 421, sx, sz) & 3) >= SHARE) return null;
    for (let i = 0; i < TRIES; i++) {
      const roll = hash(seed + 431 + i * 17, sx, sz);
      const room = SQUARE - MOST * 2;
      const [x, z] = [sx * SQUARE + MOST + ((roll >>> 4) % room), sz * SQUARE + MOST + ((roll >>> 17) % room)];
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF - FROM_EDGE || Math.hypot(x - start.x, z - start.z) < FROM_START) continue;
      const { biome } = wild(x, z);
      const kinds = Object.entries(LANDMARKS).flatMap(([kind, { home }]) => (!home ? [kind] : BIOMES[home] === biome ? new Array<string>(OWN).fill(kind) : []));
      const place = fit(kinds[(roll & 0xffff) % kinds.length]!, x, z, (hash(seed + 439, sx, sz) % 100_000) + 1);
      if (place) return place;
    }
    return null;
  }

  function inSquare(sx: number, sz: number): Place | null {
    const key = chunkKey(sx, sz);
    let place = squares.get(key);
    if (place === undefined) squares.set(key, (place = choose(sx, sz)));
    return place;
  }

  return {
    /** The place whose ground covers this spot, if there is one. */
    at(x: number, z: number): Place | null {
      const place = inSquare(Math.floor(x / SQUARE), Math.floor(z / SQUARE));
      return place && x >= place.reach[0] && z >= place.reach[1] && x <= place.reach[2] && z <= place.reach[3] ? place : null;
    },
    /** The place in the same square as this spot, wherever it is. */
    inSquareOf: (x: number, z: number) => inSquare(Math.floor(x / SQUARE), Math.floor(z / SQUARE)),
    /** Every place within about this far of a spot. */
    near(x: number, z: number, far: number): Place[] {
      const found: Place[] = [];
      for (let sx = Math.floor((x - far) / SQUARE); sx <= Math.floor((x + far) / SQUARE); sx++) for (let sz = Math.floor((z - far) / SQUARE); sz <= Math.floor((z + far) / SQUARE); sz++) {
        const place = inSquare(sx, sz);
        if (place && Math.max(Math.abs(place.x - x), Math.abs(place.z - z)) <= far + MOST) found.push(place);
      }
      return found;
    },
    /** A finished place. Making one takes a moment, so it's kept. */
    made(place: Place): Made {
      let made = finished.get(place);
      if (!made) finished.set(place, (made = makePlace(place, wild)));
      return made;
    },
    /** True if it's been made already. */
    isMade: (place: Place) => finished.has(place),
    /** Hands over a place that was made in the background. */
    take(place: Place, made: Made): void { if (!finished.has(place)) finished.set(place, made); },
  };
}
export type Places = ReturnType<typeof createPlaces>;
/** The blocks of a place in one chunk, if there are any. */
export const inChunk = (made: Made, cx: number, cz: number) => made.chunks.get(chunkKey(cx, cz));
