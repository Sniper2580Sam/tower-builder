import { describe, expect, it } from 'vitest';
import { BLOCK } from '../src/world/blocks';
import { blockIndex, CHUNK, HEIGHT } from '../src/world/generate';
import { wildLand } from '../src/world/land';
import { createLight, FULL, lightChunk, SHINES, stopsLight } from '../src/world/light';
import { randomFrom } from '../src/world/noise';
import { World } from '../src/world/world';

const flat = () => new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK * 10), start: () => ({ x: 0, y: 10, z: 0 }) });
/** Floor at 9, walls and a roof, 9 blocks across inside and 4 high, in the middle of a flat world. */
function room() {
  const world = flat();
  for (let x = 2; x <= 12; x++) for (let z = 2; z <= 12; z++) for (let y = 10; y <= 14; y++) {
    if (y === 14 || x === 2 || x === 12 || z === 2 || z === 12) world.set(x, y, z, BLOCK.stone);
  }
  return world;
}
const same = (a: Uint8Array, b: Uint8Array) => a.every((value, i) => value === b[i]);
const look = (world: World) => {
  const light = createLight(world);
  const at = (x: number, y: number, z: number) => light.chunk(x >> 4, z >> 4)[blockIndex(x & 15, y, z & 15)]!;
  return { light, sky: (x: number, y: number, z: number) => at(x, y, z) >> 4, lamp: (x: number, y: number, z: number) => at(x, y, z) & 15 };
};

