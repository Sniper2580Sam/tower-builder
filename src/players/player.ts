import type tuningFile from '../data/tuning.json';
import type { IsSolid } from '../world/solid';

export type Tuning = typeof tuningFile;

/** x, y and z are the middle of the player's feet. */
export interface Player {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  onGround: boolean;
}

/** forward and right run from -1 to 1. Yaw 0 faces -z, and turning left is positive. */
export interface Moves { forward: number; right: number; jump: boolean; sprint: boolean; yaw: number }

type Axis = 'x' | 'y' | 'z';
const SPEED = { x: 'vx', y: 'vy', z: 'vz' } as const;
/** Touching by less than this is only rounding, and doesn't count. */
export const GAP = 1e-6;

export function createPlayer(at: { x: number; y: number; z: number }): Player {
  return { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, onGround: false };
}

function bounds(p: Player, axis: Axis, t: Tuning): [number, number] {
  return axis === 'y' ? [p.y, p.y + t.playerHeight] : [p[axis] - t.playerWidth / 2, p[axis] + t.playerWidth / 2];
}

function hitsBlock(p: Player, isSolid: IsSolid, t: Tuning): boolean {
  const range = (axis: Axis) => {
    const [low, high] = bounds(p, axis, t);
    return [Math.floor(low + GAP), Math.floor(high - GAP)] as const;
  };
  const [x0, x1] = range('x');
  const [y0, y1] = range('y');
  const [z0, z1] = range('z');
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) if (isSolid(x, y, z)) return true;
  return false;
}

/** Moves along one axis. On a hit, stops flush against the block and returns true. */
function slide(p: Player, axis: Axis, distance: number, isSolid: IsSolid, t: Tuning): boolean {
  // Short hops, so a fast fall can't skip through a thin floor.
  const hops = Math.max(1, Math.ceil(Math.abs(distance) / 0.25));
  for (let i = 0; i < hops; i++) {
    p[axis] += distance / hops;
    if (!hitsBlock(p, isSolid, t)) continue;
    const [low, high] = bounds(p, axis, t);
    p[axis] += distance > 0 ? Math.floor(high - GAP) - high : Math.floor(low + GAP) + 1 - low;
    p[SPEED[axis]] = 0;
    return true;
  }
  return false;
}

/** One step of walking, jumping and falling. Returns a new player and changes nothing else. */
export function movePlayer(player: Player, moves: Moves, isSolid: IsSolid, t: Tuning, dt: number): Player {
  const p = { ...player };

  const length = Math.max(1, Math.hypot(moves.forward, moves.right));
  const speed = moves.sprint && moves.forward > 0 ? t.sprintSpeed : t.walkSpeed;
  const forward = (moves.forward / length) * speed;
  const right = (moves.right / length) * speed;
  const sin = Math.sin(moves.yaw);
  const cos = Math.cos(moves.yaw);
  const grip = 1 - Math.exp(-(p.onGround ? t.groundGrip : t.airGrip) * dt);
  p.vx += (right * cos - forward * sin - p.vx) * grip;
  p.vz += (-right * sin - forward * cos - p.vz) * grip;

  if (moves.jump && p.onGround) p.vy = Math.sqrt(2 * t.gravity * t.jumpHeight);
  // Half of gravity before the move and half after, so jump height doesn't depend on the step length.
  p.vy = Math.max(p.vy - (t.gravity * dt) / 2, -t.maxFallSpeed);

  const falling = p.vy <= 0;
  slide(p, 'x', p.vx * dt, isSolid, t);
  slide(p, 'z', p.vz * dt, isSolid, t);
  const hit = slide(p, 'y', p.vy * dt, isSolid, t);
  p.onGround = hit && falling;
  if (!hit) p.vy = Math.max(p.vy - (t.gravity * dt) / 2, -t.maxFallSpeed);
  return p;
}
