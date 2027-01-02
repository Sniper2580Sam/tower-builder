import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { healthy, hurt } from '../src/players/health';
import { readShows, USUAL_SHOWS } from '../src/players/view';
import { bringDown, freshBar, keepBelow, stepBar } from '../src/render/bars';

const STEP = 1 / 60;

describe('health bars over enemies', () => {
  const someone = () => {
    const foe = { x: 0, y: 0, z: 0, wide: 0.6, tall: 1.8, health: healthy(20) };
    const bar = freshBar(foe);
    return { foe, bar, run: (seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) stepBar(bar, foe.health, STEP); } };
  };
  it("stay hidden until someone's hurt, then show what's left", () => {
    const { foe, bar, run } = someone();
    run(1);
    expect(bar.shown).toBe(0);
    hurt(foe.health, 7);
    run(0.5);
    expect(bar.shown).toBe(1);
    expect(bar.share).toBeCloseTo(13 / 20, 2);
  });
  it('fade a few seconds after the last hit, and not between hits', () => {
    const { foe, bar, run } = someone();
    hurt(foe.health, 2);
    run(3.5);
    hurt(foe.health, 2);
    run(3.5);
    expect(bar.shown).toBe(1);
    run(2);
    expect(bar.shown).toBe(0);
  });
  it('never blink, however often the hits come', () => {
    const { foe, bar, run } = someone();
    hurt(foe.health, 1);
    run(0.2);
    for (let i = 0; i < 18; i++) { hurt(foe.health, 1); run(0.1); expect(bar.shown).toBe(1); }
  });
  it('empty and go when someone is beaten, and start afresh if they stand up again', () => {
    const { foe, bar, run } = someone();
    hurt(foe.health, 20);
    run(0.4);
    expect(bar.share).toBeLessThan(0.02);
    run(1);
    expect(bar.shown).toBe(0);
    foe.health = healthy(20);
    run(0.1);
    expect([bar.shown, bar.share]).toEqual([0, 1]);
  });
});

describe('what the player chose to see', () => {
  it('reads back what was saved, and ignores anything broken', () => {
    expect(readShows('{"foes":false}')).toEqual({ ...USUAL_SHOWS, foes: false });
    for (const saved of [null, '', 'nonsense', '5', '[]', 'null', '{"foes":"no"}', '{"other":false}']) expect(readShows(saved)).toEqual(USUAL_SHOWS);
  });
});

describe('where a bar is drawn', () => {
  it("stays below the Heartstone's health at the top of the screen", () => {
    // 136 pixels down a window 720 high.
    expect(keepBelow(0.9, 720)).toBeCloseTo(1 - 272 / 720);
    expect(keepBelow(1.5, 720)).toBeCloseTo(1 - 272 / 720);
    expect(keepBelow(0.1, 720)).toBe(0.1);
  });
  it('stays in the top half of a small window', () => expect(keepBelow(2, 260)).toBe(0.2));
  it('is brought down without getting nearer, so it stays the same size and never slides through a wall', () => {
    for (const up of [1.5, 3, 5]) {
      const spot = new Vector3(0.4, up, -2.5);
      const far = spot.length();
      bringDown(spot, 0.77, 720, () => true);
      expect(spot.length()).toBeCloseTo(far);
      expect(spot.y / (-spot.z * 0.77)).toBeCloseTo(1 - 272 / 720);
    }
  });
  it("stays where it is if a wall hides its real place, so the wall hides it too", () => {
    const spot = new Vector3(0.4, 3, -2.5);
    expect(bringDown(spot, 0.77, 720, () => false)).toBe(1);
    expect(spot.toArray()).toEqual([0.4, 3, -2.5]);
  });
  it('fades as its foe goes out of view, instead of vanishing', () => {
    const shown = [1, 2.4, 2.6, 2.8, 2.95].map((high) => bringDown(new Vector3(0, high * 0.77 * 2, -2), 0.77, 720, () => true));
    expect(shown.slice(0, 2)).toEqual([1, 1]);
    expect(shown[2]!).toBeLessThan(1);
    expect(shown[4]!).toBeLessThan(0.15);
  });
  it("doesn't show a bar for someone high out of view", () => expect(keepBelow(5, 720)).toBe(5));
});
