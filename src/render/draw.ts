import type { Player } from '../players/player';
import { playerRect } from '../players/player';
import type { Level } from '../world/level';

export function draw(canvas: HTMLCanvasElement, level: Level, players: Player[]): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const ratio = devicePixelRatio || 1;
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, width, height);

  // Fit the whole level on screen.
  const scale = Math.min(width / level.width, height / level.height);
  ctx.setTransform(scale, 0, 0, scale, (width - level.width * scale) / 2, (height - level.height * scale) / 2);

  ctx.fillStyle = '#232a38';
  ctx.fillRect(0, 0, level.width, level.height);
  ctx.fillStyle = '#56627a';
  for (const w of level.walls) ctx.fillRect(w.x, w.y, w.w, w.h);

  for (const p of players) {
    const r = playerRect(p);
    ctx.fillStyle = p.colour;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }
}
