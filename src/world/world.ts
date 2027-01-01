import type { IsSolid } from './solid';

/**
 * Every kind of block. Grass, dirt and rock are natural terrain, and never cave in.
 * Wood and stone are built by players, and need support. Add new kinds at the end: the order is the stored number.
 */
export const KINDS = ['air', 'grass', 'dirt', 'rock', 'wood', 'stone'] as const;
export type Kind = (typeof KINDS)[number];

/** Blocks run from 0 to size - 1 on x and z, and from 0 to height - 1 on y. `cells` holds one number per block. */
export interface World {
  readonly size: number;
  readonly height: number;
  readonly cells: Uint8Array;
}

export function createWorld(size: number, height: number): World {
  return { size, height, cells: new Uint8Array(size * size * height) };
}

export function inside(world: World, x: number, y: number, z: number): boolean {
  return x >= 0 && x < world.size && z >= 0 && z < world.size && y >= 0 && y < world.height;
}

const index = (world: World, x: number, y: number, z: number) => (y * world.size + z) * world.size + x;

/** Anything outside the world is air. */
export function getBlock(world: World, x: number, y: number, z: number): Kind {
  return inside(world, x, y, z) ? KINDS[world.cells[index(world, x, y, z)]!]! : 'air';
}

/** Changes one block. Returns false, and does nothing, outside the world. */
export function setBlock(world: World, x: number, y: number, z: number, kind: Kind): boolean {
  if (!inside(world, x, y, z)) return false;
  world.cells[index(world, x, y, z)] = KINDS.indexOf(kind);
  return true;
}

/** For movement. Past the edges and below the bottom counts as solid, so nobody can leave the world. */
export function solidIn(world: World): IsSolid {
  return (x, y, z) => {
    if (y < 0 || x < 0 || x >= world.size || z < 0 || z >= world.size) return true;
    return y < world.height && world.cells[index(world, x, y, z)] !== 0;
  };
}
