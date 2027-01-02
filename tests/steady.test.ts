import { describe, expect, it } from 'vitest';
import { createSteady } from '../src/render/steady';

const create = () => createSteady<number>(0.2, (a, b) => a === b);

describe('keeping something steady', () => {
  it('shows the first change at once', () => {
    const steady = create();
    expect([steady(1, 0), steady(1, 5), steady(2, 5.01)]).toEqual([1, 1, 2]);
  });
  it('never lets anything strobe, however fast it flips', () => {
    for (const flips of [4, 7, 10, 23, 60]) {
      const steady = create();
      const changes: number[] = [];
      let last = 0;
      for (let i = 0; i < 1200; i++) {
        const t = i / 60;
        const now = steady(Math.floor(t * flips) % 2, t);
        if (now !== last) changes.push(t);
        last = now;
      }
      // There and back is one flash, and three a second is the most.
      for (let i = 6; i < changes.length; i++) expect(changes[i]! - changes[i - 6]!).toBeGreaterThan(1);
    }
  });
  it('catches up with wherever things have got to', () => {
    const steady = create();
    steady(0, 0);
    expect([steady(1, 1), steady(2, 1.1), steady(3, 1.19), steady(4, 1.25), steady(4, 9)]).toEqual([1, 1, 1, 4, 4]);
  });
  it('copes with the clock starting again', () => {
    const steady = create();
    steady(1, 100);
    expect(steady(2, 0)).toBe(2);
  });
});
