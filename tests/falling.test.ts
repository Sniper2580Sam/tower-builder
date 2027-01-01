import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { BLOCK } from '../src/world/blocks';
import type { Cell } from '../src/world/collapse';
import { createCollapses, type Happenings } from '../src/world/falling';
import { MATERIAL } from '../src/world/materials';

const { air, rock, wood, stone } = BLOCK;
const DT = 1 / 60;

/** Flat rock up to y 0, with room to build above it. */
class Site {
  cells = new Map<string, number>();
  get(x: number, y: number, z: number): number { return this.cells.get(`${x},${y},${z}`) ?? (y <= 0 ? rock : air); }
  set(x: number, y: number, z: number, block: number): boolean {
    this.cells.set(`${x},${y},${z}`, block);
    return true;
  }
  box(block: number, [x0, y0, z0]: number[], [x1, y1, z1]: number[] = [x0!, y0!, z0!]): Cell[] {
    const cells: Cell[] = [];
    for (let x = x0!; x <= x1!; x++) for (let y = y0!; y <= y1!; y++) for (let z = z0!; z <= z1!; z++) {
      this.set(x, y, z, block);
      cells.push({ x, y, z });
    }
    return cells;
  }
  count(block: number): number { return [...this.cells.values()].filter((b) => b === block).length; }
}

function setUp(t = tuning) {
  const site = new Site();
  const collapses = createCollapses(site, t);
  /** Runs for a while and adds up what happened. */
  const run = (seconds: number): Happenings => {
    const all: Happenings = { warned: [], fell: [], landed: [], broken: [] };
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const now = collapses.step(DT);
      for (const key of Object.keys(all) as (keyof Happenings)[]) (all[key] as unknown[]).push(...now[key]);
    }
    return all;
  };
  return { site, collapses, run };
}

describe('a collapse', () => {
  it('warns first, then drops every block, and they all land on the ground', () => {
    const { site, collapses, run } = setUp();
    site.box(stone, [0, 1, 0], [0, 10, 0]);
    collapses.changed(site.box(air, [0, 1, 0]));
    const early = run(tuning.collapseWarning - 0.1);
    expect([early.warned.length, early.fell.length]).toEqual([9, 0]);
    expect(site.count(stone)).toBe(9);

    const { fell, landed, broken } = run(4);
    expect([fell.length, landed.length, broken.length]).toEqual([9, 9, 0]);
    expect(site.count(stone)).toBe(0);
    expect(landed.every((l) => l.y === 1)).toBe(true);
    // Lowest first, and harder from higher up: weight times distance.
    expect(landed.map((l) => l.force)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((far) => far * MATERIAL[stone]!.weight));
    expect([collapses.pieces.length, collapses.warnings.length]).toEqual([0, 0]);
  });
  it('can be stopped by propping it up in time', () => {
    const { site, collapses, run } = setUp();
    site.box(stone, [0, 1, 0], [0, 5, 0]);
    collapses.changed(site.box(air, [0, 1, 0]));
    run(tuning.collapseWarning / 2);
    collapses.changed(site.box(wood, [0, 1, 0]));
    expect(collapses.warnings).toHaveLength(0);
    expect(run(3).fell).toHaveLength(0);
    expect(site.count(stone)).toBe(4);
  });
  it('is not put off by more digging', () => {
    const { site, collapses, run } = setUp();
    site.box(stone, [0, 1, 0], [0, 5, 0]);
    site.box(stone, [1, 1, 0], [1, 5, 0]);
    site.box(stone, [30, 1, 0], [30, 30, 0]);
    collapses.changed(site.box(air, [0, 1, 0], [1, 1, 0]));
    let fell = 0;
    for (let i = 0; i < 5; i++) {
      fell += run(0.2).fell.length;
      collapses.changed(site.box(air, [30, 30 - i, 0]));
    }
    expect(fell).toBe(8);
  });
  it('gives every block its full warning, even beside one that is about to go', () => {
    const { site, collapses, run } = setUp();
    site.box(stone, [0, 1, 0], [0, 5, 0]);
    site.box(stone, [3, 1, 0], [3, 5, 0]);
    collapses.changed(site.box(air, [0, 1, 0]));
    run(0.5);
    collapses.changed(site.box(air, [3, 1, 0]));
    expect(run(0.5).fell.map((b) => b.x)).toEqual([0, 0, 0, 0]);
    collapses.changed(site.box(stone, [3, 1, 0]));
    expect(run(2).fell).toHaveLength(0);
  });
  it('is not hurried along by a blast somewhere else', () => {
    const { site, collapses, run } = setUp();
    site.box(stone, [0, 1, 0], [0, 5, 0]);
    site.box(stone, [200, 1, 0], [200, 5, 0]);
    collapses.changed(site.box(air, [0, 1, 0]));
    run(0.1);
    collapses.changed(site.box(air, [200, 1, 0]), 0);
    expect(run(0.3).fell.map((b) => b.x)).toEqual([200, 200, 200, 200]);
    expect(run(0.3).fell.map((b) => b.x)).toEqual([0, 0, 0, 0]);
  });
  it('can start at once, for blasts', () => {
    const { site, collapses } = setUp();
    site.box(stone, [0, 1, 0], [0, 5, 0]);
    collapses.changed(site.box(air, [0, 1, 0]), 0);
    expect(collapses.step(DT).fell).toHaveLength(4);
  });
  it('drops a block placed too far from its support', () => {
    const { site, collapses, run } = setUp();
    site.box(wood, [0, 1, 0], [0, 5, 0]);
    site.box(wood, [1, 5, 0], [4, 5, 0]);
    collapses.changed(site.box(wood, [5, 5, 0]));
    const { fell, landed } = run(3);
    expect(fell).toEqual([{ x: 5, y: 5, z: 0, block: wood }]);
    expect(landed[0]!.y).toBe(1);
  });
  it('never goes through a thin floor, however fast', () => {
    const { site, collapses, run } = setUp({ ...tuning, gravity: 5000, maxFallSpeed: 5000 });
    site.box(rock, [0, 60, 0]);
    site.box(rock, [1, 1, 0], [1, 60, 0]);
    site.box(stone, [0, 61, 0], [0, 100, 0]);
    collapses.changed(site.box(air, [0, 61, 0]));
    expect(run(2).landed.every((l) => l.y === 61)).toBe(true);
  });
});

