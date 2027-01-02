import materials from '../data/materials.json';
import { BLOCK } from './blocks';

/**
 * - terrain and log are natural. They hold together, and fall only when nothing joins them to the ground.
 * - built blocks are placed by players. `span` is how many blocks sideways they can reach from their support.
 * - leaves reach out from their log in the same way, and may also hang.
 * - water and plants hold nothing up, and nothing stops players walking into them.
 *
 * toughness is how hard a landing it takes to smash a built block: the weight of what lands on it times how far that
 * fell, added up. hits is how many times someone has to hit a block to break it by hand, or one if it isn't given. 0 is never.
 *
 * wet plants grow under water, and the water is still there round them.
 *
 * clear blocks let light straight through. shines is how brightly a block glows, from 1 to 15.
 */
export interface Material { kind: 'terrain' | 'log' | 'leaves' | 'built' | 'water' | 'plant'; weight: number; span?: number; toughness?: number; hits?: number; wet?: boolean; clear?: boolean; shines?: number }

/** What each block is made of, by block number. Air has no entry. */
export const MATERIAL: (Material | undefined)[] = [];
for (const [name, number] of Object.entries(BLOCK)) {
  const found = (materials as Record<string, Material>)[name];
  if (found) MATERIAL[number] = found;
  else if (name !== 'air') throw new Error(`${name} is missing from materials.json`);
}

/** 1 for blocks that fill their space, by block number. Air, water and plants don't. */
export const SOLID = new Uint8Array(256);
MATERIAL.forEach((m, block) => { SOLID[block] = m && m.kind !== 'water' && m.kind !== 'plant' ? 1 : 0; });
/** 1 for water, and for anything that has water round it. */
export const WET = new Uint8Array(256);
MATERIAL.forEach((m, block) => { WET[block] = m?.kind === 'water' || m?.wet ? 1 : 0; });
export const isPlant = (block: number) => MATERIAL[block]?.kind === 'plant';
