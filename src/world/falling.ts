import { BLOCK } from './blocks';
import { type Cell, collapse, type EditableBlocks, type FallingBlock, findFalling } from './collapse';
import { MATERIAL } from './materials';

/** What this needs from src/data/tuning.json. */
export interface FallTuning { gravity: number; maxFallSpeed: number; collapseWarning: number }

/** A block on its way down. x and z are whole numbers, and y is the height of its underside. */
export interface Piece { x: number; y: number; z: number; block: number; speed: number; from: number }

/** A block that hit something and shattered. `force` is its weight times how far it fell, and `from` is the height it fell from. */
export interface Landing extends Cell { block: number; force: number; from: number }

/** Something that's about to come down. `left` runs from `warning` seconds to 0. */
export interface Warning { doomed: FallingBlock[]; left: number; warning: number }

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
  changed(cells: readonly Cell[], warning?: number): void;
  /** Blocks that left the world are in `fell` and `broken`. Redraw both. */
  step(dt: number): Happenings;
  readonly warnings: readonly Warning[];
  readonly pieces: readonly Piece[];
  /** Blocks that have been hit but not smashed, and how close they are to breaking, from 0 to 1. */
  damaged(): (Cell & { hurt: number })[];
}

const keyOf = ({ x, y, z }: Cell) => `${x},${y},${z}`;

/**
 * Turns the collapse rule into something that happens over time. Blocks that lose their support crack for a moment,
 * which is a chance to prop them up, then drop straight down and shatter on whatever they hit. Built blocks they
 * land on are damaged, and that can start another collapse. Terrain isn't damaged.
 */
export function createCollapses(world: EditableBlocks, t: FallTuning): Collapses {
  let waiting: (Warning & { cells: Cell[] })[] = [];
  let pieces: Piece[] = [];
  let warned: FallingBlock[] = [];
  const hurt = new Map<string, { cell: Cell; block: number; force: number }>();

  function changed(cells: readonly Cell[], warning = t.collapseWarning): void {
    if (!cells.length) return;
    const known = new Set(waiting.flatMap((w) => w.doomed.map(keyOf)));
    waiting.push({ cells: cells.map(({ x, y, z }) => ({ x, y, z })), doomed: [], left: warning, warning });
    // The change may have propped up something that was about to fall, or pulled down more.
    for (const w of waiting) w.doomed = findFalling(world, w.cells);
    waiting = waiting.filter((w) => w.doomed.length);
    for (const block of waiting.at(-1)?.doomed ?? []) if (!known.has(keyOf(block))) warned.push(block);
  }

  /** Hits the block under a landing. Returns it if that smashed it. */
  function hit(cell: Cell, force: number): FallingBlock | null {
    const block = world.get(cell.x, cell.y, cell.z);
    const toughness = MATERIAL[block]?.toughness;
    if (!toughness) return null;
    const key = keyOf(cell);
    const old = hurt.get(key);
    // Forget damage to a block that has since been replaced.
    const total = (old?.block === block ? old.force : 0) + force;
    if (total < toughness) {
      hurt.set(key, { cell, block, force: total });
      return null;
    }
    hurt.delete(key);
    world.set(cell.x, cell.y, cell.z, BLOCK.air);
    return { ...cell, block };
  }

  function step(dt: number): Happenings {
    const fell: FallingBlock[] = [];
    for (const w of waiting) w.left -= dt;
    for (const w of waiting.filter((each) => each.left <= 0)) fell.push(...collapse(world, w.cells));
    if (fell.length) {
      const gone = new Set(fell.map(keyOf));
      for (const w of waiting) w.doomed = w.doomed.filter((block) => !gone.has(keyOf(block)));
      for (const key of gone) hurt.delete(key);
      for (const { x, y, z, block } of fell) pieces.push({ x, y, z, block, speed: 0, from: y });
    }
    waiting = waiting.filter((w) => w.left > 0 && w.doomed.length);

    const landed: Landing[] = [];
    const broken: FallingBlock[] = [];
    const still: Piece[] = [];
    for (const piece of pieces) {
      piece.speed = Math.min(piece.speed + t.gravity * dt, t.maxFallSpeed);
      const to = piece.y - piece.speed * dt;
      // Every block it passes through, in case it's falling fast.
      let below = Math.ceil(piece.y) - 1;
      while (below + 1 > to && below >= 0 && world.get(piece.x, below, piece.z) === BLOCK.air) below--;
      if (below + 1 <= to) {
        piece.y = to;
        still.push(piece);
        continue;
      }
      const force = (MATERIAL[piece.block]?.weight ?? 1) * (piece.from - below - 1);
      landed.push({ x: piece.x, y: below + 1, z: piece.z, block: piece.block, force, from: piece.from });
      const smashed = hit({ x: piece.x, y: below, z: piece.z }, force);
      if (smashed) broken.push(smashed);
    }
    pieces = still;
    changed(broken);

    const happened = { warned, fell, landed, broken };
    warned = [];
    return happened;
  }

  function damaged(): (Cell & { hurt: number })[] {
    const found = [];
    for (const [key, { cell, block, force }] of hurt) {
      if (world.get(cell.x, cell.y, cell.z) === block) found.push({ ...cell, hurt: force / MATERIAL[block]!.toughness! });
      else hurt.delete(key);
    }
    return found;
  }

  return {
    changed, step, damaged,
    get warnings() { return waiting; },
    get pieces() { return pieces; },
  };
}
