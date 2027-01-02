import { describe, expect, it, vi } from 'vitest';
import tuning from '../src/data/tuning.json';
import { type Body, createDangers } from '../src/players/health';
import { fromFile, newWorld, toFile } from '../src/core/save';
import { createTnt } from '../src/players/tnt';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { createRaiders, type Raider } from '../src/world/raiders';
import { createSurvey, wayOut, worthOf } from '../src/world/sapping';
import { World } from '../src/world/world';

const { air, dirt, rock, stone, wood, iron, fortified, water, heartstone } = BLOCK;
const TOP = 30;
const DT = 1 / 60;
const HEART = { x: 0, y: TOP, z: 0 };
type Put = (x: number, y: number, z: number, block: number) => void;

/** Flat ground with its surface at y 30. */
function field(ground: number = rock): World {
  return new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, CHUNK * CHUNK * (TOP - 4)).fill(ground, CHUNK * CHUNK * (TOP - 4), CHUNK * CHUNK * TOP), start: () => ({ x: 0, y: TOP, z: 0 }) });
}
const ring = (from: number, to: number, each: (x: number, z: number) => void) => {
  for (let x = -to; x <= to; x++) for (let z = -to; z <= to; z++) if (Math.max(Math.abs(x), Math.abs(z)) >= from) each(x, z);
};

/** Everything a raid touches, wired up as it is in the game. */
function siege(base: (put: Put) => void, { ground = rock as number, players = [] as Body[] } = {}) {
  const world = field(ground);
  base((x, y, z, block) => world.set(x, TOP + y, z, block));
  for (let y = 0; y < 3; y++) world.set(0, TOP + y, 0, heartstone);
  const collapses = createCollapses(world, tuning);
  const keeps = ({ x, y, z }: { x: number; y: number; z: number }) => Math.abs(x) <= 3 && Math.abs(z) <= 3 && y < TOP;
  const tnt = createTnt(world, collapses, tuning, keeps, 5);
  const dangers = createDangers(tuning);
  const count = { hits: 0, blasts: 0, axed: 0, fell: 0, asked: 0 };
  let state = 7;
  const raiders = createRaiders({ world, toughness: collapses.toughnessAt, strike: (cell, force) => { count.axed++; collapses.strike(cell, force); }, hitHeart: () => { count.hits++; }, sapping: { left: collapses.leftAt, keeps: (cell) => { count.asked++; return keeps(cell); }, tnt } }, tuning, () => (state = (state * 16807) % 2147483647) / 2147483647);
  const step = () => {
    raiders.step(DT, HEART, players);
    const happened = collapses.step(DT);
    const blasts = tnt.step(DT);
    for (const one of raiders.raiders) dangers(one, collapses.pieces, blasts, DT);
    raiders.thrown(blasts);
    count.blasts += blasts.length;
    count.fell += happened.fell.length;
    const different = [...tnt.loosened(), ...happened.fell, ...happened.broken, ...blasts.flatMap(({ gone }) => gone)];
    if (different.length) raiders.changed(different);
  };
  return { world, raiders, tnt, collapses, count, keeps, step, run(until: () => boolean, seconds = 60) { let time = 0; while (time < seconds && !until()) { step(); time += DT; } return time; } };
}
const wall = (block: number, tall = 5, from = 6, to = from) => (put: Put) => ring(from, to, (x, z) => { for (let y = 0; y < tall; y++) put(x, y, z, block); });
const sapperAt = (one: ReturnType<typeof siege>, x = 0, z = 14): Raider => one.raiders.add({ x: x + 0.5, y: TOP, z: z + 0.5 }, 'padding', tuning.sapperTnt);

// These play out whole raids, so they take a few seconds on a slow machine.
vi.setConfig({ testTimeout: 30_000 });

