import { describe, expect, it, vi } from 'vitest';
import tuning from '../src/data/tuning.json';
import { harm } from '../src/players/damage';
import { createFight } from '../src/players/fight';
import { type Body, healthy } from '../src/players/health';
import { BIOME_NAMES } from '../src/world/biomes';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { landAt, whyNot } from '../src/world/heartstone';
import { wildLand } from '../src/world/land';
import { createRaiders, type Raider, type RaidStep } from '../src/world/raiders';
import { formOf, SHAPE } from '../src/world/shapes';
import { findWays } from '../src/world/ways';
import { World } from '../src/world/world';

const { air, grass, rock, stone, wood, iron, glass, water, heartstone } = BLOCK;
const TOP = 30;
const DT = 1 / 60;
const HEART = { x: 0, y: TOP, z: 0 };

/** Flat grass with its surface at y 30. */
function field(): World {
  const cells = () => {
    const made = new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, CHUNK * CHUNK * (TOP - 1));
    return made.fill(grass, CHUNK * CHUNK * (TOP - 1), CHUNK * CHUNK * TOP);
  };
  return new World({ chunk: cells, start: () => ({ x: 0, y: TOP, z: 0 }) });
}
type Put = (x: number, y: number, z: number, block: number, form?: number) => void;
/** Everywhere between two squares round the Heartstone. */
const ring = (from: number, to: number, each: (x: number, z: number) => void) => {
  for (let x = -to; x <= to; x++) for (let z = -to; z <= to; z++) if (Math.max(Math.abs(x), Math.abs(z)) >= from) each(x, z);
};
const high = (put: Put, x: number, z: number, tall: number, block: number) => { for (let y = 0; y < tall; y++) put(x, y, z, block); };
const deep = (put: Put, x: number, z: number, far: number, block: number = air) => { for (let y = 1; y <= far; y++) put(x, -y, z, block); };

/** A raid on a base. Runs until the Heartstone has been hit this much, everyone is beaten, or time is up. */
function raid(world: World, { heart = HEART, many = 5, seconds = 120, until = 20, seed = 7, players = [] as Body[] } = {}) {
  for (let y = 0; y < 3; y++) world.set(heart.x, heart.y + y, heart.z, heartstone);
  const collapses = createCollapses(world, tuning);
  let hits = 0;
  let state = seed;
  const raiders = createRaiders({ world, toughness: collapses.toughnessAt, strike: collapses.strike, hitHeart: (by) => { hits += by; } }, tuning, () => (state = (state * 16807) % 2147483647) / 2147483647);
  raiders.send(many);
  const broken: number[] = [];
  const steps: RaidStep[] = [];
  let time = 0;
  const step = () => {
    // New every step, apart from their health, as in the game.
    const happened = raiders.step(DT, heart, players.map((one) => ({ ...one })));
    steps.push(happened);
    const { fell, broken: smashed } = collapses.step(DT);
    broken.push(...smashed.map(({ block }) => block));
    if (fell.length || smashed.length) raiders.changed([...fell, ...smashed]);
    time += DT;
    return happened;
  };
  return { world, raiders, collapses, steps, broken, step, hits: () => hits, time: () => time, run() { while (time < seconds && hits < until && raiders.about) step(); return hits; } };
}

// These play out whole raids, so they take a few seconds on a slow machine.
vi.setConfig({ testTimeout: 30_000 });

