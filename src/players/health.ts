import type { Piece } from '../world/falling';
import { HEIGHT } from '../world/generate';
import { MATERIAL } from '../world/materials';
import type { IsSolid } from '../world/solid';
import type { Wears } from './damage';
import { createPlayer, type Player, type Tuning } from './player';
import type { Blast } from './tnt';

/** What can hurt someone. */
export type Cause = 'fall' | 'blast' | 'crush' | 'raider' | 'drown';

/** `now` runs from `most` down to 0. `calm` is how many seconds it's been since the last hit, and `from` is what it was, if known. Raiders can't hurt someone for their `safe` seconds. */
export interface Health { now: number; readonly most: number; calm: number; from: Cause | null; safe?: number }

/** Someone who can be hit. x, y and z are the middle of their feet. `wears` decides which weapons hurt them most. */
export interface Body { x: number; y: number; z: number; wide: number; tall: number; health: Health; wears?: Wears }

/** Landings softer than this, such as leaves, don't hurt at all. */
const SOFT = 1;

export const healthy = (most: number): Health => ({ now: most, most, calm: Infinity, from: null });

/** Takes health away, and remembers what did it. Returns how much was really lost. Being safe only stops raiders. */
export function hurt(health: Health, by: number, from: Cause | null = null): number {
  const lost = from === 'raider' && health.safe ? 0 : Math.min(health.now, Math.max(0, by));
  if (!lost) return 0;
  health.now -= lost;
  health.calm = 0;
  health.from = from;
  return lost;
}

/** Call every step. Health slowly comes back after a while without being hit, but nobody gets up from 0 this way. */
export function heal(health: Health, dt: number, t: Tuning): void {
  health.calm += dt;
  if (health.safe) health.safe = Math.max(0, health.safe - dt);
  if (health.now > 0 && health.calm > t.healAfter) health.now = Math.min(health.most, health.now + t.healSpeed * dt);
}

/** How much a blast hurts someone: most right beside it, and nothing where it stops throwing them. */
export function blastHurt({ at }: Blast, { x, y, z, tall }: Omit<Body, 'health'>, t: Tuning): number {
  const far = Math.hypot(x - at.x - 0.5, y + tall / 2 - at.y - 0.5, z - at.z - 0.5);
  return t.blastHurt * Math.max(0, 1 - far / (t.blastRadius * 2));
}

/**
 * Falling blocks hit anyone in their way once each, and keep falling. They hurt for their weight times how far they
 * had fallen, the same as when they land on a wall.
 */
export function createFallingHits() {
  // By health, because where someone is can be written down afresh every step.
  const hit = new WeakMap<Health, WeakSet<Piece>>();
  return (pieces: readonly Piece[], body: Body, dt: number): number => {
    let total = 0;
    const half = body.wide / 2;
    for (const piece of pieces) {
      if (piece.x >= body.x + half || piece.x + 1 <= body.x - half || piece.z >= body.z + half || piece.z + 1 <= body.z - half) continue;
      // Where its underside has been during this step.
      if (piece.y >= body.y + body.tall || piece.y + piece.speed * dt + 1 <= body.y) continue;
      const seen = hit.get(body.health) ?? new WeakSet();
      if (seen.has(piece)) continue;
      hit.set(body.health, seen.add(piece));
      const force = (MATERIAL[piece.block]?.weight ?? 1) * (piece.from - Math.max(piece.y, body.y));
      if (force >= SOFT) total += force;
    }
    return total;
  };
}

/** Hurts someone with this step's falling blocks and blasts, whoever set them off. Returns how much they lost. */
export function createDangers(t: Tuning) {
  const fallingHits = createFallingHits();
  return (body: Body, pieces: readonly Piece[], blasts: readonly Blast[], dt: number): number =>
    hurt(body.health, fallingHits(pieces, body, dt), 'crush') + hurt(body.health, blasts.reduce((sum, blast) => sum + blastHurt(blast, body, t), 0), 'blast');
}

/**
 * How much a player's own falls hurt. Anything under `fallFrom` blocks is free, and each block from there on hurts more.
 * Jumping off an edge is no worse than stepping off it, and landing in water never hurts.
 * `from` is how high they had fallen from in a saved world.
 */
export function createFalls(t: Tuning, from: number | null = null) {
  return {
    /** How high they've fallen from so far, or null if they've just been moved. */
    get from(): number | null { return from; },
    /** Call every step after moving. Returns how much the landing hurts, which is almost always 0. */
    step({ y, onGround }: Player, inWater: boolean): number {
      const fell = from === null ? 0 : from - y;
      // Someone thrown up by a blast falls from as high as they went, not from where they stood.
      from = onGround || inWater || from === null ? y : Math.max(from, y - t.jumpHeight);
      // Landing leaves a hair's width, which shouldn't turn five blocks into slightly less.
      return onGround && !inWater && fell > t.fallFrom - 0.01 ? (fell - t.fallFrom + 1) * t.fallHurt : 0;
    },
    /** Call when the player is moved somewhere else. */
    forget(): void { from = null; },
  };
}

/** A player's health, and the wait before they're back on their feet after losing it all. `from` is how they were doing in a saved world. */
export function createLife(t: Tuning, from: { health: number; calm: number; down: number; safe: number } | null = null) {
  let health = healthy(t.health);
  if (from) Object.assign(health, { now: from.down > 0 ? 0 : Math.min(t.health, from.health), calm: from.calm, safe: Math.min(t.safeFor, from.safe) });
  let left = from && from.down > 0 ? Math.min(t.downFor, from.down) : t.downFor;
  let back = Infinity;
  return {
    get health(): Health { return health; },
    /** Seconds until they're back, or 0 while they're up. */
    get down(): number { return health.now > 0 ? 0 : left; },
    /** Seconds since they went down, or 0 while they're up. */
    get since(): number { return health.now > 0 ? 0 : t.downFor - left; },
    /** Seconds since they last got back up. */
    get back(): number { return back; },
    /** Call when they attack, so that nobody can fight while raiders can't hurt them. */
    attacked(): void { health.safe = 0; },
    /** Call every step. Returns true on the step they get back up, with full health. */
    step(dt: number): boolean {
      heal(health, dt, t);
      back += dt;
      if (health.now > 0) return false;
      left -= dt;
      if (left > 0) return false;
      health = { ...healthy(t.health), safe: t.safeFor };
      left = t.downFor;
      back = 0;
      return true;
    },
  };
}

/** Back at the starting place, on top of anything that's been built there, or on the floor of any hole dug there. */
export function comeBack(start: { x: number; y: number; z: number }, isSolid: IsSolid): Player {
  let { y } = start;
  const [x, z] = [Math.floor(start.x), Math.floor(start.z)];
  while (y < HEIGHT && (isSolid(x, y, z) || isSolid(x, y + 1, z))) y++;
  // Not left to fall: a deep enough hole would put them down again every time.
  while (y > 0 && !isSolid(x, y - 1, z)) y--;
  return createPlayer({ x: start.x, y, z: start.z });
}
