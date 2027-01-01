import { BLOCK } from './blocks';
import type { Cell } from './collapse';
import { blockIndex, CHUNK, HEIGHT } from './generate';
import { MATERIAL } from './materials';
import { isForm, stopsLight as formStopsLight } from './shapes';

// The rule, from "Light" in DESIGN.md:
// - Light runs from 0, dark, to 15, full daylight. Every block has two amounts: one from the sky and one from lamps.
// - Daylight falls straight down from the sky at full strength until something stops it.
// - In every other direction, light loses 1 for each block it passes into. So daylight reaches up to 14 blocks into
//   a dark room from a window.
// - Glass, air and plants let it all through. Leaves and ice take a little, and water takes a bit more.
// - Everything else stops it. So do slabs, stairs and half walls, because they fill one whole side of their space.
//   Thinner shapes, like posts and fences, let it all past.

export const FULL = 15;
/** What light loses going into a block, by block number. FULL stops it completely. */
const LOSES = new Uint8Array(256).fill(FULL);
/** How brightly a block shines by itself, by block number. */
export const SHINES = new Uint8Array(256);
LOSES[BLOCK.air] = 0;
MATERIAL.forEach((m, block) => {
  if (!m) return;
  if (m.kind === 'plant' || m.clear) LOSES[block] = 0;
  else if (m.kind === 'leaves') LOSES[block] = 1;
  else if (m.kind === 'water') LOSES[block] = 2;
  SHINES[block] = m.shines ?? 0;
});
LOSES[BLOCK.ice] = 1;
const SHINING = [...SHINES.keys()].filter((block) => SHINES[block]);
/** True if light can't get through this block at all. */
export const stopsLight = (block: number) => LOSES[block] === FULL;
/** 1 for each form that lets light past, whatever it's made of. */
const LETS_PAST = Uint8Array.from({ length: 256 }, (_, form) => Number(isForm(form) && !formStopsLight(form)));

/** What light needs to know about the world. src/world/world.ts has the real one. */
export interface Lit { chunk(cx: number, cz: number): Uint8Array; forms?(cx: number, cz: number): Uint8Array | undefined }

export interface Light {
  /** How bright each block in a chunk is, in the same order as the blocks: daylight * 16 + lamplight. Read only. */
  chunk(cx: number, cz: number): Uint8Array;
  /**
   * Call after blocks change, once they all have. Only what they touch is worked out again. Returns the chunks that
   * now look different, as [cx, cz], including any that only see the change at their edge.
   */
  changed(cells: readonly Cell[]): [number, number][];
  /** Forgets chunks more than `distance` chunks from this place. They're worked out again if they're needed. Cheap to call often. */
  forgetFarFrom(x: number, z: number, distance: number): void;
}

const SIDEWAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** The six ways light can go. The third is straight down. */
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]] as const;
const DOWN = WAYS[2];
const keyOf = (cx: number, cz: number) => (cx + 32768) * 65536 + cz + 32768;

/** Light can't reach a chunk from further than this. */
const REACH = FULL;
const WIDE = CHUNK + REACH * 2;
/** One level of the area around a chunk. */
const FLOOR = WIDE * WIDE;
const area = new Uint8Array(FLOOR * HEIGHT);
const sky = new Uint8Array(FLOOR * HEIGHT);
const lamps = new Uint8Array(FLOOR * HEIGHT);
/** In each column, the lowest place that full daylight falls straight down to. */
const openTo = new Uint8Array(FLOOR);

