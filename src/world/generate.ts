import type tuningFile from '../data/tuning.json';
import { BLOCK } from './blocks';

export type Terrain = (typeof tuningFile)['terrain'];

/** The world is made in pieces this wide and deep, and HEIGHT tall. */
export const CHUNK = 16;
export const HEIGHT = 128;
/** The world runs from -HALF up to HALF in x and z: 2560 by 2560 blocks. */
export const HALF = 1280;

/** Where a block sits inside its chunk. x and z are 0 to 15 within the chunk. */
export const blockIndex = (x: number, y: number, z: number) => (y << 8) | (z << 4) | x;

/** What the world needs from a landscape. Biomes (TASKS.md item 1.8) can replace the plain one below. */
export interface Land {
  /** Fills in one chunk. The same chunk always comes out the same, whatever order they're made in. */
  chunk(cx: number, cz: number): Uint8Array;
  /** Where a player starts: the middle of the feet, standing on the ground. */
  start(): { x: number; y: number; z: number };
}

// Only whole-number mixing and basic arithmetic here, so every computer makes exactly the same world.

/** A number from 0 to 1 that depends only on the seed and place. */
function chance(seed: number, x: number, z: number): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Smooth random hills from -1 to 1. `width` is roughly the distance from a hill to the next dip. */
function hills(seed: number, x: number, z: number, width: number): number {
  const cx = Math.floor(x / width);
  const cz = Math.floor(z / width);
  const tx = ease(x / width - cx);
  const tz = ease(z / width - cz);
  const row = (rz: number) => chance(seed, cx, rz) * (1 - tx) + chance(seed, cx + 1, rz) * tx;
  return (row(cz) * (1 - tz) + row(cz + 1) * tz) * 2 - 1;
}

/** One plain landscape of grassy hills, with cliffs around the edge of the world. */
export function plainLand(seed: number, t: Terrain): Land {
  /**
   * How many blocks of ground a column has. Neighbours never differ by more than one, so it can all be walked.
   * That holds while 3 * hillHeight / hillWidth + 3 * bumpHeight / bumpWidth is no more than 1.
   */
  const ground = (x: number, z: number) =>
    Math.round(t.groundLevel + hills(seed, x, z, t.hillWidth) * t.hillHeight + hills(seed + 1, x, z, t.bumpWidth) * t.bumpHeight);
  const highest = Math.ceil(t.groundLevel + t.hillHeight + t.bumpHeight);
  const isCliff = (x: number, z: number) => Math.min(x + HALF, z + HALF, HALF - 1 - x, HALF - 1 - z) < t.cliffWidth;

  function chunk(cx: number, cz: number): Uint8Array {
    const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const wx = cx * CHUNK + x;
        const wz = cz * CHUNK + z;
        const cliff = isCliff(wx, wz);
        const top = cliff ? highest + 3 + Math.round((hills(seed + 2, wx, wz, t.bumpWidth) + 1) * 2) : ground(wx, wz);
        for (let y = 0; y < top; y++) {
          const deep = cliff || y < top - 1 - t.dirtDepth;
          cells[blockIndex(x, y, z)] = deep ? BLOCK.rock : y < top - 1 ? BLOCK.dirt : BLOCK.grass;
        }
      }
    }
    return cells;
  }

  /** The most level spot near the middle of the world. */
  function start(): { x: number; y: number; z: number } {
    let best = { x: 0, z: 0, slope: Infinity };
    for (let x = -32; x <= 32; x += 4) {
      for (let z = -32; z <= 32; z += 4) {
        let low = Infinity;
        let high = -Infinity;
        for (let dx = -4; dx <= 4; dx++) {
          for (let dz = -4; dz <= 4; dz++) {
            const h = ground(x + dx, z + dz);
            low = Math.min(low, h);
            high = Math.max(high, h);
          }
        }
        if (high - low < best.slope) best = { x, z, slope: high - low };
      }
    }
    return { x: best.x + 0.5, y: ground(best.x, best.z), z: best.z + 0.5 };
  }

  return { chunk, start };
}
