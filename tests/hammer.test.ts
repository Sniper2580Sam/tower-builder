import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createBuilder, PLACEABLE, TOOLS, toolIn, WEAPONS, weaponIn } from '../src/players/build';
import { createHammer, type Hammered } from '../src/players/hammer';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { blockIndex, CHUNK, HEIGHT, type Land } from '../src/world/generate';
import { World } from '../src/world/world';

const STEP = 1 / 60;
const IDLE = { clicked: false, held: false };
/** Dirt up to 3, with a ruin standing on it: a pillar of stone at 4, 4. */
const land: Land = {
  chunk: (cx, cz) => {
    const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) for (let y = 0; y < 4; y++) cells[blockIndex(x, y, z)] = BLOCK.dirt;
    if (!cx && !cz) for (let y = 4; y < 8; y++) cells[blockIndex(4, y, 4)] = BLOCK.stone;
    return cells;
  },
  start: () => ({ x: 0.5, y: 4, z: 0.5 }),
};
const pointAt = (x: number, y: number, z: number) => ({ block: { x, y, z }, front: { x: x - 1, y, z }, side: 1, at: { x, y: y + 0.5, z: z + 0.5 } });

function start(keeps: (cell: { x: number; y: number; z: number }) => boolean = () => false) {
  const world = new World(land);
  const falls = createCollapses(world, tuning);
  const hammer = createHammer({ world, keeps, mend: falls.mend }, tuning);
  /** Holds a button for a while, or clicks it once, and says what happened. */
  const use = (at: ReturnType<typeof pointAt> | null, button: 'left' | 'right', seconds: number, hold = false) => {
    const all: Hammered[] = [];
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      const now = { clicked: i === 0, held: hold || i === 0 };
      all.push(hammer.step(true, at, button === 'left' ? now : IDLE, button === 'right' ? now : IDLE, STEP));
    }
    return { swings: all.filter((one) => one.swung).length, took: all.flatMap((one) => one.took ?? []), mended: all.flatMap((one) => one.mended ?? []), refused: all.filter((one) => one.refused).length };
  };
  return { world, falls, hammer, use };
}

