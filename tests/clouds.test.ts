import { describe, expect, it } from 'vitest';
import { cloudLumps, cloudPieces, COPIES, KINDS, SKY_SPAN, whereIsCloud } from '../src/render/clouds';
import { HEIGHT } from '../src/world/generate';

const everyCloud = (time: number, eye: { x: number; y: number; z: number }) =>
  Array.from({ length: KINDS * COPIES }, (_, i) => whereIsCloud(Math.floor(i / COPIES), i % COPIES, time, eye));

describe('clouds', () => {
  it('are all different, and flat underneath', () => {
    const kinds = Array.from({ length: KINDS }, (_, kind) => [...cloudLumps(kind)].sort().join(' '));
    expect(new Set(kinds).size).toBe(KINDS);
    for (let kind = 0; kind < KINDS; kind++) {
      const lumps = cloudLumps(kind);
      expect(lumps.size).toBeGreaterThan(12);
      for (const lump of lumps) {
        const [x, y, z] = lump.split(',').map(Number) as [number, number, number];
        if (y) expect(lumps.has(`${x},${y - 1},${z}`), 'nothing overhangs').toBe(true);
      }
    }
  });
  it('have no hidden sides, and every side faces outwards', () => {
    for (let kind = 0; kind < KINDS; kind++) {
      let volume = 0;
      for (const { corners: [a, b, c] } of cloudPieces(kind)) {
        // Adding up these slices only gives the right volume if every side is there and faces outwards.
        const cross = [b![1] * c![2] - b![2] * c![1], b![2] * c![0] - b![0] * c![2], b![0] * c![1] - b![1] * c![0]];
        volume += (a![0] * cross[0]! + a![1] * cross[1]! + a![2] * cross[2]!) / 3;
      }
      expect(Math.round(volume)).toBe(cloudLumps(kind).size * 13 * 9 * 13);
    }
  });
  it('stay above the highest land and around the player, wherever they go', () => {
    for (const eye of [{ x: 0, y: 40, z: 0 }, { x: 2500, y: 120, z: -2500 }]) {
      for (const time of [0, 777, 50_000]) {
        for (const { x, y, z } of everyCloud(time, eye)) {
          expect(y + eye.y).toBeGreaterThan(HEIGHT + 20);
          expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(SKY_SPAN);
        }
      }
    }
  });
  it('drift slowly, and only come and go at the edge, where they have melted into the sky', () => {
    const eye = { x: 100, y: 40, z: 100 };
    let crossed = 0;
    for (let time = 0; time < 2000; time += 10) {
      const [now, next] = [everyCloud(time, eye), everyCloud(time + 10, eye)];
      now.forEach((cloud, i) => {
        const moved = Math.abs(next[i]!.x - cloud.x);
        if (moved < 50) return;
        crossed++;
        expect(Math.abs(cloud.x)).toBeGreaterThan(SKY_SPAN * 0.95);
      });
    }
    expect(crossed).toBeGreaterThan(0);
  });
  it('are spread out, not on top of each other', () => {
    const places = everyCloud(0, { x: 0, y: 0, z: 0 }).map(({ x, z }) => `${Math.floor(x / 70)},${Math.floor(z / 70)}`);
    expect(new Set(places).size).toBeGreaterThan(places.length - 3);
  });
});
