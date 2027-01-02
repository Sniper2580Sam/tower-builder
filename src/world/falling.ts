import { BLOCK } from './blocks';
import { type Cell, type Changed, type EditableBlocks, type FallingBlock, findFalling } from './collapse';
import { MATERIAL, SOLID } from './materials';
import { shareOf } from './shapes';

/** What this needs from src/data/tuning.json. */
export interface FallTuning { gravity: number; maxFallSpeed: number; collapseWarning: number }

/** A block on its way down. x and z are whole numbers, and y is the height of its underside. */
export interface Piece { x: number; y: number; z: number; block: number; form?: number; speed: number; from: number }

/** A block that hit something and shattered. `force` is its weight times how far it fell, and `from` is the height it fell from. */
export interface Landing extends Cell { block: number; form?: number; force: number; from: number }

/** A block that's about to come down. `left` runs from `warning` seconds to 0. */
export interface Warning extends FallingBlock { left: number; warning: number }

/** What happened in one step, for the graphics and sound. */
export interface Happenings {
  /** New warnings, which is when to creak. */
  warned: FallingBlock[];
  /** Blocks that have just started to fall. */
  fell: FallingBlock[];
  landed: Landing[];
  /** Blocks smashed by something landing on them. */
  broken: FallingBlock[];
}

export interface Collapses {
  /** Call after every break, placement or blast, once the world has changed. `warning` is in seconds. */
  changed(cells: readonly Changed[], warning?: number): void;
  /** Blocks that left the world are in `fell` and `broken`. Redraw both. */
  step(dt: number): Happenings;
  /** Hits a block with something other than a falling block, such as an axe. If that smashes it, the next step says so. */
  strike(cell: Cell, force: number): void;
  /**
   * The same, for a blast: returns the block if that smashed it, and leaves telling everyone to whoever did it. Otherwise
   * the damage stays, and adds to whatever comes next.
   */
  batter(cell: Cell, force: number): FallingBlock | null;
  /** Mends this much of a block, from 0 to 1. Returns how damaged it still is, or null if it wasn't. */
  mend(cell: Cell, share: number): number | null;
  /** How much force it takes to smash what's here, from new. 0 for anything that can't be smashed. */
  toughnessAt(x: number, y: number, z: number): number;
  /** The same, less whatever damage it has had. */
  leftAt(x: number, y: number, z: number): number;
  /** Lowest first. */
  readonly warnings: readonly Warning[];
  readonly pieces: readonly Piece[];
  /** What a saved world needs to carry on from here: blocks about to fall, and damage that hasn't broken anything yet. */
  unsettled(): { loose: Cell[]; air: Piece[]; hurt: (Cell & { force: number })[] };
  /** Carries on from a saved world. */
  resume(from: { loose: readonly Cell[]; air: readonly Piece[]; hurt: readonly (Cell & { force: number })[] }): void;
  /** Blocks that have been hit but not smashed, and how close they are to breaking, from 0 to 1. */
  damaged(): (Cell & { form?: number; hurt: number })[];
}

const lowestFirst = (a: Cell, b: Cell) => a.y - b.y || a.x - b.x || a.z - b.z;
const keyOf = ({ x, y, z }: Cell) => `${x},${y},${z}`;
/**
 * How many columns of smashed blocks to work out at once. When something huge falls on something huge, thousands can be
 * smashed in a moment, and working out what that brings down all in one step would stop the game. The rest wait a few steps,
 * which is far less than the warning they get.
 */
const AT_ONCE = 200;

/**
 * Turns the collapse rule into something that happens over time. Blocks that lose their support crack for a moment,
 * which is a chance to prop them up, then drop straight down and shatter on whatever they hit. Built blocks they
 * land on are damaged, and that can start another collapse. Terrain isn't damaged.
 */
