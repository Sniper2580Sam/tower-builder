import { BLOCK } from './blocks';
import { blockIndex, CHUNK, HALF, HEIGHT, type Land } from './generate';
import { isPlant, SOLID } from './materials';
import type { IsSolid } from './solid';

const keyOf = (cx: number, cz: number) => (cx + 32768) * 65536 + cz + 32768;
const placeOf = (key: number) => ({ cx: Math.floor(key / 65536) - 32768, cz: (key % 65536) - 32768 });
const known = new Set<number>(Object.values(BLOCK));
const inside = (x: number, z: number) => x >= -HALF && x < HALF && z >= -HALF && z < HALF;

/**
 * All the blocks. Read any block with get() and change one with set(), using whole numbers.
 *
 * The full world is far too big to hold in memory, so chunks are made when first asked for and can be
 * forgotten again. Only changes are kept for good: the seed and the changes are the whole saved world.
 */
export class World {
  private chunks = new Map<number, Uint8Array>();
  private changes = new Map<number, Map<number, number>>();
  /** Chunks changed since takeEdits() was last called. */
  private edited = new Set<number>();
  private tidiedAt = NaN;

  constructor(readonly land: Land) {}

  /** The blocks of one chunk. Read only: use set() to change them. */
  chunk(cx: number, cz: number): Uint8Array {
    const key = keyOf(cx, cz);
    let cells = this.chunks.get(key);
    if (!cells) {
      cells = this.land.chunk(cx, cz);
      for (const [index, block] of this.changes.get(key) ?? []) cells[index] = block;
      this.chunks.set(key, cells);
    }
    return cells;
  }

  /** The number of the block here, from BLOCK. Anything outside the world is air. */
  get(x: number, y: number, z: number): number {
    if (y < 0 || y >= HEIGHT || !inside(x, z)) return BLOCK.air;
    return this.chunk(x >> 4, z >> 4)[blockIndex(x & 15, y, z & 15)]!;
  }

  /** Changes one block. A plant goes too if the ground under it does. Returns false, and does nothing, outside the world, between blocks or for an unknown block. */
  set(x: number, y: number, z: number, block: number): boolean {
    if (y < 0 || y >= HEIGHT || !inside(x, z) || ![x, y, z].every(Number.isInteger) || !known.has(block)) return false;
    const key = keyOf(x >> 4, z >> 4);
    const index = blockIndex(x & 15, y, z & 15);
    this.chunk(x >> 4, z >> 4)[index] = block;
    let changed = this.changes.get(key);
    if (!changed) this.changes.set(key, (changed = new Map()));
    changed.set(index, block);
    this.edited.add(key);
    if (!SOLID[block] && isPlant(this.get(x, y + 1, z))) this.set(x, y + 1, z, BLOCK.air);
    return true;
  }

  /** For movement. Past the edges and below the bottom counts as solid, so nobody can leave the world. */
  isSolid: IsSolid = (x, y, z) => y < 0 || !inside(x, z) || SOLID[this.get(x, y, z)] === 1;
  isWater: IsSolid = (x, y, z) => this.get(x, y, z) === BLOCK.water;

  /** Forgets chunks more than `distance` chunks from this place. Changes are kept. Cheap to call often. */
  forgetFarFrom(x: number, z: number, distance: number): void {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    if (keyOf(cx, cz) === this.tidiedAt) return;
    this.tidiedAt = keyOf(cx, cz);
    for (const key of this.chunks.keys()) {
      const at = placeOf(key);
      if (Math.max(Math.abs(at.cx - cx), Math.abs(at.cz - cz)) > distance) this.chunks.delete(key);
    }
  }

  /** Every change so far in each chunk that has changed since this was last called, ready to be saved. */
  takeEdits(): { cx: number; cz: number; changes: ReadonlyMap<number, number> }[] {
    const edits = [...this.edited].map((key) => ({ ...placeOf(key), changes: this.changes.get(key)! }));
    this.edited.clear();
    return edits;
  }

  /** Puts back the changes to one chunk from a saved world. Do this before anything reads the chunk. */
  restore(cx: number, cz: number, changes: Iterable<readonly [index: number, block: number]>): void {
    const key = keyOf(cx, cz);
    this.changes.set(key, new Map(changes));
    this.chunks.delete(key);
  }

  get chunksInMemory(): number {
    return this.chunks.size;
  }
}
