import { describe, expect, it } from 'vitest';
import { BadSave, fromFile, fromStore, nameFor, newWorld, packChunk, type Save, SAVE_VERSION, seedFrom, toFile, unpackChunk } from '../src/core/save';
import { createSaver, restoreInto, type Running } from '../src/core/saver';
import { type Store, storeName } from '../src/core/store';
import { freeName, statusOf } from '../src/core/worlds';
import tuning from '../src/data/tuning.json';
import { createBreath } from '../src/players/breath';
import { createFalls, createLife, hurt } from '../src/players/health';
import { createPlayer } from '../src/players/player';
import { createTnt } from '../src/players/tnt';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HALF, HEIGHT } from '../src/world/generate';
import { createHeartstone } from '../src/world/heartstone';
import { LAND_VERSION, wildLand } from '../src/world/land';
import { randomFrom } from '../src/world/noise';
import { createRaiders } from '../src/world/raiders';
import { SHAPE } from '../src/world/shapes';
import { World } from '../src/world/world';

const oldFiles = import.meta.glob<string>('./saves/*.json', { query: '?raw', import: 'default', eager: true });
const blocks = Object.values(BLOCK);
const still = { loose: [], air: [], lit: [], dropped: [], hurt: [] };
const place = { x: 1.5, y: 40, z: -2.5, yaw: 1.2, pitch: -0.3, slot: 4 };

/** Builds and digs all over a world, including at its very edges. */
function messAbout(world: World, seed: number): [number, number, number][] {
  const random = randomFrom(seed);
  const spots: [number, number, number][] = [[-HALF, 0, -HALF], [HALF - 1, HEIGHT - 1, HALF - 1], [0, 0, 0], [-1, 60, -1]];
  for (let i = 0; i < 3000; i++) spots.push([Math.floor((random() - 0.5) * 90), Math.floor(random() * HEIGHT), Math.floor((random() - 0.5) * 90)]);
  for (const [x, y, z] of spots) world.set(x, y, z, blocks[Math.floor(random() * blocks.length)]!);
  return spots;
}
const running = (world: World): Running => ({ player: () => place, heartstone: () => null, time: () => 1234.5, edits: () => world.takeEdits(), rest: () => ({ unsettled: still, heart: null, condition: null, motion: null, raid: null, siege: null, shapes: [] }) });

