import { describe, expect, it } from 'vitest';
import { movePlayer, playerRect, type Player } from '../src/players/player';
import { overlaps, type Level } from '../src/world/level';

const level: Level = {
  name: 'test', width: 200, height: 200, spawns: [], walls: [{ x: 100, y: 0, w: 20, h: 200 }],
};
const player: Player = { x: 50, y: 50, size: 20, colour: '#fff' };

describe('movePlayer', () => {
  it('moves at the given speed', () => {
    expect(movePlayer(player, { x: 1, y: 0 }, 10, 1, level).x).toBe(60);
  });
  it('is no faster diagonally', () => {
    const p = movePlayer(player, { x: -1, y: 1 }, 10, 1, level);
    expect(Math.hypot(p.x - 50, p.y - 50)).toBeCloseTo(10);
  });
  it('stops at walls and slides along them', () => {
    const p = movePlayer({ ...player, x: 88 }, { x: 1, y: 1 }, 10, 1, level);
    expect(p.x).toBe(90);
    expect(p.y).toBeGreaterThan(50);
  });
});

describe('levels', () => {
  const levels = import.meta.glob<Level>('../src/data/levels/*.json', { eager: true, import: 'default' });
  it.each(Object.entries(levels))('%s has two spawns clear of walls', (_path, l) => {
    expect(l.spawns.length).toBeGreaterThanOrEqual(2);
    for (const spawn of l.spawns) {
      const rect = playerRect({ ...player, size: 36, ...spawn });
      expect(l.walls.some((w) => overlaps(rect, w))).toBe(false);
    }
  });
});