describe("the builder's hammer", () => {
  it('takes down anything players placed in one blow, whatever it is made of', () => {
    const { world, use } = start();
    for (const block of [BLOCK.wood, BLOCK.stone, BLOCK.fortified, BLOCK.iron, BLOCK.glass, BLOCK.tnt]) {
      world.set(8, 4, 8, block);
      const { swings, took } = use(pointAt(8, 4, 8), 'left', 0.5);
      expect(swings).toBe(1);
      expect(took).toMatchObject([{ block, cell: { x: 8, y: 4, z: 8 }, done: 1 }]);
      expect(world.get(8, 4, 8)).toBe(BLOCK.air);
    }
  });
  it('does nothing to the land, moved land, or what was there before the players', () => {
    const { world, use } = start();
    world.set(8, 4, 8, BLOCK.dirt);
    for (const [x, y, z] of [[8, 3, 8], [8, 4, 8], [4, 5, 4]] as const) {
      const before = world.get(x, y, z);
      expect(use(pointAt(x, y, z), 'left', 0.5)).toMatchObject({ took: [], refused: 1 });
      expect(world.get(x, y, z)).toBe(before);
    }
  });
  it('uses up a click that puts out TNT, so the wall behind it stays', () => {
    for (const holds of [1, 60]) {
      const { world, hammer } = start();
      world.set(8, 4, 8, BLOCK.iron);
      const wall = pointAt(8, 4, 8);
      const swings = Array.from({ length: 90 }, (_, i) => hammer.step(true, i ? wall : null, { clicked: i === 0, held: i < holds }, IDLE, STEP, i === 0).swung);
      expect(swings.some(Boolean)).toBe(false);
      expect(world.get(8, 4, 8)).toBe(BLOCK.iron);
      // The next click works again.
      for (let i = 0; i < 30; i++) hammer.step(true, wall, { clicked: i === 0, held: i === 0 }, IDLE, STEP);
      expect(world.get(8, 4, 8)).toBe(BLOCK.air);
    }
  });
  it('takes one block for a double click, and two for two clicks', () => {
    for (const [second, blows] of [[6, 1], [20, 2]] as const) {
      const { world, hammer } = start();
      world.set(8, 4, 8, BLOCK.stone);
      let swings = 0;
      for (let i = 0; i < 90; i++) swings += Number(hammer.step(true, pointAt(8, 4, 8), { clicked: i === 0 || i === second, held: i === 0 || i === second }, IDLE, STEP).swung);
      expect(swings).toBe(blows);
    }
  });
  it("doesn't mend what was there before the players", () => {
    const { falls, use } = start();
    falls.strike({ x: 4, y: 5, z: 4 }, 5);
    expect(use(pointAt(4, 5, 4), 'right', 0.5).mended).toEqual([]);
  });
  it('takes down a block that replaced one from before, and remembers what players placed in a saved world', () => {
    const { world, use } = start();
    world.set(4, 7, 4, BLOCK.air);
    world.set(4, 7, 4, BLOCK.iron);
    const again = new World(land);
    for (const { cx, cz, changes } of world.takeEdits()) again.restore(cx, cz, changes);
    expect(again.isChanged(4, 7, 4)).toBe(true);
    expect(again.isChanged(4, 6, 4)).toBe(false);
    expect(use(pointAt(4, 7, 4), 'left', 0.5).took).toHaveLength(1);
    expect(world.isChanged(4, 7, 4)).toBe(false);
  });
  it('leaves the ground the Heartstone keeps', () => {
    const { world, use } = start(({ x }) => x === 8);
    world.set(8, 4, 8, BLOCK.stone);
    expect(use(pointAt(8, 4, 8), 'left', 0.5)).toMatchObject({ took: [], refused: 1 });
  });
  it('mends a cracked block a bit at a time, until it takes as much to smash as a new one', () => {
    const { world, falls, use } = start();
    world.set(8, 4, 8, BLOCK.stone);
    const tough = falls.toughnessAt(8, 4, 8);
    expect(falls.batter({ x: 8, y: 4, z: 8 }, tough * 0.9)).toBe(null);
    const { mended, took } = use(pointAt(8, 4, 8), 'right', 3, true);
    expect(took).toEqual([]);
    expect(mended.map(({ left }) => Number(left.toFixed(2)))).toEqual([0.65, 0.4, 0.15, 0]);
    expect(falls.damaged()).toEqual([]);
    expect(falls.unsettled().hurt).toEqual([]);
    expect(falls.batter({ x: 8, y: 4, z: 8 }, tough * 0.9)).toBe(null);
  });
  it("doesn't put the damage of an old block on a new one, or mend what isn't there", () => {
    const { world, falls } = start();
    world.set(8, 4, 8, BLOCK.stone);
    falls.batter({ x: 8, y: 4, z: 8 }, 5);
    world.set(8, 4, 8, BLOCK.iron);
    expect(falls.mend({ x: 8, y: 4, z: 8 }, 0.25)).toBe(null);
    expect(falls.mend({ x: 9, y: 9, z: 9 }, 0.25)).toBe(null);
  });
  it('never swings faster than its time, however fast they click, and lands after the swing starts', () => {
    const { hammer, world } = start();
    let [swings, seconds, landed] = [0, 0, -1];
    world.set(8, 4, 8, BLOCK.wood);
    for (; seconds < 3; seconds += STEP) {
      const { swung, took } = hammer.step(true, pointAt(8, 4, 8), { clicked: Math.round(seconds / STEP) % 4 === 0, held: true }, IDLE, STEP);
      swings += Number(swung);
      if (took) landed = seconds;
    }
    expect(swings).toBeLessThanOrEqual(Math.ceil(3 / tuning.hammerRepeat));
    expect(swings).toBeGreaterThan(4);
    expect(landed).toBeGreaterThan(0.1);
  });
  it('drops a blow that was on its way when it is put away', () => {
    const { hammer, world } = start();
    world.set(8, 4, 8, BLOCK.wood);
    hammer.step(true, pointAt(8, 4, 8), { clicked: true, held: true }, IDLE, STEP);
    for (let i = 0; i < 30; i++) hammer.step(false, null, IDLE, IDLE, STEP);
    for (let i = 0; i < 30; i++) hammer.step(true, pointAt(8, 4, 8), IDLE, IDLE, STEP);
    expect(world.get(8, 4, 8)).toBe(BLOCK.wood);
  });
  it('has the last place on the hotbar, and the builder leaves it alone', () => {
    const slot = PLACEABLE.length + WEAPONS.length;
    expect([toolIn(slot), weaponIn(slot), toolIn(slot - 1), toolIn(0)]).toEqual(['hammer', null, null, null]);
    expect(TOOLS).toHaveLength(1);
    const { world } = start();
    world.set(8, 4, 8, BLOCK.glass);
    const builder = createBuilder(world, tuning);
    const click = { clicked: true, held: true };
    const player = { x: 1, y: 4, z: 1 } as Parameters<typeof builder.step>[0];
    expect(builder.step(player, pointAt(8, 4, 8), { breaking: click, placing: click, slot, shape: 'full', lighting: false, heart: IDLE, raid: false }, STEP)).toBe(null);
    expect(world.get(8, 4, 8)).toBe(BLOCK.glass);
  });
});
