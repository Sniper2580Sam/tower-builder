import { describe, expect, it } from 'vitest';
import { Build } from '../concepts/bases/kit/grid';
import { type Region, REGIONS } from '../concepts/bases/kit/style';
import { landmark, landmarkNames, LANDMARKS } from '../concepts/bases/landmarks';
import { floating, steady } from '../concepts/bases/stands';
import { shutOut } from './walk';

const regions = Object.keys(REGIONS) as Region[];
const kinds = Object.keys(LANDMARKS);
const print = (build: Build) => [...build.cells].map(([key, kind]) => `${key}:${kind.block}/${kind.shape}/${kind.way}`).sort().join();

describe('small landmarks', () => {
  it('has four for anywhere, and one for each biome', () => {
    expect(kinds).toHaveLength(10);
    expect(Object.values(LANDMARKS).map(({ home }) => home).filter(Boolean).sort()).toEqual([...regions].sort());
    expect(Object.keys(landmarkNames)).toEqual(kinds);
  });
  it.each(kinds.flatMap((kind) => [1, 2, 3, 4].map((seed) => [kind, seed] as const)))('%s, seed %i, stands up, has nothing floating, and can be walked into', (kind, seed) => {
    const { build, road, rooms } = landmark(kind, seed * 31, regions[(seed + kind.length) % 6]!);
    const { falls, trimmed } = steady(build);
    expect(falls).toBe(0);
    expect(trimmed).toBeLessThan(12);
    expect(floating(build).filter(({ kinds: what }) => !/^\w+Leaves\/cube$/.test(what))).toEqual([]);
    expect(shutOut({ build, road, inside: rooms })).toEqual([]);
  });
  it.each([0, 7, 8, 13])('the hunting lodge, seed %i, has a way to its store and its loft, and every post of its drying frames', (seed) => {
    const { build, road, rooms } = landmark('lodge', seed, 'frostlands');
    expect(rooms.map(({ name }) => name)).toEqual(['lodge', 'store', 'loft']);
    expect(shutOut({ build, road, inside: rooms })).toEqual([]);
    const posts = [...build.cells.values()].filter(({ shape }) => shape === 'post').length;
    steady(build);
    expect([...build.cells.values()].filter(({ shape }) => shape === 'post')).toHaveLength(posts);
  });
  it.each(regions)('the lookout stands well clear of the trees in the %s', (region) => {
    for (const seed of [1, 2, 3]) {
      let [mast, trees] = [0, 0];
      for (const [key, { block }] of landmark('campsite', seed, region).build.cells) {
        const [x, y, z] = Build.place(key);
        if (/Leaves/.test(block) || Math.hypot(x, z) > 15) trees = Math.max(trees, y); else mast = Math.max(mast, y);
      }
      expect(mast - trees).toBeGreaterThanOrEqual(4);
    }
  });
  it.each(kinds)('%s is tall enough to spot, and a little different each time', (kind) => {
    const [first, again, other] = [landmark(kind, 5, 'coast'), landmark(kind, 5, 'coast'), landmark(kind, 6, 'coast')];
    expect(print(first.build)).toBe(print(again.build));
    expect(print(first.build)).not.toBe(print(other.build));
    // Leaving out the trees round it, which any bit of land has.
    const tall = Math.max(...[...first.build.cells].filter(([key]) => { const [x, , z] = Build.place(key); return Math.hypot(x, z) < 15; }).map(([key]) => { const [x, y, z] = Build.place(key); return y - first.build.land!(x, z); }));
    expect(tall).toBeGreaterThanOrEqual(14);
  });
});
