// Checks a concept build against the game's own collapse rule.
import { BLOCK } from '../../src/world/blocks';
import { findFalling } from '../../src/world/collapse';
import { Build, type Kind, type Shape } from './kit/grid';
import { type Box, boxesAt, isFull } from './kit/shapes';

const UP = 50;
/** Lamps, flags, banners, glass and so on hang on to what they're fixed to, and carry nothing. */
const FIXTURES = new Set<Shape>(['plant', 'cloth', 'flag', 'lamp', 'hanging', 'torch', 'pane', 'panel', 'sill', 'layer', 'pole', 'finial', 'ladder', 'small', 'tip', 'pyramid', 'rod', 'bedHead', 'bedFoot', 'chair', 'throne', 'bench', 'shelf', 'chest', 'rug', 'candle', 'desk', 'keg', 'armour', 'arms', 'stool', 'pot', 'table', 'branch', 'sconce', 'box', 'cauldron', 'sail']);
const GROUND = /(Rock|Side|Top)$|^(grass|forestGrass|alpineGrass|snow|dryGrass|dirt|rock|sand|gravel|mud|lane|laneSnow|lanePale|iceBlock|water)$/;
const STONE = /^(limestone|granite|pale|basalt|sandstone|moss)[A-Z]|^brass|^embers|^coal/;

function numberOf(kind: Kind): number {
  const { block, shape } = kind;
  if (GROUND.test(block) && block !== 'snowTop') return BLOCK.rock;
  if (/Leaves$/.test(block)) return BLOCK.oakLeaves;
  if (/Log$/.test(block) && shape === 'cube') return BLOCK.oakLog;
  return STONE.test(block) ? BLOCK.stone : BLOCK.wood;
}

const FULL = 8;
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const braceable = (kind: Kind) => !kind.braced && kind.block !== 'iron' && !GROUND.test(kind.block) && !/Leaves$|Log$/.test(kind.block);

/** What each block costs to reach across, and which ones rest on the ground (0) or beside it. */
function weigh(build: Build) {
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
  // Logs hold together whatever their shape, as the game's trees do, so any that lead down to the ground count as ground.
  const rooted = [...step.keys()].filter((key) => { const kind = build.cells.get(key)!; const [x, y, z] = Build.place(key); return /Log$/.test(kind.block) && kind.shape === 'cube' && (buried(x, y - 1, z) || (y < 0 && low.get(Build.key(x, 0, z)) === y)); });
  for (const key of rooted) ground.add(key);
  for (const key of rooted) {
    step.delete(key);
    const [x, y, z] = Build.place(key);
    for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const next = Build.key(x + i, y + j, z + k);
      const kind = build.cells.get(next);
      if (kind && !ground.has(next) && /Log$/.test(kind.block) && kind.shape === 'cube') { ground.add(next); rooted.push(next); }
    }
  }
  const rests: number[] = [];
  const leans: number[] = [];
  for (const key of step.keys()) {
    const [x, y, z] = Build.place(key);
    // Foundations go down into the land.
    if (buried(x, y - 1, z) || (y < 0 && low.get(Build.key(x, 0, z)) === y)) rests.push(key);
    else if (BESIDE.some(([i, k]) => buried(x + i, y, z + k))) leans.push(key);
  }
  return { step, rests, leans };
}

/**
 * The same rule worked out simply, so it can also cover iron, which the game doesn't have yet: section 3 of DESIGN.md
 * gives it a reach of 8, against 4 for wood and 2 for stone. Returns the blocks that would fall.
 */
export function falling(build: Build): { x: number; y: number; z: number; block: string }[] {
  const { step, rests, leans } = weigh(build);
  const used = new Map<number, number>();
  const waiting: number[][] = Array.from({ length: FULL + 1 }, () => []);
  const support = (key: number, at: number) => { if (at <= FULL && at < (used.get(key) ?? Infinity)) { used.set(key, at); waiting[at]!.push(key); } };
  for (const key of rests) support(key, 0);
  for (const key of leans) support(key, step.get(key)!);
  for (let at = 0; at <= FULL; at++) for (const key of waiting[at]!) {
    if (used.get(key) !== at) continue;
    const [x, y, z] = Build.place(key);
    const up = Build.key(x, y + 1, z);
    if (step.has(up)) support(up, at);
    for (const [i, k] of BESIDE) { const side = Build.key(x + i, y, z + k); const cost = step.get(side); if (cost) support(side, at + cost); }
  }
  return [...step.keys()].filter((key) => !used.has(key)).map((key) => { const [x, y, z] = Build.place(key); const kind = build.cells.get(key)!; return { x, y, z, block: `${kind.block}/${kind.shape}` }; });
}

/**
 * Hides iron braces where something reaches out too far, along the route back to the ground that needs the fewest.
 * Any loose trim that no amount of iron can hold is taken off. Trees are left alone.
 */
