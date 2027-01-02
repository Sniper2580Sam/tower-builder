import { BLOCK } from './blocks';
import { blockIndex, CHUNK, HALF, HEIGHT, type Land } from './generate';
import { isPlant, MATERIAL, SOLID, WET } from './materials';
import { boxesAt, isForm } from './shapes';
import type { BoxesAt, IsSolid } from './solid';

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
  /** The shape of each block in a chunk, for the few chunks where anything isn't a full block: see shapes.ts. */
  private shaped = new Map<number, Uint8Array>();
  /** What's been changed: the block, and its form times 256. */
  private changes = new Map<number, Map<number, number>>();
  /** Chunks changed since takeEdits() was last called. */
  private edited = new Set<number>();
  private tidiedAt = NaN;
  /**
   * Told about every block set() changes, including a plant that goes because its ground did: what's there now and what
   * was there before, each with its form times 256. `edited` is true if someone had already changed that block.
   */
  onSet: ((x: number, y: number, z: number, now: number, was: number, edited: boolean) => void) | null = null;

  constructor(readonly land: Land) {}

  /** The blocks of one chunk. Read only: use set() to change them. */
  chunk(cx: number, cz: number): Uint8Array {
    const key = keyOf(cx, cz);
    let cells = this.chunks.get(key);
    if (!cells) {
      cells = this.land.chunk(cx, cz);
      const forms = this.land.forms?.(cx, cz);
      if (forms) this.shaped.set(key, forms);
      for (const [index, block] of this.changes.get(key) ?? []) {
        cells[index] = block & 255;
        if (block > 255 || this.shaped.has(key)) this.formsIn(key)[index] = block >> 8;
      }
      this.chunks.set(key, cells);
    }
    return cells;
  }

  /** The form of every block in one chunk, in the same order, or undefined if they're all full blocks. Read only. */
  forms(cx: number, cz: number): Uint8Array | undefined {
    this.chunk(cx, cz);
    return this.shaped.get(keyOf(cx, cz));
  }

  private formsIn(key: number): Uint8Array {
    let forms = this.shaped.get(key);
    if (!forms) this.shaped.set(key, (forms = new Uint8Array(CHUNK * CHUNK * HEIGHT)));
    return forms;
  }

  /** The form of the block here: see shapes.ts. 0 for a full block, and for no block at all. */
  form = (x: number, y: number, z: number): number => (y < 0 || y >= HEIGHT || !inside(x, z) ? 0 : this.forms(x >> 4, z >> 4)?.[blockIndex(x & 15, y, z & 15)] ?? 0);

  /** The number of the block here, from BLOCK. Anything outside the world is air. */
  get(x: number, y: number, z: number): number {
    if (y < 0 || y >= HEIGHT || !inside(x, z)) return BLOCK.air;
    return this.chunk(x >> 4, z >> 4)[blockIndex(x & 15, y, z & 15)]!;
  }

  /** Changes one block, to a full one unless `form` says otherwise. A plant goes too if the ground under it does, and leaves its water behind. Returns false, and does nothing, outside the world, between blocks or for an unknown block or form. */
  set(x: number, y: number, z: number, block: number, form = 0): boolean {
    if (y < 0 || y >= HEIGHT || !inside(x, z) || ![x, y, z].every(Number.isInteger) || !known.has(block) || !isForm(form)) return false;
    const key = keyOf(x >> 4, z >> 4);
    const index = blockIndex(x & 15, y, z & 15);
    const cells = this.chunk(x >> 4, z >> 4);
    const was = cells[index]! | ((this.shaped.get(key)?.[index] ?? 0) << 8);
    if (block === BLOCK.air && WET[cells[index]!] && isPlant(cells[index]!)) block = BLOCK.water;
    cells[index] = block;
    if (form || this.shaped.has(key)) this.formsIn(key)[index] = form;
    let changed = this.changes.get(key);
    if (!changed) this.changes.set(key, (changed = new Map()));
    const edited = changed.has(index);
    changed.set(index, block | (form << 8));
    this.edited.add(key);
    this.onSet?.(x, y, z, block | (form << 8), was, edited);
    // Nothing grows on a slab either.
    if ((!SOLID[block] || form) && isPlant(this.get(x, y + 1, z))) this.set(x, y + 1, z, BLOCK.air);
    return true;
  }

  /**
   * Makes one block exactly this, with its form times 256, and nothing else: no plants go with it, and nobody is told.
   * It's for a shared world, where the server has already worked all of that out. With `edited` false, the block is put
   * back as the land made it, as if nobody had touched it.
   */
  put(x: number, y: number, z: number, value: number, edited = true): void {
    if (y < 0 || y >= HEIGHT || !inside(x, z)) return;
    const key = keyOf(x >> 4, z >> 4);
    const index = blockIndex(x & 15, y, z & 15);
    let changed = this.changes.get(key);
    if (!changed) this.changes.set(key, (changed = new Map()));
    if (edited) changed.set(index, value);
    else changed.delete(index);
    this.edited.add(key);
    // A chunk nobody has looked at yet gets it when it's made.
    const cells = this.chunks.get(key);
    if (!cells) return;
    cells[index] = value & 255;
    if (value > 255 || this.shaped.has(key)) this.formsIn(key)[index] = value >> 8;
  }

  /** The boxes that make up the block here, in sixteenths. None for anything that isn't solid. */
  boxes: BoxesAt = (x, y, z) => (this.isSolid(x, y, z) ? boxesAt(this, x, y, z) : []);

  /** For movement. Past the edges and below the bottom counts as solid, so nobody can leave the world. */
  isSolid: IsSolid = (x, y, z) => y < 0 || !inside(x, z) || SOLID[this.get(x, y, z)] === 1;
  /** True for anything fences and walls join up with. */
  joinable = (x: number, y: number, z: number): boolean => this.isSolid(x, y, z) && MATERIAL[this.get(x, y, z)]?.kind !== 'leaves';
  isWater: IsSolid = (x, y, z) => WET[this.get(x, y, z)] === 1;

  /** Forgets chunks more than `distance` chunks from this place. Changes are kept. Cheap to call often. */
  forgetFarFrom(x: number, z: number, distance: number): void {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    if (keyOf(cx, cz) === this.tidiedAt) return;
    this.tidiedAt = keyOf(cx, cz);
    for (const key of this.chunks.keys()) {
      const at = placeOf(key);
      if (Math.max(Math.abs(at.cx - cx), Math.abs(at.cz - cz)) > distance) { this.chunks.delete(key); this.shaped.delete(key); }
    }
  }

  /** The same, for several players at once: forgets chunks that are more than `distance` chunks from all of them. */
  keepNear(places: readonly { x: number; z: number }[], distance: number): void {
    for (const key of this.chunks.keys()) {
      const at = placeOf(key);
      if (places.some(({ x, z }) => Math.max(Math.abs(at.cx - Math.floor(x / CHUNK)), Math.abs(at.cz - Math.floor(z / CHUNK))) <= distance)) continue;
      this.chunks.delete(key);
      this.shaped.delete(key);
    }
  }

  /** Every change so far in each chunk that has changed since this was last called, ready to be saved. */
  takeEdits(): { cx: number; cz: number; changes: ReadonlyMap<number, number> }[] {
    const edits = [...this.edited].map((key) => ({ ...placeOf(key), changes: this.changes.get(key)! }));
    this.edited.clear();
    return edits;
  }

  /** True if what's here now was put here since the world was made. */
  isChanged = (x: number, y: number, z: number): boolean => inside(x, z) && ((this.changes.get(keyOf(x >> 4, z >> 4))?.get(blockIndex(x & 15, y, z & 15)) ?? BLOCK.air) & 255) !== BLOCK.air;

  /** Everywhere this block has been placed. It looks through every change, so it's for when a world opens. */
  placed(block: number): { x: number; y: number; z: number }[] {
    return [...this.changes].flatMap(([key, changes]) => {
      const { cx, cz } = placeOf(key);
      return [...changes].filter(([, one]) => (one & 255) === block).map(([index]) => ({ x: cx * CHUNK + (index & 15), y: index >> 8, z: cz * CHUNK + ((index >> 4) & 15) }));
    });
  }

  /** Puts back the changes to one chunk from a saved world. Do this before anything reads the chunk. */
  restore(cx: number, cz: number, changes: Iterable<readonly [index: number, block: number]>): void {
    const key = keyOf(cx, cz);
    this.changes.set(key, new Map(changes));
    this.chunks.delete(key);
    this.shaped.delete(key);
  }

  get chunksInMemory(): number {
    return this.chunks.size;
  }
}
