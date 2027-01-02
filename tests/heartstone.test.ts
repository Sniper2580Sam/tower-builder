import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createBuilder, touchesPlayer } from '../src/players/build';
import { comeBack } from '../src/players/health';
import { createPlayer } from '../src/players/player';
import { createTnt } from '../src/players/tnt';
import { BLOCK } from '../src/world/blocks';
import { type Cell, findFalling } from '../src/world/collapse';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HALF, HEIGHT } from '../src/world/generate';
import { type Asked, beside, canBeReached, createHeartstone, settle, TALL, whyNot } from '../src/world/heartstone';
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
const why = (world: World, at: Cell = here) => whyNot(world, at, ROOM, tuning.heartGround);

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
  it('needs level ground right round it', () => {
    for (const [dx, dz] of [[1, 0], [-1, 1], [0, -1]] as const) {
      const edge = field();
      edge.set(dx, TOP - 1, dz, air);
      expect(why(edge)).toBe('uneven');
      const corner = field();
      corner.set(dx, TOP, dz, grass);
      expect(why(corner)).toBe('uneven');
    }
    // Only right round it. And walls and steps players have built can be as close as they like.
    const world = field();
    world.set(2, TOP, 0, grass);
    world.set(1, TOP, 0, stone);
    expect(why(world)).toBeNull();
  });
  it('goes to the nearest level ground when someone points at a step', () => {
    const world = field();
    // A step one block up, from x 3 onwards.
    box(world, grass, [3, TOP, -40], [40, TOP, 40]);
    expect(settle(world, { x: 2, y: TOP, z: 0 }, tuning)).toEqual({ at: { x: 1, y: TOP, z: 0 }, problem: null });
    expect(settle(world, { x: 3, y: TOP + 1, z: 0 }, tuning)).toEqual({ at: { x: 4, y: TOP + 1, z: 0 }, problem: null });
    // Not where the player is standing.
    expect(settle(world, { x: 2, y: TOP, z: 0 }, tuning, ({ x, z }) => x !== 1 || Math.abs(z) > 1).at).toEqual({ x: 0, y: TOP, z: 0 });
    // Level ground stays where it's pointed at.
    expect(settle(world, here, tuning)).toEqual({ at: here, problem: null });
  });
  it('moves away from the foot of a cliff too, however high', () => {
    const world = field();
    box(world, rock, [1, TOP, -40], [40, TOP + 7, 40]);
    expect(settle(world, here, tuning)).toEqual({ at: { x: -1, y: TOP, z: 0 }, problem: null });
  });
  it("says it's cut off, and doesn't look for long, where raiders can't get to any of it", () => {
    const pillar = field();
    ring(pillar, 8, 14, 5);
    pillar.set(1, TOP, 0, grass);
    expect(settle(pillar, here, tuning).problem).toBe('cut off');
  });
  it('only looks for level ground close by, and never goes anywhere it could not be placed', () => {
    const bumpy = field();
    for (let x = -12; x <= 12; x += 2) for (let z = -12; z <= 12; z++) bumpy.set(x, TOP, z, grass);
    expect(settle(bumpy, { x: 1, y: TOP, z: 0 }, tuning)).toEqual({ at: { x: 1, y: TOP, z: 0 }, problem: 'uneven' });
    // The nearest level ground has a cellar under it, so it goes the other way.
    const hollow = field();
    for (let z = -12; z <= 12; z++) hollow.set(0, TOP, z, grass);
    box(hollow, air, [3, TOP - 8, -12], [12, TOP - 5, 12]);
    const { at, problem } = settle(hollow, { x: 1, y: TOP, z: 0 }, tuning);
    expect(problem).toBeNull();
    expect(at).toEqual({ x: -2, y: TOP, z: 0 });
  });
  it('needs the ground it keeps to be solid right down, so nothing can bring it down later', () => {
    const world = field();
    // A cellar with a roof three blocks thick, off to one side.
    box(world, air, [3, TOP - 7, -2], [8, TOP - 4, 2]);
    expect(why(world)).toBe('hollow');
    expect(why(world, { ...here, x: -1 })).toBeNull();
    box(world, stone, [3, TOP - 7, -2], [8, TOP - 4, 2]);
    expect(why(world)).toBe('hollow');
  });
  it('says so when it would stand in water', () => {
    const world = field();
    world.set(0, TOP - 1, 0, water);
    expect(why(world, { x: 0, y: TOP - 1, z: 0 })).toBe('water');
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
        if (!settle(world, { x, y, z }, tuning).problem) good++;
      }
      expect(good / tried, `${biome}: ${good} of ${tried}`).toBeGreaterThan(0.35);
    }
  });
});

