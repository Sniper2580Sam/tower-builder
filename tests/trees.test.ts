import { describe, expect, it } from 'vitest';
import { BLOCK } from '../src/world/blocks';
import { findFalling } from '../src/world/collapse';
import { MATERIAL } from '../src/world/materials';
import { randomFrom } from '../src/world/noise';
import { growTree, type Tree, TREE_HEIGHT, TREE_REACH, type TreeBlock } from '../src/world/trees';

const TREES: Tree[] = ['oak', 'pine', 'olive', 'cypress', 'spruce', 'acacia', 'palm', 'hardwood'];
const isLog = (b: { block: number }) => MATERIAL[b.block]!.kind === 'log';

/** Trees standing on flat rock whose top block is at y 0. */
function plant(...trees: { at: number; blocks: TreeBlock[] }[]) {
  const cells = new Map<string, number>();
  for (const { at, blocks } of trees) for (const b of blocks) cells.set(`${b.x + at},${b.y + 1},${b.z}`, b.block);
  return {
    cells,
    get: (x: number, y: number, z: number) => (y === 0 ? BLOCK.rock : cells.get(`${x},${y},${z}`) ?? BLOCK.air),
    /** Cuts through the tree at x, at this height. */
    cut(at: number, y: number) {
      const gone = [];
      for (let x = at - 2; x <= at + 2; x++) for (let z = -2; z <= 2; z++) if (MATERIAL[cells.get(`${x},${y},${z}`) ?? 0]?.kind === 'log') gone.push({ x, y, z });
      for (const { x, z } of gone) cells.delete(`${x},${y},${z}`);
      return gone;
    },
  };
}

describe.each(TREES)('%s', (tree) => {
  const grown = Array.from({ length: 40 }, (_, seed) => growTree(tree, randomFrom(seed)));
  it('fits in its space, and varies', () => {
    for (const blocks of grown) {
      for (const b of blocks) {
        expect(Math.max(Math.abs(b.x), Math.abs(b.z))).toBeLessThanOrEqual(TREE_REACH);
        expect(b.y >= 0 && b.y < TREE_HEIGHT).toBe(true);
      }
      expect(blocks.filter(isLog).length).toBeGreaterThan(3);
      expect(blocks.filter((b) => !isLog(b)).length).toBeGreaterThan(8);
    }
    expect(new Set(grown.map((blocks) => JSON.stringify(blocks))).size).toBeGreaterThan(5);
  });
  it('stands up, and comes down whole when it is cut through', () => {
    for (const blocks of grown) {
      const site = plant({ at: 0, blocks });
      const everywhere = blocks.map((b) => ({ x: b.x, y: b.y + 1, z: b.z }));
      expect(findFalling(site, everywhere)).toEqual([]);
      const gone = site.cut(0, 2);
      expect(gone.length).toBeGreaterThan(0);
      const falling = findFalling(site, gone);
      for (const b of falling) site.cells.delete(`${b.x},${b.y},${b.z}`);
      // Only what's below the cut is left: the stump and its roots.
      expect([...site.cells.keys()].every((at) => Number(at.split(',')[1]) < 2)).toBe(true);
    }
  });
});

it("a felled tree doesn't hang from its neighbour's branches, and the neighbour keeps its own", () => {
  for (let seed = 0; seed < 30; seed++) {
    const [one, two] = [growTree('oak', randomFrom(seed)), growTree('oak', randomFrom(seed + 100))];
    const site = plant({ at: 0, blocks: one }, { at: 9, blocks: two });
    const logs = (from: number, to: number) => [...site.cells].filter(([at, block]) => MATERIAL[block]!.kind === 'log' && Number(at.split(',')[0]) >= from && Number(at.split(',')[0]) <= to).length;
    const before = logs(9, 9);
    const falling = findFalling(site, site.cut(0, 2));
    for (const b of falling) site.cells.delete(`${b.x},${b.y},${b.z}`);
    expect([...site.cells].some(([at, block]) => block === BLOCK.oakLog && at.startsWith('0,') && Number(at.split(',')[1]) > 2)).toBe(false);
    expect(logs(9, 9)).toBe(before);
  }
});
