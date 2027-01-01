import { describe, expect, it } from 'vitest';
import { createFollow, PACES } from '../src/render/follow';

const open = () => false;
const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('the view after a blast', () => {
  it("is exactly at the player's eyes until a blast throws them", () => {
    const view = createFollow(open);
    for (let t = 0; t < 3; t += 0.1) {
      const eye = { x: t * 9, y: 5 - t, z: -t };
      expect(view.from(eye, t)).toEqual(eye);
    }
  });
  it('follows gently after a throw, then catches up without a jump', () => {
    const view = createFollow(open);
    const eye = { x: 0, y: 5, z: 0 };
    let before = view.from(eye, 0);
    view.thrown(0, PACES.reduced);
    let fastest = 0;
    for (let t = 1 / 60; t < 3.5; t += 1 / 60) {
      // Thrown 9 blocks in half a second.
      eye.x = Math.min(9, t * 18);
      const now = view.from(eye, t);
      fastest = Math.max(fastest, far(now, before) * 60);
      before = now;
      if (t > 3.05) expect(now).toEqual(eye);
    }
    expect(fastest).toBeLessThan(10);
  });
  it('catches up sooner after a chain of blasts than with effects reduced', () => {
    const late = (pace: typeof PACES.chain) => {
      const view = createFollow(open);
      view.from({ x: 0, y: 5, z: 0 }, 0);
      view.thrown(0, pace);
      for (let t = 1 / 60; ; t += 1 / 60) if (view.from({ x: 9, y: 5, z: 0 }, t).x === 9) return t;
    };
    expect(late(PACES.chain)).toBeLessThan(2.05);
    expect(late(PACES.reduced)).toBeGreaterThan(2.5);
  });
  it('never looks from inside a block, or from behind a wall', () => {
    // A wall fills x = 3, with the player thrown over it.
    const wall = (x: number) => x === 3;
    const view = createFollow(wall);
    view.from({ x: 1.5, y: 5, z: 0.5 }, 0);
    view.thrown(0, PACES.reduced);
    for (let t = 1 / 60; t < 3; t += 1 / 60) {
      const { x } = view.from({ x: 5.5, y: 5, z: 0.5 }, t);
      expect(x).toBeGreaterThanOrEqual(4.15);
    }
  });
  it('stays put while the game is paused', () => {
    const view = createFollow(open);
    view.from({ x: 0, y: 5, z: 0 }, 0);
    view.thrown(0, PACES.reduced);
    const now = view.from({ x: 4, y: 5, z: 0 }, 0.5);
    expect(view.from({ x: 4, y: 5, z: 0 }, 0.5)).toEqual(now);
  });
});
