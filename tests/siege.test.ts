import { describe, expect, it, vi } from 'vitest';
import { fromFile, newWorld, toFile } from '../src/core/save';
import { createSiege, nearestTo, report, type SavedSiege, sideOf, type SiegeNews } from '../src/core/siege';
import tuning from '../src/data/tuning.json';
import { type Body, healthy } from '../src/players/health';
import { clock, raidLine } from '../src/render/siege';
import { createTnt } from '../src/players/tnt';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { createHeartstone } from '../src/world/heartstone';
import { createRaiders } from '../src/world/raiders';
import { World } from '../src/world/world';

const TOP = 30;
const DT = 1 / 60;
const HEART = { x: 0, y: TOP, z: 0 };
const WAVES = tuning.raidWaves;
const ALL = WAVES.reduce((a, b) => a + b, 0);
const idle = { clicked: false, held: false };

/** A whole raid on flat ground, wired up as it is in the game. */
function field(base: (put: (x: number, y: number, z: number, block: number) => void) => void = () => {}, { players = [] as Body[], from = null as ReturnType<typeof fromFile> | null, tweaks = {} } = {}) {
  const t = { ...tuning, ...tweaks };
  const world = new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK * TOP), start: () => ({ x: 0, y: TOP, z: 0 }) });
  base((x, y, z, block) => world.set(x, TOP + y, z, block));
  for (let y = 0; y < 3; y++) world.set(0, TOP + y, 0, BLOCK.heartstone);
  const collapses = createCollapses(world, t);
  const heart = createHeartstone(world, t, HEART);
  const tnt = createTnt(world, collapses, t, heart.keeps, 3);
  let state = 9;
  const raiders = createRaiders({ world, toughness: collapses.toughnessAt, strike: collapses.strike, hitHeart: heart.hit, sapping: { left: collapses.leftAt, keeps: heart.keeps, tnt } }, t, () => (state = (state * 16807) % 2147483647) / 2147483647);
  raiders.resume(from?.raid ?? null);
  const siege = createSiege(raiders, t, from?.siege);
  const news: NonNullable<SiegeNews>[] = [];
  const step = (dt = DT) => {
    heart.step({ key: idle, placing: idle, slot: 0, target: null, eye: { x: 0, y: 40, z: 9, yaw: 0, pitch: 0 }, touches: () => false, digging: false, raid: siege.on }, dt);
    if (heart.lost) raiders.leave();
    const raided = raiders.step(dt, heart.at, players);
    const happened = collapses.step(dt);
    const blasts = tnt.step(dt);
    raiders.thrown(blasts);
    const gone = [...happened.fell, ...happened.broken, ...blasts.flatMap((blast) => blast.gone)];
    if (gone.length) raiders.changed(gone);
    const now = siege.step(dt, raided, gone, heart.lost);
    if (now) news.push(now);
  };
  const run = (until: () => boolean, seconds = 200) => { let time = 0; while (time < seconds && !until()) { step(); time += DT; } return time; };
  const beat = () => { for (const { health } of raiders.raiders) health.now = 0; };
  const over = () => { const last = news.at(-1); return last?.what === 'over' ? last.outcome : null; };
  return { world, raiders, siege, heart, news, step, run, beat, over };
}

vi.setConfig({ testTimeout: 30_000 });