export function createCollapses(world: EditableBlocks, t: FallTuning): Collapses {
  /** Every block that has lost its support but hasn't dropped yet. Each keeps its own time, so none is cut short. */
  let waiting = new Map<string, Warning>();
  let pieces: Piece[] = [];
  let warned: FallingBlock[] = [];
  /** Trees destroyed or brought down while something is still waiting to fall. Their leaves could be part of it. */
  let felled: FallingBlock[] = [];
  /** Blocks that have been smashed, where nobody has worked out yet what that brings down. By chunk, so each lot is close together. */
  const smashed = new Map<string, Changed[]>();
  const hurt = new Map<string, { cell: Cell; block: number; form: number; force: number }>();
  const formAt = ({ x, y, z }: Cell) => world.form?.(x, y, z) ?? 0;
  /** How hard something is to smash. Thin shapes break more easily. */
  const toughnessOf = (block: number, form = 0) => (MATERIAL[block]?.toughness ?? 0) * shareOf(form);
  /** Blocks smashed by a strike, to be shown in the next step. */
  let struck: FallingBlock[] = [];

  const isTree = ({ block }: Changed) => { const kind = MATERIAL[block ?? BLOCK.air]?.kind; return kind === 'log' || kind === 'leaves'; };

  function changed(cells: readonly Changed[], warning = t.collapseWarning): void {
    if (!cells.length) return;
    // Whatever is here now is new, so it starts undamaged.
    for (const cell of cells) { hurt.delete(keyOf(cell)); waiting.delete(keyOf(cell)); }
    noteFelled(cells);
    // Taking blocks away can't prop anything up, so everything that was about to fall still is. Only look near the gaps.
    // Trees are different: leaves go with the nearest one, and breaking more of it can change which that is.
    if (!(waiting.size && cells.some(isTree)) && cells.every(({ x, y, z }) => world.get(x, y, z) === BLOCK.air)) {
      // A blast hurries along only what it brings down itself, not a collapse somewhere else.
      for (const block of findFalling(world, cells)) warn(waiting, block, warning, warning < t.collapseWarning);
      return;
    }
    // Look again at what was about to fall too, because this may have propped it up.
    const before = waiting;
    waiting = new Map();
    const hurried = new Set(warning < t.collapseWarning && before.size ? findFalling(world, cells).map(keyOf) : []);
    for (const block of findFalling(world, [...cells, ...felled, ...before.values(), ...[...smashed.values()].flat()])) warn(before, block, warning, hurried.has(keyOf(block)));
    smashed.clear();
  }

  /** Adds a block to those about to fall. If it already was in `before`, it keeps the time it had left, unless it's being hurried. */
  function warn(before: ReadonlyMap<string, Warning>, block: FallingBlock, warning: number, hurry: boolean): void {
    const key = keyOf(block);
    const old = before.get(key);
    waiting.set(key, { ...block, left: old ? (hurry ? Math.min(old.left, warning) : old.left) : warning, warning: old?.warning ?? warning });
    if (!old) warned.push(block);
  }

  /** Works out what comes down because of blocks that have been smashed, a few chunks at a time if there are a lot. */
  function settleSmashed(): void {
    const cells: Changed[] = [];
    const columns = new Set<number>();
    for (const [chunk, some] of smashed) {
      if (columns.size && columns.size + some.length > AT_ONCE) break;
      for (const cell of some) columns.add((cell.x + 32768) * 65536 + cell.z + 32768);
      cells.push(...some);
      smashed.delete(chunk);
    }
    changed(cells);
  }

  function noteFelled(cells: readonly Changed[]): void {
    for (const cell of cells) if (isTree(cell)) felled.push({ x: cell.x, y: cell.y, z: cell.z, block: cell.block! });
  }

  /** Hits a block. Returns it if that smashed it. */
  function hit(cell: Cell, force: number): FallingBlock | null {
    const block = world.get(cell.x, cell.y, cell.z);
    const form = formAt(cell);
    const toughness = toughnessOf(block, form);
    if (!toughness) return null;
    const key = keyOf(cell);
    const old = hurt.get(key);
    // Forget damage to a block that has since been replaced.
    const total = (old?.block === block && old.form === form ? old.force : 0) + force;
    if (total < toughness) {
      hurt.set(key, { cell, block, form, force: total });
      return null;
    }
    hurt.delete(key);
    // It can't fall as well.
    waiting.delete(key);
    world.set(cell.x, cell.y, cell.z, BLOCK.air);
    return { ...cell, block, form: form || undefined };
  }

  function mend(cell: Cell, share: number): number | null {
    const [key, block, form] = [keyOf(cell), world.get(cell.x, cell.y, cell.z), formAt(cell)];
    const old = hurt.get(key);
    if (!old || old.block !== block || old.form !== form) return null;
    const toughness = toughnessOf(block, form);
    old.force -= toughness * share;
    if (old.force > toughness * 1e-6) return old.force / toughness;
    hurt.delete(key);
    return 0;
  }

  function strike(cell: Cell, force: number): void {
    const block = world.get(cell.x, cell.y, cell.z);
    // Leaves are just pushed aside.
    if (MATERIAL[block]?.kind === 'leaves') {
      world.set(cell.x, cell.y, cell.z, BLOCK.air);
      waiting.delete(keyOf(cell));
      struck.push({ ...cell, block });
      return;
    }
    const smashed = hit(cell, force);
    if (smashed) struck.push(smashed);
  }

  function step(dt: number): Happenings {
    const fell: FallingBlock[] = [];
    for (const [key, one] of waiting) {
      one.left -= dt;
      if (one.left > 0) continue;
      // Everything about to fall that's stacked on top goes with it, instead of hanging there.
      for (let next: Warning | undefined = one, at = key; next; next = waiting.get((at = keyOf({ x: one.x, y: next.y + 1, z: one.z })))) {
        const { x, y, z, block, form }: Warning = next;
        waiting.delete(at);
        hurt.delete(at);
        fell.push({ x, y, z, block, form });
      }
    }
    fell.sort(lowestFirst);
    for (const { x, y, z, block, form } of fell) {
      world.set(x, y, z, BLOCK.air);
      pieces.push({ x, y, z, block, form, speed: 0, from: y });
    }
    if (waiting.size) noteFelled(fell);
    else felled = [];

    const landed: Landing[] = [];
    const broken = struck;
    struck = [];
    const still: Piece[] = [];
    for (const piece of pieces) {
      piece.speed = Math.min(piece.speed + t.gravity * dt, t.maxFallSpeed);
      const to = piece.y - piece.speed * dt;
      // Every block it passes through, in case it's falling fast.
      let below = Math.ceil(piece.y) - 1;
      while (below + 1 > to && below >= 0 && !SOLID[world.get(piece.x, below, piece.z)]) below--;
      if (below + 1 <= to) {
        piece.y = to;
        still.push(piece);
        continue;
      }
      const force = (MATERIAL[piece.block]?.weight ?? 1) * shareOf(piece.form ?? 0) * (piece.from - below - 1);
      landed.push({ x: piece.x, y: below + 1, z: piece.z, block: piece.block, form: piece.form, force, from: piece.from });
      const gone = hit({ x: piece.x, y: below, z: piece.z }, force);
      if (gone) broken.push(gone);
    }
    pieces = still;
    for (const cell of broken) {
      const chunk = `${cell.x >> 4},${cell.z >> 4}`;
      const some = smashed.get(chunk);
      if (some) some.push(cell);
      else smashed.set(chunk, [cell]);
    }
    settleSmashed();

    const happened = { warned, fell, landed, broken };
    warned = [];
    return happened;
  }

  function damaged(): (Cell & { form?: number; hurt: number })[] {
    const found = [];
    for (const [key, { cell, block, form, force }] of hurt) {
      if (world.get(cell.x, cell.y, cell.z) === block && formAt(cell) === form) found.push({ ...cell, form: form || undefined, hurt: force / toughnessOf(block, form) });
      else hurt.delete(key);
    }
    return found;
  }

  function resume(from: Parameters<Collapses['resume']>[0]): void {
    for (const piece of from.air) pieces.push({ ...piece });
    // Working it out again also covers anything that was propped up at the last moment.
    changed(from.loose);
    for (const { x, y, z, force } of from.hurt) {
      const block = world.get(x, y, z);
      if (MATERIAL[block]?.toughness) hurt.set(keyOf({ x, y, z }), { cell: { x, y, z }, block, form: formAt({ x, y, z }), force });
    }
  }

  return {
    changed, step, damaged, resume, strike, mend, batter: hit,
    toughnessAt: (x, y, z) => toughnessOf(world.get(x, y, z), formAt({ x, y, z })),
    leftAt(x, y, z) {
      const [block, form, old] = [world.get(x, y, z), formAt({ x, y, z }), hurt.get(keyOf({ x, y, z }))];
      return toughnessOf(block, form) - (old?.block === block && old.form === form ? old.force : 0);
    },
    unsettled: () => ({
      air: pieces.map((piece) => ({ ...piece })),
      loose: [...waiting.values(), ...[...smashed.values()].flat()].map(({ x, y, z }) => ({ x, y, z })),
      hurt: [...hurt.values()].filter(({ cell, block }) => world.get(cell.x, cell.y, cell.z) === block).map(({ cell, force }) => ({ x: cell.x, y: cell.y, z: cell.z, force })),
    }),
    get warnings() { return [...waiting.values()].sort(lowestFirst); },
    get pieces() { return pieces; },
  };
}
