import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createPlayer } from '../src/players/player';
import { type Blast, blastForce, blastReach, createTnt, throwPlayer } from '../src/players/tnt';
import { BLOCK } from '../src/world/blocks';
import { type Cell, findFalling } from '../src/world/collapse';
import { createCollapses } from '../src/world/falling';
import { MATERIAL } from '../src/world/materials';
import { formOf, SHAPE } from '../src/world/shapes';

const { air, rock, wood, stone, tnt } = BLOCK;
const DT = 1 / 60;

/** Rock up to y 9, with room to build above it. */
class Site {
  cells = new Map<string, number>();
  get(x: number, y: number, z: number): number { return this.cells.get(`${x},${y},${z}`) ?? (y >= 0 && y < 10 ? rock : air); }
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
}

function setUp() {
  const site = new Site();
  const collapses = createCollapses(site, tuning);
  const bombs = createTnt(site, collapses, tuning);
  const run = (seconds: number) => {
    const blasts: (Blast & { time: number })[] = [];
    let fell = 0;
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const happened = collapses.step(DT);
      fell += happened.fell.length;
      for (const blast of bombs.step(DT)) blasts.push({ ...blast, time: i * DT });
    }
    return { blasts, fell };
  };
  return { site, collapses, bombs, run };
}

describe('lighting TNT', () => {
  it('goes off once, when the fuse runs out', () => {
    const { site, bombs, run } = setUp();
    site.box(tnt, [0, 10, 0]);
    expect(run(tuning.tntFuse + 1).blasts).toHaveLength(0);
    expect(bombs.light({ x: 0, y: 10, z: 0 })).toBe(true);
    expect(bombs.light({ x: 0, y: 10, z: 0 })).toBe(false);
    expect(run(tuning.tntFuse - 0.1).blasts).toHaveLength(0);
    expect(run(3).blasts).toHaveLength(1);
    expect(site.get(0, 10, 0)).toBe(air);
  });
  it('only works on TNT, and not on anything else', () => {
    const { site, bombs } = setUp();
    site.box(wood, [0, 10, 0]);
    expect(bombs.light({ x: 0, y: 10, z: 0 })).toBe(false);
    expect(bombs.light({ x: 5, y: 10, z: 0 })).toBe(false);
    expect(bombs.fuses).toHaveLength(0);
  });
});

