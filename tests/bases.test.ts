import { describe, expect, it } from 'vitest';
import { BASES } from '../concepts/bases/examples';
import { PIECES, pieceNames } from '../concepts/bases/catalogue';
import { type Grown, grow, mostlyIn } from '../concepts/bases/grow';
import { Build, type Shape } from '../concepts/bases/kit/grid';
import { type Region, REGIONS, styleFor, type Tier } from '../concepts/bases/kit/style';
import { check, falling, steady } from '../concepts/bases/stands';

const regions = Object.keys(REGIONS) as Region[];
const tiers = [1, 2, 3, 4] as const;
const print = (build: Build) => [...build.cells].map(([key, kind]) => `${key}:${kind.block}/${kind.shape}/${kind.way}`).sort().join();
// Enough to cover every tier and biome, without slowing the other tests down.
const sample = tiers.flatMap((tier) => Array.from({ length: [0, 4, 4, 3, 1][tier]! }, (_, i) => ({ tier: tier as Tier, seed: 100 + i * 7, region: regions[(i + tier) % 6]! })));

/** Things you can walk through or past. Everything else blocks the way. */
const SOFT = new Set<Shape>(['plant', 'cloth', 'flag', 'hanging', 'layer', 'rug', 'panel', 'torch', 'candle', 'ladder', 'sill']);
/** Walks in from the road, stepping up one block at a time, and returns the doors that can't be reached. */
function shutOut({ build, road, doors }: Grown): string[] {
  const solid = (x: number, y: number, z: number) => { const kind = build.get(x, y, z); return kind ? !SOFT.has(kind.shape) && kind.block !== 'water' : y < build.land!(x, z); };
  const fits = (x: number, y: number, z: number) => solid(x, y - 1, z) && !solid(x, y, z) && !solid(x, y + 1, z);
  let [x, y, z] = road;
  while (!fits(x, y, z) && y < road[1] + 4) y++;
  const seen = new Set([Build.key(x, y, z)]);
  const queue = [[x, y, z] as const];
  for (const [px, py, pz] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const up of [0, 1, -1, -2, -3]) {
    const [nx, ny, nz] = [px + dx, py + up, pz + dz];
    const key = Build.key(nx, ny, nz);
    if (seen.has(key) || !fits(nx, ny, nz) || (up === 1 && solid(px, py + 2, pz)) || Math.abs(nx) > 120 || Math.abs(nz) > 120) continue;
    seen.add(key);
    queue.push([nx, ny, nz]);
  }
  const near = ([dx, dy, dz]: readonly number[]) => [-1, 0, 1].some((i) => [-1, 0, 1].some((k) => [-1, 0, 1, 2].some((h) => seen.has(Build.key(dx! + i, dy! + h, dz! + k)))));
  return doors.filter(({ at }) => !near(at)).map(({ name, at }) => `${name} at ${at.join()}`);
}

describe('enemy bases made from a seed', () => {
  it.each(sample)('tier $tier, seed $seed in the $region stands up, and every door can be walked to', ({ tier, seed, region }) => {
    const grown = grow(seed, tier, region);
    expect(shutOut(grown)).toEqual([]);
    expect(grown.doors.length).toBeGreaterThanOrEqual(tier + 1);
    const { falls, trimmed } = steady(grown.build);
    expect(falls).toBe(0);
    // Loose trim is tidied away. More than a little would mean something is badly made.
    expect(trimmed).toBeLessThan(30);
  });
  it('is the same every time for one seed, and different for another', () => {
    const first = print(grow(5, 2, 'coast').build);
    expect(print(grow(5, 2, 'coast').build)).toBe(first);
    expect(print(grow(6, 2, 'coast').build)).not.toBe(first);
  });
  it('keeps the same layout in another biome, in different materials', () => {
    const [here, there] = [grow(9, 3, 'heartlands'), grow(9, 3, 'badlands')];
    expect(there.doors).toEqual(here.doors);
    const stones = (g: Grown, name: string) => [...g.build.cells.values()].filter((kind) => kind.block.startsWith(name)).length;
    expect(stones(here, 'limestone')).toBeGreaterThan(5000);
    expect(stones(there, 'limestone')).toBe(0);
    expect(stones(there, 'sandstone')).toBeGreaterThan(5000);
  });
});

describe('a base on a border', () => {
  const walls: [number, number][] = [[-10, -10], [10, -10], [10, 10], [-10, 10]];
  it('builds in whichever biome covers most of its ground', () => {
    expect(mostlyIn(walls, (x) => (x < 3 ? 'forest' : 'badlands'))).toBe('forest');
    expect(mostlyIn(walls, (x) => (x < -3 ? 'forest' : 'badlands'))).toBe('badlands');
  });
  it('can go against the biome at its middle, and goes with it if they are even', () => {
    expect(mostlyIn(walls, (x, z) => (Math.hypot(x, z) < 4 ? 'coast' : 'forest'))).toBe('forest');
    expect(mostlyIn([[-10, -10], [11, -10], [11, 10], [-10, 10]], (x) => (x < 0 ? 'forest' : 'badlands'))).toBe('badlands');
  });
});

describe('the buildings', () => {
  it.each(Object.keys(PIECES))('%s stands up in every tier and has a name', (name) => {
    expect(pieceNames[name]).toBeTruthy();
    // The biome only changes the materials, except for snow on the roofs.
    for (const tier of tiers) for (const region of ['frostlands', regions[tier + 1]!] as const) {
      const build = PIECES[name]!(styleFor(region, tier));
      const ground = new Build();
      const { low, high } = build.bounds();
      for (let x = low[0] - 1; x <= high[0] + 1; x++) for (let z = low[2] - 1; z <= high[2] + 1; z++) ground.put(x, -1, z, 'grass');
      ground.join(build, 0, 0, 0);
      expect(steady(ground), `${name}, tier ${tier}, ${region}`).toMatchObject({ falls: 0 });
    }
  });
  it.each(Object.entries(BASES))('%s, made by hand, stands up', (_, base) => {
    expect(steady(base.build(base.region)).falls).toBe(0);
  });
});

it("works out what falls the same way as the game's own collapse rule", () => {
  // The game has no iron yet, so swap it for wood.
  for (const name of ['house', 'tavern', 'keep', 'gatehouse', 'greatHall', 'squareTower', 'windmill']) {
    const build = new Build();
    const made = PIECES[name]!(styleFor('heartlands', 3));
    const { low, high } = made.bounds();
    for (let x = low[0] - 1; x <= high[0] + 1; x++) for (let z = low[2] - 1; z <= high[2] + 1; z++) build.put(x, -1, z, 'limeRock');
    build.join(made, 0, 0, 0);
    for (const [key, kind] of build.cells) build.cells.set(key, { ...kind, block: kind.block === 'iron' ? 'oakTimber' : kind.block, braced: false });
    // Knock the front off, so there's plenty to fall.
    for (const key of [...build.cells.keys()]) { const [, y, z] = Build.place(key); if (y >= 0 && y < 3 && z > 0) build.cells.delete(key); }
    const places = (list: { x: number; y: number; z: number }[]) => list.map(({ x, y, z }) => `${x},${y},${z}`).sort();
    const ours = places(falling(build));
    expect(ours.length).toBeGreaterThan(0);
    expect(places(check(build).falls), name).toEqual(ours);
  }
});
