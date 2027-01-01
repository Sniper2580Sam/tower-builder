import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import tuning from '../src/data/tuning.json';
import { visibleSides } from '../src/render/blocks';
import { generate, startPoint } from '../src/world/generate';
import { createWorld, getBlock, setBlock, solidIn } from '../src/world/world';

const t = tuning.terrain;
const seeds = [0, 1, 2, 3, 42, 999, -5, 123456789];

describe('world', () => {
  it('remembers each block separately', () => {
    const world = createWorld(4, 6);
    expect(setBlock(world, 1, 2, 3, 'wood')).toBe(true);
    expect(getBlock(world, 1, 2, 3)).toBe('wood');
    expect(world.cells.filter((c) => c !== 0)).toHaveLength(1);
    setBlock(world, 1, 2, 3, 'air');
    expect(world.cells.every((c) => c === 0)).toBe(true);
  });
  it('ignores changes outside the world', () => {
    const world = createWorld(4, 6);
    for (const [x, y, z] of [[-1, 0, 0], [4, 0, 0], [0, -1, 0], [0, 6, 0], [0, 0, -1], [0, 0, 4]] as const) {
      expect(setBlock(world, x, y, z, 'stone')).toBe(false);
      expect(getBlock(world, x, y, z)).toBe('air');
    }
    expect(world.cells.every((c) => c === 0)).toBe(true);
  });
  it('holds players in at the sides and bottom, with open sky above', () => {
    const isSolid = solidIn(createWorld(4, 6));
    expect([isSolid(-1, 3, 0), isSolid(4, 99, 0), isSolid(0, 3, -1), isSolid(0, 3, 4), isSolid(0, -1, 0)]).toEqual(Array(5).fill(true));
    expect([isSolid(0, 0, 0), isSolid(0, 99, 0)]).toEqual([false, false]);
  });
});

describe('generated terrain', () => {
  it('is the same for the same seed, and different for another', () => {
    for (const seed of seeds) expect(generate(seed, t).cells).toEqual(generate(seed, t).cells);
    expect(new Set(seeds.map((seed) => generate(seed, t).cells.join(''))).size).toBe(seeds.length);
  });
  it.each(seeds)('can be walked everywhere inside the cliffs, from the start (seed %i)', (seed) => {
    const world = generate(seed, t);
    const isSolid = solidIn(world);
    const top = (x: number, z: number) => {
      let y = t.height;
      while (!isSolid(x, y - 1, z)) y--;
      return y;
    };
    const near = t.cliffWidth;
    const far = t.size - 1 - t.cliffWidth;
    let lowest = Infinity;
    let highest = 0;
    for (let z = near; z <= far; z++) {
      for (let x = near; x <= far; x++) {
        const here = top(x, z);
        lowest = Math.min(lowest, here);
        highest = Math.max(highest, here);
        expect(getBlock(world, x, here - 1, z)).toBe('grass');
        for (let y = 0; y < here; y++) expect(isSolid(x, y, z)).toBe(true);
        if (x < far) expect(Math.abs(here - top(x + 1, z))).toBeLessThanOrEqual(1);
        if (z < far) expect(Math.abs(here - top(x, z + 1))).toBeLessThanOrEqual(1);
      }
    }
    expect(highest - lowest).toBeGreaterThanOrEqual(4);
    expect(lowest).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < t.size; i++) {
      for (const [x, z] of [[i, near - 1], [i, far + 1], [near - 1, i], [far + 1, i]] as const) expect(top(x, z)).toBeGreaterThanOrEqual(highest + 2);
    }
    const start = startPoint(t);
    expect(top(Math.floor(start.x), Math.floor(start.z))).toBe(start.y);
  });
});

describe('drawing', () => {
  const sides = (world: ReturnType<typeof createWorld>) => [...visibleSides(world).values()].reduce((n, s) => n + s.getIndex()!.count / 6, 0);
  it('skips sides nobody can see', () => {
    const world = createWorld(5, 5);
    setBlock(world, 2, 2, 2, 'stone');
    expect(sides(world)).toBe(6);
    setBlock(world, 2, 3, 2, 'wood');
    expect(sides(world)).toBe(10);
  });
  it('points every side outwards, in front of the block', () => {
    const world = createWorld(3, 3);
    setBlock(world, 1, 1, 1, 'stone');
    const shape = visibleSides(world).get('stone')!;
    const [p, n, index] = [shape.getAttribute('position'), shape.getAttribute('normal'), shape.getIndex()!];
    for (let i = 0; i < index.count; i += 3) {
      const corner = (k: number) => new Vector3().fromBufferAttribute(p, index.getX(i + k));
      const a = corner(0);
      const normal = new Vector3().fromBufferAttribute(n, index.getX(i));
      const facing = corner(1).sub(a).cross(corner(2).sub(a));
      expect(facing.distanceTo(normal)).toBeCloseTo(0);
      // Half a block out from the middle of the block, which is at 1.5.
      expect(a.sub(new Vector3(1.5, 1.5, 1.5)).dot(normal)).toBeCloseTo(0.5);
    }
  });
});
