import { BLOCK } from './blocks';

export type Tree = 'oak' | 'pine' | 'olive' | 'cypress' | 'spruce' | 'acacia' | 'palm' | 'hardwood';

/** No tree reaches further sideways than this from its trunk, or grows taller. */
export const TREE_REACH = 8;
export const TREE_HEIGHT = 24;
/** Leaves grow at most this many blocks from a log, which is as far as they can hold on. See materials.json. */
const LEAF_REACH = 6;

export interface TreeBlock { x: number; y: number; z: number; block: number }

const PARTS: Record<Tree, { log: number; leaves: number }> = {
  oak: { log: BLOCK.oakLog, leaves: BLOCK.oakLeaves },
  pine: { log: BLOCK.pineLog, leaves: BLOCK.pineLeaves },
  olive: { log: BLOCK.oliveLog, leaves: BLOCK.oliveLeaves },
  cypress: { log: BLOCK.oliveLog, leaves: BLOCK.cypressLeaves },
  spruce: { log: BLOCK.spruceLog, leaves: BLOCK.spruceLeaves },
  acacia: { log: BLOCK.acaciaLog, leaves: BLOCK.acaciaLeaves },
  palm: { log: BLOCK.acaciaLog, leaves: BLOCK.palmLeaves },
  hardwood: { log: BLOCK.hardwoodLog, leaves: BLOCK.hardwoodLeaves },
};

/**
 * How far each tree's wood reaches from its trunk, counting along the grid. Trees whose wood touched would hold each
 * other up when cut, so they're planted further apart than this. A slim tree is only a trunk.
 */
export const WOOD_REACH: Record<Tree, number> = { oak: 3, pine: 0, olive: 2, cypress: 0, spruce: 0, acacia: 4, palm: 1, hardwood: 7 };
/** Trees that can also grow slim, for where there's no room for branches. */
export const CAN_BE_SLIM = new Set<Tree>(['oak', 'hardwood']);

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const NEXT = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]] as const;
const key = (x: number, y: number, z: number) => ((x + 16) * 64 + z + 16) * 64 + y;