describe('a blast', () => {
  it('clears what was built near it, digs less of the ground, and leaves the rest', () => {
    const { site, bombs, run } = setUp();
    site.box(stone, [-8, 10, 1], [8, 10, 1]);
    site.box(tnt, [0, 10, 0]);
    bombs.light({ x: 0, y: 10, z: 0 });
    run(4);
    const wall = Array.from({ length: 17 }, (_, i) => site.get(i - 8, 10, 1) === stone);
    // The edges are ragged, so a block near the limit can go either way.
    const [least, most] = [1 - tuning.blastRagged / 2, 1 + tuning.blastRagged / 2].map((share) => blastReach(stone, 0, tuning) * share);
    wall.forEach((stands, i) => {
      const far = Math.hypot(i - 8, 1);
      if (far <= 1 || far < least!) expect(stands).toBe(false);
      if (far > most!) expect(stands).toBe(true);
    });
    expect([site.get(0, 9, 0), site.get(0, 6, 0)]).toEqual([air, rock]);
  });
  it('reaches less far into tougher blocks, and never further than into wood', () => {
    const reach = (block: number, form = 0) => blastReach(block, form, tuning);
    expect([reach(wood), reach(tnt), reach(BLOCK.glass), reach(BLOCK.oakLog), reach(BLOCK.oakLeaves)]).toEqual(Array(5).fill(tuning.blastRadius));
    for (const soft of [BLOCK.grass, BLOCK.dirt, BLOCK.sand, BLOCK.snow, BLOCK.ice]) expect(reach(soft)).toBe(tuning.blastDigs);
    for (const hard of [rock, BLOCK.limestone, BLOCK.basalt]) expect(reach(hard)).toBe(tuning.blastDigsRock);
    expect(reach(rock)).toBeLessThan(reach(BLOCK.dirt));
    // Whatever touches the TNT, corner to corner too.
    expect(reach(stone)).toBeGreaterThan(Math.SQRT2);
    expect(reach(stone)).toBeLessThan(2);
    // One is never enough for these, however close it is.
    expect([reach(BLOCK.fortified), reach(BLOCK.iron)]).toEqual([0, 0]);
    expect(reach(stone, formOf(SHAPE.slab))).toBeGreaterThan(reach(stone));
    for (let block = 1; block < MATERIAL.length; block++) if (MATERIAL[block]) expect(reach(block)).toBeLessThanOrEqual(tuning.blastRadius);
  });
  it('damages what it leaves standing, and the next one carries on from there', () => {
    const needed = (block: number, far: number) => {
      const { site, collapses, bombs, run } = setUp();
      site.box(block, [-9, 10, 0], [-far, 12, 0]);
      let [used, last] = [0, 0];
      for (; site.get(-far, 10, 0) === block && used < 20; used++) {
        site.box(rock, [-far + 1, 0, -6], [9, 9, 6]);
        site.box(tnt, [0, 10, 0]);
        bombs.light({ x: 0, y: 10, z: 0 });
        run(4);
        // It never heals by itself.
        run(30);
        const now = collapses.damaged().find(({ x, y, z }) => x === -far && y === 10 && z === 0)?.hurt ?? 1;
        expect(now).toBeGreaterThan(last);
        last = now;
      }
      return used;
    };
    // Right beside it, and a few blocks away.
    expect([wood, stone, BLOCK.fortified, BLOCK.iron].map((block) => needed(block, 1))).toEqual([1, 1, 2, 3]);
    expect(needed(wood, 3)).toBe(1);
    expect(needed(stone, 3)).toBeGreaterThan(1);
    expect(needed(BLOCK.iron, 3)).toBeGreaterThan(needed(stone, 3));
  });
  it('hits harder the closer it is, up to a limit, and does nothing to what is out of reach', () => {
    const hits = [0, 1, 2, 3, 4].map((far) => blastForce(far, tuning));
    expect(hits[0]).toBe(tuning.blastMost);
    expect(hits[1]).toBe(tuning.blastMost);
    for (let far = 2; far <= 4; far++) expect(hits[far]!).toBeLessThan(hits[far - 1]!);
    expect(hits[4]).toBeCloseTo(tuning.blastBreaks);
    expect(blastForce(4.01, tuning)).toBe(0);
  });
  it('takes more TNT to get through iron than stone, and through stone than wood', () => {
    const needed = (block: number) => {
      const { site, bombs, run } = setUp();
      site.box(block, [-9, 10, 1], [9, 16, 3]);
      const open = () => [1, 2, 3].every((z) => site.get(0, 10, z) === air && site.get(0, 11, z) === air);
      let used = 0;
      for (; !open() && used < 9; used++) {
        let z = 0;
        while (z < 2 && site.get(0, 10, z + 1) === air) z++;
        site.box(rock, [-9, 0, -9], [9, 9, 9]);
        site.box(tnt, [0, 10, z]);
        bombs.light({ x: 0, y: 10, z });
        run(6);
      }
      return used;
    };
    const [throughWood, throughStone, throughIron] = [needed(wood), needed(stone), needed(BLOCK.iron)];
    expect(throughWood).toBe(1);
    expect(throughStone).toBeGreaterThan(throughWood!);
    expect(throughIron).toBeGreaterThan(throughStone!);
    // Fortified stone is between the two.
    const fortified = needed(BLOCK.fortified);
    expect(fortified).toBeGreaterThan(throughStone!);
    expect(fortified).toBeLessThan(throughIron!);
  });
  it('brings down what it leaves without support, with more TNT for a stone tower than a wooden one', () => {
    const topple = (block: number, at: number[][]) => {
      const { site, collapses, bombs, run } = setUp();
      const tower = site.box(block, [-1, 10, -1], [1, 40, 1]);
      for (const spot of at) {
        site.box(tnt, spot);
        bombs.light({ x: spot[0]!, y: spot[1]!, z: spot[2]! });
      }
      const { fell } = run(8);
      expect([collapses.pieces.length, collapses.warnings.length]).toEqual([0, 0]);
      return { fell, left: tower.filter((c) => site.get(c.x, c.y, c.z) !== air).length };
    };
    const one = topple(wood, [[2, 10, 0]]);
    expect(one.fell).toBeGreaterThan(200);
    expect(one.left).toBe(0);
    expect(topple(stone, [[2, 10, 0]]).left).toBeGreaterThan(200);
    const two = topple(stone, [[2, 10, 0], [-2, 10, 0]]);
    expect(two.fell).toBeGreaterThan(200);
    expect(two.left).toBe(0);
  });
  it('sets off TNT nearby a moment later, throws it first, and leaves the rest alone', () => {
    const { site, bombs, run } = setUp();
    for (let i = 0; i < 5; i++) site.box(tnt, [i * 2, 10, 0]);
    site.box(tnt, [30, 10, 0]);
    bombs.light({ x: 0, y: 10, z: 0 });
    const { blasts } = run(8);
    expect(blasts).toHaveLength(5);
    const [soonest, latest] = tuning.tntCatches as [number, number];
    expect(blasts[1]!.time - blasts[0]!.time).toBeGreaterThan(soonest - 0.05);
    expect(blasts[2]!.time - blasts[0]!.time).toBeLessThan(latest + 0.05);
    // They didn't go off where they were put.
    expect(blasts.slice(1).some(({ at }) => at.x % 2 !== 0 || at.y !== 10 || at.z !== 0)).toBe(true);
    expect(site.get(30, 10, 0)).toBe(tnt);
  });
  /** The hole one charge leaves in the middle of a lot of one kind of land, as a list of blocks from its middle. */
  const hole = (block: number, at: Cell, seed = 1) => {
    const site = { get: (x: number, y: number, z: number) => cells.get(`${x},${y},${z}`) ?? block, set: (x: number, y: number, z: number, to: number) => { cells.set(`${x},${y},${z}`, to); return true; } };
    const cells = new Map([[`${at.x},${at.y},${at.z}`, tnt as number]]);
    const bombs = createTnt(site, createCollapses(site, tuning), tuning, undefined, seed);
    bombs.light(at);
    const gone: Cell[] = [];
    for (let i = 0; i < 60 * (tuning.tntFuse + 1); i++) for (const blast of bombs.step(DT)) gone.push(...blast.gone);
    return gone.map(({ x, y, z }) => ({ x: x - at.x, y: y - at.y, z: z - at.z }));
  };
  const places = Array.from({ length: 40 }, (_, i) => ({ x: i * 7 - 90, y: 20 + (i % 9), z: i * 13 - 200 }));
  const words = (cells: Cell[]) => cells.map(({ x, y, z }) => `${x},${y},${z}`).sort().join(' ');
  it('leaves a different hole every time, but the same one for everyone in that world', () => {
    expect(new Set(places.map((at) => words(hole(BLOCK.dirt, at)))).size).toBe(places.length);
    expect(words(hole(BLOCK.dirt, places[3]!))).toBe(words(hole(BLOCK.dirt, places[3]!)));
    expect(words(hole(BLOCK.dirt, places[3]!, 2))).not.toBe(words(hole(BLOCK.dirt, places[3]!)));
  });
  it('leaves a lumpy hole, never a neat ball, and never far bigger or smaller than usual', () => {
    for (const at of places) {
      const cells = hole(BLOCK.dirt, at);
      const ball = (4 / 3) * Math.PI * tuning.blastDigs ** 3;
      expect(cells.length / ball).toBeGreaterThan(0.55);
      expect(cells.length / ball).toBeLessThan(1.7);
      // A ball reaches as far one way as the other.
      const ways = [(c: Cell) => c.x, (c: Cell) => -c.x, (c: Cell) => c.y, (c: Cell) => -c.y, (c: Cell) => c.z, (c: Cell) => -c.z].map((along) => cells.reduce((sum, c) => sum + Math.max(0, along(c)), 0));
      expect(Math.max(...ways) / Math.min(...ways)).toBeGreaterThan(1.15);
    }
  });
  it('digs further into soil than into rock', () => {
    const size = (block: number) => places.reduce((sum, at) => sum + hole(block, at).length, 0) / places.length;
    expect(size(BLOCK.dirt) / size(rock)).toBeGreaterThan(2);
  });
  it('never leaves a speck of land hanging in the hole', () => {
    for (const at of places) {
      const gone = new Set(words(hole(BLOCK.dirt, at)).split(' '));
      for (const one of gone) {
        const [x, y, z] = one.split(',').map(Number) as [number, number, number];
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
          const [a, b, c] = [x + dx, y + dy, z + dz];
          if (gone.has(`${a},${b},${c}`)) continue;
          expect([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([i, j, k]) => !gone.has(`${a + i!},${b + j!},${c + k!}`))).toBe(true);
        }
      }
    }
  });
  it('leaves water alone', () => {
    const { site, bombs, run } = setUp();
    const lake = site.box(BLOCK.water, [1, 8, -5], [5, 9, 5]);
    site.box(tnt, [0, 10, 0]);
    bombs.light({ x: 0, y: 10, z: 0 });
    expect(run(4).blasts).toHaveLength(1);
    expect(lake.every((c) => site.get(c.x, c.y, c.z) === BLOCK.water)).toBe(true);
  });
  it.each([1, 2])('brings the whole crown down when it destroys a trunk, and leaves the next tree standing (%i at once)', (charges) => {
    const { site, bombs, run } = setUp();
    const grow = (x: number) => {
      const leaves = site.box(BLOCK.oakLeaves, [x - 4, 13, -4], [x + 4, 16, 4]);
      site.box(BLOCK.oakLog, [x, 10, 0], [x, 14, 0]);
      return leaves;
    };
    // The two crowns touch.
    const near = grow(0);
    const next = grow(9);
    for (let i = 0; i < charges; i++) site.box(tnt, [-1 - i, 10, 0]);
    for (let i = 0; i < charges; i++) bombs.light({ x: -1 - i, y: 10, z: 0 });
    run(8);
    const left = (leaves: Cell[]) => leaves.filter((c) => site.get(c.x, c.y, c.z) === BLOCK.oakLeaves).length;
    // A few at the corners can belong to the next tree now.
    expect(left(near)).toBeLessThan(near.length * 0.04);
    expect(left(next)).toBeGreaterThan(next.length * 0.8);
    expect(site.get(9, 14, 0)).toBe(BLOCK.oakLog);
  });
  it('never opens the bottom of the world', () => {
    const { site, bombs, run } = setUp();
    site.box(tnt, [0, 1, 0]);
    bombs.light({ x: 0, y: 1, z: 0 });
    run(4);
    expect(site.get(0, 0, 0)).toBe(rock);
  });
});

