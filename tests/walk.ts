import type { Grown } from '../src/world/kit/grow';
import { Build, type Shape } from '../src/world/kit/grid';

/** Things you can walk through or past. Everything else blocks the way. */
const SOFT = new Set<Shape>(['plant', 'cloth', 'flag', 'hanging', 'layer', 'rug', 'panel', 'door', 'torch', 'candle', 'ladder', 'sill']);
/** Walks in from the road, stepping up one block at a time and climbing ladders, and returns the buildings that can't be got into. */
export function shutOut({ build, road, inside }: Pick<Grown, 'build' | 'road' | 'inside'>): string[] {
  // Doors made of dark planks open.
  const solid = (x: number, y: number, z: number) => { const kind = build.get(x, y, z); return kind ? !SOFT.has(kind.shape) && kind.block !== 'water' && !(kind.block.endsWith('PlankDark') && kind.shape === 'cube') : y < build.land!(x, z); };
  const ladder = (x: number, y: number, z: number) => build.get(x, y, z)?.shape === 'ladder';
  const fits = (x: number, y: number, z: number) => (solid(x, y - 1, z) || ladder(x, y, z) || ladder(x, y - 1, z)) && !solid(x, y, z) && !solid(x, y + 1, z);
  let [x, y, z] = road;
  while (!fits(x, y, z) && y < road[1] + 4) y++;
  const seen = new Set([Build.key(x, y, z)]);
  const queue = [[x, y, z] as const];
  for (const [px, py, pz] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]] as const) for (const up of [0, 1, -1, -2, -3]) {
    const [nx, ny, nz] = [px + dx, py + up, pz + dz];
    // Straight up or down only works on a ladder.
    if (!dx && !dz && !(Math.abs(up) === 1 && (ladder(px, py, pz) || ladder(px, Math.min(py, ny), pz)))) continue;
    const key = Build.key(nx, ny, nz);
    if (seen.has(key) || !fits(nx, ny, nz) || (up === 1 && solid(px, py + 2, pz)) || Math.abs(nx) > 120 || Math.abs(nz) > 120) continue;
    seen.add(key);
    queue.push([nx, ny, nz]);
  }
  // Furniture can be in the way of the exact spot, so right beside it will do.
  const near = ([ix, iy, iz]: readonly number[]) => [-1, 0, 1].some((i) => [-1, 0, 1].some((k) => [0, 1].some((h) => seen.has(Build.key(ix! + i, iy! + h, iz! + k)))));
  return inside.filter(({ at }) => !near(at)).map(({ name, at }) => `${name} at ${at.join()}`);
}
