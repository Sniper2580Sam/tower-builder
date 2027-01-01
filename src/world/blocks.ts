import materials from '../data/materials.json';

/**
 * Every block is one number from 0 to 255: its id in src/data/materials.json.
 * - terrain and tree blocks are natural. They only fall when completely detached.
 * - built blocks are placed by players. They fall when they're further than `span` from a support.
 */
export interface Material {
  id: number;
  name: string;
  kind: 'air' | 'water' | 'terrain' | 'tree' | 'built';
  look: string;
  colour: string;
  colour2?: string;
  weight: number;
  span?: number;
}

export const MATERIALS = materials as Material[];

const byId: (Material | undefined)[] = [];
const byName = new Map<string, number>();
for (const m of MATERIALS) {
  byId[m.id] = m;
  byName.set(m.name, m.id);
}

export function material(id: number): Material {
  const found = byId[id];
  if (!found) throw new Error(`No material ${id}`);
  return found;
}

/** The id of a material, by name. */
export function block(name: string): number {
  const id = byName.get(name);
  if (id === undefined) throw new Error(`No material called ${name}`);
  return id;
}

export const AIR = block('air');
export const WATER = block('water');

/** SOLID[id] is 1 for blocks that stop a player. */
export const SOLID = new Uint8Array(256);
for (const m of MATERIALS) SOLID[m.id] = m.kind === 'air' || m.kind === 'water' ? 0 : 1;
