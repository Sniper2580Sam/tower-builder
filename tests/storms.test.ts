import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { momentAt, timeOf } from '../src/render/day';
import { BOLT_LASTS, boltAt, boltGlow, createWeather, STORM_KINDS, stormAfter, stormAir, stormAt, stormy, type Shares, thunderAt } from '../src/render/storms';
import { BIOMES } from '../src/world/biomes';

const only = (kind: string) => Object.fromEntries(STORM_KINDS.map((one) => [one, Number(one === kind)])) as Shares;
const light = ([r, g, b]: readonly [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('when storms come', () => {
  it('darkens the sky well before anything falls, and clears up at the end', () => {
    const long = tuning.stormMinutes * 60;
    expect(stormAfter(0, long)).toEqual({ dark: 0, fall: 0 });
    expect(stormAfter(30, long).dark).toBeGreaterThan(0.5);
    expect(stormAfter(38, long).fall).toBe(0);
    expect(stormAfter(long / 2, long)).toEqual({ dark: 1, fall: 1 });
    expect(stormAfter(long, long)).toEqual({ dark: 0, fall: 0 });
  });
  it('is short and now and then, wherever you are and whichever world it is', () => {
    for (const seed of [1, 2, 77]) for (const [x, z] of [[0, 0], [900, -1300], [-2100, 400]] as const) {
      let [starts, wet, on] = [0, 0, false];
      const hours = 20;
      for (let time = 0; time < hours * 3600; time += 5) {
        const { fall } = stormAt(seed, time, x, z, tuning);
        if (fall > 0.3) wet += 5;
        if (fall > 0.3 && !on) starts++;
        on = fall > 0.3;
      }
      expect(wet / (hours * 3600)).toBeGreaterThan(0.02);
      expect(wet / (hours * 3600)).toBeLessThan(0.25);
      expect(starts / hours).toBeGreaterThan(1);
      expect(starts / hours).toBeLessThan(6);
    }
  });
  it('never comes on suddenly as time passes or as someone runs', () => {
    for (let time = 0; time < 4 * 3600; time += 1) {
      const [a, b] = [stormAt(5, time, 300, 300, tuning), stormAt(5, time + 1, 306, 300, tuning)];
      expect(Math.abs(a.dark - b.dark)).toBeLessThan(0.1);
      expect(Math.abs(a.fall - b.fall)).toBeLessThan(0.2);
    }
  });
});

describe('lightning', () => {
  it('strikes one bolt at a time, never close together, and each swells and fades once', () => {
    let [last, seen] = [-Infinity, 0];
    for (let time = 0; time < 3600; time += 0.05) {
      const bolt = boltAt(3, time);
      if (!bolt || bolt.at === last) continue;
      expect(bolt.at - last).toBeGreaterThan(6);
      expect(bolt.far).toBeGreaterThan(300);
      last = bolt.at;
      seen++;
    }
    expect(seen).toBeGreaterThan(150);
    const glow = Array.from({ length: 50 }, (_, i) => boltGlow((i / 49) * BOLT_LASTS));
    const top = glow.indexOf(Math.max(...glow));
    for (let i = 1; i < 50; i++) expect(Math.sign(glow[i]! - glow[i - 1]! + (i <= top ? 1e-9 : -1e-9))).toBe(i <= top ? 1 : -1);
    expect([glow[0], glow[49]]).toEqual([0, 0]);
  });
  it('is heard once, after it is seen', () => {
    const bolts = new Set<number>();
    for (let step = 0; step < 3600 * 20; step++) {
      const bolt = thunderAt(3, step / 20, 1 / 20);
      if (!bolt) continue;
      expect(bolts.has(bolt.at)).toBe(false);
      bolts.add(bolt.at);
      expect(step / 20 - bolt.at).toBeGreaterThan(0.9);
    }
    expect(bolts.size).toBeGreaterThan(150);
  });
});

describe('what a storm does to the sky', () => {
  it('hides the sun and the stars, but leaves enough light to build by, day and night', () => {
    for (const kind of STORM_KINDS) for (const when of ['midday', 'sunset', 'night'] as const) {
      const calm = momentAt(timeOf(when, tuning), tuning);
      const storm = stormy(calm, { dark: 1, fall: 1 }, only(kind));
      expect(storm.clear + storm.stars).toBe(0);
      expect(storm.bright).toBeGreaterThan(calm.bright * 0.75);
      expect(storm.strength).toBeLessThan(calm.strength * 0.5);
      if (when === 'midday') expect(light(storm.colours.high)).toBeLessThan(light(calm.colours.low) * 0.85);
      // No storm sky glows at night.
      if (when === 'night') expect(light(storm.colours.low)).toBeLessThan(0.35);
    }
    const calm = momentAt(0, tuning);
    expect(stormy(calm, { dark: 0, fall: 0 }, only('rain'))).toBe(calm);
  });
  it('closes in most in a blizzard or dust, and is back to normal on a calm day', () => {
    const [rain, snow] = [stormAir({ dark: 1, fall: 1 }, only('rain'), 192), stormAir({ dark: 1, fall: 1 }, only('blizzard'), 192)];
    expect(snow.far).toBeLessThan(rain.far);
    expect(stormAir({ dark: 0, fall: 0 }, only('dust'), 192)).toEqual({ near: 96, far: 192, wind: 1 });
    // Choosing to see further doesn't help in a blizzard, and land that isn't ready yet is never shown.
    expect(stormAir({ dark: 1, fall: 1 }, only('blizzard'), 320).far).toBe(snow.far);
    expect(stormAir({ dark: 1, fall: 1 }, only('rain'), 48).far).toBeLessThan(48);
  });
  it('changes little by little when someone walks into another biome', () => {
    const weather = createWeather(1, (x) => (x < 0 ? BIOMES.coast : BIOMES.badlands), tuning, true);
    for (let i = 0; i < 3600; i++) weather.step(1 / 60, i / 60, -5, 0);
    expect(weather.storm).toEqual({ dark: 1, fall: 1 });
    expect(weather.shares.sea).toBe(1);
    for (let i = 0; i < 400; i++) {
      const before = weather.shares.dust;
      weather.step(1 / 60, 60 + i / 60, 5, 0);
      expect(weather.shares.dust - before).toBeLessThan(0.01);
      expect(STORM_KINDS.reduce((sum, kind) => sum + weather.shares[kind], 0)).toBeCloseTo(1);
    }
    expect(weather.shares.dust).toBe(1);
  });
  it('shows a storm that was already on from the first look at a world', () => {
    let at = 0;
    while (stormAt(1, at, 0, 0, tuning).fall < 1) at += 5;
    const weather = createWeather(1, () => BIOMES.badlands, tuning);
    weather.step(0, at, 0, 0);
    expect(weather.storm.fall).toBe(1);
    expect(weather.shares.dust).toBe(1);
  });
});
