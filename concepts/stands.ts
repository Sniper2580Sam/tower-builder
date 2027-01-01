// Checks a concept build against the game's own collapse rule.
import { BLOCK } from '../src/world/blocks';
import { findFalling } from '../src/world/collapse';
import { Build, type Kind, type Shape } from './kit/grid';

const UP = 50;
/** Lamps, flags, banners, glass and so on hang on to what they're fixed to, and carry nothing. */
const FIXTURES = new Set<Shape>(['plant', 'cloth', 'flag', 'lamp', 'hanging', 'torch', 'pane', 'panel', 'sill', 'layer', 'pole', 'finial', 'ladder', 'small', 'tip', 'pyramid', 'rod', 'bedHead', 'bedFoot', 'chair', 'throne', 'bench', 'shelf', 'chest', 'rug', 'candle', 'desk', 'keg', 'armour', 'arms', 'stool', 'pot', 'table']);
const GROUND = /(Rock|Side|Top)$|^(grass|forestGrass|alpineGrass|snow|dryGrass|dirt|rock|sand|gravel|mud|lane|laneSnow|lanePale|iceBlock|water)$/;
const STONE = /^(limestone|granite|pale|basalt|sandstone|moss)[A-Z]|^brass|^embers|^coal/;

function numberOf(kind: Kind): number {
  const { block, shape } = kind;
  if (GROUND.test(block) && block !== 'snowTop') return BLOCK.rock;
  if (/Leaves$/.test(block)) return BLOCK.oakLeaves;
  if (/Log$/.test(block) && shape === 'cube') return BLOCK.oakLog;
  return STONE.test(block) ? BLOCK.stone : BLOCK.wood;
}

/**
 * The same rule worked out simply, so it can also cover iron, which the game doesn't have yet: section 3 of DESIGN.md
 * gives it a reach of 8, against 4 for wood and 2 for stone. Returns the blocks that would fall.
 */
export function falling(build: Build): { x: number; y: number; z: number; block: string }[] {
  const FULL = 8;
  const used = new Map<number, number>();
  const step = new Map<number, number>();
  const ground = new Set<number>();
  const low = new Map<number, number>();
  for (const [key, kind] of build.cells) {
    const [x, y, z] = Build.place(key);
    if (FIXTURES.has(kind.shape)) continue;
    const column = Build.key(x, 0, z);
    low.set(column, Math.min(low.get(column) ?? Infinity, y));
    const number = numberOf(kind);
    if (number === BLOCK.rock) ground.add(key);
    else step.set(key, kind.block === 'iron' || kind.braced ? 1 : number === BLOCK.stone ? 4 : 2);
  }
  // Solid ground that isn't drawn, because nobody can see it.
  const buried = (x: number, y: number, z: number) => ground.has(Build.key(x, y, z)) || (!!build.land && !build.has(x, y, z) && y < build.land(x, z));
  const waiting: number[][] = Array.from({ length: FULL + 1 }, () => []);
  const support = (key: number, at: number) => { if (at <= FULL && at < (used.get(key) ?? Infinity)) { used.set(key, at); waiting[at]!.push(key); } };
  for (const [key, cost] of step) {
    const [x, y, z] = Build.place(key);
    // Foundations go down into the land.
    if (buried(x, y - 1, z) || (y < 0 && low.get(Build.key(x, 0, z)) === y)) support(key, 0);
    for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (buried(x + i, y, z + k)) support(key, cost);
  }
  for (let at = 0; at <= FULL; at++) for (const key of waiting[at]!) {
    if (used.get(key) !== at) continue;
    const [x, y, z] = Build.place(key);
    const up = Build.key(x, y + 1, z);
    if (step.has(up)) support(up, at);
    for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const side = Build.key(x + i, y, z + k); const cost = step.get(side); if (cost) support(side, at + cost); }
  }
  return [...step.keys()].filter((key) => !used.has(key)).map((key) => { const [x, y, z] = Build.place(key); const kind = build.cells.get(key)!; return { x, y, z, block: `${kind.block}/${kind.shape}` }; });
}

/**
 * Hides iron braces where something reaches out too far, until it all stands. Returns how many it took, and how many
 * blocks still fall. Trees are left alone.
 */
export function steady(build: Build, tries = 10): { braces: number; trimmed: number; falls: number; left: ReturnType<typeof falling> } {
  let braces = 0;
  const notTrees = () => falling(build).filter(({ block }) => !/Log\/cube|Leaves/.test(block));
  let falls = notTrees();
  let edge = falls.map(({ x, y, z }) => [x, y, z] as const);
  for (let i = 0; i < tries && falls.length; i++) {
    // Each round braces one block further back towards whatever is holding this up.
    const next: (readonly [number, number, number])[] = [];
    for (const [x, y, z] of edge) for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]] as const) {
      const key = Build.key(x + dx, y + dy, z + dz);
      const kind = build.cells.get(key);
      if (!kind || kind.braced || GROUND.test(kind.block) || FIXTURES.has(kind.shape) || /Leaves$/.test(kind.block)) continue;
      build.cells.set(key, { ...kind, braced: true });
      next.push([x + dx, y + dy, z + dz]);
      braces++;
    }
    falls = notTrees();
    edge = [...next, ...falls.map(({ x, y, z }) => [x, y, z] as const)];
  }
  // A few loose bits of trim can't be held by anything beside them, so they go.
  let trimmed = 0;
  for (let i = 0; i < 4 && falls.length && falls.length < 40; i++) { for (const { x, y, z } of falls) { build.clear(x, y, z); trimmed++; } falls = notTrees(); }
  return { braces, trimmed, falls: falls.length, left: falls };
}

/** Every block that would fall by the game's own code, and every fixture with nothing beside it. */
export function check(build: Build): { falls: { x: number; y: number; z: number; block: string }[]; loose: number; blocks: number } {
  const low = new Map<number, number>();
  const cells = new Map<number, number>();
  let loose = 0;
  for (const [key, kind] of build.cells) {
    const [x, y, z] = Build.place(key);
    if (FIXTURES.has(kind.shape)) {
      if (![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([i, j, k]) => build.has(x + i!, y + j!, z + k!))) loose++;
      continue;
    }
    cells.set(key, numberOf(kind));
    const column = Build.key(x, 0, z);
    low.set(column, Math.min(low.get(column) ?? Infinity, y));
  }
  const world = { get(x: number, y: number, z: number) {
    const at = y - UP;
    const found = cells.get(Build.key(x, at, z));
    if (found !== undefined) return found;
    // The land only has its skin, so fill in underneath it.
    const bottom = low.get(Build.key(x, 0, z));
    return bottom !== undefined && at < bottom && cells.get(Build.key(x, bottom, z)) === BLOCK.rock ? BLOCK.rock : bottom !== undefined && at < bottom && bottom < 0 ? BLOCK.rock : BLOCK.air;
  } };
  const all = [...cells.keys()].map((key) => { const [x, y, z] = Build.place(key); return { x, y: y + UP, z }; });
  const falls = findFalling(world, all).map(({ x, y, z }) => ({ x, y: y - UP, z, block: `${build.get(x, y - UP, z)?.block}/${build.get(x, y - UP, z)?.shape}` }));
  return { falls, loose, blocks: cells.size };
}
