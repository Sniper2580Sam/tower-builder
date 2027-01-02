const TURN = Math.PI * 2;
/** How much of the circle the strip shows, from one end to the other. */
const SEES = (150 * Math.PI) / 180;
/** The marks along it, every 15 degrees from north, round through east. The sun rises in the east. */
const MARKS = Array.from({ length: 24 }, (_, i) => ({ at: (i / 24) * TURN, name: i % 3 ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 3]! }));
/** Closer than this to the Heartstone, its mark would spin about, so it hides. In blocks. */
const HERE = 4;

/** The bearing from one place to another: 0 is north and a quarter turn is east. */
export const bearingTo = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, from.z - to.z);

/** Where a bearing sits on the strip for someone looking this way: -1 is the left end, 0 the middle and 1 the right end. It can be off either end. */
export function placeOn(bearing: number, yaw: number): number {
  // A player's yaw runs the other way round from a compass.
  const off = bearing + yaw;
  return Math.atan2(Math.sin(off), Math.cos(off)) / (SEES / 2);
}

/** The strip along the top of the screen that shows which way the player is looking, and the way home. */
export function createCompass(page: Document, choice: { readonly compass: boolean }) {
  const strip = page.querySelector<HTMLElement>('#compass');
  if (!strip) throw new Error('index.html is missing #compass');
  const band = strip.querySelector<HTMLElement>('div')!;
  const home = strip.querySelector<HTMLElement>('.home')!;
  const far = home.querySelector<HTMLElement>('b')!;
  const danger = strip.querySelector<HTMLElement>('.foe')!;
  const marks = MARKS.map(({ at, name }) => {
    const mark = page.createElement('span');
    mark.textContent = name;
    mark.className = name.length === 1 ? 'main' : name ? 'between' : 'tick';
    band.append(mark);
    return { mark, at };
  });
  /** Fades towards the ends, so that marks never pop in or out. */
  const put = (one: HTMLElement, place: number, solid: number) => {
    one.style.left = `${50 + place * 50}%`;
    one.style.opacity = solid.toFixed(2);
  };
  return {
    /** `heart` is where the Heartstone stands, or null while it's in the pack. `foe` is the way to the nearest raider, or to where the next ones will turn up. */
    draw(from: { x: number; z: number }, yaw: number, heart: { x: number; z: number } | null, foe: { x: number; z: number } | null = null): void {
      strip.classList.toggle('shown', choice.compass);
      if (!choice.compass) return;
      for (const { mark, at } of marks) {
        const place = placeOn(at, yaw);
        put(mark, place, Math.min(1, Math.max(0, (1 - Math.abs(place)) * 5)));
      }
      danger.hidden = !foe;
      if (foe) {
        const place = placeOn(bearingTo(from, foe), yaw);
        put(danger, Math.min(0.97, Math.max(-0.97, place)), Math.abs(place) > 0.97 ? 0.75 : 1);
      }
      const middle = heart && { x: heart.x + 0.5, z: heart.z + 0.5 };
      const blocks = middle ? Math.hypot(middle.x - from.x, middle.z - from.z) : 0;
      home.hidden = !middle || blocks < HERE;
      if (!middle || home.hidden) return;
      // When it's behind the player, it waits at the end that's the quicker way to turn.
      const place = placeOn(bearingTo(from, middle), yaw);
      put(home, Math.min(0.94, Math.max(-0.94, place)), Math.abs(place) > 0.94 ? 0.75 : 1);
      const words = String(Math.round(blocks));
      if (far.textContent !== words) far.textContent = words;
    },
  };
}
