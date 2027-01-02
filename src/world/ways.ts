import { BLOCK } from './blocks';
import type { Blocks, Cell } from './collapse';
import { HALF, HEIGHT } from './generate';
import { isPlant, MATERIAL, WET } from './materials';

// How raiders find their way. From the Heartstone outwards, it works out the quickest way in from every place nearby,
// in seconds: walking, swimming, breaking through what's been built, and scrambling up banks.
// - They never dig the land or cut down trees, and only push through leaves.
// - They drop into ditches and scramble out again slowly, so a moat holds them up without stopping them.
// - They only scramble up land. Walls they have to break.

/** What this needs from src/data/tuning.json. */
export interface WayTuning { raiderSpeed: number; swimSpeed: number; raiderBreaks: number; raiderSwing: number; raiderRest: number; raiderClimb: number }

/** The next place to stand on the way in. */
export interface Step extends Cell { /** Seconds left from there, going this way. */ left: number }

// Nothing there is 0.
const WATER = 1;
const BUILT = 2;
const LAND = 3;
/** The furthest they'll go up or down in one go. */
const DEEP = 24;
/** The furthest they'll drop without climbing down, and how much quicker down is than up. */
export const DROPS = 4;
export const LOWER = 1.6;
/** Seconds to push through leaves. */
const LEAVES = 0.4;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** One column: what's in each space, and how many seconds it takes to get through it. */
interface Column { what: Uint8Array; takes: Float32Array }

/** Seconds to smash a block this tough. */
export const breakTime = (toughness: number, t: WayTuning) => Math.ceil(toughness / t.raiderBreaks) * (t.raiderSwing + t.raiderRest);

export interface Ways {
  /** Works out a bit more, looking at up to this many places. Returns true once it's finished. */
  work(most: number): boolean;
  /** Where to go from here, or null if there's no way from here, or this is as close as it gets. */
  next(x: number, y: number, z: number): Step | null;
  /** Everywhere there's a way from, with how many seconds it takes. */
  places(): Iterable<Step>;
}

