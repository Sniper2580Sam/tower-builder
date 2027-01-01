import type { Moves } from '../players/player';

const LOOK_LIMIT = Math.PI / 2 - 0.01;

export interface Input {
  /** What the player is asking for right now. All still while the game is paused. */
  moves(): Moves;
  look(): { yaw: number; pitch: number };
  playing(): boolean;
}

/** WASD, Space, Shift and the mouse. Clicking `target` captures the mouse, and Esc lets it go. */
export function createInput(target: HTMLElement, sensitivity: number, onChange: (playing: boolean) => void): Input {
  const held = new Set<string>();
  let yaw = 0;
  let pitch = 0;
  const playing = () => document.pointerLockElement === target;

  target.addEventListener('click', () => {
    if (playing()) return;
    // Browsers refuse for about a second after Esc. Clicking again works.
    Promise.resolve(target.requestPointerLock()).catch(() => {});
  });
  document.addEventListener('pointerlockchange', () => {
    held.clear();
    onChange(playing());
  });
  addEventListener('blur', () => held.clear());

  addEventListener('keydown', (e) => {
    if (!playing()) return;
    // Stops Space scrolling, and Tab or Alt moving away from the game.
    if (!e.ctrlKey && !e.metaKey && !/^F\d+$/.test(e.code)) e.preventDefault();
    held.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));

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
      yaw,
    }),
    look: () => ({ yaw, pitch }),
    playing,
  };
}
