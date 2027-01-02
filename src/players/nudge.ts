// A quiet hint for someone who stays near something important without touching it. See "A nudge when someone's stuck" in
// DESIGN.md. For now it's only the post in the ruined tower beside the start.

/** How close counts as near, in blocks. */
const NEAR = 14;
/** It gives up after this many. By then they've noticed, or don't want to know. */
const MOST = 6;

export interface NudgeTuning {
  /** Seconds near it before the first hint, and between hints. */
  nudgeAfter: number;
  nudgeEvery: number;
}

/** `standing` is false once it's been knocked down or swapped for something else, and then there's nothing left to hint at. */
export function createNudge(at: { x: number; y: number; z: number }, standing: () => boolean, t: NudgeTuning) {
  let wait = t.nudgeAfter;
  let given = 0;
  let over = false;
  return {
    /** True when it's time for a hint. `busy` is for when they're already hitting it, or there's a raid on. */
    step(dt: number, player: { x: number; y: number; z: number }, busy: boolean): boolean {
      if (over || Math.hypot(player.x - at.x, player.z - at.z) > NEAR || Math.abs(player.y - at.y) > NEAR) return false;
      if (!standing()) { over = true; return false; }
      if (busy) wait = Math.max(wait, t.nudgeEvery);
      wait -= dt;
      if (wait > 0) return false;
      wait = t.nudgeEvery;
      over = ++given >= MOST;
      return true;
    },
  };
}
