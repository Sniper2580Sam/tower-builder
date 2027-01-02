import { MATERIAL } from '../world/materials';
import { canBreak, type Struck } from './build';
import type { Blows } from './fight';

type Cell = Struck['cell'];

/** The parts of the game a war hammer needs when it comes down on a block. */
export interface Anvil {
  world: { get(x: number, y: number, z: number): number; form(x: number, y: number, z: number): number };
  /** True for blocks nobody can take away: see heartstone.ts. */
  keeps(cell: Cell): boolean;
  /** Damage that stays until it's mended, and adds up: see falling.ts. */
  collapses: { strike(cell: Cell, force: number): void; leftAt(x: number, y: number, z: number): number; toughnessAt(x: number, y: number, z: number): number };
}

/** True for anything built of stone, fortified or not. Iron, or stone strapped with it, is too hard, and land is for pickaxes. */
export function isStonework(block: number): boolean {
  const { kind, toughness = 0, weight = 0 } = MATERIAL[block] ?? {};
  return kind === 'built' && toughness >= 18 && weight >= 3 && weight < 4;
}

/**
 * A war hammer comes down on a block. It cracks stonework, and the cracks stay, so a few more go right through. Anything
 * else only shakes. It's much slower than a pickaxe, so that those are still worth making (Ben, 2 January 2027).
 */
export function smash({ world, keeps, collapses }: Anvil, smashed: Blows['smashed'], by: number, from: Cell): Struck | null {
  if (!smashed) return null;
  const { cell, at } = smashed;
  const [block, form] = [world.get(cell.x, cell.y, cell.z), world.form(cell.x, cell.y, cell.z)];
  const tough = collapses.toughnessAt(cell.x, cell.y, cell.z);
  const far = Math.hypot(from.x - at.x, from.y - at.y, from.z - at.z) || 1;
  const out = (way: 'x' | 'y' | 'z') => at[way] + ((from[way] - at[way]) / far) * 0.15;
  const struck = { cell, block, form, done: 0, at: { x: out('x'), y: out('y'), z: out('z') } };
  if (!isStonework(block) || !tough || !canBreak(cell) || keeps(cell)) return struck;
  const left = collapses.leftAt(cell.x, cell.y, cell.z) - by;
  collapses.strike(cell, by);
  // If that broke it, the next step says so, with all the noise and dust.
  return { ...struck, done: Math.min(0.99, 1 - Math.max(0, left) / tough) };
}
