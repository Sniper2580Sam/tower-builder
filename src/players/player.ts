import type tuningFile from '../data/tuning.json';
import type { IsSolid } from '../world/solid';

export type Tuning = typeof tuningFile;

/** x, y and z are the middle of the player's feet. */
export interface Player {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  onGround: boolean;
  /** Seconds left in which a jump still counts after stepping off a ledge. */
  ledge: number;
  /** Seconds left in which a tap of jump is remembered, for landing. */
  tapped: number;
  /** Whether jump was held last step, to tell a new tap from holding it. */
  held: boolean;
  crouched: boolean;
  /** From 0 when standing to 1 when crouched, easing between them so the view doesn't snap. */
  low: number;
}

/** forward and right run from -1 to 1. Yaw 0 faces -z, and turning left is positive. */
export interface Moves { forward: number; right: number; jump: boolean; sprint: boolean; crouch: boolean; yaw: number }
/** Asking for nothing. */
export const STILL: Moves = { forward: 0, right: 0, jump: false, sprint: false, crouch: false, yaw: 0 };

type Axis = 'x' | 'y' | 'z';
const SPEED = { x: 'vx', y: 'vy', z: 'vz' } as const;
/** Touching by less than this is only rounding, and doesn't count. */
export const GAP = 1e-6;

export function createPlayer(at: { x: number; y: number; z: number }): Player {
  return { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, onGround: false, ledge: 0, tapped: 0, held: false, crouched: false, low: 0 };
}

export const tallOf = (p: Player, t: Tuning) => (p.crouched ? t.crouchHeight : t.playerHeight);
/** How high the eyes are above the feet. */
export const eyeOf = (p: Player, t: Tuning) => t.eyeHeight + (t.crouchEye - t.eyeHeight) * p.low;
/** Seconds to crouch or stand up, as it looks. */
const CROUCH_TAKES = 0.12;

function bounds(p: Player, axis: Axis, t: Tuning): [number, number] {
  return axis === 'y' ? [p.y, p.y + tallOf(p, t)] : [p[axis] - t.playerWidth / 2, p[axis] + t.playerWidth / 2];
}

export function hitsBlock(p: Player, isSolid: IsSolid, t: Tuning): boolean {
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

/** One step of walking, jumping, falling and swimming. Returns a new player and changes nothing else. */
export function movePlayer(player: Player, moves: Moves, isSolid: IsSolid, t: Tuning, dt: number, isWater: IsSolid = () => false): Player {
  const p = { ...player };
  const wet = (up: number) => isWater(Math.floor(p.x), Math.floor(p.y + up), Math.floor(p.z));
  const swimming = wet(0.5);

  // Standing up needs room overhead.
  p.crouched = (moves.crouch && !swimming) || (p.crouched && hitsBlock({ ...p, crouched: false }, isSolid, t));
  p.low = Math.max(0, Math.min(1, p.low + (p.crouched ? dt : -dt) / CROUCH_TAKES));

  const length = Math.max(1, Math.hypot(moves.forward, moves.right));
  const speed = swimming ? t.swimSpeed : p.crouched ? t.crouchSpeed : moves.sprint && moves.forward > 0 ? t.sprintSpeed : t.walkSpeed;
  const forward = (moves.forward / length) * speed;
  const right = (moves.right / length) * speed;
  const sin = Math.sin(moves.yaw);
  const cos = Math.cos(moves.yaw);
  const grip = 1 - Math.exp(-(swimming ? t.waterGrip : p.onGround ? t.groundGrip : t.airGrip) * dt);
  p.vx += (right * cos - forward * sin - p.vx) * grip;
  p.vz += (-right * sin - forward * cos - p.vz) * grip;

  // A jump counts a moment late, after stepping off a ledge, or a moment early, just before landing.
  p.tapped = moves.jump && !p.held && !swimming ? t.earlyJump : Math.max(0, p.tapped - dt);
  p.held = moves.jump;
  // Not while rising, or a jump could add to a throw from a blast.
  const footing = p.onGround || (p.ledge > 0 && p.vy <= 0);
  p.ledge = p.onGround ? t.lateJump : Math.max(0, p.ledge - dt);
  if (footing && (moves.jump || p.tapped > 0)) {
    p.vy = Math.sqrt(2 * t.gravity * t.jumpHeight);
    p.ledge = p.tapped = 0;
  }
  // Half of gravity before the move and half after, so jump height doesn't depend on the step length.
  // Water slows every fall to a gentle sinking, and holding jump swims up instead.
  const pull = (vy: number) => (swimming
    ? vy + ((moves.jump ? t.swimRise : -t.sinkSpeed) - vy) * (1 - Math.exp((-t.waterGrip * dt) / 2))
    : Math.max(vy - (t.gravity * dt) / 2, -t.maxFallSpeed));
  p.vy = pull(p.vy);

  const falling = p.vy <= 0;
  // Crouching on the ground stops at the edge instead of stepping off it.
  const careful = p.crouched && p.onGround && falling;
  const walk = (axis: 'x' | 'z'): boolean => {
    const from = p[axis];
    const hit = slide(p, axis, p[SPEED[axis]] * dt, isSolid, t);
    if (careful && !hitsBlock({ ...p, y: p.y - 0.1 }, isSolid, t)) [p[axis], p[SPEED[axis]]] = [from, 0];
    return hit;
  };
  const bankX = walk('x');
  const bankZ = walk('z');
  const hit = slide(p, 'y', p.vy * dt, isSolid, t);
  p.onGround = hit && falling;
  if (!hit) p.vy = pull(p.vy);
  // Pushing against a bank at the surface climbs out of the water, if the bank is low enough to get onto.
  if (swimming && moves.jump && (bankX || bankZ) && !wet(1.2)) {
    const ahead = 0.3 / Math.max(0.01, Math.hypot(forward, right));
    const onTop = { ...p, x: p.x + (right * cos - forward * sin) * ahead, y: p.y + t.climbOut, z: p.z + (-right * sin - forward * cos) * ahead };
    if (!hitsBlock(onTop, isSolid, t)) p.vy = Math.sqrt(2 * t.gravity * t.climbOut);
  }
  return p;
}
