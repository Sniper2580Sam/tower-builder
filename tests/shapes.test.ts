import { describe, expect, it } from 'vitest';
import { fromFile, newWorld, packChunk, toFile } from '../src/core/save';
import { restoreInto } from '../src/core/saver';
import tuning from '../src/data/tuning.json';
import { aim, createBuilder, type Hands, planFor, PLACEABLE } from '../src/players/build';
import { createPlayer, hitsBlock, movePlayer, type Player, STILL } from '../src/players/player';
import { BLOCK } from '../src/world/blocks';
import { type Cell, findFalling } from '../src/world/collapse';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { createLight } from '../src/world/light';
import { type Box, boxesAt, DOWN, FITTING, formOf, isForm, joins, SHAPE, type ShapeName, shapeOf, SIDE, UP } from '../src/world/shapes';
import { World } from '../src/world/world';

const { air, rock, stone, wood, iron, glass } = BLOCK;
const TOP = 10;
const flat = () => new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, CHUNK * CHUNK * TOP), start: () => ({ x: 0.5, y: TOP, z: 0.5 }) });
const names = Object.keys(SHAPE) as ShapeName[];
const forms = names.flatMap((name) => [0, 1, 2, 3].flatMap((way) => [false, true].map((flipped) => formOf(SHAPE[name], way, flipped))));
const describeForm = (form: number) => `${names[shapeOf(form)]} ${form >> 5}`;

/** Two blocks side by side and nothing else, and whether any part of one really touches or goes into the other. */
function reallyTouch(a: number, b: number, side: number): boolean {
  const [dx, dy, dz] = SIDE[side]!;
  const form = (x: number, y: number, z: number) => (x === 0 && y === 0 && z === 0 ? a : x === dx && y === dy && z === dz ? b : 0);
  const world = { form, joinable: (x: number, y: number, z: number) => (x === 0 && y === 0 && z === 0) || (x === dx && y === dy && z === dz) };
  const moved = ([x0, y0, z0, x1, y1, z1]: Box): Box => [x0 + dx * 16, y0 + dy * 16, z0 + dz * 16, x1 + dx * 16, y1 + dy * 16, z1 + dz * 16];
  const [mine, theirs] = [boxesAt(world, 0, 0, 0), boxesAt(world, dx, dy, dz).map(moved)];
  return mine.some((m) => theirs.some((t) => [0, 1, 2].every((i) => {
    const shared = Math.min(m[i + 3]!, t[i + 3]!) - Math.max(m[i]!, t[i]!);
    return i === side >> 1 ? shared >= -1e-9 : shared > 1e-9;
  })));
}

describe('how shapes touch', () => {
  // Fittings hang on to whatever is beside them, even across a small gap, so they're tested by themselves below.
  const firm = forms.filter((form) => !FITTING[form]);
  it('matches what can be seen, for every pair of shapes on every side', () => {
    const wrong: string[] = [];
    for (const a of firm) for (const b of firm) for (let side = 0; side < 6; side++) {
      if (joins(a, b, side) !== reallyTouch(a, b, side)) wrong.push(`${describeForm(a)} and ${describeForm(b)} on side ${side}: ${joins(a, b, side) ? 'joined, with a gap' : 'touching, but not joined'}`);
    }
    expect(wrong).toEqual([]);
  });
  it('is the same from either side', () => {
    for (const a of forms) for (const b of forms) for (let side = 0; side < 6; side++) expect(joins(a, b, side)).toBe(joins(b, a, side ^ 1));
  });
  it('lets fittings hang on to anything on any side, and draws them against what they stand on', () => {
    const fittings = forms.filter((form) => FITTING[form]);
    expect(fittings.length).toBeGreaterThan(50);
    for (const a of fittings) for (const b of forms) for (let side = 0; side < 6; side++) expect(joins(a, b, side)).toBe(true);
    // A lantern on a low slab stands on it instead of floating half a block up.
    const world = { form: (_x: number, y: number) => (y ? formOf(SHAPE.lantern) : formOf(SHAPE.slab)), joinable: (x: number, y: number, z: number) => !x && !z && y < 2 };
    expect(Math.min(...boxesAt(world, 0, 1, 0).map((box) => box[1]))).toBe(-8);
  });
  it('leaves a gap above a low slab, and under a high one', () => {
    const [low, high] = [formOf(SHAPE.slab), formOf(SHAPE.slab, 0, true)];
    expect([joins(low, 0, UP), joins(low, 0, DOWN), joins(high, 0, UP), joins(high, 0, DOWN)]).toEqual([false, true, true, false]);
    expect([joins(low, low, 0), joins(low, high, 0)]).toEqual([true, false]);
    // A post stretches down to it.
    expect(joins(low, formOf(SHAPE.post), UP)).toBe(true);
  });
  it('turns stairs round corners', () => {
    const world = flat();
    const put = (x: number, z: number, way: number) => world.set(x, TOP, z, stone, formOf(SHAPE.stairs, way));
    const volume = () => world.boxes(0, TOP, 0).reduce((sum, [x0, y0, z0, x1, y1, z1]) => sum + (x1 - x0) * (y1 - y0) * (z1 - z0), 0) / 4096;
    put(0, 0, 0);
    expect(volume()).toBe(0.75);
    put(0, -1, 1);
    expect(volume()).toBe(0.625);
    world.set(0, TOP, -1, air);
    put(0, 1, 1);
    expect(volume()).toBe(0.875);
  });
});

