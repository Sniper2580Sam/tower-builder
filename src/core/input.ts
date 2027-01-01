import { type Hands, PLACEABLE, shapesFor, WEAPONS } from '../players/build';
import type { Moves } from '../players/player';
import { createScroll } from './scroll';

/** Every place on the hotbar. */
const SLOTS = PLACEABLE.length + WEAPONS.length;
/** One key each for WEAPONS, close to W, A, S and D. */
const WEAPON_KEYS = ['KeyQ', 'KeyE'];
const LOOK_LIMIT = Math.PI / 2 - 0.01;

export interface Input {
  /** What the player is asking for right now. All still while the game is paused. */
  moves(): Moves;
  /** The mouse buttons and the chosen block. Call once per step: it forgets clicks once they've been read. */
  hands(): Hands;
  look(): { yaw: number; pitch: number };
  playing(): boolean;
}

/** WASD, Space, Shift, the number keys and the mouse. Clicking `target` captures the mouse, and Esc lets it go. `from` is where a saved world left off. */
export function createInput(target: HTMLElement, sensitivity: number, onChange: (playing: boolean) => void, from = { yaw: 0, pitch: 0, slot: 0 }): Input {
  const held = new Set<string>();
  const LEFT = 0;
  const RIGHT = 2;
  const down = new Set<number>();
  const clicked = new Set<number>();
  let slot = Math.min(from.slot, SLOTS - 1);
  let lighting = false;
  let heart = false;
  /** Which shape was last chosen for each block, as a place in its list. */
  const shapes = PLACEABLE.map(() => 0);
  /** True once the wheel has been turned while the shape key is down, so letting go doesn't also go to the next one. */
  let turned = false;
  const nextShape = (by: number) => { const most = shapesFor(slot).length; if (most > 1) shapes[slot] = (shapes[slot]! + by + most) % most; };
  const scroll = createScroll();
  let { yaw, pitch } = from;
  const playing = () => document.pointerLockElement === target;
  const letGo = () => {
    held.clear();
    down.clear();
    clicked.clear();
    lighting = heart = false;
  };

  target.addEventListener('click', () => {
    if (playing()) return;
    // Browsers refuse for about a second after Esc. Clicking again works.
    Promise.resolve(target.requestPointerLock()).catch(() => {});
  });
  document.addEventListener('pointerlockchange', () => {
    letGo();
    onChange(playing());
  });
  addEventListener('blur', letGo);

  // The click that starts the game doesn't count, because the mouse isn't captured yet.
  addEventListener('mousedown', (e) => {
    if (!playing()) return;
    down.add(e.button);
    clicked.add(e.button);
  });
  addEventListener('mouseup', (e) => down.delete(e.button));
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('wheel', (e) => {
    if (!playing()) return;
    const by = scroll(e.deltaY, e.deltaMode, e.timeStamp);
    if (held.has('KeyR')) { if (by) { turned = true; nextShape(by); } } else slot = (slot + by + SLOTS) % SLOTS;
  });

  addEventListener('keydown', (e) => {
    if (!playing()) return;
    // Stops Space scrolling, and Tab or Alt moving away from the game.
    if (!e.ctrlKey && !e.metaKey && !/^F\d+$/.test(e.code)) e.preventDefault();
    held.add(e.code);
    if (e.code === 'KeyF' && !e.repeat) lighting = true;
    if (e.code === 'KeyH' && !e.repeat) heart = true;
    if (e.code === 'KeyR' && !e.repeat) turned = false;
    // 1 to 9, and then 0 for the tenth.
    const number = Number(/^Digit(\d)$/.exec(e.code)?.[1]);
    if (number >= 0) slot = (number + 9) % 10;
    const weapon = WEAPON_KEYS.indexOf(e.code);
    if (weapon >= 0) slot = PLACEABLE.length + weapon;
  });
  addEventListener('keyup', (e) => {
    // A tap goes to the next shape. Holding it and turning the wheel goes either way.
    if (held.delete(e.code) && e.code === 'KeyR' && !turned && playing()) nextShape(1);
  });

  addEventListener('mousemove', (e) => {
    if (!playing()) return;
    // Some browsers report a huge jump now and then. Nobody turns that far in one event.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    yaw = (yaw - e.movementX * sensitivity) % (Math.PI * 2);
    pitch = Math.max(-LOOK_LIMIT, Math.min(LOOK_LIMIT, pitch - e.movementY * sensitivity));
  });

  const on = (code: string) => Number(held.has(code));
  return {
    moves: () => ({
      forward: on('KeyW') - on('KeyS'),
      right: on('KeyD') - on('KeyA'),
      jump: held.has('Space'),
      sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      // Not Ctrl: with W, that closes the browser tab.
      crouch: held.has('KeyC'),
      yaw,
    }),
    hands() {
      const button = (which: number) => ({ clicked: clicked.has(which), held: down.has(which) });
      const hands = { breaking: button(LEFT), placing: button(RIGHT), slot, shape: shapesFor(slot)[shapes[slot] ?? 0]!, lighting, heart: { clicked: heart, held: held.has('KeyH') } };
      clicked.clear();
      lighting = heart = false;
      return hands;
    },
    look: () => ({ yaw, pitch }),
    playing,
  };
}
