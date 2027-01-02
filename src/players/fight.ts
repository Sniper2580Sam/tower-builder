import { allFull, type BoxesAt, type IsSolid } from '../world/solid';
import { facing, findTarget } from './aim';
import { type Damage, harm } from './damage';
import { type Body, hurt } from './health';
import type { Tuning } from './player';

interface Place { x: number; y: number; z: number }

/** Anyone who can be fought. Weapons pass through teammates, so they're never in this list. */
export type Foe = Body;

/** The war hammer is called a maul here, because the builder's hammer got the name first. */
export type Weapon = 'sword' | 'bow' | 'spear' | 'axe' | 'maul' | 'crossbow';
/** Anything that hits people. */
export type Hitter = Weapon | 'ballista';
export const DAMAGE: Record<Hitter, Damage> = { sword: 'cutting', axe: 'cutting', maul: 'blunt', bow: 'piercing', crossbow: 'piercing', spear: 'piercing', ballista: 'piercing' };
/** Weapons that hit someone within reach, straight away. The rest shoot something. */
export const isHandheld = (weapon: Hitter | null): boolean => weapon === 'sword' || weapon === 'axe' || weapon === 'spear' || weapon === 'maul';
/** Seconds from the start of a war hammer's swing until it lands. It goes up and over first. The swing in render/swings.ts has to match. */
export const MAUL_LANDS = 0.25;

/**
 * `stuck` is how long it's been in something, or null while it's flying. `block` is what it's stuck in. A ballista's bolt
 * is a big arrow, and `out` is the block it came out of, which never stops it.
 */
export interface Arrow extends Place { vx: number; vy: number; vz: number; hurt: number; stuck: number | null; block: Place | null; with: 'bow' | 'crossbow' | 'ballista'; out: Place | null }

/** Someone was hit here, by this much. `push` is how hard it throws them, and which way. */
export interface Hit extends Place { foe: Foe; by: number; with: Hitter; push?: Place }

/** What happened in one step, for the graphics and sound. */
export interface Blows {
  swung: boolean;
  /** How hard the bow was drawn when it was let go, from 0 to 1, or null if nothing was shot. It's always 1 for a crossbow. */
  shot: number | null;
  hits: Hit[];
  /** Arrows that have just hit a block. */
  struck: Arrow[];
  /** The block a war hammer has just come down on, and where. */
  smashed: { cell: Place; at: Place } | null;
}

export interface Fight {
  /**
   * Call every step. `held` is the attack button, and `clicked` is true if it was pressed since the last step. `friends`
   * are people that swords and arrows pass through, but siege weapons don't.
   */
  step(from: Place & { yaw: number; pitch: number }, weapon: Weapon | null, button: { clicked: boolean; held: boolean }, dt: number, friends?: readonly Foe[]): Blows;
  /** Sends off something that wasn't shot by hand. */
  loose(arrow: Arrow): void;
  /** Eases the bow without shooting, and forgets a swing that hasn't landed. Call when the game is paused or the player goes down. */
  ease(): void;
  /** How far the bow is drawn, from 0 to 1. */
  readonly drawn: number;
  /** How far the crossbow is loaded, from 0 just after a shot to 1 when it's ready. */
  readonly loading: number;
  readonly arrows: readonly Arrow[];
}

const ARROWS = 80;