describe('a saved world', () => {
  it.each([1, 77])('comes back exactly the same through a file (seed %i)', (seed) => {
    const world = new World(wildLand(seed));
    const spots = messAbout(world, seed);
    const saver = createSaver(newWorld(seed), running(world), null, null, () => {});
    const file = toFile(saver.snapshot());
    const back = fromFile(file);
    const copy = new World(wildLand(back.seed));
    expect(restoreInto(copy, back)).toEqual(place);
    for (const [x, y, z] of spots) expect(copy.get(x, y, z)).toBe(world.get(x, y, z));
    for (let cx = -3; cx < 3; cx++) for (let cz = -3; cz < 3; cz++) expect(copy.chunk(cx, cz)).toEqual(world.chunk(cx, cz));
    // Saving the copy gives the same file again.
    expect(toFile({ ...createSaver(back, running(copy), null, null, () => {}).snapshot(), saved: back.saved })).toBe(file);
  });
  it('stays small', () => {
    const world = new World(wildLand(1));
    for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) for (let y = 60; y < 70; y++) world.set(x, y, z, BLOCK.stone);
    const file = toFile(createSaver(newWorld(1), running(world), null, null, () => {}).snapshot());
    // 16,000 blocks.
    expect(file.length).toBeLessThan(50_000);
  });
  it('packs any changes in any order, including none', () => {
    const last = CHUNK * CHUNK * HEIGHT - 1;
    for (const changes of [[], [[0, 0]], [[last, 49]], [[last, 5], [0, 4], [129, 0], [128, 3], [20000, 1]]] as [number, number][][]) {
      expect(unpackChunk(packChunk(changes))).toEqual([...changes].sort((a, b) => a[0] - b[0]));
    }
  });
  it('carries on with a collapse, lit TNT and damage', () => {
    const empty = () => new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK), start: () => ({ x: 0, y: 1, z: 0 }) });
    const world = empty();
    for (let y = 1; y < 5; y++) world.set(0, y, 0, BLOCK.stone);
    world.set(9, 1, 9, BLOCK.tnt);
    world.set(20, 1, 20, BLOCK.stone);
    const collapses = createCollapses(world, tuning);
    const tnt = createTnt(world, collapses, tuning);
    tnt.light({ x: 9, y: 1, z: 9 });
    collapses.step(1);
    tnt.step(1);
    collapses.resume({ loose: [], air: [], hurt: [{ x: 20, y: 1, z: 20, force: 1 }] });
    world.set(0, 1, 0, BLOCK.air);
    collapses.changed([{ x: 0, y: 1, z: 0 }]);
    const save: Save = { ...newWorld(1), unsettled: { ...collapses.unsettled(), ...tnt.unsettled() }, chunks: new Map(world.takeEdits().map(({ cx, cz, changes }) => [`${cx},${cz}`, packChunk(changes)])) };
    expect(save.unsettled.loose).toHaveLength(3);

    const back = fromFile(toFile(save));
    const copy = empty();
    restoreInto(copy, back);
    const falling = createCollapses(copy, tuning);
    const fuses = createTnt(copy, falling, tuning);
    falling.resume(back.unsettled);
    fuses.resume(back.unsettled);
    expect(falling.damaged()).toHaveLength(1);
    expect(fuses.fuses[0]!.left).toBeCloseTo(tuning.tntFuse - 1);
    let blasts = 0;
    for (let t = 0; t < 4; t += 0.05) blasts += (falling.step(0.05), fuses.step(0.05)).length;
    expect(blasts).toBe(1);
    expect([2, 3, 4].map((y) => copy.get(0, y, 0))).toEqual([BLOCK.air, BLOCK.air, BLOCK.air]);
  });
  it('carries on with blocks and lit TNT that were in the air', () => {
    const empty = () => new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK), start: () => ({ x: 0, y: 1, z: 0 }) });
    const play = (world: World, from = newWorld(1).unsettled) => {
      const collapses = createCollapses(world, tuning);
      const tnt = createTnt(world, collapses, tuning);
      collapses.resume(from);
      tnt.resume(from);
      return { collapses, tnt, step: () => { const happened = collapses.step(0.05); return { ...happened, blasts: tnt.step(0.05) }; } };
    };
    const world = empty();
    for (let y = 1; y < 20; y++) world.set(0, y, 0, BLOCK.stone);
    world.set(0, 20, 0, BLOCK.tnt);
    const first = play(world);
    for (let y = 1; y < 15; y++) world.set(0, y, 0, BLOCK.air);
    first.tnt.light({ x: 0, y: 20, z: 0 });
    first.collapses.changed([{ x: 0, y: 14, z: 0 }], 0);
    for (let i = 0; i < 6; i++) expect(first.step().landed).toHaveLength(0);
    const save: Save = { ...newWorld(1), unsettled: { ...first.collapses.unsettled(), ...first.tnt.unsettled() }, chunks: new Map(world.takeEdits().map(({ cx, cz, changes }) => [`${cx},${cz}`, packChunk(changes)])) };
    expect([save.unsettled.air.length, save.unsettled.lit.length]).toEqual([5, 1]);
    const back = fromFile(toFile(save));
    const copy = empty();
    restoreInto(copy, back);
    const second = play(copy, back.unsettled);
    for (let i = 0; i < 60; i++) {
      const [a, b] = [first.step(), second.step()];
      expect(b).toEqual(a);
    }
    expect(copy.get(0, 0, 0)).toBe(world.get(0, 0, 0));
  });
  it('turns down files it can\'t use, and says why', () => {
    const good = JSON.parse(toFile({ ...newWorld(5), player: place, chunks: new Map([['0,0', packChunk([[3, 4]])]]) })) as Record<string, unknown>;
    const open = (change: Record<string, unknown>) => () => fromFile(JSON.stringify({ ...good, ...change }));
    expect(open({})().player).toEqual(place);
    for (const text of ['', 'hello', '[]', 'null', '{}', '3']) expect(() => fromFile(text)).toThrow(BadSave);
    expect(open({ version: SAVE_VERSION + 1 })).toThrow(/newer/);
    for (const bad of [{ seed: 'x' }, { seed: 1.5 }, { chunks: null }, { chunks: { '0,0': 5 } }, { chunks: { '900,0': '' } }, { chunks: { 'a,b': '' } }, { chunks: { '002,11': '' } }, { chunks: { '-0,0': '' } }, { chunks: { '0,0': '!!' } }, { chunks: { '0,0': btoa('\xff\xff\xff\x7f\x01') } }, { chunks: { '0,0': btoa('\x01') } }]) expect(open(bad)).toThrow(BadSave);
    // A block from a newer game.
    expect(open({ chunks: { '0,0': btoa('\x01\xfa\x01') } })).toThrow(/newer/);
    // Nonsense in the parts that don't matter is put right instead.
    const odd = open({ player: { x: 1e9 }, unsettled: { loose: [{ x: 0.5, y: 1, z: 2 }, 'x'], lit: 4 }, name: '', saved: 'yesterday', made: 7 })();
    expect([odd.player, odd.unsettled, odd.name]).toEqual([null, still, nameFor(5)]);
    const spot = { x: 1, y: 2, z: 3 };
    const worse = open({ player: { ...place, x: HALF - 0.25 }, unsettled: { hurt: [{ ...spot, force: -4 }], dropped: [7], air: [{ ...spot, block: 1 }, { ...spot, block: 999, speed: 1, from: 9 }, { ...spot, block: 5, speed: -1, from: 9 }] } })();
    expect([worse.player, worse.unsettled]).toEqual([null, still]);
  });
  it('still opens worlds that an older version kept in the browser', () => {
    // As the first build wrote them: no version, and nothing about falling blocks.
    const { version: _, ...about } = JSON.parse(oldFiles['./saves/v1.json']!) as Record<string, unknown>;
    const { chunks, ...rest } = about;
    const old = fromStore({ ...rest, unsettled: { loose: [], lit: [], hurt: [] } }, new Map(Object.entries(chunks as Record<string, string>)));
    expect([old.name, old.seed, old.unsettled]).toEqual(['Ravenholt', 1234, still]);
    createCollapses(new World(wildLand(1)), tuning).resume(old.unsettled);
    expect(() => fromStore({ ...rest, version: SAVE_VERSION + 1 }, new Map())).toThrow(/newer/);
    expect(() => fromStore({}, new Map())).toThrow(BadSave);
  });
  it('keeps the time of day, and ignores one that makes no sense', () => {
    const again = (time: unknown) => fromFile(JSON.stringify({ ...JSON.parse(toFile(newWorld(5))) as object, time })).time;
    expect([again(0), again(1100.25)]).toEqual([0, 1100.25]);
    for (const bad of [-1, 1e300, 'night', null, undefined]) expect(again(bad)).toBeNull();
  });
  it('copes with a file that has far too much going on', () => {
    const air = Array.from({ length: 200_000 }, () => ({ x: 1, y: 50, z: 1, block: 5, speed: 0, from: 50 }));
    const { unsettled } = fromFile(toFile({ ...newWorld(5), unsettled: { ...still, air } }));
    const collapses = createCollapses(new World(wildLand(5)), tuning);
    collapses.resume(unsettled);
    expect(collapses.pieces.length).toBe(50_000);
  });
  // Files people have downloaded have to open for ever. Never change these: add one for each new version.
  it.each([1, 2, 3, 4])('still opens version %i', (version) => {
    const old = fromFile(oldFiles[`./saves/v${version}.json`]!);
    const world = new World(wildLand(old.seed));
    restoreInto(world, old);
    expect([old.name, old.seed, old.player?.slot, old.time]).toEqual(['Ravenholt', 1234, 2, version === 1 ? null : 950.5]);
    expect([world.get(3, 90, -4), world.get(4, 90, -4), world.get(-200, 80, 999)]).toEqual([BLOCK.stone, BLOCK.wood, BLOCK.tnt]);
    expect([old.heart, old.condition, old.raid, old.shapes]).toEqual(version < 3 ? [null, null, null, []]
      : [{ health: 120, calm: 3.5 }, { health: 0, calm: 6, down: 4.25, air: 0.25, safe: 0 }, { coming: 0, raiders: [{ x: 9.5, y: 91, z: 5.5, yaw: 1.5, health: 15, wears: 'leather', up: { x: 9.5, y: 93, z: 4.5 } }, ...(version < 4 ? [] : [{ x: 12.5, y: 91, z: 5.5, yaw: 0, health: 20, wears: 'padding', up: null, tnt: 2 }])] }, [[BLOCK.wood, SHAPE.stairs], [BLOCK.glass, SHAPE.pane]]]);
    expect(old.siege).toEqual(version < 4 ? null : { wave: 1, wait: 12.5, since: 40, time: 75.5, beaten: 3, lost: 17, side: 'east', muster: { x: 30, y: 80, z: -4 } });
    expect(old.unsettled.lit).toHaveLength(version < 4 ? 1 : 2);
  });
  it('carries on a fall', () => {
    const { motion } = fromFile(oldFiles['./saves/v3.json']!);
    expect(motion).toEqual({ vx: 1, vy: -12.5, vz: 0, top: 99, crouched: false });
    const land = (falls: ReturnType<typeof createFalls>) => falls.step({ ...createPlayer({ x: 0, y: 70, z: 0 }), onGround: true }, false);
    expect(land(createFalls(tuning, motion!.top))).toBe((29 - tuning.fallFrom + 1) * tuning.fallHurt);
    expect(land(createFalls(tuning))).toBe(0);
    for (const odd of [7, { vx: 1 }, { vx: 0, vy: -1e9, vz: 0, top: 50 }, { vx: 0, vy: 0, vz: 0, top: 1e9 }]) {
      expect(fromFile(JSON.stringify({ ...JSON.parse(toFile(newWorld(5))) as object, motion: odd })).motion).toBeNull();
    }
  });
  it('ignores health, raids and shapes that make no sense', () => {
    const open = (change: object) => { const { heart, condition, raid, shapes } = fromFile(JSON.stringify({ ...JSON.parse(toFile(newWorld(5))) as object, ...change })); return [heart, condition, raid, shapes]; };
    expect(open({ heart: { health: -5, calm: 0 }, condition: { health: 0, calm: 0, down: 0 }, raid: { coming: 'x' }, shapes: [[4, 99], [999, 1], 'x', null] })).toEqual([null, null, null, []]);
    expect(open({ heart: 7, condition: 'fine', raid: { coming: 1e9, raiders: [{ x: 1e9, y: 5, z: 5, yaw: 0, health: 5 }, { x: 5, y: 50, z: 5, yaw: 0, health: 0 }, 4] }, shapes: 4 })).toEqual([null, null, { coming: 200, raiders: [] }, []]);
  });
});