/** Starts a map of the ways to the Heartstone, whose foot is at `goal`, from up to `reach` blocks away. */
export function findWays(world: Blocks, goal: Cell, reach: number, t: WayTuning, toughness: (x: number, y: number, z: number) => number): Ways {
  const size = reach * 2 + 1;
  const columns: (Column | undefined)[] = new Array(size * size);
  const inside = (x: number, z: number) => Math.abs(x - goal.x) <= reach && Math.abs(z - goal.z) <= reach && x >= -HALF && x < HALF && z >= -HALF && z < HALF;
  function columnAt(x: number, z: number): Column {
    const at = (z - goal.z + reach) * size + x - goal.x + reach;
    let column = columns[at];
    if (!column) {
      column = { what: new Uint8Array(HEIGHT + 2), takes: new Float32Array(HEIGHT + 2) };
      for (let y = 0; y < HEIGHT; y++) {
        const block = world.get(x, y, z);
        if (WET[block]) { column.what[y] = WATER; continue; }
        if (block === BLOCK.air || isPlant(block)) continue;
        const kind = MATERIAL[block]!.kind;
        if (kind === 'built' || kind === 'leaves') {
          column.what[y] = BUILT;
          column.takes[y] = kind === 'leaves' ? LEAVES : breakTime(toughness(x, y, z), t);
        } else column.what[y] = LAND;
      }
      columns[at] = column;
    }
    return column;
  }
  /** True if someone could be here, once anything built has been cleared out of the way. At the top of water counts. */
  const canBe = ({ what }: Column, y: number) => y > 0 && y < HEIGHT - 2 && what[y] !== LAND && what[y + 1] !== LAND
    && (what[y - 1]! >= BUILT || (what[y] === WATER && what[y + 1] !== WATER));

  // Spots are numbered by column, then height.
  const numberOf = (x: number, y: number, z: number) => ((z - goal.z + reach) * size + x - goal.x + reach) * HEIGHT + y;
  const placeOf = (spot: number): Cell => {
    const column = Math.floor(spot / HEIGHT);
    return { x: (column % size) - reach + goal.x, y: spot % HEIGHT, z: Math.floor(column / size) - reach + goal.z };
  };
  const best = new Map<number, number>();
  const onwards = new Map<number, number>();
  const done = new Set<number>();
  // Waiting spots, in tenths of a second, so the quickest is always next.
  const waiting: number[][] = [];
  let soonest = 0;
  const reached = (spot: number, seconds: number, next: number) => {
    if (seconds >= (best.get(spot) ?? Infinity) - 1e-6) return;
    best.set(spot, seconds);
    onwards.set(spot, next);
    (waiting[Math.floor(seconds * 10)] ??= []).push(spot);
  };
  for (const [dx, dz] of SIDES) for (const y of [goal.y - 1, goal.y, goal.y + 1]) {
    if (inside(goal.x + dx, goal.z + dz) && canBe(columnAt(goal.x + dx, goal.z + dz), y)) reached(numberOf(goal.x + dx, y, goal.z + dz), 0, -1);
  }

  /** Every way to get to this spot from beside it. */
  function spread(spot: number): void {
    const to = placeOf(spot);
    const here = columnAt(to.x, to.z);
    const left = best.get(spot)!;
    const pace = 1 / (here.what[to.y] === WATER ? t.swimSpeed : t.raiderSpeed);
    // Getting in here means clearing room for their body.
    const clear = here.takes[to.y]! + here.takes[to.y + 1]!;
    for (const [dx, dz] of SIDES) {
      const [x, z] = [to.x + dx, to.z + dz];
      if (!inside(x, z)) continue;
      const from = columnAt(x, z);
      // From the same height, or from higher up, dropping down into this column.
      for (let y = to.y, down = 0; y <= Math.min(to.y + DEEP, HEIGHT - 3); y++) {
        if (y > to.y) {
          if (here.what[y + 1] === LAND) break;
          down += here.takes[y + 1]!;
        }
        if (!canBe(from, y)) continue;
        const far = y - to.y;
        // Anything that would hurt to drop, they let themselves down.
        reached(numberOf(x, y, z), left + pace + clear + down + (far > DROPS && here.what[to.y] !== WATER ? far / (t.raiderClimb * LOWER) : far * 0.1), spot);
      }
      // From lower down: a step up, or a scramble up a bank.
      for (let y = to.y - 1, up = 0; y >= Math.max(1, to.y - DEEP); y--) {
        // There has to be room over their heads, all the way up.
        if (from.what[y + 2] === LAND) break;
        up += from.takes[y + 2]!;
        // A scramble needs land to hold on to, all the way up.
        if (y < to.y - 1 && here.what[y + 1] !== LAND) break;
        const high = to.y - y;
        if (high > 1 && here.what[to.y - 1] !== LAND) break;
        if (!canBe(from, y)) { if (from.what[y] === LAND) break; continue; }
        reached(numberOf(x, y, z), left + pace + clear + up + (high === 1 ? 0.2 : high / t.raiderClimb), spot);
      }
    }
  }

  return {
    work(most) {
      for (let n = 0; n < most;) {
        const spot = waiting[soonest]?.pop();
        if (spot === undefined) {
          if (++soonest >= waiting.length) return true;
          continue;
        }
        if (done.has(spot)) continue;
        done.add(spot);
        spread(spot);
        n++;
      }
      return soonest >= waiting.length;
    },
    next(x, y, z) {
      if (!inside(x, z) || y < 0 || y >= HEIGHT) return null;
      const next = onwards.get(numberOf(x, y, z));
      return next === undefined || next < 0 ? null : { ...placeOf(next), left: best.get(next)! };
    },
    *places() { for (const [spot, left] of best) yield { ...placeOf(spot), left }; },
  };
}
