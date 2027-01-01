import { BLOCK } from './blocks';
import { noise, ramp, rough } from './noise';
import type { Tree } from './trees';

/** Water fills everything below this height. */
export const SEA = 48;

/** Thicker than the world is high. */
const ALL_THE_WAY = 999;

/** How likely each 5 by 5 patch of ground is to grow this tree. */
export interface Grove { tree: Tree; chance: number }

export interface Biome {
  name: string;
  /** Height of the land, before rivers, lakes and the coast. */
  height(seed: number, x: number, z: number): number;
  /** The top block, and the layers under it, each with how many blocks thick it is. */
  top: number;
  layers: readonly (readonly [block: number, thick: number])[];
  /** Shown where the ground is too steep for soil. */
  cliff: number;
  /** In the woods, and out in the open. */
  woods: Grove;
  open: Grove;
  /** How much of the land is wooded, from 0 to 1. */
  wooded: number;
  /** Plants on the ground, and how likely each block is to grow one. */
  plants: readonly (readonly [block: number, chance: number])[];
}

/**
 * Turns smooth hills into big steps. `gentle` from 0 to 1 is how much of each step is a walkable slope instead of
 * a cliff. It changes from place to place, so there's always a way up somewhere along every cliff.
 */
function steps(height: number, size: number, gentle: number): number {
  const base = Math.floor(height / size) * size;
  const sharp = 1 - (0.03 + 0.97 * gentle);
  return base + size * ramp(sharp, 1, (height - base) / size);
}
/** 1 where steps in the land are walkable slopes, and 0 where they're cliffs. */
export const gentleness = (seed: number, x: number, z: number) => ramp(-0.08, 0.2, noise(seed + 211, x, z, 64));
/** A raised shelf with a cliff for an edge, and wide ramps up it in places. */
const shelf = (level: number, from: number, gentle: number) => ramp(from, from + 0.015 + 0.16 * gentle, level);

