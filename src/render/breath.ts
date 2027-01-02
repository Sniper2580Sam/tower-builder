/** How many bubbles a full breath is. */
export const BUBBLES = 10;
/** How many still show. The last one stays until the air is really gone. */
export const bubblesFor = (share: number): number => Math.max(0, Math.ceil(share * BUBBLES - 1e-9));

/** The row of bubbles appears once this much air is left, so bobbing in shallow water doesn't make it blink. It goes once they're full again. */
const SHOWS = 0.95;

/** The row of bubbles above the health bar. */
export function createBreathView(page: Document) {
  const row = page.querySelector<HTMLElement>('#air');
  if (!row) throw new Error('index.html is missing #air');
  const bubbles = Array.from({ length: BUBBLES }, () => row.appendChild(page.createElement('i')));
  let shown = -1;
  let showing = false;
  return {
    draw(share: number): void {
      showing = share < (showing ? 1 : SHOWS);
      page.body.classList.toggle('no-breath', showing);
      const now = bubblesFor(share);
      if (now === shown) return;
      shown = now;
      bubbles.forEach((bubble, i) => bubble.classList.toggle('popped', i >= now));
    },
  };
}