/** Works out one whole chunk from nothing. */
export function lightChunk(world: Lit, cx: number, cz: number): Uint8Array {
  // 1. Copy the blocks near enough to matter, and find the highest one. Above that it's all open sky.
  let highest = 0;
  let anyShine = false;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const cells = world.chunk(cx + dx, cz + dz);
    let last = cells.length - 1;
    while (last > 0 && cells[last] === BLOCK.air) last--;
    highest = Math.max(highest, last >> 8);
    anyShine ||= SHINING.some((block) => cells.includes(block));
  }
  // Lamplight also shines up into the open air.
  const levels = Math.min(HEIGHT, highest + 2 + (anyShine ? FULL : 0));
  const shining: number[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const cells = world.chunk(cx + dx, cz + dz);
    const forms = world.forms?.(cx + dx, cz + dz);
    const from = (d: number) => (d < 0 ? CHUNK - REACH : 0);
    const upTo = (d: number) => (d > 0 ? REACH : CHUNK);
    for (let y = 0; y < levels; y++) for (let z = from(dz); z < upTo(dz); z++) {
      const row = (y << 8) | (z << 4);
      const to = y * FLOOR + (z + dz * CHUNK + REACH) * WIDE + dx * CHUNK + REACH;
      for (let x = from(dx); x < upTo(dx); x++) {
        const block = (area[to + x] = forms && LETS_PAST[forms[row | x]!] ? BLOCK.air : cells[row | x]!);
        if (anyShine && SHINES[block]) shining.push(to + x);
      }
    }
  }
  sky.fill(0, 0, levels * FLOOR);
  lamps.fill(0, 0, levels * FLOOR);

  // 2. Daylight straight down every column.
  for (let column = 0; column < FLOOR; column++) {
    let y = levels - 1;
    for (; y >= 0 && LOSES[area[y * FLOOR + column]!] === 0; y--) sky[y * FLOOR + column] = FULL;
    openTo[column] = y + 1;
  }
  // 3. From there, sideways into the shade, starting only where there's shade to go into.
  const queue: number[] = [];
  for (let z = 0; z < WIDE; z++) for (let x = 0; x < WIDE; x++) {
    const column = z * WIDE + x;
    const open = openTo[column]!;
    let shade = open + 1;
    for (const [dx, dz] of SIDEWAYS) if (x + dx >= 0 && x + dx < WIDE && z + dz >= 0 && z + dz < WIDE) shade = Math.max(shade, openTo[column + dz * WIDE + dx]!);
    for (let y = open; y < Math.min(shade, levels); y++) queue.push(y * FLOOR + column);
  }
  spreadOver(sky, queue, levels);
  for (const at of shining) lamps[at] = SHINES[area[at]!]!;
  spreadOver(lamps, shining, levels);

  // 4. Keep the middle.
  const levelsOut = new Uint8Array(CHUNK * CHUNK * HEIGHT);
  levelsOut.fill(FULL << 4, levels << 8);
  for (let y = 0; y < levels; y++) for (let z = 0; z < CHUNK; z++) {
    const from = y * FLOOR + (z + REACH) * WIDE + REACH;
    for (let x = 0; x < CHUNK; x++) levelsOut[blockIndex(x, y, z)] = (sky[from + x]! << 4) | lamps[from + x]!;
  }
  return levelsOut;
}

/** Spreads light outwards through the copied area from these places. */
function spreadOver(amount: Uint8Array, queue: number[], levels: number): void {
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!;
    const bright = amount[at]!;
    if (bright <= 1) continue;
    const floor = at % FLOOR;
    const x = floor % WIDE;
    const into = (next: number) => {
      const left = bright - Math.max(1, LOSES[area[next]!]!);
      if (left > amount[next]!) { amount[next] = left; queue.push(next); }
    };
    if (x > 0) into(at - 1);
    if (x < WIDE - 1) into(at + 1);
    if (floor >= WIDE) into(at - WIDE);
    if (floor < FLOOR - WIDE) into(at + WIDE);
    // Full daylight has already fallen as far as it can, so going down always costs something here.
    if (at >= FLOOR) into(at - FLOOR);
    if (at + FLOOR < levels * FLOOR) into(at + FLOOR);
  }
}

