import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createPlayer, movePlayer, type Moves, type Player } from '../src/players/player';
import type { IsSolid } from '../src/world/solid';
import { BLOCK } from '../src/world/blocks';
import { wildLand } from '../src/world/land';
import { World } from '../src/world/world';

const DT = 1 / 60;
const still: Moves = { forward: 0, right: 0, jump: false, sprint: false, yaw: 0 };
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
    expect(top).toBeGreaterThan(1.15);
    expect(top).toBeLessThan(1.35);
    expect(down.y).toBe(0);
    expect(down.onGround).toBe(true);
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
      const moves = { forward: Math.round(random() * 2 - 1), right: Math.round(random() * 2 - 1), jump: random() > 0.4, sprint: random() > 0.5, yaw: random() * 7 };
      for (let step = 0; step < 15; step++) p = movePlayer(p, { ...still, ...moves }, testArea, tuning, DT, world.isWater);
      const half = tuning.playerWidth / 2 - 0.001;
      for (const [dx, dz] of [[-half, -half], [half, -half], [-half, half], [half, half]] as const) {
        for (const dy of [0.001, 0.9, tuning.playerHeight - 0.001]) {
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
