import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { certainDistance, nearbyChunks, visibleSides } from '../src/render/blocks';
import { BLOCK } from '../src/world/blocks';
import { CHUNK, HALF, HEIGHT, type Land, plainLand } from '../src/world/generate';
import { World } from '../src/world/world';

const t = tuning.terrain;
const seeds = [0, 1, 2, 42, -5, 123456789];
const land = (seed: number) => plainLand(seed, t);
const empty: Land = { chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT), start: () => ({ x: 0, y: 0, z: 0 }) };

/** How high you stand in this column. */
function top(world: World, x: number, z: number): number {
  let y = HEIGHT;
  while (!world.isSolid(x, y - 1, z)) y--;
  return y;
}

describe('world', () => {
  it('is 2560 blocks across', () => expect(HALF * 2).toBe(2560));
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
    const world = new World(land(1));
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
    const places = [[0, 0], [-80, -80], [79, 79], [-3, 12]] as const;
    for (const seed of seeds) {
      const [one, two] = [land(seed), land(seed)];
      const first = places.map(([x, z]) => one.chunk(x, z));
      const second = [...places].reverse().map(([x, z]) => two.chunk(x, z)).reverse();
      expect(first).toEqual(second);
    }
    expect(new Set(seeds.map((seed) => land(seed).chunk(0, 0).join(''))).size).toBe(seeds.length);
  });
  it.each(seeds)('can be walked everywhere, with no holes, in the middle and at the corners (seed %i)', (seed) => {
    const world = new World(land(seed));
    const edge = HALF - t.cliffWidth;
    const heights: number[] = [];
    for (const [fromX, fromZ] of [[-64, -64], [-edge, -edge], [edge - 96, edge - 96], [-700, 500]] as const) {
      for (let x = fromX; x < fromX + 96; x++) {
        for (let z = fromZ; z < fromZ + 96; z++) {
          const here = top(world, x, z);
          heights.push(here);
          if (world.get(x, here - 1, z) !== BLOCK.grass || world.get(x, 0, z) !== BLOCK.rock) throw new Error(`Wrong ground at ${x}, ${z}`);
          if (x > fromX && Math.abs(here - top(world, x - 1, z)) > 1) throw new Error(`Too steep at ${x}, ${z}`);
          if (z > fromZ && Math.abs(here - top(world, x, z - 1)) > 1) throw new Error(`Too steep at ${x}, ${z}`);
        }
      }
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThanOrEqual(6);
  });
  it('has cliffs too high to jump along every edge', () => {
    const world = new World(land(1));
    for (let i = -HALF; i < HALF; i += 7) {
      for (const [x, z] of [[i, -HALF + 1], [i, HALF - 2], [-HALF + 1, i], [HALF - 2, i]] as const) {
        expect(top(world, x, z)).toBeGreaterThanOrEqual(t.groundLevel + t.hillHeight + t.bumpHeight + 2);
      }
      world.forgetFarFrom(i, i, 2);
    }
  });
  it.each(seeds)('starts players on fairly level ground (seed %i)', (seed) => {
    const world = new World(land(seed));
    const { x, y, z } = world.land.start();
    for (let dx = -4; dx <= 4; dx++) {
      for (let dz = -4; dz <= 4; dz++) expect(Math.abs(top(world, Math.floor(x) + dx, Math.floor(z) + dz) - y)).toBeLessThanOrEqual(2);
    }
    expect(top(world, Math.floor(x), Math.floor(z))).toBe(y);
  });
});

describe('drawing', () => {
  const count = (world: World, cx = 0, cz = 0) => [...visibleSides(world, cx, cz).values()].reduce((n, s) => n + s.getIndex()!.count / 6, 0);
  it('skips sides nobody can see, including between chunks', () => {
    const world = new World(empty);
    world.set(15, 2, 2, BLOCK.stone);
    expect(count(world)).toBe(6);
    world.set(15, 3, 2, BLOCK.wood);
    expect(count(world)).toBe(10);
    world.set(16, 2, 2, BLOCK.stone);
    expect([count(world), count(world, 1)]).toEqual([9, 5]);
  });
  it('points every side outwards, in front of the block', () => {
    const world = new World(empty);
    world.set(1, 1, 1, BLOCK.stone);
    const shape = visibleSides(world, 0, 0).get('stone')!;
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
  it('draws every chunk in view, nearest first', () => {
    const list = nearbyChunks(8);
    expect(list[0]).toEqual({ dx: 0, dz: 0 });
    expect(new Set(list.map((c) => `${c.dx},${c.dz}`)).size).toBe(list.length);
    expect(list).toContainEqual({ dx: 8, dz: 0 });
  });
});