export function createLight(world: Lit): Light {
  const chunks = new Map<number, Uint8Array>();
  let tidiedAt = NaN;

  function chunk(cx: number, cz: number): Uint8Array {
    const key = keyOf(cx, cz);
    let levels = chunks.get(key);
    if (!levels) chunks.set(key, (levels = lightChunk(world, cx, cz)));
    return levels;
  }

  /** A chunk the change touches, and what its light was before. */
  interface Touched { cx: number; cz: number; levels: Uint8Array; blocks: Uint8Array; forms: Uint8Array | undefined; before: Uint8Array | null }
  /** The block here as far as light is concerned. */
  const blockAt = ({ blocks, forms }: Touched, index: number) => (forms && LETS_PAST[forms[index]!] ? BLOCK.air : blocks[index]!);

  /** Brings one kind of light up to date. `shift` is 4 for daylight and 0 for lamps. */
  function update(cells: readonly Cell[], shift: 0 | 4, known: Map<number, Touched>): void {
    const bySky = shift === 4;
    const other = 15 << (4 - shift);
    // The chunk last looked at, because the next place is nearly always in the same one.
    let lastKey = -1;
    let last: Touched | null = null;
    const find = (x: number, z: number): Touched => {
      const key = keyOf(x >> 4, z >> 4);
      if (key === lastKey) return last!;
      let found = known.get(key);
      if (!found) known.set(key, (found = { cx: x >> 4, cz: z >> 4, levels: chunk(x >> 4, z >> 4), blocks: world.chunk(x >> 4, z >> 4), forms: world.forms?.(x >> 4, z >> 4), before: null }));
      lastKey = key;
      last = found;
      return found;
    };
    const write = (at: Touched, index: number, level: number) => {
      at.before ??= at.levels.slice();
      at.levels[index] = (at.levels[index]! & other) | (level << shift);
    };

    // Take away everything that could have come through a changed block. Whatever is at least as bright beside that
    // didn't depend on it, so it's where the light comes back from.
    const gone: number[] = [];
    const bright: number[] = [];
    for (const { x, y, z } of cells) {
      if (y < 0 || y >= HEIGHT) continue;
      const at = find(x, z);
      const index = blockIndex(x & 15, y, z & 15);
      gone.push(x, y, z, (at.levels[index]! >> shift) & 15);
      write(at, index, 0);
    }
    for (let i = 0; i < gone.length; i += 4) {
      const x = gone[i]!, y = gone[i + 1]!, z = gone[i + 2]!, was = gone[i + 3]!;
      const at = find(x, z);
      const index = blockIndex(x & 15, y, z & 15);
      const block = blockAt(at, index);
      // Lamps shine by themselves, and above the top of the world it's always full daylight.
      const own = !bySky ? SHINES[block]! : y === HEIGHT - 1 ? FULL - LOSES[block]! : 0;
      if (own > 0) { write(at, index, own); bright.push(x, y, z); }
      for (const way of WAYS) {
        const nx = x + way[0], ny = y + way[1], nz = z + way[2];
        if (ny < 0 || ny >= HEIGHT) continue;
        const next = find(nx, nz);
        const there = blockIndex(nx & 15, ny, nz & 15);
        const level = (next.levels[there]! >> shift) & 15;
        if (!level) continue;
        if (level < was || (bySky && way === DOWN && was === FULL && level === FULL)) {
          write(next, there, 0);
          gone.push(nx, ny, nz, level);
        } else bright.push(nx, ny, nz);
      }
    }
    // Then let it all spread again.
    for (let i = 0; i < bright.length; i += 3) {
      const x = bright[i]!, y = bright[i + 1]!, z = bright[i + 2]!;
      const level = (find(x, z).levels[blockIndex(x & 15, y, z & 15)]! >> shift) & 15;
      if (level < 2) continue;
      for (const way of WAYS) {
        const nx = x + way[0], ny = y + way[1], nz = z + way[2];
        if (ny < 0 || ny >= HEIGHT) continue;
        const next = find(nx, nz);
        const there = blockIndex(nx & 15, ny, nz & 15);
        const loses = LOSES[blockAt(next, there)]!;
        const left = bySky && way === DOWN && level === FULL && !loses ? FULL : level - Math.max(1, loses);
        if (left > ((next.levels[there]! >> shift) & 15)) { write(next, there, left); bright.push(nx, ny, nz); }
      }
    }
  }

  return {
    chunk,
    changed(cells) {
      const different = new Map<number, [number, number]>();
      // Light can only be followed through chunks that were worked out before the change. If some nearby weren't, which
      // only happens at the edge of what's drawn, work the rest out again from nothing.
      const around = new Map<number, [number, number]>();
      for (const key of new Set(cells.map(({ x, z }) => keyOf(x >> 4, z >> 4)))) {
        const [cx, cz] = [Math.floor(key / 65536) - 32768, (key % 65536) - 32768];
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) around.set(keyOf(cx + dx, cz + dz), [cx + dx, cz + dz]);
      }
      const ready = [...around].filter(([key]) => chunks.has(key));
      if (!ready.length) return [];
      if (ready.length < around.size) {
        for (const [key, place] of ready) {
          const old = chunks.get(key)!;
          chunks.delete(key);
          if (chunk(...place).some((level, i) => level !== old[i])) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) different.set(keyOf(place[0] + dx, place[1] + dz), [place[0] + dx, place[1] + dz]);
        }
        return [...different.values()];
      }
      const known = new Map<number, Touched>();
      update(cells, 4, known);
      update(cells, 0, known);
      for (const { cx, cz, levels, before } of known.values()) {
        if (!before) continue;
        // Which sides of the chunk look different: 9 places, with the middle as 4. A change at an edge shows next door.
        const sides = new Uint8Array(9);
        for (let index = 0; index < levels.length; index++) {
          if (levels[index] === before[index]) continue;
          const x = index & 15, z = (index >> 4) & 15;
          const dx = x === 0 ? -1 : x === 15 ? 1 : 0, dz = z === 0 ? -1 : z === 15 ? 1 : 0;
          sides[4] = 1;
          sides[4 + dx] = 1;
          sides[4 + dz * 3] = 1;
          sides[4 + dx + dz * 3] = 1;
        }
        sides.forEach((yes, side) => {
          const [x, z] = [cx + (side % 3) - 1, cz + Math.floor(side / 3) - 1];
          if (yes) different.set(keyOf(x, z), [x, z]);
        });
      }
      return [...different.values()];
    },
    forgetFarFrom(x, z, distance) {
      const [mx, mz] = [Math.floor(x / CHUNK), Math.floor(z / CHUNK)];
      if (keyOf(mx, mz) === tidiedAt) return;
      tidiedAt = keyOf(mx, mz);
      for (const key of chunks.keys()) {
        const [cx, cz] = [Math.floor(key / 65536) - 32768, (key % 65536) - 32768];
        if (Math.max(Math.abs(cx - mx), Math.abs(cz - mz)) > distance) chunks.delete(key);
      }
    },
  };
}
