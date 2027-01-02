import { type Hands, PLACEABLE, shapesFor, TOOLS, WEAPONS } from '../players/build';
import { type Action, keyOf, type Keys } from '../players/keys';
import type { Moves } from '../players/player';
import type { ViewChoice } from '../players/view';
import { READY } from '../world/kit/ready';
import { BLOCK } from '../world/blocks';
import { SHAPE } from '../world/shapes';
import { createScroll } from './scroll';

/** Every place on the hotbar. */
const SLOTS = PLACEABLE.length + WEAPONS.length + TOOLS.length;
const LOOK_LIMIT = Math.PI / 2 - 0.01;

export interface Input {
  /** What the player is asking for right now. All still while the game is paused. */
  moves(): Moves;
  /** The mouse buttons and the chosen block. Call once per step: it forgets clicks once they've been read. */
  hands(): Hands;
  look(): { yaw: number; pitch: number };
  /** Call every step that something stops the player looking all the way up or down. It brings the look itself back, so the view never sticks or jumps. */
  keepWithin(limit: (pitch: number) => number): void;
  /** The shape chosen for each block, apart from full ones, for a saved world. */
  shapes(): [block: number, shape: number][];
  playing(): boolean;
}

/** The chosen keys, the number keys and the mouse. `settings` is read live. Clicking `target` captures the mouse, and Esc lets it go. `from` is where a saved world left off, and `chosen` is what shapes() gave then. */
export function createInput(target: HTMLElement, sensitivity: number, settings: { readonly keys: Keys; readonly view: Readonly<ViewChoice> }, onChange: (playing: boolean) => void, from: { yaw: number; pitch: number; slot: number } = { yaw: 0, pitch: 0, slot: 0 }, chosen: readonly (readonly [block: number, shape: number])[] = []): Input {
  const held = new Set<string>();
  const LEFT = 0;
  const RIGHT = 2;
  const down = new Set<number>();
  const clicked = new Set<number>();
  let slot = Math.min(from.slot, SLOTS - 1);
  let lighting = false;
  let heart = false;
  let raid = false;
  /** Which shape was last chosen for each block, as a place in its list. */
  const shapes = PLACEABLE.map((name, i) => {
    const shape = chosen.find(([block]) => block === BLOCK[name])?.[1];
    return Math.max(0, shapesFor(i).findIndex((one) => SHAPE[one] === shape));
  });
  /** True once the wheel has been turned while the shape key is down, so letting go doesn't also go to the next one. */
  let turned = false;
  const nextShape = (by: number) => { const most = shapesFor(slot).length; if (most > 1) shapes[slot] = (shapes[slot]! + by + most) % most; };
  /** Ready-made buildings have a hotbar of their own, and the same keys choose and turn them. */
  let [building, kind, turns] = [false, 0, 0];
  const turn = (by: number) => { if (building) turns = (turns + by + 4) % 4; else nextShape(by); };
  const scroll = createScroll();
  let { yaw, pitch } = from;
  const playing = () => document.pointerLockElement === target;
  const letGo = () => {
    held.clear();
    down.clear();
    clicked.clear();
    lighting = heart = raid = false;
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
    if (on('shape')) { if (by) { turned = true; turn(by); } } else if (building) kind = (kind + by + READY.length) % READY.length; else slot = (slot + by + SLOTS) % SLOTS;
  });

  addEventListener('keydown', (e) => {
    if (!playing()) return;
    // Stops Space scrolling, and Tab or Alt moving away from the game.
    if (!e.ctrlKey && !e.metaKey && !/^F\d+$/.test(e.code)) e.preventDefault();
    const key = keyOf(e.code);
    held.add(key);
    if (key === settings.keys.light && !e.repeat) lighting = true;
    if (key === settings.keys.heart && !e.repeat) heart = true;
    if (key === settings.keys.raid && !e.repeat) raid = true;
    if (key === settings.keys.shape && !e.repeat) turned = false;
    // 1 to 9, and then 0 for the tenth.
    const number = Number(/^Digit(\d)$/.exec(e.code)?.[1]);
    if (number >= 0 && !building) slot = (number + 9) % 10;
    else if (number > 0 && number <= READY.length) kind = number - 1;
    if (key === settings.keys.ready && !e.repeat) building = !building;
    const other = [...WEAPONS, ...TOOLS].findIndex((one) => settings.keys[one] === key);
    if (other >= 0) slot = PLACEABLE.length + other;
    // Anything else to hold puts the building away.
    if (other >= 0 || key === settings.keys.heart) building = false;
  });
  addEventListener('keyup', (e) => {
    const key = keyOf(e.code);
    // A tap goes to the next shape. Holding it and turning the wheel goes either way.
    if (held.delete(key) && key === settings.keys.shape && !turned && playing()) turn(1);
  });

  addEventListener('mousemove', (e) => {
    if (!playing()) return;
    // Some browsers report a huge jump now and then. Nobody turns that far in one event.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    const turn = sensitivity * (settings.view.mouse / 100);
    yaw = (yaw - e.movementX * turn) % (Math.PI * 2);
    pitch = Math.max(-LOOK_LIMIT, Math.min(LOOK_LIMIT, pitch - e.movementY * turn));
  });

  const on = (action: Action) => held.has(settings.keys[action]);
  return {
    moves: () => ({
      forward: Number(on('forward')) - Number(on('back')),
      right: Number(on('right')) - Number(on('left')),
      jump: on('jump'),
      sprint: on('sprint'),
      crouch: on('crouch'),
      yaw,
    }),
    hands() {
      const button = (which: number) => ({ clicked: clicked.has(which), held: down.has(which) });
      const hands = { breaking: button(LEFT), placing: button(RIGHT), slot, shape: shapesFor(slot)[shapes[slot] ?? 0]!, lighting, heart: { clicked: heart, held: on('heart') }, raid, ready: building ? { kind: READY[kind]!, turns } : null };
      clicked.clear();
      lighting = heart = raid = false;
      return hands;
    },
    look: () => ({ yaw, pitch }),
    keepWithin(limit) { pitch = limit(pitch); },
    shapes: () => PLACEABLE.flatMap((name, i): [number, number][] => (shapes[i] ? [[BLOCK[name], SHAPE[shapesFor(i)[shapes[i]]!]]] : [])),
    playing,
  };
}
