import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { type Aim, createReadyMade, kitFor, putDown, type Spot, spotFor } from '../src/players/ready';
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
    expect(spot).toMatchObject({ kind, biome, y: FLOOR, why: null, joined: false });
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
      expect(next).toMatchObject({ joined: true, why: null, y: FLOOR, z: first.z, x: first.x + side * 12 });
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
});
