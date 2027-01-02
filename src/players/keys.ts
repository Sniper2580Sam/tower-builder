/** Everything a key can do, in the order it's listed in the settings. The hotbar numbers and Esc never change. */
export const ACTIONS = {
  forward: 'Forwards', back: 'Backwards', left: 'Left', right: 'Right', jump: 'Jump', sprint: 'Sprint', crouch: 'Crouch',
  sword: 'Sword', bow: 'Bow', spear: 'Spear', axe: 'Battle axe', maul: 'War hammer', crossbow: 'Crossbow', hammer: "Builder's hammer", light: 'Light TNT', shape: 'Shape', ready: 'Ready-made buildings', heart: 'Heartstone', raid: 'Start a raid',
} as const;
export type Action = keyof typeof ACTIONS;
/** The key for each action, as the browser names it, such as KeyW. */
export type Keys = Readonly<Record<Action, string>>;

export const USUAL: Keys = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'Shift', crouch: 'KeyC', sword: 'KeyQ', bow: 'KeyE', spear: 'KeyV', axe: 'KeyX', maul: 'KeyZ', crossbow: 'KeyY', hammer: 'KeyT', light: 'KeyF', shape: 'KeyR', ready: 'KeyB', heart: 'KeyH', raid: 'KeyG',
};
const all = Object.keys(ACTIONS) as Action[];

/** The two Shift keys count as one. */
export const keyOf = (code: string) => (code.startsWith('Shift') ? 'Shift' : code);

const SIGNS: Record<string, string> = {
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Meta: 'The Windows or Command key', Control: 'Ctrl',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
};

/** What to call a key on screen. Short, because the hotbar and the list of keys have little room. */
export const nameOf = (key: string): string =>
  SIGNS[key] ?? key.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/([a-z])([A-Z])/g, '$1 $2');

/** Why a key can't be chosen, or null if it can. */
export function whyNotKey(code: string): string | null {
  if (!code) return "The game can't tell which key that is";
  if (/^(Control|Meta|Alt)/.test(code)) return `${nameOf(code.replace(/Left$|Right$/, ''))} can set off browser shortcuts, and some close the game`;
  if (/^Digit/.test(code)) return 'The number keys choose blocks';
  if (/^(Escape|F\d+|ContextMenu|PrintScreen|CapsLock|NumLock|ScrollLock|Pause)$/.test(code)) return `${nameOf(code)} is used by the browser or the computer`;
  return null;
}

/** Gives an action a new key. If something else had it, the two swap, so nothing is left without a key. */
export function changeKey(keys: Keys, action: Action, code: string): Keys {
  const key = keyOf(code);
  if (whyNotKey(code)) return keys;
  const other = all.find((one) => keys[one] === key);
  return { ...keys, ...(other ? { [other]: keys[action] } : {}), [action]: key };
}

/** Reads keys saved earlier. Anything missing or broken goes back to the usual keys. */
export function readKeys(saved: string | null): Keys {
  let found: Partial<Record<Action, unknown>> | null = null;
  try { found = JSON.parse(saved ?? 'null') as typeof found; } catch { /* broken */ }
  if (!found || typeof found !== 'object') return USUAL;
  let keys = USUAL;
  for (const action of all) {
    const key = found[action];
    if (typeof key === 'string') keys = changeKey(keys, action, key);
  }
  return keys;
}
