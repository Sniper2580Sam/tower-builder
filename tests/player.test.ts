import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createPlayer, eyeOf, movePlayer, tallOf, type Moves, type Player } from '../src/players/player';
import type { IsSolid } from '../src/world/solid';
import { BLOCK } from '../src/world/blocks';
import { wildLand } from '../src/world/land';
import { World } from '../src/world/world';

const DT = 1 / 60;
const still: Moves = { forward: 0, right: 0, jump: false, sprint: false, crouch: false, yaw: 0 };
const flat: IsSolid = (_x, y) => y < 0;

function play(from: Player, moves: Partial<Moves>, seconds: number, world: IsSolid = flat, each?: (p: Player) => void): Player {
  let p = from;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    p = movePlayer(p, { ...still, ...moves }, world, tuning, DT);
    each?.(p);
  }
  return p;
}
const standing = play(createPlayer({ x: 0.5, y: 0, z: 0.5 }), {}, 0.1);
const speed = (p: Player) => Math.hypot(p.vx, p.vz);

describe('walking', () => {
  it('reaches walking speed, and sprints faster', () => {
    expect(speed(play(standing, { forward: 1 }, 1))).toBeCloseTo(tuning.walkSpeed, 1);
    expect(speed(play(standing, { forward: 1, sprint: true }, 1))).toBeCloseTo(tuning.sprintSpeed, 1);
  });
  it('is no faster diagonally, and cannot sprint backwards', () => {
    expect(speed(play(standing, { forward: 1, right: 1 }, 1))).toBeCloseTo(tuning.walkSpeed, 1);
    expect(speed(play(standing, { forward: -1, sprint: true }, 1))).toBeCloseTo(tuning.walkSpeed, 1);
  });
  it('goes the way the player is facing', () => {
    const ahead = play(standing, { forward: 1 }, 1);
    expect(ahead.z).toBeLessThan(-2);
    expect(ahead.x).toBeCloseTo(0.5);
    const left = play(standing, { forward: 1, yaw: Math.PI / 2 }, 1);
    expect(left.x).toBeLessThan(-2);
    const right = play(standing, { right: 1 }, 1);
    expect(right.x).toBeGreaterThan(2);
  });
  it('stops soon after letting go', () => {
    expect(speed(play(play(standing, { forward: 1 }, 1), {}, 0.5))).toBeLessThan(0.05);
  });
});

describe('jumping', () => {
  it('clears one block but not two, and lands again', () => {
    let top = 0;
    const up = movePlayer(standing, { ...still, jump: true }, flat, tuning, DT);
    const down = play(up, {}, 1.5, flat, (p) => { top = Math.max(top, p.y); });
    expect(top).toBeGreaterThan(1.25);
    expect(top).toBeLessThan(1.45);
    expect(down.y).toBe(0);
    expect(down.onGround).toBe(true);
  });
  it('can just clear a gap five wide from a sprint, but never one six wide', () => {
    /** Whether any moment to jump gets across. The gap starts at z = 0, and the player runs towards -z. */
    const clears = (wide: number) => {
      const gap: IsSolid = (_x, y, z) => y < 0 && (z >= 0 || z < -wide);
      // Starting from slightly different places tries every way the steps can line up with the edge.
      for (let start = 6; start < 6.12; start += 0.01) for (let wait = 40; wait < 75; wait++) {
        let p = play(createPlayer({ x: 0.5, y: 0, z: start }), { forward: 1, sprint: true }, wait * DT, gap);
        p = play(movePlayer(p, { ...still, forward: 1, sprint: true, jump: true }, gap, tuning, DT), { forward: 1, sprint: true }, 1.2, gap);
        if (p.y > -0.01) return true;
      }
      return false;
    };
    expect(clears(5)).toBe(true);
    expect(clears(6)).toBe(false);
  });
  it('only works from the ground', () => {
    const inAir = play(standing, { jump: true }, 0.1);
    expect(movePlayer(inAir, { ...still, jump: true }, flat, tuning, DT).vy).toBeLessThan(inAir.vy);
  });
  it('stops at a ceiling', () => {
    const room: IsSolid = (_x, y) => y < 0 || y === 2;
    play(standing, { jump: true }, 2, room, (p) => expect(p.y + tuning.playerHeight).toBeLessThanOrEqual(2.00001));
  });
});

