import { type Outcome, report, type SiegeState } from '../core/siege';

/** How long the big words stay up, in seconds, and how long they take to fade each way. */
const [HORN, OVER, FADE] = [5, 11, 0.6];

/** Minutes and seconds, as on a clock. */
export const clock = (seconds: number) => { const whole = Math.ceil(seconds); return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`; };

/** The line under the Heartstone's health, or nothing if there's no raid. `key` is the name of the raid key. */
export function raidLine(state: SiegeState, key: string): string {
  if (state.phase === 'quiet') return '';
  const wave = `Wave ${state.wave} of ${state.waves}`;
  if (state.phase === 'attack') return `${wave}: ${state.left} ${state.left === 1 ? 'raider' : 'raiders'} left`;
  return `${wave}${state.side ? ` from the ${state.side}` : ''} in ${clock(state.seconds)}. ${key} brings it now`;
}

/** How a raid is going: a line along the top, and big words when the horn sounds and when it's over. */
export function createSiegeView(page: Document) {
  const find = (id: string) => {
    const found = page.querySelector<HTMLElement>(id);
    if (!found) throw new Error(`index.html is missing ${id}`);
    return found;
  };
  const [line, box, headline, more] = [find('#raid'), find('#news'), find('#news b'), find('#news span')];
  const put = (one: HTMLElement, words: string) => { if (one.textContent !== words) one.textContent = words; };
  let showing: { wave: number } | { outcome: Outcome } | null = null;
  let age = 0;
  return {
    /** The horn has sounded for this wave. */
    horn(wave: number): void { [showing, age] = [{ wave }, 0]; },
    over(outcome: Outcome): void { [showing, age] = [{ outcome }, 0]; },
    /** Call every step. The words wait for anyone who's down, so that they don't miss how it ended. */
    step(dt: number, down: boolean): void { if (!down) age += dt; },
    /** `down` is true while the player is down, when other words have the middle of the screen. */
    draw(state: SiegeState, key: string, down: boolean): void {
      const words = raidLine(state, key);
      put(line, words);
      line.classList.toggle('shown', words !== '');
      const lasts = showing && ('outcome' in showing ? OVER : HORN);
      if (!showing || !lasts || age > lasts) { box.classList.remove('shown'); showing = null; return; }
      box.classList.toggle('shown', !down);
      box.style.opacity = Math.max(0, Math.min(1, age / FADE, (lasts - age) / FADE)).toFixed(2);
      if ('outcome' in showing) {
        const { headline: top, lines } = report(showing.outcome);
        put(headline, top);
        put(more, lines.join('\n'));
      } else {
        put(headline, showing.wave === 1 ? 'The raiders are coming' : `Wave ${showing.wave} is coming`);
        put(more, state.phase === 'waiting' && state.side ? `From the ${state.side}` : '');
      }
    },
  };
}
