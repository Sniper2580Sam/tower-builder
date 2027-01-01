const STEP = 1 / 60;

/** Updates run at a fixed 60 per second, so the game plays the same on every screen. */
export function startLoop(update: (dt: number) => void, draw: () => void): void {
  let last = performance.now();
  let owed = 0;
  const frame = (now: number) => {
    owed += Math.min((now - last) / 1000, 0.25);
    last = now;
    while (owed >= STEP) {
      update(STEP);
      owed -= STEP;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