describe('crouching', () => {
  const cliff: IsSolid = (x, y, z) => y < 0 && z >= 0 && x < 3;
  const low: Partial<Moves> = { crouch: true };
  it('is slower, and beats sprinting', () => {
    expect(speed(play(standing, { forward: 1, sprint: true, ...low }, 1))).toBeCloseTo(tuning.crouchSpeed, 1);
  });
  it('stops at an edge, whichever way it is reached', () => {
    for (const moves of [{ forward: 1 }, { forward: 1, right: 1 }, { right: 1 }]) {
      const p = play(standing, { ...moves, ...low }, 5, cliff);
      expect(p.y).toBe(0);
      expect(p.onGround).toBe(true);
    }
    expect(play(standing, { forward: 1, ...low }, 5, cliff).z).toBeLessThan(0);
    expect(play(standing, { forward: 1 }, 1, cliff).y).toBeLessThan(0);
  });
  it('stops at an edge even from a sprint', () => {
    const fast = play(createPlayer({ x: 0.5, y: 0, z: 6 }), { forward: 1, sprint: true }, 0.85, cliff);
    expect(fast.onGround).toBe(true);
    expect(play(fast, { forward: 1, sprint: true, ...low }, 3, cliff).y).toBe(0);
  });
  it('can still slide along an edge, and jump off it', () => {
    const edge = play(standing, { forward: 1, ...low }, 2, cliff);
    expect(play(edge, { forward: 1, right: -1, ...low }, 1, cliff).x).toBeLessThan(edge.x - 1);
    expect(play(edge, { forward: 1, jump: true, ...low }, 1, cliff).y).toBeLessThan(0);
  });
  it('falls if the ground goes', () => expect(play(play(standing, low, 0.2), low, 0.5, () => false).y).toBeLessThan(-1));
  it('only stands up where there is room', () => {
    const room: IsSolid = (_x, y) => y < 0 || y === 2;
    const hop = play(play(standing, low, 0.2), { ...low, jump: true }, 0.18, room);
    expect(hop.y + tuning.playerHeight).toBeGreaterThan(2);
    const letGo = play(hop, {}, DT, room);
    expect(letGo.crouched).toBe(true);
    play(hop, {}, 1, room, (p) => expect(p.y + tallOf(p, tuning)).toBeLessThanOrEqual(2.00001));
    const landed = play(hop, {}, 1, room);
    expect(landed.crouched).toBe(false);
    expect(landed.onGround).toBe(true);
  });
  it('lowers the eyes smoothly, and raises them again', () => {
    const half = play(standing, low, 0.06);
    expect(half.low).toBeGreaterThan(0.3);
    expect(half.low).toBeLessThan(0.7);
    expect(eyeOf(play(standing, low, 1), tuning)).toBeCloseTo(tuning.crouchEye);
    expect(eyeOf(play(play(standing, low, 1), {}, 1), tuning)).toBeCloseTo(tuning.eyeHeight);
  });
});

describe('forgiving jumps', () => {
  // Ground that ends at z = 0, with nothing below.
  const cliff: IsSolid = (_x, y, z) => y < 0 && z >= 0;
  const ahead: Partial<Moves> = { forward: 1 };
  /** Walks off the cliff, then goes on for this many seconds after the last step on the ground. */
  const offCliff = (after: number): Player => {
    let p = standing;
    while (p.onGround) p = play(p, ahead, DT, cliff);
    return play(p, ahead, after - DT, cliff);
  };
  const tap = (p: Player, world: IsSolid) => play(p, { jump: true }, DT, world);

  it('count just after stepping off a ledge, at full height', () => {
    let top = 0;
    play(tap(offCliff(tuning.lateJump - 2 * DT), cliff), {}, 0.6, cliff, (p) => { top = Math.max(top, p.y); });
    expect(top).toBeGreaterThan(1);
  });
  it('do not count any later', () => {
    expect(tap(offCliff(tuning.lateJump + 2 * DT), cliff).vy).toBeLessThan(0);
  });
  it('count when tapped just before landing, and only once', () => {
    const falling = (seconds: number) => {
      // Let go of jump, then tap it this long before landing.
      let p = play(standing, { jump: true }, DT);
      while (play(p, {}, seconds).onGround === false) p = play(p, {}, DT);
      return tap(p, flat);
    };
    let [jumps, before] = [0, -1];
    play(falling(tuning.earlyJump - 2 * DT), {}, 3, flat, ({ vy }) => {
      if (vy > 0 && before <= 0) jumps++;
      before = vy;
    });
    expect(jumps).toBe(1);
    expect(play(falling(tuning.earlyJump + 3 * DT), {}, 1, flat, (p) => expect(p.vy).toBeLessThanOrEqual(0)).onGround).toBe(true);
  });
  it('never give a second jump in the air, however fast jump is tapped', () => {
    for (const every of [2, 3, 5, 8]) for (const roof of [2, 99]) {
      const world: IsSolid = (x, y, z) => cliff(x, y, z) || y === roof;
      let p = play(standing, { jump: true }, DT, world);
      let down = false;
      for (let i = 0; i < 90; i++) {
        const { y } = p;
        p = play(p, { forward: 1, jump: i % every === 0 }, DT, world);
        if (p.onGround) break;
        if (down) expect(p.y).toBeLessThanOrEqual(y);
        down ||= p.y < y;
      }
    }
  });
  it('do not add to being thrown upwards', () => {
    const thrown = { ...offCliff(DT), vy: 3 };
    expect(tap(thrown, cliff).vy).toBeLessThan(3);
  });
  it('do not happen when jump was held and let go before landing', () => {
    let p = play(standing, { jump: true }, DT);
    while (!play(p, {}, 3 * DT).onGround) p = play(p, { jump: true }, DT);
    play(p, {}, 1, flat, ({ vy }) => expect(vy).toBeLessThanOrEqual(0));
  });
  it('still hop over and over with jump held', () => {
    let landings = 0;
    play(standing, { jump: true }, 3, flat, (p) => { if (p.onGround) landings++; });
    expect(landings).toBeGreaterThan(3);
  });
});

