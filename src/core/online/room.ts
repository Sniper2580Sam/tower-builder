// One shared world, as its server runs it. It holds the real blocks and decides what breaks, falls and blows up, by the
// same rules as playing alone. Players say what they do, and every one of them is told the same results in the same order.
// Nothing here touches the page or Node, so it runs in either.
import { type Hands, hitsFor, PLACEABLE, shapesFor, standsBallista, canBreak, touchesPlayer } from '../../players/build';
import { isPlaced } from '../../players/hammer';
import { createPlayer, eyeOf, type Player, tallOf, type Tuning } from '../../players/player';
import { isSize, putDown, stillWrong } from '../../players/ready';
import { type Blast, createTnt, type Fuse } from '../../players/tnt';
import { BIOME_NAMES } from '../../world/biomes';
import { BLOCK } from '../../world/blocks';
import type { Cell, FallingBlock } from '../../world/collapse';
import { createCollapses, type Landing } from '../../world/falling';
import type { Land } from '../../world/generate';
import { READY } from '../../world/kit/ready';
import { SOLID } from '../../world/materials';
import { boxesAt, SHAPE, shapeOf } from '../../world/shapes';
import { World } from '../../world/world';
import { packChunk } from '../save';
import { type Act, CROUCHED, type Deed, DOWN, isPose, isSpot, isValue, MOST_PLAYERS, type News, type Pose, type Said, SEND_EVERY, short, type Spot, type Welcome } from './messages';

export interface Member {
  readonly who: number;
  /** Takes in what this player says. Nothing in it is trusted. */
  hear(said: Said): void;
  leave(): void;
}

export interface Room {
  /** Lets someone in, and sends them the world. Returns null if it's full. */
  join(name: string, send: (text: string) => void): Member | null;
  /** One step of the game. Nothing moves while nobody is here. */
  step(dt: number): void;
  /** The names of everyone here. */
  readonly names: readonly string[];
  readonly world: World;
}

/** How much further than their reach a player can touch, in blocks, because what the server knows of where they are is a moment old. */
const SLACK = 2.5;
/** How many things a player can do in a second, and how many at once after a pause. A ready-made building counts as several. */
const [OFTEN, BURST, WHOLE] = [60, 120, 15];
/**
 * How far someone can go in a second, and how far at once after a pause, in blocks along the ground. It's far more than
 * running, falling or being blown about needs. Making new land is the slowest thing the server does, so nobody can make it
 * do that all over the map at once.
 */
const [FAST, LEAP] = [30, 120];
/** How many hits on tough blocks can arrive at once, if a slow connection has held them up. */
const BLOWS = 8;
/** Land more than this many chunks from everyone is forgotten, and how often to look, in seconds. It's made again if it's needed. */
const [NEAR, TIDY] = [6, 15];

interface Person extends Member { name: string; send(text: string): void; pose: Pose; moved: boolean; ack: number; spare: number; leap: number; blows: number; /** Hits on blocks that haven't broken yet. */ hits: Map<string, { value: number; hits: number }> }

const keyOf = ({ x, y, z }: Cell) => `${x},${y},${z}`;
const cellOf = ([x, y, z]: Spot): Cell => ({ x, y, z });
const valueOf = ({ block, form }: { block: number; form?: number }) => block | ((form ?? 0) << 8);
/** Every value players can put down themselves. */
const PLACED = new Map(PLACEABLE.map((name, slot) => [BLOCK[name] as number, { name, shapes: new Set<number>(shapesFor(slot).map((shape: Hands['shape']) => SHAPE[shape])) }]));

