import { describe, expect, it } from 'vitest';
import { Build } from '../src/world/kit/grid';
import { READY, readyMade, WAY_UP } from '../src/world/kit/ready';
import { floating, steady } from '../src/world/kit/stands';
import { type Region, REGIONS } from '../src/world/kit/style';
import { shutOut } from './walk';

const regions = Object.keys(REGIONS) as Region[];
describe('ready-made buildings', () => {
  it.each(READY.flatMap((kind) => regions.map((region) => [kind, region] as const)))('a %s in the %s stands up, with nothing floating, and can be got into', (kind, region) => {
    const build = readyMade(kind, region);
    build.land = () => 0;
    const { falls, trimmed, braces } = steady(build);
    const { low, high } = build.bounds();
    if (region === 'heartlands') console.log(kind, build.cells.size, 'braces', braces, 'trimmed', trimmed, low, high);
    expect(falls).toBe(0);
    expect(trimmed).toBe(0);
    expect(floating(build)).toEqual([]);
    const { from, to } = WAY_UP[kind];
    for (const at of to) expect(shutOut({ build, road: from, inside: [{ name: kind, at }] } as unknown as Parameters<typeof shutOut>[0])).toEqual([]);
    void Build;
  });
});
