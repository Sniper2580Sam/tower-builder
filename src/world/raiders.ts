import { type Body, createFalls, type Health, healthy, hurt } from '../players/health';
import type { Wears } from '../players/damage';
import { type Blast, throwPlayer, type Tnt } from '../players/tnt';
import { createPlayer, hitsBlock, movePlayer, type Moves, type Player, STILL, type Tuning } from '../players/player';
import type { Cell } from './collapse';
import { HEIGHT } from './generate';
import { MATERIAL } from './materials';
import { createSurvey, isNearBuilt, type Spot, type Supports, type Survey, wayOut } from './sapping';
import { DROPS, findWays, LOWER, type Ways } from './ways';
import type { World } from './world';

// Raiders walk to the Heartstone by the quickest way in, and break whatever has been built across it. Everything they do
// gives a sign first: they pull back for about half a second before every swing.
// Sappers carry TNT. When something built is in the way, they look for whatever's holding most of it up, leave TNT there and run.

/** How far from the Heartstone they know the ways, and how far away they turn up. */
const REACH = 48;
const [NEAREST, FURTHEST] = [28, 42];
/** How many places to look at each step while working out the ways. */
const LOOKS = 250;
/** How high a step they can jump. Anything more is a scramble. */
const JUMP = 1.05;
/** How long a beaten raider lies there, in seconds. */
const LIES = 3;
/** Seconds of getting nowhere before it hits whatever's beside it, or tries another way round. */
const FED_UP = 4;
/** Seconds with no way to the Heartstone at all before it gives up and goes home. */
const LOST = 30;
/** Nobody should see them appear out of nowhere, so they turn up at least this far from every player if they can. */
const UNSEEN = 26;
/** How many steps ahead a sapper looks for something in the way. */
const AHEAD = 7;
/** Seconds a sapper gets to reach a spot before giving up on it, and how long it then goes without looking for another. */
const [HURRY, SULK] = [10, 6];
/** How close to lit TNT raiders go once they're clear of it, past `sapperClear`. */
const WARY = 1.2;

interface Place { x: number; y: number; z: number }

/** A raid in a saved world. */
interface Saved { coming: number; raiders: (Place & { yaw: number; health: number; wears: Wears; up: Place | null; tnt?: number })[] }

/** What raiders turn up in, taking turns, so that every raid has a mix. */
export const DRESSED = ['leather', 'padding', 'mail'] as const satisfies readonly Wears[];

/** What a raider is swinging at. People are known by their health, because everything else about them is new every step. */
export type Mark = { what: 'block'; cell: Cell } | { what: 'heart' } | { what: 'player'; who: Health };

export interface Raider extends Body {
  /** Which way it faces. 0 is -z, and turning left is positive, like a player. */
  yaw: number;
  /** How fast it's going over the ground. */
  speed: number;
  climbing: boolean;
  /** Seconds since it started its swing, or null. It lands `raiderSwing` seconds in. */
  swing: number | null;
  /** Seconds since it was beaten, or null. */
  beaten: number | null;
  /** True once it's leaving because the Heartstone has broken. */
  leaving: boolean;
  /** How much TNT a sapper has left. null for everyone else. */
  tnt: number | null;
  /** Seconds since a sapper knelt to leave its TNT, or null. It's lit `sapperPlants` seconds in. */
  planting: number | null;
}

/** What happened in one step, for the graphics and sound. */
export interface RaidStep {
  /** Raiders that have just pulled back to swing. */
  grunts: Place[];
  /** Swings that have just landed, and on what. */
  blows: (Place & { on: Mark['what']; by: number })[];
  /** Raiders that have just been beaten. */
  beaten: Place[];
}

/** What raiders need to know about the world around them. */
export interface RaidWorld {
  world: World;
  /** How tough a block is, from 0 if it can't be broken. */
  toughness(x: number, y: number, z: number): number;
  /** Hits a block this hard. */
  strike(cell: Cell, force: number): void;
  /** Hits the Heartstone. */
  hitHeart(by: number): void;
  /** What sappers need as well. Nobody is one without it. */
  sapping?: Supports & { tnt: Pick<Tnt, 'fuses' | 'plant'> };
}

interface Mind { raider: Raider; player: Player; falls: ReturnType<typeof createFalls>; mark: Mark | null; landed: boolean; before: number; up: { x: number; y: number; z: number } | null; from: Place; stuck: number; sidestep: number; side: 1 | -1; gone: number; moves: Moves; to: Place; shuffled: number; after: Health | null; /** Where it was when it last got anywhere, and how long ago that was. */ last: Place; idle: number; /** True if it has no way to go, and seconds since it had one. */ stranded: boolean; lost: number; /** Somewhere else to try for a moment. */ detour: { to: Place; left: number } | null; /** What a sapper has found in the way, while it weighs up where to leave its TNT. */ survey: { wall: Cell | null; survey: Survey } | null; /** Where it's taking it, and how long it has to get there. */ job: Spot & { wall: Cell | null; left: number } | null; /** What its last TNT was for, until it has looked at what's left of it. */ blew: Cell | null; /** Seconds before it looks again. */ sulk: number; /** The way clear of lit TNT. */ out: Cell[] | null }