describe('what shapes hold up', () => {
  const build = (world: World, list: [x: number, y: number, z: number, block: number, form?: number][]): Cell[] => list.map(([x, y, z, block, form]) => { world.set(x, TOP + y, z, block, form); return { x, y: TOP + y, z }; });
  const falls = (world: World, cells: Cell[]) => findFalling(world, cells).map(({ x, y, z }) => `${x},${y - TOP},${z}`).sort();
  const [post, along, across, slab] = [formOf(SHAPE.post), formOf(SHAPE.beam, 1), formOf(SHAPE.beam, 0), formOf(SHAPE.slab)];
  it('lets posts carry beams, and beams carry a floor', () => {
    const world = flat();
    const cells = build(world, [[0, 0, 0, wood, post], [0, 1, 0, wood, post], [4, 0, 0, wood, post], [4, 1, 0, wood, post],
      ...[0, 1, 2, 3, 4].map((x) => [x, 2, 0, wood, along] as [number, number, number, number, number]), [1, 3, 0, wood], [2, 3, 0, wood, slab]]);
    expect(falls(world, cells)).toEqual([]);
  });
  it("doesn't let a post hold the post beside it, or a beam reach sideways off its edge", () => {
    const world = flat();
    const cells = build(world, [[0, 0, 0, wood], [0, 1, 0, wood], [1, 1, 0, wood, post], [0, 1, 1, wood, across], [0, 1, 2, wood, across], [1, 1, 2, wood, across]]);
    expect(falls(world, cells)).toEqual(['1,1,0', '1,1,2']);
  });
  it('drops a block left floating above a slab, but not a post', () => {
    const world = flat();
    const cells = build(world, [[0, 0, 0, stone, slab], [0, 1, 0, stone], [3, 0, 0, stone, slab], [3, 1, 0, stone, post]]);
    expect(falls(world, cells)).toEqual(['0,1,0']);
  });
  it('lets iron reach eight blocks, and carry other things with it', () => {
    const world = flat();
    const cells = build(world, [[0, 0, 0, stone], [0, 1, 0, stone], ...Array.from({ length: 10 }, (_, i) => [i + 1, 1, 0, iron, along] as [number, number, number, number, number])]);
    expect(falls(world, cells)).toEqual(['10,1,0', '9,1,0']);
    // And taking away the far end of a long chain of support is noticed from far off.
    const wide = flat();
    build(wide, [[0, 0, 0, iron], ...Array.from({ length: 7 }, (_, i) => [i + 1, 0, 0, iron] as [number, number, number, number])]);
    for (let x = -1; x <= 9; x++) for (let y = 0; y < TOP; y++) if (x !== 0) wide.set(x, y, 0, air);
    wide.set(0, TOP - 1, 0, air);
    const gone: Cell[] = [];
    for (let y = 0; y < TOP; y++) for (const z of [0]) { wide.set(0, y, z, air); gone.push({ x: 0, y, z }); }
    expect(findFalling(wide, gone)).toHaveLength(8);
  });
  it('falls, lands and breaks by its weight, and keeps its shape on the way down', () => {
    const force = (form: number) => {
      const world = flat();
      const collapses = createCollapses(world, tuning);
      const [cell] = build(world, [[0, 9, 0, stone, form]]);
      collapses.changed([cell!], 0);
      const { fell } = collapses.step(1 / 60);
      expect(fell[0]?.form ?? 0).toBe(form);
      expect(collapses.pieces[0]!.form ?? 0).toBe(form);
      for (let i = 0; i < 200; i++) { const { landed } = collapses.step(1 / 60); if (landed[0]) return landed[0].force; }
      return 0;
    };
    expect(force(slab)).toBeCloseTo(force(0) / 2);
  });
});