describe('a full raid', () => {
  it('does nothing until it is asked for', () => {
    const one = field();
    one.run(() => false, 2);
    expect([one.siege.on, one.siege.state, one.siege.saved(), one.news]).toEqual([false, { phase: 'quiet' }, null, []]);
  });
  it('sounds the horn, says which side they are coming from, and gives time to get ready', () => {
    const one = field();
    expect(one.siege.call()).toBe(true);
    one.step();
    expect(one.news).toEqual([{ what: 'horn', wave: 1 }]);
    expect(one.run(() => 'side' in one.siege.state && one.siege.state.side !== null)).toBeLessThan(3);
    const state = one.siege.state;
    const muster = { ...one.raiders.muster! };
    const waited = one.run(() => one.raiders.raiders.length > 0);
    expect(waited).toBeGreaterThan(tuning.raidWarning - 4);
    expect(waited).toBeLessThan(tuning.raidWarning + 1);
    expect(one.raiders.raiders).toHaveLength(WAVES[0]!);
    // They come from where it said.
    for (const raider of one.raiders.raiders) expect(Math.hypot(raider.x - muster.x, raider.z - muster.z)).toBeLessThan(10);
    expect(state).toMatchObject({ phase: 'waiting', wave: 1, waves: WAVES.length, side: sideOf(HEART, muster) });
    expect(one.siege.state).toEqual({ phase: 'attack', wave: 1, waves: WAVES.length, left: WAVES[0] });
  });
  it('can be hurried along, but not while a wave is attacking', () => {
    const one = field();
    one.siege.call();
    one.step();
    expect(one.siege.call()).toBe(true);
    expect(one.run(() => one.raiders.raiders.length > 0)).toBeLessThan(5);
    expect(one.siege.call()).toBe(false);
  });
  it('is won by beating every wave, with a breather and a horn before each', () => {
    const one = field();
    one.siege.call();
    for (let wave = 0; wave < WAVES.length; wave++) {
      one.siege.call();
      one.run(() => one.raiders.raiders.some(({ beaten }) => beaten === null));
      expect(one.raiders.left).toBe(WAVES[wave]);
      one.beat();
      one.step();
      one.step();
    }
    expect(one.news.map(({ what }) => what)).toEqual(['horn', 'horn', 'horn', 'over']);
    expect(one.over()).toMatchObject({ won: true, waves: WAVES.length, beaten: ALL, lost: 0, side: null });
    expect([one.siege.on, one.siege.saved()]).toEqual([false, null]);
    // And it can all be done again.
    expect(one.siege.call()).toBe(true);
  });
  it('sends the next wave after a while even if some of the last one are still about', () => {
    // Nobody fights back, and the Heartstone can't be broken.
    const one = field(undefined, { tweaks: { heartHealth: 1e9, raidPatience: 20 } });
    one.siege.call();
    one.siege.call();
    one.run(() => one.news.length > 1, 60);
    expect(one.raiders.left).toBe(WAVES[0]);
    one.run(() => one.raiders.left > WAVES[0]!, 60);
    expect(one.raiders.left).toBe(WAVES[0]! + WAVES[1]!);
  });
  it('is lost if the Heartstone breaks, and they all go home', () => {
    const one = field((put) => { for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) for (let y = 0; y < 3; y++) if (Math.max(Math.abs(x), Math.abs(z)) === 5) put(x, y, z, BLOCK.wood); });
    one.siege.call();
    one.siege.call();
    one.run(() => one.over() !== null);
    expect(one.over()).toMatchObject({ won: false, beaten: 0 });
    expect(one.over()!.lost).toBeGreaterThan(0);
    expect(one.over()!.side).not.toBeNull();
    expect(one.heart.at).toBeNull();
    expect(one.siege.on).toBe(false);
    one.run(() => !one.raiders.raiders.length, 20);
    expect(one.raiders.raiders).toHaveLength(0);
  });
  it('comes from somewhere else if someone goes to wait for them', () => {
    const watcher: Body = { x: 0, y: TOP, z: 0, wide: 0.6, tall: 1.8, health: healthy(20) };
    const one = field(undefined, { players: [watcher] });
    one.siege.call();
    one.run(() => one.raiders.muster !== null);
    Object.assign(watcher, { x: one.raiders.muster!.x, z: one.raiders.muster!.z });
    one.siege.call();
    one.run(() => one.raiders.raiders.length > 0);
    for (const raider of one.raiders.raiders) expect(Math.hypot(raider.x - watcher.x, raider.z - watcher.z)).toBeGreaterThan(15);
  });
  it('carries on after the world is saved and opened again, before and during a wave', () => {
    const one = field();
    const save = () => fromFile(toFile({ ...newWorld(1), raid: one.raiders.saved(), siege: one.siege.saved() }));
    one.siege.call();
    one.run(() => one.raiders.muster !== null);
    one.run(() => false, 10);
    const early = field(undefined, { from: save() });
    early.step();
    expect(early.siege.state).toEqual({ ...one.siege.state, seconds: expect.closeTo((one.siege.state as { seconds: number }).seconds - DT, 3) as number });
    expect(early.raiders.muster).toEqual(one.raiders.muster);
    expect(early.news).toEqual([]);

    one.siege.call();
    one.run(() => one.raiders.raiders.length > 0);
    one.raiders.raiders[0]!.health.now = 0;
    one.step();
    const late = field(undefined, { from: save() });
    late.step();
    expect(late.siege.state).toEqual({ phase: 'attack', wave: 1, waves: WAVES.length, left: WAVES[0]! - 1 });
    expect(late.siege.saved()).toMatchObject({ beaten: 1 });
  });
  it("doesn't count TNT that goes off as a loss, only what it takes with it", () => {
    const one = field();
    one.siege.call();
    one.siege.call();
    one.run(() => one.raiders.raiders.length > 0);
    const gone = (block: number) => ({ x: 9, z: 0, block });
    one.siege.step(DT, { beaten: [] }, [gone(BLOCK.tnt), gone(BLOCK.rock)], false);
    expect(one.siege.saved()).toMatchObject({ lost: 0, side: null });
    one.siege.step(DT, { beaten: [] }, [gone(BLOCK.tnt), gone(BLOCK.stone), gone(BLOCK.wood)], false);
    expect(one.siege.saved()).toMatchObject({ lost: 2, side: 'east' });
  });
  it('never just stops if there is nowhere left for raiders to come from', () => {
    const roof = (world: World) => { for (let x = -50; x <= 50; x++) for (let z = -50; z <= 50; z++) world.set(x, TOP + 20, z, BLOCK.rock); };
    const none = field();
    roof(none.world);
    none.siege.call();
    none.run(() => !none.siege.on, 10);
    expect(none.news.at(-1)).toEqual({ what: 'nobody' });
    // Part of the way through, it's over once whoever came has been beaten.
    const one = field();
    one.siege.call();
    one.siege.call();
    one.run(() => one.raiders.raiders.length > 0);
    roof(one.world);
    one.raiders.changed([HEART]);
    for (const { health } of one.raiders.raiders.slice(1)) health.now = 0;
    one.run(() => one.raiders.nowhere, 10);
    one.step();
    expect(one.siege.on).toBe(true);
    one.beat();
    one.run(() => one.over() !== null, 5);
    expect(one.over()).toMatchObject({ won: true, beaten: WAVES[0] });
  });
  it('still comes from where it said if the world is saved just as a wave sets off', () => {
    const one = field();
    one.siege.call();
    one.run(() => one.raiders.muster !== null);
    const muster = { ...one.raiders.muster! };
    one.siege.call();
    one.step();
    expect(one.raiders.raiders).toHaveLength(0);
    const two = field(undefined, { from: fromFile(toFile({ ...newWorld(1), raid: one.raiders.saved(), siege: one.siege.saved() })) });
    two.run(() => two.raiders.raiders.length > 0);
    for (const raider of two.raiders.raiders) expect(Math.hypot(raider.x - muster.x, raider.z - muster.z)).toBeLessThan(10);
  });
  it('copes with a saved raid that makes no sense', () => {
    const open = (siege: unknown) => fromFile(toFile({ ...newWorld(1), siege: siege as SavedSiege })).siege;
    for (const bad of [7, 'x', {}, { wave: 1 }, { wave: 'x', wait: 1, since: 0, time: 0, beaten: 0, lost: 0 }]) expect(open(bad)).toBeNull();
    const odd = open({ wave: 99.5, wait: -4, since: -1, time: 1, beaten: 2.5, lost: -3, side: 'up', muster: { x: 1e9, y: 0, z: 0 } });
    expect(odd).toEqual({ wave: 99, wait: 0, since: 0, time: 1, beaten: 2, lost: 0, side: null, muster: null });
    const one = field(undefined, { from: { ...newWorld(1), siege: odd } });
    one.run(() => one.over() !== null, 5);
    expect(one.over()).toMatchObject({ won: true });
    expect(one.raiders.raiders).toHaveLength(0);
  });
});

