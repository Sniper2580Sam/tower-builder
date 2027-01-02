import { BLOCK } from './blocks';
import { blockIndex, CHUNK, HALF, HEIGHT } from './generate';
import { MATERIAL, WET } from './materials';
import { FITTING, joins, UP } from './shapes';

// The rule, from section 3 of DESIGN.md:
// - A built block stands on whatever holds it up from below, or reaches out sideways from a neighbour.
// - Each step sideways uses up part of its reach: a quarter for wood, which spans 4, and half for stone, which
//   spans 2. Once the reach is used up, the next block falls. Going straight up is free, so a block on top of a
//   beam has used as much reach as the beam below it.
// - Nothing hangs from the block above it.
// - Blocks only hold each other up where they touch. There's a gap above a slab, for example, so a full block on top of
//   one has to be held from the side. Posts, beams and fences reach out to meet their neighbours: see shapes.ts.
// - Terrain holds together whatever its shape. A piece only falls when nothing joins it to the ground any more. Logs
//   are the same, so cutting right through a trunk brings down everything above the cut.
// - Leaves reach out from a log as if they were built, except that they can also hang. They never hold up a log.
// - When logs fall or are blown up, every leaf that's at least as close to them as to anything still standing falls
//   too. Otherwise a crown would be left hanging from the next tree.
// - Ice floats, so any piece of it with water underneath counts as ground.
// - Fittings, such as ladders, lanterns and furniture, hang on to whatever they touch, even from below. They carry
//   nothing but each other.

export interface Cell { x: number; y: number; z: number }
/** `form` is its shape, from shapes.ts, if it isn't a full block. */
export interface FallingBlock extends Cell { block: number; form?: number }
/** A block that was broken, placed or blown up. Say what `block` was there if a blast destroyed it. */
export interface Changed extends Cell { block?: number }

/** `form` and `forms` are only needed if some blocks have shapes: see shapes.ts. */
export interface Blocks {
  get(x: number, y: number, z: number): number;
  form?(x: number, y: number, z: number): number;
  forms?(cx: number, cz: number): Uint8Array | undefined;
  /** A whole chunk at once, in the order of blockIndex. Much quicker than get(), if there is one. */
  chunk?(cx: number, cz: number): Uint8Array;
}
export interface EditableBlocks extends Blocks { set(x: number, y: number, z: number, block: number, form?: number): boolean }

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** The same four, numbered as they are in shapes.ts. */
const SIDE_NUMBER = [0, 1, 4, 5] as const;
const UNSUPPORTED = 65535;

const spans = MATERIAL.flatMap((m) => (m?.span ? [m.span] : []));
/** Most things reach no further than this. Only look further if something nearby does, such as leaves or iron, because it's up to four times the work. */
const USUAL_SPAN = 4;
const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
/** A full reach in whole-number parts, so that a quarter and a half are both exact. */
const REACH = spans.reduce((a, b) => (a * b) / divisor(a, b), 1);
/** How much reach one step sideways uses, by block number. 0 for anything that isn't built. */
const STEP = new Uint16Array(256);
MATERIAL.forEach((m, block) => { if (m?.span) STEP[block] = REACH / m.span; });
/** 1 for each kind, by block number. These are asked about so often that looking up the material each time is slow. */
const [TERRAIN, LOG, LEAVES] = [['terrain', 'log'], ['log'], ['leaves']].map((kinds) => Uint8Array.from({ length: 256 }, (_, block) => Number(kinds.includes(MATERIAL[block]?.kind ?? '')))) as [Uint8Array, Uint8Array, Uint8Array];
const isTerrain = (block: number) => TERRAIN[block] === 1;
const isLog = (block: number) => LOG[block] === 1;
const isLeaves = (block: number) => LEAVES[block] === 1;

/** Fittings weigh so little that they reach as far as iron, whatever they're made of. */
const FITTING_STEP = REACH / 8;

/** One column of the world, copied so it's quick to search. */
interface Column {
  x: number;
  z: number;
  blocks: Uint8Array;
  /** The form of each, if any of them aren't full blocks. */
  forms: Uint8Array | null;
  /** Reach used up so far, for each block that has a span. */
  used: Uint16Array;
  /** Terrain below this height runs unbroken down to the bottom of the world. */
  groundTop: number;
  /** There's nothing but air from this height up. */
  top: number;
  /** Steps from the nearest change. */
  far: number;
  sides: (Column | undefined)[];
}

