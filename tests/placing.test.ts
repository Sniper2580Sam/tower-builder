import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { type Aim, aheadOf, createReadyMade, kitFor, putDown, type Spot, spotFor, spotWords } from '../src/players/ready';
import { BIOME_NAMES } from '../src/world/biomes';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { blockIndex, CHUNK, HEIGHT, type Land } from '../src/world/generate';
import { READY, type Ready } from '../src/world/kit/ready';
import { World } from '../src/world/world';

const FLOOR = 20;
const flat: Land = {
  chunk: () => {
    const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    for (let y = 0; y < FLOOR; y++) for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) cells[blockIndex(x, y, z)] = BLOCK.dirt;
    return cells;
  },
  start: () => ({ x: 0.5, y: FLOOR, z: 0.5 }),
};
const me = { x: 0.5, y: FLOOR, z: 0.5, wide: 0.6, tall: 1.8 };
/** Looking at the ground about `far` blocks away. Yaw 0 is towards -z. */
const looking = (far: number, yaw = 0, more: Partial<Aim> = {}): Aim => ({ eye: { x: 0.5, y: FLOOR + 1.6, z: 0.5, yaw, pitch: -Math.atan2(1.6, far) }, player: me, people: [], keeps: () => false, biomeAt: () => 'heartlands', ...more });
const at = (world: World, kind: Ready, aim = looking(20), turns = 0) => spotFor(world, kind, turns, aim, tuning);
/** Looking almost straight down at the ground at x, z from high above it. */
const towards = (x: number, z: number): Aim => {
  const eye = { x: x + 0.5, y: FLOOR + 31, z: z + 2.5 };
  return looking(1, 0, { eye: { ...eye, yaw: 0, pitch: -Math.atan2(31, 2) }, player: { ...me, ...eye, y: FLOOR + 29.4 } });
};
/** Everything that falls over the next ten seconds. */
function falls(world: World, changed: Parameters<ReturnType<typeof createCollapses>['changed']>[0]): number {
  const collapses = createCollapses(world, tuning);
  collapses.changed(changed);
  let fell = 0;
  for (let i = 0; i < 600; i++) { const { fell: now, broken } = collapses.step(1 / 60); fell += now.length + broken.length; }
  return fell;
}

