import { noise, ramp, rough } from './noise';
import type { Species } from './trees';

/** Water fills everything below this height. */
export const SEA = 48;

export interface Biome {
  name: string;
  tree: Species;
  /** How likely each 6 by 6 patch is to hold a tree. */
  trees: number;
  /** Material names for the top block and the few blocks under it. */
  top: string;
  under: string;
  /** Height of the land here. */
  height(seed: number, x: number, z: number): number;
}

export type BiomeName = 'meadow' | 'birchwood' | 'mountains' | 'desert' | 'bushland' | 'marsh' | 'maple hills' | 'blossom valley';

export const BIOMES: Record<BiomeName, Biome> = {
  meadow: {
    name: 'meadow', tree: 'oak', trees: 0.1, top: 'meadow grass', under: 'dirt',
    height: (s, x, z) => 54 + rough(s, x, z, 190) * 9,
  },
  birchwood: {
    name: 'birchwood', tree: 'birch', trees: 0.6, top: 'birch grass', under: 'dirt',
    height: (s, x, z) => 59 + rough(s + 11, x, z, 130) * 17,
  },
  mountains: {
    name: 'mountains', tree: 'pine', trees: 0.45, top: 'frosted grass', under: 'dirt',
    height: (s, x, z) => {
      const ridge = 1 - Math.abs(rough(s + 23, x, z, 240)) * 2.4;
      return 60 + Math.max(0, ridge) ** 2 * 46 + rough(s + 29, x, z, 45) * 9;
    },
  },
  desert: {
    name: 'desert', tree: 'palm', trees: 0.05, top: 'sand', under: 'sand',
    height: (s, x, z) => {
      const dunes = (1 - Math.abs(noise(s + 31, x + z * 0.5, z, 62)) * 2) * 6;
      const mesa = ramp(0.2, 0.3, rough(s + 37, x, z, 150)) * 19;
      return 54 + Math.max(dunes, mesa);
    },
  },
  bushland: {
    name: 'bushland', tree: 'gum', trees: 0.16, top: 'dry grass', under: 'red earth',
    height: (s, x, z) => {
      const shelf = rough(s + 41, x, z, 170);
      return 55 + ramp(0.02, 0.07, shelf) * 8 + ramp(0.26, 0.31, shelf) * 10 + noise(s + 43, x, z, 40) * 2;
    },
  },
  marsh: {
    name: 'marsh', tree: 'willow', trees: 0.2, top: 'marsh grass', under: 'mud',
    height: (s, x, z) => 48.7 + rough(s + 47, x, z, 42, 2) * 5,
  },
  'maple hills': {
    name: 'maple hills', tree: 'maple', trees: 0.42, top: 'maple grass', under: 'dirt',
    height: (s, x, z) => {
      // Steps in the hillside, like old terraces.
      const h = 62 + rough(s + 53, x, z, 150) * 27;
      const step = Math.floor(h / 4) * 4;
      return step + ramp(0.55, 1, (h - step) / 4) * 4;
    },
  },
  'blossom valley': {
    name: 'blossom valley', tree: 'cherry', trees: 0.24, top: 'blossom grass', under: 'dirt',
    height: (s, x, z) => 52 + Math.abs(rough(s + 59, x, z, 170, 2)) * 42,
  },
};
