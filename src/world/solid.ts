/**
 * How movement asks about the world: is the block at these whole-number coordinates solid?
 * One block is one unit, y is up, and block (0, 0, 0) fills the space from 0 to 1 on each axis.
 */
export type IsSolid = (x: number, y: number, z: number) => boolean;