describe('walking over shapes', () => {
  const walk = (world: World, from: Partial<Player>, yaw: number, seconds: number, each: (p: Player) => void = () => {}): Player => {
    let p = { ...createPlayer({ x: 0.5, y: TOP, z: 0.5 }), onGround: true, ...from };
    for (let i = 0; i < seconds * 60; i++) {
      p = movePlayer(p, { forward: 1, right: 0, jump: false, sprint: false, crouch: false, yaw }, world.isSolid, tuning, 1 / 60, world.isWater, world.boxes);
      expect(hitsBlock(p, world.isSolid, tuning, world.boxes)).toBe(false);
      each(p);
    }
    return p;
  };
  const stairs = (world: World) => { for (let i = 0; i < 6; i++) for (let x = -1; x <= 2; x++) { for (let y = 0; y < i; y++) world.set(x, TOP + y, -2 - i, stone); world.set(x, TOP + i, -2 - i, stone, formOf(SHAPE.stairs, 0)); for (let z = -8; z > -14; z--) world.set(x, TOP + 5, z, stone); } };
  it('climbs stairs without jumping, without the view jerking', () => {
    const world = flat();
    stairs(world);
    let view = TOP;
    const end = walk(world, {}, 0, 2.3, (p) => { expect(p.y - p.lag - view).toBeLessThan(0.2); view = p.y - p.lag; });
    expect(end.y).toBeCloseTo(TOP + 6);
    expect(end.z).toBeLessThan(-8);
  });
  it('walks down them without leaving the ground', () => {
    const world = flat();
    stairs(world);
    let airborne = 0;
    const end = walk(world, { y: TOP + 6, z: -10.5 }, Math.PI, 2.4, (p) => { if (!p.onGround) airborne++; });
    expect(end.y).toBeCloseTo(TOP);
    expect(airborne).toBe(0);
  });
  it('steps onto a slab, but not onto a full block', () => {
    const world = flat();
    world.set(0, TOP, -2, stone, formOf(SHAPE.slab));
    expect(walk(world, {}, 0, 0.45).y).toBeCloseTo(TOP + 0.5);
    world.set(0, TOP, -2, stone);
    const stopped = walk(world, {}, 0, 1);
    expect([stopped.y, stopped.z]).toEqual([TOP, expect.closeTo(-1 + tuning.playerWidth / 2)]);
  });
  it('is stopped by a half wall where it really is', () => {
    const world = flat();
    for (const y of [TOP, TOP + 1]) world.set(0, y, -2, stone, formOf(SHAPE.half, 0));
    expect(walk(world, {}, 0, 1).z).toBeCloseTo(-1.5 + tuning.playerWidth / 2);
    for (const y of [TOP, TOP + 1]) world.set(0, y, -2, stone, formOf(SHAPE.half, 2));
    expect(walk(world, {}, 0, 1).z).toBeCloseTo(-1 + tuning.playerWidth / 2);
  });
  it("won't step up where there's no headroom", () => {
    const world = flat();
    world.set(0, TOP, -2, stone, formOf(SHAPE.slab));
    world.set(0, TOP + 2, -2, stone);
    expect(walk(world, {}, 0, 1).y).toBe(TOP);
  });
});

