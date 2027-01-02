import type { Health } from '../players/health';
import type { Heartstone } from '../world/heartstone';
import type { Effects } from './effects';

/** Below this share of health, the edges of the screen stay dark. */
const LOW = 0.3;

const STATES: Record<Heartstone['state'], string> = {
  attacked: 'The Heartstone is under attack', hurt: 'The Heartstone is damaged', mending: 'The Heartstone is mending', whole: 'The Heartstone is safe',
};

/** The health bar, the dark edges after being hurt, and how the Heartstone is doing. */
export function createHealthView(page: Document, effects: Effects) {
  const find = (id: string) => {
    const found = page.querySelector<HTMLElement>(id);
    if (!found) throw new Error(`index.html is missing ${id}`);
    return found;
  };
  const [bar, edges, stone, state, left] = [find('#health i'), find('#hurt'), find('#stone'), find('#stone span'), find('#stone i')];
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
    draw(health: Health, heart: Heartstone, raid: boolean): void {
      // Gold while raiders can't hurt them.
      bar.classList.toggle('safe', !!health.safe);
      bar.style.width = `${(health.now / health.most) * 100}%`;
      edges.style.opacity = (shown * (effects.reduced ? 0.5 : 1)).toFixed(2);
      // The Heartstone's health stays up for a whole raid, and afterwards until it has mended.
      const on = heart.at !== null && (raid || heart.state !== 'whole');
      stone.classList.toggle('shown', on);
      stone.classList.toggle('attacked', on && heart.state === 'attacked');
      if (!on) return;
      const words = `${STATES[heart.state]}: ${Math.ceil(heart.strength * 100)}%`;
      if (state.textContent !== words) state.textContent = words;
      left.style.width = `${heart.strength * 100}%`;
    },
  };
}
