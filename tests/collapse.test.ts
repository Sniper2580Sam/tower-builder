import { describe, expect, it } from 'vitest';
import { BLOCK } from '../src/world/blocks';
import { collapse, findFalling, type Cell, type Changed, type FallingBlock } from '../src/world/collapse';
import { MATERIAL } from '../src/world/materials';

const { air, dirt, rock, wood, stone, oakLog, oakLeaves } = BLOCK;

/** A small world of flat rock up to y 0, with room to build above it. */
class Site {
  cells = new Map<string, number>();
  constructor(readonly floor = true) {}
  get(x: number, y: number, z: number): number {
    return this.cells.get(`${x},${y},${z}`) ?? (this.floor && y === 0 ? rock : air);
  }
  set(x: number, y: number, z: number, block: number): boolean {
    this.cells.set(`${x},${y},${z}`, block);
    return true;
  }
  /** Fills a box, corners included, and returns its cells. */
  box(block: number, [x0, y0, z0]: number[], [x1, y1, z1]: number[] = [x0!, y0!, z0!]): Cell[] {
    const cells: Cell[] = [];
    for (let x = x0!; x <= x1!; x++) for (let y = y0!; y <= y1!; y++) for (let z = z0!; z <= z1!; z++) {
      this.set(x, y, z, block);
      cells.push({ x, y, z });
    }
    return cells;
  }
}
const places = (falling: FallingBlock[]) => falling.map((b) => `${b.x},${b.y},${b.z}`).sort();
const listed = (cells: Cell[]) => cells.map((c) => `${c.x},${c.y},${c.z}`).sort();

describe('standing up', () => {
  it('lets a pillar be any height, and drops all of it when the base goes', () => {
    const site = new Site();
    const pillar = site.box(stone, [0, 1, 0], [0, 100, 0]);
    expect(findFalling(site, pillar)).toEqual([]);
    expect(places(findFalling(site, site.box(air, [0, 1, 0])))).toEqual(listed(pillar.slice(1)));
  });
  it.each([['wood', wood, 4], ['stone', stone, 2]])('lets %s reach its span from a pillar and no further', (_name, block, span) => {
    const site = new Site();
    site.box(block, [0, 1, 0], [0, 5, 0]);
    const beam = site.box(block, [1, 5, 0], [span + 2, 5, 0]);
    expect(places(findFalling(site, beam))).toEqual(listed(beam.slice(span)));
  });
  it('doubles the reach of a bridge held at both ends', () => {
    const site = new Site();
    site.box(wood, [0, 1, 0], [0, 5, 0]);
    site.box(wood, [9, 1, 0], [9, 5, 0]);
    const deck = site.box(wood, [1, 5, 0], [8, 5, 0]);
    expect(findFalling(site, deck)).toEqual([]);
    // Cutting one end leaves the other holding only its own four.
    const cut = site.box(air, [9, 1, 0], [9, 5, 0]);
    expect(places(findFalling(site, cut))).toEqual(['5,5,0', '6,5,0', '7,5,0', '8,5,0']);
  });
  it('looks far enough to find the other end of a bridge', () => {
    // The search has to reach twice the longest span. One column less and this wrongly drops block 4 as well.
    const site = new Site();
    site.box(wood, [0, 1, 0], [0, 5, 0]);
    site.box(wood, [8, 1, 0], [8, 5, 0]);
    site.box(wood, [1, 5, 0], [7, 5, 0]);
    expect(places(findFalling(site, site.box(air, [0, 1, 0], [0, 5, 0])))).toEqual(['1,5,0', '2,5,0', '3,5,0']);
  });
  it('gains no reach by stepping upwards', () => {
    const site = new Site();
    site.box(wood, [0, 1, 0], [0, 5, 0]);
    const stairs = [1, 2, 3, 4, 5].flatMap((i) => site.box(wood, [i, i + 4, 0], [i, i + 5, 0]));
    expect(places(findFalling(site, stairs))).toEqual(['5,10,0', '5,9,0']);
  });
  it('lets wood carry stone, which uses up reach faster', () => {
    const site = new Site();
    site.box(wood, [0, 1, 0], [0, 5, 0]);
    site.box(wood, [1, 5, 0], [2, 5, 0]);
    // Two steps along wood is half its reach. One step of stone uses the other half, and a second is too far.
    const top = site.box(stone, [2, 6, 0], [4, 6, 0]);
    expect(places(findFalling(site, top))).toEqual(['4,6,0']);
  });
  it('holds nothing up from above', () => {
    const site = new Site();
    site.box(stone, [0, 1, 0], [0, 5, 0]);
    site.box(stone, [1, 5, 0]);
    expect(places(findFalling(site, site.box(stone, [1, 4, 0], [1, 4, 0])))).toEqual([]);
    expect(places(findFalling(site, site.box(stone, [2, 4, 0], [2, 4, 0])))).toEqual([]);
    site.box(air, [1, 4, 0]);
    expect(places(findFalling(site, [{ x: 1, y: 4, z: 0 }]))).toEqual(['2,4,0']);
  });
  it('builds out from a cliff', () => {
    const site = new Site();
    site.box(rock, [0, 1, 0], [0, 10, 0]);
    const ledge = site.box(stone, [1, 8, 0], [3, 8, 0]);
    expect(places(findFalling(site, ledge))).toEqual(['3,8,0']);
  });
});

