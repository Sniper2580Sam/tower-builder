import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createBuilder, touchesPlayer } from '../src/players/build';
import { createPlayer } from '../src/players/player';
import { createTnt } from '../src/players/tnt';
import { BLOCK } from '../src/world/blocks';
import { type Cell, findFalling } from '../src/world/collapse';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { type Asked, canBeReached, createHeartstone, TALL, whyNot } from '../src/world/heartstone';
import { wildLand } from '../src/world/land';
import { World } from '../src/world/world';

const { air, rock, grass, stone, water, oakLog, oakLeaves, tallGrass, heartstone, tnt, ice } = BLOCK;
const ROOM = tuning.heartRoom;
const TOP = 20;

/** Flat grass with its surface at y 20. */
function field(): World {
  const cells = () => {
    const made = new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, CHUNK * CHUNK * (TOP - 1));
    return made.fill(grass, CHUNK * CHUNK * (TOP - 1), CHUNK * CHUNK * TOP);
  };
  return new World({ chunk: cells, start: () => ({ x: 0, y: TOP, z: 0 }) });
}
function box(world: World, block: number, [x0, y0, z0]: number[], [x1, y1, z1]: number[]): void {
  for (let x = x0!; x <= x1!; x++) for (let y = y0!; y <= y1!; y++) for (let z = z0!; z <= z1!; z++) world.set(x, y, z, block);
}
/** Water, or a gap if there's none, all the way round a square this far out. */
function ring(world: World, from: number, to: number, deep: number, block: number = air): void {
  for (let x = -to; x <= to; x++) for (let z = -to; z <= to; z++) {
    if (Math.max(Math.abs(x), Math.abs(z)) < from) continue;
    for (let y = TOP - deep; y < TOP; y++) world.set(x, y, z, block);
  }
}
const here = { x: 0, y: TOP, z: 0 };
const why = (world: World, at: Cell = here) => whyNot(world, at, ROOM);

describe('where the Heartstone can go', () => {
  it('goes on open ground, and on top of grass and flowers', () => {
    const world = field();
    expect(why(world)).toBeNull();
    world.set(0, TOP, 0, tallGrass);
    expect(why(world)).toBeNull();
  });
  it('needs its own space, and natural ground under it', () => {
    const world = field();
    world.set(0, TOP + 2, 0, stone);
    expect(why(world)).toBe('blocked');
    expect(why(world, { x: 5, y: TOP + 1, z: 5 })).toBe('ground');
    world.set(9, TOP, 9, stone);
    expect(why(world, { x: 9, y: TOP + 1, z: 9 })).toBe('ground');
    world.set(19, TOP, 9, oakLog);
    expect(why(world, { x: 19, y: TOP + 1, z: 9 })).toBe('ground');
  });
  it('needs clear sky, so not under a roof, a tree or the ground', () => {
    for (const block of [stone, oakLeaves, rock]) {
      const world = field();
      world.set(1, HEIGHT - 1, -1, block);
      expect(why(world)).toBe('sky');
    }
    const world = field();
    box(world, air, [-3, 5, -3], [3, 9, 3]);
    expect(why(world, { x: 0, y: 5, z: 0 })).toBe('sky');
    // Down a well that's open at the top.
    box(world, air, [-2, 9, -2], [2, TOP, 2]);
    expect(why(world, { x: 0, y: 5, z: 0 })).toBe('cut off');
  });
  it("can't be on a pillar, or anywhere raiders can't walk to", () => {
    const pillar = field();
    ring(pillar, 2, 6, 5);
    expect(why(pillar)).toBe('cut off');
    // A strip of land across the gap is enough, even one that dips and climbs.
    for (const [x, height] of [[2, 1], [3, 2], [4, 3], [5, 2], [6, 1]] as const) for (let y = TOP - 5; y < TOP - height; y++) pillar.set(x, y, 0, rock);
    expect(why(pillar)).toBeNull();
    const cliff = field();
    box(cliff, rock, [-4, TOP, -4], [4, TOP + 1, 4]);
    expect(why(cliff, { x: 0, y: TOP + 2, z: 0 })).toBe('cut off');
  });
  it("can't be cut off by deep water, but can be reached by wading or over ice", () => {
    const island = field();
    ring(island, 8, 12, 3, water);
    expect(why(island)).toBe('cut off');
    const shallow = field();
    ring(shallow, 8, 12, 1, water);
    expect(why(shallow)).toBeNull();
    const frozen = field();
    ring(frozen, 8, 12, 3, water);
    for (let x = -12; x <= 12; x++) frozen.set(x, TOP - 1, 8, ice);
    for (let z = 8; z <= 12; z++) frozen.set(0, TOP - 1, z, ice);
    expect(why(frozen)).toBeNull();
  });
  it('only counts the land, because walls can be broken through', () => {
    const world = field();
    for (let i = -6; i <= 6; i++) for (const [x, z] of [[i, -6], [i, 6], [-6, i], [6, i]] as const) for (let y = TOP; y < TOP + 9; y++) world.set(x, y, z, stone);
    expect(why(world)).toBeNull();
  });
  it('finds its way out of a maze of cliffs, and stays quick', () => {
    const world = field();
    for (let r = 4; r < ROOM; r += 4) for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      if (Math.max(Math.abs(x), Math.abs(z)) !== r || (x === (r % 8 ? r : -r) && z === 0)) continue;
      world.set(x, TOP, z, rock);
      world.set(x, TOP + 1, z, rock);
    }
    expect(why(world)).toBeNull();
    world.set(4, TOP, 0, rock);
    world.set(4, TOP + 1, 0, rock);
    expect(why(world)).toBe('cut off');
  });
  it('can go in most places on the real land, in every biome', () => {
    for (const biome of ['heartlands', 'highlands', 'coast', 'frostlands', 'badlands', 'forest'] as const) {
      const land = wildLand(3);
      const world = new World(land);
      const start = land.start(biome);
      let good = 0;
      let tried = 0;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const [x, z] = [Math.floor(start.x) + i * 9, Math.floor(start.z) + j * 9];
        let y = HEIGHT - 1;
        while (y > 0 && !world.isSolid(x, y - 1, z)) y--;
        if (world.isWater(x, y, z)) continue;
        tried++;
        if (!why(world, { x, y, z })) good++;
      }
      expect(good / tried, `${biome}: ${good} of ${tried}`).toBeGreaterThan(0.35);
    }
  });
});