describe('getting to the Heartstone', () => {
  const bases: Record<string, (put: Put) => void> = {
    'an open field': () => {},
    'a stone wall two blocks thick': (put) => ring(6, 7, (x, z) => high(put, x, z, 5, stone)),
    'an iron wall': (put) => ring(6, 6, (x, z) => high(put, x, z, 5, iron)),
    'a dry moat': (put) => ring(5, 8, (x, z) => deep(put, x, z, 5)),
    'a moat deep enough to hurt': (put) => ring(5, 8, (x, z) => deep(put, x, z, 14)),
    'a moat full of water': (put) => ring(5, 9, (x, z) => { deep(put, x, z, 5, water); put(x, -1, z, air); }),
    'a moat with walls inside it': (put) => { ring(8, 11, (x, z) => deep(put, x, z, 4)); ring(5, 6, (x, z) => high(put, x, z, 5, stone)); },
    'the ground it stands on dug into a pillar': (put) => ring(4, 13, (x, z) => deep(put, x, z, 9)),
    'solid stone all round it': (put) => { ring(1, 4, (x, z) => high(put, x, z, 7, stone)); high((x, y, z, b) => put(x, y + 3, z, b), 0, 0, 4, stone); },
    'a wooden house with a door': (put) => { ring(5, 5, (x, z) => high(put, x, z, 5, wood)); put(0, 0, 5, air); put(0, 1, 5, air); ring(2, 5, (x, z) => put(x, 5, z, wood)); },
    'a low ceiling they have to break through': (put) => ring(2, 14, (x, z) => { put(x, 1, z, wood); if (x % 3 === 0 && z % 3 === 0) put(x, 0, z, wood); }),
    'a fence, slabs and glass': (put) => { ring(9, 9, (x, z) => put(x, 0, z, wood, formOf(SHAPE.fence))); ring(6, 7, (x, z) => put(x, 0, z, stone, formOf(SHAPE.slab))); ring(4, 4, (x, z) => high(put, x, z, 3, glass)); },
    'a path of slabs round a wall': (put) => { ring(5, 5, (x, z) => high(put, x, z, 3, stone)); ring(6, 6, (x, z) => put(x, 0, z, stone, formOf(SHAPE.slab))); },
    'a house on a stone floor with a slab path': (put) => { ring(1, 6, (x, z) => put(x, 0, z, stone)); ring(7, 8, (x, z) => put(x, 0, z, stone, formOf(SHAPE.slab))); ring(6, 6, (x, z) => high((a, y, b, block) => put(a, y + 1, b, block), x, z, 2, stone)); },
    "a wall right at the water's edge": (put) => { ring(8, 12, (x, z) => deep(put, x, z, 5, water)); ring(6, 7, (x, z) => high(put, x, z, 4, stone)); },
    'holes everywhere': (put) => ring(4, 16, (x, z) => { if ((x + z) % 2 === 0) deep(put, x, z, 6); }),
  };
  it.each(Object.keys(bases))('gets past %s', (name) => {
    const world = field();
    bases[name]!((x, y, z, block, form = 0) => { if (x || z || y < 0 || y > 2) world.set(x, TOP + y, z, block, form); });
    const one = raid(world, { seconds: name === 'holes everywhere' || name === 'an iron wall' ? 160 : 90 });
    expect(one.run()).toBeGreaterThanOrEqual(20);
    expect(one.steps.flatMap(({ beaten }) => beaten)).toEqual([]);
  });
  it.each(BIOME_NAMES)('gets there over the real land in the %s, every one of them', (biome) => {
    const land = wildLand(4);
    const world = new World(land);
    const start = land.start(biome);
    let heart = null as { x: number; y: number; z: number } | null;
    for (let i = 0; i < 200 && !heart; i++) {
      const [x, z] = [Math.floor(start.x) + ((i * 37) % 90) - 45, Math.floor(start.z) + ((i * 53) % 90) - 45];
      const y = landAt(world, x, z);
      if (y !== null && !whyNot(world, { x, y, z }, tuning.heartRoom, tuning.heartGround)) heart = { x, y, z };
    }
    const one = raid(world, { heart: heart!, until: Infinity, seconds: 45 });
    one.run();
    for (const { x, z } of one.raiders.raiders) expect(Math.hypot(x - heart!.x, z - heart!.z)).toBeLessThan(4);
    expect(one.raiders.raiders).toHaveLength(5);
  });
  it('never digs the land, cuts down trees or breaks more than it needs to', () => {
    const world = field();
    ring(6, 7, (x, z) => { for (let y = 0; y < 5; y++) world.set(x, TOP + y, z, stone); });
    const one = raid(world);
    one.run();
    expect(new Set(one.broken)).toEqual(new Set([stone]));
    expect(one.broken.length).toBeLessThanOrEqual(6);
  });
  it('takes the quick way: round a short wall, and through a long one', () => {
    const through = (long: number) => {
      const world = field();
      for (let x = -long; x <= long; x++) for (let y = 0; y < 4; y++) world.set(x, TOP + y, 8, wood);
      const ways = findWays(world, HEART, 48, tuning, createCollapses(world, tuning).toughnessAt);
      while (!ways.work(5000));
      let at: { x: number; y: number; z: number } | null = { x: 0, y: TOP, z: 20 };
      for (let i = 0; i < 200 && at; i++) {
        if (at.z === 8) return Math.abs(at.x) <= long;
        at = ways.next(at.x, at.y, at.z);
      }
      return null;
    };
    expect([through(3), through(40)]).toEqual([false, true]);
  });
  it('turns up in the open, well away, and comes from different sides', () => {
    const sides = new Set<string>();
    for (const seed of [11111111, 222222222, 333333333, 1444444444, 555555555]) {
      const one = raid(field(), { seed });
      while (!one.raiders.raiders.length) one.step();
      for (const { x, z } of one.raiders.raiders) expect(Math.hypot(x, z)).toBeGreaterThan(20);
      const { x, z } = one.raiders.raiders[0]!;
      sides.add(`${Math.sign(Math.round(x / 15))},${Math.sign(Math.round(z / 15))}`);
    }
    expect(sides.size).toBeGreaterThan(2);
  });
  it("doesn't turn up right in front of anyone", () => {
    for (const seed of [11111111, 222222222, 333333333]) {
      const someone: Body = { x: 30, y: TOP, z: 0, wide: tuning.playerWidth, tall: tuning.playerHeight, health: healthy(20) };
      const one = raid(field(), { seed, players: [someone] });
      while (!one.raiders.raiders.length) one.step();
      for (const { x, z } of one.raiders.raiders) expect(Math.hypot(x - someone.x, z - someone.z)).toBeGreaterThan(18);
    }
  });
  it('finds a new way when its own is blocked', () => {
    const world = field();
    const one = raid(world, { many: 1 });
    while (!one.raiders.raiders.length) one.step();
    ring(3, 3, (x, z) => { for (let y = 0; y < 3; y++) world.set(x, TOP + y, z, wood); });
    one.raiders.changed([{ x: 3, y: TOP, z: 0 }]);
    expect(one.run()).toBeGreaterThanOrEqual(20);
    expect(one.broken).toContain(wood);
  });
});

