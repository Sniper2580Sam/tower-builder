/** What the player has chosen. Read it live: it can change whenever the game is paused. */
export interface Effects { reduced: boolean }

const SAVED = 'reduce-effects';

/** Ties the tick box on the menu to the game, and remembers it for next time on this computer. */
export function createEffects(box: HTMLInputElement): Effects {
  let saved: string | null = null;
  // Some private windows refuse to remember anything. The box still works there.
  try { saved = localStorage.getItem(SAVED); } catch { /* not remembered */ }
  // Starts ticked for anyone who has asked their computer for less movement.
  const effects = { reduced: saved === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : saved === 'yes' };
  box.checked = effects.reduced;
  box.addEventListener('change', () => {
    effects.reduced = box.checked;
    try { localStorage.setItem(SAVED, box.checked ? 'yes' : 'no'); } catch { /* not remembered */ }
  });
  // Clicking anywhere else on the menu starts the game.
  box.closest('label')?.addEventListener('click', (e) => e.stopPropagation());
  return effects;
}