const up = { clicked: false, held: false };
const click = { clicked: true, held: true };
/** Standing a few blocks back, looking down at where they're pointing. */
const eye = { x: 0.5, y: TOP + 1.6, z: 4.5, yaw: 0, pitch: -0.4 };
const asked = (change: Partial<Asked> = {}): Asked => ({ eye, key: up, placing: up, slot: 0, target: { block: { x: 0, y: TOP - 1, z: 0 }, front: here }, touches: () => false, digging: false, raid: false, ...change });

describe('carrying and placing it', () => {
  const placed = (world: World) => {
    const heart = createHeartstone(world, tuning, null);
    heart.step(asked({ key: click }), 0.02);
    return { heart, cells: heart.step(asked({ placing: click }), 0.02) };
  };
  /** Holding it over a step one block up, from x 1 onwards, with the copy moved to x -1. */
  const atAStep = () => {
    const world = field();
    box(world, grass, [1, TOP, -40], [40, TOP, 40]);
    const heart = createHeartstone(world, tuning, null);
    heart.step(asked({ key: click }), 0.02);
    return { world, heart, standing: () => Array.from({ length: 13 }, (_, i) => i - 6).filter((x) => [TOP, TOP + 1].some((y) => world.get(x, y, 0) === heartstone && world.get(x, y + 2, 0) === heartstone)) };
  };
  it('goes where the copy is when it has been moved to level ground', () => {
    const { heart, standing } = atAStep();
    expect([heart.spot, heart.refusal]).toEqual([{ x: -1, y: TOP, z: 0 }, null]);
    heart.step(asked({ placing: click }), 0.02);
    expect(standing()).toEqual([-1]);
  });
  it('moves the copy when someone walks into it, and leaves it there when they walk off', () => {
    const { heart } = atAStep();
    const touches = ({ x }: Cell) => x === -1;
    heart.step(asked({ touches }), 0.02);
    const moved = heart.spot!;
    expect(moved.x).not.toBe(-1);
    for (let i = 0; i < 40; i++) heart.step(asked(), 0.02);
    expect(heart.spot).toEqual(moved);
    heart.step(asked({ placing: click }), 0.02);
    expect(heart.at).toEqual(moved);
  });
  it("never goes anywhere the copy wasn't shown, even if the land has just changed", () => {
    const { world, heart } = atAStep();
    world.set(-1, TOP - 1, 0, air);
    heart.step(asked({ placing: click }), 0.02);
    expect(heart.at).toBeNull();
    // The copy has moved, so they can see where it will go now.
    const next = heart.spot!;
    expect(whyNot(world, next, ROOM, tuning.heartGround)).toBeNull();
    heart.step(asked({ placing: up }), 0.02);
    heart.step(asked({ placing: click }), 0.02);
    expect(heart.at).toEqual(next);
  });
  it('notices within a moment if the land changes under the copy, or a better place turns up', () => {
    const { world, heart } = atAStep();
    world.set(-1, TOP - 1, 0, air);
    for (let i = 0; i < 20; i++) heart.step(asked(), 0.02);
    expect(whyNot(world, heart.spot!, ROOM, tuning.heartGround)).toBeNull();
    // Everywhere near is taken, and then it isn't.
    for (let i = 0; i < 20; i++) heart.step(asked({ touches: () => true }), 0.02);
    expect(heart.refusal).toBe('uneven');
    for (let i = 0; i < 20; i++) heart.step(asked(), 0.02);
    expect(heart.refusal).toBeNull();
  });
  it('only moves to places they can see', () => {
    // Standing right over the step with their back to the low side, so only the top of it is in view.
    const { heart } = atAStep();
    const away = { x: -0.5, y: TOP + 1.6, z: 0.5, yaw: -Math.PI / 2, pitch: -0.5 };
    heart.step(asked({ eye: away }), 0.02);
    expect(heart.spot!.x).toBeGreaterThan(0);
    // And never through a wall.
    const world = field();
    world.set(3, TOP, 0, grass);
    for (let z = -9; z <= 9; z++) for (let y = 0; y < 4; y++) world.set(0, TOP + y, z, stone);
    const walled = createHeartstone(world, tuning, null);
    const from = { x: 5.5, y: TOP + 1.6, z: 0.5, yaw: Math.PI / 2, pitch: -0.45 };
    const target = { block: { x: 2, y: TOP - 1, z: 0 }, front: { x: 2, y: TOP, z: 0 } };
    walled.step(asked({ key: click, eye: from, target }), 0.02);
    for (let i = 0; i < 20; i++) walled.step(asked({ eye: from, target }), 0.02);
    expect(walled.spot!.x).toBeGreaterThan(0);
  });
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
  it("won't go where the player is standing, and says why", () => {
    const heart = createHeartstone(field(), tuning, null);
    heart.step(asked({ key: click }), 0.02);
    expect(heart.step(asked({ placing: click, touches: () => true }), 0.02)).toEqual([]);
    expect([heart.refusal, heart.words(null, 'H')]).toEqual(['you', "You're standing in the way"]);
    heart.step(asked(), 0.02);
    expect(heart.refusal).toBeNull();
  });
  it("can't be taken out again and again fast enough to flash", () => {
    const heart = createHeartstone(field(), tuning, null);
    let shown = 0;
    for (let i = 0, was = false; i < 300; i++) {
      // Every step, either its key or a different block: whichever might bring it back.
      heart.step(asked(i % 2 ? { key: click, slot: i % 3 } : { slot: (i + 1) % 3 }), 1 / 60);
      if (heart.held && !was) shown++;
      was = heart.held;
    }
    expect(shown).toBeGreaterThan(3);
    expect(shown).toBeLessThanOrEqual(15);
  });
  it('goes back in the pack if anything ever brings it down', () => {
    const world = field();
    const { heart } = placed(world);
    world.set(0, TOP + 1, 0, air);
    expect(heart.step(asked(), 0.02)).toHaveLength(TALL - 1);
    expect([heart.at, world.get(0, TOP, 0), world.get(0, TOP + 2, 0)]).toEqual([null, air, air]);
    expect(heart.words(null, 'H')).toContain('back in your pack');
    heart.step(asked({ key: click }), 1);
    expect(heart.held).toBe(true);
  });
  it('takes damage, heals when left alone, and breaks back into the pack', () => {
    const world = field();
    const { heart } = placed(world);
    heart.hit(tuning.heartHealth / 4);
    heart.step(asked(), 0.02);
    expect([heart.strength, heart.lost]).toEqual([0.75, false]);
    expect(heart.state).toBe('attacked');
    // It says it's damaged until it starts to mend, and it's whole again at the end.
    const states = new Set<string>();
    for (let i = 0; i < 60 * (tuning.healAfter + 2); i++) { heart.step(asked(), 1 / 60); states.add(heart.state); }
    expect([...states]).toEqual(['attacked', 'hurt', 'mending']);
    for (let i = 0; i < 60 * (tuning.healAfter + 20); i++) heart.step(asked(), 1 / 60);
    expect([heart.strength, heart.state, heart.words(null, 'H')]).toEqual([1, 'whole', '']);
    heart.hit(tuning.heartHealth);
    expect(heart.step(asked(), 0.02)).toHaveLength(TALL);
    expect([heart.at, heart.lost, world.get(0, TOP, 0)]).toEqual([null, true, air]);
    expect(heart.words(null, 'H')).toContain('broke');
    heart.step(asked({ key: click }), 1);
    heart.step(asked({ placing: click }), 1);
    expect([heart.at, heart.strength, heart.lost]).toEqual([here, 1, false]);
  });
  it("can't be packed up while there are raiders about", () => {
    const { heart } = placed(field());
    const looking = { target: { block: here, front: here } };
    for (let i = 0; i < 200; i++) heart.step(asked({ key: { clicked: i === 0, held: true }, raid: true, ...looking }), 0.02);
    expect([heart.at, heart.packing]).toEqual([here, 0]);
    heart.step(asked({ key: click, raid: true, ...looking }), 0.02);
    expect(heart.words(here, 'H')).toContain('raiders');
    for (let i = 0; i < 200; i++) heart.step(asked({ key: { clicked: false, held: true }, ...looking }), 0.02);
    expect(heart.at).toBeNull();
  });
  it('says so when someone tries to dig the ground it keeps', () => {
    const { heart } = placed(field());
    const dig = (x: number) => { heart.step(asked({ digging: true, target: { block: { x, y: TOP - 1, z: 0 }, front: here } }), 0.02); return heart.words(null, 'H'); };
    expect(dig(4)).toBe('');
    expect(dig(3)).toBe('The Heartstone protects this ground');
    for (let i = 0; i < 100; i++) heart.step(asked(), 0.02);
    expect(heart.words(null, 'H')).toBe('');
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
    const hit = (x: number, y: number, z: number) => builder.step(player, { block: { x, y, z }, front: { x, y: y + 1, z }, side: 2, at: { x, y: y + 1, z } }, { breaking: click, placing: up, slot: 0, shape: 'full', lighting: false, heart: up, raid: false }, 1);
    /** As many hits as the toughest block takes. */
    const dig = (x: number, y: number, z: number) => { let gone = null; for (let i = 0; i < 24; i++) gone ??= hit(x, y, z); return gone; };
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
    for (let i = 0; i < 300; i++) { collapses.step(1 / 60); gone += bombs.step(1 / 60).reduce((n, blast) => n + blast.gone.length, 0); }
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

describe('coming back beside it', () => {
  const back = (world: World, at: Cell = here) => comeBack(beside(world, at), world.isSolid);
  it('is right next to it on open ground', () => {
    const { x, y, z } = back(field());
    expect([Math.max(Math.abs(x - 0.5), Math.abs(z - 0.5)), y]).toEqual([1, TOP]);
  });
  it('stays up there on the edge of a cliff, and never lands on top of a post', () => {
    const world = field();
    box(world, air, [1, TOP - 12, -30], [30, TOP - 1, 30]);
    box(world, air, [-30, TOP - 12, 1], [0, TOP - 1, 30]);
    box(world, stone, [-1, TOP, -1], [-1, TOP + 14, -1]);
    const { x, y, z } = back(world);
    expect(y).toBe(TOP);
    expect(x < 1 && z < 1).toBe(true);
  });
  it('is inside the keep built round it, or on top if there is no room at all', () => {
    const world = field();
    ring(world, 3, 3, 0);
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.max(Math.abs(x), Math.abs(z)) === 3) box(world, stone, [x, TOP, z], [x, TOP + 5, z]);
    expect(back(world).y).toBe(TOP);
    box(world, stone, [-2, TOP, -2], [2, TOP + 5, 2]);
    expect(back(world).y).toBe(TOP + 6);
  });
  it('stays in the world at its very edge, and always finishes', () => {
    for (const edge of [HALF - 1, -HALF]) {
      const { x, y } = back(field(), { x: edge, y: TOP, z: edge });
      expect(Math.abs(x)).toBeLessThan(HALF);
      expect(y).toBe(TOP);
    }
    expect(comeBack({ x: HALF + 3, y: TOP, z: 0 }, field().isSolid).y).toBeLessThanOrEqual(HEIGHT);
  });
});