describe('fighting', () => {
  const someone = (x: number, z: number): Body => ({ x, y: TOP, z, wide: tuning.playerWidth, tall: tuning.playerHeight, health: healthy(tuning.health) });
  /** One raider, already on the map, this far from the Heartstone. */
  const alone = (players: Body[], x = 20, z = 0.5): { one: ReturnType<typeof raid>; raider: Raider } => {
    const one = raid(field(), { many: 0, players });
    return { one, raider: one.raiders.add({ x, y: TOP, z }) };
  };
  it('always pulls back for half a second before a swing lands', () => {
    const player = someone(18.6, 0.5);
    const { one, raider } = alone([player]);
    let pulled = -1;
    for (let i = 0; i < 600 && player.health.now === tuning.health; i++) {
      if (one.step().grunts.length) pulled = i;
      if (raider.swing === null) expect(player.health.now).toBe(tuning.health);
    }
    expect(player.health.now).toBe(tuning.health - tuning.raiderHurts);
    expect(player.health.from).toBe('raider');
    expect(raider.swing).toBeGreaterThanOrEqual(tuning.raiderSwing);
    expect(pulled).toBeGreaterThanOrEqual(0);
  });
  it('misses anyone who steps back in time', () => {
    const player = someone(18.6, 0.5);
    const { one } = alone([player]);
    while (!one.step().grunts.length);
    player.x -= 2.5;
    for (let i = 0; i < 40; i++) one.step();
    expect(player.health.now).toBe(tuning.health);
  });
  it('misses if something is put in the way in time', () => {
    const player = someone(18.4, 0.5);
    const { one } = alone([player]);
    while (!one.step().grunts.length);
    for (let y = 0; y < 2; y++) one.world.set(19, TOP + y, 0, stone);
    for (let i = 0; i < 40; i++) one.step();
    expect(player.health.now).toBe(tuning.health);
  });
  it('goes for people standing a little higher or lower too', () => {
    for (const [height, block, form] of [[1, grass, 0], [0.5, stone, formOf(SHAPE.slab)], [-1, air, 0]] as const) {
      const world = field();
      for (let x = 15; x < 19; x++) for (let z = 3; z < 8; z++) world.set(x, TOP + Math.min(0, height), z, block, form);
      const player = { ...someone(17, 5), y: TOP + height };
      const one = raid(world, { many: 0, players: [player] });
      one.raiders.add({ x: 20, y: TOP, z: 0.5 });
      for (let i = 0; i < 400 && player.health.now === tuning.health; i++) one.step();
      expect(player.health.now, `at ${height}`).toBeLessThan(tuning.health);
    }
  });
  it('leaves most of them to get on with it: only two go for any one person', () => {
    const player = someone(12, 0.5);
    const one = raid(field(), { many: 0, players: [player] });
    for (let i = 0; i < 5; i++) one.raiders.add({ x: 18, y: TOP, z: i * 1.2 - 2 });
    let most = 0;
    for (let i = 0; i < 500; i++) {
      one.step();
      most = Math.max(most, one.raiders.raiders.filter((raider) => raider.swing !== null && Math.hypot(raider.x - player.x, raider.z - player.z) < 3).length);
    }
    expect(most).toBe(2);
    expect(one.raiders.raiders.filter((raider) => Math.hypot(raider.x, raider.z) < 3)).toHaveLength(3);
  });
  it('goes for someone close by, but not through a wall', () => {
    const near = alone([someone(20, 6)]);
    for (let i = 0; i < 60; i++) near.one.step();
    expect(near.raider.z).toBeGreaterThan(2);
    const walled = alone([someone(20, 6)]);
    const world = field();
    for (let x = 10; x < 30; x++) for (let y = 0; y < 3; y++) world.set(x, TOP + y, 3, stone);
    const one = raid(world, { many: 0, players: [someone(20, 6)] });
    const raider = one.raiders.add({ x: 20, y: TOP, z: 0.5 });
    for (let i = 0; i < 60; i++) one.step();
    expect(raider.z).toBeLessThan(1);
    expect(walled.raider.z).toBe(0.5);
  });
  it('turn up in a mix of leather, padding and mail', () => {
    const one = raid(field(), { many: 5 });
    for (let i = 0; i < 600 && !one.raiders.raiders.length; i++) one.step();
    expect(one.raiders.raiders.map(({ wears }) => wears)).toEqual(['leather', 'padding', 'mail', 'leather', 'padding']);
  });
  it('can be beaten with a sword, falls down and is gone a few seconds later', () => {
    const { one, raider } = alone([]);
    const fight = createFight(() => false, one.raiders.raiders, tuning);
    one.step();
    let swings = 0;
    for (let i = 0; i < 400 && raider.health.now > 0; i++) {
      if (fight.step({ x: raider.x + 2, y: raider.y + 1.5, z: raider.z, yaw: Math.PI / 2, pitch: 0 }, 'sword', { clicked: true, held: true }, DT).swung) swings++;
      one.step();
    }
    // This one wears mail, which the sword is worst against.
    expect(swings).toBe(Math.ceil(tuning.raiderHealth / harm(tuning.swordHurt, 'cutting', 'mail', tuning)));
    expect(swings).toBeLessThanOrEqual(4);
    expect(one.raiders.about).toBe(false);
    for (let i = 0; i < 240; i++) one.step();
    expect(one.raiders.raiders).toHaveLength(0);
  });
  it('lets go and falls if hit while climbing', () => {
    const world = field();
    ring(5, 8, (x, z) => { for (let y = 1; y <= 9; y++) world.set(x, TOP - y, z, air); });
    const one = raid(world, { many: 1 });
    const climbing = () => one.raiders.raiders.find((raider) => raider.climbing && raider.y > TOP - 4 && Math.hypot(raider.x, raider.z) < 7.5);
    while (!climbing() && one.time() < 90) one.step();
    const raider = climbing()!;
    raider.health.now -= 1;
    for (let i = 0; i < 90; i++) one.step();
    expect(raider.y).toBeLessThan(TOP - 7);
  });
  it('gives up and leaves if there is no way at all', () => {
    const world = field();
    // A pit too deep to climb out of.
    for (let y = TOP - 28; y < TOP; y++) world.set(20, y, 0, air);
    const one = raid(world, { many: 0 });
    one.raiders.add({ x: 20.5, y: TOP - 28, z: 0.5 });
    for (let i = 0; i < 20 / DT; i++) one.step();
    expect(one.raiders.about).toBe(true);
    for (let i = 0; i < 30 / DT; i++) one.step();
    expect([one.raiders.about, one.raiders.raiders.length]).toEqual([false, 0]);
  });
  it('leaves once the Heartstone has broken', () => {
    const { one, raider } = alone([], 2);
    one.raiders.leave();
    expect(one.raiders.about).toBe(false);
    for (let i = 0; i < 120; i++) one.step();
    expect(Math.hypot(raider.x, raider.z)).toBeGreaterThan(5);
    for (let i = 0; i < 600; i++) one.step();
    expect(one.raiders.raiders).toHaveLength(0);
  });
});