describe('sieges', () => {
  it('drops the middle of a wall when a wide enough hole is blown under it', () => {
    const wall = () => {
      const site = new Site();
      site.box(stone, [0, 1, 0], [20, 6, 0]);
      return site;
    };
    const small = wall();
    expect(findFalling(small, small.box(air, [8, 1, 0], [11, 1, 0]))).toEqual([]);
    const large = wall();
    const falling = findFalling(large, large.box(air, [8, 1, 0], [13, 1, 0]));
    // Two blocks at each side of the hole still reach. The two in the middle come down, all the way up.
    expect(places(falling)).toEqual(listed(wall().box(air, [10, 2, 0], [11, 6, 0])));
  });
  it('keeps a gate arch up until a side goes', () => {
    const site = new Site();
    site.box(stone, [0, 1, 0], [6, 7, 0]);
    // Five across is one too many for stone. Four across holds.
    expect(places(findFalling(site, site.box(air, [1, 1, 0], [5, 4, 0])))).toEqual(['3,5,0', '3,6,0', '3,7,0']);
    const arch = new Site();
    arch.box(stone, [0, 1, 0], [5, 7, 0]);
    expect(findFalling(arch, arch.box(air, [1, 1, 0], [4, 4, 0]))).toEqual([]);
    expect(findFalling(arch, arch.box(air, [0, 1, 0], [0, 1, 0])).length).toBeGreaterThan(0);
  });
  it('brings a whole tower down when every support goes, and keeps only what one good corner can reach', () => {
    const build = () => {
      const site = new Site();
      site.box(wood, [0, 1, 0], [6, 20, 6]);
      site.box(air, [1, 1, 1], [5, 19, 5]);
      return site;
    };
    const tower = build();
    const all = findFalling(tower, tower.box(air, [0, 1, 0], [6, 1, 6]));
    expect(all.length).toBe(18 * 24 + 49);
    const corner = build();
    const some = findFalling(corner, [...corner.box(air, [1, 1, 0], [6, 1, 6]), ...corner.box(air, [0, 1, 1], [0, 1, 6])]);
    expect(some.length).toBeGreaterThan(0);
    expect(some.every((b) => b.x + b.z > 4)).toBe(true);
  });
  it('takes the fallen blocks out of the world, and leaves nothing else to fall', () => {
    const site = new Site();
    site.box(wood, [0, 1, 0], [0, 5, 0]);
    site.box(wood, [1, 5, 0], [4, 5, 0]);
    const broken = site.box(air, [0, 3, 0]);
    const fallen = collapse(site, broken);
    expect(fallen.map((b) => b.y)).toEqual([4, 5, 5, 5, 5, 5]);
    expect(site.get(4, 5, 0)).toBe(air);
    expect(findFalling(site, [...broken, ...fallen])).toEqual([]);
  });
});