describe('reloading the page', () => {
  const back = (change: Partial<Save>) => fromFile(toFile({ ...newWorld(1), ...change }));
  it("doesn't heal anyone or skip the wait after going down", () => {
    const life = createLife(tuning);
    hurt(life.health, 8);
    life.step(1);
    const again = createLife(tuning, back({ condition: { health: life.health.now, calm: life.health.calm, down: life.down, air: 1, safe: life.health.safe ?? 0 } }).condition);
    expect([again.health.now, again.health.calm, again.down]).toEqual([tuning.health - 8, 1, 0]);

    hurt(life.health, 99);
    life.step(1);
    const down = createLife(tuning, back({ condition: { health: life.health.now, calm: life.health.calm, down: life.down, air: 1, safe: life.health.safe ?? 0 } }).condition);
    expect([down.health.now, down.down]).toEqual([0, tuning.downFor - 1]);
    let waited = 0;
    while (!down.step(1)) waited++;
    expect(waited).toBe(tuning.downFor - 2);
    expect([down.health.now, down.down]).toEqual([tuning.health, 0]);

    // Raiders still leave them alone for as long as they would have, and no longer.
    down.step(0.5);
    const safe = createLife(tuning, back({ condition: { health: down.health.now, calm: 1, down: down.down, air: 1, safe: down.health.safe! } }).condition);
    expect(safe.health.safe).toBe(tuning.safeFor - 0.5);
  });
  it("doesn't fill their lungs", () => {
    const condition = { health: tuning.health, calm: 99, down: 0, air: 0.4, safe: 0 };
    expect(createBreath(tuning, tuning.air, back({ condition }).condition!.air).share).toBeCloseTo(0.4);
    for (const odd of [-3, 7]) expect(createBreath(tuning, tuning.air, odd).share).toBe(odd < 0 ? 0 : 1);
  });
  it("doesn't mend the Heartstone", () => {
    const world = new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK * 20), start: () => ({ x: 0, y: 20, z: 0 }) });
    for (let y = 20; y < 23; y++) world.set(0, y, 0, BLOCK.heartstone);
    const foot = { x: 0, y: 20, z: 0 };
    const heart = createHeartstone(world, tuning, foot);
    expect(heart.wounds).toBeNull();
    heart.hit(50);
    const again = createHeartstone(world, tuning, foot, back({ heart: heart.wounds }).heart);
    expect(again.strength).toBe(1 - 50 / tuning.heartHealth);
    // The last blow still counts, even if it was saved before the Heartstone broke.
    heart.hit(9999);
    expect(createHeartstone(world, tuning, foot, back({ heart: heart.wounds }).heart).strength).toBe(0);
    // Not if it isn't standing there any more.
    expect(createHeartstone(world, tuning, null, heart.wounds).strength).toBe(1);
  });
  it("doesn't end a raid", () => {
    const world = new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK * 20), start: () => ({ x: 0, y: 20, z: 0 }) });
    for (let y = 20; y < 23; y++) world.set(0, y, 0, BLOCK.heartstone);
    let hits = 0;
    const raid = () => createRaiders({ world, toughness: () => 0, strike: () => {}, hitHeart: () => { hits++; } }, tuning, randomFrom(3));
    const foot = { x: 0, y: 20, z: 0 };
    const first = raid();
    expect(first.saved()).toBeNull();
    first.send(3);
    expect(first.saved()).toEqual({ coming: 3, raiders: [] });
    while (!first.raiders.length) first.step(1 / 60, foot, []);
    for (let i = 0; i < 60; i++) first.step(1 / 60, foot, []);
    first.raiders[0]!.health.now = 7;
    const second = raid();
    second.resume(back({ raid: first.saved() }).raid);
    expect(second.raiders.map(({ x, y, z, health, wears }) => [x, y, z, health.now, wears])).toEqual(first.raiders.map(({ x, y, z, health, wears }) => [x, y, z, health.now, wears]));
    expect(second.about).toBe(true);
    for (let i = 0; i < 60 * 40 && !hits; i++) second.step(1 / 60, foot, []);
    expect(hits).toBeGreaterThan(0);
  });
  it("doesn't knock raiders off a wall they're climbing", () => {
    const world = new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK * 20), start: () => ({ x: 0, y: 20, z: 0 }) });
    for (let y = 20; y < 23; y++) world.set(0, y, 0, BLOCK.heartstone);
    // A wall too tough to break, all the way round.
    for (let i = -6; i <= 6; i++) for (let y = 20; y < 28; y++) for (const [x, z] of [[i, -6], [i, 6], [-6, i], [6, i]] as const) world.set(x, y, z, BLOCK.rock);
    const raid = () => createRaiders({ world, toughness: () => Infinity, strike: () => {}, hitHeart: () => {} }, tuning, randomFrom(3));
    const foot = { x: 0, y: 20, z: 0 };
    const first = raid();
    first.send(1);
    for (let i = 0; i < 60 * 90 && !(first.raiders[0]?.climbing && first.raiders[0].y > 25); i++) first.step(1 / 60, foot, []);
    const { y } = first.raiders[0]!;
    expect(y).toBeGreaterThan(25);
    const second = raid();
    second.resume(back({ raid: first.saved() }).raid);
    for (let i = 0; i < 30; i++) second.step(1 / 60, foot, []);
    expect(second.raiders[0]!.y).toBeGreaterThan(y);
    expect(second.raiders[0]!.health.now).toBe(tuning.raiderHealth);
  });
});

