// A player's side of a shared world. The server decides what breaks, falls and blows up. This keeps the blocks here the
// same as the server's, and stands in for the collapse and TNT rules, so the rest of the game plays and draws as it does alone.
//
// What the player builds and breaks shows straight away, before the server has answered. Until it does, the block the
// server last said was there is kept to one side. When the answer comes, that's what counts: if someone else got there
// first, the player's own change is quietly undone.
import type { Struck } from '../../players/build';
import type { Hammered } from '../../players/hammer';
import type { Tuning } from '../../players/player';
import type { Spot as ReadySpot } from '../../players/ready';
import { type Blast, type Fuse, fuseAlong, type Tnt } from '../../players/tnt';
import { BLOCK } from '../../world/blocks';
import type { Cell, FallingBlock } from '../../world/collapse';
import type { Collapses, Happenings, Landing, Piece, Warning } from '../../world/falling';
import { MATERIAL, SOLID } from '../../world/materials';
import { shareOf } from '../../world/shapes';
import type { World } from '../../world/world';
import type { Line } from './line';
import { type Act, CROUCHED, DOWN, type News, type Pose, rows, SEND_EVERY, short, type Spot, type Welcome } from './messages';

/** Another player, for drawing. It moves like a raider, so the same figures can be used: see render/raiders.ts. */
export interface Friend {
  readonly who: number;
  readonly name: string;
  x: number; y: number; z: number; yaw: number; pitch: number;
  /** How fast they're going over the ground. */
  speed: number;
  crouched: boolean;
  /** Seconds since they swung at something, or null. */
  swing: number | null;
  /** Seconds since they went down, or null. */
  beaten: number | null;
  readonly climbing: false;
  readonly planting: null;
  readonly health: { readonly now: number };
}

/** Something another player did, to be seen and heard. */
export interface Seen { did: 'hit' | 'break' | 'take' | 'place' | 'mend' | 'ready'; cell: Cell; block: number; form: number; done: number; /** Just outside the block, on their side. */ at: Cell }

export interface Guest {
  readonly collapses: Collapses;
  readonly tnt: Tnt;
  /** Everyone else. */
  readonly friends: readonly Friend[];
  /** Seconds since the first sunrise, the same for everyone. */
  readonly time: number;
  /** Why the shared world has gone, or null while it's there. */
  readonly lost: string | null;
  /** Call first in every step. Takes in everything the server has said. */
  step(dt: number): void;
  /** What the others have done since this was last called, and anything the player should be told. */
  seen(): { deeds: Seen[]; news: string[] };
  /** Call once the player's turn is over, with what they did in this step. */
  did(what: { built: Cell | null; struck: Struck | null; took: Hammered['took']; put: ReadySpot | null }): void;
  /** Call last in every step, with where the player is. */
  tell(me: { x: number; y: number; z: number; crouched: boolean }, look: { yaw: number; pitch: number }, down: boolean): void;
}

/** Other players are drawn this many seconds behind, so that they move smoothly when a message is late. */
const BEHIND = 0.12;
/** Anyone who moves further than this between two messages has been moved, and didn't walk. */
const JUMPED = 6;
/** How much faster or slower the clock here can run, to stay with the server's. */
const DRIFT = 0.1;
/** If more than this many messages are waiting, the page has been out of sight, and it's too late to show what happened. */
const STALE = 40;
/** How far into its swing the figure starts, in seconds. A raider's is slow, to be seen coming. */
const WOUND = 0.3;

const keyOf = ({ x, y, z }: Cell) => `${x},${y},${z}`;
const blockOf = (value: number) => ({ block: value & 255, form: value >> 8 || undefined });
const cellOf = ([x, y, z]: readonly number[]): Cell => ({ x: x!, y: y!, z: z! });
const fallingOf = (row: number[]): FallingBlock => ({ ...cellOf(row), ...blockOf(row[3]!) });

interface Ember extends Fuse { n: number; x: number; y: number; z: number; was: Cell; to: Cell }
interface Walker extends Friend { trail: { at: number; pose: Pose }[] }