describe('breaking blocks', () => {
  // Five raiders against a wall one block thick, from the first blow to the Heartstone. Ben found 3 seconds for wood and 9 for iron far too quick.
  it.each([['wood', wood, 5, 15], ['stone', stone, 15, 35], ['iron', iron, 50, 110]] as const)('takes five of them a while to get through %s', (_, block, least, most) => {
    const world = field();
    ring(6, 6, (x, z) => high((a, y, b, one) => world.set(a, TOP + y, b, one), x, z, 4, block));
    const one = raid(world, { seconds: 200, until: 2 });
    while (!one.step().blows.length);
    const began = one.time();
    one.run();
    expect(one.time() - began).toBeGreaterThan(least);
    expect(one.time() - began).toBeLessThan(most);
  });
  it('takes as many hits as the block is tough, and shows the damage on the way', () => {
    const world = field();
    world.set(0, TOP, 0, stone);
    const collapses = createCollapses(world, tuning);
    expect(collapses.toughnessAt(0, TOP, 0)).toBe(18);
    collapses.strike({ x: 0, y: TOP, z: 0 }, 6);
    expect(collapses.step(DT).broken).toEqual([]);
    expect(collapses.damaged()).toEqual([expect.objectContaining({ x: 0, y: TOP, z: 0, hurt: expect.closeTo(1 / 3) as number })]);
    collapses.strike({ x: 0, y: TOP, z: 0 }, 12);
    expect(world.get(0, TOP, 0)).toBe(air);
    expect(collapses.step(DT).broken).toEqual([expect.objectContaining({ x: 0, y: TOP, z: 0, block: stone })]);
    expect(collapses.step(DT).broken).toEqual([]);
  });
  it('brings down whatever was standing on it', () => {
    const world = field();
    for (let y = 0; y < 4; y++) world.set(0, TOP + y, 0, stone);
    const collapses = createCollapses(world, tuning);
    collapses.strike({ x: 0, y: TOP, z: 0 }, 99);
    let fell = 0;
    for (let i = 0; i < 120; i++) fell += collapses.step(DT).fell.length;
    expect(fell).toBe(3);
  });
  it('does nothing to land', () => {
    const world = field();
    const collapses = createCollapses(world, tuning);
    collapses.strike({ x: 0, y: TOP - 1, z: 0 }, 1000);
    expect([world.get(0, TOP - 1, 0), collapses.toughnessAt(0, TOP - 1, 0)]).toEqual([grass, 0]);
  });
});