describe('lit TNT', () => {
  const onPost = () => {
    const all = setUp();
    all.site.box(wood, [0, 10, 0], [0, 15, 0]);
    all.site.box(tnt, [0, 16, 0]);
    return all;
  };
  const middle = (bombs: ReturnType<typeof setUp>['bombs']) => bombs.fuses.map(({ x, y, z }) => ({ x: x + 0.5, y, z: z + 0.5 }))[0]!;
  it('comes loose, so the block is gone at once and has to be redrawn', () => {
    const { site, bombs } = onPost();
    bombs.light({ x: 0, y: 16, z: 0 });
    expect(site.get(0, 16, 0)).toBe(air);
    expect(bombs.loosened()).toEqual([{ x: 0, y: 16, z: 0 }]);
    expect(bombs.loosened()).toEqual([]);
  });
  it('falls when nothing holds it, and goes off when its fuse runs out, not when it lands', () => {
    const { site, collapses, bombs, run } = onPost();
    bombs.light({ x: 0, y: 16, z: 0 });
    collapses.changed(site.box(air, [0, 10, 0], [0, 15, 0]));
    expect(run(tuning.tntFuse - 0.2).blasts).toHaveLength(0);
    expect(middle(bombs).y).toBeCloseTo(10, 1);
    const { blasts } = run(1);
    expect(blasts.map((b) => b.at)).toEqual([{ x: 0, y: 10, z: 0 }]);
  });
  it('lets go of what it was holding up', () => {
    const { site, bombs, run } = setUp();
    site.box(tnt, [0, 10, 0]);
    site.box(wood, [0, 11, 0], [0, 13, 0]);
    bombs.light({ x: 0, y: 10, z: 0 });
    expect(run(tuning.tntFuse - 0.5)).toMatchObject({ fell: 3, blasts: [] });
  });
  it('is thrown by another blast, bounces off walls and never ends up inside one', () => {
    for (let gap = 5; gap < 12; gap++) {
      const { site, bombs, run } = setUp();
      site.box(BLOCK.iron, [gap, 10, -12], [gap, 24, 12]);
      site.box(tnt, [0, 10, 0]);
      bombs.light({ x: 0, y: 10, z: 0 });
      run(0.5);
      site.box(tnt, [-2, 10, 0]);
      site.box(tnt, [2, 10, 0]);
      bombs.light({ x: 2, y: 10, z: 0 });
      let furthest = 0;
      for (let i = 0; i < 60 * 4; i++) {
        bombs.step(DT);
        for (const { x, y, z } of bombs.fuses) {
          expect(site.get(Math.floor(x + 0.5), Math.floor(y + 0.5), Math.floor(z + 0.5))).toBe(air);
          expect(x + 0.95).toBeLessThan(gap + 1e-3);
          furthest = Math.max(furthest, Math.hypot(x - 2, z));
        }
      }
      expect(furthest).toBeGreaterThan(1.5);
    }
  });
  it('goes off if something heavy falls on it, but not under what was resting on it', () => {
    const drop = (from: number) => {
      const { site, collapses, bombs, run } = setUp();
      site.box(tnt, [0, 10, 0]);
      site.box(stone, [0, from, 0]);
      bombs.light({ x: 0, y: 10, z: 0 });
      collapses.changed([{ x: 0, y: from - 1, z: 0 }], 0);
      return run(tuning.tntFuse - 1).blasts.length;
    };
    expect(drop(11)).toBe(0);
    expect(drop(16)).toBe(1);
  });
  it('can be put out by hitting it, nearest first', () => {
    const { site, bombs, run } = setUp();
    site.box(tnt, [0, 10, 0]);
    site.box(tnt, [3, 10, 0]);
    for (const x of [0, 3]) bombs.light({ x, y: 10, z: 0 });
    const eye = { x: -3, y: 10.5, z: 0.5 };
    expect(bombs.douse(eye, { x: 0, y: 1, z: 0 }, 5)).toBeNull();
    expect(bombs.douse(eye, { x: 1, y: 0, z: 0 }, 2)).toBeNull();
    expect(bombs.douse(eye, { x: 1, y: 0, z: 0 }, 5)?.x).toBeCloseTo(0);
    expect(run(4).blasts.map(({ at }) => at.x)).toEqual([3]);
  });
  it('does the same for everyone in the same world', () => {
    const chain = () => {
      const { site, bombs, run } = setUp();
      site.box(tnt, [0, 10, 0], [3, 11, 2]);
      bombs.light({ x: 0, y: 10, z: 0 });
      return run(8).blasts.map(({ at, time }) => [at, time]);
    };
    expect(chain()).toEqual(chain());
    expect(chain()).toHaveLength(24);
  });
  it('just breaks if it falls without being lit', () => {
    const { site, collapses, run } = onPost();
    collapses.changed(site.box(air, [0, 10, 0], [0, 15, 0]));
    expect(run(4).blasts).toHaveLength(0);
  });
});