const up = { clicked: false, held: false };
const click = { clicked: true, held: true };
const asked = (change: Partial<Asked> = {}): Asked => ({ key: up, placing: up, slot: 0, target: { block: { x: 0, y: TOP - 1, z: 0 }, front: here }, touches: () => false, ...change });

describe('carrying and placing it', () => {
  const placed = (world: World) => {
    const heart = createHeartstone(world, tuning, null);
    heart.step(asked({ key: click }), 0.02);
    return { heart, cells: heart.step(asked({ placing: click }), 0.02) };
  };
  it('starts in the pack, comes out with its key, and goes down with a click', () => {
    const world = field();
    const heart = createHeartstone(world, tuning, null);
    expect(heart.step(asked({ placing: click }), 0.02)).toEqual([]);
    heart.step(asked({ key: click }), 0.02);
    expect([heart.held, heart.spot, heart.refusal]).toEqual([true, here, null]);
    const cells = heart.step(asked({ placing: click }), 0.02);
    expect(cells).toHaveLength(TALL);
    expect([heart.at, heart.held]).toEqual([here, false]);
    for (const { x, y, z } of cells) expect(world.get(x, y, z)).toBe(heartstone);
    expect(findFalling(world, cells)).toEqual([]);
  });
  it('keeps the hands busy until the button that placed it is let go', () => {
    const heart = createHeartstone(field(), tuning, null);
    expect(heart.busy).toBe(false);
    heart.step(asked({ key: click }), 0.02);
    expect(heart.busy).toBe(true);
    expect(heart.step(asked({ placing: click }), 0.02)).toHaveLength(3);
    for (let i = 0; i < 30; i++) {
      expect(heart.busy).toBe(true);
      heart.step(asked({ placing: { clicked: false, held: true } }), 0.02);
    }
    heart.step(asked(), 0.02);
    expect(heart.busy).toBe(false);
  });
  it('goes back in the pack with its key, or by choosing a block', () => {
    const heart = createHeartstone(field(), tuning, null);
    heart.step(asked({ key: click }), 0.02);
    heart.step(asked({ key: click }), 0.02);
    expect(heart.held).toBe(false);
    heart.step(asked({ key: click }), 0.02);
    heart.step(asked({ slot: 3 }), 0.02);
    expect(heart.held).toBe(false);
  });
  it("won't go inside the player, or anywhere it isn't allowed", () => {
    const world = field();
    const heart = createHeartstone(world, tuning, null);
    heart.step(asked({ key: click }), 0.02);
    const player = createPlayer({ x: 0.5, y: TOP, z: 0.5 });
    expect(heart.step(asked({ placing: click, touches: (cell) => touchesPlayer(cell, player, tuning) }), 0.02)).toEqual([]);
    world.set(0, TOP + 8, 0, stone);
    expect(heart.step(asked({ placing: click }), 0.02)).toEqual([]);
    expect(heart.refusal).toBe('sky');
  });
  it("can't be broken, and neither can the ground right around it", () => {
    const world = field();
    const { heart } = placed(world);
    const builder = createBuilder(world, tuning, heart.keeps);
    const player = createPlayer({ x: 2.5, y: TOP, z: 2.5 });
    const dig = (x: number, y: number, z: number) => builder.step(player, { block: { x, y, z }, front: { x, y: y + 1, z }, side: 2, at: { x, y: y + 1, z } }, { breaking: click, placing: up, slot: 0, shape: 'full', lighting: false, heart: up }, 1);
    const g = tuning.heartGround;
    for (const [x, y, z] of [[0, TOP, 0], [0, TOP + 2, 0], [0, TOP - 1, 0], [g, TOP - 1, -g], [g, 3, 0]] as const) expect(dig(x, y, z)).toBeNull();
    expect(dig(g + 1, TOP - 1, 0)).not.toBeNull();
    // Walls and hills above the ground aren't kept.
    world.set(2, TOP, 0, stone);
    world.set(3, TOP, 0, rock);
    expect(dig(2, TOP, 0)).not.toBeNull();
    expect(dig(3, TOP, 0)).not.toBeNull();
  });
  it('comes through TNT unharmed, with its ground', () => {
    const world = field();
    const { heart } = placed(world);
    const collapses = createCollapses(world, tuning);
    const bombs = createTnt(world, collapses, tuning, heart.keeps);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [4, 4]] as const) { world.set(x, TOP, z, tnt); bombs.light({ x, y: TOP, z }); }
    let gone = 0;
    for (let i = 0; i < 300; i++) gone += bombs.step(1 / 60, collapses.step(1 / 60)).reduce((n, blast) => n + blast.gone.length, 0);
    // The last one is further out, so it digs a hole there.
    expect(gone).toBeGreaterThan(8);
    for (let y = 0; y < TALL; y++) expect(world.get(0, TOP + y, 0)).toBe(heartstone);
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) expect(world.get(x, TOP - 1, z)).toBe(grass);
    expect(canBeReached(world, here, ROOM)).toBe(true);
  });
  it('is packed up by holding its key while looking at it', () => {
    const world = field();
    const { heart } = placed(world);
    const looking = asked({ key: { clicked: false, held: true }, target: { block: { x: 0, y: TOP + 1, z: 0 }, front: { x: 1, y: TOP + 1, z: 0 } } });
    for (let t = 0; t < tuning.packUpTime * 0.8; t += 0.1) expect(heart.step(looking, 0.1)).toEqual([]);
    // Letting go starts again.
    heart.step(asked(), 0.1);
    expect(heart.packing).toBe(0);
    let gone: Cell[] = [];
    for (let t = 0; t < tuning.packUpTime + 0.2 && !gone.length; t += 0.1) gone = heart.step(looking, 0.1);
    expect(gone).toHaveLength(TALL);
    expect([heart.at, world.get(0, TOP, 0)]).toEqual([null, air]);
    // It doesn't come straight back out while the key is still down.
    heart.step(looking, 0.1);
    expect(heart.held).toBe(false);
  });
  it('carries on where a saved world left it, or is in the pack if it isn\'t there', () => {
    const world = field();
    placed(world);
    expect(createHeartstone(world, tuning, here).at).toEqual(here);
    expect(createHeartstone(world, tuning, { ...here, x: 7 }).at).toBeNull();
    expect(createHeartstone(field(), tuning, here).at).toBeNull();
  });
});
