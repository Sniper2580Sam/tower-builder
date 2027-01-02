import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { facing, findTarget } from '../src/players/aim';
import { aim, canBreak, createBuilder, type Hands, hitsFor, PLACEABLE, touchesPlayer } from '../src/players/build';
import { createPlayer } from '../src/players/player';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { blockIndex, CHUNK, HALF, HEIGHT, type Land } from '../src/world/generate';
import { MATERIAL } from '../src/world/materials';
import { formOf, SHAPE } from '../src/world/shapes';
import { allFull } from '../src/world/solid';
import { World } from '../src/world/world';

/** Flat dirt, ten blocks thick. */
const flat: Land = {
  chunk: () => {
    const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    for (let y = 0; y < 10; y++) for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) cells[blockIndex(x, y, z)] = BLOCK.dirt;
    return cells;
  },
  start: () => ({ x: 0.5, y: 10, z: 0.5 }),
};
const DT = 1 / 60;
const up = { clicked: false, held: false };
const click = { clicked: true, held: true };
const hold = { clicked: false, held: true };
const none: Hands = { breaking: up, placing: up, slot: 0, shape: 'full', lighting: false, heart: { clicked: false, held: false }, raid: false };
const DOWN = -Math.PI / 2 + 0.01;

function setUp() {
  const world = new World(flat);
  const player = createPlayer(flat.start());
  const builder = createBuilder(world, tuning);
  const step = (hands: Partial<Hands>, pitch: number, yaw = 0) => builder.step(player, aim(player, yaw, pitch, world, tuning), { ...none, ...hands }, DT);
  return { world, player, step };
}

describe('aiming', () => {
  const only = (bx: number, by: number, bz: number) => allFull((x, y, z) => x === bx && y === by && z === bz);
  it('finds the block straight ahead, and the space in front of it', () => {
    const eye = { x: 0.5, y: 0.5, z: 0.5 };
    expect(findTarget(eye, facing(0, 0), 5, only(0, 0, -3))).toMatchObject({ block: { x: 0, y: 0, z: -3 }, front: { x: 0, y: 0, z: -2 }, side: 4, at: { x: 0.5, y: 0.5, z: -2 } });
    expect(findTarget(eye, facing(Math.PI / 2, 0), 5, only(-3, 0, 0))?.block).toEqual({ x: -3, y: 0, z: 0 });
    expect(findTarget(eye, facing(0, Math.PI / 2), 5, only(0, 3, 0))?.front).toEqual({ x: 0, y: 2, z: 0 });
  });
  it('stops at its reach', () => {
    const eye = { x: 0.5, y: 0.5, z: 0.5 };
    expect(findTarget(eye, facing(0, 0), 2.6, only(0, 0, -3))).not.toBeNull();
    expect(findTarget(eye, facing(0, 0), 2.4, only(0, 0, -3))).toBeNull();
  });
  it('matches a slow, careful search in every direction', () => {
    const isThere = (x: number, y: number, z: number) => (x * 7 + y * 13 + z * 29) % 11 === 0 && (x || y || z) !== 0;
    for (let i = 0; i < 400; i++) {
      const eye = { x: 0.13 + (i % 7) * 0.11, y: 0.21 + (i % 5) * 0.13, z: 0.17 + (i % 3) * 0.23 };
      const way = facing(i * 0.37, Math.sin(i) * 1.5);
      let slow = null;
      for (let far = 0; far <= 6 && !slow; far += 0.0005) {
        const [x, y, z] = [Math.floor(eye.x + way.x * far), Math.floor(eye.y + way.y * far), Math.floor(eye.z + way.z * far)];
        if (isThere(x, y, z)) slow = { x, y, z };
      }
      const found = findTarget(eye, way, 6, allFull(isThere));
      // The slow search can step over a corner it only just clips, so ignore those.
      if (found && slow && JSON.stringify(found.block) !== JSON.stringify(slow)) {
        const middle = Math.hypot(found.block.x + 0.5 - eye.x, found.block.y + 0.5 - eye.y, found.block.z + 0.5 - eye.z);
        const slowMiddle = Math.hypot(slow.x + 0.5 - eye.x, slow.y + 0.5 - eye.y, slow.z + 0.5 - eye.z);
        expect(middle).toBeLessThan(slowMiddle + 1);
      } else expect(found?.block ?? null).toEqual(slow);
      if (found) {
        const { block, front } = found;
        expect(Math.abs(block.x - front.x) + Math.abs(block.y - front.y) + Math.abs(block.z - front.z)).toBe(1);
      }
    }
  });
});

