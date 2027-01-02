import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { certainDistance, chunkShapes, nearbyChunks } from '../src/render/blocks';
import { BLOCK } from '../src/world/blocks';
import { BIOME_NAMES, BIOMES, SEA } from '../src/world/biomes';
import { findFalling } from '../src/world/collapse';
import { CHUNK, HALF, HEIGHT, type Land } from '../src/world/generate';
import { wildLand } from '../src/world/land';
import { World } from '../src/world/world';

const seeds = [0, 1, 2, 42, -5, 123456789];
const empty: Land = { chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT), start: () => ({ x: 0, y: 0, z: 0 }) };

describe('world', () => {
  it('is 5120 blocks across', () => expect(HALF * 2).toBe(5120));
  it('remembers each block separately, on both sides of zero', () => {
    const world = new World(empty);
    const places = [[0, 2, 0], [-1, 2, 0], [0, 2, -1], [15, 2, 0], [16, 2, 0], [-16, 2, -17], [-HALF, 0, -HALF], [HALF - 1, HEIGHT - 1, HALF - 1]] as const;
    places.forEach(([x, y, z], i) => expect(world.set(x, y, z, (i % 5) + 1)).toBe(true));
    places.forEach(([x, y, z], i) => expect(world.get(x, y, z)).toBe((i % 5) + 1));
    expect(world.get(1, 2, 0)).toBe(BLOCK.air);
  });
  it('ignores changes outside the world and between blocks', () => {
    const world = new World(empty);
    for (const [x, y, z] of [[-HALF - 1, 0, 0], [HALF, 0, 0], [0, -1, 0], [0, HEIGHT, 0], [0, 0, -HALF - 1], [0, 0, HALF], [1.5, 1, 1]] as const) {
      expect(world.set(x, y, z, BLOCK.stone)).toBe(false);
    }
    expect(world.get(HALF, 0, 0)).toBe(BLOCK.air);
  });
  it('holds players in at the sides and bottom, with open sky above', () => {
    const { isSolid } = new World(empty);
    expect([isSolid(-HALF - 1, 3, 0), isSolid(HALF, 999, 0), isSolid(0, 3, -HALF - 1), isSolid(0, 3, HALF), isSolid(0, -1, 0)]).toEqual(Array(5).fill(true));
    expect([isSolid(0, 0, 0), isSolid(0, 999, 0)]).toEqual([false, false]);
  });
  it('forgets far land but never a change', () => {
    const world = new World(wildLand(1));
    for (let x = 0; x < 2000; x += 8) {
      const at = x - 1000;
      world.get(at, 0, 0);
      world.forgetFarFrom(at, 0, 4);
      expect(world.chunksInMemory).toBeLessThan(12);
      if (x === 0) world.set(at, 100, 0, BLOCK.wood);
    }
    expect(world.get(-1000, 100, 0)).toBe(BLOCK.wood);
    expect(world.get(-1000, 1, 0)).toBe(BLOCK.rock);
  });
});

