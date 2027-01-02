import { BLOCK } from '../world/blocks';
import type { Cell } from '../world/collapse';
import type { BoxesAt } from '../world/solid';
import { facing } from './aim';
import type { Button } from './build';
import { type Arrow, firstAlong, reachBox } from './fight';
import type { Body } from './health';
import type { Moves, Tuning } from './player';

// A ballista is one block, with its bow turning above it. By itself it turns slowly and shoots slowly at the nearest
// raider it can see. With a player on it, it loads faster, hits harder and shoots where they point.

interface Place { x: number; y: number; z: number }

/** How high the bow sits above the foot of the block. It clears a wall one block high. */
export const PIVOT = 1.3;
/** How far it tips down and up, in radians. */
const [DOWN, UP] = [-0.95, 0.85];
/** Seconds between looking for someone to shoot at. */
const LOOKS = 0.25;
/** It holds its fire if a friend is this close to the line. */
const ROOM = 0.6;
/** A player this far from it has been thrown off, and lets go. */
const ARM = 3.6;
/** How far away the eyes' line and the bolt's line meet if there's nothing to aim at. */
const FAR = 64;

export interface Ballista extends Cell {
  yaw: number;
  pitch: number;
  /** How close it is to being ready to shoot, from 0 to 1. */
  wound: number;
  /** Who it's shooting at by itself. */
  at: Body | null;
  look: number;
}

/** What the ballistas did in one step. */
export interface Salvo { shots: Arrow[]; loaded: Ballista[] }

const keyOf = ({ x, y, z }: Cell) => `${x},${y},${z}`;
const clamp = (pitch: number) => Math.max(DOWN, Math.min(UP, pitch));
const pivotOf = ({ x, y, z }: Cell): Place => ({ x: x + 0.5, y: y + PIVOT, z: z + 0.5 });
const towards = (from: Place, to: Place) => ({ yaw: Math.atan2(from.x - to.x, from.z - to.z), pitch: Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z)) });
const turnTo = (from: number, to: number, most: number) => {
  const by = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, by));
};

