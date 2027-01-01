/** A pause this long, in milliseconds, means the next movement is a new scroll. */
const PAUSE = 200;
/** A clicky wheel moves at least this many pixels in one go. */
const CLICK = 40;
/** How far a smooth wheel or trackpad has to travel for each further slot, and the least time that takes. */
const FAR = 120;
const SLOWEST = 200;
/** Pixels in one unit of a wheel event's deltaMode: pixels, lines or pages. */
const UNIT = [1, 34, 400];

/**
 * Turns wheel events into slots to move: -1, 0 or 1. A clicky wheel moves one slot per click. Smooth wheels and
 * trackpads send dozens of tiny movements, so those move one slot straight away, and then only if the scroll keeps going.
 */
export function createScroll(): (delta: number, mode: number, time: number) => number {
  let last = -Infinity;
  let moved = -Infinity;
  let way = 0;
  let far = 0;
  let clicky = false;
  return (delta, mode, time) => {
    if (!delta) return 0;
    const pixels = delta * (UNIT[mode] ?? 1);
    const fresh = time - last > PAUSE || Math.sign(pixels) !== way;
    last = time;
    way = Math.sign(pixels);
    clicky = Math.abs(pixels) >= CLICK && (fresh || clicky);
    far += Math.abs(pixels);
    if (!fresh && !clicky && (far < FAR || time - moved < SLOWEST)) return 0;
    far = 0;
    moved = time;
    return way;
  };
}