describe('light', () => {
  it('is full under open sky, and can\'t get into a closed room', () => {
    const { sky } = look(room());
    expect([sky(0, 10, 0), sky(0, HEIGHT - 1, 0), sky(7, 15, 7)]).toEqual([FULL, FULL, FULL]);
    expect([sky(7, 10, 7), sky(3, 13, 3), sky(7, 14, 7)]).toEqual([0, 0, 0]);
  });
  it('comes in through a window and fades with each block', () => {
    const world = room();
    world.set(2, 11, 7, BLOCK.glass);
    const { sky } = look(world);
    expect([2, 3, 4, 7, 11].map((x) => sky(x, 11, 7))).toEqual([14, 13, 12, 9, 5]);
    expect(sky(3, 10, 7)).toBe(12);
    expect(sky(3, 11, 9)).toBe(11);
  });
  it('comes straight down through a hole in the roof at full strength', () => {
    const world = room();
    world.set(7, 14, 7, BLOCK.air);
    const { sky } = look(world);
    expect([13, 12, 11, 10].map((y) => sky(7, y, 7))).toEqual([15, 15, 15, 15]);
    expect([sky(8, 10, 7), sky(9, 10, 8)]).toEqual([14, 12]);
  });
  it('changes as soon as a wall is broken or a hole is filled, and says which chunks look different', () => {
    const world = room();
    const { light, sky } = look(world);
    expect(sky(3, 11, 7)).toBe(0);
    world.set(2, 11, 7, BLOCK.air);
    expect(light.changed([{ x: 2, y: 11, z: 7 }])).toContainEqual([0, 0]);
    expect(sky(3, 11, 7)).toBe(13);
    world.set(2, 11, 7, BLOCK.stone);
    light.changed([{ x: 2, y: 11, z: 7 }]);
    expect(sky(3, 11, 7)).toBe(0);
    // Beside the chunk's edge, the chunk next door can see it too.
    for (const cx of [-1, 0, 1, 2]) for (const cz of [-1, 0, 1]) light.chunk(cx, cz);
    world.set(16, 10, 5, BLOCK.stone);
    expect(light.changed([{ x: 16, y: 10, z: 5 }]).sort()).toEqual([[0, 0], [1, 0]]);
  });
  it('spreads from a lamp, and goes out with it', () => {
    const world = room();
    const { light, lamp, sky } = look(world);
    world.set(7, 10, 7, BLOCK.lamp);
    light.changed([{ x: 7, y: 10, z: 7 }]);
    expect([8, 9, 11].map((x) => lamp(x, 10, 7))).toEqual([13, 12, 10]);
    expect([lamp(0, 10, 7), sky(8, 10, 7)]).toEqual([0, 0]);
    world.set(8, 10, 9, BLOCK.lamp);
    world.set(7, 10, 7, BLOCK.air);
    light.changed([{ x: 7, y: 10, z: 7 }, { x: 8, y: 10, z: 9 }]);
    expect([lamp(8, 10, 8), lamp(7, 10, 7), lamp(8, 10, 9)]).toEqual([13, 11, 14]);
  });
  it('dims under leaves and in water, but never goes black there straight away', () => {
    const world = flat();
    for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) for (let y = 20; y < 23; y++) world.set(x, y, z, BLOCK.oakLeaves);
    for (let y = 1; y < 10; y++) for (let x = 40; x < 60; x++) for (let z = 0; z < 20; z++) world.set(x, y, z, BLOCK.water);
    const { sky } = look(world);
    expect([sky(0, 20, 0), sky(0, 19, 0), sky(0, 10, 0)]).toEqual([12, 11, 2]);
    expect([sky(50, 10, 10), sky(50, 9, 10), sky(50, 5, 10)]).toEqual([15, 13, 5]);
  });

  /** The same rule done the slow, obvious way: keep going over everything until nothing changes. */
  function slowly(world: World, kind: 'sky' | 'lamp', size: number): Map<string, number> {
    const found = new Map<string, number>();
    const get = (x: number, y: number, z: number) => found.get(`${x},${y},${z}`) ?? 0;
    const soaks = (block: number) => (stopsLight(block) ? FULL : block === BLOCK.water ? 2 : block === BLOCK.ice || block === BLOCK.oakLeaves || block === BLOCK.pineLeaves ? 1 : 0);
    for (let again = true; again;) {
      again = false;
      for (let y = 29; y >= 0; y--) for (let x = -size; x < size; x++) for (let z = -size; z < size; z++) {
        const block = world.get(x, y, z);
        const loses = soaks(block);
        let best = kind === 'lamp' ? SHINES[block]! : 0;
        if (loses < FULL) {
          for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
            // Outside what's being looked at, it's open sky above and at the sides.
            const outside = y + dy > 29 || Math.abs(x + dx + 0.5) > size || Math.abs(z + dz + 0.5) > size;
            const from = outside ? (kind === 'sky' && y + dy >= 10 ? FULL : 0) : get(x + dx, y + dy, z + dz);
            const left = kind === 'sky' && dy === 1 && from === FULL && !loses ? FULL : from - Math.max(1, loses);
            best = Math.max(best, left);
          }
        }
        if (best !== get(x, y, z)) { found.set(`${x},${y},${z}`, best); again = true; }
      }
    }
    return found;
  }
  it.each([1, 2, 3])('follows the rule exactly in a messy place (%i)', (seed) => {
    const random = randomFrom(seed);
    const world = flat();
    const kinds = [BLOCK.stone, BLOCK.stone, BLOCK.stone, BLOCK.glass, BLOCK.oakLeaves, BLOCK.water, BLOCK.lamp, BLOCK.air];
    for (let i = 0; i < 9000; i++) world.set(Math.floor(random() * 32) - 16, Math.floor(random() * 15) + 6, Math.floor(random() * 32) - 16, random() < 0.01 ? BLOCK.lamp : kinds[Math.floor(random() * 6)]!);
    const { sky, lamp } = look(world);
    const [slowSky, slowLamp] = [slowly(world, 'sky', 18), slowly(world, 'lamp', 18)];
    for (let y = 0; y < 30; y++) for (let x = -16; x < 16; x++) for (let z = -16; z < 16; z++) {
      const key = `${x},${y},${z}`;
      expect([key, sky(x, y, z), lamp(x, y, z)]).toEqual([key, slowSky.get(key) ?? 0, slowLamp.get(key) ?? 0]);
    }
  });
  it.each([1, 42, 7])('comes out the same after many changes as it does worked out fresh (seed %i)', (seed) => {
    const random = randomFrom(seed);
    const world = new World(wildLand(seed));
    const light = createLight(world);
    const near = [-2, -1, 0, 1];
    for (const cx of near) for (const cz of near) light.chunk(cx, cz);
    const kinds = [BLOCK.air, BLOCK.air, BLOCK.stone, BLOCK.wood, BLOCK.glass, BLOCK.lamp, BLOCK.water, BLOCK.oakLeaves];
    for (let round = 0; round < 40; round++) {
      // Anything from one block to a whole collapse, in and around the ground.
      const many = [1, 1, 5, 60, 600][round % 5]!;
      const [mx, mz] = [Math.floor(random() * 30) - 15, Math.floor(random() * 30) - 15];
      const cells = Array.from({ length: many }, () => ({ x: mx + Math.floor((random() - 0.5) * 12), y: 35 + Math.floor(random() * 40), z: mz + Math.floor((random() - 0.5) * 12) }));
      for (const { x, y, z } of cells) world.set(x, y, z, kinds[Math.floor(random() * kinds.length)]!);
      const before = new Map(near.flatMap((cx) => near.map((cz) => [`${cx},${cz}`, light.chunk(cx, cz).slice()] as const)));
      const told = new Set(light.changed(cells).map(String));
      for (const cx of near) for (const cz of near) {
        const now = light.chunk(cx, cz);
        expect(same(now, lightChunk(world, cx, cz))).toBe(true);
        if (!same(now, before.get(`${cx},${cz}`)!)) expect(told.has(`${cx},${cz}`)).toBe(true);
      }
    }
  });
  it('is quick enough to keep up', () => {
    const world = new World(wildLand(1));
    const light = createLight(world);
    for (let cx = -6; cx < 6; cx++) for (let cz = -6; cz < 6; cz++) world.chunk(cx, cz);
    const start = performance.now();
    for (let cx = -5; cx < 5; cx++) for (let cz = -5; cz < 5; cz++) light.chunk(cx, cz);
    const each = (performance.now() - start) / 100;
    // A roof 30 blocks wide goes up in one go, and then comes down again.
    const roof = Array.from({ length: 900 }, (_, i) => ({ x: (i % 30) - 15, y: 80, z: Math.floor(i / 30) - 15 }));
    const time = (block: number) => { for (const { x, y, z } of roof) world.set(x, y, z, block); const from = performance.now(); light.changed(roof); return performance.now() - from; };
    const [up, down] = [time(BLOCK.stone), time(BLOCK.air)];
    console.log(`light: ${each.toFixed(1)} ms a chunk, roof up ${up.toFixed(0)} ms, down ${down.toFixed(0)} ms`);
    expect(each).toBeLessThan(25);
    expect(Math.max(up, down)).toBeLessThan(400);
  });
});
