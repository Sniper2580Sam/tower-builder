import { blastForce, blastReach } from '../players/tnt';
import type { Tuning } from '../players/player';
import { BLOCK } from './blocks';
import { type Blocks, type Cell, findFalling } from './collapse';
import { blockIndex, CHUNK, HEIGHT } from './generate';
import { isPlant, MATERIAL, WET } from './materials';

// How sappers choose where to leave their TNT. They look over the spots they can walk to beside whatever's in the way, work
// out what a blast at each would bring down, by the same rule the game collapses buildings with, and take the best.

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** The furthest they'll drop on the way to a spot. */
const DROP = 3;
/** How many spots to weigh up: those right beside something built first, and then the nearest to what's in the way. */
const SPOTS = 24;
/** What opening the way in is worth, in blocks brought down, and what each step of walking costs. */
const [OPENS, STEP] = [8, 0.25];
/** What a block that's damaged but not broken is worth, next to one that comes down. */
const SOFTENED = 0.25;

/** What sappers need to know about what's been built. */
export interface Supports {
  /** How much more a block can take, from 0 if it can't be broken. */
  left(x: number, y: number, z: number): number;
  /** Which blocks nothing can destroy. */
  keeps(cell: Cell): boolean;
}
/** Somewhere to leave TNT, and how to walk there. The route ends at the spot itself. */
export interface Spot { spot: Cell; route: Cell[] }

interface Ground { get(x: number, y: number, z: number): number; isSolid(x: number, y: number, z: number): boolean }
interface Reached extends Cell { from: Reached | null; steps: number }

/** Everywhere that can be walked to from here without breaking or climbing anything, or getting wet, nearest first. */
function walkable(world: Ground, from: Cell, within: (cell: Cell) => boolean): Reached[] {
  const open = (x: number, y: number, z: number) => !world.isSolid(x, y, z);
  const reached: Reached[] = [{ ...from, from: null, steps: 0 }];
  const seen = new Set([`${from.x},${from.y},${from.z}`]);
  for (let i = 0; i < reached.length; i++) {
    const here = reached[i]!;
    for (const [dx, dz] of SIDES) {
      const [x, z] = [here.x + dx, here.z + dz];
      // Up a step if there's room overhead, or else along, and down from there.
      let y = here.y + (open(here.x, here.y + 2, here.z) ? 1 : 0);
      if (!open(x, y + 1, z)) y--;
      while (y >= here.y - DROP && open(x, y, z) && open(x, y + 1, z) && open(x, y - 1, z)) y--;
      if (y < Math.max(1, here.y - DROP) || !open(x, y, z) || !open(x, y + 1, z) || WET[world.get(x, y, z)]) continue;
      const key = `${x},${y},${z}`;
      if (seen.has(key) || !within({ x, y, z })) continue;
      seen.add(key);
      reached.push({ x, y, z, from: here, steps: here.steps + 1 });
    }
  }
  return reached;
}
function routeTo(end: Reached): Cell[] {
  const route: Cell[] = [];
  for (let at: Reached | null = end; at; at = at.from) route.unshift({ x: at.x, y: at.y, z: at.z });
  return route;
}

/** The world as it would be with these blocks gone. */
function without(world: Blocks, gone: readonly Cell[]): Blocks {
  const copies = new Map<string, Uint8Array>();
  const chunk = (cx: number, cz: number) => copies.get(`${cx},${cz}`) ?? world.chunk!(cx, cz);
  if (world.chunk) for (const { x, y, z } of gone) {
    const key = `${x >> 4},${z >> 4}`;
    if (!copies.has(key)) copies.set(key, world.chunk(x >> 4, z >> 4).slice());
    copies.get(key)![blockIndex(x & (CHUNK - 1), y, z & (CHUNK - 1))] = BLOCK.air;
  }
  const missing = new Set(gone.map(({ x, y, z }) => `${x},${y},${z}`));
  return {
    get: (x, y, z) => (missing.has(`${x},${y},${z}`) ? BLOCK.air : world.get(x, y, z)),
    form: world.form && ((x, y, z) => world.form!(x, y, z)),
    forms: world.forms && ((cx, cz) => world.forms!(cx, cz)),
    chunk: world.chunk && chunk,
  };
}

/**
 * How much TNT here would do: every built block it would break or bring down counts as one, and those it only damages for
 * less. `falls` is how many of them come down because nothing holds them up any more, and `opens` is true if `wall` goes. Blasts are ragged, so this is only about right, but it's the best anyone can tell.
 */
