import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createPlayer, movePlayer } from '../src/players/player';
import { bearingTo, placeOn } from '../src/render/compass';
import { momentAt } from '../src/render/day';

const [NORTH, EAST, SOUTH, WEST] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const me = { x: 10, z: 10 };

describe('the compass', () => {
  it('knows which way places are', () => {
    expect(bearingTo(me, { x: 10, z: 0 })).toBeCloseTo(NORTH);
    expect(bearingTo(me, { x: 20, z: 10 })).toBeCloseTo(EAST);
    expect(Math.abs(bearingTo(me, { x: 10, z: 20 }))).toBeCloseTo(SOUTH);
    expect(bearingTo(me, { x: 0, z: 10 })).toBeCloseTo(WEST);
  });
  it('has east to the right of north, and slides the other way as the player turns', () => {
    expect(placeOn(NORTH, 0)).toBeCloseTo(0);
    expect(placeOn(EAST, 0)).toBeGreaterThan(0.5);
    expect(placeOn(WEST, 0)).toBeLessThan(-0.5);
    // Turning right makes the yaw smaller.
    expect(placeOn(NORTH, -0.3)).toBeLessThan(0);
    expect(placeOn(EAST, -Math.PI / 2)).toBeCloseTo(0);
  });
  it('agrees with the way the player really walks', () => {
    for (const yaw of [0, 1, 2.5, -2, 40]) {
      let p = createPlayer({ x: 0.5, y: 0, z: 0.5 });
      const from = p;
      for (let i = 0; i < 60; i++) p = movePlayer(p, { forward: 1, right: 0, jump: false, sprint: false, crouch: false, yaw }, (_x, y) => y < 0, tuning, 1 / 60);
      expect(placeOn(bearingTo(from, p), yaw)).toBeCloseTo(0);
    }
  });
  it('has the sun come up in the east', () => {
    const [x, , z] = momentAt(1, tuning).toSun;
    expect(Math.abs(bearingTo({ x: 0, z: 0 }, { x, z }) - EAST)).toBeLessThan(0.1);
  });
});
