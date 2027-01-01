import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { momentAt, TIME_NAMES, timeOf } from '../src/render/day';

const at = (name: (typeof TIME_NAMES)[number]) => momentAt(timeOf(name, tuning), tuning);
const whole = (tuning.dayMinutes + tuning.nightMinutes) * 60;

describe('day and night', () => {
  it('has short nights', () => {
    expect(tuning.nightMinutes).toBeLessThan(tuning.dayMinutes / 2);
  });
  it('takes the sun across the sky in the day, and keeps it below the land at night', () => {
    expect(at('sunrise').toSun[1]).toBeGreaterThan(0);
    expect(at('sunrise').toSun[0]).toBeGreaterThan(0.9);
    expect(at('midday').toSun[1]).toBeGreaterThan(0.75);
    expect(at('sunset').toSun[0]).toBeLessThan(-0.9);
    expect(at('night').toSun[1]).toBeLessThan(-0.5);
  });
  it('is lit by the moon at night, well enough to build by', () => {
    const night = at('night');
    expect(night.by).toBe('moon');
    expect(night.strength).toBeGreaterThan(0.5);
    expect(night.ambient).toBeGreaterThan(0.5);
    expect(night.toMoon[1]).toBeGreaterThan(0.5);
    expect(night.stars).toBe(1);
    expect(at('midday')).toMatchObject({ by: 'sun', stars: 0, bright: 1 });
  });
  it('repeats, and works before the start', () => {
    for (const time of [0, 100, 700, 1100]) {
      for (const other of [time + whole, time - whole]) {
        const [a, b] = [momentAt(time, tuning), momentAt(other, tuning)];
        expect(b.toSun[1]).toBeCloseTo(a.toSun[1], 6);
        expect(b.bright).toBeCloseTo(a.bright, 6);
      }
    }
  });
  it('never jumps, and no shadow is cast while the light changes from sun to moon', () => {
    let before = momentAt(0, tuning);
    for (let time = 0.25; time <= whole; time += 0.25) {
      const now = momentAt(time, tuning);
      for (const name of ['bright', 'ambient', 'stars', 'strength'] as const) expect(Math.abs(now[name] - before[name])).toBeLessThan(0.02);
      for (const [name, colour] of Object.entries(now.colours)) colour.forEach((v, c) => expect(Math.abs(v - before.colours[name as 'high'][c]!)).toBeLessThan(0.02));
      if (now.by !== before.by) expect(now.strength + before.strength).toBe(0);
      before = now;
    }
  });
  it('gives every way a length of 1', () => {
    for (const name of TIME_NAMES) for (const way of [at(name).toSun, at(name).toMoon]) expect(Math.hypot(...way)).toBeCloseTo(1, 6);
  });
});