describe('terrain', () => {
  it('never caves in, however it is dug', () => {
    const site = new Site();
    site.box(dirt, [-10, 1, -10], [10, 8, 10]);
    expect(findFalling(site, site.box(air, [-9, 1, -9], [9, 7, 9]))).toEqual([]);
  });
  it('falls once the last block joining it to the ground goes, with everything on it', () => {
    const site = new Site();
    site.box(dirt, [0, 1, 0], [0, 4, 0]);
    site.box(dirt, [-3, 5, -3], [3, 6, 3]);
    const hut = site.box(wood, [2, 7, 2], [2, 9, 2]);
    expect(findFalling(site, site.box(air, [0, 6, 0]))).toEqual([]);
    const falling = findFalling(site, site.box(air, [0, 2, 0]));
    expect(falling.length).toBe(2 + 97 + hut.length);
    expect(places(falling)).toEqual(expect.arrayContaining(listed(hut)));
  });
  it('floats on water if it is ice, even with no shore', () => {
    const site = new Site();
    site.box(BLOCK.water, [0, 1, 0], [6, 1, 6]);
    site.box(BLOCK.ice, [0, 2, 0], [6, 2, 6]);
    expect(findFalling(site, site.box(air, [3, 2, 3]))).toEqual([]);
    // A shelf of ice past the water's edge falls once it's cut off.
    const shelf = site.box(BLOCK.ice, [7, 2, 3], [9, 2, 3]);
    expect(findFalling(site, shelf)).toEqual([]);
    expect(places(findFalling(site, site.box(air, [7, 2, 3])))).toEqual(listed(shelf.slice(1)));
  });
  it('stays up if something built is holding it', () => {
    const site = new Site();
    site.box(dirt, [0, 1, 0], [0, 4, 0]);
    site.box(dirt, [-3, 5, 0], [12, 5, 0]);
    site.box(stone, [12, 1, 0], [12, 4, 0]);
    site.box(wood, [-3, 6, 0]);
    expect(findFalling(site, site.box(air, [0, 2, 0]))).toEqual([]);
    expect(findFalling(site, site.box(air, [12, 1, 0])).length).toBe(3 + 16 + 2 + 1);
  });
});

/** The same rule written the slow, obvious way: look at everything, over and over, until nothing changes. */
function slowly(site: Site, size: number, destroyed: readonly Changed[] = []): string[] {
  const { falling, used } = unsupported(site, size);
  const was = new Map([...site.cells, ...destroyed.map(({ x, y, z, block }) => [`${x},${y},${z}`, block ?? air] as const)]);
  // How close each leaf is to a falling log, counted the same way as its reach.
  const gone = destroyed.map(({ x, y, z }) => `${x},${y},${z}`);
  const close = new Map<string, number>([...falling, ...gone].filter((at) => MATERIAL[was.get(at)!]?.kind === 'log').map((at) => [at, 0]));
  const leaves = [...was].filter(([, block]) => MATERIAL[block]?.kind === 'leaves').map(([at]) => at);
  for (let changed = true; changed; ) {
    changed = false;
    for (const at of leaves) {
      const [x, y, z] = at.split(',').map(Number) as [number, number, number];
      let best = close.get(`${x},${y - 1},${z}`) ?? Infinity;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const) {
        best = Math.min(best, (close.get(`${x + dx},${y + dy},${z + dz}`) ?? Infinity) + 1 / MATERIAL[was.get(at)!]!.span!);
      }
      if (best > 1 + 1e-9 || best >= (close.get(at) ?? Infinity) - 1e-9) continue;
      close.set(at, best);
      changed = true;
    }
  }
  const crowns = leaves.filter((at) => !gone.includes(at) && close.has(at) && close.get(at)! <= (used.get(at) ?? Infinity) + 1e-9);
  const without = new Site();
  without.cells = new Map([...site.cells].filter(([at]) => !crowns.includes(at)));
  return [...new Set([...crowns, ...unsupported(without, size).falling])].sort();
}

