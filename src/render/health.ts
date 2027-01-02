import type { Health } from '../players/health';
import type { Effects } from './effects';

/** Below this share of health, the edges of the screen stay dark. */
const LOW = 0.3;

/** The health bar, and the dark edges after being hurt. */
export function createHealthView(page: Document, effects: Effects) {
  const find = (id: string) => {
    const found = page.querySelector<HTMLElement>(id);
    if (!found) throw new Error(`index.html is missing ${id}`);
    return found;
  };
  const [bar, edges] = [find('#health i'), find('#hurt')];
  let dark = 0;
  let shown = 0;
  return {
    /** Call every step, with how much the player was just hurt. */
    step(dt: number, hurt: number, health: Health): void {
      const low = health.now < health.most * LOW ? 0.45 : 0;
      // Fades slowly, so that lots of small hits are one long shadow and never a flicker.
      dark = Math.max(low, Math.min(0.9, dark + hurt * 0.09) - dt * 0.45);
      shown += (dark - shown) * (1 - Math.exp(-9 * dt));
    },
    draw(health: Health): void {
      // Gold while raiders can't hurt them.
      bar.classList.toggle('safe', !!health.safe);
      bar.style.width = `${(health.now / health.most) * 100}%`;
      edges.style.opacity = (shown * (effects.reduced ? 0.5 : 1)).toFixed(2);
    },
  };
}
