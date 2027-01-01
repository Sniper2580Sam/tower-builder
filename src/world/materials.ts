import materials from '../data/materials.json';
import { BLOCK } from './blocks';

/** span is how many blocks sideways a built block can reach from its support. Only built blocks have one. */
export interface Material { kind: 'terrain' | 'built'; weight: number; span?: number }

/** What each block is made of, by block number. Air has no entry. */
export const MATERIAL: (Material | undefined)[] = [];
for (const [name, number] of Object.entries(BLOCK)) {
  const found = (materials as Record<string, Material>)[name];
  if (found) MATERIAL[number] = found;
  else if (name !== 'air') throw new Error(`${name} is missing from materials.json`);
}