describe('placing shapes', () => {
  const up = { clicked: false, held: false };
  const click = { clicked: true, held: true };
  const hands = (change: Partial<Hands>): Hands => ({ breaking: up, placing: click, slot: PLACEABLE.indexOf('stone'), shape: 'full', lighting: false, heart: up, raid: false, ...change });
  const plan = (world: World, at: Partial<Player>, yaw: number, pitch: number, shape: ShapeName) => {
    const target = aim({ ...createPlayer({ x: 0.5, y: TOP, z: 0.5 }), ...at }, yaw, pitch, world, tuning);
    return target && planFor(world, target, PLACEABLE.indexOf('stone'), shape, yaw);
  };
  it('faces stairs and half walls towards the player', () => {
    for (const [yaw, way] of [[0, 0], [Math.PI / 2, 1], [Math.PI, 2], [-Math.PI / 2, 3]] as const) {
      for (const shape of ['stairs', 'half'] as const) expect(plan(flat(), {}, yaw, -0.6, shape)?.form).toBe(formOf(SHAPE[shape], way));
    }
  });
  it('puts slabs and stairs high or low by where the player points', () => {
    const world = flat();
    for (let y = 0; y < 4; y++) world.set(0, TOP + y, -3, stone);
    // Just above and just below the middle of the second block up.
    expect(plan(world, {}, 0, -0.02, 'slab')?.form).toBe(formOf(SHAPE.slab, 0, true));
    expect(plan(world, {}, 0, -0.1, 'slab')?.form).toBe(formOf(SHAPE.slab));
    expect(plan(world, {}, 0, -0.02, 'stairs')?.form).toBe(formOf(SHAPE.stairs, 0, true));
    world.set(0, TOP + 3, 0, stone);
    expect(plan(world, {}, 0, Math.PI / 2 - 0.01, 'slab')?.form).toBe(formOf(SHAPE.slab, 0, true));
  });
  it('runs beams away from the wall they start on, and lays half walls against it', () => {
    const world = flat();
    for (let y = 0; y < 4; y++) world.set(-3, TOP + y, 0, stone);
    expect(plan(world, {}, Math.PI / 2, 0, 'beam')?.form).toBe(formOf(SHAPE.beam, 1));
    expect(plan(world, {}, Math.PI / 2, 0, 'half')?.form).toBe(formOf(SHAPE.half, 1));
  });
  it('makes a full block from two slabs, and aims past the empty part of one', () => {
    const world = flat();
    const player = createPlayer({ x: 0.5, y: TOP, z: 0.5 });
    const builder = createBuilder(world, tuning);
    const look = (pitch: number) => aim(player, 0, pitch, world, tuning);
    builder.step(player, look(-0.8), hands({ shape: 'slab' }), 1, 0);
    expect(world.form(0, TOP, -2)).toBe(formOf(SHAPE.slab));
    const again = look(-0.5)!;
    expect([again.block, again.side]).toEqual([{ x: 0, y: TOP, z: -2 }, UP]);
    builder.step(player, again, hands({ shape: 'slab' }), 1, 0);
    expect([world.get(0, TOP, -2), world.form(0, TOP, -2), world.get(0, TOP + 1, -2)]).toEqual([stone, 0, air]);
  });
  it('can go beside the player where a full block would be in the way', () => {
    const world = flat();
    const player = createPlayer({ x: 0.5, y: TOP, z: -1.2 });
    world.set(0, TOP, -3, stone);
    const target = { block: { x: 0, y: TOP, z: -3 }, front: { x: 0, y: TOP, z: -2 }, side: 4, at: { x: 0.5, y: TOP + 0.3, z: -2 } };
    const builder = createBuilder(world, tuning);
    expect(builder.step(player, target, hands({}), 1, 0)).toBeNull();
    expect(builder.step(player, target, hands({ shape: 'half' }), 1, 0)).not.toBeNull();
  });
});

