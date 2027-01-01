import { describe, expect, it } from 'vitest';
import { joinColumns } from '../src/render/columns';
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
