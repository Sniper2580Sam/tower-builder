import { describe, expect, it } from 'vitest';
import { ACTIONS, type Action, changeKey, keyOf, type Keys, nameOf, readKeys, USUAL, whyNotKey } from '../src/players/keys';

const actions = Object.keys(ACTIONS) as Action[];
const different = (keys: Keys) => new Set(Object.values(keys)).size === actions.length;

describe('choosing keys', () => {
  it('starts with a different key that is allowed for every action', () => {
    expect(different(USUAL)).toBe(true);
    for (const key of Object.values(USUAL)) expect(whyNotKey(key)).toBeNull();
  });
  it('changes one action and leaves the rest', () => {
    expect(changeKey(USUAL, 'crouch', 'KeyX')).toEqual({ ...USUAL, crouch: 'KeyX' });
  });
  it('swaps with whatever already had the key', () => {
    const keys = changeKey(USUAL, 'sword', 'KeyE');
    expect(keys.sword).toBe('KeyE');
    expect(keys.bow).toBe('KeyQ');
    expect(different(keys)).toBe(true);
    expect(changeKey(USUAL, 'sword', 'KeyQ')).toEqual(USUAL);
  });
  it('treats both Shift keys as one', () => {
    expect(keyOf('ShiftRight')).toBe(keyOf('ShiftLeft'));
    expect(changeKey(USUAL, 'crouch', 'ShiftRight')).toMatchObject({ crouch: 'Shift', sprint: 'KeyC' });
  });
  it.each(['Escape', 'ControlLeft', 'ControlRight', 'MetaLeft', 'AltLeft', 'F5', 'F11', 'Digit1', 'Digit8', 'CapsLock', ''])('refuses %s, and says why', (code) => {
    expect(whyNotKey(code)).toBeTruthy();
    expect(changeKey(USUAL, 'crouch', code)).toEqual(USUAL);
  });
  it.each(['Digit9', 'Digit0', 'KeyZ', 'ArrowUp', 'Tab', 'Enter', 'Numpad5', 'Comma'])('allows %s', (code) => expect(whyNotKey(code)).toBeNull());
});

describe('remembering keys', () => {
  it('reads back what was saved', () => {
    const keys = changeKey(changeKey(USUAL, 'forward', 'ArrowUp'), 'sword', 'KeyE');
    expect(readKeys(JSON.stringify(keys))).toEqual(keys);
  });
  it('goes back to the usual keys for anything missing or broken', () => {
    for (const saved of [null, '', 'nonsense', '5', '[]', 'null', '{"jump":7}', '{"fly":"KeyZ"}']) expect(readKeys(saved)).toEqual(USUAL);
    expect(readKeys('{"jump":"KeyJ"}')).toEqual({ ...USUAL, jump: 'KeyJ' });
    expect(readKeys('{"jump":"Escape","crouch":"KeyX"}')).toEqual({ ...USUAL, crouch: 'KeyX' });
  });
  it('never ends up with one key for two things, whatever was saved', () => {
    for (const saved of ['{"jump":"KeyW"}', '{"jump":"KeyJ","crouch":"KeyJ"}', '{"forward":"KeyS","back":"KeyS","left":"KeyS"}']) expect(different(readKeys(saved))).toBe(true);
  });
  it('reads back every swap exactly', () => {
    let keys = USUAL;
    const codes = ['KeyE', 'KeyW', 'Shift', 'KeyZ', 'Space', 'KeyC', 'KeyA', 'KeyQ', 'KeyF', 'KeyP'];
    for (let i = 0; i < 200; i++) {
      keys = changeKey(keys, actions[(i * 7) % actions.length]!, codes[(i * 3 + (i >> 3)) % codes.length]!);
      expect(different(keys)).toBe(true);
      expect(readKeys(JSON.stringify(keys))).toEqual(keys);
    }
  });
});

describe('naming keys', () => {
  it.each([['KeyQ', 'Q'], ['Space', 'Space'], ['Shift', 'Shift'], ['Digit9', '9'], ['ArrowUp', '↑'], ['Comma', ','], ['Numpad5', 'Num 5'], ['NumpadEnter', 'Num Enter'], ['NumpadAdd', 'Num +'], ['Control', 'Ctrl'], ['PageUp', 'Page Up']])('calls %s %s', (key, name) =>
    expect(nameOf(key)).toBe(name));
});