/** Grows one tree. Blocks are relative to the trunk, with y 0 just above the ground. */
export function growTree(tree: Tree, random: () => number, slim = false): TreeBlock[] {
  const { log, leaves } = PARTS[tree];
  const parts = new Map<number, TreeBlock>();
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const put = (x: number, y: number, z: number, block: number) => {
    if (Math.abs(x) > TREE_REACH || Math.abs(z) > TREE_REACH || y < 0 || y >= TREE_HEIGHT) return;
    const at = key(x, y, z);
    if (block === log || !parts.has(at)) parts.set(at, { x, y, z, block });
  };
  const trunk = (height: number) => { for (let y = 0; y < height; y++) put(0, y, 0, log); };
  /** A chunky, slightly ragged clump of leaves. */
  const clump = (cx: number, cy: number, cz: number, wide: number, tall: number) => {
    for (let x = -wide; x <= wide; x++) {
      for (let y = -tall; y <= tall; y++) {
        for (let z = -wide; z <= wide; z++) {
          const far = (x * x + z * z) / ((wide + 0.45) * (wide + 0.45)) + (y * y) / ((tall + 0.45) * (tall + 0.45));
          if (far < 0.78 + random() * 0.24) put(cx + x, cy + y, cz + z, leaves);
        }
      }
    }
  };
  /** A branch that climbs as it goes out. Each step overlaps the last, so it stays in one piece. Returns its tip. */
  const branch = (x: number, y: number, z: number, dx: number, dz: number, out: number, climb: number) => {
    let height = y;
    for (let i = 1; i <= out; i++) {
      x += dx;
      put(x, height, z, log);
      if (dz) {
        z += dz;
        put(x, height, z, log);
      }
      const target = y + Math.round(i * climb);
      while (height < target) put(x, ++height, z, log);
    }
    return { x, y: height, z };
  };

  switch (tree) {
    case 'oak': {
      const height = between(6, 9);
      trunk(height);
      clump(0, height, 0, 3, 2);
      if (slim) break;
      const turn = between(0, 3);
      for (let i = 0, count = between(2, 3); i < count; i++) {
        const [dx, dz] = SIDES[(turn + i) % 4]!;
        const tip = branch(0, height - between(2, 4), 0, dx, dz, 3, 0.7);
        clump(tip.x, tip.y + 1, tip.z, 2, between(1, 2));
      }
      break;
    }
    case 'pine':
    case 'spruce': {
      const height = tree === 'pine' ? between(11, 17) : between(8, 13);
      const widest = tree === 'pine' ? 3 : 4;
      trunk(height);
      for (let y = tree === 'pine' ? 4 : 2; y <= height; y++) {
        // Layers of boughs, each a little wider than the one above.
        const down = height - y;
        clump(0, y, 0, Math.min(widest, Math.floor(down / 3) + (down % 3 === 0 ? 0 : 1)), 0);
      }
      put(0, height, 0, leaves);
      put(0, height + 1, 0, leaves);
      break;
    }
    case 'olive': {
      const height = between(2, 3);
      trunk(height);
      const [dx, dz] = SIDES[between(0, 3)]!;
      for (const way of [1, -1]) {
        const tip = branch(0, height - 1, 0, dx * way, dz * way, 2, 1);
        clump(tip.x, tip.y + 1, tip.z, 2, 1);
      }
      clump(0, height + 2, 0, 2, 1);
      break;
    }
    case 'cypress': {
      const height = between(8, 12);
      trunk(height);
      for (let y = 1; y <= height + 1; y++) clump(0, y, 0, y < height ? 1 : 0, 0);
      break;
    }
    case 'acacia': {
      const height = between(3, 5);
      trunk(height);
      const turn = between(0, 3);
      for (let i = 0, count = between(1, 3); i < count; i++) {
        const [dx, dz] = SIDES[(turn + i) % 4]!;
        const tip = branch(0, height - 1, 0, dx, dz, between(2, 4), 0.8);
        // Flat and wide, like an umbrella.
        clump(tip.x, tip.y + 1, tip.z, 3, 0);
        clump(tip.x, tip.y + 2, tip.z, 1, 0);
      }
      break;
    }
    case 'palm': {
      const [dx, dz] = SIDES[between(0, 3)]!;
      trunk(4);
      const tip = branch(0, 3, 0, dx, dz, 1, between(3, 4));
      const top = tip.y + 1;
      put(tip.x, top, tip.z, leaves);
      for (const [ax, az] of SIDES) {
        for (let i = 1; i <= 3; i++) put(tip.x + ax * i, top - (i === 3 ? 1 : 0), tip.z + az * i, leaves);
        put(tip.x + ax * 2, top - 1, tip.z + az * 2, leaves);
        // Fronds on the corners.
        put(tip.x + ax - az, top, tip.z + az + ax, leaves);
        put(tip.x + ax - az, top - 1, tip.z + az + ax, leaves);
        put(tip.x + (ax - az) * 2, top - 1, tip.z + (az + ax) * 2, leaves);
        put(tip.x + ax * 2 - az, top - 1, tip.z + az * 2 + ax, leaves);
      }
      break;
    }
    case 'hardwood': {
      // A few young trees among the giants.
      if (slim || random() < 0.35) {
        const height = between(6, 9);
        trunk(height);
        clump(0, height, 0, 3, 2);
        break;
      }
      const height = between(12, 16);
      for (let y = 0; y < height; y++) {
        put(0, y, 0, log);
        if (y < height - 2) for (const [dx, dz] of SIDES) put(dx, y, dz, log);
      }
      // Roots spreading over the ground.
      for (const [dx, dz] of SIDES) {
        put(dx * 2, 0, dz * 2, log);
        put(dx * 2, 1, dz * 2, log);
        if (random() < 0.7) put(dx * 3, 0, dz * 3, log);
        if (random() < 0.5) put(dx - dz, 0, dz + dx, log);
      }
      clump(0, height + 1, 0, 4, 2);
      const turn = between(0, 1);
      for (let i = 0; i < 4; i++) {
        const [dx, dz] = SIDES[i]!;
        // Every other limb grows out towards a corner.
        const corner = (i + turn) % 2 === 1;
        const from = height - between(3, 6);
        const tip = branch(dx, from, dz, corner ? dx - dz : dx, corner ? dz + dx : dz, corner ? 3 : 4, 0.6);
        clump(tip.x, tip.y + 1, tip.z, 3, 2);
      }
      break;
    }
  }
  return holdingOn(parts, log);
}

/** Keeps the logs joined to the trunk, and the leaves near enough to one. Anything else would be floating. */
function holdingOn(parts: Map<number, TreeBlock>, log: number): TreeBlock[] {
  const root = parts.get(key(0, 0, 0))!;
  const far = new Map([[root, 0]]);
  const spread = (from: TreeBlock[], wanted: (b: TreeBlock) => boolean, most: number) => {
    for (const b of from) {
      const steps = far.get(b)! + 1;
      if (steps > most) continue;
      for (const [dx, dy, dz] of NEXT) {
        const next = parts.get(key(b.x + dx, b.y + dy, b.z + dz));
        if (!next || far.has(next) || !wanted(next)) continue;
        far.set(next, most === Infinity ? 0 : steps);
        from.push(next);
      }
    }
    return from;
  };
  const logs = spread([root], (b) => b.block === log, Infinity);
  return spread([...logs], () => true, LEAF_REACH);
}