/** `placed` is where they already stand, in a saved world. */
export function createBallistas(world: { get(x: number, y: number, z: number): number; boxes: BoxesAt }, t: Tuning, placed: Iterable<Cell> = []) {
  const all = new Map<string, Ballista>();
  const stand = ({ x, y, z }: Cell, yaw: number) => all.set(keyOf({ x, y, z }), { x, y, z, yaw, pitch: 0, wound: 0, at: null, look: 0 });
  for (const cell of placed) stand(cell, 0);
  let manned: Ballista | null = null;
  /** Seconds since the player took hold of it. */
  let since = 0;
  /** True once the player has stopped walking since they took hold of it. Then walking lets go. */
  let still = false;
  /** True until the button that took hold, or let go, comes up. Otherwise it would place a block. */
  let busy = false;
  /** Where everyone was in the last step, and how fast they're going, to shoot ahead of them. */
  let going = new Map<Body, Place & { vx: number; vy: number; vz: number }>();

  /** Its own block never stops its bolts, or hides anyone from it. */
  const past = (one: Cell): BoxesAt => (x, y, z) => (x === one.x && y === one.y && z === one.z ? [] : world.boxes(x, y, z));
  const chest = (body: Body): Place => ({ x: body.x, y: body.y + body.tall * 0.6, z: body.z });

  function sees(one: Ballista, body: Body): boolean {
    const [from, to] = [pivotOf(one), chest(body)];
    const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    if (Math.hypot(way.x, way.y, way.z) > t.ballistaSees) return false;
    const { pitch } = towards(from, to);
    return pitch === clamp(pitch) && firstAlong(from, way, 1, [], past(one)).block === null;
  }

  /** Which way to shoot so the bolt meets someone who keeps on going the way they are. */
  function lead(one: Ballista, body: Body): { yaw: number; pitch: number } {
    const from = pivotOf(one);
    const to = chest(body);
    const v = going.get(body) ?? { vx: 0, vy: 0, vz: 0 };
    let time = 0;
    let spot = to;
    for (let i = 0; i < 3; i++) {
      // The bolt drops on the way, so it aims higher to make up for it.
      spot = { x: to.x + v.vx * time, y: to.y + (t.ballistaDrop * time * time) / 2, z: to.z + v.vz * time };
      time = Math.hypot(spot.x - from.x, spot.y - from.y, spot.z - from.z) / t.ballistaSpeed;
    }
    return towards(from, spot);
  }

  function shoot(one: Ballista, way: Place, by: number): Arrow {
    one.wound = 0;
    return { ...pivotOf(one), vx: way.x * t.ballistaSpeed, vy: way.y * t.ballistaSpeed, vz: way.z * t.ballistaSpeed, hurt: by, stuck: null, block: null, with: 'ballista', out: { x: one.x, y: one.y, z: one.z } };
  }

  /** Where the eyes of someone using it are: behind it and a little above, or closer if something's in the way. */
  function eye(one: Ballista, yaw: number, pitch: number): Place {
    const from = pivotOf(one);
    const way = facing(yaw, clamp(pitch));
    const back = { x: -way.x * 1.25, y: -way.y * 1.25 + 0.5, z: -way.z * 1.25 };
    const far = Math.max(0, Math.min(1, firstAlong(from, back, 1.25, [], past(one)).far - 0.25));
    return { x: from.x + back.x * far, y: from.y + back.y * far, z: from.z + back.z * far };
  }

  /** The bolt leaves from below the eyes, so it's turned to meet whatever they're pointing at. */
  function pointed(one: Ballista, yaw: number, pitch: number, foes: readonly Body[]): Place {
    const from = eye(one, yaw, pitch);
    const way = facing(yaw, clamp(pitch));
    const { far } = firstAlong(from, way, FAR, foes, past(one));
    const pivot = pivotOf(one);
    const to = { x: from.x + way.x * far - pivot.x, y: from.y + way.y * far - pivot.y, z: from.z + way.z * far - pivot.z };
    const long = Math.hypot(to.x, to.y, to.z);
    // Right up against something, the two lines would meet beside the bow, or even behind it.
    return far < 3.5 ? way : { x: to.x / long, y: to.y / long, z: to.z / long };
  }

  return {
    get all(): readonly Ballista[] { return [...all.values()]; },
    /** The one the player is using, or null. */
    get manned(): Ballista | null { return manned; },
    /** True while the right mouse button belongs to a ballista. */
    get busy(): boolean { return busy || manned !== null; },
    get since(): number { return since; },
    eye,
    /** How far up or down the view can go while using one: no further than the bow does, or it would fill the view. */
    tilt: clamp,
    /** Call with the blocks that have changed. New ones face `yaw`. */
    changed(cells: readonly Cell[], yaw = 0): void {
      for (const cell of cells) {
        const here = world.get(cell.x, cell.y, cell.z) === BLOCK.ballista;
        if (!here) all.delete(keyOf(cell));
        else if (!all.has(keyOf(cell))) stand(cell, yaw);
      }
      if (manned && !all.has(keyOf(manned))) manned = null;
    },
    /** Takes hold of the one being pointed at, or lets go. `up` is false while the player is down. Call every step, before step(). */
    hold(player: Place, target: Cell | null, placing: Button, moves: Moves, up: boolean): void {
      if (!placing.held) busy = false;
      const walking = moves.forward !== 0 || moves.right !== 0 || moves.jump;
      if (manned) {
        still ||= !walking;
        const far = Math.hypot(player.x - manned.x - 0.5, player.y - manned.y, player.z - manned.z - 0.5);
        if (up && !placing.clicked && far <= ARM && !(still && walking)) return;
        manned = null;
        // For the rest of this step at least, even if the button has already come back up.
        busy = true;
      } else if (up && placing.clicked && target) {
        manned = all.get(keyOf(target)) ?? null;
        if (!manned || Math.hypot(player.x - target.x - 0.5, player.y - target.y, player.z - target.z - 0.5) > ARM) { manned = null; return; }
        still = !walking;
        since = 0;
        busy = true;
      }
    },
    /**
     * Call every step. `foes` are who they shoot at by themselves, and `friends` are who they hold their fire for.
     * `aimed` is who a player can point at, and `gunner` is where they're looking and whether they're shooting.
     */
    step(foes: readonly Body[], friends: readonly Body[], aimed: readonly Body[], gunner: { yaw: number; pitch: number; fire: boolean }, dt: number): Salvo {
      const salvo: Salvo = { shots: [], loaded: [] };
      since += dt;
      const now = new Map<Body, Place & { vx: number; vy: number; vz: number }>();
      if (all.size) for (const body of foes) {
        const was = going.get(body);
        const settle = 1 - Math.exp(-10 * dt);
        const speed = (axis: 'x' | 'y' | 'z', before: number) => before + ((body[axis] - was![axis]) / dt - before) * settle;
        now.set(body, { x: body.x, y: body.y, z: body.z, vx: was ? speed('x', was.vx) : 0, vy: was ? speed('y', was.vy) : 0, vz: was ? speed('z', was.vz) : 0 });
      }
      going = now;
      for (const one of all.values()) {
        const before = one.wound;
        one.wound = Math.min(1, one.wound + dt / (one === manned ? t.ballistaLoads : t.ballistaWaits));
        if (before < 1 && one.wound === 1) salvo.loaded.push(one);
        if (one === manned) {
          one.at = null;
          one.yaw = gunner.yaw;
          one.pitch = clamp(gunner.pitch);
          if (gunner.fire && one.wound === 1) salvo.shots.push(shoot(one, pointed(one, gunner.yaw, gunner.pitch, aimed), t.ballistaAimed));
          continue;
        }
        if ((one.look -= dt) <= 0) {
          one.look = LOOKS;
          const far = (body: Body) => Math.hypot(body.x - one.x - 0.5, body.y - one.y, body.z - one.z - 0.5);
          one.at = foes.filter((body) => body.health.now > 0 && far(body) <= t.ballistaSees + 1).sort((a, b) => far(a) - far(b)).find((body) => sees(one, body)) ?? null;
        }
        if (one.at && one.at.health.now <= 0) one.at = null;
        const aim = one.at ? lead(one, one.at) : { yaw: one.yaw, pitch: 0 };
        one.yaw = turnTo(one.yaw, aim.yaw, t.ballistaTurns * dt);
        one.pitch = turnTo(one.pitch, clamp(aim.pitch), t.ballistaTurns * dt);
        if (!one.at || one.wound < 1 || Math.abs(Math.sin(one.yaw - aim.yaw)) > 1e-3 || Math.cos(one.yaw - aim.yaw) < 0 || Math.abs(one.pitch - aim.pitch) > 1e-3) continue;
        const way = facing(one.yaw, one.pitch);
        const from = pivotOf(one);
        const inTheWay = friends.some((body) => {
          const half = body.wide / 2 + ROOM;
          return reachBox(from, way, { x: body.x - half, y: body.y - ROOM, z: body.z - half }, { x: body.x + half, y: body.y + body.tall + ROOM, z: body.z + half }) < t.ballistaSees + 8;
        });
        if (!inTheWay) salvo.shots.push(shoot(one, way, t.ballistaHurt));
      }
      return salvo;
    },
  };
}
export type Ballistas = ReturnType<typeof createBallistas>;
