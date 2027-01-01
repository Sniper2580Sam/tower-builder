import { SIDE } from '../world/shapes';
import type { BoxesAt } from '../world/solid';

interface Place { x: number; y: number; z: number }

/**
 * The block being pointed at, and the empty space in front of the side being looked at. `side` is that side, from SIDE
 * in shapes.ts, and `at` is the exact spot.
 */
export interface Target { block: Place; front: Place; side: number; at: Place }

/** Which way someone is looking. Yaw 0 faces -z, and looking up is positive. */
export function facing(yaw: number, pitch: number): Place {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
}

const AXES = ['x', 'y', 'z'] as const;
/** Follows a line from the eye until it meets part of a block. */
export function findTarget(eye: Place, way: Place, reach: number, boxes: BoxesAt): Target | null {
  const at = { x: Math.floor(eye.x), y: Math.floor(eye.y), z: Math.floor(eye.z) };
  const axes = AXES.map((axis) => {
    const step = Math.sign(way[axis]);
    const toEdge = step > 0 ? at[axis] + 1 - eye[axis] : eye[axis] - at[axis];
    // How far along the line until the next block on this axis, and between blocks after that.
    return { axis, step, next: step ? toEdge / Math.abs(way[axis]) : Infinity, gap: step ? 1 / Math.abs(way[axis]) : Infinity };
  });
  for (;;) {
    let first = Infinity;
    let side = 0;
    for (const box of boxes(at.x, at.y, at.z)) {
      // Where the line goes into this box and where it comes out, and through which side.
      let [into, out, through] = [0, reach, -1];
      AXES.forEach((axis, i) => {
        const [low, high] = [at[axis] + Math.max(0, box[i]!) / 16 - eye[axis], at[axis] + Math.min(16, box[i + 3]!) / 16 - eye[axis]];
        if (way[axis] === 0) { if (low > 0 || high < 0) out = -1; return; }
        const [near, far] = way[axis] > 0 ? [low / way[axis], high / way[axis]] : [high / way[axis], low / way[axis]];
        if (near > into) { into = near; through = i * 2 + (way[axis] > 0 ? 1 : 0); }
        out = Math.min(out, far);
      });
      if (through >= 0 && into <= out && into < first) [first, side] = [into, through];
    }
    if (first < Infinity) {
      const [dx, dy, dz] = SIDE[side]!;
      return {
        block: { ...at }, front: { x: at.x + dx, y: at.y + dy, z: at.z + dz }, side,
        at: { x: eye.x + way.x * first, y: eye.y + way.y * first, z: eye.z + way.z * first },
      };
    }
    const nearest = axes.reduce((a, b) => (b.next < a.next ? b : a));
    if (nearest.next > reach) return null;
    at[nearest.axis] += nearest.step;
    nearest.next += nearest.gap;
  }
}
