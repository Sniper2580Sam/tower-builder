import type { IsSolid } from '../world/solid';

interface Place { x: number; y: number; z: number }

/** The block being pointed at, and the empty space in front of the side being looked at. */
export interface Target { block: Place; front: Place }

/** Which way someone is looking. Yaw 0 faces -z, and looking up is positive. */
export function facing(yaw: number, pitch: number): Place {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
}

/** Follows a line from the eye through every block it crosses, and stops at the first one that's there. */
export function findTarget(eye: Place, way: Place, reach: number, isThere: IsSolid): Target | null {
  const at = { x: Math.floor(eye.x), y: Math.floor(eye.y), z: Math.floor(eye.z) };
  const axes = (['x', 'y', 'z'] as const).map((axis) => {
    const step = Math.sign(way[axis]);
    const toEdge = step > 0 ? at[axis] + 1 - eye[axis] : eye[axis] - at[axis];
    // How far along the line until the next block on this axis, and between blocks after that.
    return { axis, step, next: step ? toEdge / Math.abs(way[axis]) : Infinity, gap: step ? 1 / Math.abs(way[axis]) : Infinity };
  });
  for (;;) {
    const nearest = axes.reduce((a, b) => (b.next < a.next ? b : a));
    if (nearest.next > reach) return null;
    const front = { ...at };
    at[nearest.axis] += nearest.step;
    nearest.next += nearest.gap;
    if (isThere(at.x, at.y, at.z)) return { block: { ...at }, front };
  }
}
