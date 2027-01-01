import type tuningFile from '../data/tuning.json';
import { createWorld, setBlock, type World } from './world';

export type Terrain = (typeof tuningFile)['terrain'];

/** A number from 0 to 1 that depends only on the seed and position, and is the same on every computer. */
function chance(seed: number, x: number, z: number): number {
  let h = Math.imul(seed, 0x9e3779b1) ^ Math.imul(x, 0x85ebca6b) ^ Math.imul(z, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 0x100000000;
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

/** How many blocks of ground each column has. Neighbours never differ by more than one, so it can all be walked. */
function groundHeights(seed: number, t: Terrain): number[] {
  const middle = t.size / 2;
  const heights: number[] = [];
  for (let z = 0; z < t.size; z++) {
    for (let x = 0; x < t.size; x++) {
      const rise = hills(seed, x, z, t.hillWidth) * t.hillHeight + hills(seed + 1, x, z, t.bumpWidth) * t.bumpHeight;
      const away = Math.sqrt((x + 0.5 - middle) ** 2 + (z + 0.5 - middle) ** 2);
      // Level in the middle, as somewhere to start and build.
      const wild = ease(Math.min(1, Math.max(0, (away - t.clearing) / t.clearing)));
      heights.push(Math.round(t.groundLevel + rise * wild));
    }
  }
  // Lower anything too steep: once from each corner reaches every column.
  const lower = (i: number, neighbour: number) => { heights[i] = Math.min(heights[i]!, heights[neighbour]! + 1); };
  for (let i = 0; i < heights.length; i++) {
    if (i % t.size > 0) lower(i, i - 1);
    if (i >= t.size) lower(i, i - t.size);
  }
  for (let i = heights.length - 1; i >= 0; i--) {
    if (i % t.size < t.size - 1) lower(i, i + 1);
    if (i < heights.length - t.size) lower(i, i + t.size);
  }
  return heights;
}

/** Makes a world of natural terrain, ringed by cliffs. The same seed and settings always make the same world. */
export function generate(seed: number, t: Terrain): World {
  const world = createWorld(t.size, t.height);
  const heights = groundHeights(seed, t);
  const highest = Math.max(...heights);
  for (let z = 0; z < t.size; z++) {
    for (let x = 0; x < t.size; x++) {
      const edge = Math.min(x, z, t.size - 1 - x, t.size - 1 - z);
      const cliff = edge < t.cliffWidth;
      const top = cliff ? highest + 3 + Math.round((hills(seed + 2, x, z, t.bumpWidth) + 1) * 2) : heights[z * t.size + x]!;
      for (let y = 0; y < top; y++) {
        setBlock(world, x, y, z, cliff || y < top - 1 - t.dirtDepth ? 'rock' : y < top - 1 ? 'dirt' : 'grass');
      }
    }
  }
  return world;
}

/** Where a player starts: standing on the ground in the middle. */
export function startPoint(t: Terrain): { x: number; y: number; z: number } {
  return { x: t.size / 2 + 0.5, y: t.groundLevel, z: t.size / 2 + 0.5 };
}