/** A piece of terrain that has come away from the ground. */
interface Lump { cells: Spot[]; held: boolean }
interface Spot { column: Column; y: number }

/**
 * Returns every block that should fall after the blocks at `changed` were broken, placed or blown up, lowest first.
 * Make the changes first. Nothing is changed here.
 *
 * It only looks near the changes, so the size of the whole castle doesn't matter. That's safe because a block's
 * support is never further away sideways than the longest span of anything about. It also means every changed block has to be passed in:
 * a change that's missed can leave blocks floating. Only loose terrain is searched whole, which is slow if it's huge.
 */
export function findFalling(world: Blocks, changed: Iterable<Changed>): FallingBlock[] {
  const columns = new Map<number, Column>();
  const inReach: Column[] = [];
  const lumps = new Map<number, Lump | null>();

  const keyOf = (x: number, z: number) => (x + 32768) * 65536 + z + 32768;
  const cellKey = (column: Column, y: number) => keyOf(column.x, column.z) * HEIGHT + y;

  function columnAt(x: number, z: number): Column {
    const key = keyOf(x, z);
    let column = columns.get(key);
    if (!column) {
      const blocks = new Uint8Array(HEIGHT);
      // Outside the world it's all air.
      const cells = Math.max(x, -x - 1, z, -z - 1) < HALF ? world.chunk?.(x >> 4, z >> 4) : undefined;
      if (cells) for (let y = 0, at = blockIndex(x & 15, 0, z & 15); y < HEIGHT; y++, at += CHUNK * CHUNK) blocks[y] = cells[at]!;
      else for (let y = 0; y < HEIGHT; y++) blocks[y] = world.get(x, y, z);
      let groundTop = 0;
      while (groundTop < HEIGHT && TERRAIN[blocks[groundTop]!]) groundTop++;
      let top = HEIGHT;
      while (top > groundTop && blocks[top - 1] === BLOCK.air) top--;
      const all = world.forms?.(x >> 4, z >> 4);
      const forms = all ? new Uint8Array(HEIGHT) : null;
      if (forms) for (let y = 0; y < HEIGHT; y++) forms[y] = all![blockIndex(x & 15, y, z & 15)]!;
      column = { x, z, blocks, forms, used: new Uint16Array(HEIGHT).fill(UNSUPPORTED), groundTop, top, far: Infinity, sides: [] };
      columns.set(key, column);
    }
    return column;
  }
  const beside = (column: Column, side: number): Column =>
    (column.sides[side] ??= columnAt(column.x + SIDES[side]![0], column.z + SIDES[side]![1]));

  /** True if these two neighbours touch, so that one could hold up the other. `side` is as in shapes.ts, going from a to b. */
  const touching = (a: Column, ay: number, b: Column, by: number, side: number) =>
    (!a.forms && !b.forms) || joins(a.forms?.[ay] ?? 0, b.forms?.[by] ?? 0, side);

  const isFitting = (column: Column, y: number) => column.forms !== null && FITTING[column.forms[y]!] === 1;
  const stepAt = (column: Column, y: number): number => { const step = STEP[column.blocks[y]!]!; return step && isFitting(column, y) ? Math.min(step, FITTING_STEP) : step; };

  const isFixed = (column: Column, y: number) =>
    y < column.groundTop || (column.blocks[y] === BLOCK.ice && WET[column.blocks[y - 1]!] === 1);

  /** The loose lump this terrain block belongs to, or null if it's joined to the ground. */
  function lumpAt(column: Column, y: number): Lump | null {
    if (isFixed(column, y)) return null;
    const known = lumps.get(cellKey(column, y));
    if (known !== undefined) return known;

    const lump: Lump = { cells: [{ column, y }], held: false };
    const seen = new Set([cellKey(column, y)]);
    let grounded = false;
    const visit = (next: Column, ny: number) => {
      if (ny < 0 || ny >= HEIGHT || !isTerrain(next.blocks[ny]!)) return;
      const key = cellKey(next, ny);
      if (isFixed(next, ny) || lumps.get(key) === null) grounded = true;
      else if (!seen.has(key)) {
        seen.add(key);
        lump.cells.push({ column: next, y: ny });
      }
    };
    for (let i = 0; i < lump.cells.length && !grounded; i++) {
      const cell = lump.cells[i]!;
      visit(cell.column, cell.y - 1);
      for (let side = 0; side < 4; side++) visit(beside(cell.column, side), cell.y);
      visit(cell.column, cell.y + 1);
    }
    const result = grounded ? null : lump;
    for (const key of seen) lumps.set(key, result);
    return result;
  }

  // 1. Find the columns near enough to matter. A loose lump counts as a change too, because whatever it's
  //    resting on, and whatever rests on it, could be anywhere along it.
  const found = new Set<Lump>();
  const noteLump = (column: Column, y: number) => {
    const lump = y >= 0 && y < HEIGHT && isTerrain(column.blocks[y]!) ? lumpAt(column, y) : null;
    if (!lump || found.has(lump)) return;
    found.add(lump);
    for (const cell of lump.cells) spread(cell.column);
  };
  const queue: Column[] = [];
  function spread(column: Column): void {
    if (column.far === 0) return;
    if (column.far === Infinity) inReach.push(column);
    column.far = 0;
    queue.push(column);
  }

  /** Parts of trees that were destroyed, and what they were. */
  const destroyed = new Map<number, number>();
  const blownLogs: Cell[] = [];
  for (const { x, y, z, block } of changed) {
    const column = columnAt(x, z);
    spread(column);
    if (block && (isLog(block) || isLeaves(block)) && column.blocks[y] === BLOCK.air) {
      destroyed.set(cellKey(column, y), block);
      if (isLog(block)) blownLogs.push({ x, y, z });
    }
    for (const ny of [y - 1, y, y + 1]) noteLump(column, ny);
    for (let side = 0; side < 4; side++) noteLump(beside(column, side), y);
  }
  let span = USUAL_SPAN;
  /** Columns at the edge of the search, to carry on from if it has to go further. */
  let edge: Column[] = [];
  for (let i = 0; i < queue.length; i++) {
    const column = queue[i]!;
    for (let y = column.groundTop; y < column.top; y++) {
      const step = stepAt(column, y);
      if (!step) continue;
      if (step * span < REACH) {
        span = Math.ceil(REACH / step);
        queue.push(...edge);
        edge = [];
      }
      noteLump(column, y - 1);
      noteLump(column, y + 1);
      for (let side = 0; side < 4; side++) noteLump(beside(column, side), y);
    }
    if (column.far === span * 2) { edge.push(column); continue; }
    for (let side = 0; side < 4; side++) {
      const next = beside(column, side);
      if (next.far <= column.far + 1) continue;
      if (next.far === Infinity) inReach.push(next);
      next.far = column.far + 1;
      queue.push(next);
    }
  }

  // 2. Spread support out from the ground, in order of how much reach it has used.
  const waiting: Spot[][] = Array.from({ length: REACH + 1 }, () => []);
  const support = (column: Column, y: number, used: number) => {
    if (used > REACH || used >= column.used[y]! || column.far === Infinity) return;
    column.used[y] = used;
    waiting[used]!.push({ column, y });
  };
  const canHang = (column: Column, y: number) => isLeaves(column.blocks[y]!) || isFitting(column, y);
  /** Passes support on from a block that stands: free to the block above, one step to each side. */
  const pass = (column: Column, y: number, used: number) => {
    const leaves = isLeaves(column.blocks[y]!);
    const fitting = isFitting(column, y);
    if (y + 1 < HEIGHT && (!fitting || isFitting(column, y + 1)) && touching(column, y, column, y + 1, UP)) reach(column, y + 1, used, false, leaves);
    for (let side = 0; side < 4; side++) {
      const next = beside(column, side);
      if ((!fitting || isFitting(next, y)) && touching(column, y, next, y, SIDE_NUMBER[side]!)) reach(next, y, used, true, leaves);
    }
    if (y > 0 && canHang(column, y - 1)) reach(column, y - 1, used, true, leaves);
  };
  const reach = (column: Column, y: number, used: number, takesStep: boolean, fromLeaves: boolean) => {
    const block = column.blocks[y]!;
    if (STEP[block]) support(column, y, used + (takesStep ? stepAt(column, y) : 0));
    else if (isTerrain(block) && !fromLeaves) {
      const lump = lumpAt(column, y);
      if (!lump || lump.held) return;
      lump.held = true;
      for (const cell of lump.cells) pass(cell.column, cell.y, used);
    }
  };

  const isGround = (column: Column, y: number) => isTerrain(column.blocks[y]!) && !lumpAt(column, y);
  function spreadSupport(): void {
    for (const column of inReach) {
      for (let y = column.groundTop; y < column.top; y++) {
        const step = stepAt(column, y);
        if (!step) continue;
        if (y === 0 || (isGround(column, y - 1) && touching(column, y - 1, column, y, UP))) support(column, y, 0);
        else {
          for (let side = 0; side < 4; side++) if (isGround(beside(column, side), y) && touching(column, y, beside(column, side), y, SIDE_NUMBER[side]!)) support(column, y, step);
          if (y + 1 < HEIGHT && canHang(column, y) && isGround(column, y + 1)) support(column, y, step);
        }
      }
    }
    for (let used = 0; used <= REACH; used++) {
      for (const { column, y } of waiting[used]!) if (column.used[y] === used) pass(column, y, used);
      waiting[used] = [];
    }
  }
  spreadSupport();

  // 3. Leaves go with the logs that are falling or destroyed, unless something still standing is closer. This looks
  //    along destroyed leaves too, as if they were still there.
  const crowns = new Map<number, Spot>();
  const nearLogs: Spot[][] = Array.from({ length: REACH + 1 }, () => []);
  const follow = (column: Column, y: number, used: number, takesStep: boolean) => {
    if (y < 0 || y >= HEIGHT) return;
    const block = column.blocks[y] || destroyed.get(cellKey(column, y)) || BLOCK.air;
    if (!isLeaves(block)) return;
    const far = used + (takesStep ? STEP[block]! : 0);
    if (far > REACH || far > column.used[y]!) return;
    nearLogs[far]!.push({ column, y });
  };
  const followAround = (column: Column, y: number, used: number) => {
    follow(column, y + 1, used, false);
    for (let side = 0; side < 4; side++) follow(beside(column, side), y, used, true);
    follow(column, y - 1, used, true);
  };
  for (const lump of found) if (!lump.held) for (const { column, y } of lump.cells) if (isLog(column.blocks[y]!)) followAround(column, y, 0);
  for (const { x, y, z } of blownLogs) followAround(columnAt(x, z), y, 0);
  for (let used = 0; used <= REACH; used++) {
    for (const spot of nearLogs[used]!) {
      const key = cellKey(spot.column, spot.y);
      if (crowns.has(key)) continue;
      crowns.set(key, spot);
      followAround(spot.column, spot.y, used);
    }
  }
  const isBuilt = (column: Column, y: number) => STEP[column.blocks[y]!]! > 0 && !isLeaves(column.blocks[y]!);
  const carriesSomething = ({ column, y }: Spot) => isBuilt(column, y + 1) || SIDES.some((_, side) => isBuilt(beside(column, side), y));
  if ([...crowns.values()].some(carriesSomething)) {
    // Something was built on those leaves, so work out what stands without them.
    const leaves = [...crowns.values()].map((spot) => ({ ...spot, block: spot.column.blocks[spot.y]! }));
    for (const { column, y } of leaves) column.blocks[y] = BLOCK.air;
    for (const column of inReach) column.used.fill(UNSUPPORTED);
    for (const lump of lumps.values()) if (lump) lump.held = false;
    spreadSupport();
    for (const { column, y, block } of leaves) column.blocks[y] = block;
  }
  for (const { column, y } of crowns.values()) column.used[y] = UNSUPPORTED;

  // 4. Whatever support didn't reach comes down. Further out than that nothing can have changed.
  const falling: FallingBlock[] = [];
  const fall = (column: Column, y: number) => falling.push({ x: column.x, y, z: column.z, block: column.blocks[y]!, form: column.forms?.[y] || undefined });
  for (const column of inReach) {
    if (column.far > span) continue;
    for (let y = column.groundTop; y < column.top; y++) {
      if (STEP[column.blocks[y]!] && column.used[y] === UNSUPPORTED) fall(column, y);
    }
  }
  for (const lump of found) if (!lump.held) for (const cell of lump.cells) fall(cell.column, cell.y);
  return falling.sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
}

/**
 * Call this after every break, placement or blast. Takes the blocks that should fall out of the world and returns
 * them, lowest first, ready to be shown falling.
 */
export function collapse(world: EditableBlocks, changed: Iterable<Changed>): FallingBlock[] {
  const falling = findFalling(world, changed);
  for (const { x, y, z } of falling) world.set(x, y, z, BLOCK.air);
  return falling;
}
