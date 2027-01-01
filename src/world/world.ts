import { AIR, SOLID, WATER } from './blocks';
import { blockIndex, CHUNK, createGenerator, HALF, HEIGHT, type Generator } from './generate';

const chunkKey = (cx: number, cz: number) => (cx + 32768) * 65536 + cz + 32768;

/**
 * All the blocks. Ask for any block with get() and change one with set(). Nothing here touches the graphics.
 *
 * The full world is far too big to hold in memory, so pieces are generated when first asked for and can be
 * forgotten again. Only the changes players make are kept for good: seed + changes is the whole saved world.
 */
export class World {
  readonly land: Generator;
  private chunks = new Map<number, Uint8Array>();
  private changes = new Map<number, Map<number, number>>();
  private listeners: ((x: number, y: number, z: number) => void)[] = [];
  private lastKey = -1;
  private last: Uint8Array | null = null;

  constructor(readonly seed: number) {
    this.land = createGenerator(seed);
  }

  /** The blocks of one chunk. Read only: use set() to change them. */
  chunk(cx: number, cz: number): Uint8Array {
    const key = chunkKey(cx, cz);
    if (key === this.lastKey && this.last) return this.last;
    let data = this.chunks.get(key);
    if (!data) {
      data = this.land.chunk(cx, cz);
      for (const [index, id] of this.changes.get(key) ?? []) data[index] = id;
      this.chunks.set(key, data);
    }
    this.lastKey = key;
    this.last = data;
    return data;
  }

  /** The block at a whole-number position. Everything above the world is air. */
  get(x: number, y: number, z: number): number {
    if (y < 0 || y >= HEIGHT) return AIR;
    return this.chunk(x >> 4, z >> 4)[blockIndex(x & 15, y, z & 15)]!;
  }

  /** Returns false if the block can't be changed: the bottom layer, or outside the world. */
  set(x: number, y: number, z: number, id: number): boolean {
    if (y < 1 || y >= HEIGHT || !inside(x, z)) return false;
    const key = chunkKey(x >> 4, z >> 4);
    const index = blockIndex(x & 15, y, z & 15);
    this.chunk(x >> 4, z >> 4)[index] = id;
    let changed = this.changes.get(key);
    if (!changed) this.changes.set(key, (changed = new Map()));
    changed.set(index, id);
    for (const tell of this.listeners) tell(x, y, z);
    return true;
  }

  onChange(listener: (x: number, y: number, z: number) => void): void {
    this.listeners.push(listener);
  }

  /** Solid to a player. The edge of the world and everything under it count as solid. */
  isSolid = (x: number, y: number, z: number): boolean =>
    y < 0 || !inside(x, z) || (y < HEIGHT && SOLID[this.get(x, y, z)] === 1);

  isWater = (x: number, y: number, z: number): boolean => this.get(x, y, z) === WATER;

  /** Drops chunks further than this many chunks away, to free memory. Changes are kept. */
  forget(cx: number, cz: number, distance: number): void {
    for (const key of this.chunks.keys()) {
      const x = Math.floor(key / 65536) - 32768;
      const z = (key % 65536) - 32768;
      if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > distance) this.chunks.delete(key);
    }
    this.lastKey = -1;
  }

  get chunksInMemory(): number {
    return this.chunks.size;
  }
}

const inside = (x: number, z: number) => x >= -HALF && x < HALF && z >= -HALF && z < HALF;
export { CHUNK, HALF, HEIGHT };