/** Everything that nothing holds up, and how much reach the rest has used. */
function unsupported(site: Site, size: number): { falling: string[]; used: Map<string, number> } {
  const all: Cell[] = [];
  for (let x = -1; x <= size; x++) for (let y = 0; y <= size; y++) for (let z = -1; z <= size; z++) if (site.get(x, y, z) !== air) all.push({ x, y, z });
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const used = new Map<string, number>();
  const ground = new Set<string>();
  const around = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]] as const;
  const kind = (x: number, y: number, z: number) => {
    const found = MATERIAL[site.get(x, y, z)]?.kind;
    return found === 'log' ? 'terrain' : found;
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const { x, y, z } of all) {
      const me = key(x, y, z);
      let best = used.get(me) ?? Infinity;
      const before = best;
      if (kind(x, y, z) === 'terrain') {
        if (!ground.has(me) && (y === 0 || around.some(([dx, dy, dz]) => ground.has(key(x + dx, y + dy, z + dz))))) {
          ground.add(me);
          changed = true;
        }
        if (ground.has(me)) best = 0;
        for (const [dx, dy, dz] of around) {
          // Loose terrain shares support through itself in every direction. Built blocks can't hold it from above, and
          // leaves can't hold it at all.
          const next = kind(x + dx, y + dy, z + dz);
          if (next === 'terrain' || (dy <= 0 && next !== 'leaves')) best = Math.min(best, used.get(key(x + dx, y + dy, z + dz)) ?? Infinity);
        }
      } else {
        const step = 1 / MATERIAL[site.get(x, y, z)]!.span!;
        if (y === 0) best = 0;
        best = Math.min(best, used.get(key(x, y - 1, z)) ?? Infinity);
        for (const [dx, , dz] of around.slice(0, 4)) best = Math.min(best, (used.get(key(x + dx, y, z + dz)) ?? Infinity) + step);
        if (kind(x, y, z) === 'leaves') best = Math.min(best, (used.get(key(x, y + 1, z)) ?? Infinity) + step);
        if (best > 1 + 1e-9) best = Infinity;
      }
      if (best < before - 1e-9) {
        used.set(me, best);
        changed = true;
      }
    }
  }
  return { falling: all.filter(({ x, y, z }) => !used.has(key(x, y, z))).map(({ x, y, z }) => key(x, y, z)), used };
}