describe('being knocked back', () => {
  /** One raider on flat ground, or on top of a wall along x = 0, and how far it's been thrown a second later. */
  const knock = (tall: number) => {
    const world = field();
    for (let z = -20; z <= 20; z++) for (let y = 0; y < tall; y++) world.set(0, TOP + y, z, stone);
    const one = raid(world, { heart: { x: 0, y: TOP, z: 25 }, many: 0 });
    one.step();
    const raider = one.raiders.add({ x: 0.5, y: TOP + tall, z: 0.5 }, 'mail');
    for (let i = 0; i < 20; i++) one.step();
    const before = { x: raider.x, y: raider.y, now: raider.health.now };
    one.raiders.knocked(raider, { x: tuning.maulPush, y: tuning.maulLift, z: 0 });
    let far = 0;
    for (let i = 0; i < 80; i++) { one.step(); far = Math.max(far, raider.x - before.x); }
    return { raider, far, before, one };
  };
  it('throws a raider a couple of blocks, and then it comes back', () => {
    const { raider, far, before, one } = knock(0);
    expect(far).toBeGreaterThan(1.5);
    expect(far).toBeLessThan(5);
    expect(raider.health.now).toBe(before.now);
    const at = raider.z;
    for (let i = 0; i < 60; i++) one.step();
    expect(raider.z).toBeGreaterThan(at + 1);
  });
  it('throws one that was running in just as far, back the way it came', () => {
    const one = raid(field(), { heart: { x: 0, y: TOP, z: 25 }, many: 0 });
    one.step();
    const raider = one.raiders.add({ x: 0.5, y: TOP, z: 0.5 }, 'mail');
    while (raider.z < 4 && one.time() < 20) one.step();
    const from = raider.z;
    one.step();
    expect(raider.z - from).toBeGreaterThan(0.02);
    const before = raider.z;
    one.raiders.knocked(raider, { x: 0, y: tuning.maulLift, z: -tuning.maulPush });
    let far = 0;
    for (let i = 0; i < 80; i++) { one.step(); far = Math.max(far, before - raider.z); }
    expect(far).toBeGreaterThan(1.8);
    expect(far).toBeLessThan(2.4);
  });
  it('sends one off a wall, and the fall hurts', () => {
    const { raider, before } = knock(9);
    expect(raider.y).toBeLessThan(before.y - 8);
    expect(raider.health.now).toBeLessThan(before.now);
  });
  it('makes it start its swing again, and leaves everyone else alone', () => {
    const world = field();
    const one = raid(world, { many: 2, until: Infinity });
    while (!one.raiders.raiders.some(({ swing }) => swing !== null) && one.time() < 60) one.step();
    const raider = one.raiders.raiders.find(({ swing }) => swing !== null)!;
    const other = one.raiders.raiders.find((each) => each !== raider)!;
    const { x, z } = other;
    one.raiders.knocked(raider, { x: tuning.maulPush, y: tuning.maulLift, z: 0 });
    expect(raider.swing).toBeNull();
    expect([other.x, other.z]).toEqual([x, z]);
    one.raiders.knocked({ x: 0, y: 0, z: 0, wide: 1, tall: 1, health: healthy(1) }, { x: 5, y: 5, z: 0 });
  });
});