describe('generated land', () => {
  it('is the same for the same seed in any order, and different for another', () => {
    const places = [[0, 0], [-80, -80], [79, 79], [-3, 12], [-2, 12], [-3, 13], [90, 3]] as const;
    for (const seed of seeds) {
      const [one, two] = [wildLand(seed), wildLand(seed)];
      const first = places.map(([x, z]) => one.chunk(x, z));
      const second = [...places].reverse().map(([x, z]) => two.chunk(x, z)).reverse();
      expect(first).toEqual(second);
    }
    expect(new Set(seeds.map((seed) => wildLand(seed).chunk(0, 12).join(''))).size).toBe(seeds.length);
  });
  it.each(seeds)('has every biome, with its own kind of tree, and sea all round (seed %i)', (seed) => {
    const land = wildLand(seed);
    for (const name of BIOME_NAMES) {
      const { x, y, z } = land.start(name);
      const here = land.column(Math.floor(x), Math.floor(z));
      expect(here.biome, name).toBe(BIOMES[name]);
      expect(here.height).toBe(y);
      expect(y).toBeGreaterThan(SEA);
    }
    for (let i = -HALF; i < HALF; i += 40) {
      for (const [x, z] of [[i, -HALF + 2], [i, HALF - 3], [-HALF + 2, i], [HALF - 3, i]] as const) expect(land.column(x, z).height).toBeLessThan(SEA);
    }
  });
  it.each([1, 2, 42])('keeps its beaches and cliffs the same size however big it is (seed %i)', (seed) => {
    const { column } = wildLand(seed);
    const widths: number[] = [];
    for (let along = 300 - HALF; along < HALF - 300; along += 40) {
      for (const at of [(d: number) => [along, d - HALF], (d: number) => [along, HALF - 1 - d], (d: number) => [d - HALF, along], (d: number) => [HALF - 1 - d, along]]) {
        let sea = 0;
        while (sea < 600 && column(at(sea)[0]!, at(sea)[1]!).height < SEA) sea += 4;
        widths.push(sea);
      }
    }
    widths.sort((a, b) => a - b);
    expect(widths[0]).toBeGreaterThan(16);
    expect(widths[widths.length >> 1]).toBeGreaterThan(70);
    expect(widths[widths.length >> 1]).toBeLessThan(140);
    expect(widths[Math.floor(widths.length * 0.95)]).toBeLessThan(240);
  });
  it.each(seeds)('keeps changing as players travel (seed %i)', (seed) => {
    const land = wildLand(seed);
    const from = land.start();
    let met = 0;
    for (let way = 0; way < 16; way++) {
      const names = new Set<string>();
      for (let far = 0; far < 2200; far += 20) {
        names.add(land.column(Math.round(from.x + Math.cos((way * Math.PI) / 8) * far), Math.round(from.z + Math.sin((way * Math.PI) / 8) * far)).biome.name);
      }
      met += names.size / 16;
    }
    expect(met).toBeGreaterThan(2.7);
  });
  it('grows trees right down to the ground, even on a slope', () => {
    const land = wildLand(1);
    let trunks = 0;
    for (const { x: rx, z: rz } of land.regions.filter((r) => r.name === 'forest')) {
      const [cx, cz] = [Math.floor(rx / CHUNK), Math.floor(rz / CHUNK)];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const cells = land.chunk(cx + i, cz + j);
        for (let at = 0; at < CHUNK * CHUNK; at++) {
          const ground = land.column((cx + i) * CHUNK + (at % CHUNK), (cz + j) * CHUNK + Math.floor(at / CHUNK)).height;
          const isLog = (y: number) => cells[(y << 8) | at] === BLOCK.hardwoodLog;
          // Branches start higher up than this.
          const lowest = [0, 1, 2, 3].find((up) => isLog(ground + up));
          if (lowest === undefined) continue;
          expect(lowest).toBe(0);
          trunks++;
        }
      }
    }
    expect(trunks).toBeGreaterThan(200);
  });
  it.each(seeds)('starts players in the Heartlands, on level ground with room to walk (seed %i)', (seed) => {
    const world = new World(wildLand(seed));
    const { x, y, z } = world.land.start();
    expect(Math.hypot(x, z)).toBeLessThan(450);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -10; dz <= 3; dz++) {
      expect(world.isSolid(Math.floor(x) + dx, y - 1, Math.floor(z) + dz)).toBe(true);
      for (const up of [0, 1, 2]) expect(world.isSolid(Math.floor(x) + dx, y + up, Math.floor(z) + dz)).toBe(false);
    }
  });
  it.each([1, 2])('has a way to walk or swim to nearly everywhere, even in the mountains (seed %i)', (seed) => {
    const land = wildLand(seed);
    const size = 241;
    for (const name of BIOME_NAMES) {
      const from = land.start(name);
      const [left, back] = [Math.floor(from.x) - 120, Math.floor(from.z) - 120];
      const heights = Array.from({ length: size * size }, (_, i) => Math.max(SEA, land.column(left + (i % size), back + Math.floor(i / size)).height));
      const seen = new Set([120 * size + 120]);
      for (const at of seen) {
        for (const next of [at % size ? at - 1 : -1, (at + 1) % size ? at + 1 : -1, at - size, at + size]) {
          if (next >= 0 && next < heights.length && heights[next]! - heights[at]! <= 1) seen.add(next);
        }
      }
      expect(seen.size / heights.length, name).toBeGreaterThan(0.9);
    }
  });
  it('has solid ground with no holes, a solid bottom, and nothing above the top', () => {
    const { column, places } = wildLand(1);
    const world = new World(wildLand(1));
    for (let i = 0; i < 1500; i++) {
      const [x, z] = [((i * 7919) % 2500) - 1250, ((i * 104729) % 2500) - 1250];
      // Landmarks dig ponds, graves and furrows. See places.test.ts.
      if (places.at(x, z)) continue;
      const { height } = column(x, z);
      for (let y = 0; y < height; y++) if (!world.isSolid(x, y, z)) throw new Error(`Hole at ${x}, ${y}, ${z}`);
      if (height < SEA) expect([BLOCK.water, BLOCK.ice] as number[]).toContain(world.get(x, SEA - 1, z));
      expect(world.get(x, HEIGHT - 1, z)).toBe(BLOCK.air);
      world.forgetFarFrom(x, z, 1);
    }
  });
  it('leaves every tree standing until someone cuts it', () => {
    const world = new World(wildLand(1));
    for (const name of BIOME_NAMES) {
      const { x, z } = wildLand(1).start(name);
      const all = [];
      for (let dx = -40; dx <= 40; dx += 8) for (let dz = -40; dz <= 40; dz += 8) all.push({ x: Math.floor(x) + dx, y: 60, z: Math.floor(z) + dz });
      expect(findFalling(world, all), name).toEqual([]);
    }
  });
});

