import { describe, expect, it } from 'vitest';
import { createSmoke, smokeFrom } from '../src/render/smother';

const DT = 1 / 60;
const eye = { x: 0.5, y: 1.5, z: 0.5 };
const at = (x: number) => ({ at: { x, y: 1, z: 0 } });

/** How thick the smoke is each step for five seconds, with blasts beside the player at these times. */
function smoke(...times: number[]): number[] {
  const it = createSmoke();
  return Array.from({ length: 300 }, (_, i) => {
    it.step(DT, times.some((time) => Math.round(time / DT) === i) ? [at(1)] : [], eye);
    return it.thick;
  });
}

describe('smoke from TNT right beside the player', () => {
  it('is thick up close, and none further off', () => {
    expect(smokeFrom([at(1)], eye)).toBe(1);
    expect(smokeFrom([at(20), at(1)], eye)).toBe(1);
    expect(smokeFrom([at(6)], eye)).toBeGreaterThan(0);
    expect(smokeFrom([at(6)], eye)).toBeLessThan(1);
    expect(smokeFrom([at(9)], eye)).toBe(0);
    expect(smokeFrom([], eye)).toBe(0);
  });
  it('closes in, hides everything, then clears', () => {
    const thick = smoke(1);
    expect(thick[59]).toBe(0);
    expect(Math.max(...thick)).toBe(1);
    expect(thick.at(-1)).toBe(0);
    // Long enough to cover the fireballs, and not so long that the player can't fight on.
    const blind = thick.filter((now) => now > 0.5).length * DT;
    expect(blind).toBeGreaterThan(0.7);
    expect(blind).toBeLessThan(1.6);
  });
  it('comes and goes once, however many blasts there are close together', () => {
    const thick = smoke(0.5, 0.6, 0.7, 1, 1.3, 1.6);
    let turns = 0;
    for (let i = 2; i < thick.length; i++) if ((thick[i]! - thick[i - 1]!) * (thick[i - 1]! - thick[i - 2]!) < 0) turns++;
    expect(thick.slice(45, 110).every((now) => now === 1)).toBe(true);
    expect(turns).toBe(0);
  });
  it('can never pulse fast enough to flash, whatever the gaps', () => {
    for (let gap = 0.1; gap < 1; gap += 0.05) {
      const thick = smoke(...Array.from({ length: 20 }, (_, i) => 0.2 + i * gap));
      let [turns, way] = [0, 1];
      for (let i = 31; i < 91; i++) {
        const change = thick[i]! - thick[i - 1]!;
        if (change && Math.sign(change) !== way) { turns++; way = Math.sign(change); }
      }
      expect(turns / 2, `every ${gap} seconds`).toBeLessThan(3);
    }
  });
});