describe('saving as you play', () => {
  function fake() {
    const written: [string, string][][] = [];
    const store = { failing: false, slow: 0, written, write: async (_: unknown, chunks: Iterable<readonly [string, string]>) => {
      if (store.slow) await new Promise((done) => setTimeout(done, store.slow));
      if (store.failing) throw new Error('full');
      written.push([...chunks] as [string, string][]);
    } };
    return store;
  }
  it('only writes what has changed since last time', async () => {
    const [world, store] = [new World(wildLand(1)), fake()];
    const saver = createSaver(newWorld(1), running(world), store as unknown as Store, null, () => {});
    world.set(0, 90, 0, BLOCK.stone);
    world.set(100, 90, 0, BLOCK.stone);
    expect(await saver.now()).toBe(true);
    world.set(1, 90, 0, BLOCK.stone);
    await saver.now();
    await saver.now();
    expect(store.written.map((chunks) => chunks.map(([key]) => key))).toEqual([['0,0', '6,0'], ['0,0']]);
  });
  it('keeps everything if a save fails, says so, and tries again', async () => {
    const [world, store, told] = [new World(wildLand(1)), fake(), [] as (string | null)[]];
    const saver = createSaver(newWorld(1), running(world), store as unknown as Store, null, (trouble) => told.push(trouble));
    store.failing = true;
    world.set(0, 90, 0, BLOCK.stone);
    expect(await saver.now()).toBe(false);
    expect(saver.trouble).toMatch(/Download/);
    expect(saver.snapshot().chunks.size).toBe(1);
    store.failing = false;
    world.set(100, 90, 0, BLOCK.stone);
    expect(await saver.now()).toBe(true);
    expect(store.written[0]!.map(([key]) => key).sort()).toEqual(['0,0', '6,0']);
    expect(told).toEqual([expect.stringMatching(/Download/), null]);
  });
  it('saves again straight after if something changed while it was busy', async () => {
    const [world, store] = [new World(wildLand(1)), fake()];
    store.slow = 20;
    const saver = createSaver(newWorld(1), running(world), store as unknown as Store, null, () => {});
    world.set(0, 90, 0, BLOCK.stone);
    const first = saver.now();
    world.set(100, 90, 0, BLOCK.stone);
    await Promise.all([first, saver.now()]);
    expect(store.written.flat().map(([key]) => key)).toEqual(['0,0', '6,0']);
  });
});

