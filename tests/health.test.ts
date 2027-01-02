import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { type Body, blastHurt, comeBack, createDangers, createFallingHits, createFalls, createLife, healthy, hurt } from '../src/players/health';
import { createPlayer, movePlayer, type Player } from '../src/players/player';
import { BLOCK } from '../src/world/blocks';
import { createCollapses, type Piece } from '../src/world/falling';

const DT = 1 / 60;
const body: Body = { x: 0.5, y: 0, z: 0.5, wide: 0.6, tall: 1.8, health: healthy(20) };

describe('health', () => {
  it('comes back slowly, but only after a while without being hit', () => {
    const life = createLife(tuning);
    hurt(life.health, 10);
    for (let s = 0; s < tuning.healAfter - 0.1; s += DT) life.step(DT);
    expect(life.health.now).toBe(10);
    for (let s = 0; s < 3; s += DT) life.step(DT);
    expect(life.health.now).toBeGreaterThan(11);
    expect(life.health.now).toBeLessThan(14);
    for (let s = 0; s < 60; s += DT) life.step(DT);
    expect(life.health.now).toBe(tuning.health);
  });
  it('never goes below nothing, and reports what was really lost', () => {
    const life = createLife(tuning);
    expect(hurt(life.health, 15)).toBe(15);
    expect(hurt(life.health, 15)).toBe(tuning.health - 15);
    expect(hurt(life.health, 15)).toBe(0);
    expect(life.health.now).toBe(0);
  });
  it('puts a player back on their feet once, after the wait', () => {
    const life = createLife(tuning);
    hurt(life.health, 99);
    expect(life.down).toBe(tuning.downFor);
    let [waited, back] = [0, 0];
    for (let i = 0; i < (tuning.downFor + 3) / DT; i++) {
      if (life.step(DT)) back++;
      if (!back) waited += DT;
    }
    expect(back).toBe(1);
    expect(waited).toBeCloseTo(tuning.downFor, 1);
    expect(life.health.now).toBe(tuning.health);
    expect(life.down).toBe(0);
  });
  it("keeps them safe from raiders, and nothing else, for a moment after they get back up", () => {
    const again = () => {
      const life = createLife(tuning);
      expect(hurt(life.health, 99, 'raider')).toBe(tuning.health);
      while (!life.step(DT));
      return life;
    };
    const life = again();
    for (let s = 0; s < tuning.safeFor - 0.05; s += DT) { expect(hurt(life.health, 2, 'raider')).toBe(0); life.step(DT); }
    for (let s = 0; s < 0.1; s += DT) life.step(DT);
    expect(hurt(life.health, 2, 'raider')).toBe(2);
    for (const other of ['fall', 'blast', 'crush', 'drown'] as const) expect(hurt(again().health, 2, other)).toBe(2);
    const fighting = again();
    fighting.attacked();
    expect(hurt(fighting.health, 2, 'raider')).toBe(2);
  });
  it('brings them back on top of whatever was built there', () => {
    expect(comeBack({ x: 0.5, y: 3, z: 0.5 }, (_x, y) => y < 3).y).toBe(3);
    expect(comeBack({ x: 0.5, y: 3, z: 0.5 }, (_x, y) => y < 6).y).toBe(6);
    expect(comeBack({ x: 0.5, y: 3, z: 0.5 }, (_x, y) => y < 3 || y === 4).y).toBe(5);
  });
  it('puts them on the floor of a hole dug there, so they never fall', () => {
    expect(comeBack({ x: 0.5, y: 40, z: 0.5 }, (_x, y) => y < 12).y).toBe(12);
    expect(comeBack({ x: 0.5, y: 40, z: 0.5 }, () => false).y).toBe(0);
  });
});

describe('a blast', () => {
  const at = (x: number) => blastHurt({ at: { x: 0, y: 0, z: 0 }, gone: [] }, { ...body, x: x + 0.5 }, tuning);
  it('hurts less further away, and not at all past where it throws people', () => {
    expect(at(1)).toBeGreaterThan(at(3));
    expect(at(3)).toBeGreaterThan(0);
    expect(at(tuning.blastRadius * 2 + 0.1)).toBe(0);
  });
  it('from one block of TNT is survivable', () => expect(at(1)).toBeLessThan(tuning.health));
});

