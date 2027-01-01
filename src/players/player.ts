import type tuningFile from '../data/tuning.json';
import type { Box } from '../world/shapes';
import { allFull, type BoxesAt, type IsSolid } from '../world/solid';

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
  /** How far below the feet the view still is, after stepping up. It catches up in a moment, so stairs feel smooth. */
  lag: number;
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
  return { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, onGround: false, ledge: 0, tapped: 0, held: false, lag: 0, crouched: false, low: 0 };
}

export const tallOf = (p: Player, t: Tuning) => (p.crouched ? t.crouchHeight : t.playerHeight);
/** How high the eyes are above the feet. */
export const eyeOf = (p: Player, t: Tuning) => t.eyeHeight + (t.crouchEye - t.eyeHeight) * p.low;
/** Seconds to crouch or stand up, as it looks. */
const CROUCH_TAKES = 0.12;

function bounds(p: Player, axis: Axis, t: Tuning): [number, number] {
  return axis === 'y' ? [p.y, p.y + tallOf(p, t)] : [p[axis] - t.playerWidth / 2, p[axis] + t.playerWidth / 2];
}

export function hitsBlock(p: Player, isSolid: IsSolid, t: Tuning, boxes: BoxesAt = allFull(isSolid)): boolean {
  return edgeHit(p, 'y', 1, t, boxes) !== null;
}

const AXES = ['x', 'y', 'z'] as const;
/** Every solid part the player is inside, with the block it belongs to. */
function partsInside(p: Player, t: Tuning, boxes: BoxesAt): { cell: readonly [number, number, number]; box: Box }[] {
  const sides = AXES.map((axis) => bounds(p, axis, t)) as [[number, number], [number, number], [number, number]];
  const [xs, ys, zs] = sides.map(([low, high]) => [Math.floor(low + GAP), Math.floor(high - GAP)]) as typeof sides;
  const found: { cell: readonly [number, number, number]; box: Box }[] = [];
  for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) for (let z = zs[0]; z <= zs[1]; z++) {
    const cell = [x, y, z] as const;
    for (const box of boxes(x, y, z)) {
      if (sides.every(([low, high], axis) => low + GAP < cell[axis]! + Math.min(16, box[axis + 3]!) / 16 && high - GAP > cell[axis]! + Math.max(0, box[axis]!) / 16)) found.push({ cell, box });
    }
  }
  return found;
}

/** The furthest the player is moved to get them out of a shape that has grown, and out of a whole block put where they stand. */
const NUDGE = 0.35;
const SHOVE = 1;
/**
 * Fences, panes and low walls change shape as their neighbours do, and blocks can be put where someone stands. Anyone
 * inside one is moved out the shortest way that's clear, and never through anything else. If there's no such way, they're
 * left to walk out. Returns what to treat as solid until then.
 */
function getOut(p: Player, t: Tuning, boxes: BoxesAt): BoxesAt {
  const inside = partsInside(p, t, boxes);
  if (!inside.length) return boxes;
  const others: BoxesAt = (x, y, z) => boxes(x, y, z).filter((box) => !inside.some(({ cell, box: one }) => cell[0] === x && cell[1] === y && cell[2] === z && one.every((v, i) => v === box[i])));
  let best: Player | null = null;
  let least = GAP + (inside.some(({ box }) => box.every((v, i) => v === (i < 3 ? 0 : 16))) ? SHOVE : NUDGE);
  for (const [which, axis] of AXES.entries()) for (const way of [1, -1]) {
    const [low, high] = bounds(p, axis, t);
    const far = Math.max(...inside.map(({ cell, box }) => (way > 0 ? cell[which]! + Math.min(16, box[which + 3]!) / 16 - low : high - cell[which]! - Math.max(0, box[which]!) / 16)));
    if (far >= least) continue;
    const moved = { ...p };
    if (slide(moved, axis, way * far, others, t) || partsInside(moved, t, boxes).length) continue;
    [best, least] = [moved, far];
  }
  if (!best) return others;
  Object.assign(p, { x: best.x, y: best.y, z: best.z });
  return boxes;
}

