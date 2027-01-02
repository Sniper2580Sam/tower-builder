import { BLOCK } from '../blocks';
import { findFalling } from '../collapse';
import { MATERIAL } from '../materials';
import { FITTING, joins, SIDE } from '../shapes';

// The kit plans buildings as if every block filled its space. In the game, blocks only hold each other up where they really
// touch, so a porch roof beside a thin post would fall the first time anyone dug nearby. This puts that right.

/** One block of a place, at its place in the world. */
export interface Cell { x: number; y: number; z: number; block: number; form: number }

const ROUNDS = 8;
const keyOf = (x: number, y: number, z: number) => ((x + 4096) * 8192 + z + 4096) * 256 + y;
const isBuilt = (block: number) => MATERIAL[block]?.kind === 'built';
const STRAPPED = { wood: BLOCK.strappedTimber, stone: BLOCK.strappedStone };

/**
 * Makes sure everything stands by the game's own rule. Thin posts and beams that something leans on become whole blocks,
 * and anything reaching too far gets iron straps. Whatever still can't stand is left out. `ground` is the height of the land.
 */
export function settle(cells: Cell[], ground: (x: number, z: number) => number): Cell[] {
  const all = new Map(cells.map((cell) => [keyOf(cell.x, cell.y, cell.z), cell]));
  const world = {
    get: (x: number, y: number, z: number) => all.get(keyOf(x, y, z))?.block ?? (y < ground(x, z) ? BLOCK.rock : BLOCK.air),
    form: (x: number, y: number, z: number) => all.get(keyOf(x, y, z))?.form ?? 0,
  };
  const shaped = {
    ...world,
    // findFalling wants shapes a chunk at a time.
    forms: (cx: number, cz: number) => chunks.get(`${cx},${cz}`),
  };
  let chunks = new Map<string, Uint8Array>();
  const shapes = () => {
    chunks = new Map();
    for (const { x, y, z, form } of all.values()) {
      if (!form) continue;
      const key = `${x >> 4},${z >> 4}`;
      let forms = chunks.get(key);
      if (!forms) chunks.set(key, (forms = new Uint8Array(16 * 16 * 128)));
      forms[(y << 8) | ((z & 15) << 4) | (x & 15)] = form;
    }
  };
  for (let round = 0; round < ROUNDS; round++) {
    shapes();
    const falls = findFalling(shaped, all.values());
    if (!falls.length) break;
    const down = new Set(falls.map(({ x, y, z }) => keyOf(x, y, z)));
    let changed = false;
    for (const { x, y, z } of falls) {
      const cell = all.get(keyOf(x, y, z));
      if (!cell || !isBuilt(cell.block) || round === ROUNDS - 1) continue;
      // Something beside or below that stands, and is close enough to lean on if one of them were thicker.
      for (const side of [3, 0, 1, 4, 5]) {
        const [dx, dy, dz] = SIDE[side]!;
        const key = keyOf(x + dx, y + dy, z + dz);
        const next = all.get(key);
        if (!next || down.has(key) || !isBuilt(next.block) || FITTING[next.form]) continue;
        if (joins(cell.form, next.form, side)) {
          // It does touch, so it has reached too far.
          if (MATERIAL[cell.block]!.span! >= 8 || FITTING[cell.form]) continue;
          cell.block = MATERIAL[cell.block]!.weight > 2 ? STRAPPED.stone : STRAPPED.wood;
        } else if (joins(cell.form, 0, side)) next.form = 0;
        else if (joins(0, next.form, side)) cell.form = 0;
        else cell.form = next.form = 0;
        changed = true;
        break;
      }
    }
    if (changed && round < ROUNDS - 2) continue;
    for (const key of down) { all.delete(key); }
  }
  return [...all.values()];
}
