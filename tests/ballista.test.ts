import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { facing } from '../src/players/aim';
import { createBallistas, PIVOT } from '../src/players/ballista';
import { PLACEABLE, planFor } from '../src/players/build';
import { createFight, type Foe } from '../src/players/fight';
import { healthy } from '../src/players/health';
import { BLOCK } from '../src/world/blocks';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { World } from '../src/world/world';

const DT = 1 / 60;
const TOP = 30;
const AT = { x: 0, y: TOP, z: 0 };
const IDLE = { yaw: 0, pitch: 0, fire: false };
const up = { clicked: false, held: false };
const click = { clicked: true, held: true };
const still = { forward: 0, right: 0, jump: false, sprint: false, crouch: false, yaw: 0 };
const flat = () => new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK * TOP), start: () => ({ x: 0, y: TOP, z: 0 }) });
const someone = (x: number, z: number, more: Partial<Foe> = {}): Foe => ({ x, y: TOP, z, wide: 0.6, tall: 1.8, health: healthy(1000), ...more });

/** Flat ground with a ballista on it, and a way to let time pass. `move` is called every step. */
function field(foes: Foe[] = [], friends: Foe[] = []) {
  const world = flat();
  world.set(AT.x, AT.y, AT.z, BLOCK.ballista);
  const ballistas = createBallistas(world, tuning, [AT]);
  const fight = createFight(world.isSolid, foes, tuning, world.boxes);
  const shots: number[] = [];
  let now = 0;
  const run = (seconds: number, gunner = IDLE, move = () => {}) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      now += DT;
      move();
      const salvo = ballistas.step(foes, friends, foes, gunner, DT);
      salvo.shots.forEach(fight.loose);
      shots.push(...salvo.shots.map(() => now));
      fight.step({ x: 0, y: TOP + 50, z: 0, yaw: 0, pitch: 0 }, null, up, DT, friends);
    }
  };
  const man = () => ballistas.hold({ x: 0.5, y: TOP, z: 1.8 }, AT, click, still, true);
  return { world, ballistas, fight, shots, run, man };
}

describe('a ballista by itself', () => {
  it('turns to the nearest raider and shoots them, slowly', () => {
    const [near, far] = [someone(12, 4), someone(-20, 0)];
    const { run, shots } = field([far, near]);
    run(tuning.ballistaWaits * 3 + 1);
    expect(shots).toHaveLength(3);
    expect(shots[1]! - shots[0]!).toBeCloseTo(tuning.ballistaWaits, 0);
    expect(1000 - near.health.now).toBeCloseTo(tuning.ballistaHurt * 3);
    expect(far.health.now).toBe(1000);
  });
  it('hits someone running across, uphill or a long way off', () => {
    for (const [vx, vz, y] of [[4, 0, 0], [0, 4, 0], [-3, 3, 4], [0, 0, 8]] as const) {
      const one = someone(-3, -24, { y: TOP + y });
      const { run, shots } = field([one]);
      const start = { x: one.x, z: one.z };
      let t = 0;
      // Back and forth, so they stay in range. They turn round just after each shot has landed.
      run(tuning.ballistaWaits + 1, IDLE, () => { t += DT; one.x = start.x + vx * ((t % 6.9) - 3); one.z = start.z + vz * ((t % 6.9) - 3); });
      expect(shots).toHaveLength(1);
      expect(one.health.now, `${vx}, ${vz}, ${y}`).toBeLessThan(1000);
    }
  });
  it("doesn't shoot at anyone behind a wall, too far away, beaten, or right underneath it", () => {
    const behind = field([someone(0.5, -10)]);
    for (let x = -4; x <= 4; x++) for (let y = 0; y < 5; y++) behind.world.set(x, TOP + y, -5, BLOCK.stone);
    for (const { run, shots } of [behind, field([someone(0.5, -tuning.ballistaSees - 6)]), field([someone(0.5, -10, { health: { ...healthy(20), now: 0 } })]), field([someone(0.5, -1.2, { y: TOP - 8 })])]) {
      run(tuning.ballistaWaits + 2);
      expect(shots).toHaveLength(0);
    }
  });
  it('shoots over a wall one block high', () => {
    const one = someone(0.5, -12);
    const { world, run } = field([one]);
    for (let x = -4; x <= 4; x++) world.set(x, TOP, -1, BLOCK.stone);
    run(tuning.ballistaWaits + 1);
    expect(one.health.now).toBeLessThan(1000);
  });
  it('holds its fire while a player is in the way', () => {
    const [raider, player] = [someone(0.5, -14), someone(0.5, -6)];
    const { run, shots } = field([raider], [player]);
    run(tuning.ballistaWaits * 2);
    expect(shots).toHaveLength(0);
    player.x = 8;
    run(1);
    expect(shots).toHaveLength(1);
    expect(player.health.now).toBe(1000);
  });
  it('a bolt hurts a player who gets in front of it, as siege weapons do', () => {
    const player = someone(0.5, -6);
    const { ballistas, fight, run, man } = field([], [player]);
    man();
    run(tuning.ballistaLoads + 0.5, { yaw: 0, pitch: -0.05, fire: true });
    expect(ballistas.manned).not.toBeNull();
    expect(player.health.now).toBeLessThan(1000);
    expect(fight.arrows.every(({ with: by }) => by === 'ballista')).toBe(true);
  });
});