export function createGuest(welcome: Welcome, line: Line, world: World, t: Tuning): Guest {
  let { time } = welcome;
  let lost: string | null = null;
  const waiting: News[] = [];
  line.hear((text) => { waiting.push(JSON.parse(text) as News); }, (why) => { lost ??= why; });

  // What the server has said is going on.
  let warnings = new Map<string, Warning>(rows(welcome.warned, 6).map((row) => [keyOf(cellOf(row)), { ...fallingOf(row), left: row[4]!, warning: row[5]! }]));
  let pieces: Piece[] = rows(welcome.pieces, 6).map((row) => ({ ...fallingOf(row), speed: row[4]!, from: row[5]! }));
  const hurt = new Map<string, Cell & { hurt: number }>();
  let embers: Ember[] = [];
  /** TNT the player has just put out, and which act that was. The server may not know about it yet. */
  const snuffed = new Map<number, number>();
  const friends: Walker[] = [];
  let happened: Happenings = { warned: [], fell: [], landed: [], broken: [] };
  let blasts: Blast[] = [];
  let redraw: Cell[] = [];
  let deeds: Seen[] = [];
  let words: string[] = [];

  // What the player has done that the server hasn't answered yet.
  let n = 0;
  let acts: Act[] = [];
  let turn = 0;
  let said = '';
  /** For each block the player has changed: what the server says is there, and whether anyone had changed it. */
  const truth = new Map<string, Cell & { value: number; edited: boolean }>();
  const pending: { n: number; keys: string[] }[] = [];
  /** Blocks changed in this step, and not yet put down to anything the player did. */
  let open = new Map<string, number>();

  world.onSet = (x, y, z, _, was, edited) => {
    const key = keyOf({ x, y, z });
    if (!open.has(key)) open.set(key, was);
    if (!truth.has(key)) truth.set(key, { x, y, z, value: was, edited });
  };
  const valueAt = ({ x, y, z }: Cell) => world.get(x, y, z) | (world.form(x, y, z) << 8);
  function show(cell: Cell, value: number, edited = true): void {
    world.put(cell.x, cell.y, cell.z, value, edited);
    redraw.push({ x: cell.x, y: cell.y, z: cell.z });
  }
  /** Goes back to what the server says for these blocks, unless something the player did later is still waiting on them. */
  function settle(keys: Iterable<string>): void {
    for (const key of keys) {
      const real = truth.get(key);
      if (!real || open.has(key) || pending.some((one) => one.keys.includes(key))) continue;
      truth.delete(key);
      // Even if it looks the same, whether it's been changed might not be.
      if (valueAt(real) === real.value) world.put(real.x, real.y, real.z, real.value, real.edited);
      else show(real, real.value, real.edited);
    }
  }
  type Undone<T> = T extends unknown ? Omit<T, 'n'> : never;
  function act(one: Undone<Act>): void {
    const keys = [...open.keys()];
    open = new Map();
    if (lost) { settle(keys); return; }
    acts.push({ n: ++n, ...one } as Act);
    if (keys.length) pending.push({ n, keys });
  }

  const walker = (who: number, name: string, pose: Pose): Walker => ({ who, name, x: pose[0], y: pose[1], z: pose[2], yaw: pose[3], pitch: pose[4], speed: 0, crouched: (pose[5] & CROUCHED) > 0, swing: null, beaten: pose[5] & DOWN ? 1 : null, climbing: false, planting: null, health: { now: 1 }, trail: [{ at: time, pose }] });
  for (const { who, name, pose } of welcome.people) friends.push(walker(who, name, pose));
  const noteHurt = (list: number[] | undefined) => { for (const [x, y, z, share] of rows(list, 4) as Spot & number[][]) { const cell = { x: x!, y: y!, z: z! }; if (share) hurt.set(keyOf(cell), { ...cell, hurt: share }); else hurt.delete(keyOf(cell)); } };
  noteHurt(welcome.hurt);
  const noteFuses = (list: number[], ack: number) => {
    const old = new Map(embers.map((one) => [one.n, one]));
    // Once the server has dealt with it, its word counts: if it's still on the list, they were too far away, and it's burning.
    for (const [number, act] of snuffed) if (act <= ack) snuffed.delete(number);
    embers = rows(list, 6).filter(([number]) => !snuffed.has(number!)).map(([number, x, y, z, left, lit]) => {
      const to = { x: x!, y: y!, z: z! };
      return Object.assign(old.get(number!) ?? { n: number!, ...to, was: to }, { to, left: left!, lit: lit! }) as Ember;
    });
  };
  noteFuses(welcome.fuses, 0);

  /** Takes in one message. `late` leaves out everything that's only to be seen or heard. */
  function take(news: News, late: boolean): void {
    for (const row of rows(news.set, 4)) {
      const cell = cellOf(row);
      const mine = truth.get(keyOf(cell));
      if (mine) Object.assign(mine, { value: row[3]!, edited: true });
      else show(cell, row[3]!);
    }
    const done = pending.filter((one) => one.n <= news.ack);
    pending.splice(0, done.length);
    settle(new Set(done.flatMap(({ keys }) => keys)));

    for (const row of rows(news.warned, 5)) {
      const block = fallingOf(row);
      warnings.set(keyOf(block), { ...block, left: row[4]!, warning: row[4]! });
      if (!late) happened.warned.push(block);
    }
    for (const row of rows(news.calmed, 3)) warnings.delete(keyOf(cellOf(row)));
    for (const row of rows(news.fell, 4)) {
      const block = fallingOf(row);
      warnings.delete(keyOf(block));
      pieces.push({ ...block, speed: 0, from: block.y });
      if (!late) happened.fell.push(block);
    }
    for (const row of rows(news.landed, 6)) {
      const landing: Landing = { ...fallingOf(row), force: row[4]!, from: row[5]! };
      const at = pieces.findIndex((one) => one.x === landing.x && one.z === landing.z && one.from === landing.from && one.block === landing.block);
      if (at >= 0) pieces.splice(at, 1);
      if (!late) happened.landed.push(landing);
    }
    noteHurt(news.hurt);
    if (news.fuses) noteFuses(news.fuses, news.ack);
    if (!late) {
      happened.broken.push(...rows(news.broken, 4).map(fallingOf));
      for (const { at, gone } of news.blasts ?? []) blasts.push({ at: cellOf(at), gone: rows(gone, 4).map((row) => ({ ...cellOf(row), block: row[3]! })) });
    }

    for (const [who, name] of news.came ?? []) {
      if (who === welcome.welcome || friends.some((one) => one.who === who)) continue;
      const pose = news.poses?.find(([one]) => one === who);
      friends.push(walker(who, name, pose ? (pose.slice(1) as Pose) : [0, -10, 0, 0, 0, 0]));
      words.push(`${name} is here`);
    }
    for (const who of news.went ?? []) {
      const at = friends.findIndex((one) => one.who === who);
      if (at >= 0) words.push(`${friends.splice(at, 1)[0]!.name} has left`);
    }
    for (const [who, ...pose] of news.poses ?? []) {
      const trail = friends.find((one) => one.who === who)?.trail;
      // Nobody needs to see every step they took while this page was out of sight.
      if (late) trail?.splice(0);
      trail?.push({ at: news.time, pose });
    }
    for (const [who, did, x, y, z, value, share] of news.deeds ?? []) {
      const friend = friends.find((one) => one.who === who);
      if (!friend) continue;
      if (friend.swing === null || friend.swing > t.raiderSwing) friend.swing = WOUND;
      if (late) continue;
      const cell = { x, y, z };
      const way = { x: friend.x - x - 0.5, y: friend.y + t.eyeHeight - y - 0.5, z: friend.z - z - 0.5 };
      const far = Math.max(Math.abs(way.x), Math.abs(way.y), Math.abs(way.z), 0.01);
      const out = (from: number, by: number) => from + 0.5 + (by / far) * 0.65;
      deeds.push({ did, cell, block: value & 255, form: value >> 8, done: share, at: { x: out(x, way.x), y: out(y, way.y), z: out(z, way.z) } });
    }
  }

  /** Moves everyone else along the way they went, a moment ago. */
  function walk(dt: number): void {
    const then = time - BEHIND;
    for (const friend of friends) {
      const { trail } = friend;
      while (trail.length > 1 && trail[1]!.at <= then) trail.shift();
      const [from, to] = [trail[0]!, trail[1]];
      let share = to ? Math.max(0, Math.min(1, (then - from.at) / (to.at - from.at || 1))) : 1;
      const [a, b] = [from.pose, to?.pose ?? from.pose];
      if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > JUMPED) share = Math.floor(share);
      const mix = (i: number) => a[i]! + (b[i]! - a[i]!) * share;
      const was = { x: friend.x, z: friend.z };
      Object.assign(friend, { x: mix(0), y: mix(1), z: mix(2), yaw: a[3] + Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3])) * share, pitch: mix(4), crouched: (a[5] & CROUCHED) > 0 });
      const pace = Math.min(t.sprintSpeed, Math.hypot(friend.x - was.x, friend.z - was.z) / dt);
      friend.speed += (pace - friend.speed) * (1 - Math.exp(-12 * dt));
      if (friend.swing !== null && (friend.swing += dt) > t.raiderSwing * 1.3 + t.raiderRest) friend.swing = null;
      // Lies still for as long as they're down.
      friend.beaten = a[5] & DOWN ? Math.min(2, (friend.beaten ?? 0) + dt) : null;
    }
  }

  const standsIn = ({ x, y, z }: Piece, to: number): number => {
    let below = Math.ceil(y) - 1;
    while (below + 1 > to && below >= 0 && !SOLID[world.get(x, below, z)]) below--;
    return Math.max(to, below + 1);
  };
  const hurtAt = (cell: Cell) => hurt.get(keyOf(cell))?.hurt ?? 0;
  const toughnessAt = (x: number, y: number, z: number) => (MATERIAL[world.get(x, y, z)]?.toughness ?? 0) * shareOf(world.form(x, y, z));

  const collapses: Collapses = {
    // All of this is the server's to decide.
    changed() {}, strike() {}, batter: () => null, resume() {},
    unsettled: () => ({ loose: [], air: [], hurt: [] }),
    mend(cell, share) {
      const before = hurtAt(cell);
      if (!before) return null;
      act({ do: 'mend', at: [cell.x, cell.y, cell.z] });
      return Math.max(0, before - share);
    },
    step(dt) {
      for (const one of warnings.values()) one.left = Math.max(0.001, one.left - dt);
      // They fall here as they do on the server, and wait on whatever they hit until it says what came of it.
      for (const piece of pieces) {
        piece.speed = Math.min(piece.speed + t.gravity * dt, t.maxFallSpeed);
        piece.y = standsIn(piece, piece.y - piece.speed * dt);
      }
      const now = happened;
      happened = { warned: [], fell: [], landed: [], broken: [] };
      return now;
    },
    toughnessAt,
    leftAt: (x, y, z) => toughnessAt(x, y, z) * (1 - hurtAt({ x, y, z })),
    damaged: () => [...hurt.values()].filter(({ x, y, z }) => SOLID[world.get(x, y, z)]).map((one) => ({ ...one, form: world.form(one.x, one.y, one.z) || undefined })),
    get warnings() { return [...warnings.values()].sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z); },
    get pieces() { return pieces; },
  };

  const tnt: Tnt = {
    light(cell) {
      if (lost || world.get(cell.x, cell.y, cell.z) !== BLOCK.tnt) return false;
      act({ do: 'light', at: [cell.x, cell.y, cell.z] });
      return true;
    },
    plant() {}, resume() {},
    canLight: (cell) => cell !== null && world.get(cell.x, cell.y, cell.z) === BLOCK.tnt,
    douse(eye, way, reach) {
      const hit = fuseAlong(embers, eye, way, reach);
      if (!hit) return null;
      tnt.snuff(hit.fuse);
      return { x: eye.x + way.x * hit.far, y: eye.y + way.y * hit.far, z: eye.z + way.z * hit.far };
    },
    snuff(fuse) {
      const ember = embers.find((one) => one === fuse);
      if (!ember || lost) return false;
      embers = embers.filter((one) => one !== ember);
      act({ do: 'snuff', fuse: ember.n });
      snuffed.set(ember.n, n);
      return true;
    },
    step(dt) {
      const close = 1 - Math.exp(-25 * dt);
      for (const ember of embers) {
        ember.was = { x: ember.x, y: ember.y, z: ember.z };
        ember.x += (ember.to.x - ember.x) * close;
        ember.y += (ember.to.y - ember.y) * close;
        ember.z += (ember.to.z - ember.z) * close;
        ember.left = Math.max(0, ember.left - dt);
        ember.lit += dt;
      }
      const now = blasts;
      blasts = [];
      return now;
    },
    get fuses() { return embers; },
    /** Every block that's different because of the server, whatever the reason. */
    loosened() {
      const now = redraw;
      redraw = [];
      return now;
    },
    unsettled: () => ({ lit: [], dropped: [] }),
  };

  return {
    collapses, tnt, friends,
    get time() { return time; },
    get lost() { return lost; },
    step(dt) {
      // Anything changed here that the server was never told about can't stay.
      if (open.size) { const keys = [...open.keys()]; open = new Map(); settle(keys); }
      if (!lost) time += dt;
      const late = waiting.length - STALE;
      waiting.splice(0).forEach((news, i, all) => {
        take(news, i < late);
        if (i < all.length - 1) return;
        const behind = news.time - time;
        time = Math.abs(behind) > 1 ? news.time : time + Math.max(-dt * DRIFT, Math.min(dt * DRIFT, behind));
      });
      walk(dt);
    },
    seen() {
      const now = { deeds, news: words };
      [deeds, words] = [[], []];
      return now;
    },
    did({ built, struck, took, put }) {
      const at = ({ x, y, z }: Cell): Spot => [x, y, z];
      if (put) act({ do: 'ready', at: at(put), kind: put.kind, biome: put.biome, way: put.way, size: put.size, over: put.over });
      else if (took) act({ do: 'take', at: at(took.cell), was: took.block | (took.form << 8) });
      else if (built) {
        const was = open.get(keyOf(built)) ?? 0;
        const now = valueAt(built);
        if (struck) act({ do: 'break', at: at(built), was });
        else act({ do: 'place', at: at(built), now });
      } else if (struck) act({ do: 'hit', at: at(struck.cell), was: struck.block | (struck.form << 8) });
    },
    tell({ x, y, z, crouched }, { yaw, pitch }, down) {
      turn++;
      if (lost || (!acts.length && turn % SEND_EVERY)) return;
      const me: Pose = [short(x), short(y), short(z), short(yaw), short(pitch), (crouched ? CROUCHED : 0) + (down ? DOWN : 0)];
      const same = JSON.stringify(me);
      if (!acts.length && same === said) return;
      said = same;
      line.say(JSON.stringify({ me, ...(acts.length && { acts }) }));
      acts = [];
    },
  };
}