/** Where the edge of whatever the player is inside is, when moving this way along an axis, or null if they're clear of everything. */
function edgeHit(p: Player, along: Axis, way: number, t: Tuning, boxes: BoxesAt): number | null {
  const sides = AXES.map((axis) => bounds(p, axis, t));
  const [xs, ys, zs] = sides.map(([low, high]) => [Math.floor(low + GAP), Math.floor(high - GAP)]) as [[number, number], [number, number], [number, number]];
  const which = AXES.indexOf(along);
  let edge: number | null = null;
  for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) for (let z = zs[0]; z <= zs[1]; z++) {
    const cell = [x, y, z] as const;
    for (const box of boxes(x, y, z)) {
      // Parts that reach into the next block are left to that block.
      const from = (axis: number) => cell[axis]! + Math.max(0, box[axis]!) / 16;
      const to = (axis: number) => cell[axis]! + Math.min(16, box[axis + 3]!) / 16;
      if (!sides.every(([low, high], axis) => low + GAP < to(axis) && high - GAP > from(axis))) continue;
      const near = way > 0 ? from(which) : to(which);
      edge = edge === null ? near : way > 0 ? Math.min(edge, near) : Math.max(edge, near);
    }
  }
  return edge;
}

/** Moves along one axis. On a hit, stops flush against the block and returns true. */
function slide(p: Player, axis: Axis, distance: number, boxes: BoxesAt, t: Tuning): boolean {
  // Short hops, so a fast fall can't skip through a thin floor.
  const hops = Math.max(1, Math.ceil(Math.abs(distance) / 0.25));
  for (let i = 0; i < hops; i++) {
    p[axis] += distance / hops;
    const edge = edgeHit(p, axis, distance, t, boxes);
    if (edge === null) continue;
    const [low, high] = bounds(p, axis, t);
    p[axis] += edge - (distance > 0 ? high : low);
    p[SPEED[axis]] = 0;
    return true;
  }
  return false;
}

/** One step of walking, jumping, falling and swimming. Returns a new player and changes nothing else. */
export function movePlayer(player: Player, moves: Moves, isSolid: IsSolid, t: Tuning, dt: number, isWater: IsSolid = () => false, boxes: BoxesAt = allFull(isSolid)): Player {
  const p = { ...player };
  // Everything below goes by these.
  boxes = getOut(p, t, boxes);
  const wet = (up: number) => isWater(Math.floor(p.x), Math.floor(p.y + up), Math.floor(p.z));
  const swimming = wet(0.5);

  // Standing up needs room overhead.
  p.crouched = (moves.crouch && !swimming) || (p.crouched && hitsBlock({ ...p, crouched: false }, isSolid, t, boxes));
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
  // Crouching on the ground stops at the edge instead of stepping off it. A step down is fine.
  const careful = p.crouched && p.onGround && falling;
  const walk = (axis: 'x' | 'z'): boolean => {
    const from = p[axis];
    const hit = slide(p, axis, p[SPEED[axis]] * dt, boxes, t);
    if (careful && !hitsBlock({ ...p, y: p.y - t.stepUp }, isSolid, t, boxes)) [p[axis], p[SPEED[axis]]] = [from, 0];
    return hit;
  };
  p.lag *= Math.exp(-t.stepSmooth * dt);
  const from = { ...p };
  const bankX = walk('x');
  const bankZ = walk('z');
  if ((bankX || bankZ) && player.onGround && falling) {
    // Something low is in the way, such as a slab or a stair, so step up onto it if that gets them further.
    const up = { ...from, vy: 0 };
    slide(up, 'y', t.stepUp, boxes, t);
    slide(up, 'x', up.vx * dt, boxes, t);
    slide(up, 'z', up.vz * dt, boxes, t);
    slide(up, 'y', -t.stepUp, boxes, t);
    const far = (q: Player) => Math.hypot(q.x - from.x, q.z - from.z);
    if (up.y > from.y + GAP && far(up) > far(p) + GAP) {
      const { vy } = p;
      Object.assign(p, up, { vy, lag: p.lag + up.y - from.y });
    }
  }
  let hit = slide(p, 'y', p.vy * dt, boxes, t);
  if (!hit && falling && player.onGround && !swimming) {
    // Walking down stairs, keep to the steps instead of dropping off each one.
    const down = { ...p };
    if (slide(down, 'y', -t.stepUp, boxes, t)) {
      hit = true;
      Object.assign(p, down, { lag: p.lag + down.y - p.y });
    }
  }
  p.onGround = hit && falling;
  if (!hit) p.vy = pull(p.vy);
  // Pushing against a bank at the surface climbs out of the water, if the bank is low enough to get onto.
  if (swimming && moves.jump && (bankX || bankZ) && !wet(1.2)) {
    const ahead = 0.3 / Math.max(0.01, Math.hypot(forward, right));
    const onTop = { ...p, x: p.x + (right * cos - forward * sin) * ahead, y: p.y + t.climbOut, z: p.z + (-right * sin - forward * cos) * ahead };
    if (!hitsBlock(onTop, isSolid, t, boxes)) p.vy = Math.sqrt(2 * t.gravity * t.climbOut);
  }
  return p;
}