export function steady(build: Build): { braces: number; trimmed: number; falls: number; left: ReturnType<typeof falling> } {
  const notTrees = () => falling(build).filter(({ block }) => !/Log\/cube|Leaves/.test(block));
  let falls = notTrees();
  let [braces, trimmed] = [0, 0];
  if (falls.length) {
    const { step, rests, leans } = weigh(build);
    // Every way to reach a block, by how much of the reach is used up, and how few braces it takes.
    const size = FULL + 1;
    const fewest = new Map<number, number>();
    const from = new Map<number, { state: number; braced: boolean }>();
    let now: number[] = [];
    let later: number[] = [];
    let count = 0;
    const reach = (key: number, at: number, braced: boolean, state: number) => {
      if (at > FULL) return;
      const next = key * size + at;
      const cost = count + (braced ? 1 : 0);
      if (cost >= (fewest.get(next) ?? Infinity)) return;
      fewest.set(next, cost);
      from.set(next, { state, braced });
      (braced ? later : now).push(next);
    };
    const across = (key: number, at: number, state: number) => {
      const cost = step.get(key);
      if (!cost) return;
      reach(key, at + cost, false, state);
      if (cost > 1 && braceable(build.cells.get(key)!)) reach(key, at + 1, true, state);
    };
    for (const key of rests) reach(key, 0, false, -1);
    for (const key of leans) across(key, 0, -1);
    while (now.length) {
      for (let state = now.pop(); state !== undefined; state = now.pop()) {
        if (fewest.get(state)! < count) continue;
        const at = ((state % size) + size) % size;
        const key = (state - at) / size;
        const [x, y, z] = Build.place(key);
        const up = Build.key(x, y + 1, z);
        if (step.has(up)) reach(up, at, false, state);
        for (const [i, k] of BESIDE) across(Build.key(x + i, y, z + k), at, state);
      }
      [now, later] = [later, now];
      count++;
    }
    for (const { x, y, z } of falls) {
      const key = Build.key(x, y, z);
      let best = -1;
      for (let at = 0; at <= FULL; at++) { const state = key * size + at; if (fewest.has(state) && (best < 0 || fewest.get(state)! < fewest.get(best)!)) best = state; }
      for (let state = best; state !== -1;) {
        const { state: before, braced } = from.get(state)!;
        const at = ((state % size) + size) % size;
        const here = (state - at) / size;
        const kind = build.cells.get(here)!;
        if (braced && !kind.braced) { build.cells.set(here, { ...kind, braced: true }); braces++; }
        state = before;
      }
    }
    falls = notTrees();
  }
  for (let i = 0; i < 4 && falls.length && falls.length < 40; i++) { for (const { x, y, z } of falls) { build.clear(x, y, z); trimmed++; } falls = notTrees(); }
  return { braces, trimmed, falls: falls.length, left: falls };
}

const touching = (a: readonly Box[], b: readonly Box[], dx: number, dy: number, dz: number): boolean => a.some((p) => b.some((q) => {
  // How far they overlap each way, in sixteenths of a block. Just meeting counts in one direction, but not in two.
  const over = [Math.min(p[3], q[3] + dx * 16) - Math.max(p[0], q[0] + dx * 16), Math.min(p[4], q[4] + dy * 16) - Math.max(p[1], q[1] + dy * 16), Math.min(p[5], q[5] + dz * 16) - Math.max(p[2], q[2] + dz * 16)];
  return over.every((o) => o > -0.05) && over.filter((o) => o > 0.05).length >= 2;
}));

/**
 * Pieces that hang in the air, going by their real shapes: nothing they touch leads down to the ground. Returns one
 * place for each, and how many blocks are in it. This is about looks: a flagpole that misses its roof by half a block.
 */
export function floating(build: Build): { at: string; blocks: number; kinds: string }[] {
  const boxes = new Map<number, readonly Box[]>();
  for (const [key, kind] of build.cells) boxes.set(key, boxesAt(build, ...Build.place(key), kind));
  const seen = new Set<number>();
  const follow = (from: number[]): number[] => {
    for (const key of from) seen.add(key);
    for (let i = 0; i < from.length; i++) {
      const key = from[i]!;
      const [x, y, z] = Build.place(key);
      const full = isFull(build.cells.get(key));
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const next = Build.key(x + dx, y + dy, z + dz);
        const other = build.cells.get(next);
        if (!other || seen.has(next) || !((full && isFull(other)) || touching(boxes.get(key)!, boxes.get(next)!, dx, dy, dz))) continue;
        seen.add(next);
        from.push(next);
      }
    }
    return from;
  };
  follow([...build.cells.keys()].filter((key) => { const [x, y, z] = Build.place(key); return y < 0 || (!!build.land && y <= build.land(x, z)) || GROUND.test(build.cells.get(key)!.block); }));
  const loose: { at: string; blocks: number; kinds: string }[] = [];
  for (const key of build.cells.keys()) {
    if (seen.has(key)) continue;
    const piece = follow([key]);
    loose.push({ at: Build.place(key).join(), blocks: piece.length, kinds: [...new Set(piece.map((k) => { const kind = build.cells.get(k)!; return `${kind.block}/${kind.shape}`; }))].slice(0, 4).join(' ') });
  }
  return loose;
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
