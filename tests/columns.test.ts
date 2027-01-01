import { describe, expect, it } from 'vitest';
import { fillWindows, joinColumns } from '../src/render/columns';
import type { Piece } from '../src/world/falling';

const at = (y: number, x = 0, speed = 0): Piece => ({ x, y, z: 0, block: 5, speed, from: 50 });
const ground = (top: number) => (_x: number, y: number) => y < top;

describe('joining falling blocks with effects reduced', () => {
  it('joins a stack into one shape, in any order', () => {
    expect(joinColumns([at(21), at(20), at(22)], ground(0), 0)).toEqual([{ x: 0, z: 0, bottom: 20, top: 23 }]);
  });
  it('fills the gap a window leaves, but not a long drop', () => {
    expect(joinColumns([at(23), at(20)], ground(0), 0)).toEqual([{ x: 0, z: 0, bottom: 20, top: 24 }]);
    expect(joinColumns([at(40), at(20)], ground(0), 0)).toHaveLength(2);
  });
  it('fills the gap under a wall once it is close to the ground', () => {
    expect(joinColumns([at(3.4)], ground(0), 0)).toEqual([{ x: 0, z: 0, bottom: 0, top: 4.4 }]);
    expect(joinColumns([at(10.4)], ground(0), 0)[0]!.bottom).toBe(10.4);
  });
  it('never shows through a roof, however fast it falls and whenever it is drawn', () => {
    const roof = (_x: number, y: number) => y === 10;
    for (let y = 11; y < 16; y += 0.13) {
      for (const ahead of [0, 0.004, 0.012, 0.016]) {
        for (const { bottom, top } of joinColumns([at(y, 0, 50), at(y + 1, 0, 50)], roof, ahead)) {
          expect(bottom).toBeGreaterThanOrEqual(11);
          expect(top).toBeGreaterThan(bottom);
        }
      }
    }
  });
  it('keeps what is above a roof apart from what is below it', () => {
    const roof = (_x: number, y: number) => y === 10;
    expect(joinColumns([at(12), at(7)], roof, 0)).toEqual([{ x: 0, z: 0, bottom: 11, top: 13 }, { x: 0, z: 0, bottom: 7, top: 8 }]);
  });
  it('keeps neighbouring columns apart', () => {
    expect(joinColumns([at(20, 1), at(20, 2)], ground(0), 0)).toHaveLength(2);
  });
});

describe('filling the windows of falling walls', () => {
  const never = () => false;
  const rows = (pieces: Piece[]) => pieces.map(({ y }) => Math.round(y * 100) / 100).sort((a, b) => a - b);
  it('starts hidden in the block above, and fills the window as the wall speeds up', () => {
    const wall = (speed: number) => [at(23, 0, speed), at(20, 0, speed)];
    expect(rows(fillWindows(wall(0), ground(0), never))).toEqual([23, 23]);
    expect(rows(fillWindows(wall(3.5), ground(0), never))).toEqual([22, 22.5]);
    expect(rows(fillWindows(wall(20), ground(0), never))).toEqual([21, 22]);
  });
  it('leaves solid walls, long drops and the bottom of a wall alone', () => {
    expect(fillWindows([at(21, 0, 20), at(20, 0, 20)], ground(0), never)).toEqual([]);
    expect(fillWindows([at(40, 0, 20), at(20, 0, 20)], ground(0), never)).toEqual([]);
    expect(fillWindows([at(4, 0, 20)], ground(0), never)).toEqual([]);
  });
  it('fills the last window down to the ground once what was under it has landed', () => {
    expect(rows(fillWindows([at(4, 0, 20)], ground(1), () => true))).toEqual([1, 2, 3]);
    expect(fillWindows([at(40, 0, 20)], ground(1), () => true)).toEqual([]);
  });
  it('never fills through a roof', () => {
    const roof = (_x: number, y: number) => y === 10;
    expect(fillWindows([at(12, 0, 20), at(7, 0, 20)], roof, never)).toEqual([]);
    for (const { y } of fillWindows([at(13, 0, 20), at(7, 0, 20)], roof, () => true)) expect(y).toBeGreaterThanOrEqual(11);
  });
  it('fills each column by itself', () => {
    expect(fillWindows([at(23, 1, 20), at(20, 2, 20)], ground(0), never)).toEqual([]);
  });
});