it('saves straight away when the page is closing, even in the middle of another save', () => {
  const [world, started] = [new World(wildLand(1)), [] as string[][]];
  const store = { write: (_: unknown, chunks: Iterable<readonly [string, string]>) => { started.push([...chunks].map(([key]) => key)); return new Promise<void>(() => {}); } };
  const saver = createSaver(newWorld(1), running(world), store as unknown as Store, null, () => {});
  world.set(0, 90, 0, BLOCK.stone);
  void saver.now();
  world.set(100, 90, 0, BLOCK.stone);
  saver.leave();
  expect(started).toEqual([['0,0'], ['6,0']]);
});

it('keeps the worlds in a preview apart from the live game\'s', () => {
  expect(storeName('/tower-builder/')).toBe(storeName('/'));
  expect(storeName('/tower-builder/pr/81/')).not.toBe(storeName('/tower-builder/'));
  expect(storeName('/tower-builder/pr/81/index.html')).not.toBe(storeName('/tower-builder/pr/82/'));
});

describe('seeds and names', () => {
  it('uses a whole number as it is, and turns words into the same seed every time', () => {
    expect([seedFrom(' 42 '), seedFrom('-7')]).toEqual([42, -7]);
    expect(seedFrom('dragon hill')).toBe(seedFrom('dragon hill '));
    expect(seedFrom('dragon hill')).not.toBe(seedFrom('dragon hall'));
    expect(new Set(Array.from({ length: 50 }, () => seedFrom(''))).size).toBeGreaterThan(45);
  });
  it('gives worlds names that vary, and never the same one twice', () => {
    expect(new Set(Array.from({ length: 200 }, (_, seed) => nameFor(seed))).size).toBeGreaterThan(90);
    expect(freeName('Ashford', ['Ashford', 'Ashford 2'])).toBe('Ashford 3');
    expect(freeName('Ashford', [])).toBe('Ashford');
  });
});