export function createRoom({ land, seed, time = 0 }: { land: Land; seed: number; time?: number }, t: Tuning): Room {
  const world = new World(land);
  const collapses = createCollapses(world, t);
  const tnt = createTnt(world, collapses, t, () => false, seed);
  const people = new Map<number, Person>();
  /** Changed chunks, packed for the next person to join. */
  const packed = new Map<string, string>();
  let count = 0;
  let steps = 0;
  let untidy = TIDY;

  // What has happened since everyone was last told.
  let set: number[] = [];
  let warned: FallingBlock[] = [];
  let fell: FallingBlock[] = [];
  let landed: Landing[] = [];
  let broken: FallingBlock[] = [];
  let blasts: Blast[] = [];
  let deeds: Deed[] = [];
  let came: Person[] = [];
  let went: number[] = [];
  /** What everyone has been told about so far: blocks about to fall, damage, and whether any TNT is lit. */
  let doomed = new Set<string>();
  let damage = new Map<string, number>();
  let burning = false;
  const numbers = new WeakMap<Fuse, number>();
  let fuses = 0;
  const numberOf = (fuse: Fuse) => { let n = numbers.get(fuse); if (!n) numbers.set(fuse, (n = ++fuses)); return n; };

  world.onSet = (x, y, z, now) => { set.push(x, y, z, now); };

  const bodyOf = ({ pose: [x, y, z, , , how] }: Person): Player => ({ ...createPlayer({ x, y, z }), crouched: (how & CROUCHED) > 0, low: how & CROUCHED ? 1 : 0 });
  const standing = (person: Person) => { const body = bodyOf(person); return { x: body.x, y: body.y, z: body.z, wide: t.playerWidth, tall: tallOf(body, t) }; };
  const farFrom = (person: Person, { x, y, z }: Cell) => { const body = bodyOf(person); return Math.hypot(x + 0.5 - body.x, y + 0.5 - body.y - eyeOf(body, t), z + 0.5 - body.z); };
  const valueAt = ({ x, y, z }: Cell) => world.get(x, y, z) | (world.form(x, y, z) << 8);
  const isSomething = (value: number) => value !== BLOCK.air && value !== BLOCK.water;
  const deed = (who: number, did: Deed[1], { x, y, z }: Cell, value = 0, done = 1) => deeds.push([who, did, x, y, z, value, short(done)]);

  /** Does one thing a player asked for, or nothing if the rules don't allow it. Their own game puts it right once it hears what really happened. */
  function act(person: Person, act: Act): void {
    if (person.pose[5] & DOWN) return;
    if (act.do === 'snuff') {
      const fuse = tnt.fuses.find((one) => numberOf(one) === act.fuse);
      if (fuse && farFrom(person, fuse) <= t.reach + SLACK) tnt.snuff(fuse);
      return;
    }
    if (!isSpot(act.at)) return;
    const cell = cellOf(act.at);
    if (act.do === 'ready') {
      const kind = READY.find((one) => one === act.kind);
      const biome = BIOME_NAMES.find((one) => one === act.biome);
      if (!kind || !biome || ![0, 1, 2, 3].includes(act.way) || !isSize(kind, act.size, act.over) || farFrom(person, cell) > t.readyReach * 1.5) return;
      const spot = { ...cell, kind, biome, way: act.way, size: act.size, over: act.over, joined: null, closes: false, why: null };
      if (stillWrong(world, spot, standing(person), [...people.values()].filter((one) => one !== person).map(standing), () => false, t)) return;
      collapses.changed(putDown(world, spot));
      deed(person.who, 'ready', cell);
      return;
    }
    if (farFrom(person, cell) > t.reach + SLACK) return;
    const here = valueAt(cell);
    switch (act.do) {
      case 'hit': case 'break': {
        if (here !== act.was || !isSomething(here) || !canBreak(cell)) return;
        const key = keyOf(cell);
        const old = person.hits.get(key);
        const hits = (old?.value === here ? old.hits : 0) + 1;
        const hurt = collapses.toughnessAt(cell.x, cell.y, cell.z) ? 1 - collapses.leftAt(cell.x, cell.y, cell.z) / collapses.toughnessAt(cell.x, cell.y, cell.z) : 0;
        const needs = hitsFor(here & 255, here >> 8);
        // Tough blocks can only be hit so often, however fast somebody says they're clicking: see createBuilder.
        if (needs > 1) {
          if (person.blows < 1) return;
          person.blows--;
        }
        const done = needs === Infinity ? 0 : Math.min(1, hits / needs + hurt);
        // A player's own count can be a whisker ahead, because what they know of the damage is rounded.
        if (act.do === 'hit' || done < 1 - 0.002) {
          if (person.hits.size > 500) person.hits.clear();
          person.hits.set(key, { value: here, hits });
          deed(person.who, 'hit', cell, here, done);
          return;
        }
        person.hits.delete(key);
        world.set(cell.x, cell.y, cell.z, BLOCK.air);
        collapses.changed([cell]);
        deed(person.who, 'break', cell, here);
        return;
      }
      case 'take':
        if (here !== act.was || !canBreak(cell) || !isPlaced({ world }, cell)) return;
        world.set(cell.x, cell.y, cell.z, BLOCK.air);
        collapses.changed([cell]);
        deed(person.who, 'take', cell, here);
        return;
      case 'place': {
        if (!isValue(act.now)) return;
        const [block, form] = [act.now & 255, act.now >> 8];
        const kind = PLACED.get(block);
        if (!kind?.shapes.has(shapeOf(form))) return;
        // Something can only go where there's room, apart from the second half of a slab.
        if (SOLID[here & 255] && !((here & 255) === block && shapeOf(here >> 8) === SHAPE.slab && form === 0)) return;
        if (kind.name === 'ballista' && !standsBallista(world, cell)) return;
        // The player's own game knows better than this one where they are. This is for everyone else.
        for (const other of people.values()) if (other !== person && !(other.pose[5] & DOWN) && touchesPlayer(cell, bodyOf(other), t, boxesAt(world, cell.x, cell.y, cell.z, form))) return;
        if (!world.set(cell.x, cell.y, cell.z, block, form)) return;
        collapses.changed([cell]);
        deed(person.who, 'place', cell, act.now);
        return;
      }
      case 'mend': {
        if (!isPlaced({ world }, cell)) return;
        const left = collapses.mend(cell, t.hammerMends);
        if (left !== null) deed(person.who, 'mend', cell, here, left);
        return;
      }
      case 'light':
        tnt.light(cell);
    }
  }

  const flat = <T extends Cell>(list: readonly T[], more: (one: T) => number[]) => list.flatMap((one) => [one.x, one.y, one.z, ...more(one)]);
  const fuseRows = () => tnt.fuses.flatMap((fuse) => [numberOf(fuse), short(fuse.x), short(fuse.y), short(fuse.z), short(fuse.left), short(fuse.lit)]);

  /** Tells everyone what's new. */
  function tell(): void {
    const news: Omit<News, 'ack'> = { time: short(time) };
    if (set.length) news.set = set;
    if (warned.length || doomed.size) {
      const now = new Map(collapses.warnings.map((one) => [keyOf(one), one.left]));
      const falling = new Set(fell.map(keyOf));
      const calmed = [...doomed, ...warned.map(keyOf)].filter((key) => !now.has(key) && !falling.has(key));
      if (warned.length) news.warned = flat(warned, (one) => [valueOf(one), short(now.get(keyOf(one)) ?? 0)]);
      if (calmed.length) news.calmed = calmed.flatMap((key) => key.split(',').map(Number));
      doomed = new Set(now.keys());
    }
    if (fell.length) news.fell = flat(fell, (one) => [valueOf(one)]);
    if (landed.length) news.landed = flat(landed, (one) => [valueOf(one), short(one.force), one.from]);
    if (broken.length) news.broken = flat(broken, (one) => [valueOf(one)]);
    if (blasts.length) news.blasts = blasts.map(({ at, gone }) => ({ at: [at.x, at.y, at.z], gone: flat(gone, ({ block }) => [block]) }));
    const now = new Map(collapses.damaged().map((one) => [keyOf(one), Math.ceil(one.hurt * 1000) / 1000]));
    const hurt: number[] = [];
    for (const [key, share] of now) if (damage.get(key) !== share) hurt.push(...key.split(',').map(Number), share);
    for (const key of damage.keys()) if (!now.has(key)) hurt.push(...key.split(',').map(Number), 0);
    damage = now;
    if (hurt.length) news.hurt = hurt;
    if (tnt.fuses.length || burning) news.fuses = fuseRows();
    burning = tnt.fuses.length > 0;
    const moved = [...people.values()].filter((one) => one.moved);
    if (moved.length) news.poses = moved.map(({ who, pose }) => [who, ...pose]);
    for (const one of moved) one.moved = false;
    if (came.length) news.came = came.map(({ who, name }) => [who, name]);
    if (went.length) news.went = went;
    if (deeds.length) news.deeds = deeds;
    [set, warned, fell, landed, broken, blasts, deeds, came, went] = [[], [], [], [], [], [], [], [], []];
    const text = JSON.stringify(news).slice(1);
    for (const person of people.values()) person.send(`{"ack":${person.ack},${text}`);
  }
  function welcome(who: number): Welcome {
    for (const { cx, cz, changes } of world.takeEdits()) packed.set(`${cx},${cz}`, packChunk(changes));
    return {
      welcome: who, seed, time: short(time), chunks: Object.fromEntries(packed),
      warned: flat(collapses.warnings, (one) => [valueOf(one), short(one.left), one.warning]),
      pieces: flat(collapses.pieces, (one) => [valueOf(one), short(one.speed), one.from]),
      hurt: [...damage].flatMap(([key, share]) => [...key.split(',').map(Number), share]),
      fuses: fuseRows(),
      people: [...people.values()].map(({ who, name, pose }) => ({ who, name, pose })),
    };
  }

  return {
    world,
    get names() { return [...people.values()].map(({ name }) => name); },
    join(name, send) {
      if (people.size >= MOST_PLAYERS) return null;
      // Everyone else hears the latest first, so the world that's sent now and the news after it fit together exactly.
      tell();
      const who = ++count;
      const home = land.start();
      const person: Person = {
        who, name, send, pose: [home.x, home.y, home.z, 0, 0, 0], moved: true, ack: 0, spare: BURST, leap: LEAP, blows: BLOWS, hits: new Map(),
        hear(said) {
          if (!people.has(who)) return;
          if (isPose(said.me)) {
            const [x, , z] = said.me;
            const far = Math.hypot(x - person.pose[0], z - person.pose[2]);
            // Getting back up after losing all their health starts them off at home again.
            const back = Math.hypot(x - home.x, z - home.z) < 2;
            if (back || far <= person.leap) {
              if (!back) person.leap -= far;
              person.pose = [...said.me];
              person.moved = true;
            }
          }
          if (!Array.isArray(said.acts)) return;
          for (const one of said.acts) {
            if (!one || typeof one !== 'object' || !Number.isSafeInteger(one.n) || one.n <= person.ack) continue;
            person.ack = one.n;
            const costs = one.do === 'ready' ? WHOLE : 1;
            if (person.spare < costs) continue;
            person.spare -= costs;
            act(person, one);
          }
        },
        leave() {
          if (!people.delete(who)) return;
          came = came.filter((one) => one !== person);
          went.push(who);
        },
      };
      send(JSON.stringify(welcome(who)));
      people.set(who, person);
      came.push(person);
      return person;
    },
    step(dt) {
      if (!people.size) return;
      time += dt;
      steps++;
      for (const person of people.values()) {
        person.spare = Math.min(BURST, person.spare + OFTEN * dt);
        person.leap = Math.min(LEAP, person.leap + FAST * dt);
        person.blows = Math.min(BLOWS, person.blows + dt / t.digRepeat);
      }
      const happened = collapses.step(dt);
      warned.push(...happened.warned);
      fell.push(...happened.fell);
      landed.push(...happened.landed);
      broken.push(...happened.broken);
      blasts.push(...tnt.step(dt));
      tnt.loosened();
      if (steps % SEND_EVERY === 0) tell();
      if ((untidy -= dt) > 0) return;
      untidy = TIDY;
      world.keepNear([...people.values()].map(({ pose: [x, , z] }) => ({ x, z })), NEAR);
    },
  };
}
