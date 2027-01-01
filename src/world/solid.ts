import type { Box } from './shapes';

/**
 * How movement asks about the world: is the block at these whole-number coordinates solid?
 * One block is one unit, y is up, and block (0, 0, 0) fills the space from 0 to 1 on each axis.
 */
export type IsSolid = (x: number, y: number, z: number) => boolean;

/** And what shape is it? An empty list if it isn't solid. Boxes are in sixteenths of a block. */
export type BoxesAt = (x: number, y: number, z: number) => readonly Box[];
const FULL: readonly Box[] = [[0, 0, 0, 16, 16, 16]];
const NONE: readonly Box[] = [];
/** For when every block is a full one. */
export const allFull = (isSolid: IsSolid): BoxesAt => (x, y, z) => (isSolid(x, y, z) ? FULL : NONE);
