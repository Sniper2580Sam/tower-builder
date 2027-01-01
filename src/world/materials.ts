import materials from '../data/materials.json';
import { BLOCK } from './blocks';

/**
 * Only built blocks have the last two. span is how many blocks sideways one can reach from its support. toughness is
 * how hard a landing it takes to smash one: the weight of what lands on it times how far that fell, added up.
 */
export interface Material { kind: 'terrain' | 'built'; weight: number; span?: number; toughness?: number }

/** What each block is made of, by block number. Air has no entry. */
export const MATERIAL: (Material | undefined)[] = [];
for (const [name, number] of Object.entries(BLOCK)) {
  const found = (materials as Record<string, Material>)[name];
  if (found) MATERIAL[number] = found;
  else if (name !== 'air') throw new Error(`${name} is missing from materials.json`);
}
