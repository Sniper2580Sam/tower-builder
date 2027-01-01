import { BLOCK } from '../world/blocks';
import { HALF } from '../world/generate';
import { isPlant, SOLID } from '../world/materials';
import type { World } from '../world/world';
import { facing, findTarget, type Target } from './aim';
import { GAP, type Player, type Tuning } from './player';

/** What players can place, in the order of the number keys. */
export const PLACEABLE = ['wood', 'stone', 'pineWood', 'oliveWood', 'spruceWood', 'acaciaWood', 'hardwood', 'tnt', 'glass', 'lamp'] as const;

/** One mouse button: pressed since the last step, and still down. */
export interface Button { clicked: boolean; held: boolean }

/** `slot` picks from PLACEABLE. `lighting` is true on the step the key is pressed. `heart` is the key for the Heartstone. */
export interface Hands { breaking: Button; placing: Button; slot: number; lighting: boolean; heart: Button }

export function aim(player: Player, yaw: number, pitch: number, world: World, t: Tuning): Target | null {
  const eye = { x: player.x, y: player.y + t.eyeHeight, z: player.z };
  return findTarget(eye, facing(yaw, pitch), t.reach, (x, y, z) => {
    const block = world.get(x, y, z);
    return SOLID[block] === 1 || isPlant(block);
  });
}

/** The bottom layer and the outermost blocks stay, so nobody can open a hole into nothing. */
export function canBreak({ x, y, z }: Target['block']): boolean {
  return y > 0 && x > -HALF && x < HALF - 1 && z > -HALF && z < HALF - 1;
}

/** True if a block here would be inside the player. */
export function touchesPlayer({ x, y, z }: Target['front'], p: Player, t: Tuning): boolean {
  const half = t.playerWidth / 2 - GAP;
  return p.x + half > x && p.x - half < x + 1 && p.z + half > z && p.z - half < z + 1 && p.y + t.playerHeight - GAP > y && p.y + GAP < y + 1;
}

/**
 * Breaks and places blocks for one player. Every click counts, and holding a button repeats.
 * step() changes the world and returns the block that changed, if any. `keeps` says which blocks nobody can break: see
 * heartstone.ts.
 */
export function createBuilder(world: World, t: Tuning, keeps: (cell: Target['block']) => boolean = () => false) {
  let wait = 0;
  return {
    step(player: Player, target: Target | null, hands: Hands, dt: number): Target['block'] | null {
      wait = Math.max(0, wait - dt);
      const wants = (b: Button) => b.clicked || (b.held && wait === 0);
      const breaking = wants(hands.breaking);
      if (!target || (!breaking && !wants(hands.placing))) return null;
      wait = t.buildRepeat;
      if (breaking) return canBreak(target.block) && !keeps(target.block) && world.set(target.block.x, target.block.y, target.block.z, BLOCK.air) ? target.block : null;
      // Building on a plant replaces it.
      const front = isPlant(world.get(target.block.x, target.block.y, target.block.z)) ? target.block : target.front;
      const kind = PLACEABLE[hands.slot];
      if (!kind || touchesPlayer(front, player, t) || SOLID[world.get(front.x, front.y, front.z)]) return null;
      return world.set(front.x, front.y, front.z, BLOCK[kind]) ? front : null;
    },
  };
}
