/** Seconds in one update. */
export const STEP = 1 / 60;

/**
 * Updates run at a fixed 60 per second, so the game plays the same on every screen.
 * draw gets how far we are towards the next update, from 0 to 1, to smooth out fast screens.
 */
export function startLoop(update: (dt: number) => void, draw: (blend: number) => void): void {
  let last = performance.now();
  let owed = 0;
  const frame = (now: number) => {
    owed += Math.min(Math.max(now - last, 0) / 1000, 0.25);
    last = now;
    while (owed >= STEP) {
      update(STEP);
      owed -= STEP;
    }
    draw(owed / STEP);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