describe('drawing', () => {
  const count = (world: World, cx = 0, cz = 0, kind: 'solid' | 'plants' | 'water' = 'solid') => (chunkShapes(world, cx, cz)[kind]?.getIndex()!.count ?? 0) / 6;
  // Land and trees, because they're square from far off. For anything built, see worn.test.ts.
  it('skips sides nobody can see, including between chunks', () => {
    const world = new World(empty);
    world.set(15, 2, 2, BLOCK.rock);
    expect(count(world)).toBe(6);
    world.set(15, 3, 2, BLOCK.oakLog);
    expect(count(world)).toBe(10);
    world.set(16, 2, 2, BLOCK.rock);
    expect([count(world), count(world, 1)]).toEqual([9, 5]);
  });
  it('shows water through glass, but not through rock', () => {
    const world = new World(empty);
    world.set(4, 2, 4, BLOCK.water);
    // Each side is drawn twice, to be seen from in the water too.
    expect(count(world, 0, 0, 'water')).toBe(12);
    world.set(5, 2, 4, BLOCK.glass);
    expect(count(world, 0, 0, 'water')).toBe(12);
    world.set(5, 2, 4, BLOCK.rock);
    expect(count(world, 0, 0, 'water')).toBe(10);
  });
  it('points every side outwards, in front of the block', () => {
    const world = new World(empty);
    world.set(1, 1, 1, BLOCK.rock);
    const shape = chunkShapes(world, 0, 0).solid!;
    const [p, n, index] = [shape.getAttribute('position'), shape.getAttribute('normal'), shape.getIndex()!];
    for (let i = 0; i < index.count; i += 3) {
      const corner = (k: number) => new Vector3().fromBufferAttribute(p, index.getX(i + k));
      const a = corner(0);
      const normal = new Vector3().fromBufferAttribute(n, index.getX(i));
      expect(corner(1).sub(a).cross(corner(2).sub(a)).distanceTo(normal)).toBeCloseTo(0);
      // Half a block out from the middle of the block, which is at 1.5.
      expect(a.sub(new Vector3(1.5, 1.5, 1.5)).dot(normal)).toBeCloseTo(0.5);
    }
  });
  it('knows how far the land is certain to be drawn', () => {
    for (const distance of [2, 5, 8, 10]) {
      const drawn = new Set(nearbyChunks(distance).map((c) => `${c.dx},${c.dz}`));
      const certain = certainDistance(distance);
      expect(certain).toBeGreaterThan((distance - 1) * CHUNK);
      for (const [x, z] of [[0, 0], [15.99, 0], [0, 15.99], [15.99, 15.99], [8, 3]] as const) {
        for (let turn = 0; turn < Math.PI * 2; turn += 0.01) {
          const far = certain - 0.1;
          const at = `${Math.floor((x + Math.cos(turn) * far) / CHUNK)},${Math.floor((z + Math.sin(turn) * far) / CHUNK)}`;
          if (!drawn.has(at)) throw new Error(`${at} isn't drawn from ${x}, ${z}`);
        }
      }
    }
  });
  it('shows ground through water and plants, and water only where it meets the air', () => {
    const world = new World(empty);
    world.set(5, 2, 5, BLOCK.rock);
    world.set(5, 3, 5, BLOCK.water);
    expect(count(world)).toBe(6);
    // Each side of water is drawn from both directions.
    expect(count(world, 0, 0, 'water')).toBe(10);
    world.set(5, 4, 5, BLOCK.water);
    expect(count(world, 0, 0, 'water')).toBe(18);
    world.set(5, 3, 5, BLOCK.fern);
    expect([count(world), count(world, 0, 0, 'plants')]).toEqual([6, 4]);
  });
  it('darkens corners where blocks meet, the same on both sides of a chunk border', () => {
    const world = new World(empty);
    const lights = (cx: number) => {
      const look = chunkShapes(world, cx, 0).solid!.getAttribute('look');
      return Array.from({ length: look.count }, (_, i) => look.getW(i));
    };
    world.set(15, 2, 2, BLOCK.stone);
    expect(Math.min(...lights(0))).toBe(1);
    world.set(16, 3, 2, BLOCK.stone);
    expect(Math.min(...lights(0))).toBeLessThan(1);
    expect(Math.min(...lights(1))).toBeLessThan(1);
  });
  it('draws every chunk in view, nearest first', () => {
    const list = nearbyChunks(8);
    expect(list[0]).toEqual({ dx: 0, dz: 0 });
    expect(new Set(list.map((c) => `${c.dx},${c.dz}`)).size).toBe(list.length);
    expect(list).toContainEqual({ dx: 8, dz: 0 });
  });
});