describe('blocks', () => {
  const wall: IsSolid = (_x, y, z) => y < 0 || (z === -3 && y < 3);
  it('stop the player, who can still slide along them', () => {
    const p = play(standing, { forward: 1, right: 1, sprint: true }, 2, wall);
    expect(p.z).toBeCloseTo(-2 + tuning.playerWidth / 2, 3);
    expect(p.x).toBeGreaterThan(4);
  });
  it('hold up a player at any speed, even one block thick', () => {
    const ledge: IsSolid = (_x, y) => y === 0;
    const p = play({ ...createPlayer({ x: 0.5, y: 200, z: 0.5 }), vy: -tuning.maxFallSpeed }, {}, 6, ledge);
    expect(p.y).toBe(1);
  });
  it('never trap the player or let them through, whatever they press', () => {
    const world = new World(wildLand(1));
    const spawn = world.land.start();
    // A doorway one block wide and a tunnel two high, close to the start.
    const box = (x0: number, x1: number, y1: number, z0: number, z1: number, block: number) => {
      for (let x = x0; x <= x1; x++) for (let y = 0; y <= y1; y++) for (let z = z0; z <= z1; z++) world.set(Math.floor(spawn.x) + x, spawn.y + y, Math.floor(spawn.z) + z, block);
    };
    box(-3, 3, 3, -3, -3, BLOCK.stone);
    box(0, 0, 1, -3, -3, BLOCK.air);
    box(-3, 3, 2, 3, 5, BLOCK.stone);
    box(-3, 3, 1, 4, 4, BLOCK.air);
    const testArea = world.isSolid;
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let p = createPlayer(spawn);
    for (let i = 0; i < 3000; i++) {
      const moves = { forward: Math.round(random() * 2 - 1), right: Math.round(random() * 2 - 1), jump: random() > 0.4, sprint: random() > 0.5, crouch: random() > 0.7, yaw: random() * 7 };
      for (let step = 0; step < 15; step++) p = movePlayer(p, { ...still, ...moves }, testArea, tuning, DT, world.isWater);
      const half = tuning.playerWidth / 2 - 0.001;
      for (const [dx, dz] of [[-half, -half], [half, -half], [-half, half], [half, half]] as const) {
        for (const dy of [0.001, 0.9, tallOf(p, tuning) - 0.001]) {
          expect(testArea(Math.floor(p.x + dx), Math.floor(p.y + dy), Math.floor(p.z + dz))).toBe(false);
        }
      }
    }
  });
});

describe('swimming', () => {
  // A pool four deep, with a bank on the left that rises one block above the water.
  const pool: IsSolid = (x, y) => y < 0 || (x < 0 && y < 5);
  const isWater: IsSolid = (x, y) => x >= 0 && y >= 0 && y < 4;
  const swim = (from: Player, moves: Partial<Moves>, seconds: number) => {
    let p = from;
    for (let i = 0; i < seconds / DT; i++) p = movePlayer(p, { ...still, ...moves }, pool, tuning, DT, isWater);
    return p;
  };
  const inPool = { ...createPlayer({ x: 5, y: 3, z: 0 }), vy: -tuning.maxFallSpeed };
  it('breaks a fall, then sinks slowly to the bottom', () => {
    const p = swim(createPlayer({ x: 5, y: 8, z: 0 }), {}, 0.9);
    expect(p.y).toBeGreaterThan(0);
    expect(p.vy).toBeGreaterThan(-6);
    expect(swim(p, {}, 5).y).toBe(0);
  });
  it('rises with jump held, and floats at the top without leaping out', () => {
    let p = swim(inPool, { jump: true }, 3);
    for (let i = 0; i < 120; i++) {
      p = swim(p, { jump: true }, DT);
      expect(p.y).toBeGreaterThan(2.8);
      expect(p.y).toBeLessThan(4.2);
    }
  });
  it('climbs out onto a bank one block above the water', () => {
    const p = swim(swim(inPool, { jump: true }, 2), { jump: true, forward: 1, yaw: Math.PI / 2 }, 5);
    expect(p.x).toBeLessThan(0);
    expect(p.y).toBeGreaterThanOrEqual(5);
  });
  it("doesn't leap up a cliff that's too high to climb", () => {
    const cliff: IsSolid = (x, y) => y < 0 || (x < 0 && y < 12);
    let p = inPool;
    for (let i = 0; i < 600; i++) {
      p = movePlayer(p, { ...still, jump: true, forward: 1, yaw: Math.PI / 2 }, cliff, tuning, DT, isWater);
      if (i > 60) expect(p.y).toBeLessThan(4.3);
    }
  });
  it('is slower than walking', () => expect(speed(swim(inPool, { forward: 1, sprint: true, jump: true }, 2))).toBeLessThan(tuning.walkSpeed));
});
