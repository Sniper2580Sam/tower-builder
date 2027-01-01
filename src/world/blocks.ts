/**
 * The number stored for each kind of block. Grass, dirt and rock are natural terrain, and never cave in.
 * Wood and stone are built by players, and need support.
 */
export const BLOCK = { air: 0, grass: 1, dirt: 2, rock: 3, wood: 4, stone: 5 } as const;
