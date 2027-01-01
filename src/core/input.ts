import type { Point } from '../world/level';

const KEYS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' },
] as const;

export interface Input { direction(player: 0 | 1): Point }

/** Keyboard: WASD and arrows. Touch: drag on the left half for player 1, right half for player 2. */
export function createInput(target: HTMLElement, deadZone: number): Input {
  const held = new Set<string>();
  const drags = new Map<number, { player: number; start: Point; now: Point }>();

  addEventListener('keydown', (e) => {
    if (e.code.startsWith('Arrow')) e.preventDefault();
    held.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); drags.clear(); });

  target.addEventListener('pointerdown', (e) => {
    const at = { x: e.clientX, y: e.clientY };
    drags.set(e.pointerId, { player: e.clientX < innerWidth / 2 ? 0 : 1, start: at, now: at });
    target.setPointerCapture(e.pointerId);
  });
  target.addEventListener('pointermove', (e) => {
    const drag = drags.get(e.pointerId);
    if (drag) drag.now = { x: e.clientX, y: e.clientY };
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    target.addEventListener(type, (e) => drags.delete(e.pointerId));
  }

  return {
    direction(player) {
      for (const drag of drags.values()) {
        if (drag.player !== player) continue;
        const x = drag.now.x - drag.start.x;
        const y = drag.now.y - drag.start.y;
        const length = Math.hypot(x, y);
        if (length > deadZone) return { x: x / length, y: y / length };
      }
      const keys = KEYS[player];
      return {
        x: Number(held.has(keys.right)) - Number(held.has(keys.left)),
        y: Number(held.has(keys.down)) - Number(held.has(keys.up)),
      };
    },
  };
}