it('never leaves anything floating after random blasts', () => {
  let seed = 11;
  const random = (n: number) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  for (let round = 0; round < 15; round++) {
    const { site, collapses, bombs, run } = setUp();
    const all: Cell[] = [];
    for (let i = 0; i < 14; i++) {
      const [x, y, z] = [random(12), 10 + random(10), random(12)];
      all.push(...site.box(random(2) ? wood : stone, [x, 10, z], [x, y, z]), ...site.box(random(2) ? wood : stone, [x, y, z], [x + random(5), y, z + random(3)]));
    }
    const charges = Array.from({ length: 4 }, () => site.box(tnt, [random(12), 10, random(12)])[0]!);
    all.push(...charges);
    collapses.changed(all, 0);
    run(3);
    for (const c of charges) bombs.light(c);
    run(9);
    expect([collapses.pieces.length, bombs.fuses.length]).toEqual([0, 0]);
    expect(findFalling(site, all)).toEqual([]);
  }
});

describe('being near a blast', () => {
  const blast: Blast = { at: { x: 0, y: 10, z: 0 }, gone: [] };
  it('throws players away and up, less with distance, and not at all far off', () => {
    const near = throwPlayer(createPlayer({ x: 2.5, y: 10, z: 0.5 }), blast, tuning);
    const further = throwPlayer(createPlayer({ x: 5.5, y: 10, z: 0.5 }), blast, tuning);
    expect(near.vx).toBeGreaterThan(further.vx);
    expect(further.vx).toBeGreaterThan(0);
    expect(near.vy).toBeGreaterThan(0);
    const far = createPlayer({ x: 20, y: 10, z: 0 });
    expect(throwPlayer(far, blast, tuning)).toBe(far);
  });
  it('copes with standing right on top of it', () => {
    const { vx, vy, vz } = throwPlayer(createPlayer({ x: 0.5, y: 9.6, z: 0.5 }), blast, tuning);
    expect([vx, vy, vz].every(Number.isFinite)).toBe(true);
  });
});
