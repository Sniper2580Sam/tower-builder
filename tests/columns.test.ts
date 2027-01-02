import { describe, expect, it } from 'vitest';
import { FILLED_AT, fallingShade, fillWindows, joinColumns, type Windows } from '../src/render/columns';
import type { Piece } from '../src/world/falling';

const at = (y: number, x = 0, speed = 0): Piece => ({ x, y, z: 0, block: 5, speed, from: 50 });
const ground = (top: number) => (_x: number, y: number) => y < top;

/** Enough falling blocks for a big collapse. */
const MANY = 500;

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
  const none = new Map() as Windows;
  /** A wall 7 wide and 9 tall with its bottom at `y`, and a window 2 wide and 3 tall in the middle of it. */
  const wall = (y: number, speed: number, gone = 0): Piece[] => {
    const pieces: Piece[] = [];
    for (let x = 0; x < 7; x++) for (let up = gone; up < 9; up++) if (x < 3 || x > 4 || up < 3 || up > 5) pieces.push({ x, y: y + up, z: 0, block: 5, speed, from: 50 + up });
    return pieces;
  };
  const rows = (pieces: Piece[], x = 3) => pieces.filter((p) => p.x === x).map(({ y }) => Math.round(y * 100) / 100).sort((a, b) => a - b);
  it('starts hidden in the blocks above, and fills the window as the wall speeds up', () => {
    const start = fillWindows(wall(20, 0), ground(0), none);
    expect(rows(start.filling)).toEqual([26, 26, 26]);
    expect(rows(fillWindows(wall(20, 3.5), ground(0), start.windows).filling)).toEqual([24.5, 25, 25.5]);
    expect(rows(fillWindows(wall(20, 20), ground(0), start.windows).filling)).toEqual([23, 24, 25]);
    expect(start.filling).toHaveLength(6);
  });
  it('never pops in, if the wall is already falling fast', () => {
    expect(fillWindows(wall(20, 20), ground(0), none).filling).toEqual([]);
  });
  it('stays filled to the ground once the wall under the window has landed, and no further', () => {
    const { windows } = fillWindows(wall(20, 0), ground(0), none);
    const landed = fillWindows(wall(-4, 20, 6), ground(0), windows);
    expect(rows(landed.filling)).toEqual([0, 1]);
    expect(rows(fillWindows(wall(14, 20, 6), ground(0), windows).filling)).toEqual([17, 18, 19]);
  });
  it('fills the rows of a wall that are open from end to end, whether it is one block thick or two', () => {
    for (const thick of [1, 2]) {
      const rowAt = (y: number) => Array.from({ length: thick }, (_, z) => Array.from({ length: 9 }, (_, x) => ({ ...at(y, x), z }))).flat();
      expect(fillWindows([...rowAt(24), ...rowAt(22), ...rowAt(20)], ground(0), none).filling).toHaveLength(9 * thick * 2);
    }
  });
  it('fills a low gap however thick the wall is', () => {
    const slab = (y: number) => Array.from({ length: 35 }, (_, i) => ({ ...at(y, i % 7), z: Math.floor(i / 7) }));
    expect(fillWindows([...slab(23), ...slab(20)], ground(0), none).filling).toHaveLength(70);
    expect(fillWindows([...slab(24), ...slab(20)], ground(0), none).filling).toEqual([]);
  });
  it('leaves floors, balconies, the bottom of a wall and tall storeys alone', () => {
    const flat = (y: number, far: number, deep = 1, z0 = 0) => Array.from({ length: far * deep }, (_, i) => ({ ...at(y, i % far), z: z0 + Math.floor(i / far) }));
    expect(fillWindows(flat(4, 7), ground(0), none).filling).toEqual([]);
    expect(fillWindows([...flat(30, 7), ...flat(20, 7)], ground(0), none).filling).toEqual([]);
    expect(fillWindows([...flat(25, 7), ...flat(20, 7)], ground(0), none).filling).toEqual([]);
    expect(fillWindows([...flat(24, 7, 7), ...flat(20, 7, 7)], ground(0), none).filling).toEqual([]);
    const behind = [20, 21, 22, 23, 24].flatMap((y) => flat(y, 7, 1, 1));
    expect(fillWindows([...flat(24, 7), ...flat(20, 7), ...behind], ground(0), none).filling).toEqual([]);
    expect(fillWindows([at(28), at(20), at(21, 1), at(21, -1)], ground(0), none).filling).toEqual([]);
  });
  it('fills the open sides of a tall building, but not the inside, or a building too short to flicker', () => {
    const floors = (count: number, speed = 0) => Array.from({ length: count }, (_, n) => Array.from({ length: 63 }, (_, i) => ({ ...at(60 - n * 4, i % 9, speed), z: Math.floor(i / 9) }))).flat();
    const tall = fillWindows(floors(6), ground(0), none);
    const edge = ({ x, z }: Piece) => x === 0 || x === 8 || z === 0 || z === 6;
    expect(tall.filling).toHaveLength(28 * 3 * 5);
    expect(tall.filling.every((piece) => edge(piece) && piece.storey)).toBe(true);
    expect(fillWindows(floors(4), ground(0), none).filling).toHaveLength(28 * 3 * 3);
    expect(fillWindows(floors(3), ground(0), none).filling).toEqual([]);
    // It carries on once most of the building has landed, and never starts partway down.
    expect(fillWindows(floors(2, 20), ground(0), tall.windows).filling.length).toBeGreaterThan(0);
    expect(fillWindows(floors(6, 20), ground(0), none).filling).toEqual([]);
  });
  it('makes pale blocks dustier as they speed up, a little at a time, and dark ones a little lighter', () => {
    expect(fallingShade(0.6, 0, MANY)).toBe(1);
    expect(fallingShade(0.15, 50, MANY)).toBe(1);
    for (let speed = 0.5; speed <= FILLED_AT; speed += 0.5) expect(fallingShade(0.6, speed - 0.5, MANY) - fallingShade(0.6, speed, MANY)).toBeCloseTo(fallingShade(0.6, 0, MANY) - fallingShade(0.6, 0.5, MANY));
    expect(0.6 * fallingShade(0.6, 50, MANY)).toBeLessThan(0.2);
    // However light and dark the stripes on a wall are, they end up too much alike to flicker.
    const ends = [0.02, 0.05, 0.1, 0.3, 0.6, 0.9].map((pale) => pale * fallingShade(pale, 50, MANY));
    expect(Math.max(...ends) - Math.min(...ends)).toBeLessThan(0.1);
    // One or two planks by themselves keep their colour.
    expect(fallingShade(0.6, 50, 2)).toBeGreaterThan(0.95);
  });
  it('shows the floors of a tall building, but never so clearly that they flicker', () => {
    for (let pale = 0.05; pale <= 1; pale += 0.05) {
      const darker = pale * (fallingShade(pale, 50, MANY) - fallingShade(pale, 50, MANY, true));
      expect(darker).toBeGreaterThan(0);
      expect(darker).toBeLessThan(0.07);
    }
  });
  it('leaves the windows of a wall that is standing alone', () => {
    const { windows } = fillWindows(wall(20, 0), ground(0), none);
    const standing = (x: number, y: number) => y < 10 && !(x === 3 && y > 4 && y < 9);
    for (const { y } of fillWindows(wall(4, 20, 6), standing, windows).filling) expect(y).toBeGreaterThanOrEqual(10);
  });
});
