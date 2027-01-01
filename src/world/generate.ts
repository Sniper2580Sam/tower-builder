import { BIOMES, SEA, type Biome, type BiomeName } from './biomes';
import { AIR, WATER, block } from './blocks';
import { hash, noise, ramp, randomFrom, rough } from './noise';
import { growTree, TREE_HEIGHT, TREE_REACH } from './trees';

export const CHUNK = 16;
export const HEIGHT = 128;
/** The world runs from -HALF up to HALF in x and z, and sits in an endless sea. */
export const HALF = 1280;

const REGIONS = 6;
const REGION = (HALF * 2) / REGIONS;
const BLEND = 80;
const PATCH = 6;
const HIGHEST = HEIGHT - TREE_HEIGHT - 2;

// Cold in the north (-z), mild in the middle, hot in the south. Each list fills two rows of six regions.
const NORTH: BiomeName[] = ['mountains', 'mountains', 'mountains', 'mountains', 'mountains', 'birchwood', 'birchwood', 'birchwood', 'maple hills', 'maple hills', 'maple hills', 'meadow'];
const MIDDLE: BiomeName[] = ['meadow', 'meadow', 'meadow', 'blossom valley', 'blossom valley', 'blossom valley', 'maple hills', 'maple hills', 'birchwood', 'marsh', 'marsh', 'meadow'];
const SOUTH: BiomeName[] = ['desert', 'desert', 'desert', 'desert', 'bushland', 'bushland', 'bushland', 'bushland', 'marsh', 'marsh', 'blossom valley', 'meadow'];
/** Players start in the middle of the map, always in a meadow. */
const START = 3 * REGIONS + 3;

export interface Region { biome: Biome; x: number; z: number }
export interface Column { height: number; biome: Biome }

export interface Generator {
  /** The middle of each of the 36 biome regions. */
  regions: Region[];
  column(x: number, z: number): Column;
  /** Fills in one 16 by 128 by 16 piece of world. Find a block with blockIndex. */
  chunk(cx: number, cz: number): Uint8Array;
  spawn(): { x: number; y: number; z: number };
  /** A dry, open place to stand near here. */
  landing(x: number, z: number): { x: number; y: number; z: number };
}

/** Where a block sits inside its chunk. x and z are 0 to 15 within the chunk. */
export const blockIndex = (x: number, y: number, z: number) => (y << 8) | (z << 4) | x;

const ids = (names: string[]) => Object.fromEntries(names.map((n) => [n, block(n)])) as Record<string, number>;
const ID = ids(['bedrock', 'stone', 'sand', 'sandstone', 'snow', 'mud', 'gravel', 'red earth']);
const SURFACE = new Map(Object.values(BIOMES).map((b) => [b, { top: block(b.top), under: block(b.under) }]));