describe('putting down a ready-made building', () => {
  it.each(READY.flatMap((kind) => BIOME_NAMES.map((biome) => [kind, biome] as const)))('a %s in the %s goes down whole and stays up', (kind, biome) => {
    const world = new World(flat);
    const spot = at(world, kind, looking(20, 0.3, { biomeAt: () => biome }), 1)!;
    expect(spot).toMatchObject({ kind, biome, y: FLOOR, why: null, joined: null });
    const changed = putDown(world, spot);
    const { cells } = kitFor(kind, biome, spot.way);
    expect(changed.length).toBeGreaterThanOrEqual(cells.length);
    for (const { x, y, z, block, form } of cells) expect([world.get(spot.x + x, spot.y + y, spot.z + z), world.form(spot.x + x, spot.y + y, spot.z + z)]).toEqual([block, form]);
    expect(falls(world, changed)).toBe(0);
  });
  it.each(READY)('a %s is never on top of the player, however close they point', (kind) => {
    const world = new World(flat);
    for (let yaw = 0; yaw < 6.3; yaw += 0.4) for (const turns of [0, 1]) expect(at(world, kind, looking(2, yaw), turns)?.why).toBeNull();
  });
  it('levels bumpy ground, and refuses steep ground', () => {
    const world = new World(flat);
    const { x: mx, z: mz } = at(world, 'house')!;
    // Two blocks higher on one side, and two lower on the other.
    for (let x = mx - 15; x <= mx + 15; x++) for (let z = mz - 12; z <= mz + 12; z++) { if (x > mx + 3) for (const y of [0, 1]) world.set(x, FLOOR + y, z, BLOCK.dirt); if (x < mx - 3) for (const y of [1, 2]) world.set(x, FLOOR - y, z, BLOCK.air); }
    const spot = at(world, 'house')!;
    expect(spot).toMatchObject({ y: FLOOR, why: null });
    const changed = putDown(world, spot);
    const { feet } = kitFor('house', 'heartlands', spot.way);
    for (const { x, z } of feet) for (let y = FLOOR - 3; y < FLOOR; y++) expect(world.get(spot.x + x, y, spot.z + z)).not.toBe(BLOCK.air);
    expect(falls(world, changed)).toBe(0);
    const cliff = new World(flat);
    for (let x = mx; x <= mx + 15; x++) for (let z = mz - 12; z <= mz + 12; z++) for (let y = 1; y < 12; y++) cliff.set(x + 2, FLOOR - y, z, BLOCK.air);
    expect(at(cliff, 'house')!.why).toBe('steep');
  });
  it('clears earth and leaves out of rooms and gateways, and refuses if anything else is in them', () => {
    for (const [kind, x, z] of [['gate', 0, 0], ['gate', -2, 2], ['tower', 0, 0], ['tower', -1, -5], ['house', 1, 1]] as const) {
      const fresh = () => { const world = new World(flat); const spot = at(world, kind)!; const [dx, dz] = spot.way === 1 ? [z, -x] : spot.way === 2 ? [-x, -z] : spot.way === 3 ? [-z, x] : [x, z]; return { world, spot, cell: { x: spot.x + dx, z: spot.z + dz } }; };
      const { world, spot, cell } = fresh();
      for (const up of [1, 2]) world.set(cell.x, FLOOR + up, cell.z, up === 1 ? BLOCK.dirt : BLOCK.oakLeaves);
      expect(spotFor(world, kind, 0, looking(20), tuning)).toMatchObject({ x: spot.x, z: spot.z, why: null });
      putDown(world, spot);
      for (const up of [1, 2]) expect([kind, up, world.get(cell.x, FLOOR + up, cell.z)]).toEqual([kind, up, BLOCK.air]);
      for (const [block, why] of [[BLOCK.stone, 'built'], [BLOCK.tnt, 'built'], [BLOCK.oakLog, 'tree']] as const) {
        const again = fresh();
        again.world.set(again.cell.x, FLOOR + 1, again.cell.z, block);
        expect(spotFor(again.world, kind, 0, looking(20), tuning)!.why).toBe(why);
      }
    }
  });
  it('never buries anyone in its foundations', () => {
    const world = new World(flat);
    const spot = at(world, 'house')!;
    const foot = kitFor('house', 'heartlands', spot.way).feet[0]!;
    const [x, z] = [spot.x + foot.x, spot.z + foot.z];
    for (let down = 1; down < 4; down++) world.set(x, FLOOR - down, z, BLOCK.air);
    const low = { ...me, x: x + 0.5, y: FLOOR - 3, z: z + 0.5 };
    expect(at(world, 'house')!.why).toBeNull();
    expect(at(world, 'house', looking(20, 0, { people: [low] }))!.why).toBe('someone');
    // In a dip just past the end of a wall, looking up at it to carry it on.
    const dip = new World(flat);
    const first = at(dip, 'wall')!;
    putDown(dip, first);
    for (let a = first.x + 7; a < first.x + 24; a++) for (let b = first.z - 6; b <= first.z + 6; b++) for (let down = 1; down < 5; down++) dip.set(a, FLOOR - down, b, BLOCK.air);
    const [player, to] = [{ ...me, x: first.x + 9.5, y: FLOOR - 4, z: first.z + 0.5 }, { x: first.x + 5.5, y: FLOOR + 2 }];
    const aim = looking(1, 0, { player, eye: { ...player, y: player.y + 1.6, yaw: Math.atan2(player.x - to.x, 0), pitch: Math.atan2(to.y - player.y - 1.6, player.x - to.x) } });
    const next = [0, 1, 2, 3].flatMap((turns) => spotFor(dip, 'wall', turns, aim, tuning) ?? []).filter(({ joined }) => joined);
    expect(next.length).toBeGreaterThan(0);
    for (const { why } of next) expect(why).toBe('you');
  });
  it('says what is in the way', () => {
    const fresh = () => { const world = new World(flat); return { world, spot: at(world, 'house')! }; };
    const withOne = (block: number, up = 0) => { const { world, spot } = fresh(); const foot = kitFor('house', 'heartlands', spot.way).feet[0]!; world.set(spot.x + foot.x, FLOOR + up, spot.z + foot.z, block); return spotFor(world, 'house', 0, looking(20), tuning)!.why; };
    expect(withOne(BLOCK.stone)).toBe('built');
    expect(withOne(BLOCK.oakLog)).toBe('tree');
    expect(withOne(BLOCK.water, -1)).toBe('water');
    expect(withOne(BLOCK.tallGrass)).toBeNull();
    expect(withOne(BLOCK.oakLeaves, 3)).toBeNull();
    const { world, spot } = fresh();
    const foot = kitFor('house', 'heartlands', spot.way).feet[0]!;
    expect(at(world, 'house', looking(20, 0, { people: [{ ...me, x: spot.x + foot.x + 0.5, z: spot.z + foot.z + 0.5 }] }))!.why).toBe('someone');
  });
  it('leaves the ground round the Heartstone alone', () => {
    const world = new World(flat);
    const { x, z, way } = at(world, 'wall')!;
    const foot = kitFor('wall', 'heartlands', way).feet[0]!;
    world.set(x + foot.x, FLOOR, z + foot.z, BLOCK.dirt);
    expect(at(world, 'wall')!.why).toBeNull();
    expect(at(world, 'wall', looking(20, 0, { keeps: () => true }))!.why).toBe('heart');
  });
  it('carries on a wall when they point near its end, even up its side or on ground that is a little higher', () => {
    for (const step of [0, 2]) for (const side of [-1, 1]) for (const up of [0, 5]) {
      const world = new World(flat);
      const first = at(world, 'wall')!;
      putDown(world, first);
      if (step) for (let a = 7; a < 30; a++) for (let b = -8; b <= 8; b++) for (let y = 0; y < step; y++) world.set(first.x + side * a, FLOOR + y, first.z + b, BLOCK.dirt);
      // Standing off past the end: looking at the ground just beyond it, or at the end of the wall itself.
      const end = first.x + side * 6;
      const eye = { x: end + side * 12, y: FLOOR + step + 1.6, z: first.z + 14 };
      const to = { x: end + (up ? -side : side * 2), y: FLOOR + (up || step), z: first.z + 0.5 };
      const [dx, dy, dz] = [to.x - eye.x, to.y - eye.y, to.z - eye.z];
      const aim = looking(1, 0, { eye: { ...eye, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }, player: { ...me, ...eye, y: FLOOR + step } });
      const next = [0, 1, 2, 3].map((turns) => spotFor(world, 'wall', turns, aim, tuning)!).find((one) => one.way === first.way)!;
      expect(next).toMatchObject({ why: null, y: FLOOR, z: first.z, x: first.x + side * 12 });
      const changed = putDown(world, next);
      expect(falls(world, changed)).toBe(0);
    }
  });
  it.each(['corner', 'gate', 'tower'] as const)('joins a %s on to a wall, even with leaves over its end', (kind) => {
    const world = new World(flat);
    const first = at(world, 'wall')!;
    putDown(world, first);
    for (let x = 6; x < 9; x++) for (let z = -3; z <= 3; z++) for (let y = 7; y < 10; y++) if (!world.get(first.x + x, FLOOR + y, first.z + z)) world.set(first.x + x, FLOOR + y, first.z + z, BLOCK.oakLeaves);
    const eye = { x: first.x + 22, y: FLOOR + 1.6, z: first.z + 16 };
    const aim = looking(1, 0, { eye: { ...eye, yaw: Math.atan2(eye.x - first.x - 7.5, eye.z - first.z - 0.5), pitch: -0.08 }, player: { ...me, ...eye, y: FLOOR } });
    const joins = [0, 1, 2, 3].map((turns) => spotFor(world, kind, turns, aim, tuning)!).filter(({ joined }) => joined);
    expect(joins.length).toBeGreaterThan(0);
    for (const join of joins) expect(join).toMatchObject({ y: FLOOR, why: null });
    expect(falls(world, putDown(world, joins[0]!))).toBe(0);
  });
  it('puts down one for each click, and none while nothing is chosen', () => {
    const world = new World(flat);
    const ready = createReadyMade(world, tuning, () => false, () => 'heartlands');
    expect(ready.step(null, true, looking(20), 1 / 60)).toEqual({ put: null, changed: [] });
    expect(ready.step({ kind: 'tower', turns: 0 }, false, looking(20), 1 / 60).put).toBeNull();
    expect(ready.spot).toMatchObject({ kind: 'tower', why: null });
    expect(ready.step({ kind: 'tower', turns: 0 }, true, looking(20), 1 / 60).put).toMatchObject({ kind: 'tower' } satisfies Partial<Spot>);
    // Nothing is offered until they look away, and a double click doesn't count.
    expect([ready.resting, ready.spot]).toEqual([true, null]);
    expect(ready.step({ kind: 'tower', turns: 0 }, true, looking(20, 1.5), 1 / 60).put).toBeNull();
    expect(ready.resting).toBe(false);
    for (let i = 0; i < 31; i++) ready.step({ kind: 'tower', turns: 0 }, false, looking(20, 1.5), 1 / 60);
    expect(ready.step({ kind: 'tower', turns: 0 }, true, looking(20, 1.5), 1 / 60).put).not.toBeNull();
  });
  it('turns itself to join the end of a wall, whichever way the player has turned it', () => {
    for (const kind of ['wall', 'corner', 'gate', 'tower'] as const) for (const turns of [0, 1, 2, 3]) {
      const world = new World(flat);
      const first = at(world, 'wall')!;
      putDown(world, first);
      const next = spotFor(world, kind, turns, towards(first.x + 8, first.z), tuning)!;
      expect(next.joined, `${kind} ${turns}`).not.toBeNull();
      expect(next.why).toBeNull();
    }
  });
  it.each([1, 2, 5, 7, 11, 12])('makes a wall %i long to fit a gap that size, and nobody can get through', (gap) => {
    const world = new World(flat);
    const first = at(world, 'wall')!;
    putDown(world, first);
    const second = { ...first, x: first.x + 12 + gap };
    putDown(world, second);
    const next = spotFor(world, 'wall', 0, towards(first.x + 6 + gap / 2, first.z), tuning)!;
    expect(next).toMatchObject({ size: [gap, 12], closes: true, why: null });
    const changed = putDown(world, next);
    expect(falls(world, changed)).toBe(0);
    // The first wall faces away from the player, so it runs from 5 before its middle to 6 after.
    for (let x = first.x - 5; x <= second.x + 6; x++) {
      expect(world.get(x, FLOOR, first.z), `${x}`).not.toBe(BLOCK.air);
      expect(world.get(x, FLOOR + 6, first.z), `${x}`).not.toBe(BLOCK.air);
      for (const z of [0, 1]) expect(world.get(x, FLOOR + 7, first.z + z), `${x}`).toBe(BLOCK.air);
    }
  });
  it('says when a gap is too short for a gate, and never makes anything longer', () => {
    const world = new World(flat);
    const first = at(world, 'wall')!;
    putDown(world, first);
    putDown(world, { ...first, x: first.x + 19 });
    expect(spotFor(world, 'gate', 0, towards(first.x + 9, first.z), tuning)!.why).toBe('narrow');
    const wide = new World(flat);
    putDown(wide, first);
    putDown(wide, { ...first, x: first.x + 27 });
    expect(spotFor(wide, 'wall', 0, towards(first.x + 7, first.z), tuning)).toMatchObject({ size: [12, 12], closes: false, why: null, over: null });
  });
  it('stops a wall short of anything else that has been built', () => {
    const world = new World(flat);
    const first = at(world, 'wall')!;
    putDown(world, first);
    for (let y = 0; y < 4; y++) for (let z = -4; z <= 4; z++) world.set(first.x + 16, FLOOR + y, first.z + z, BLOCK.stone);
    const next = spotFor(world, 'wall', 0, towards(first.x + 8, first.z), tuning)!;
    expect(next).toMatchObject({ size: [9, 12], closes: false, why: null, over: null });
    putDown(world, next);
    expect(world.get(first.x + 15, FLOOR, first.z)).not.toBe(BLOCK.air);
  });
  it.each([[12, 12], [7, 12], [4, 9], [11, 5], [4, 4], [6, 11]])('closes a corner %i by %i', (a, b) => {
    // Two walls that would meet at a corner, and the corner that joins them.
    for (const way of [0, 1, 2, 3]) {
      const world = new World(flat);
      const middle = { x: 30, y: FLOOR, z: -30 };
      const corner = { kind: 'corner', biome: 'heartlands', way, size: [a, b], ...middle, joined: null, closes: false, why: null, over: null } satisfies Spot;
      const spin = (x: number, z: number): [number, number] => (way === 1 ? [z, -x] : way === 2 ? [-x, -z] : way === 3 ? [-z, x] : [x, z]);
      // One carries on to the west of it, and the other to the north.
      for (const [x, z, by] of [[6 - a - 6, 5, 0], [5, 6 - b - 7, 1]] as const) { const [dx, dz] = spin(x, z); putDown(world, { ...corner, kind: 'wall', size: [12, 12], way: (way + by) & 3, x: middle.x + dx, z: middle.z + dz }); }
      const [ex, ez] = spin(6 - a, 5);
      const next = spotFor(world, 'corner', 0, towards(middle.x + ex, middle.z + ez), tuning)!;
      expect(next, `${way}`).toMatchObject({ way, size: [a, b], x: middle.x, z: middle.z, closes: true, why: null });
      const changed = putDown(world, next);
      expect(falls(world, changed)).toBe(0);
    }
  });
  it('R makes a wall that joins another one shorter, and the next one starts at full length', () => {
    const world = new World(flat);
    const first = at(world, 'wall')!;
    putDown(world, first);
    const ready = createReadyMade(world, tuning, () => false, () => 'heartlands');
    const aim = towards(first.x + 8, first.z);
    const long = (turns: number, kind: Ready = 'wall', from = aim) => { ready.step({ kind, turns }, false, from, 1 / 60); return ready.spot?.size[0]; };
    expect([long(0), long(1), long(2), long(2), long(1)]).toEqual([12, 11, 10, 10, 11]);
    // All the way down to one, and round again.
    let turns = 1;
    for (let i = 0; i < 10; i++) long(turns = (turns + 1) & 3);
    expect(long(turns)).toBe(1);
    expect(long((turns + 1) & 3)).toBe(12);
    long((turns + 2) & 3);
    expect(ready.step({ kind: 'wall', turns: (turns + 2) & 3 }, true, aim, 1 / 60).put).toMatchObject({ size: [11, 12] });
    const on = towards(first.x + 20, first.z);
    expect(long((turns + 2) & 3, 'wall', on)).toBe(12);
  });
  // Two walls at right angles, put down by eye: one ends `a` short of where the corner's outside line is, and the other `b`.
  it.each([[1, 9], [3, 4], [0, 12], [2, 7], [9, 1], [4, 12], [12, 4], [12, 2], [1, 3], [3, 1], [2, 2], [0, 3]])('closes a corner even where the walls end only %i and %i from it', (a, b) => {
    const world = new World(flat);
    const middle = { x: 30, y: FLOOR, z: -30 };
    const wall = { kind: 'wall', biome: 'heartlands', size: [12, 12], y: FLOOR, joined: null, closes: false, why: null, over: null } as const;
    putDown(world, { ...wall, way: 0, x: middle.x - a, z: middle.z + 5 });
    putDown(world, { ...wall, way: 1, x: middle.x + 5, z: middle.z - b - 1 });
    const next = spotFor(world, 'corner', 0, towards(middle.x + 6, middle.z + 7), tuning)!;
    expect(next).toMatchObject({ x: middle.x, z: middle.z, closes: true, why: null, size: [Math.max(4, a), Math.max(4, b)] });
    expect(falls(world, putDown(world, next))).toBe(0);
    // You can walk right round the top, and there's no way through below.
    for (let i = -6; i <= 4; i++) for (const [x, z] of [[i, 4], [4, i]] as const) {
      const at = [middle.x + x, middle.z + z] as const;
      expect([x, z, world.get(at[0], FLOOR + 6, at[1]) !== BLOCK.air, world.get(at[0], FLOOR + 7, at[1]), world.get(at[0], FLOOR + 8, at[1])]).toEqual([x, z, true, BLOCK.air, BLOCK.air]);
      for (let y = 0; y < 6; y++) expect(world.get(at[0], FLOOR + y, at[1])).not.toBe(BLOCK.air);
    }
  });
  const first = { kind: 'wall', biome: 'heartlands', size: [12, 12], y: FLOOR, joined: null, closes: false, why: null, over: null, way: 0, x: 30, z: -30 } as const;
  it('only ever takes the place of the walls it joins, never of TNT or anything else that was built there', () => {
    for (const block of [BLOCK.air, BLOCK.tnt, BLOCK.ballista, BLOCK.wood, BLOCK.stone, BLOCK.lamp]) {
      const world = new World(flat);
      putDown(world, { ...first, way: 0, x: 28, z: -25 });
      putDown(world, { ...first, way: 1, x: 35, z: -33 });
      // On the walkway of the first wall, one block in from its end.
      world.set(32, FLOOR + 7, -26, block);
      expect(spotFor(world, 'corner', 0, towards(36, -23), tuning)).toMatchObject({ closes: true, why: block === BLOCK.air ? null : 'built' });
    }
    // With no second wall, whatever stands past the far end of a corner is in the way or isn't touched.
    const world = new World(flat);
    putDown(world, { ...first, way: 0, x: 24, z: -25 });
    for (let y = 0; y < 9; y++) for (let x = 31; x < 40; x++) world.set(x, FLOOR + y, -31, BLOCK.wood);
    const next = spotFor(world, 'corner', 0, towards(31, -23), tuning)!;
    const before = Array.from({ length: 81 }, (_, i) => world.get(31 + (i % 9), FLOOR + Math.floor(i / 9), -31));
    if (!next.why) putDown(world, next);
    expect(Array.from({ length: 81 }, (_, i) => world.get(31 + (i % 9), FLOOR + Math.floor(i / 9), -31))).toEqual(before);
  });
  it.each([3, 8, 13, 14, 18, 30])('a wall and then a corner always close up with another wall that is %i away', (away) => {
    const world = new World(flat);
    putDown(world, first);
    // It runs north from nine blocks up, along a line this far past the end of the first.
    putDown(world, { ...first, way: 1, x: 35 + away, z: -30 - 9 - 6 });
    let end = 36;
    for (let i = 0; i < 4; i++) {
      const corner = spotFor(world, 'corner', 0, towards(end, -30), tuning)!;
      if (corner.closes) { expect(corner.why).toBeNull(); expect(falls(world, putDown(world, corner))).toBe(0); return; }
      const wall = spotFor(world, 'wall', 0, towards(end, -30), tuning)!;
      expect(wall.why).toBeNull();
      putDown(world, wall);
      end += wall.size[0];
    }
    throw new Error('It never closed');
  });
  /** Two walls at right angles, one ending `here` and the other `there` from where the corner's outside lines cross. */
  const pair = (here: number, there: number, up = 0) => {
    const world = new World(flat);
    const middle = { x: 30, y: FLOOR, z: -30 };
    const wall = { ...first, x: middle.x - here, z: middle.z + 5 };
    putDown(world, wall);
    putDown(world, { ...wall, way: 1, x: middle.x + 5, y: FLOOR + up, z: middle.z - there - 1 });
    return { world, middle };
  };
  /** Joins them the way a player would, doing what the words say, starting with a wall or a corner from the end of the first. Returns false if they never meet. */
  const close = (here: number, there: number, start: 'wall' | 'corner'): boolean => {
    const { world, middle } = pair(here, there);
    const put = (kind: Ready, x: number, z: number): Spot => { const spot = spotFor(world, kind, 0, towards(x, z), tuning)!; if (!spot.why) putDown(world, spot); return spot; };
    let kind: Ready = start;
    for (let i = 0, left = here; i < 8; i++) {
      const [x, z] = [middle.x + 6 - left, middle.z + 5];
      const look = spotFor(world, kind, 0, towards(x, z), tuning)!;
      if (look.next === 'wallFirst') { kind = 'wall'; continue; }
      if (kind === 'wall') { const { size, next, why } = put('wall', x, z); if (why) return false; left -= size[0]; kind = next === 'corner' ? 'corner' : 'wall'; continue; }
      const { closes, why, size } = put('corner', x, z);
      if (why || closes) return !why;
      for (let n = 0, far = size[1]; n < 4; n++) { const wall = put('wall', middle.x + 5, middle.z + 6 - far - 1); if (wall.why) return false; if (wall.closes) return true; far += wall.size[0]; }
      return false;
    }
    return false;
  };
  it('closes two walls however far apart they are, starting with a corner', () => {
    const missed = [];
    // Any nearer than this, and the two walls are already inside each other.
    for (let here = 0; here <= 30; here += 1) for (const there of [0, 1, 3, 5, 9, 12, 13, 14, 20, 27]) if ((here > 2 || there > 2) && !close(here, there, 'corner')) missed.push([here, there]);
    expect(missed).toEqual([]);
  });
  it('and starting with a wall, if there is room for one', () => {
    const missed = [];
    for (let here = 5; here <= 30; here += 1) for (const there of [0, 1, 3, 5, 9, 12, 13, 14, 20, 27]) if (!close(here, there, 'wall')) missed.push([here, there]);
    expect(missed).toEqual([]);
  });
  it('says when a corner would miss the next wall, and what goes next', () => {
    const { world, middle } = pair(20, 15);
    const end = towards(middle.x - 14, middle.z + 5);
    expect(spotWords(spotFor(world, 'corner', 0, end, tuning)!, 'R')).toContain('A wall should go here first');
    const wall = spotFor(world, 'wall', 0, end, tuning)!;
    expect(spotWords(wall, 'R')).toBe('Joins the end of the wall, 12 long. A corner goes next');
    putDown(world, wall);
    expect(spotWords(spotFor(world, 'corner', 0, towards(middle.x - 2, middle.z + 5), tuning)!, 'R')).toContain('In line with the next wall');
  });
  it('puts a building at the same height as the nearest wall, or says how far out it is', () => {
    for (const up of [-7, -5, -1, 1, 5, 6]) {
      const world = new World(flat);
      putDown(world, { ...first, x: 0, z: -44, y: FLOOR - up });
      for (const [kind, turns] of [['wall', 1], ['tower', 0], ['corner', 2]] as const) {
        const spot = at(world, kind, looking(20), turns)!;
        // Five blocks of digging and nine of filling are allowed.
        if (up <= 5) { expect([up, kind, spot.y, spot.why]).toEqual([up, kind, FLOOR - up, null]); expect(spotWords(spot, 'R')).toBe(''); }
        else { expect(spot).toMatchObject({ y: FLOOR, why: null, above: up }); expect(spotWords(spot, 'R')).toBe("6 blocks higher than the nearest wall, so they can't meet"); }
      }
      expect(at(world, 'house')!.y).toBe(FLOOR);
    }
    // Only walls count: not a tower's roof, a house or anything else that's tall.
    for (const kind of ['tower', 'house'] as const) {
      const world = new World(flat);
      putDown(world, { ...first, kind, x: 0, z: -44 });
      expect(at(world, 'wall')!.y, kind).toBe(FLOOR);
    }
    const world = new World(flat);
    for (let x = -10; x < 10; x++) for (let y = 0; y < 9; y++) for (let z = -48; z < -44; z++) world.set(x, FLOOR - 2 + y, z, BLOCK.stone);
    expect(at(world, 'wall')!.y).toBe(FLOOR);
  });
  it("points through grass and flowers at what's behind them", () => {
    const world = new World(flat);
    const [x, z] = [0, -14];
    putDown(world, { ...first, x: x - 6, z });
    const eye = { x: 1.5, y: FLOOR + 1.6, z: 0.5 };
    const to = { x: x + 1 + 0.5, y: FLOOR + 0.05, z: z + 0.5 };
    const aim = looking(1, 0, { eye: { ...eye, yaw: Math.atan2(eye.x - to.x, eye.z - to.z), pitch: Math.atan2(to.y - eye.y, Math.hypot(to.x - eye.x, to.z - eye.z)) }, player: { ...me, ...eye, y: FLOOR } });
    expect(spotFor(world, 'wall', 0, aim, tuning)!.joined).not.toBeNull();
    for (let px = -6; px < 10; px++) for (let pz = -13; pz < -1; pz++) world.set(px, FLOOR, pz, BLOCK.tallGrass);
    expect(spotFor(world, 'wall', 0, aim, tuning)).toMatchObject({ why: null });
    expect(spotFor(world, 'wall', 0, aim, tuning)!.joined).not.toBeNull();
  });
  it('never knocks a tower down to make room for a corner', () => {
    for (let here = 0; here <= 6; here++) for (const there of [1, 5, 12, 15]) for (const swap of [false, true]) {
      const world = new World(flat);
      const middle = { x: 30, y: FLOOR, z: -30 };
      putDown(world, { ...first, kind: swap ? 'wall' : 'tower', x: middle.x - here, z: middle.z + 5 });
      putDown(world, { ...first, kind: swap ? 'tower' : 'wall', way: 1, x: middle.x + 5, z: middle.z - there - 1 });
      const spot = spotFor(world, 'corner', 0, towards(middle.x + 6 - here, middle.z + 5), tuning)!;
      if ((swap ? there : here) < 4) { expect([here, there, swap, spot.why]).toEqual([here, there, swap, Math.max(here, there) > 4 ? 'tower' : spot.why ?? 'something']); continue; }
      if (spot.why) { expect([here, there, swap, spot.why]).toEqual([here, there, swap, null]); continue; }
      expect(falls(world, putDown(world, spot))).toBe(0);
    }
  });
  it('makes a wall shorter to stop before a tree', () => {
    const world = new World(flat);
    putDown(world, first);
    for (let y = 0; y < 6; y++) world.set(43, FLOOR + y, -30, BLOCK.oakLog);
    expect(spotFor(world, 'wall', 0, towards(38, -30), tuning)).toMatchObject({ size: [7, 12], why: null });
  });
  it('says what it will do', () => {
    const spot: Spot = { kind: 'wall', biome: 'heartlands', way: 0, size: [7, 12], x: 0, y: FLOOR, z: 0, joined: 'here', closes: true, why: null, over: null };
    expect(spotWords(spot, 'R')).toBe('Fits the gap, 7 long');
    expect(spotWords({ ...spot, closes: false }, 'R')).toBe('Joins the end of the wall, 7 long. R makes it shorter');
    expect(spotWords({ ...spot, kind: 'corner', size: [7, 10] }, 'R')).toBe('Closes the corner. Too short for steps');
    expect(spotWords({ ...spot, kind: 'corner', size: [7, 11] }, 'R')).toBe('Closes the corner');
    expect(spotWords({ ...spot, joined: null, closes: false }, 'R')).toBe('');
  });
  it('only turns a building once the player has clearly turned', () => {
    const quarter = Math.PI / 4;
    expect(aheadOf(quarter + 0.05, aheadOf(0))).toBe(aheadOf(0));
    expect(aheadOf(quarter + 0.3, aheadOf(0))).toBe(aheadOf(Math.PI / 2));
    expect(aheadOf(quarter - 0.05, aheadOf(Math.PI / 2))).toBe(aheadOf(Math.PI / 2));
  });
});