describe('checking the shortcut', () => {
  it('agrees with the slow, obvious version on random structures', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = (n: number) => Math.floor(random() * n);
    const size = 11;
    let fell = 0;
    for (let round = 0; round < 250; round++) {
      const site = new Site();
      const mix = [wood, stone, oakLeaves, round % 3 ? wood : dirt, round % 2 ? oakLog : dirt];
      for (let i = 0; i < 14; i++) {
        const from = [pick(size), 1 + pick(size - 2), pick(size)];
        const along = pick(3);
        const to = from.map((v, axis) => Math.min(size - 1, v + (axis === along ? 2 + pick(8) : pick(2))));
        site.box(mix[pick(mix.length)]!, from, to);
      }
      // Settle it first, then break something and compare only what that brings down.
      for (const at of slowly(site, size)) site.cells.set(at, air);
      const standing = [...site.cells].filter(([, block]) => block !== air).map(([at]) => at);
      const changed: Cell[] = [];
      for (let i = 0; i <= 2 + pick(8) && standing.length; i++) {
        const [x, y, z] = standing[pick(standing.length)]!.split(',').map(Number) as [number, number, number];
        site.set(x, y, z, air);
        changed.push({ x, y, z });
      }
      const falling = places(findFalling(site, changed));
      expect(falling, `round ${round}`).toEqual(slowly(site, size));
      fell += falling.length;
    }
    expect(fell).toBeGreaterThan(500);
  });
  it.each([false, true])('agrees with it on crowded woods, with things built in the trees (blown up: %s)', (blownUp) => {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = (n: number) => Math.floor(random() * n);
    const size = 11;
    let [crowns, stayed, treehouses] = [0, 0, 0];
    for (let round = 0; round < 200; round++) {
      const site = new Site();
      const trunks: Cell[] = [];
      for (let i = 0; i < 2 + pick(3); i++) {
        const [x, z, top] = [pick(size), pick(size), 4 + pick(5)];
        const [wide, low] = [1 + pick(3), 1 + pick(3)];
        for (let y = top - low; y <= Math.min(size - 1, top + 1); y++) for (let dx = -wide; dx <= wide; dx++) for (let dz = -wide; dz <= wide; dz++) {
          const [lx, lz] = [x + dx, z + dz];
          if (lx >= 0 && lz >= 0 && lx < size && lz < size && site.get(lx, y, lz) === air && random() < 0.85) site.set(lx, y, lz, oakLeaves);
        }
        site.box(oakLog, [x, 1, z], [x, top, z]);
        trunks.push({ x, y: 1 + pick(top - 1), z });
      }
      const planks: string[] = [];
      for (const [at, block] of [...site.cells]) {
        const [x, y, z] = at.split(',').map(Number) as [number, number, number];
        if (block !== oakLeaves || random() > 0.06 || y + 1 >= size || site.get(x, y + 1, z) !== air) continue;
        site.set(x, y + 1, z, wood);
        planks.push(`${x},${y + 1},${z}`);
      }
      for (const at of slowly(site, size)) site.cells.set(at, air);
      const cut: Changed[] = trunks.slice(0, 1 + pick(2));
      if (blownUp) {
        const [at, wide] = [cut[0]!, 2 + pick(3)];
        cut.length = 0;
        for (const [place, block] of site.cells) {
          const [x, y, z] = place.split(',').map(Number) as [number, number, number];
          if (block !== air && Math.hypot(x - at.x, y - at.y, z - at.z) <= wide) cut.push({ x, y, z, block });
        }
      }
      for (const { x, y, z } of cut) site.set(x, y, z, air);
      const falling = places(findFalling(site, cut));
      expect(falling, `round ${round}`).toEqual(slowly(site, size, cut));
      crowns += falling.filter((at) => site.cells.get(at) === oakLeaves).length;
      stayed += [...site.cells].filter(([at, block]) => block === oakLeaves && !falling.includes(at)).length;
      treehouses += falling.filter((at) => planks.includes(at)).length;
    }
    for (const count of [crowns, stayed, treehouses]) expect(count).toBeGreaterThan(100);
  }, 30000);
  it('is quick when a big keep comes down', () => {
    const site = new Site();
    site.box(stone, [0, 1, 0], [30, 60, 30]);
    for (let y = 1; y < 60; y += 5) site.box(air, [2, y, 2], [28, y + 3, 28]);
    for (let y = 5; y < 60; y += 5) site.box(wood, [2, y, 2], [28, y, 28]);
    const base = site.box(air, [0, 1, 0], [30, 1, 30]);
    const start = performance.now();
    const falling = findFalling(site, base);
    const took = performance.now() - start;
    console.log(`${falling.length} blocks fell, worked out in ${took.toFixed(0)} ms`);
    expect(falling.length).toBeGreaterThan(15000);
    expect(took).toBeLessThan(1000);
  });
});
