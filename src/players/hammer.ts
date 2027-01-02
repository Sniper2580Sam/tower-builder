import { BLOCK } from '../world/blocks';
import { MATERIAL } from '../world/materials';
import type { Target } from './aim';
import { type Button, canBreak, type Struck } from './build';

type Cell = Target['block'];

/** What this needs from src/data/tuning.json. */
export interface HammerTuning { hammerRepeat: number; hammerMends: number }

/** The parts of the game it works on. */
export interface Site {
  world: { get(x: number, y: number, z: number): number; form(x: number, y: number, z: number): number; set(x: number, y: number, z: number, block: number): boolean; isChanged(x: number, y: number, z: number): boolean };
  /** True for blocks nobody can take away: see heartstone.ts. */
  keeps(cell: Cell): boolean;
  /** Takes away this much of a whole block's damage. Returns how much is left, or null if it wasn't damaged: see falling.ts. */
  mend(cell: Cell, share: number): number | null;
}

/** What happened in one step. */
export interface Hammered {
  /** True on the step a swing starts. */
  swung: boolean;
  /** The block that was taken down. */
  took: Struck | null;
  /** The block that was mended, and how damaged it still is, from 0 to 1. */
  mended: { cell: Cell; block: number; left: number } | null;
  /** True if it landed on something it can't take down. */
  refused: boolean;
}

/** Seconds from the start of a swing until it lands. It has to match the swing in render/swings.ts. */
const LANDS = 0.14;

/** True if players put this here. Land stays land, even when it's been moved. */
export const isPlaced = ({ world }: Pick<Site, 'world'>, { x, y, z }: Cell): boolean => MATERIAL[world.get(x, y, z)]?.kind === 'built' && world.isChanged(x, y, z);

/**
 * The builder's hammer. The left button takes down a block that players placed in one blow, whatever it's made of, and the
 * right one mends it. It does nothing to the land, or to anything that was there before the players.
 * A click near the end of a swing counts for the next blow. One any sooner doesn't, so a double click never takes two.
 */
export function createHammer(site: Site, t: HammerTuning) {
  const { world } = site;
  let wait = 0;
  /** The blow on its way, and the next one that's been asked for. */
  let blow: { mends: boolean; left: number } | null = null;
  let next: 'take' | 'mend' | null = null;
  /** True until they let go of a click that did something else. */
  let spent = false;

  function land(target: Target, mends: boolean, done: Hammered): void {
    const { block: cell, front, at } = target;
    const block = world.get(cell.x, cell.y, cell.z);
    if (mends) {
      if (!isPlaced(site, cell)) return;
      const left = site.mend(cell, t.hammerMends);
      if (left !== null) done.mended = { cell, block, left };
      return;
    }
    if (!canBreak(cell) || site.keeps(cell) || !isPlaced(site, cell)) { done.refused = true; return; }
    const form = world.form(cell.x, cell.y, cell.z);
    if (!world.set(cell.x, cell.y, cell.z, BLOCK.air)) return;
    const out = (way: 'x' | 'y' | 'z') => at[way] + (front[way] - cell[way]) * 0.15;
    done.took = { cell, block, form, done: 1, at: { x: out('x'), y: out('y'), z: out('z') } };
  }

  return {
    /**
     * `out` is true while it's in the player's hand, and `target` is what they're pointing at. `used` is true if this left
     * click has just put out TNT, or it would go on to take down the wall behind.
     */
    step(out: boolean, target: Target | null, breaking: Button, placing: Button, dt: number, used = false): Hammered {
      const done: Hammered = { swung: false, took: null, mended: null, refused: false };
      wait = Math.max(0, wait - dt);
      if (!out) { blow = next = null; return done; }
      if (used) { blow = next = null; spent = true; } else if (breaking.clicked || !breaking.held) spent = false;
      if (blow && (blow.left -= dt) <= 0) {
        if (target) land(target, blow.mends, done);
        blow = null;
      }
      const soon = wait <= t.hammerRepeat / 2;
      if (breaking.clicked && soon && !spent) next = 'take';
      else if (placing.clicked && soon) next = 'mend';
      const wants = next ?? (breaking.held && !spent ? 'take' : placing.held ? 'mend' : null);
      if (wants && wait === 0) {
        blow = { mends: wants === 'mend', left: LANDS };
        wait = t.hammerRepeat;
        next = null;
        done.swung = true;
      }
      return done;
    },
  };
}
