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
  it('carries on a wall from either end, even on ground that is a little higher', () => {
    for (const step of [0, 2]) for (const side of [-1, 1]) {
      const world = new World(flat);
      const first = at(world, 'wall')!;
      putDown(world, first);
      const along = first.way % 2 ? 'z' : 'x';
      if (step) for (let a = 7; a < 30; a++) for (let b = -8; b <= 8; b++) for (let y = 0; y < step; y++) world.set(along === 'x' ? first.x + side * a : first.x + b, FLOOR + y, along === 'x' ? first.z + b : first.z + side * a, BLOCK.dirt);
      // Aimed two blocks wide of where it should go.
      const eye = { x: first.x + side * 14 + 0.5, y: FLOOR + 30, z: first.z + 0.5 - 1, yaw: 0, pitch: -Math.PI / 2 + 0.001 };
      const next = spotFor(world, 'wall', 0, { ...looking(1), eye, player: { ...me, x: eye.x, y: eye.y - 1.6, z: eye.z + 60 } }, tuning)!;
      expect(next).toMatchObject({ joined: true, why: null, y: FLOOR, z: first.z });
      expect(Math.abs(next.x - first.x)).toBe(12);
      const changed = putDown(world, next);
      expect(falls(world, changed)).toBe(0);
    }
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