export function createGenerator(seed: number): Generator {
  const regions = layOutRegions(seed);

  function column(x: number, z: number): Column {
    // Wobble the borders so regions don't have straight edges.
    const wx = x + noise(seed + 61, x, z, 150) * 70 + noise(seed + 67, x, z, 38) * 14;
    const wz = z + noise(seed + 71, x, z, 150) * 70 + noise(seed + 73, x, z, 38) * 14;
    const gx = Math.floor((wx + HALF) / REGION);
    const gz = Math.floor((wz + HALF) / REGION);

    let nearest = Infinity;
    const close: { region: Region; far: number }[] = [];
    for (let i = gx - 1; i <= gx + 1; i++) {
      for (let j = gz - 1; j <= gz + 1; j++) {
        const region = regions[j * REGIONS + i];
        if (!region || i < 0 || i >= REGIONS) continue;
        const far = Math.sqrt((region.x - wx) ** 2 + (region.z - wz) ** 2);
        nearest = Math.min(nearest, far);
        close.push({ region, far });
      }
    }

    // Blend the height of neighbouring regions, so a marsh doesn't meet a mountain at a wall.
    let total = 0;
    let weights = 0;
    let biome = BIOMES.meadow;
    for (const { region, far } of close) {
      if (far === nearest) biome = region.biome;
      const weight = Math.max(0, 1 - (far - nearest) / BLEND) ** 2;
      if (weight === 0) continue;
      total += region.biome.height(seed, x, z) * weight;
      weights += weight;
    }
    let height = weights > 0 ? total / weights : SEA - 14;

    // Rivers, then the coast.
    const river = ramp(0.045, 0.014, Math.abs(rough(seed + 79, x, z, 620, 2)));
    height += (Math.min(height, SEA - 3.5) - height) * river;
    const edge = Math.max(Math.abs(x), Math.abs(z)) / HALF + noise(seed + 83, x, z, 110) * 0.05;
    height += (SEA - 14 - height) * ramp(0.86, 0.98, edge);
    return { height: Math.round(Math.min(HIGHEST, Math.max(4, height))), biome };
  }

  /** The tree growing in a 6 by 6 patch, if there is one. */
  function treeIn(px: number, pz: number): { x: number; y: number; z: number; biome: Biome; seed: number } | null {
    const roll = hash(seed + 89, px, pz);
    const x = px * PATCH + 1 + (roll & 3);
    const z = pz * PATCH + 1 + ((roll >> 2) & 3);
    const { height, biome } = column(x, z);
    // Palms crowd around water.
    const chance = biome.name === 'desert' && height <= SEA + 3 ? 0.5 : biome.trees;
    if ((roll >>> 8) / 16777216 >= chance || height <= SEA) return null;
    if (surface(biome, x, z, height, steepness(x, z, height)) === ID.stone) return null;
    return { x, y: height, z, biome, seed: hash(seed + 97, px, pz) };
  }

  function steepness(x: number, z: number, height: number): number {
    return Math.max(
      Math.abs(column(x + 1, z).height - height), Math.abs(column(x - 1, z).height - height),
      Math.abs(column(x, z + 1).height - height), Math.abs(column(x, z - 1).height - height),
    );
  }

  function surface(biome: Biome, x: number, z: number, height: number, steep: number): number {
    const look = SURFACE.get(biome);
    if (!look) throw new Error(`No surface for ${biome.name}`);
    if (height < SEA) return biome.name === 'marsh' ? ID.mud! : height < SEA - 6 ? ID.gravel! : ID.sand!;
    if (biome.name === 'mountains') {
      if (steep >= 3) return ID.stone!;
      if (height > 76 + noise(seed + 101, x, z, 30) * 8) return ID.snow!;
    }
    if (biome.name === 'desert' && steep >= 2) return ID.sandstone!;
    if (biome.name === 'bushland' && (steep >= 2 || noise(seed + 103, x, z, 18) > 0.2)) return ID['red earth']!;
    if (height === SEA && biome.name !== 'marsh') return ID.sand!;
    return look.top;
  }

  function chunk(cx: number, cz: number): Uint8Array {
    const data = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    const left = cx * CHUNK;
    const back = cz * CHUNK;

    // One extra column on each side, to know how steep the ground is.
    const wide = CHUNK + 2;
    const columns: Column[] = [];
    for (let z = -1; z <= CHUNK; z++) for (let x = -1; x <= CHUNK; x++) columns.push(column(left + x, back + z));
    const at = (x: number, z: number) => columns[(z + 1) * wide + x + 1]!;

    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const { height, biome } = at(x, z);
        const steep = Math.max(
          Math.abs(at(x + 1, z).height - height), Math.abs(at(x - 1, z).height - height),
          Math.abs(at(x, z + 1).height - height), Math.abs(at(x, z - 1).height - height),
        );
        const top = surface(biome, left + x, back + z, height, steep);
        const under = top === ID.stone || height < SEA ? top : SURFACE.get(biome)!.under;
        const rock = biome.name === 'desert' || biome.name === 'bushland' ? ID.sandstone! : ID.stone!;
        for (let y = 0; y < height; y++) {
          const depth = height - 1 - y;
          data[blockIndex(x, y, z)] =
            y === 0 ? ID.bedrock! : depth === 0 ? top : depth < 4 ? under : depth < 24 ? rock : ID.stone!;
        }
        for (let y = height; y < SEA; y++) data[blockIndex(x, y, z)] = WATER;
      }
    }

    // Trees can lean in from next door, so look a little past the edges. Always in the same order,
    // so two chunks sharing a tree agree on it.
    const first = (edge: number) => Math.floor((edge - TREE_REACH) / PATCH);
    const last = (edge: number) => Math.floor((edge + CHUNK - 1 + TREE_REACH) / PATCH);
    for (let pz = first(back); pz <= last(back); pz++) {
      for (let px = first(left); px <= last(left); px++) {
        const tree = treeIn(px, pz);
        if (!tree) continue;
        for (const b of growTree(tree.biome.tree, randomFrom(tree.seed))) {
          const x = tree.x + b.x - left;
          const z = tree.z + b.z - back;
          if (x < 0 || x >= CHUNK || z < 0 || z >= CHUNK) continue;
          const i = blockIndex(x, tree.y + b.y, z);
          const there = data[i]!;
          if (there === AIR || (b.log && there >= 30 && there < 40)) data[i] = b.id;
        }
      }
    }
    return data;
  }

  function landing(x: number, z: number): { x: number; y: number; z: number } {
    let best: { x: number; y: number; z: number } | null = null;
    for (let ring = 0; ring < 60; ring++) {
      for (let i = 0; i < Math.max(1, ring * 4); i++) {
        // Walk around a square that grows by four blocks each time.
        const side = Math.floor(i / Math.max(1, ring));
        const along = i - side * ring;
        const [dx, dz] = [[along - ring / 2, -ring / 2], [ring / 2, along - ring / 2], [ring / 2 - along, ring / 2], [-ring / 2, ring / 2 - along]][side % 4] as [number, number];
        const tx = Math.round(x + dx * 4);
        const tz = Math.round(z + dz * 4);
        const y = column(tx, tz).height;
        if (y <= SEA || treesNear(tx, tz)) continue;
        best ??= { x: tx + 0.5, y, z: tz + 0.5 };
        if (isFlat(tx, tz, y)) return { x: tx + 0.5, y, z: tz + 0.5 };
      }
    }
    return best ?? { x: x + 0.5, y: Math.max(SEA, column(x, z).height), z: z + 0.5 };
  }

  /** True if there's a level strip ahead, to the north, to take the first few steps on. */
  function isFlat(x: number, z: number, y: number): boolean {
    for (let dz = -9; dz <= 2; dz++) for (let dx = -1; dx <= 1; dx++) if (column(x + dx, z + dz).height !== y) return false;
    return true;
  }

  function treesNear(x: number, z: number): boolean {
    const clear = TREE_REACH + 2;
    for (let px = Math.floor((x - clear) / PATCH); px <= Math.floor((x + clear) / PATCH); px++) {
      for (let pz = Math.floor((z - clear - 6) / PATCH); pz <= Math.floor((z + clear) / PATCH); pz++) if (treeIn(px, pz)) return true;
    }
    return false;
  }

  const start = regions[START]!;
  return { regions, column, chunk, landing, spawn: () => landing(Math.round(start.x), Math.round(start.z)) };
}

function layOutRegions(seed: number): Region[] {
  const random = randomFrom(seed + 107);
  const shuffle = (list: BiomeName[]) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  const names = [...shuffle(NORTH), ...shuffle(MIDDLE), ...shuffle(SOUTH)];
  // Swap a meadow from the middle rows into the starting region.
  const meadow = names.indexOf('meadow', NORTH.length);
  [names[START], names[meadow]] = [names[meadow]!, names[START]!];

  return names.map((name, i) => ({
    biome: BIOMES[name],
    x: -HALF + ((i % REGIONS) + 0.5 + (random() - 0.5) * 0.5) * REGION,
    z: -HALF + (Math.floor(i / REGIONS) + 0.5 + (random() - 0.5) * 0.5) * REGION,
  }));
}