it('notices if the land changes without LAND_VERSION going up', () => {
  let sum = 2166136261;
  for (const seed of [1, 42]) for (const [cx, cz] of [[0, 0], [60, 90], [-90, -100], [100, 20], [-60, 30], [10, 140], [-3, 12]] as const) {
    for (const block of wildLand(seed).chunk(cx, cz)) sum = Math.imul(sum ^ block, 16777619);
  }
  // And one landmark of each kind.
  const land = wildLand(1);
  const places = new Map(land.places.near(0, 0, 2560).map((place) => [place.kind, place]));
  for (const { x, z } of places.values()) for (const list of [land.chunk(x >> 4, z >> 4), land.forms?.(x >> 4, z >> 4) ?? []]) for (const one of list) sum = Math.imul(sum ^ one, 16777619);
  // If this fails, the same seed now gives different land, which matters to worlds people have saved. Add one to
  // LAND_VERSION in src/world/land.ts, then put the new pair here.
  expect([LAND_VERSION, sum >>> 0]).toEqual([4, 2280859534]);
});

describe('what the menu says about saving', () => {
  it('never says a world is saved when it is not', () => {
    for (const trouble of [null, 'No room left.']) for (const message of [null, 'That file is broken.']) {
      const words = statusOf(trouble, message, false);
      expect(words).not.toContain('Saved in this browser');
      if (!trouble && !message) expect(words).toContain('Nothing here is saved');
    }
    expect(statusOf(null, null, true)).toBe('Saved in this browser as you play.');
    expect(statusOf('No room left.', null, true)).toBe('No room left.');
  });
});
