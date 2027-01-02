import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { RANGES, readView, USUAL_VIEW, viewWords, within } from '../src/players/view';

describe('choosing the mouse speed and the field of view', () => {
  it('starts with the usual settings, which the sliders can show', () => {
    expect(readView(null)).toEqual({ mouse: 100, sees: 75, far: tuning.viewDistance });
    for (const part of ['mouse', 'sees', 'far'] as const) expect(within(part, USUAL_VIEW[part])).toBe(USUAL_VIEW[part]);
  });
  it('remembers what was chosen', () => {
    expect(readView(JSON.stringify({ mouse: 45, sees: 90, far: 12 }))).toEqual({ mouse: 45, sees: 90, far: 12 });
  });
  it('ignores anything broken, and keeps the rest', () => {
    for (const bad of ['', '{', 'null', '5', '"fast"', '[]']) expect(readView(bad)).toEqual(USUAL_VIEW);
    expect(readView('{"mouse":"fast","sees":80}')).toEqual({ ...USUAL_VIEW, sees: 80 });
    expect(readView('{"mouse":null,"sees":1e999}')).toEqual(USUAL_VIEW);
  });
  it('never goes past the ends of a slider, so the mouse always works', () => {
    expect(readView('{"mouse":0,"sees":500}')).toEqual({ ...USUAL_VIEW, mouse: RANGES.mouse.least, sees: RANGES.sees.most });
    expect(readView('{"mouse":-50,"sees":-1}')).toEqual({ ...USUAL_VIEW, mouse: RANGES.mouse.least, sees: RANGES.sees.least });
    expect(RANGES.mouse.least).toBeGreaterThan(0);
  });
  it('snaps to the steps, and says it in words', () => {
    expect([within('mouse', 47.4), within('sees', 80.6)]).toEqual([45, 81]);
    expect([viewWords('mouse', 45), viewWords('sees', 81), viewWords('far', 10)]).toEqual(['45%', '81°', '160']);
  });
});
