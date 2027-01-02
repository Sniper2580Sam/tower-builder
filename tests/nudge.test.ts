import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createNudge } from '../src/players/nudge';

const post = { x: 0, y: 50, z: 0 };
const DT = 1 / 60;
/** How many hints someone gets in this many seconds, and when the first one came. */
function wait(nudge: ReturnType<typeof createNudge>, seconds: number, { far = 5, busy = false } = {}): { hints: number; first: number } {
  let [hints, first] = [0, 0];
  for (let i = 0; i < seconds / DT; i++) if (nudge.step(DT, { x: far, y: 50, z: 0 }, busy)) { hints++; first ||= i * DT; }
  return { hints, first };
}

describe('a nudge', () => {
  it('comes after a while beside the post, now and then, and gives up in the end', () => {
    const nudge = createNudge(post, () => true, tuning);
    expect(wait(nudge, tuning.nudgeAfter - 1).hints).toBe(0);
    expect(wait(nudge, 2).hints).toBe(1);
    expect(wait(nudge, tuning.nudgeEvery * 2 + 1).hints).toBe(2);
    expect(wait(nudge, 600).hints).toBe(3);
    expect(wait(nudge, 600).hints).toBe(0);
  });
  it('never comes to someone far away, or already busy with it', () => {
    expect(wait(createNudge(post, () => true, tuning), 300, { far: 30 }).hints).toBe(0);
    expect(wait(createNudge(post, () => true, tuning), 300, { busy: true }).hints).toBe(0);
  });
  it('stops for good if the post is swapped for something else between hints', () => {
    let standing = true;
    const nudge = createNudge(post, () => standing, tuning);
    expect(wait(nudge, tuning.nudgeAfter + 1).hints).toBe(1);
    standing = false;
    wait(nudge, 1);
    standing = true;
    expect(wait(nudge, 300).hints).toBe(0);
  });
  it('stops for good once the post has gone', () => {
    let standing = true;
    const nudge = createNudge(post, () => standing, tuning);
    expect(wait(nudge, tuning.nudgeAfter + 1).hints).toBe(1);
    standing = false;
    expect(wait(nudge, 300).hints).toBe(0);
    standing = true;
    expect(wait(nudge, 300).hints).toBe(0);
  });
});