describe('a player on a ballista', () => {
  it('shoots much faster and harder, and beats any raider with one bolt', () => {
    const alone = tuning.ballistaHurt / tuning.ballistaWaits;
    const aimed = tuning.ballistaAimed / tuning.ballistaLoads;
    expect(aimed / alone).toBeGreaterThan(4);
    expect(tuning.ballistaAimed).toBeGreaterThanOrEqual(tuning.raiderHealth);
    const { run, man, shots } = field();
    man();
    run(tuning.ballistaLoads * 3 + 0.1, { ...IDLE, fire: true });
    expect(shots).toHaveLength(3);
  });
  it('hits what the middle of the view is on, near and far', () => {
    for (const away of [5, 9, 16, 30]) {
      const one = someone(0.5, -away);
      const { ballistas, run, man } = field([one]);
      man();
      // Points the view at their chest, from where the eyes are.
      let pitch = 0;
      for (let i = 0; i < 5; i++) { const eye = ballistas.eye(ballistas.manned!, 0, pitch); pitch = Math.atan2(TOP + 1.2 - eye.y, eye.z - one.z); }
      run(tuning.ballistaLoads + 1, { yaw: 0, pitch, fire: true });
      expect(1000 - one.health.now, `${away} away`).toBeCloseTo(tuning.ballistaAimed);
    }
  });
  it('sees from behind the bow, and never from inside a wall', () => {
    const { world, ballistas, man } = field();
    man();
    const open = ballistas.eye(ballistas.manned!, 0, 0);
    expect(open.z - 0.5).toBeGreaterThan(0.8);
    expect(open.y).toBeGreaterThan(TOP + PIVOT);
    for (let x = -1; x <= 1; x++) for (let y = 0; y < 4; y++) world.set(x, TOP + y, 1, BLOCK.stone);
    const shut = ballistas.eye(ballistas.manned!, 0, 0);
    expect(world.isSolid(Math.floor(shut.x), Math.floor(shut.y), Math.floor(shut.z))).toBe(false);
  });
  it('lets go with another click, or by walking off', () => {
    const { ballistas, man } = field();
    const beside = { x: 0.5, y: TOP, z: 1.8 };
    man();
    expect(ballistas.manned).not.toBeNull();
    ballistas.hold(beside, null, click, still, true);
    expect(ballistas.manned).toBeNull();
    // The button that let go can't build until it comes up.
    expect(ballistas.busy).toBe(true);
    ballistas.hold(beside, null, up, still, true);
    expect(ballistas.busy).toBe(false);
    // Walking up to it with the key still down doesn't let go straight away.
    const walking = { ...still, forward: 1 };
    ballistas.hold(beside, AT, click, walking, true);
    for (let i = 0; i < 30; i++) ballistas.hold(beside, null, up, walking, true);
    expect(ballistas.manned).not.toBeNull();
    ballistas.hold(beside, null, up, still, true);
    ballistas.hold(beside, null, up, walking, true);
    expect(ballistas.manned).toBeNull();
  });
  it('keeps a quick click from doing anything else, even if the button is up again by the end of the step', () => {
    const { ballistas, man } = field();
    const beside = { x: 0.5, y: TOP, z: 1.8 };
    man();
    ballistas.hold(beside, null, up, still, true);
    ballistas.hold(beside, null, { clicked: true, held: false }, still, true);
    expect(ballistas.manned).toBeNull();
    expect(ballistas.busy).toBe(true);
    ballistas.hold(beside, null, up, still, true);
    expect(ballistas.busy).toBe(false);
  });
  it('lets go if they go down, are thrown off, or it breaks', () => {
    const beside = { x: 0.5, y: TOP, z: 1.8 };
    const [down, thrown, broken] = [field(), field(), field()];
    for (const { man } of [down, thrown, broken]) man();
    down.ballistas.hold(beside, null, up, still, false);
    thrown.ballistas.hold({ x: 7, y: TOP, z: 1 }, null, up, still, true);
    broken.world.set(AT.x, AT.y, AT.z, BLOCK.air);
    broken.ballistas.changed([AT]);
    for (const { ballistas } of [down, thrown, broken]) expect(ballistas.manned).toBeNull();
    expect(broken.ballistas.all).toHaveLength(0);
  });
  it("can't reach one that's too far away, or anything else", () => {
    const { ballistas } = field();
    ballistas.hold({ x: 0.5, y: TOP, z: 6 }, AT, click, still, true);
    expect(ballistas.manned).toBeNull();
    ballistas.hold({ x: 0.5, y: TOP, z: 1.8 }, { x: 0, y: TOP - 1, z: 1 }, click, still, true);
    expect(ballistas.busy).toBe(false);
  });
});

