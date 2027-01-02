import { describe, expect, it } from 'vitest';
import { READY, readyMade, type Size, WALK, WAY_UP } from '../src/world/kit/ready';
import { floating, steady } from '../src/world/kit/stands';
import { type Region, REGIONS } from '../src/world/kit/style';
import { shutOut } from './walk';

const regions = Object.keys(REGIONS) as Region[];
describe('ready-made buildings', () => {
  it.each(READY.flatMap((kind) => regions.map((region) => [kind, region] as const)))('a %s in the %s stands up, with nothing floating, and can be got into', (kind, region) => {
    const build = readyMade(kind, region);
    build.land = () => 0;
    const { falls, trimmed } = steady(build);
    expect(falls).toBe(0);
    expect(trimmed).toBe(0);
    expect(floating(build)).toEqual([]);
    const { from, to } = WAY_UP[kind];
    for (const at of to) expect(shutOut({ build, road: from, inside: [{ name: kind, at }] } as unknown as Parameters<typeof shutOut>[0])).toEqual([]);
  });
  it.each(READY.filter((kind) => kind !== 'house').flatMap((kind) => regions.map((region) => [kind, region] as const)))('the walkway on a %s in the %s has a floor all the way along, and nothing in the way', (kind, region) => {
    const build = readyMade(kind, region);
    const rows = kind === 'corner' ? [...[4, 5].flatMap((z) => Array.from({ length: 11 }, (_, i) => [i - 6, z] as const)), ...[4, 5].flatMap((x) => Array.from({ length: 11 }, (_, i) => [x, i - 6] as const))] : [-1, 0].flatMap((z) => Array.from({ length: 12 }, (_, i) => [i - 6, z] as const));
    for (const [x, z] of rows) {
      // Inside the tower it's a stairwell.
      if (kind === 'tower' && x > -5 && x < 4) continue;
      expect(build.get(x, WALK - 1, z), `${x},${z}`).toBeDefined();
      expect(build.get(x, WALK, z), `${x},${z}`).toBeUndefined();
    }
  });
  // Every length of wall, and corners that are short on one side, on the other and on both.
  const sizes: ['wall' | 'corner', Size][] = [...Array.from({ length: 12 }, (_, i) => ['wall', [i + 1, 12]] as ['wall', Size]), ...([[4, 12], [12, 4], [11, 7], [7, 11], [4, 4], [8, 5]] as const).map((size) => ['corner', size] as ['corner', Size])];
  it.each(sizes.flatMap(([kind, size]) => (['heartlands', 'badlands'] as const).map((region) => [kind, size, region] as const)))('a %s made %j long in the %s stands up, with nothing floating', (kind, size, region) => {
    const build = readyMade(kind, region, size);
    build.land = () => 0;
    const { falls, trimmed } = steady(build);
    expect(falls).toBe(0);
    expect(trimmed).toBe(0);
    expect(floating(build)).toEqual([]);
    const [a, b] = size;
    const ends = kind === 'wall' ? [[-6, -1], [a - 7, -1]] : [[6 - a, 4], [4, 6 - b]];
    for (const [x, z] of ends) { expect(build.get(x!, WALK - 1, z!)).toBeDefined(); expect(build.get(x!, WALK, z!)).toBeUndefined(); }
    // Where there's room for steps, they lead to both ends.
    if (kind === 'corner' && Math.max(a, b) >= 11) expect(shutOut({ build, road: [-5, 0, -5], inside: ends.map(([x, z]) => ({ name: 'end', at: [x!, WALK, z!] })) } as unknown as Parameters<typeof shutOut>[0])).toEqual([]);
  });
});