describe('choosing where to leave TNT', () => {
  const supports = { left: (world: World) => createCollapses(world, tuning).toughnessAt, keeps: () => false };
  it('knows that taking out a post brings down what stands on it', () => {
    const world = field();
    // A stone roof on one post, and a low wall further along.
    for (let y = 0; y < 4; y++) world.set(0, TOP + y, 0, stone);
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (Math.abs(x) + Math.abs(z) <= 2) world.set(x, TOP + 4, z, stone);
    for (let x = 8; x < 12; x++) world.set(x, TOP, 0, stone);
    const its = { left: supports.left(world), keeps: supports.keeps };
    const post = worthOf(world, { x: 1, y: TOP, z: 0 }, { x: 0, y: TOP, z: 0 }, its, tuning);
    const low = worthOf(world, { x: 9, y: TOP, z: 1 }, { x: 0, y: TOP, z: 0 }, its, tuning);
    expect(post.worth).toBeGreaterThanOrEqual(17);
    expect(post.opens).toBe(true);
    expect(low.worth).toBeLessThan(6);
    expect(low.opens).toBe(false);
  });
  it('changes nothing while it looks, and settles on the spot that does most', () => {
    const world = field();
    const one = siege((put) => { wall(stone)(put); });
    for (let x = -6; x <= 6; x++) world.set(x, TOP, 6, stone);
    const before = one.world.takeEdits().length;
    const survey = createSurvey(one.world, { x: 0, y: TOP, z: 9 }, { x: 0, y: TOP, z: 6 }, { left: one.collapses.leftAt, keeps: one.keeps }, tuning, () => false);
    let found = survey.look();
    for (let i = 0; i < 100 && found === undefined; i++) found = survey.look();
    expect(found!.spot.z).toBe(7);
    expect(Math.abs(found!.spot.x)).toBeLessThanOrEqual(1);
    expect(found!.route[0]).toEqual({ x: 0, y: TOP, z: 9 });
    expect(found!.route.at(-1)).toEqual(found!.spot);
    expect(before).toBeGreaterThan(0);
    expect(one.world.takeEdits()).toEqual([]);
  });
  it('finds a way clear of lit TNT, round a corner if it has to', () => {
    const world = field();
    // In a dead end, with the TNT behind it: the only way out is past it.
    for (let z = 0; z <= 9; z++) for (const x of [-1, 1]) for (let y = 0; y < 3; y++) world.set(x, TOP + y, z, stone);
    const route = wayOut(world, { x: 0, y: TOP, z: 3 }, { x: 0, y: TOP, z: 1 }, 7);
    const end = route.at(-1)!;
    expect(Math.hypot(end.x, end.z - 1)).toBeGreaterThanOrEqual(7);
  });
});