describe('damage', () => {
  /** A wooden floor on posts, with something heavy held above it by a rock arm. */
  function floorUnder(block: number, drop: number) {
    const all = setUp();
    all.site.box(wood, [-1, 1, 0], [-1, 3, 0]);
    all.site.box(wood, [1, 1, 0], [1, 3, 0]);
    all.site.box(wood, [0, 3, 0]);
    all.site.box(block, [0, 4 + drop, 0]);
    all.collapses.changed([{ x: 0, y: 3 + drop, z: 0 }]);
    return all;
  }
  it('smashes a floor if it lands hard enough, and adds up if not', () => {
    const hard = floorUnder(stone, 2);
    const smashed = hard.run(3);
    expect(smashed.broken).toEqual([{ x: 0, y: 3, z: 0, block: wood }]);
    expect(hard.site.get(0, 3, 0)).toBe(air);

    const soft = floorUnder(stone, 1);
    expect(soft.run(3).broken).toHaveLength(0);
    expect(soft.collapses.damaged()).toEqual([{ x: 0, y: 3, z: 0, hurt: 0.5 }]);
    soft.collapses.changed(soft.site.box(stone, [0, 5, 0]));
    expect(soft.run(3).broken).toHaveLength(1);
    expect(soft.collapses.damaged()).toEqual([]);
  });
  it('carries on into another collapse when it breaks a support', () => {
    const { site, collapses, run } = setUp();
    // A beam held up only by a post, which is what gets hit.
    site.box(wood, [0, 1, 0], [0, 3, 0]);
    site.box(wood, [1, 3, 0], [4, 3, 0]);
    collapses.changed(site.box(stone, [0, 12, 0]));
    const { fell, broken } = run(4);
    expect(broken).toContainEqual({ x: 0, y: 3, z: 0, block: wood });
    expect(fell).toHaveLength(5);
    expect(site.count(wood)).toBe(2);
  });
  it('leaves terrain alone, and forgets a block that has been replaced', () => {
    const { site, collapses, run } = setUp();
    collapses.changed(site.box(stone, [0, 40, 0]));
    expect(run(4).broken).toEqual([]);
    expect(site.get(0, 0, 0)).toBe(rock);

    const other = floorUnder(stone, 1);
    other.run(3);
    other.collapses.changed(other.site.box(air, [0, 3, 0]));
    other.collapses.changed(other.site.box(wood, [0, 3, 0]));
    // One light hit, which a new block survives.
    other.collapses.changed(other.site.box(stone, [0, 5, 0]));
    expect(other.run(3).broken).toEqual([]);
  });
  it('is set for every block players can build with', () => {
    for (const material of MATERIAL) if (material?.kind === 'built') expect(material.toughness).toBeGreaterThan(0);
  });
});

it('never leaves an unsupported block behind, whatever is knocked out', async () => {
  const { findFalling } = await import('../src/world/collapse');
  let seed = 7;
  const random = (n: number) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  for (let round = 0; round < 25; round++) {
    const { site, collapses, run } = setUp();
    const all: Cell[] = [];
    for (let i = 0; i < 12; i++) {
      const [x, y, z] = [random(8), 1 + random(10), random(8)];
      all.push(...site.box(random(2) ? wood : stone, [x, 1, z], [x, y, z]), ...site.box(random(2) ? wood : stone, [x, y, z], [x + random(5), y, z + random(3)]));
    }
    collapses.changed(all, 0);
    run(4);
    for (let i = 0; i < 10; i++) {
      const cell = all[random(all.length)]!;
      collapses.changed(site.box(air, [cell.x, cell.y, cell.z]));
      run(0.15);
    }
    run(6);
    expect([collapses.pieces.length, collapses.warnings.length]).toEqual([0, 0]);
    expect(findFalling(site, all)).toEqual([]);
  }
});
