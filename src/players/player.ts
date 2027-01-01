import type { Level, Point, Rect } from '../world/level';
import { overlaps } from '../world/level';

/** x and y are the centre of the player. */
export interface Player { x: number; y: number; size: number; colour: string }

export function playerRect(p: Player): Rect {
  return { x: p.x - p.size / 2, y: p.y - p.size / 2, w: p.size, h: p.size };
}

/** Returns the moved player. Each axis is resolved on its own, so players slide along walls. */
export function movePlayer(p: Player, dir: Point, speed: number, dt: number, level: Level): Player {
  const length = Math.hypot(dir.x, dir.y);
  const scale = length > 1 ? 1 / length : 1;
  const next = { ...p };
  const half = p.size / 2;

  const dx = dir.x * scale * speed * dt;
  next.x += dx;
  for (const wall of level.walls) {
    if (overlaps(playerRect(next), wall)) next.x = dx > 0 ? wall.x - half : wall.x + wall.w + half;
  }

  const dy = dir.y * scale * speed * dt;
  next.y += dy;
  for (const wall of level.walls) {
    if (overlaps(playerRect(next), wall)) next.y = dy > 0 ? wall.y - half : wall.y + wall.h + half;
  }
  return next;
}
