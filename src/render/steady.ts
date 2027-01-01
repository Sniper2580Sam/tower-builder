/**
 * Stops something big from jumping back and forth fast enough to strobe. The first change shows at once. After that it waits
 * `gap` seconds before the next one, and then shows wherever things have got to by then.
 * `same` says whether two of them look alike. Time may go back to 0.
 */
export function createSteady<T>(gap: number, same: (a: T, b: T) => boolean) {
  let shown: { what: T } | null = null;
  let changed = -Infinity;
  return (what: T, time: number): T => {
    if (shown && same(shown.what, what)) return shown.what;
    if (shown && time >= changed && time < changed + gap) return shown.what;
    shown = { what };
    changed = time;
    return what;
  };
}