describe('sappers', () => {
  it.each([['wood', wood], ['stone', stone]])('blow a way through a %s wall and get to the Heartstone', (_, block) => {
    const one = siege(wall(block));
    const sapper = sapperAt(one);
    one.run(() => one.count.hits > 3);
    expect(one.count.hits).toBeGreaterThan(3);
    expect(one.count.blasts).toBeGreaterThan(0);
    expect(one.count.axed).toBe(0);
    expect(sapper.tnt).toBe(tuning.sapperTnt - one.count.blasts);
    // It got clear of its own blast.
    expect(sapper.health.now).toBeGreaterThan(tuning.raiderHealth * 0.7);
  });
  it('get at a Heartstone sealed inside a solid cube', () => {
    const one = siege((put) => { ring(1, 3, (x, z) => { for (let y = 0; y < 6; y++) put(x, y, z, stone); }); for (let y = 3; y < 6; y++) put(0, y, 0, stone); });
    for (const x of [-4, 0, 4]) sapperAt(one, x);
    one.run(() => one.count.hits > 3, 120);
    expect(one.count.hits).toBeGreaterThan(3);
    expect(one.count.blasts).toBeGreaterThan(1);
  });
  it.each([['dirt', dirt], ['rock', rock]])('widen the hole to bring down the wall above it, on %s', (_, ground) => {
    const one = siege(wall(stone, 7), { ground });
    const sapper = sapperAt(one);
    one.run(() => one.count.hits > 0);
    expect(one.count.blasts).toBe(2);
    expect(one.count.fell).toBeGreaterThan(8);
    expect(sapper.tnt).toBe(1);
    expect(one.count.hits).toBeGreaterThan(0);
  });
  it('use a second lot on the same spot if the first only cracked it', () => {
    const one = siege(wall(fortified));
    const sapper = sapperAt(one);
    one.run(() => one.count.hits > 0, 60);
    expect(one.count.blasts).toBeGreaterThan(1);
    expect(one.count.axed).toBe(0);
    expect(sapper.tnt).toBe(tuning.sapperTnt - one.count.blasts);
    expect(one.count.hits).toBeGreaterThan(0);
  });
  it('fight on with what they have once they run out', () => {
    const one = siege(wall(iron, 5, 5, 7));
    const sapper = sapperAt(one);
    one.run(() => one.count.axed > 2, 60);
    expect(sapper.tnt).toBe(0);
    expect(one.count.axed).toBeGreaterThan(2);
  });
  it("don't waste any when there's an open way in", () => {
    const one = siege((put) => { wall(stone)(put); for (let y = 0; y < 3; y++) put(0, y, 6, air); });
    const sapper = sapperAt(one);
    one.run(() => one.count.hits > 3);
    expect(one.count.hits).toBeGreaterThan(3);
    expect(sapper.tnt).toBe(tuning.sapperTnt);
  });
  it.each([1, 2, 3])('use a dry ditch %i deep against the wall as a good place for it', (deep) => {
    const one = siege((put) => { wall(stone)(put); ring(7, 7, (x, z) => { for (let y = 1; y <= deep; y++) put(x, -y, z, air); }); });
    one.raiders.send(5);
    one.run(() => one.count.hits > 3);
    expect(one.count.hits).toBeGreaterThan(3);
    expect(one.count.blasts).toBeGreaterThan(0);
  });
  it('take turns weighing up spots, so that several at once never hold up the game', () => {
    const one = siege(wall(stone));
    for (const x of [-4, -2, 0, 2, 4]) sapperAt(one, x, 11);
    let [before, most] = [0, 0];
    one.run(() => { most = Math.max(most, one.count.asked - before); before = one.count.asked; return one.tnt.fuses.length > 0; });
    expect(most).toBeGreaterThan(0);
    // One look asks about the ball of blocks within reach of a blast, at most, and that's 257 of them.
    expect(most).toBeLessThanOrEqual(257);
    one.run(() => one.count.blasts > 0);
    expect(one.count.blasts).toBeGreaterThan(0);
  });
  it('keep their TNT dry: at a wall standing in water, they use their axes', () => {
    const one = siege((put) => { wall(wood)(put); ring(7, 11, (x, z) => { for (let y = 1; y < 4; y++) put(x, -y, z, water); }); });
    sapperAt(one, 0, 15);
    one.run(() => one.count.axed > 0);
    expect(one.count.blasts).toBe(0);
    expect(one.count.axed).toBeGreaterThan(0);
  });
  it('never fill a spot or start on a wall that has gone while they were on the way', () => {
    const one = siege(wall(stone));
    const sapper = sapperAt(one);
    one.run(() => sapper.planting !== null);
    expect(sapper.planting).not.toBeNull();
    // Blocks go up all round it, where it's about to leave the TNT.
    for (let x = -3; x <= 3; x++) one.world.set(x, TOP, 7, stone);
    one.run(() => sapper.planting === null, 3);
    expect(one.tnt.fuses).toHaveLength(0);
    expect(sapper.tnt).toBe(tuning.sapperTnt);
  });
  it('have to start again if they are hit, and lose their chance if they are beaten', () => {
    const one = siege(wall(stone));
    const sapper = sapperAt(one);
    one.run(() => (sapper.planting ?? 0) > tuning.sapperPlants * 0.8);
    sapper.health.now -= 5;
    one.step();
    expect(sapper.planting ?? 0).toBeLessThan(0.1);
    one.run(() => (sapper.planting ?? 0) > tuning.sapperPlants * 0.8);
    sapper.health.now = 0;
    one.run(() => false, 2);
    expect(one.tnt.fuses).toHaveLength(0);
  });
  it('warn everyone else off, and nobody is caught in it', () => {
    const one = siege(wall(stone));
    one.raiders.send(5);
    one.run(() => one.raiders.raiders.length > 0);
    expect(one.raiders.raiders.map(({ tnt }) => tnt)).toEqual([null, tuning.sapperTnt, null, null, null]);
    one.run(() => one.count.blasts > 0);
    expect(one.count.blasts).toBe(1);
    for (const { health } of one.raiders.raiders) expect(health.now).toBeGreaterThan(tuning.raiderHealth * 0.6);
    one.run(() => one.count.hits > 10);
    expect(one.count.hits).toBeGreaterThan(10);
  });
  it('carry on after the world is saved and opened again, TNT and all', () => {
    const one = siege(wall(stone));
    one.raiders.send(5);
    one.run(() => one.tnt.fuses.length > 0);
    const back = fromFile(toFile({ ...newWorld(1), raid: one.raiders.saved(), unsettled: { ...one.collapses.unsettled(), ...one.tnt.unsettled() } }));
    expect(back.raid!.raiders.map(({ tnt }) => tnt)).toEqual([undefined, tuning.sapperTnt - 1, undefined, undefined, undefined]);
    expect(back.unsettled.lit).toEqual([expect.objectContaining({ theirs: true })]);
    const two = siege(wall(stone));
    two.raiders.resume(back.raid);
    two.tnt.resume(back.unsettled);
    two.run(() => two.count.blasts > 0, 5);
    expect(two.count.blasts).toBe(1);
    // They still knew to keep clear of it.
    for (const { health } of two.raiders.raiders) expect(health.now).toBeGreaterThan(tuning.raiderHealth * 0.6);
    two.run(() => two.count.hits > 3);
    expect(two.count.hits).toBeGreaterThan(3);
  });
  it('ignore a saved amount of TNT that makes no sense', () => {
    const raider = { x: 5, y: 50, z: 5, yaw: 0, health: 5, wears: 'padding' as const, up: null };
    const open = (tnt: unknown) => fromFile(toFile({ ...newWorld(1), raid: { coming: 0, raiders: [{ ...raider, tnt: tnt as number }] } })).raid!.raiders[0]!.tnt;
    expect([2, 0, 500, -1, 1.5, 'x', null].map(open)).toEqual([2, 0, 9, undefined, undefined, undefined, undefined]);
  });
  it("can have their TNT put out, and then the wall's still there", () => {
    const one = siege(wall(stone));
    sapperAt(one);
    one.run(() => one.tnt.fuses.length > 0);
    const { x, y, z } = one.tnt.fuses[0]!;
    expect(one.tnt.douse({ x: x + 0.5, y: y + 1.6, z: z + 2 }, { x: 0, y: -0.5, z: -0.87 }, 5)).not.toBeNull();
    one.run(() => false, 1);
    expect(one.count.blasts).toBe(0);
  });
});