describe('falling blocks', () => {
  /** Drops a block from this height onto someone, and adds up every hit. */
  function drop(block: number, from: number, who: Body = body): number {
    const cells = new Map([[`0,${from},0`, block]]);
    const world = {
      get: (x: number, y: number, z: number) => (y < 0 ? BLOCK.rock : cells.get(`${x},${y},${z}`) ?? BLOCK.air),
      set: (x: number, y: number, z: number, to: number) => { cells.set(`${x},${y},${z}`, to); return true; },
    };
    const collapses = createCollapses(world, tuning);
    const hits = createFallingHits();
    collapses.changed([{ x: 0, y: from - 1, z: 0 }], 0);
    let total = 0;
    for (let i = 0; i < 240; i++) {
      collapses.step(DT);
      // A new object every time, as in the game.
      total += hits(collapses.pieces, { ...who }, DT);
    }
    return total;
  }
  it('hurt for their weight and how far they fell, once each', () => {
    expect(drop(BLOCK.stone, 5)).toBeGreaterThan(3 * 3);
    expect(drop(BLOCK.stone, 5)).toBeLessThan(3 * 4);
    expect(drop(BLOCK.wood, 5)).toBeCloseTo(drop(BLOCK.stone, 5) / 3);
    expect(drop(BLOCK.stone, 9)).toBeGreaterThan(drop(BLOCK.stone, 5));
  });
  it('miss anyone standing beside them', () => {
    expect(drop(BLOCK.stone, 5, { ...body, x: 1.31 })).toBe(0);
    expect(drop(BLOCK.stone, 5, { ...body, x: 1.29 })).toBeGreaterThan(0);
  });
  it('do nothing if they are only leaves', () => expect(drop(BLOCK.oakLeaves, 6)).toBe(0));
  it('cannot skip through someone however fast they fall', () => {
    const hits = createFallingHits();
    const piece: Piece = { x: 0, y: -8, z: 0, block: BLOCK.stone, speed: 1000, from: 50 };
    expect(hits([piece], body, DT)).toBe(150);
    expect(hits([piece], body, DT)).toBe(0);
  });
  it('can hit two people', () => {
    const hits = createFallingHits();
    const piece: Piece = { x: 0, y: 1, z: 0, block: BLOCK.stone, speed: 10, from: 5 };
    expect(hits([piece], body, DT)).toBe(12);
    expect(hits([piece], { ...body, health: healthy(20) }, DT)).toBe(12);
  });
  it('and blasts take health away together', () => {
    const who = { ...body, health: healthy(20) };
    const piece: Piece = { x: 0, y: 1, z: 0, block: BLOCK.wood, speed: 10, from: 4 };
    const lost = createDangers(tuning)(who, [piece], [{ at: { x: 3, y: 0, z: 0 }, gone: [] }], DT);
    expect(lost).toBeCloseTo(3 + blastHurt({ at: { x: 3, y: 0, z: 0 }, gone: [] }, who, tuning));
    expect(who.health.now).toBeCloseTo(20 - lost);
  });
});

describe('falling a long way', () => {
  const still = { forward: 0, right: 0, jump: false, sprint: false, crouch: false, yaw: 0 };
  /** Walks off a ledge this high, and adds up the damage. */
  function fall(height: number, { jump = false, water = 0, thrown = 0 } = {}): number {
    const isSolid = (x: number, y: number) => y < 0 || (x < 0 && y < height);
    const isWater = (x: number, y: number) => x >= 0 && y >= 0 && y < water;
    const falls = createFalls(tuning);
    let p: Player = createPlayer({ x: -1, y: height, z: 0 });
    let total = 0;
    for (let i = 0; i < 400; i++) {
      // Jumps from right beside the edge.
      p = movePlayer(p, { ...still, right: p.x < 2 ? 1 : 0, jump: jump && p.x > -0.1 && p.x < 0.3 && p.onGround }, isSolid, tuning, DT, isWater);
      if (thrown && i === 120) p = { ...p, vy: Math.sqrt(2 * tuning.gravity * thrown), onGround: false };
      total += falls.step(p, isWater(Math.floor(p.x), Math.floor(p.y)));
    }
    expect(p.x).toBeGreaterThan(1);
    return total;
  }
  it('is free below five blocks, even with a jump', () => {
    for (const height of [1, 3, 4]) expect(fall(height) + fall(height, { jump: true })).toBe(0);
  });
  it('hurts from five blocks, and more from higher', () => {
    expect(fall(5)).toBeCloseTo(tuning.fallHurt);
    expect(fall(5, { jump: true })).toBeCloseTo(fall(5), 0);
    expect(fall(10)).toBeCloseTo(tuning.fallHurt * 6);
    expect(fall(14)).toBeGreaterThanOrEqual(tuning.health - 0.01);
  });
  it('never hurts in water, even shallow', () => {
    expect(fall(12, { water: 3 })).toBe(0);
    expect(fall(30, { water: 1 })).toBe(0);
  });
  it('forgets the fall once in water, so climbing out is free', () => {
    const falls = createFalls(tuning);
    const at = (y: number, onGround: boolean, inWater: boolean) => falls.step({ ...createPlayer({ x: 0, y, z: 0 }), onGround }, inWater);
    expect(at(30, true, false) + at(3, false, true) + at(4, false, false) + at(4, true, false)).toBe(0);
  });
  it('does not hurt when a fast fall reaches the bottom of a puddle in one step', () => {
    const falls = createFalls(tuning);
    falls.step({ ...createPlayer({ x: 0, y: 30, z: 0 }), onGround: true }, false);
    expect(falls.step({ ...createPlayer({ x: 0, y: 0, z: 0 }), onGround: true }, true)).toBe(0);
  });
  it('counts being thrown up high', () => {
    expect(fall(0, { thrown: 3 })).toBe(0);
    expect(fall(0, { thrown: 9 })).toBeGreaterThan(0);
  });
  it('does not count being moved back to the start', () => {
    const falls = createFalls(tuning);
    falls.step({ ...createPlayer({ x: 0, y: 40, z: 0 }), onGround: true }, false);
    falls.forget();
    expect(falls.step({ ...createPlayer({ x: 0, y: 2, z: 0 }), onGround: true }, false)).toBe(0);
  });
});