type Walk = (to: Place, jump?: boolean) => Moves;

export function createRaiders({ world, toughness, strike, hitHeart, sapping }: RaidWorld, t: Tuning, random: () => number = Math.random) {
  const raiders: Raider[] = [];
  const minds: Mind[] = [];
  /** The ways they're using, and a fresh map being worked out because something has changed. */
  let ways: Ways | null = null;
  let fresh: Ways | null = null;
  let old = true;
  let goal: Cell | null = null;
  let coming = 0;
  /** True once someone has to find where the next raiders will turn up, and where that is. */
  let scouting = false;
  let muster: Cell | null = null;
  /** True if there turned out to be nowhere. */
  let nowhere = false;
  /** True once a sapper has weighed up a spot this step. It takes a few milliseconds in a big castle, so they take turns. */
  let looked = false;

  const solid = (c: Cell) => world.isSolid(c.x, c.y, c.z);
  /** The space it's in. Standing on something low, such as a slab, counts as being on top of a whole block, as it does in ways.ts. */
  const cellOf = ({ x, y, z }: Place): Cell => {
    const cell = { x: Math.floor(x), y: Math.floor(y + 0.01), z: Math.floor(z) };
    return y - cell.y > 0.1 && solid(cell) ? { ...cell, y: cell.y + 1 } : cell;
  };
  const yawTo = (from: Place, to: Place) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
  const middle = ({ x, y, z }: Cell): Place => ({ x: x + 0.5, y, z: z + 0.5 });
  const canBreak = (c: Cell) => toughness(c.x, c.y, c.z) > 0 || MATERIAL[world.get(c.x, c.y, c.z)]?.kind === 'leaves';

  function plan(heart: Cell | null): void {
    if (heart?.x !== goal?.x || heart?.y !== goal?.y || heart?.z !== goal?.z) {
      // In a saved world, where they're gathering is known before this is.
      if (goal) muster = null;
      goal = heart && { ...heart };
      ways = fresh = null;
      old = true;
    }
    if (!goal || !(raiders.length || coming || scouting)) return;
    if (!fresh && old) {
      fresh = findWays(world, goal, REACH, t, toughness);
      old = false;
    }
    if (fresh?.work(LOOKS)) {
      ways = fresh;
      fresh = null;
    }
  }

  /** On open ground, under the sky. */
  function outdoors({ x, y, z }: Cell): boolean {
    if (MATERIAL[world.get(x, y - 1, z)]?.kind !== 'terrain' || world.isWater(x, y, z)) return false;
    for (let up = y; up < HEIGHT; up++) if (world.isSolid(x, up, z)) return false;
    return true;
  }
  /** Everywhere near enough for raiders to turn up that they can get in from. */
  const around = (at: Cell): Cell[] => [...ways!.places()].filter((spot) => Math.hypot(spot.x - at.x, spot.z - at.z) <= FURTHEST);
  /** How much too close it is, to the Heartstone and to anyone who would see them appear. 0 is good. */
  const tooClose = (spot: Cell, at: Cell, players: readonly Body[]) => Math.max(0, NEAREST - Math.hypot(spot.x - at.x, spot.z - at.z))
    + players.reduce((most, one) => Math.max(most, UNSEEN - Math.hypot(spot.x - one.x, spot.z - one.z)), 0);
  /** A random place out in the open, or the best there is if nowhere is far enough away. Near `by`, if it can be. */
  function choose(places: readonly Cell[], at: Cell, players: readonly Body[], by: Cell | null = null): Cell | null {
    const cost = (spot: Cell) => tooClose(spot, at, players) + (by ? Math.hypot(spot.x - by.x, spot.z - by.z) * 0.2 : 0);
    let first: Cell | null = null;
    for (let i = 0; i < 400 && places.length; i++) {
      const spot = places[Math.floor(random() * places.length)]!;
      if ((!first || cost(spot) < cost(first)) && outdoors(spot)) first = spot;
      if (first && !cost(first)) break;
    }
    return first && { x: first.x, y: first.y, z: first.z };
  }

  /** Puts a few raiders together somewhere they can get in from. */
  function arrive(players: readonly Body[]): void {
    if (!ways || !goal || !(coming || (scouting && !muster && !nowhere))) return;
    const places = around(goal);
    if (!coming) {
      muster = choose(places, goal, players);
      nowhere = !muster;
      if (nowhere) scouting = false;
      return;
    }
    // Where they were gathering, unless someone has gone there to watch, or built on it.
    const from = muster && outdoors(muster) && !tooClose(muster, goal, players) ? muster : choose(places, goal, players, muster);
    muster = null;
    scouting = false;
    if (!from) { coming = 0; return; }
    const near = places.filter((spot) => Math.hypot(spot.x - from.x, spot.z - from.z) < 8 && Math.abs(spot.y - from.y) < 4 && outdoors(spot))
      .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
    const taken: Cell[] = [];
    for (const spot of near) {
      if (taken.length === coming) break;
      if (taken.some((one) => Math.hypot(one.x - spot.x, one.z - spot.z) < 1.5)) continue;
      taken.push(spot);
      // The second of every few is a sapper, so even a small raid has one.
      const sapper = sapping && taken.length % t.sapperEvery === 2 % t.sapperEvery;
      add(middle(spot), DRESSED[(taken.length - 1) % DRESSED.length], sapper ? t.sapperTnt : null);
    }
    coming = 0;
  }

  function add(at: Place, wears: Wears = 'mail', tnt: number | null = null): Raider {
    const raider: Raider = { ...at, wide: t.playerWidth, tall: t.playerHeight, health: healthy(t.raiderHealth), wears, yaw: goal ? yawTo(at, middle(goal)) : 0, speed: 0, climbing: false, swing: null, beaten: null, leaving: false, tnt: sapping ? tnt : null, planting: null };
    raiders.push(raider);
    minds.push({ raider, player: createPlayer(at), falls: createFalls(t), mark: null, landed: false, before: raider.health.now, up: null, from: at, stuck: 0, sidestep: 0, side: 1, gone: 0, moves: STILL, to: at, shuffled: 0, after: null, last: at, idle: 0, stranded: false, lost: 0, detour: null, survey: null, job: null, blew: null, sulk: 0, out: null });
    return raider;
  }

  /** The first thing built that's in the way of a step, from the top down if it's a climb or a drop. */
  function inTheWay(from: Cell, to: Cell): Cell | null {
    const cells: Cell[] = [];
    for (let y = from.y + 2; y <= to.y + 1; y++) cells.push({ x: from.x, y, z: from.z });
    for (let y = Math.max(from.y, to.y) + 1; y >= to.y; y--) cells.push({ x: to.x, y, z: to.z });
    return cells.find((cell) => solid(cell)) ?? null;
  }

  /** True if it can walk straight from here to there on the level. */
  function level(p: Player, to: Place): boolean {
    const far = Math.hypot(to.x - p.x, to.z - p.z);
    for (let i = 1; i <= far * 3; i++) {
      const at = { ...p, x: p.x + ((to.x - p.x) * i) / (far * 3), z: p.z + ((to.z - p.z) * i) / (far * 3) };
      if (hitsBlock({ ...at, y: to.y + 0.001 }, world.isSolid, t, world.boxes) || !hitsBlock({ ...at, y: to.y - 0.3 }, world.isSolid, t, world.boxes)) return false;
    }
    return true;
  }

  /**
   * How high the first step up is on a straight walk from here to there, over steps and slabs and little drops, or null if
   * it can't walk it. Anything it would have to climb or break doesn't count.
   */
  function walkTo(p: Player, to: Place): number | null {
    const far = Math.hypot(to.x - p.x, to.z - p.z);
    const many = Math.ceil(far * 3);
    let { y } = p;
    let first = 0;
    for (let i = 1; i <= many; i++) {
      const at = { ...p, x: p.x + ((to.x - p.x) * i) / many, z: p.z + ((to.z - p.z) * i) / many };
      const fits = (up: number) => !hitsBlock({ ...at, y: y + up + 0.001 }, world.isSolid, t, world.boxes);
      const held = (up: number) => hitsBlock({ ...at, y: y + up - 0.3 }, world.isSolid, t, world.boxes);
      const step = [0, 0.5, 1, -0.5, -1, -1.5, -2, -2.5, -3].find((up) => fits(up) && held(up));
      if (step === undefined) return null;
      y += step;
      if (i <= 3) first = Math.max(first, y - p.y);
    }
    return Math.abs(y - to.y) < 1.3 ? first : null;
  }

  /** True if nothing is in between, at head height. */
  function sees({ x, y, z }: Place, body: Body): boolean {
    const far = Math.hypot(body.x - x, body.z - z);
    for (let i = 1; i < far * 2; i++) if (world.isSolid(Math.floor(x + ((body.x - x) * i) / (far * 2)), Math.floor(Math.max(y, body.y) + 1.5), Math.floor(z + ((body.z - z) * i) / (far * 2)))) return false;
    return true;
  }

  /** Someone close enough to fight, with nothing in between. */
  function quarry(p: Player, players: readonly Body[]): Body | null {
    let best: Body | null = null;
    let least = t.raiderSees;
    for (const body of players) {
      const far = Math.hypot(body.x - p.x, body.z - p.z);
      if (body.health.now > 0 && Math.abs(body.y - p.y) <= 2.5 && far < least && sees(p, body)) [best, least] = [body, far];
    }
    return best;
  }

  /** Something built that it could hit from here, the nearest to the way it's facing first. Not what it's standing on. */
  function besideIt(p: Player, { yaw }: Raider): Cell | null {
    const here = cellOf(p);
    const cells: Cell[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = here.y; y <= here.y + 2; y++) {
      const cell = { x: here.x + dx, y, z: here.z + dz };
      if (solid(cell) && canBreak(cell)) cells.push(cell);
    }
    const turned = (cell: Cell) => Math.abs(Math.atan2(Math.sin(yawTo(p, middle(cell)) - yaw), Math.cos(yawTo(p, middle(cell)) - yaw)));
    return cells.sort((a, b) => turned(a) - turned(b) || b.y - a.y)[0] ?? null;
  }

  /** True right beside the Heartstone, or on top of it, unless something built is in between. */
  function canHitHeart({ x, y, z }: Cell): boolean {
    const [dx, dz] = [x - goal!.x, z - goal!.z];
    if (Math.max(Math.abs(dx), Math.abs(dz)) > 1 || y < goal!.y - 2 || y > goal!.y + 3) return false;
    return !dx || !dz || !solid({ x: goal!.x + dx, y: y + 1, z: goal!.z }) || !solid({ x: goal!.x, y: y + 1, z: goal!.z + dz });
  }

  /** The nearest clear place to swing at the Heartstone from that nobody else has, or null if there isn't one it can walk to. */
  function gapRound(heart: Place, p: Player, raider: Raider): Place | null {
    let best: Place | null = null;
    let least = Infinity;
    for (let i = 0; i < 8; i++) {
      const spot = { x: heart.x + Math.cos((i * Math.PI) / 4) * 1.15, y: p.y, z: heart.z + Math.sin((i * Math.PI) / 4) * 1.15 };
      const far = Math.hypot(spot.x - p.x, spot.z - p.z);
      if (far >= least || raiders.some((other) => other !== raider && other.beaten === null && Math.hypot(other.x - spot.x, other.z - spot.z) < 0.8) || !level(p, spot)) continue;
      [best, least] = [spot, far];
    }
    return best;
  }

  /** Walks along these places, cutting corners where it can, and forgets the ones it has passed. */
  function follow(p: Player, route: Cell[], walk: Walk): Moves | null {
    while (route.length && Math.hypot(route[0]!.x + 0.5 - p.x, route[0]!.z + 0.5 - p.z) < 0.3 && Math.abs(route[0]!.y - p.y) < 1.2) route.shift();
    for (let i = Math.min(route.length - 1, 5); i > 0; i--) if (level(p, middle(route[i]!))) { route.splice(0, i); break; }
    const [next] = route;
    if (!next) return null;
    return walk(middle(next), next.y > p.y + t.stepUp && Math.hypot(next.x + 0.5 - p.x, next.z + 0.5 - p.z) < 1.15);
  }

  /** Gets everyone away from TNT a sapper has left, and keeps them there until it has gone off. null if there's none about. */
  function keepClear(mind: Mind, walk: Walk): Moves | null {
    const { raider, player: p } = mind;
    const far = (fuse: Place) => Math.hypot(fuse.x + 0.5 - p.x, fuse.y - p.y, fuse.z + 0.5 - p.z);
    const [lit] = (sapping?.tnt.fuses ?? []).filter((fuse) => fuse.theirs && far(fuse) < t.sapperClear + WARY).sort((a, b) => far(a) - far(b));
    if (!lit) { mind.out = null; return null; }
    mind.idle = 0;
    mind.survey = mind.job = null;
    if (far(lit) < t.sapperClear) {
      mind.out ??= wayOut(world, cellOf(p), lit, t.sapperClear + 0.5);
      const away = follow(p, mind.out, walk);
      if (away) return away;
    }
    raider.yaw = yawTo(p, { x: lit.x + 0.5, y: lit.y, z: lit.z + 0.5 });
    return { ...STILL, yaw: raider.yaw };
  }

  /** The first thing built that's in the way of the next few steps, not counting leaves. */
  function wallAhead(p: Player): Cell | null {
    let here = cellOf(p);
    for (let i = 0; i < AHEAD; i++) {
      const next = ways?.next(here.x, here.y, here.z);
      if (!next) return null;
      const block = inTheWay(here, next);
      if (block && toughness(block.x, block.y, block.z) > 0) return block;
      here = next;
    }
    return null;
  }

  /** What a sapper with TNT left does about whatever's in the way. null if nothing is, or there's nowhere to leave any. */
  function undermine(mind: Mind, walk: Walk, out: RaidStep): Moves | null {
    const { raider, player: p } = mind;
    if (!sapping || !raider.tnt || mind.sulk > 0) return null;
    if (mind.job) {
      const { spot, route, wall } = mind.job;
      const at = middle(spot);
      // Someone else may have got through first, or filled the spot in.
      if ((wall && !solid(wall)) || solid(spot) || !isNearBuilt(world, spot)) mind.job = null;
      else if (Math.hypot(at.x - p.x, at.z - p.z) < 1.25 && Math.abs(at.y - p.y) < 1.2) {
        mind.idle = 0;
        raider.yaw = yawTo(p, at);
        raider.planting = 0;
        out.grunts.push({ x: p.x, y: p.y + 1, z: p.z });
        return { ...STILL, yaw: raider.yaw };
      } else {
        const going = mind.job.left > 0 ? follow(p, route, walk) : null;
        if (going) return going;
        mind.job = null;
        mind.sulk = SULK;
        return null;
      }
    }
    if (mind.survey?.wall && !solid(mind.survey.wall)) mind.survey = null;
    if (!mind.survey) {
      // Once there's a hole, it's worth making it wider if that brings down what's over it.
      const hole = mind.blew && !solid(mind.blew) ? mind.blew : null;
      const wall = hole ? null : wallAhead(p);
      mind.blew = null;
      const about = hole ?? wall;
      if (!about) return null;
      raider.yaw = yawTo(p, middle(about));
      // Two sappers don't see to the same place.
      const taken = (cell: Cell) => minds.some(({ job, raider: other }) => job && other !== raider && other.beaten === null && Math.hypot(job.spot.x - cell.x, job.spot.y - cell.y, job.spot.z - cell.z) < 3);
      mind.survey = { wall, survey: createSurvey(world, cellOf(p), about, sapping, t, taken, hole ? t.sapperBrings : 0) };
    }
    const { wall, survey } = mind.survey;
    const found = looked ? undefined : survey.look();
    looked = true;
    if (found !== undefined) {
      mind.survey = null;
      if (found) mind.job = { ...found, wall, left: HURRY };
      else if (wall) mind.sulk = SULK;
    }
    mind.idle = 0;
    return { ...STILL, yaw: raider.yaw };
  }

  /** Leaves the TNT, lit. */
  function plant(mind: Mind): void {
    const { raider, job } = mind;
    raider.planting = null;
    if (!job || solid(job.spot)) return;
    sapping!.tnt.plant(job.spot);
    mind.blew = job.wall;
    raider.tnt!--;
  }

  /** Works out what to do next: swing at something, or where to walk. */
  function decide(mind: Mind, players: readonly Body[], out: RaidStep): Moves {
    const { raider, player: p } = mind;
    const begin = (mark: Mark, at: Place): Moves => {
      raider.yaw = yawTo(p, at);
      raider.swing = 0;
      mind.mark = mark;
      mind.landed = false;
      mind.stuck = 0;
      out.grunts.push({ x: p.x, y: p.y + 1.6, z: p.z });
      return { ...STILL, yaw: raider.yaw };
    };
    const walk = (to: Place, jump = false): Moves => {
      mind.to = to;
      raider.yaw = yawTo(p, to);
      const side = mind.sidestep > 0 ? mind.side : 0;
      return { ...STILL, forward: 1, right: side, yaw: raider.yaw, jump: jump || mind.sidestep > 0 || world.isWater(Math.floor(p.x), Math.floor(p.y + 0.5), Math.floor(p.z)) };
    };
    if (raider.leaving || !goal) {
      mind.after = null;
      const from = goal ? middle(goal) : mind.from;
      const away = Math.atan2(p.z - from.z, p.x - from.x);
      return walk({ x: p.x + Math.cos(away), y: p.y, z: p.z + Math.sin(away) }, mind.stuck > 0.3);
    }
    const clear = keepClear(mind, walk);
    if (clear) return clear;
    const sap = undermine(mind, walk, out);
    if (sap) return sap;
    // Only a couple go for any one person. The rest carry on, so nobody can hold up a whole raid, or be cut down by all of it at once.
    mind.after = null;
    const free = players.filter(({ health }) => minds.reduce((sum, other) => sum + Number(other !== mind && other.raider.beaten === null && other.after === health), 0) < t.raiderGang);
    const body = quarry(p, free);
    if (body) {
      mind.after = body.health;
      const far = Math.hypot(body.x - p.x, body.z - p.z);
      if (far < t.raiderReach && Math.abs(body.y - p.y) < 2) return begin({ what: 'player', who: body.health }, body);
      // Only on foot. Anyone it can't walk to doesn't hold it up.
      const up = walkTo(p, body);
      if (up !== null) return walk(body, up > t.stepUp);
      mind.after = null;
    }
    // Getting nowhere: it lashes out at whatever's beside it, or tries going somewhere else for a moment.
    if (mind.detour) return walk(mind.detour.to);
    if (mind.idle > FED_UP) {
      mind.idle = FED_UP / 2;
      const block = besideIt(p, raider);
      if (block) return begin({ what: 'block', cell: block }, middle(block));
      const way = random() * Math.PI * 2;
      const to = { x: p.x + Math.cos(way) * 2, y: p.y, z: p.z + Math.sin(way) * 2 };
      if (walkTo(p, to) !== null) mind.detour = { to, left: 1 };
    }
    const heart = middle(goal);
    const here = cellOf(p);
    if (canHitHeart(here)) {
      // Room for the others: shuffles round to a gap, if someone's already swinging from here.
      const crowded = raiders.some((other) => other !== raider && other.beaten === null && Math.hypot(other.x - p.x, other.z - p.z) < 0.9);
      const gap = crowded && mind.shuffled < 2.5 ? gapRound(heart, p, raider) : null;
      if (!gap) return begin({ what: 'heart' }, heart);
      if (Math.hypot(gap.x - p.x, gap.z - p.z) > 0.25) {
        mind.shuffled += 1 / 60;
        return walk(gap);
      }
      return begin({ what: 'heart' }, heart);
    }

    let next = ways?.next(here.x, here.y, here.z) ?? null;
    // Right on an edge, its middle can be out over a drop.
    for (let down = 1; !next && down <= 24; down++) next = ways?.next(here.x, here.y - down, here.z) ?? null;
    mind.stranded = !next && !!ways;
    if (!next) return ways ? walk(heart, true) : { ...STILL, yaw: raider.yaw };

    const block = inTheWay(here, next);
    if (block && canBreak(block)) {
      const near = Math.hypot(block.x + 0.5 - p.x, block.z + 0.5 - p.z);
      if (near < 1.3) return begin({ what: 'block', cell: block }, near < 0.4 ? middle(next) : middle(block));
      return walk(middle(next));
    }
    const wet = world.isWater(next.x, next.y, next.z);
    // Out of the water, it hauls itself up the bank, because there might not be room to leap out.
    const ashore = !wet && next.y > p.y + 0.1 && world.isWater(here.x, here.y, here.z) && !world.isWater(here.x, here.y + 1, here.z);
    if (ashore || (next.y > p.y + JUMP && !world.isWater(here.x, here.y + 1, here.z)) || (next.y < p.y - DROPS - 0.5 && !wet)) {
      mind.up = { ...middle(next), y: next.y };
      raider.yaw = yawTo(p, middle(next));
      return { ...STILL, yaw: raider.yaw };
    }
    // Cuts corners on open ground instead of following every square.
    let to = middle(next);
    let cut = false;
    for (let i = 0, far = next; i < 6; i++) {
      const after = ways!.next(far.x, far.y, far.z);
      if (!after || after.y !== here.y || next.y !== here.y || !level(p, middle(after))) break;
      to = middle(after);
      far = after;
      cut = true;
    }
    // Lines up with the next place before squeezing or jumping into it, so its shoulders don't catch on a corner.
    const [off, along] = next.x === here.x ? ['x', 'z'] as const : ['z', 'x'] as const;
    const lined = Math.abs(to[off] - p[off]) < 0.15;
    if (!cut) {
      if (!lined) to[along] = p[along] + Math.sign(to[along] - p[along]) * Math.min(0.25, Math.abs(to[along] - p[along]));
    }
    const close = Math.hypot(next.x + 0.5 - p.x, next.z + 0.5 - p.z) < 1.15;
    return walk(to, next.y > p.y + t.stepUp && close && lined);
  }

  function land({ raider, player: p, mark }: Mind, players: readonly Body[], out: RaidStep): void {
    if (!mark) return;
    const at = { x: p.x - Math.sin(raider.yaw), y: p.y + 1.2, z: p.z - Math.cos(raider.yaw) };
    if (mark.what === 'block') {
      if (!solid(mark.cell)) return;
      strike(mark.cell, t.raiderBreaks);
      out.blows.push({ ...middle(mark.cell), y: mark.cell.y + 0.5, on: 'block', by: t.raiderBreaks });
    } else if (mark.what === 'heart') {
      hitHeart(t.raiderHitsHeart);
      out.blows.push({ ...at, on: 'heart', by: t.raiderHitsHeart });
    } else {
      // They can step back out of the way while it's winding up, or put something in between.
      const body = players.find(({ health }) => health === mark.who);
      if (!body || Math.hypot(body.x - p.x, body.z - p.z) > t.raiderReach + 0.3 || Math.abs(body.y - p.y) > 2 || !sees(p, body)) return;
      out.blows.push({ ...at, on: 'player', by: hurt(body.health, t.raiderHurts, 'raider') });
    }
  }

  /** Hauls itself up a bank, or lets itself down one. Being hit knocks it off. */
  function climb(mind: Mind, dt: number): void {
    const { raider, player: p } = mind;
    const to = mind.up!;
    const by = t.raiderSpeed * 0.6 * dt;
    /** Moves sideways towards a place, as far as it can this step, and to this height. */
    const go = (x: number, z: number, y: number): boolean => {
      const far = Math.hypot(x - p.x, z - p.z);
      const share = far > by ? by / far : 1;
      const moved = { ...p, x: p.x + (x - p.x) * share, y, z: p.z + (z - p.z) * share, vx: 0, vy: 0, vz: 0, onGround: false };
      if (hitsBlock(moved, world.isSolid, t, world.boxes)) return false;
      mind.player = moved;
      return true;
    };
    const over = Math.hypot(to.x - p.x, to.z - p.z) < 0.12;
    // Up first and then across, or across first and then down. It keeps to the middle of wherever it is, in case it's narrow.
    const moved = p.y < to.y + 0.02 ? go(Math.floor(p.x) + 0.5, Math.floor(p.z) + 0.5, Math.min(to.y + 0.03, p.y + t.raiderClimb * dt))
      : over && p.y > to.y + 1 ? go(to.x, to.z, p.y - t.raiderClimb * LOWER * dt) : go(to.x, to.z, p.y);
    if (!moved || (over && p.y >= to.y && p.y <= to.y + 1)) mind.up = null;
    raider.climbing = mind.up !== null;
    // It falls from wherever it lets go, not from where it started.
    mind.falls.forget();
  }

  return {
    /** Everyone still about. The list itself never changes, so the sword and the bow can hold on to it. */
    raiders: raiders as readonly Raider[],
    /** True while there are raiders about, or on their way. */
    get about() { return coming > 0 || raiders.some(({ beaten, leaving }) => beaten === null && !leaving); },
    /** Where the Heartstone they're after is. */
    get goal() { return goal; },
    /** How many are still fighting, or on their way. */
    get left() { return coming + raiders.filter(({ beaten, leaving }) => beaten === null && !leaving).length; },
    /** Where the next ones will turn up, once scout() has found somewhere. */
    get muster() { return muster; },
    /** True if scout() looked and there was nowhere at all. */
    get nowhere() { return nowhere; },
    /** Chooses where the next ones will turn up, before they do. `at` is where it was going to be in a saved world. */
    scout(at: Cell | null = null): void { scouting = true; nowhere = false; muster = at && { ...at }; },
    /** Sends some. They turn up as soon as the ways in have been worked out. */
    send(many: number): void { coming += many; },
    /** Puts one somewhere. */
    add,
    /** Everyone still fighting, for a saved world, or null if there's no raid. */
    saved(): Saved | null {
      const fighting = minds.filter(({ raider }) => raider.beaten === null && !raider.leaving && raider.health.now > 0);
      return coming || fighting.length ? { coming, raiders: fighting.map(({ raider: { x, y, z, yaw, health, wears = 'mail', tnt }, up }) => ({ x, y, z, yaw, health: health.now, wears, up, ...(tnt !== null && { tnt }) })) } : null;
    },
    /** Carries on from a saved world. */
    resume(from: Saved | null): void {
      coming += from?.coming ?? 0;
      for (const { x, y, z, yaw, health, wears, up, tnt } of from?.raiders ?? []) {
        const raider = add({ x, y, z }, wears, tnt ?? null);
        raider.yaw = yaw;
        raider.health.now = Math.min(raider.health.most, health);
        raider.climbing = up !== null;
        Object.assign(minds.at(-1)!, { up, before: raider.health.now });
      }
    },
    /** Call after blocks change, wherever they are. */
    changed(cells: readonly Cell[]): void {
      if (goal && cells.some(({ x, z }) => Math.abs(x - goal!.x) <= REACH && Math.abs(z - goal!.z) <= REACH)) old = true;
    },
    /** Throws anyone near a blast. */
    thrown(blasts: readonly Blast[]): void {
      for (const mind of minds) for (const blast of blasts) {
        const player = throwPlayer(mind.player, blast, t);
        if (player !== mind.player) [mind.player, mind.up, mind.raider.planting] = [player, null, null];
      }
    },
    /** Knocks one back, off its feet. It loses whatever swing it had started. */
    knocked(body: Body, { x, y, z }: { x: number; y: number; z: number }): void {
      const mind = minds.find(({ raider }) => raider === body);
      if (!mind) return;
      const { player, raider } = mind;
      mind.player = { ...player, vx: player.vx + x, vy: Math.max(player.vy, 0) + y, vz: player.vz + z, onGround: false };
      mind.up = raider.swing = raider.planting = mind.mark = null;
      // It's carried the way it was hit, instead of running on through the air.
      mind.to = { x: raider.x, y: raider.y, z: raider.z };
    },
    /** Call when the Heartstone breaks: they've got what they came for. */
    leave(): void {
      coming = 0;
      scouting = false;
      muster = null;
      for (const mind of minds) { mind.raider.leaving = true; mind.raider.swing = mind.raider.planting = mind.mark = null; }
    },
    step(dt: number, heart: Cell | null, players: readonly Body[]): RaidStep {
      const out: RaidStep = { grunts: [], blows: [], beaten: [] };
      looked = false;
      if (heart || !raiders.some(({ leaving }) => leaving)) plan(heart);
      arrive(players);
      for (const mind of minds) {
        const { raider } = mind;
        if (raider.health.now <= 0) {
          if (raider.beaten === null) { raider.beaten = 0; raider.swing = raider.planting = null; raider.climbing = false; mind.up = null; out.beaten.push({ x: raider.x, y: raider.y + 1, z: raider.z }); }
          raider.beaten += dt;
        } else if (raider.leaving) mind.gone += dt;
        else if (mind.lost > LOST) raider.leaving = true;
        // Being hit knocks a climber off, and makes a sapper start again.
        if (raider.health.now < mind.before) mind.up = raider.planting = null;
        mind.before = raider.health.now;

        if (mind.up && raider.beaten === null) climb(mind, dt);
        else {
          raider.climbing = false;
          let moves = STILL;
          if (raider.beaten !== null) moves = STILL;
          else if (raider.swing !== null) {
            raider.swing += dt;
            if (!mind.landed && raider.swing >= t.raiderSwing) { mind.landed = true; mind.idle = 0; land(mind, players, out); }
            // It takes more care over someone who can hit back.
            if (raider.swing >= t.raiderSwing + t.raiderRest + (mind.mark?.what === 'player' ? t.raiderWary : 0)) raider.swing = mind.mark = null;
            moves = { ...STILL, yaw: raider.yaw };
          } else if (raider.planting !== null) {
            raider.planting += dt;
            if (raider.planting >= t.sapperPlants) plant(mind);
            moves = { ...STILL, yaw: raider.yaw };
          } else if (mind.player.onGround || world.isWater(Math.floor(raider.x), Math.floor(raider.y + 0.5), Math.floor(raider.z))) mind.moves = moves = decide(mind, players, out);
          // In the air, it steers for where it was going.
          else moves = Math.hypot(mind.to.x - raider.x, mind.to.z - raider.z) < 0.15 ? STILL : { ...mind.moves, jump: false, yaw: yawTo(raider, mind.to) };
          mind.player = movePlayer(mind.player, moves, world.isSolid, { ...t, walkSpeed: t.raiderSpeed }, dt, world.isWater, world.boxes);
          // Getting nowhere: hop to one side.
          mind.sidestep -= dt;
          if (moves.forward && Math.hypot(mind.player.x - mind.from.x, mind.player.z - mind.from.z, mind.player.y - mind.from.y) < 0.5) {
            mind.stuck += dt;
            if (mind.stuck > 1.2) { mind.sidestep = 0.35; mind.stuck = 0.4; mind.side = mind.side > 0 ? -1 : 1; }
          } else { mind.from = { x: mind.player.x, y: mind.player.y, z: mind.player.z }; mind.stuck = 0; }
        }
        const p = mind.player;
        mind.idle += dt;
        mind.sulk -= dt;
        if (mind.job) mind.job.left -= dt;
        mind.lost = mind.stranded ? mind.lost + dt : 0;
        if (Math.hypot(p.x - mind.last.x, p.z - mind.last.z) > 1.6 || Math.abs(p.y - mind.last.y) > 1.6) { mind.last = { x: p.x, y: p.y, z: p.z }; mind.idle = 0; }
        if (mind.detour && (mind.detour.left -= dt) <= 0) mind.detour = null;
        hurt(raider.health, mind.falls.step(p, world.isWater(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))));
        raider.speed = Math.hypot(p.vx, p.vz);
        [raider.x, raider.y, raider.z] = [p.x, p.y, p.z];
      }
      // They don't walk through each other.
      for (let i = 0; i < minds.length; i++) for (let k = i + 1; k < minds.length; k++) {
        const [a, b] = [minds[i]!, minds[k]!];
        if (a.raider.beaten !== null || b.raider.beaten !== null) continue;
        const [dx, dz] = [b.player.x - a.player.x, b.player.z - a.player.z];
        const far = Math.hypot(dx, dz);
        if (far > 0.75 || Math.abs(a.player.y - b.player.y) > 1.5) continue;
        const push = (0.75 - far) * 20 * dt;
        const [px, pz] = far > 0.01 ? [(dx / far) * push, (dz / far) * push] : [push, 0];
        a.player.vx -= px; a.player.vz -= pz; b.player.vx += px; b.player.vz += pz;
      }
      for (let i = minds.length - 1; i >= 0; i--) {
        const { raider, gone } = minds[i]!;
        if ((raider.beaten ?? 0) < LIES && gone < 9 && raider.y > -10) continue;
        minds.splice(i, 1);
        raiders.splice(i, 1);
      }
      return out;
    },
  };
}
export type Raiders = ReturnType<typeof createRaiders>;
