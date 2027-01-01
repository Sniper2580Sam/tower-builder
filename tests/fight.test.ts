import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createDummies } from '../src/players/dummies';
import { type Blows, createFight, type Foe, reachBox, type Weapon } from '../src/players/fight';
import { healthy } from '../src/players/health';
import { wildLand } from '../src/world/land';
import type { IsSolid } from '../src/world/solid';
import { World } from '../src/world/world';

const DT = 1 / 60;
const eye = { x: 0.5, y: 1.6, z: 0.5, yaw: 0, pitch: 0 };
const ground: IsSolid = (_x, y) => y < 0;
const foe = (away: number, x = 0.5): Foe => ({ x, y: 0, z: 0.5 - away, wide: 0.6, tall: 1.8, health: healthy(20) });
const up = { clicked: false, held: false };
const held = { clicked: false, held: true };

/** Plays this many seconds and gathers up what happened. */
function play(fight: ReturnType<typeof createFight>, weapon: Weapon | null, button: typeof up, seconds: number, from = eye): Blows {
  const all: Blows = { swung: false, shot: null, hits: [], struck: [] };
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const { swung, shot, hits, struck } = fight.step(from, weapon, button, DT);
    all.swung ||= swung;
    all.shot ??= shot;
    all.hits.push(...hits);
    all.struck.push(...struck);
  }
  return all;
}
const shoot = (fight: ReturnType<typeof createFight>, draw: number, from = eye) => {
  play(fight, 'bow', held, draw, from);
  return play(fight, 'bow', up, 3, from);
};