describe('placing a ballista', () => {
  const slot = PLACEABLE.indexOf('ballista');
  const on = (world: World, x: number, y: number, z: number) => planFor(world, { block: { x, y: y - 1, z }, front: { x, y, z }, side: 2, at: { x: x + 0.5, y, z: z + 0.5 } }, slot, 'full', 0);
  it('needs something to stand on and room for its bow', () => {
    const world = flat();
    expect(on(world, 3, TOP, 3)).toMatchObject({ block: BLOCK.ballista, form: 0 });
    world.set(3, TOP + 1, 3, BLOCK.stone);
    expect(on(world, 3, TOP, 3)).toBeNull();
    world.set(6, TOP + 3, 6, BLOCK.stone);
    expect(planFor(world, { block: { x: 6, y: TOP + 3, z: 6 }, front: { x: 6, y: TOP + 3, z: 7 }, side: 4, at: { x: 6.5, y: TOP + 3.5, z: 7 } }, slot, 'full', 0)).toBeNull();
  });
  it('is found again when a saved world opens, in any corner of it', () => {
    const world = flat();
    const spots = [[5, TOP, 9], [-1, TOP + 2, -17], [300, 1, -400]] as const;
    for (const [x, y, z] of spots) world.set(x, y, z, BLOCK.ballista);
    world.set(5, TOP, 10, BLOCK.stone);
    const sorted = (cells: readonly { x: number; y: number; z: number }[]) => cells.map(({ x, y, z }) => `${x},${y},${z}`).sort();
    expect(sorted(world.placed(BLOCK.ballista))).toEqual(spots.map((s) => s.join()).sort());
    expect(createBallistas(world, tuning, world.placed(BLOCK.ballista)).all).toHaveLength(3);
  });
  it('faces the way the player was looking', () => {
    const world = flat();
    const ballistas = createBallistas(world, tuning);
    world.set(0, TOP, 0, BLOCK.ballista);
    ballistas.changed([AT], 1.2);
    expect(facing(ballistas.all[0]!.yaw, 0).x).toBeCloseTo(-Math.sin(1.2));
  });
});