export function worthOf(world: Blocks, at: Cell, wall: Cell, { left, keeps }: Supports, t: Tuning): { worth: number; falls: number; opens: boolean } {
  const gone: (Cell & { block: number })[] = [];
  let softened = 0;
  const wide = Math.ceil(t.blastRadius);
  for (let y = Math.max(1, at.y - wide); y <= Math.min(HEIGHT - 1, at.y + wide); y++) for (let x = at.x - wide; x <= at.x + wide; x++) for (let z = at.z - wide; z <= at.z + wide; z++) {
    const far = Math.hypot(x - at.x, y - at.y, z - at.z);
    if (far > t.blastRadius) continue;
    const block = world.get(x, y, z);
    const kind = MATERIAL[block]?.kind;
    if (block === BLOCK.air || WET[block] || isPlant(block) || keeps({ x, y, z })) continue;
    if (kind === 'built') {
      const share = blastForce(far, t) / (left(x, y, z) || Infinity);
      if (share < 1) { softened += share; continue; }
    } else if (kind === 'terrain' && far > blastReach(block, 0, t)) continue;
    gone.push({ x, y, z, block });
  }
  const built = ({ block }: { block: number }) => MATERIAL[block]?.kind === 'built';
  const falling = gone.length ? findFalling(without(world, gone), gone).filter(built) : [];
  const down = [...gone.filter(built), ...falling];
  return { worth: down.length + softened * SOFTENED, falls: falling.length, opens: down.some(({ x, y, z }) => x === wall.x && y === wall.y && z === wall.z) };
}

/**
 * Looks for the best place for TNT near `wall`, which is in the way, walking from `from`. It weighs up one spot each time
 * `look` is called, so that it never holds up the game, and returns undefined until it has made up its mind. null means
 * there's nowhere. `taken` says which spots someone else is seeing to, and a spot only counts if at least `least` blocks would
 * fall there.
 */
export function createSurvey(world: Blocks & Ground, from: Cell, wall: Cell, supports: Supports, t: Tuning, taken: (cell: Cell) => boolean, least = 0) {
  const near = ({ x, z }: Cell) => Math.max(Math.abs(x - wall.x), Math.abs(z - wall.z));
  const touches = ({ x, y, z }: Cell) => SIDES.some(([dx, dz]) => (MATERIAL[world.get(x + dx, y, z + dz)]?.toughness ?? 0) > 0);
  const rankOf = ({ x, y, z }: Cell) => Math.hypot(x - wall.x, y - wall.y, z - wall.z) + (touches({ x, y, z }) ? 0 : 100);
  const spots = walkable(world, from, (cell) => near(cell) <= t.sapperLooks && Math.abs(cell.y - wall.y) <= t.sapperLooks)
    .filter((cell) => near(cell) <= t.sapperLooks && !WET[world.get(cell.x, cell.y, cell.z)] && !taken(cell) && isNearBuilt(world, cell))
    .map((cell) => ({ cell, rank: rankOf(cell) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, SPOTS)
    .map(({ cell }) => cell);
  let best: Reached | null = null;
  let most = 0;
  return {
    look(): Spot | null | undefined {
      const spot = spots.shift();
      if (!spot) return best && { spot: { x: best.x, y: best.y, z: best.z }, route: routeTo(best) };
      const { worth, falls, opens } = worthOf(world, spot, wall, supports, t);
      const score = worth + (opens ? OPENS : 0) - spot.steps * STEP;
      if (worth > 0 && falls >= least && (!best || score > most)) [best, most] = [spot, score];
      return undefined;
    },
  };
}
export type Survey = ReturnType<typeof createSurvey>;

/** True if something built that TNT could damage is within two blocks, such as a wall at the top of the ditch this is in. */
export function isNearBuilt(world: Pick<Blocks, 'get'>, { x, y, z }: Cell): boolean {
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 0; dy <= 2; dy++) {
    if (dx * dx + dy * dy + dz * dz <= 5 && (MATERIAL[world.get(x + dx, y + dy, z + dz)]?.toughness ?? 0) > 0) return true;
  }
  return false;
}

/** The shortest walk to somewhere at least `clear` blocks from lit TNT, or to as far from it as there is. Empty if this is it. */
export function wayOut(world: Ground, from: Cell, tnt: { x: number; y: number; z: number }, clear: number): Cell[] {
  const far = ({ x, y, z }: Cell) => Math.hypot(x - tnt.x, y - tnt.y, z - tnt.z);
  const places = walkable(world, from, (cell) => far(cell) < clear + 3);
  const safe = places.find((cell) => far(cell) >= clear) ?? places.reduce((a, b) => (far(b) > far(a) + 0.5 ? b : a));
  return routeTo(safe).slice(1);
}
