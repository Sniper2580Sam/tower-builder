import { type Action, ACTIONS, changeKey, type Keys, nameOf, readKeys, USUAL, whyNotKey } from '../players/keys';
import { RANGES, readShows, readView, type ShowChoice, USUAL_VIEW, type ViewChoice, viewWords, within } from '../players/view';

const SAVED = 'keys';
const SAVED_VIEW = 'view';
const SAVED_SHOWS = 'shows';

/** Remembers the chosen keys on this computer, and shows them wherever they're mentioned on the page. */
function createKeys(page: Document) {
  let saved: string | null = null;
  // Some private windows refuse to remember anything. Changing keys still works there.
  try { saved = localStorage.getItem(SAVED); } catch { /* not remembered */ }
  let keys = readKeys(saved);
  const show = () => {
    // Anything marked with data-keys lists the keys for those actions.
    for (const place of page.querySelectorAll<HTMLElement>('[data-keys]')) {
      place.textContent = place.dataset.keys!.split(' ').map((action) => nameOf(keys[action as Action])).join(place.dataset.between ?? ' ');
    }
  };
  return {
    get now(): Keys { return keys; },
    show,
    use(next: Keys): void {
      keys = next;
      try { localStorage.setItem(SAVED, JSON.stringify(keys)); } catch { /* not remembered */ }
      show();
    },
  };
}

/** Ties the sliders to the game, and remembers them on this computer. The view behind the menu changes as they move. */
function createSliders(page: HTMLElement, usual: HTMLElement): ViewChoice {
  let saved: string | null = null;
  try { saved = localStorage.getItem(SAVED_VIEW); } catch { /* not remembered */ }
  const view = readView(saved);
  const sliders = [...page.querySelectorAll<HTMLInputElement>('input[type=range]')].map((slider) => ({ slider, part: slider.name as keyof ViewChoice }));
  const show = () => {
    for (const { slider, part } of sliders) {
      const words = viewWords(part, view[part]);
      slider.value = String(view[part]);
      slider.setAttribute('aria-valuetext', words);
      slider.nextElementSibling!.textContent = words;
    }
  };
  const use = (next: Partial<ViewChoice>) => {
    Object.assign(view, next);
    try { localStorage.setItem(SAVED_VIEW, JSON.stringify(view)); } catch { /* not remembered */ }
    show();
  };
  for (const { slider, part } of sliders) {
    const { least, most, step } = RANGES[part];
    Object.assign(slider, { min: String(least), max: String(most), step: String(step) });
    slider.addEventListener('input', () => use({ [part]: within(part, Number(slider.value)) }));
  }
  usual.addEventListener('click', () => use(USUAL_VIEW));
  show();
  return view;
}

/** Ties the tick boxes to the game, and remembers them on this computer. */
function createSwitches(page: HTMLElement): ShowChoice {
  let saved: string | null = null;
  try { saved = localStorage.getItem(SAVED_SHOWS); } catch { /* not remembered */ }
  const shows = readShows(saved);
  for (const box of page.querySelectorAll<HTMLInputElement>('input[type=checkbox]')) {
    const part = box.name as keyof ShowChoice;
    box.checked = shows[part];
    box.addEventListener('change', () => {
      shows[part] = box.checked;
      try { localStorage.setItem(SAVED_SHOWS, JSON.stringify(shows)); } catch { /* not remembered */ }
    });
  }
  return shows;
}

/** What the player has chosen. Read it live: it can change whenever the game is paused. */
export interface Settings { readonly keys: Keys; readonly view: Readonly<ViewChoice>; readonly shows: Readonly<ShowChoice> }

/** The settings page on the menu. */
export function createSettings(menu: HTMLElement): Settings {
  const find = <T extends HTMLElement>(id: string) => {
    const found = menu.querySelector<T>(id);
    if (!found) throw new Error(`index.html is missing ${id}`);
    return found;
  };
  const [open, page, list, note, usual, done] = [find('#open-settings'), find('#settings'), find('#keys'), find('#key-note'), find('#usual-keys'), find('#close-settings')];
  const keys = createKeys(document);
  const view = createSliders(page, find('#usual-view'));
  const shows = createSwitches(page);
  let changing: Action | null = null;
  /** Whether settings have opened or closed since the last click. */
  let turned = false;

  const buttons = new Map<Action, HTMLButtonElement>();
  for (const [action, words] of Object.entries(ACTIONS) as [Action, string][]) {
    const row = document.createElement('div');
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => ask(changing === action ? null : action));
    const name = document.createElement('span');
    name.textContent = words;
    button.setAttribute('aria-label', words);
    row.append(name, button);
    list.append(row);
    buttons.set(action, button);
  }

  function draw(words = 'Click a key, then press the one you want instead.'): void {
    for (const [action, button] of buttons) {
      button.textContent = action === changing ? 'Press a key' : nameOf(keys.now[action]);
      button.classList.toggle('changing', action === changing);
    }
    note.textContent = words;
  }
  function ask(action: Action | null): void {
    changing = action;
    draw(action ? 'Press the new key, or Esc to keep the old one.' : undefined);
  }
  function show(on: boolean): void {
    changing = null;
    turned = true;
    menu.classList.toggle('in-settings', on);
    draw();
    // Otherwise the arrow keys could still move a slider during the game.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  // Clicking anything else, such as a slider, means they've changed their mind. Otherwise the next arrow key would become that key.
  page.addEventListener('pointerdown', (e) => { if (changing && !list.contains(e.target as Node)) ask(null); });
  open.addEventListener('click', () => show(true));
  done.addEventListener('click', () => show(false));
  usual.addEventListener('click', () => {
    changing = null;
    keys.use(USUAL);
    draw('Back to the usual keys.');
  });
  // The rest of a double or triple click on Done would tick "Reduce effects" or start the game, whichever has just appeared
  // there. Only those are dropped: browsers can refuse the first clicks to carry on after a pause, so those must count.
  menu.addEventListener('click', (e) => {
    if (turned && e.detail > 1) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    turned = false;
  }, true);
  // Clicking anywhere else on the menu starts the game, so nothing on this page may get that far.
  for (const part of [open, page]) part.addEventListener('click', (e) => e.stopPropagation());
  menu.addEventListener('click', (e) => { if (menu.classList.contains('in-settings')) e.stopPropagation(); });

  addEventListener('keydown', (e) => {
    if (!menu.classList.contains('in-settings')) return;
    if (!changing) {
      if (e.code === 'Escape') show(false);
      return;
    }
    e.preventDefault();
    if (e.repeat) return;
    const action = changing;
    if (e.code === 'Escape') return ask(null);
    const problem = whyNotKey(e.code);
    if (problem) return draw(`${problem}. Press another.`);
    const next = changeKey(keys.now, action, e.code);
    buttons.get(action)!.blur();
    const swapped = (Object.keys(ACTIONS) as Action[]).find((one) => one !== action && next[one] !== keys.now[one]);
    changing = null;
    keys.use(next);
    draw(swapped ? `${ACTIONS[swapped]} had that key, so it's now ${nameOf(next[swapped])}.` : undefined);
  });

  keys.show();
  draw();
  return { get keys() { return keys.now; }, view, shows };
}