describe('reaching a box', () => {
  const [low, high] = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }];
  it('measures how far it is along the line', () => {
    expect(reachBox({ x: -2, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, low, high)).toBe(2);
    expect(reachBox({ x: 0.5, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, low, high)).toBe(0);
  });
  it('misses boxes to the side or behind', () => {
    expect(reachBox({ x: -2, y: 1.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, low, high)).toBe(Infinity);
    expect(reachBox({ x: 2, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, low, high)).toBe(Infinity);
  });
});

describe('the sword', () => {
  it('hits whoever is in reach, and nobody further off', () => {
    const near = foe(2);
    expect(play(createFight(ground, [near], tuning), 'sword', { clicked: true, held: false }, DT).hits).toHaveLength(1);
    expect(near.health.now).toBe(20 - tuning.swordHurt);
    expect(play(createFight(ground, [foe(tuning.swordReach + 0.4)], tuning), 'sword', held, 1).hits).toHaveLength(0);
  });
  it('only hits the nearest', () => {
    const [near, behind] = [foe(1.5), foe(2.5)];
    play(createFight(ground, [behind, near], tuning), 'sword', held, DT);
    expect(behind.health.now).toBe(20);
    expect(near.health.now).toBeLessThan(20);
  });
  it('does not reach through walls', () => {
    const wall: IsSolid = (x, y, z) => ground(x, y, z) || z === -1;
    expect(play(createFight(wall, [foe(2.5)], tuning), 'sword', held, 1).hits).toHaveLength(0);
  });
  it('keeps swinging while the button is held, but no faster than it should', () => {
    const big = { ...foe(2), health: healthy(1000) };
    expect(play(createFight(ground, [big], tuning), 'sword', held, tuning.swordRepeat * 4 - DT).hits).toHaveLength(4);
    const mashed = play(createFight(ground, [big], tuning), 'sword', { clicked: true, held: false }, tuning.swordRepeat * 4 - DT);
    expect(mashed.hits).toHaveLength(4);
  });
  it('passes over anyone already beaten', () => {
    const [beaten, behind] = [foe(1.5), foe(2.5)];
    beaten.health.now = 0;
    expect(play(createFight(ground, [beaten, behind], tuning), 'sword', held, DT).hits[0]!.foe).toBe(behind);
  });
});

describe('the bow', () => {
  it('hits hard at a distance when fully drawn', () => {
    const far = foe(15);
    const { hits, shot } = shoot(createFight(ground, [far], tuning), tuning.bowDraw + 0.5);
    expect(shot).toBe(1);
    expect(hits).toHaveLength(1);
    expect(far.health.now).toBeCloseTo(20 - tuning.arrowHurt);
  });
  it('is weaker and drops sooner when barely drawn', () => {
    const [near, far] = [foe(3), foe(15)];
    expect(shoot(createFight(ground, [near], tuning), tuning.bowDraw / 2).hits[0]!.by).toBeCloseTo(tuning.arrowHurt / 2, 0);
    expect(shoot(createFight(ground, [far], tuning), tuning.bowDraw / 3).hits).toHaveLength(0);
  });
  it('does not shoot for a quick tap, when put away or when eased', () => {
    expect(shoot(createFight(ground, [], tuning), tuning.bowDraw / 10).shot).toBeNull();
    const fight = createFight(ground, [], tuning);
    play(fight, 'bow', held, 1);
    play(fight, 'sword', held, DT);
    expect(play(fight, 'bow', up, 0.1).shot).toBeNull();
    play(fight, 'bow', held, 1);
    fight.ease();
    expect(play(fight, 'bow', up, 0.1).shot).toBeNull();
    expect(fight.arrows).toHaveLength(0);
  });
  it('sticks arrows in walls, in front of anyone behind them', () => {
    const wall: IsSolid = (x, y, z) => ground(x, y, z) || z === -5;
    const fight = createFight(wall, [foe(8)], tuning);
    const { hits, struck } = shoot(fight, 1);
    expect(hits).toHaveLength(0);
    expect(struck).toHaveLength(1);
    expect(fight.arrows[0]!.z).toBeCloseTo(-4);
    expect(fight.arrows[0]!.block).toMatchObject({ x: 0, z: -5 });
  });
  it('drops arrows when what they stuck in is gone, and clears old ones away', () => {
    let gone = false;
    const wall: IsSolid = (x, y, z) => ground(x, y, z) || (z === -5 && !gone);
    const fight = createFight(wall, [], tuning);
    shoot(fight, 1);
    expect(fight.arrows).toHaveLength(1);
    gone = true;
    play(fight, null, up, DT);
    expect(fight.arrows).toHaveLength(0);
    gone = false;
    shoot(fight, 1);
    play(fight, null, up, tuning.arrowStays);
    expect(fight.arrows).toHaveLength(0);
  });
  it('flies the same way whatever the length of each step', () => {
    const land = (dt: number) => {
      const fight = createFight(ground, [], tuning);
      for (let i = 0; i < 60; i++) fight.step(eye, 'bow', held, DT);
      for (let i = 0; i < 2 / dt; i++) fight.step(eye, 'bow', up, dt);
      return fight.arrows[0]!.z;
    };
    expect(land(1 / 30)).toBeCloseTo(land(1 / 240), 0);
  });
});

describe('practice dummies', () => {
  const land = wildLand(tuning.worldSeed);
  const world = new World(land);
  const start = land.start();
  it('stand on open ground near the start, and get up again after being beaten', () => {
    const dummies = createDummies(world, start, tuning);
    expect(dummies.foes).toHaveLength(3);
    for (const { x, y, z } of dummies.foes) {
      expect(world.isSolid(Math.floor(x), y - 1, Math.floor(z))).toBe(true);
      expect(world.isSolid(Math.floor(x), y, Math.floor(z))).toBe(false);
      expect(Math.hypot(x - start.x, z - start.z)).toBeLessThan(35);
    }
    dummies.foes[0]!.health.now = 0;
    for (let i = 0; i < 3 / DT; i++) dummies.step(DT);
    expect(dummies.foes[0]!.health.now).toBe(0);
    for (let i = 0; i < 2 / DT; i++) dummies.step(DT);
    expect(dummies.foes[0]!.health.now).toBe(20);
  });
});