export const BIOMES = {
  heartlands: {
    name: 'Heartlands',
    height(s, x, z) {
      const gentle = gentleness(s, x, z);
      const hills = 54 + rough(s, x, z, 200) * 15;
      const ridge = shelf(rough(s + 3, x, z, 290, 2), 0.14, gentle) * 11;
      return steps(hills + ridge, 3, gentle);
    },
    top: BLOCK.grass,
    layers: [[BLOCK.dirt, 3], [BLOCK.limestone, 3], [BLOCK.rock, ALL_THE_WAY]],
    cliff: BLOCK.limestone,
    woods: { tree: 'oak', chance: 0.46 },
    open: { tree: 'oak', chance: 0.012 },
    wooded: 0.34,
    plants: [[BLOCK.tallGrass, 0.1], [BLOCK.flowers, 0.014], [BLOCK.blueFlowers, 0.01]],
  },
  highlands: {
    name: 'Highlands',
    height(s, x, z) {
      const gentle = gentleness(s, x, z);
      const ridge = Math.max(0, 1 - Math.abs(rough(s + 23, x, z, 300)) * 2.7);
      return steps(60 + ridge * ridge * 52 + rough(s + 29, x, z, 70) * 9, 5, gentle);
    },
    top: BLOCK.alpineGrass,
    layers: [[BLOCK.dirt, 2], [BLOCK.rock, ALL_THE_WAY]],
    cliff: BLOCK.rock,
    woods: { tree: 'pine', chance: 0.42 },
    open: { tree: 'pine', chance: 0.03 },
    wooded: 0.5,
    plants: [[BLOCK.tallGrass, 0.05], [BLOCK.blueFlowers, 0.012]],
  },
  coast: {
    name: 'Southern Coast',
    height(s, x, z) {
      const gentle = gentleness(s, x, z);
      const headland = shelf(rough(s + 31, x, z, 210, 2), -0.1, gentle) * 9;
      return steps(50.5 + headland + Math.max(0, rough(s + 37, x, z, 150)) * 26, 4, gentle);
    },
    top: BLOCK.dryGrass,
    layers: [[BLOCK.dirt, 1], [BLOCK.paleStone, 5], [BLOCK.sandstone, 1], [BLOCK.paleStone, ALL_THE_WAY]],
    cliff: BLOCK.paleStone,
    woods: { tree: 'olive', chance: 0.2 },
    open: { tree: 'cypress', chance: 0.02 },
    wooded: 0.4,
    plants: [[BLOCK.dryTuft, 0.1], [BLOCK.scrub, 0.025], [BLOCK.flowers, 0.006]],
  },
  frostlands: {
    name: 'Frostlands',
    height(s, x, z) {
      const gentle = gentleness(s, x, z);
      const ridge = 1 - Math.abs(rough(s + 41, x, z, 230)) * 2;
      return steps(53 + Math.max(0, ridge) * 17 + rough(s + 43, x, z, 90) * 7, 4, gentle);
    },
    top: BLOCK.snow,
    layers: [[BLOCK.dirt, 2], [BLOCK.basalt, ALL_THE_WAY]],
    cliff: BLOCK.basalt,
    woods: { tree: 'spruce', chance: 0.3 },
    open: { tree: 'spruce', chance: 0.015 },
    wooded: 0.36,
    plants: [[BLOCK.winterGrass, 0.02]],
  },
  badlands: {
    name: 'Badlands',
    height(s, x, z) {
      const gentle = gentleness(s, x, z);
      const level = rough(s + 53, x, z, 230, 2);
      const mesas = shelf(level, -0.12, gentle) * 9 + shelf(level, 0.1, gentle) * 11 + shelf(level, 0.27, gentle) * 10;
      const canyon = ramp(0.085, 0.03, Math.abs(rough(s + 59, x, z, 330, 2)));
      const land = 54 + mesas + noise(s + 61, x, z, 45) * 1.6;
      return steps(land + (Math.min(land, 50) - land) * canyon, 3, gentle);
    },
    top: BLOCK.redStone,
    // Nothing is used from here: the Badlands are striped by height instead. See stripe().
    layers: [[BLOCK.redStone, ALL_THE_WAY]],
    cliff: BLOCK.redStone,
    woods: { tree: 'acacia', chance: 0.06 },
    open: { tree: 'acacia', chance: 0.012 },
    wooded: 0.4,
    plants: [[BLOCK.dryTuft, 0.035], [BLOCK.scrub, 0.018]],
  },
  forest: {
    name: 'Ancient Forest',
    height(s, x, z) {
      const gentle = gentleness(s, x, z);
      return steps(57 + rough(s + 71, x, z, 160) * 20, 3, 0.25 + 0.75 * gentle);
    },
    top: BLOCK.forestGrass,
    layers: [[BLOCK.dirt, 5], [BLOCK.mossStone, 4], [BLOCK.rock, ALL_THE_WAY]],
    cliff: BLOCK.mossStone,
    woods: { tree: 'hardwood', chance: 0.4 },
    // Clearings big enough to build in.
    open: { tree: 'hardwood', chance: 0 },
    wooded: 0.72,
    plants: [[BLOCK.fern, 0.13], [BLOCK.tallGrass, 0.04], [BLOCK.mushrooms, 0.008]],
  },
} as const satisfies Record<string, Biome>;

export type BiomeName = keyof typeof BIOMES;
export const BIOME_NAMES = Object.keys(BIOMES) as BiomeName[];

/** The Badlands' level stripes of red, orange and ochre, which run right through every mesa. */
export function stripe(seed: number, x: number, y: number, z: number): number {
  const at = (((y + Math.round(noise(seed + 67, x, z, 180) * 3)) % 13) + 13) % 13;
  if (at < 5) return BLOCK.redStone;
  if (at < 7) return BLOCK.sandstone;
  if (at < 11) return BLOCK.redStone;
  return at === 11 ? BLOCK.ochre : BLOCK.sandstone;
}
