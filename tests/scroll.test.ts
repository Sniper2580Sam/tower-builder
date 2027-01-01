import { describe, expect, it } from 'vitest';
import { createScroll } from '../src/core/scroll';

/** Sends [time, delta] pairs, and adds up the slots moved. */
const slots = (events: number[][], mode = 0) => {
  const scroll = createScroll();
  return events.reduce((sum, [time, delta]) => sum + scroll(delta!, mode, time!), 0);
};
/** Many small movements, one every 16 ms. */
const glide = (count: number, size: (i: number) => number, from = 0) => Array.from({ length: count }, (_, i) => [from + i * 16, size(i)]);

describe('scrolling between blocks', () => {
  it.each([['Chrome', 100, 0], ['Windows', 120, 0], ['Linux', 53, 0], ['Firefox', 3, 1]])('moves one slot for each click of a wheel in %s', (_name, delta, mode) => {
    expect(slots([[0, delta]], mode)).toBe(1);
    expect(slots([[0, delta], [30, delta], [60, delta], [500, delta]], mode)).toBe(4);
    expect(slots([[0, -delta], [30, -delta]], mode)).toBe(-2);
  });
  it('moves one slot for one click of a smooth wheel', () => {
    expect(slots(glide(10, () => 12))).toBe(1);
    expect(slots([...glide(10, () => 12), ...glide(10, () => 12, 600)])).toBe(2);
  });
  it('moves one slot for a small swipe on a trackpad, and a few for a long one', () => {
    expect(slots(glide(15, (i) => 2 + i % 5))).toBe(1);
    // A hard flick that glides to a stop over a second.
    const flick = slots(glide(60, (i) => 90 * Math.exp(-i / 14) * Math.min(1, (i + 1) / 4)));
    expect(flick).toBeGreaterThanOrEqual(2);
    expect(flick).toBeLessThanOrEqual(5);
  });
  it('turns round at once', () => {
    expect(slots([...glide(8, () => 10), ...glide(8, () => -10, 130)])).toBe(0);
  });
  it('ignores sideways scrolling', () => expect(slots([[0, 0], [10, 0]])).toBe(0));
});
