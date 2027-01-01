import type { Health } from '../players/health';
import type { Effects } from './effects';

/** Below this share of health, the edges of the screen stay dark. */
const LOW = 0.3;

/** The health bar, the dark edges after being hurt, and the message while the player is down. */
export function createHealthView(page: Document, effects: Effects) {
  const find = (id: string) => {
    const found = page.querySelector<HTMLElement>(id);
    if (!found) throw new Error(`index.html is missing ${id}`);
    return found;
  };
  const [bar, edges, down] = [find('#health i'), find('#hurt'), find('#down')];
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
    /** `wait` is how many seconds until the player is back up, or 0 if they aren't down. */
    draw(health: Health, wait: number): void {
      bar.style.width = `${(health.now / health.most) * 100}%`;
      edges.style.opacity = (shown * (effects.reduced ? 0.5 : 1)).toFixed(2);
      down.classList.toggle('shown', wait > 0);
      if (wait > 0) down.textContent = `You're down. Back up in ${Math.ceil(wait)}`;
    },
  };
}
