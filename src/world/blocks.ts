/**
 * The number stored for each kind of block. Grass, dirt and rock are natural terrain, and never cave in.
 * Wood, stone and TNT are placed by players, and need support. 6 to 48 are kept for the biomes in item 1.8.
 */
export const BLOCK = { air: 0, grass: 1, dirt: 2, rock: 3, wood: 4, stone: 5, tnt: 49 } as const;