describe('breaking and placing', () => {
  it('digs the ground being looked at', () => {
    const { world, step } = setUp();
    expect(step({ breaking: click }, DOWN)).toEqual({ x: 0, y: 9, z: 0 });
    expect(world.get(0, 9, 0)).toBe(BLOCK.air);
  });
  it('places the chosen block against the side being looked at', () => {
    for (const [slot, kind] of [[0, BLOCK.wood], [1, BLOCK.stone]] as const) {
      const { world, step } = setUp();
      const placed = step({ placing: click, slot }, -0.6)!;
      expect(placed.y).toBe(10);
      expect(world.get(placed.x, placed.y, placed.z)).toBe(kind);
    }
  });
  it('never puts a block inside the player', () => {
    const { world, player, step } = setUp();
    expect(step({ placing: click }, DOWN)).toBeNull();
    expect(world.get(0, 10, 0)).toBe(BLOCK.air);
    expect(touchesPlayer({ x: 0, y: 11, z: 0 }, player, tuning)).toBe(true);
    expect(touchesPlayer({ x: 0, y: 9, z: 0 }, player, tuning)).toBe(false);
    expect(touchesPlayer({ x: 1, y: 10, z: 0 }, player, tuning)).toBe(false);
  });
  it('lets a player pressed right up against a space build in it', () => {
    const half = tuning.playerWidth / 2;
    for (let i = 0; i < 4000; i++) {
      // Stopped flush against the edge at `edge`, the way slide() in player.ts does it.
      const edge = (i % 300) - 150;
      const from = edge - half - 0.0137 * (i % 17) - 0.001;
      const x = from + (edge - (from + half));
      const other = edge + half + 0.0137 * (i % 17);
      const player = { ...createPlayer(flat.start()), x };
      expect(touchesPlayer({ x: edge, y: 10, z: 0 }, player, tuning)).toBe(false);
      expect(touchesPlayer({ x: edge - 1, y: 10, z: 0 }, { ...player, x: other + (edge - (other - half)) }, tuning)).toBe(false);
      expect(touchesPlayer({ x: edge, y: 10, z: 0 }, { ...player, x: x + 0.001 }, tuning)).toBe(true);
    }
  });
  it('does nothing when looking at the sky', () => {
    const { step } = setUp();
    expect(step({ breaking: click }, 1)).toBeNull();
    expect(step({ placing: click }, 1)).toBeNull();
  });
  it('counts every click on soft ground, and repeats at a steady pace while held', () => {
    const { step } = setUp();
    let clicks = 0;
    for (let i = 0; i < 3; i++) if (step({ breaking: click }, DOWN)) clicks++;
    expect(clicks).toBe(3);

    const other = setUp();
    let dug = 0;
    for (let i = 0; i < 60; i++) if (other.step({ breaking: hold }, -0.9)) dug++;
    expect(dug).toBeGreaterThanOrEqual(4);
    expect(dug).toBeLessThanOrEqual(5);
  });
  it('takes more hits to break tougher blocks', () => {
    const counts = (names: (keyof typeof BLOCK)[]) => names.map((name) => hitsFor(BLOCK[name]));
    expect(counts(['grass', 'dirt', 'sand', 'snow', 'oakLeaves', 'lamp', 'tnt', 'glass'])).toEqual(Array(8).fill(1));
    expect(counts(['wood', 'hardwood', 'oakLog', 'acaciaLog'])).toEqual(Array(4).fill(7));
    expect(counts(['stone', 'rock', 'limestone', 'basalt'])).toEqual(Array(4).fill(13));
    expect(counts(['fortified', 'iron'])).toEqual([24, Infinity]);
    // Thin shapes take fewer, but never none.
    expect(hitsFor(BLOCK.stone, formOf(SHAPE.slab))).toBe(7);
    expect(hitsFor(BLOCK.wood, formOf(SHAPE.post))).toBe(3);
    expect(hitsFor(BLOCK.glass, formOf(SHAPE.post))).toBe(1);
    // Nobody can be stuck in a pit: only iron is too hard, and only players and forts have that.
    for (let block = 1; block < MATERIAL.length; block++) if (block !== BLOCK.iron) expect(hitsFor(block)).toBeLessThanOrEqual(24);
  });
  /** Stone under the player's feet, and how many hits it takes to go. */
  const stony = (cracked = 0) => {
    const world = new World(flat);
    const player = createPlayer(flat.start());
    world.set(0, 9, 0, BLOCK.stone);
    const builder = createBuilder(world, tuning, undefined, () => cracked);
    const step = (hands: Partial<Hands> = {}, pitch = DOWN) => builder.step(player, aim(player, 0, pitch, world, tuning), { ...none, ...hands }, DT);
    /** Clicks as often as anyone could. Returns how many hits that made, and how long it took. */
    const mash = (most = 20) => { let n = 0; for (let t = 0; t < most; t += DT) { const gone = step({ breaking: click }); if (builder.struck) n++; if (gone) return { hits: n, time: t }; } return { hits: Infinity, time: most }; };
    return { world, builder, step, mash };
  };
  it('cracks a block more with each hit, and only breaks it on the last one', () => {
    const { world, builder, step } = stony();
    const done: number[] = [];
    while (done.length < 13) {
      expect(world.get(0, 9, 0)).toBe(BLOCK.stone);
      step({ breaking: click });
      if (!builder.struck) continue;
      done.push(builder.struck.done);
      expect(builder.dug.map((one) => one.cell)).toEqual(done.length < 13 ? [{ x: 0, y: 9, z: 0 }] : []);
    }
    expect(done.map((d) => Math.round(d * 13))).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
    expect(world.get(0, 9, 0)).toBe(BLOCK.air);
    step();
    expect(builder.struck).toBeNull();
  });
  it.each([['wood', 7, 2], ['stone', 13, 4], ['fortified', 24, 8]] as const)('takes that many hits for %s, and seconds, however fast someone clicks', (name, hits, seconds) => {
    const { world, mash } = stony();
    world.set(0, 9, 0, BLOCK[name]);
    const took = mash();
    expect(took.hits).toBe(hits);
    expect(Math.abs(took.time - seconds)).toBeLessThan(0.5);
  });
  it('never breaks iron, or cracks it, even if something else has', () => {
    for (const cracked of [0, 0.95]) {
      const { world, builder, step, mash } = stony(cracked);
      world.set(0, 9, 0, BLOCK.iron);
      step({ breaking: click });
      expect(builder.struck).toMatchObject({ block: BLOCK.iron, done: 0 });
      expect(mash(15).hits).toBe(Infinity);
      expect(builder.dug).toEqual([]);
    }
  });
  it('remembers a click made too soon, but only for the same block', () => {
    const { builder, step } = stony();
    const hitsIn = (seconds: number, pitch: number) => { let n = 0; for (let t = 0; t < seconds; t += DT) { step({}, pitch); if (builder.struck) n++; } return n; };
    step({ breaking: click });
    step({ breaking: click });
    expect(builder.struck).toBeNull();
    expect(hitsIn(0.5, DOWN)).toBe(1);
    step({ breaking: click });
    step({ breaking: click });
    expect(hitsIn(0.5, -0.9)).toBe(0);
  });
  it('forgets a click made too soon when a weapon comes out, or the player stops playing', () => {
    const { builder, step } = stony();
    const waits = () => { for (let t = 0; t < tuning.digRepeat; t += DT) step(); step({ breaking: click }); step({ breaking: click }); };
    const hits = () => { let n = 0; for (let t = 0; t < 1; t += DT) { step(); if (builder.struck) n++; } return n; };
    waits();
    step({ slot: PLACEABLE.length });
    expect(hits()).toBe(0);
    waits();
    builder.ease();
    expect(hits()).toBe(0);
    waits();
    expect(hits()).toBe(1);
  });
  it('keeps hitting while the button is held', () => {
    const { world, step } = stony();
    let steps = 0;
    while (!step({ breaking: hold })) steps++;
    expect(steps * DT).toBeGreaterThan(3.5);
    expect(steps * DT).toBeLessThan(5);
    expect(world.get(0, 9, 0)).toBe(BLOCK.air);
  });
  it('heals a block that is left alone, but not while someone keeps at it', () => {
    const { builder, step, mash } = stony();
    for (let i = 0; i < 4; i++) {
      step({ breaking: click });
      for (let t = 0; t < tuning.cracksHeal - 0.5; t += DT) step({}, 1);
    }
    expect(builder.dug).toHaveLength(1);
    for (let t = 0; t < 1; t += DT) step({}, 1);
    expect(builder.dug).toHaveLength(0);
    expect(mash().hits).toBe(13);
  });
  it('forgets the hits if the block changes', () => {
    const { world, step, mash } = stony();
    for (let i = 0; i < 120; i++) step({ breaking: click });
    for (let t = 0; t < tuning.digRepeat; t += DT) step();
    world.set(0, 9, 0, BLOCK.wood);
    expect(mash().hits).toBe(7);
  });
  it('takes fewer hits if something has already damaged the block', () => {
    expect(stony(0.5).mash().hits).toBe(7);
    expect(stony(0.99).mash().hits).toBe(1);
  });
  it('finishes off a block that a raider has been hitting', () => {
    const world = new World(flat);
    const player = createPlayer(flat.start());
    world.set(0, 9, 0, BLOCK.stone);
    const collapses = createCollapses(world, tuning);
    const builder = createBuilder(world, tuning, undefined, ({ x, y, z }) => collapses.damaged().find((one) => one.x === x && one.y === y && one.z === z)?.hurt ?? 0);
    while ((collapses.damaged()[0]?.hurt ?? 0) < 0.5) collapses.strike({ x: 0, y: 9, z: 0 }, tuning.raiderBreaks);
    const { hurt } = collapses.damaged()[0]!;
    let hits = 1;
    while (!builder.step(player, aim(player, 0, DOWN, world, tuning), { ...none, breaking: click }, DT)) if (builder.struck) hits++;
    expect(hits).toBe(Math.ceil(13 * (1 - hurt)));
  });
  it.each([['a lamp', PLACEABLE.indexOf('lamp')], ['a block in the same space', PLACEABLE.indexOf('glass')]])('never lets %s go on and off fast enough to flash', (_, slot) => {
    const { world, step } = setUp();
    // Clicking both buttons as fast as anything could, for ten seconds.
    const placed: number[] = [];
    for (let i = 0, on = false; i < 600; i++) {
      const block = step(on ? { breaking: click, slot } : { placing: click, slot }, -0.9);
      if (!block) continue;
      on = !on;
      if (on) placed.push(i * DT);
      expect(world.isSolid(block.x, block.y, block.z)).toBe(on);
    }
    expect(placed.length).toBeGreaterThan(20);
    for (let i = 1; i < placed.length; i++) expect(placed[i]! - placed[i - 1]!).toBeGreaterThan(1 / 3);
  });
  it('puts a block back in the same space a moment later, from one click', () => {
    const { world, step } = setUp();
    const dug = step({ breaking: click }, DOWN)!;
    expect(step({ placing: click, slot: 1 }, DOWN)).toBeNull();
    let back = null;
    // They've already looked away and picked up something else.
    for (let i = 0; i < 30 && !back; i++) back = step({ slot: PLACEABLE.indexOf('tnt') }, 0.5);
    expect(back).toEqual(dug);
    expect(world.get(dug.x, dug.y, dug.z)).toBe(BLOCK.stone);
    for (let i = 0; i < 60; i++) expect(step({ slot: 1 }, DOWN)).toBeNull();
  });
  it('keeps the bottom layer and the edge of the world', () => {
    expect(canBreak({ x: 0, y: 0, z: 0 })).toBe(false);
    expect(canBreak({ x: 0, y: 1, z: 0 })).toBe(true);
    for (const at of [-HALF, HALF - 1]) {
      expect(canBreak({ x: at, y: 5, z: 0 })).toBe(false);
      expect(canBreak({ x: 0, y: 5, z: at })).toBe(false);
    }
  });
  it('builds straight through plants and into water, and plants go with the ground under them', () => {
    const { world, step } = setUp();
    world.set(0, 10, -2, BLOCK.fern);
    world.set(0, 11, -2, BLOCK.water);
    // Looking down at the fern: a right click replaces it, and the water above isn't in the way.
    expect(step({ placing: click }, -0.6)).toEqual({ x: 0, y: 10, z: -2 });
    expect(world.get(0, 10, -2)).toBe(BLOCK.wood);
    world.set(3, 10, 0, BLOCK.reeds);
    world.set(3, 9, 0, BLOCK.air);
    expect(world.get(3, 10, 0)).toBe(BLOCK.air);
  });
  it('refuses blocks that do not exist', () => {
    const { world } = setUp();
    for (const block of [200, 300, -1, 1.5, NaN]) expect(world.set(0, 20, 0, block)).toBe(false);
    expect(world.get(0, 20, 0)).toBe(BLOCK.air);
  });
});
