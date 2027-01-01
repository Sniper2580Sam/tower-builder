import { describe, expect, it } from 'vitest';
import { BLOCK } from '../src/world/blocks';
import { BIOME_NAMES } from '../src/world/biomes';
import { collapse, findFalling } from '../src/world/collapse';
import { wildLand } from '../src/world/land';
import { MATERIAL } from '../src/world/materials';
import { randomFrom } from '../src/world/noise';
import { growTree, type Tree, TREE_HEIGHT, TREE_REACH, type TreeBlock, WOOD_REACH } from '../src/world/trees';
import { World } from '../src/world/world';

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
      for (const b of blocks.filter(isLog)) expect(Math.abs(b.x) + Math.abs(b.z)).toBeLessThanOrEqual(WOOD_REACH[tree]);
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

it('has leaves all the way up a cypress', () => {
  for (let seed = 0; seed < 50; seed++) {
    const blocks = growTree('cypress', randomFrom(seed));
    const top = Math.max(...blocks.filter(isLog).map((b) => b.y));
    for (let y = 1; y <= top; y++) expect(blocks.some((b) => b.y === y && !isLog(b)), `row ${y} of ${top}`).toBe(true);
  }
});

it.each([1, 2, 7, 42])("never leaves a felled tree hanging from its neighbours, on real land (seed %i)", (seed) => {
  const land = wildLand(seed);
  let [felled, leaves, left] = [0, 0, 0];
  for (const name of BIOME_NAMES) {
    const world = new World(land);
    const isWood = (x: number, y: number, z: number) => MATERIAL[world.get(x, y, z)]?.kind === 'log';
    const from = land.start(name);
    for (let dx = -70; dx <= 70; dx++) for (let dz = -70; dz <= 70; dz++) {
      const [x, z] = [Math.floor(from.x) + dx, Math.floor(from.z) + dz];
      const y = land.column(x, z).height;
      // The middle of a trunk: wood at the bottom that goes well up, and the thickest part of a giant.
      if (!isWood(x, y, z) || !isWood(x, y + 2, z)) continue;
      const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => isWood(x + i!, y + 2, z + j!)).length;
      if (sides !== 0 && sides !== 4) continue;
      if (!sides && isRoot(world, x, y, z)) continue;
      const cut = [];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (isWood(x + i, y + 2, z + j)) cut.push({ x: x + i, y: y + 2, z: z + j });
      for (const c of cut) world.set(c.x, c.y, c.z, BLOCK.air);
      const before = crownOver(world, x, y, z);
      collapse(world, cut);
      const after = crownOver(world, x, y, z);
      leaves += before;
      left += after;
      expect(isWood(x, y + 3, z), `${name}: tree at ${x}, ${y}, ${z}`).toBe(false);
      felled++;
    }
  }
  expect(felled).toBeGreaterThan(150);
  // The next tree's leaves can reach in here, but hardly any.
  expect(left / leaves).toBeLessThan(0.1);
}, 60000);

/** How many leaves there are right around the trunk, above where it's cut. */
function crownOver(world: World, x: number, y: number, z: number): number {
  let leaves = 0;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let up = 3; up < TREE_HEIGHT; up++) {
    if (MATERIAL[world.get(x + dx, y + up, z + dz)]?.kind === 'leaves') leaves++;
  }
  return leaves;
}

/** True for a giant's root reaching down a slope, which looks like a thin trunk until it joins the real one. */
function isRoot(world: World, x: number, y: number, z: number): boolean {
  for (let up = y; world.get(x, up, z) === BLOCK.hardwoodLog; up++) {
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => world.get(x + i!, up, z + j!) === BLOCK.hardwoodLog)) return true;
  }
  return false;
}
