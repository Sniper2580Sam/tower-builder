import { describe, expect, it } from 'vitest';
import { READY, readyMade, WALK, WAY_UP } from '../src/world/kit/ready';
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
});
