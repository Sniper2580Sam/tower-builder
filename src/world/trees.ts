import { block } from './blocks';

export type Species = 'oak' | 'birch' | 'pine' | 'palm' | 'gum' | 'willow' | 'maple' | 'cherry';
export const SPECIES: Species[] = ['oak', 'birch', 'pine', 'palm', 'gum', 'willow', 'maple', 'cherry'];

/** No tree reaches further sideways than this from its trunk. */
export const TREE_REACH = 5;
export const TREE_HEIGHT = 16;

export interface TreeBlock { x: number; y: number; z: number; id: number; log: boolean }

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const key = (x: number, y: number, z: number) => (x + 8) * 1024 + (z + 8) * 32 + y;

/** Grows one tree. Blocks are relative to the trunk, with y 0 just above the ground. */
export function growTree(species: Species, random: () => number): TreeBlock[] {
  const log = block(`${species} log`);
  const leaves = block(`${species} leaves`);
  const parts = new Map<number, TreeBlock>();
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const put = (x: number, y: number, z: number, isLog: boolean) => {
    if (Math.abs(x) > TREE_REACH || Math.abs(z) > TREE_REACH || y < 0 || y >= TREE_HEIGHT) return;
    const at = key(x, y, z);
    if (isLog || !parts.has(at)) parts.set(at, { x, y, z, id: isLog ? log : leaves, log: isLog });
  };
  const trunk = (height: number, x = 0, z = 0) => { for (let y = 0; y < height; y++) put(x, y, z, true); };
  /** A rounded clump of leaves with a slightly ragged edge. */
  const clump = (cx: number, cy: number, cz: number, wide: number, tall: number) => {
    for (let x = -wide; x <= wide; x++) {
      for (let y = -tall; y <= tall; y++) {
        for (let z = -wide; z <= wide; z++) {
          const far = (x * x + z * z) / (wide + 0.4) ** 2 + (y * y) / (tall + 0.4) ** 2;
          if (far < 0.72 + random() * 0.3) put(cx + x, cy + y, cz + z, false);
        }
      }
    }
  };

  switch (species) {
    case 'oak': {
      const height = between(5, 7);
      trunk(height);
      clump(0, height, 0, 3, 2);
      break;
    }
    case 'birch': {
      const height = between(8, 11);
      trunk(height);
      clump(0, height - 1, 0, 2, 3);
      break;
    }
    case 'pine': {
      const height = between(9, 13);
      trunk(height);
      for (let y = 2; y <= height; y++) {
        const wide = Math.min(4, Math.floor((height - y) / 2.6) + ((height - y) % 2));
        clump(0, y, 0, wide, 0);
      }
      put(0, height, 0, false);
      put(0, height + 1, 0, false);
      break;
    }
    case 'palm': {
      const height = between(7, 9);
      const [dx, dz] = AROUND[between(0, 3)] ?? AROUND[0];
      // The trunk leans, one step across at a time so that it stays joined up.
      let lean = 0;
      for (let y = 0; y < height; y++) {
        put(dx * lean, y, dz * lean, true);
        if (y === 3 || y === 6) put(dx * ++lean, y, dz * lean, true);
      }
      const x = dx * lean;
      const z = dz * lean;
      put(x, height, z, false);
      for (const [ax, az] of AROUND) {
        for (let i = 1; i <= 3; i++) put(x + ax * i, height - (i === 3 ? 1 : 0), z + az * i, false);
        put(x + ax * 2, height - 1, z + az * 2, false);
        // Fronds on the corners.
        put(x + ax + az, height, z + az - ax, false);
        put(x + (ax + az) * 2, height - 1, z + (az - ax) * 2, false);
        put(x + ax * 2 + az, height - 1, z + az * 2 - ax, false);
        put(x + ax + az, height - 1, z + az - ax, false);
      }
      break;
    }
    case 'gum': {
      const height = between(8, 11);
      trunk(height);
      clump(0, height, 0, 2, 1);
      for (const [dx, dz] of AROUND) {
        if (random() < 0.35) continue;
        const from = between(4, height - 3);
        const out = between(2, 3);
        for (let i = 1; i <= out; i++) {
          put(dx * i, from + i - 1, dz * i, true);
          put(dx * i, from + i, dz * i, true);
        }
        clump(dx * out, from + out + 1, dz * out, 2, 1);
      }
      break;
    }
    case 'willow': {
      const height = between(5, 6);
      trunk(height);
      for (const [dx, dz] of AROUND) put(dx, 0, dz, true);
      clump(0, height, 0, 4, 1);
      // Hanging strands around the edge.
      for (let x = -4; x <= 4; x++) {
        for (let z = -4; z <= 4; z++) {
          const far = x * x + z * z;
          if (far < 8 || far > 17 || random() < 0.35) continue;
          for (let i = 0, drop = between(2, 4); i <= drop; i++) put(x, height - i, z, false);
        }
      }
      break;
    }
    case 'maple': {
      const height = between(5, 7);
      trunk(height + 1);
      clump(0, height, 0, 3, 3);
      break;
    }
    case 'cherry': {
      const height = between(4, 5);
      trunk(height);
      const [dx, dz] = AROUND[between(0, 3)] ?? AROUND[0];
      for (const side of [1, -1]) {
        for (let i = 1; i <= 2; i++) {
          put(dx * i * side, height - 2 + i, dz * i * side, true);
          put(dx * i * side, height - 1 + i, dz * i * side, true);
        }
        clump(dx * 2 * side, height + 2, dz * 2 * side, 3, 1);
      }
      clump(0, height + 1, 0, 3, 1);
      break;
    }
  }
  return joinedToTrunk(parts);
}

/** Drops any leaves that ended up floating, so cutting the trunk brings the whole tree down. */
function joinedToTrunk(parts: Map<number, TreeBlock>): TreeBlock[] {
  const root = parts.get(key(0, 0, 0));
  if (!root) return [];
  const found = new Set([root]);
  for (const b of found) {
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const next = parts.get(key(b.x + dx, b.y + dy, b.z + dz));
      if (next) found.add(next);
    }
  }
  return [...found];
}
