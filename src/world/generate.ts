/** The world is made in pieces this wide and deep, and HEIGHT tall. */
export const CHUNK = 16;
export const HEIGHT = 128;
/** The world runs from -HALF up to HALF in x and z: 2560 by 2560 blocks. */
export const HALF = 1280;

/** Where a block sits inside its chunk. x and z are 0 to 15 within the chunk. */
export const blockIndex = (x: number, y: number, z: number) => (y << 8) | (z << 4) | x;

/** What the world needs from a landscape. src/world/land.ts has the real one. */
export interface Land {
  /** Fills in one chunk. The same chunk always comes out the same, whatever order they're made in. */
  chunk(cx: number, cz: number): Uint8Array;
  /** Where a player starts: the middle of the feet, standing on the ground. */
  start(): { x: number; y: number; z: number };
}