describe('what it says', () => {
  it('names the sides as the compass does', () => {
    const at = { x: 10, z: 10 };
    expect([[10, 0], [20, 0], [20, 10], [20, 20], [10, 20], [0, 20], [0, 10], [0, 0]].map(([x, z]) => sideOf(at, { x: x!, z: z! })))
      .toEqual(['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']);
  });
  it('keeps the line along the top short and right', () => {
    expect(raidLine({ phase: 'quiet' }, 'G')).toBe('');
    expect(raidLine({ phase: 'waiting', wave: 1, waves: 3, seconds: 59.2, side: 'east' }, 'G')).toBe('Wave 1 of 3 from the east in 1:00. G brings it now');
    expect(raidLine({ phase: 'waiting', wave: 2, waves: 3, seconds: 4.5, side: null }, 'G')).toBe('Wave 2 of 3 in 0:05. G brings it now');
    expect(raidLine({ phase: 'attack', wave: 3, waves: 3, left: 1 }, 'G')).toBe('Wave 3 of 3: 1 raider left');
    expect(clock(0)).toBe('0:00');
  });
  it('sums up a win and a loss', () => {
    expect(report({ won: true, waves: 3, beaten: 15, time: 185, lost: 0, side: null })).toEqual({ headline: 'You held them off', lines: ['15 raiders beaten in 3 minutes 5 seconds', "You didn't lose a single block"] });
    expect(report({ won: false, waves: 2, beaten: 1, time: 59.7, lost: 1, side: 'east' })).toEqual({ headline: 'The Heartstone is broken', lines: ['They broke it in wave 2, after 1 minute. You beat 1 raider', 'You lost 1 block, starting on the east side'] });
  });
  it('points at the nearest raider still fighting', () => {
    const one = field();
    const [near, far] = [one.raiders.add({ x: 5, y: TOP, z: 0 }), one.raiders.add({ x: 20, y: TOP, z: 0 })];
    expect(nearestTo({ x: 0, z: 0 }, one.raiders.raiders)).toBe(near);
    near.beaten = 0;
    expect(nearestTo({ x: 0, z: 0 }, one.raiders.raiders)).toBe(far);
    far.leaving = true;
    expect(nearestTo({ x: 0, z: 0 }, one.raiders.raiders)).toBeNull();
  });
});
