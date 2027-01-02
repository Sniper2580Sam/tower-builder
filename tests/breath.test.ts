import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createBreath, isUnder, WATER_TOP } from '../src/players/breath';
import { createLife, hurt } from '../src/players/health';
import { createPlayer, eyeOf, movePlayer, STILL } from '../src/players/player';
import { BUBBLES, bubblesFor } from '../src/render/breath';

const DT = 1 / 60;
/** A deep lake, with its top layer of water at y 9. */
const isWater = (_x: number, y: number) => y >= 0 && y < 10;

describe('being under water', () => {
  it('starts where the water really starts', () => {
    expect(isUnder(0.5, 9 + WATER_TOP + 0.01, 0.5, isWater)).toBe(false);
    expect(isUnder(0.5, 9 + WATER_TOP - 0.01, 0.5, isWater)).toBe(true);
    // No gap between one layer of water and the next.
    expect(isUnder(0.5, 8.99, 0.5, isWater)).toBe(true);
    expect(isUnder(-3.5, -0.5, 0.5, isWater)).toBe(false);
  });
  it('never happens to someone who keeps swimming up at the surface', () => {
    let player = createPlayer({ x: 0.5, y: 5, z: 0.5 });
    const breath = createBreath(tuning);
    for (let i = 0; i < 60 * 60; i++) {
      player = movePlayer(player, { ...STILL, jump: true }, (_x, y) => y < 0, tuning, DT, isWater);
      const hurts = breath.step(DT, isUnder(player.x, player.y + eyeOf(player, tuning), player.z, isWater));
      expect(hurts).toBe(0);
      if (i > 60 * 10) expect(breath.share).toBeGreaterThan(0.9);
    }
  });
});

describe('breath', () => {
  /** How long until the first hit, and how many hits after that in ten seconds. */
  function hold(most?: number): [first: number, hits: number] {
    const breath = createBreath(tuning, most);
    let first = 0;
    while (!breath.step(DT, true)) first += DT;
    let hits = 0;
    for (let i = 0; i < 10 / DT; i++) if (breath.step(DT, true)) hits++;
    return [first, hits];
  }
  it('lasts, then hurts at a steady pace', () => {
    const [first, hits] = hold();
    expect(first).toBeCloseTo(tuning.air + tuning.drownEvery, 1);
    expect(hits).toBe(10 / tuning.drownEvery);
  });
  it('can be made to last longer', () => {
    expect(hold(tuning.air * 2)[0]).toBeCloseTo(tuning.air * 2 + tuning.drownEvery, 1);
  });
  it('comes back quickly, and never goes past full', () => {
    const breath = createBreath(tuning);
    for (let t = 0; t < 99; t += DT) breath.step(DT, true);
    expect(breath.share).toBe(0);
    for (let t = 0; t < tuning.airBack / 2; t += DT) expect(breath.step(DT, false)).toBe(0);
    expect(breath.share).toBeCloseTo(0.5, 1);
    for (let t = 0; t < 5; t += DT) breath.step(DT, false);
    expect(breath.share).toBe(1);
  });
  it('bobbing up for an instant does not reset the clock for free', () => {
    const breath = createBreath(tuning);
    while (breath.share > 0) breath.step(DT, true);
    breath.step(DT, false);
    let wait = 0;
    while (!breath.step(DT, true)) wait += DT;
    expect(wait).toBeLessThan(tuning.drownEvery + 0.5);
  });
  it('takes about ten seconds to drown someone healthy, and says so', () => {
    const life = createLife(tuning);
    const breath = createBreath(tuning);
    let t = 0;
    while (!life.down) { hurt(life.health, breath.step(DT, true), 'drown'); life.step(DT); t += DT; }
    expect(t - tuning.air).toBeGreaterThan(8);
    expect(t - tuning.air).toBeLessThan(12);
    expect(life.health.from).toBe('drown');
  });
  it('shows a bubble until its air is really gone', () => {
    expect([1, 0.999, 0.9, 0.05, 0.0001, 0].map(bubblesFor)).toEqual([BUBBLES, BUBBLES, 9, 1, 1, 0]);
  });
});