/** How far along the line it is to this box, or Infinity if the line misses it. `way` doesn't need to be one long. */
export function reachBox(from: Place, way: Place, low: Place, high: Place): number {
  let [near, far] = [0, Infinity];
  for (const axis of ['x', 'y', 'z'] as const) {
    if (Math.abs(way[axis]) < 1e-12) {
      if (from[axis] < low[axis] || from[axis] > high[axis]) return Infinity;
      continue;
    }
    const [a, b] = [(low[axis] - from[axis]) / way[axis], (high[axis] - from[axis]) / way[axis]];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

/** The first thing along a line: someone, a block or nothing. `far` is how many lengths of `way` away it is. */
export function firstAlong(from: Place, way: Place, reach: number, foes: readonly Foe[], boxes: BoxesAt): { far: number; foe: Foe | null; block: Place | null } {
  const met = findTarget(from, way, reach, boxes);
  const block = met?.block ?? null;
  let far = met ? Math.hypot(met.at.x - from.x, met.at.y - from.y, met.at.z - from.z) / Math.hypot(way.x, way.y, way.z) : reach;
  let foe: Foe | null = null;
  for (const one of foes) {
    if (one.health.now <= 0) continue;
    const half = one.wide / 2;
    const to = reachBox(from, way, { x: one.x - half, y: one.y, z: one.z - half }, { x: one.x + half, y: one.y + one.tall, z: one.z + half });
    if (to <= far && to < Infinity) [far, foe] = [to, one];
  }
  return { far, foe, block: foe ? null : block };
}

/** Where else a thrust tries to get past something thin that's in its way: a little to each side, and a little up and down. */
const AROUND = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const;

/**
 * One player's weapons. Holding the button keeps swinging, smashing or thrusting. With the bow, holding draws
 * it and letting go shoots: the longer the draw, the further and harder the arrow flies. A crossbow shoots straight away
 * and then loads itself, but only while it's out: put away halfway through, it starts over. Nothing goes through walls.
 */
export function createFight(isSolid: IsSolid, foes: readonly Foe[], t: Tuning, boxes: BoxesAt = allFull(isSolid)): Fight {
  const DROP: Record<Arrow['with'], number> = { bow: t.arrowDrop, crossbow: t.crossbowDrop, ballista: t.ballistaDrop };
  let arrows: Arrow[] = [];
  let wait = 0;
  let drawing = 0;
  let loading = 1;
  /** Seconds until the war hammer comes down, or null. */
  let falling: number | null = null;
  const along = (from: Place, way: Place, far: number): Place => ({ x: from.x + way.x * far, y: from.y + way.y * far, z: from.z + way.z * far });

  /** Hits someone, and returns how much they really lost. */
  const strike = (foe: Foe, by: number, weapon: Hitter) => hurt(foe.health, harm(by, DAMAGE[weapon], foe.wears, t));

  /**
   * A spear goes where the player points. If a bar or a rail is in the way, it slides past it. It only does that when
   * it's blocked, so it never finds someone that the player wasn't pointing at in the open.
   */
  function thrust(from: Place & { yaw: number }, way: Place): { at: Place; foe: Foe } | null {
    for (const [side, up] of AROUND) {
      const [aside, above] = [side * t.spearSlides, up * t.spearSlides];
      const start = { x: from.x + Math.cos(from.yaw) * aside, y: from.y + above, z: from.z - Math.sin(from.yaw) * aside };
      const { far, foe, block } = firstAlong(start, way, t.spearReach, foes, boxes);
      if (foe) return { at: along(start, way, far), foe };
      if (!side && !up && !block) return null;
    }
    return null;
  }

  function add(arrow: Arrow): void {
    arrows.push(arrow);
    if (arrows.length > ARROWS) arrows.shift();
  }

  function fly(arrow: Arrow, dt: number, blows: Blows, friends: readonly Foe[]): boolean {
    if (arrow.stuck !== null) {
      arrow.stuck += dt;
      // It goes if what it's stuck in goes.
      return arrow.stuck < t.arrowStays && (!arrow.block || isSolid(arrow.block.x, arrow.block.y, arrow.block.z));
    }
    const drop = (DROP[arrow.with] * dt) / 2;
    arrow.vy -= drop;
    const way = { x: arrow.vx * dt, y: arrow.vy * dt, z: arrow.vz * dt };
    const { out } = arrow;
    const past: BoxesAt = out ? (x, y, z) => (x === out.x && y === out.y && z === out.z ? [] : boxes(x, y, z)) : boxes;
    const { far, foe, block } = firstAlong(arrow, way, 1, arrow.with === 'ballista' ? [...foes, ...friends] : foes, past);
    Object.assign(arrow, along(arrow, way, far));
    arrow.vy -= drop;
    if (foe) {
      blows.hits.push({ x: arrow.x, y: arrow.y, z: arrow.z, foe, by: strike(foe, arrow.hurt, arrow.with), with: arrow.with });
      return false;
    }
    if (block) {
      arrow.stuck = 0;
      arrow.block = block;
      blows.struck.push(arrow);
    }
    return arrow.y > -20;
  }

  return {
    loose: add,
    step(from, weapon, button, dt, friends = []) {
      const blows: Blows = { swung: false, shot: null, hits: [], struck: [], smashed: null };
      const way = facing(from.yaw, from.pitch);
      wait = Math.max(0, wait - dt);
      if ((weapon === 'sword' || weapon === 'axe') && wait === 0 && (button.clicked || button.held)) {
        const [repeat, reach, by] = weapon === 'axe' ? [t.axeRepeat, t.axeReach, t.axeHurt] : [t.swordRepeat, t.swordReach, t.swordHurt];
        wait = repeat;
        blows.swung = true;
        const { far, foe } = firstAlong(from, way, reach, foes, boxes);
        if (foe) blows.hits.push({ ...along(from, way, far), foe, by: strike(foe, by, weapon), with: weapon });
      }
      if (weapon === 'spear' && wait === 0 && (button.clicked || button.held)) {
        wait = t.spearRepeat;
        blows.swung = true;
        const met = thrust(from, way);
        if (met) blows.hits.push({ ...met.at, foe: met.foe, by: strike(met.foe, t.spearHurt, 'spear'), with: 'spear' });
      }
      if (weapon !== 'maul') falling = null;
      else if (falling === null && wait === 0 && (button.clicked || button.held)) {
        [wait, falling] = [t.maulRepeat, MAUL_LANDS];
        blows.swung = true;
      } else if (falling !== null && (falling -= dt) <= 0) {
        falling = null;
        const { far, foe, block } = firstAlong(from, way, t.maulReach, foes, boxes);
        const at = along(from, way, far);
        // Straight ahead however steeply it came down, and up a little, so that it can send someone over an edge.
        if (foe) blows.hits.push({ ...at, foe, by: strike(foe, t.maulHurt, 'maul'), with: 'maul', push: { x: -Math.sin(from.yaw) * t.maulPush, y: t.maulLift, z: -Math.cos(from.yaw) * t.maulPush } });
        else if (block) blows.smashed = { cell: block, at };
      }
      if (weapon !== 'crossbow') loading = loading < 1 ? 0 : 1;
      else if (loading < 1) loading = Math.min(1, loading + dt / t.crossbowReload);
      else if (wait === 0 && (button.clicked || button.held)) {
        [loading, wait] = [0, t.crossbowSwap];
        blows.shot = 1;
        add({ x: from.x, y: from.y, z: from.z, vx: way.x * t.crossbowSpeed, vy: way.y * t.crossbowSpeed, vz: way.z * t.crossbowSpeed, hurt: t.crossbowHurt, stuck: null, block: null, with: 'crossbow', out: null });
      }
      if (weapon !== 'bow') drawing = 0;
      else if (button.held) drawing = Math.min(t.bowDraw, drawing + dt);
      else if (drawing > 0) {
        const power = drawing / t.bowDraw;
        drawing = 0;
        // A quick tap only twangs the string.
        if (power >= 0.2) {
          blows.shot = power;
          const speed = t.arrowSpeed * power;
          add({ x: from.x, y: from.y, z: from.z, vx: way.x * speed, vy: way.y * speed, vz: way.z * speed, hurt: t.arrowHurt * power, stuck: null, block: null, with: 'bow', out: null });
        }
      }
      arrows = arrows.filter((arrow) => fly(arrow, dt, blows, friends));
      return blows;
    },
    ease() { drawing = 0; falling = null; },
    get drawn() { return drawing / t.bowDraw; },
    get loading() { return loading; },
    get arrows() { return arrows; },
  };
}