describe('shapes everywhere else', () => {
  it('keeps the light out with slabs and stairs, and lets it past fences, posts and glass', () => {
    const under = (block: number, form: number) => {
      const world = flat();
      for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
        world.set(x, TOP + 4, z, block, form);
        if (Math.max(Math.abs(x), Math.abs(z)) === 9) for (let y = 0; y < 4; y++) world.set(x, TOP + y, z, stone);
      }
      return createLight(world).chunk(0, 0)[(TOP + 1) << 8]! >> 4;
    };
    expect([formOf(SHAPE.slab), formOf(SHAPE.slab, 0, true), formOf(SHAPE.stairs)].map((form) => under(stone, form))).toEqual([0, 0, 0]);
    expect([under(wood, formOf(SHAPE.fence)), under(glass, formOf(SHAPE.pane)), under(wood, formOf(SHAPE.beam))]).toEqual([15, 15, 15]);
  });
  it('comes back from a saved file with every shape as it was', () => {
    const world = flat();
    forms.forEach((form, i) => world.set(i - 40, TOP, 3, i % 2 ? wood : stone, form));
    world.set(0, TOP, 3, air);
    const save = { ...newWorld(1), chunks: new Map(world.takeEdits().map(({ cx, cz, changes }) => [`${cx},${cz}`, packChunk(changes)])) };
    const copy = flat();
    restoreInto(copy, fromFile(toFile(save)));
    for (let x = -41; x < 45; x++) expect([copy.get(x, TOP, 3), copy.form(x, TOP, 3)]).toEqual([world.get(x, TOP, 3), world.form(x, TOP, 3)]);
    expect(copy.form(0, TOP, 3)).toBe(0);
    expect(() => fromFile(toFile({ ...save, chunks: new Map([['0,0', packChunk([[5, stone | (31 << 8)]])]]) }))).toThrow(/newer/);
    expect([isForm(0), isForm(31), isForm(300), isForm(NaN)]).toEqual([true, false, false, false]);
  });
  it('forgets a shape when the block goes, and when its chunk is made again', () => {
    const world = flat();
    world.set(1, TOP, 1, stone, formOf(SHAPE.stairs, 2));
    world.forgetFarFrom(1000, 1000, 2);
    expect(world.form(1, TOP, 1)).toBe(formOf(SHAPE.stairs, 2));
    world.set(1, TOP, 1, stone);
    expect(world.form(1, TOP, 1)).toBe(0);
  });
});

describe('when a shape grows into someone', () => {
  const { fence: fenceShape, pane, wall, bars, half } = SHAPE;
  /** Presses into whatever is that way for a while, then stands still. */
  const pressed = (world: World, from: { x: number; z: number }, yaw: number): Player => {
    let p = createPlayer({ ...from, y: TOP });
    for (let i = 0; i < 90; i++) p = movePlayer(p, { ...STILL, forward: i < 60 ? 1 : 0, yaw }, world.isSolid, tuning, 1 / 60, undefined, world.boxes);
    return p;
  };
  const moved = (world: World, p: Player) => {
    let now = p;
    for (let i = 0; i < 30; i++) now = movePlayer(now, STILL, world.isSolid, tuning, 1 / 60, undefined, world.boxes);
    return Math.hypot(now.x - p.x, now.y - p.y, now.z - p.z);
  };
  it('never pushes them through a wall', () => {
    const world = flat();
    for (let z = -4; z <= 4; z++) for (let y = 0; y < 4; y++) world.set(2, TOP + y, z, stone);
    for (let x = -3; x <= 1; x++) world.set(x, TOP, 0, stone, formOf(wall));
    const p = pressed(world, { x: 1.4, z: 2 }, 0);
    world.set(0, TOP, 0, air);
    expect(moved(world, p)).toBeLessThan(0.15);
  });
  it('hardly moves anyone, whatever is built and broken round them', () => {
    const forms = [formOf(fenceShape), formOf(pane), formOf(wall), formOf(bars), formOf(half), formOf(half, 1), 0];
    let seed = 5;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let round = 0; round < 25; round++) {
      const world = flat();
      let p = createPlayer({ x: 0.5, y: TOP, z: 0.5 });
      for (let i = 0; i < 400; i++) {
        if (i % 4 === 0) {
          const [x, z] = [random(5) - 2, random(5) - 2];
          const form = forms[random(forms.length)]!;
          const clear = !boxesAt(world, x, TOP, z, form).some(([x0, , z0, x1, , z1]) => p.x + 0.3 > x + x0 / 16 && p.x - 0.3 < x + x1 / 16 && p.z + 0.3 > z + z0 / 16 && p.z - 0.3 < z + z1 / 16);
          if (random(3) === 0) world.set(x, TOP, z, air);
          else if (clear) world.set(x, TOP, z, random(2) ? stone : wood, form);
        }
        const before = p;
        p = movePlayer(p, { ...STILL, forward: 1, yaw: (random(8) * Math.PI) / 4 }, world.isSolid, tuning, 1 / 60, undefined, world.boxes);
        expect(Math.hypot(p.x - before.x, p.z - before.z)).toBeLessThan(0.45);
        expect(p.y).toBeLessThan(TOP + 0.6);
      }
    }
  });
});
