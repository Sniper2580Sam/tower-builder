import type { Tuning } from './player';
import type { BiomeName } from '../world/biomes';
import { BLOCK } from '../world/blocks';
import type { Cell, FallingBlock } from '../world/collapse';
import { blockIndex, HALF, HEIGHT } from '../world/generate';
import { stored } from '../world/kit/convert';
import { Build } from '../world/kit/grid';
import { CLIMB, type End, endsOf, FULL, LEAST, type Ready, readyMade, type Size, WALK } from '../world/kit/ready';
import { settle } from '../world/kit/settle';
import { steady } from '../world/kit/stands';
import { isPlant, MATERIAL, SOLID, WET } from '../world/materials';
import { WAYS } from '../world/shapes';
import { allFull } from '../world/solid';
import type { World } from '../world/world';
import { PLACEABLE } from './build';
import { facing, findTarget } from './aim';

// Putting down a whole building at once. The rules, from "Prefab buildings" in DESIGN.md:
// - It goes on the ground where the player points, far enough off that they're never inside it, and lines up with the grid.
// - The ground under it is levelled a little: low spots are filled with foundations, and high ones dug away.
// - Nothing anyone has built, no tree, no water and nobody can be in the way.
// - It goes at the same height as the nearest wall, if the ground allows, so that the two can meet.
// - Near the end of a wall, another piece turns and moves over to carry it on at the same height.
// - A wall or a corner gets shorter to fit the space that's left, so that a ring of them closes, however far off the next wall is. It never gets longer.
// - Once it's down, it's only blocks.

/** What to call each one. */
export const READY_NAMES: Record<Ready, string> = { wall: 'Wall', corner: 'Corner with steps', gate: 'Gate', tower: 'Tower', house: 'House' };

/** A building ready to go down. Places are counted from its middle, and y 0 is the first layer above the ground. */
export interface Kit {
  readonly cells: readonly FallingBlock[];
  /** Spaces that have to be empty, such as rooms and doorways. */
  readonly hollow: readonly Cell[];
  /** Every column that stands on the ground, and the block to fill under it with. */
  readonly feet: readonly { x: number; z: number; block: number }[];
  /** The ground it covers: from x, z to x, z. */
  readonly reach: readonly [number, number, number, number];
}

const turned = (x: number, z: number, way: number): [number, number] => (way === 1 ? [z, -x] : way === 2 ? [-x, -z] : way === 3 ? [-z, x] : [x, z]);
const kits = new Map<string, Kit>();
/** What tells one kit from another. */
export const kitKey = (kind: Ready, biome: BiomeName, way: number, [a, b]: Size): string => `${kind} ${biome} ${way} ${a} ${b}`;
const endsAt = (kind: Ready, way: number, size: Size): readonly End[] => endsOf(kind, size).map((end) => { const [x, z] = turned(end.x, end.z, way); return { x, z, way: (end.way + way) & 3, out: (end.out + way) & 3 }; });
/** One kind of building in a biome's own stone and timber, turned `way` quarter turns. Each is only worked out once. */
export function kitFor(kind: Ready, biome: BiomeName, way: number, size: Size = FULL): Kit {
  const key = kitKey(kind, biome, way, size);
  const found = kits.get(key);
  if (found) return found;
  const build = readyMade(kind, biome, size);
  build.land = () => 0;
  steady(build);
  const all: FallingBlock[] = [];
  for (const [at, what] of build.cells) {
    const block = stored(what, way);
    if (!block) continue;
    const [lx, y, lz] = Build.place(at);
    const [x, z] = turned(lx, lz, way);
    // Kept away from the edge of the numbers settle() can count.
    all.push({ x, y: y + 1, z, ...block });
  }
  const cells = settle(all as Required<FallingBlock>[], () => 1).map((cell) => ({ ...cell, y: cell.y - 1 }));
  const hollow = [...build.cut ?? []].map((at) => { const [lx, y, lz] = Build.place(at); const [x, z] = turned(lx, lz, way); return { x, y, z }; }).filter(({ y }) => y >= 0);
  const feet = cells.filter(({ y }) => y === 0).map(({ x, z, block }) => ({ x, z, block: MATERIAL[block]!.weight >= 2 ? block : BLOCK.stone }));
  const reach = [Math.min(...cells.map(({ x }) => x)), Math.min(...cells.map(({ z }) => z)), Math.max(...cells.map(({ x }) => x)), Math.max(...cells.map(({ z }) => z))] as const;
  const kit = { cells, hollow, feet, reach };
  kits.set(key, kit);
  return kit;
}

const REASONS = {
  built: 'Something is in the way', tree: 'A tree is in the way', water: "It can't stand in water", steep: 'The ground is too uneven here. Try somewhere flatter',
  someone: "Someone's in the way", you: "You're standing in the way", edge: 'Too close to the edge of the world', heart: 'Too close to the Heartstone', high: 'Too high up', nowhere: 'Point at the ground', narrow: 'This gap is too short for it. A wall will fit', tower: "There's no room for a corner this close to the tower",
};
export type Why = keyof typeof REASONS;
export const whyWords = (why: Why): string => REASONS[why];

/**
 * Where one would go: its middle, and the height of its first layer. `why` is what's wrong with that place, if anything is.
 * `joined` says which end of which wall it carries on, if it does, and `closes` if it meets another one at its far end too.
 * `over` is the size a corner would be if it could be that small: see takes(). `next` is what should go here next or instead for it to meet
 * the next wall along, and `above` is how much higher it is than the nearest wall, if they can't be at the same height.
 */
export interface Spot extends Cell { kind: Ready; biome: BiomeName; way: number; size: Size; joined: string | null; closes: boolean; why: Why | null; over: Size | null; next?: Next; above?: number }
/** After a wall, a corner that will meet the next wall, and the other way round. Or a wall first, because a corner here would miss it. */
type Next = 'corner' | 'wall' | 'wallFirst' | null;
/** What to say about a spot. `turn` is the name of the key that turns a building. */
export function spotWords({ kind, size: [long, other], joined, closes, why, next, above = 0 }: Spot, turn: string): string {
  if (why) return whyWords(why);
  if (!joined) return above ? `${Math.abs(above)} ${Math.abs(above) > 1 ? 'blocks' : 'block'} ${above > 0 ? 'higher' : 'lower'} than the nearest wall, so they can't meet` : '';
  if (next === 'wallFirst') return 'A wall should go here first, or this corner will miss the next wall';
  if (next === 'wall') return 'In line with the next wall. Another wall will close the gap';
  if (next === 'corner') return `Joins the end of the wall, ${long} long. A corner goes next`;
  if (kind === 'corner') return `${closes ? 'Closes the corner' : 'Joins the end of the wall'}${Math.max(long, other) < CLIMB ? '. Too short for steps' : ''}`;
  if (closes) return `Fits the gap, ${long} long`;
  return kind === 'wall' ? `Joins the end of the wall, ${long} long. ${turn} makes it shorter` : 'Joins the end of the wall';
}
/** Someone who mustn't be built on. */
interface Standing { x: number; y: number; z: number; wide: number; tall: number }

const isTree = (block: number) => MATERIAL[block]?.kind === 'log';
/** Nothing is lost by building over these. */
const isLoose = (block: number) => block === BLOCK.air || MATERIAL[block]?.kind === 'leaves' || (isPlant(block) && !WET[block]);
const isLand = (block: number) => MATERIAL[block]?.kind === 'terrain' && block !== BLOCK.heartstone;

/** The height to stand at here, on the ground or on anything built, looking down from `from`. Trees don't count. */
function floorAt(world: World, x: number, z: number, from: number): number {
  let y = Math.min(HEIGHT - 1, from);
  while (y >= 0 && (isLoose(world.get(x, y, z)) || isTree(world.get(x, y, z)))) y--;
  return y + 1;
}

/** True if a wall stops just past this end of a piece, with its walkway and its front lined up. `y` is the height of its first layer. `apart` says which places to leave out, because another wall that meets it here is there. */
export function carriesOn(world: Pick<World, 'get'>, { x, z, way, out }: End, y: number, apart?: (x: number, z: number) => boolean): boolean {
  const [[dx, dz], [fx, fz]] = [WAYS[way]!, WAYS[out]!];
  // Leaves don't count, because building clears them away.
  const solid = (along: number, front: number, up: number) => {
    const [px, pz] = [x + dx * along + fx * front, z + dz * along + fz * front];
    const block = world.get(px, y + up, pz);
    return SOLID[block] === 1 && !isLoose(block) && !(along < 1 && apart?.(px, pz));
  };
  // A walkway with room to walk on it, a front that stands up higher, and nothing on this side yet.
  for (const front of [0, -1]) if (!solid(1, front, WALK - 1) || solid(1, front, WALK) || solid(1, front, WALK + 1) || solid(1, front, WALK + 2) || solid(0, front, WALK - 1)) return false;
  // Its lowest layer is built, and not ground, or a slit in a wall's face can look like the end of a lower one.
  if (isLand(world.get(x + dx, y, z + dz))) return false;
  // And it has to be a whole wall, open to the outside, and not only a ledge on the side of one.
  return solid(1, 1, WALK) && solid(1, 1, WALK + 1) && !solid(1, 2, WALK) && !solid(0, 1, WALK) && [0, 1, 2, 3, 4, 5].every((up) => solid(1, 0, up)) && !solid(0, 0, WALK - 2) && !solid(0, 0, WALK - 3);
}

/**
 * Pointing this near the end of a wall, or anywhere up it, carries it on. The nearest come first. Walls are taller than they
 * look from the top, so it searches further down than up.
 */
const [NEAR, BELOW, OVER] = [5, 10, 4];
const NEARBY: Cell[] = [];
for (let x = -NEAR; x <= NEAR; x++) for (let z = -NEAR; z <= NEAR; z++) for (let y = -BELOW; y <= OVER; y++) NEARBY.push({ x, y, z });
NEARBY.sort((a, b) => a.x ** 2 + a.z ** 2 - b.x ** 2 - b.z ** 2 || Math.abs(a.y) - Math.abs(b.y));
/** 1 for anything solid that isn't part of the land or a tree's leaves. */
const STANDS = Uint8Array.from({ length: 256 }, (_, block) => Number(SOLID[block] === 1 && !isLoose(block) && !isLand(block)));
/** False if there's nothing round here that could be a wall's walkway. It's far quicker than looking for the end of one. */
function anythingBuilt(world: World, { x, y, z }: Cell): boolean {
  const [low, high] = [Math.max(0, y - BELOW + WALK - 1), Math.min(HEIGHT - 1, y + OVER + WALK - 1)];
  for (let px = x - NEAR - 1; px <= x + NEAR + 1; px++) for (let pz = z - NEAR - 1; pz <= z + NEAR + 1; pz++) {
    const cells = world.chunk(px >> 4, pz >> 4);
    for (let i = blockIndex(px & 15, low, pz & 15); i <= blockIndex(px & 15, high, pz & 15); i += 256) if (STANDS[cells[i]!]) return true;
  }
  return false;
}
/** The place just past the end of a wall that's nearest to `aim`, with the way back to that wall, or null if there isn't one near. */
function endNear(world: World, aim: Cell): (End & { y: number }) | null {
  // Leaves don't count.
  const solid = (x: number, y: number, z: number) => { const block = world.get(x, y, z); return SOLID[block] === 1 && !isLoose(block); };
  if (!anythingBuilt(world, aim)) return null;
  for (const by of NEARBY) {
    const [x, y, z] = [aim.x + by.x, aim.y + by.y, aim.z + by.z];
    if (y <= 0 || solid(x, y + WALK - 1, z)) continue;
    for (let way = 0; way < 4; way++) {
      const [dx, dz] = WAYS[way]!;
      // Most places are nowhere near a wall, and this finds that out quickly.
      if (!STANDS[world.get(x + dx, y + WALK - 1, z + dz)] || solid(x + dx, y + WALK, z + dz)) continue;
      for (const out of [(way + 1) & 3, (way + 3) & 3]) if (carriesOn(world, { x, z, way, out }, y)) return { x, y, z, way, out };
    }
  }
  return null;
}

/** A piece turned and moved so that one of its ends is at `end`, which of its sides that is, and where its other end comes to. */
function against(kind: Ready, size: Size, end: End & { y: number }): { way: number; at: Cell; other: End; side: number } | null {
  for (let way = 0; way < 4; way++) {
    const ends = endsAt(kind, way, size);
    const i = ends.findIndex((one) => one.way === end.way && one.out === end.out);
    if (i < 0) continue;
    const at = { x: end.x - ends[i]!.x, y: end.y, z: end.z - ends[i]!.z };
    const other = ends[1 - i]!;
    return { way, at, side: i, other: { ...other, x: other.x + at.x, z: other.z + at.z } };
  }
  return null;
}
/** Every size a corner can be, the biggest first. */
const CORNER_SIZES: Size[] = [];
for (let a = FULL[0]; a >= 0; a--) for (let b = FULL[1]; b >= 0; b--) CORNER_SIZES.push([a, b]);
CORNER_SIZES.sort((one, two) => two[0] + two[1] - one[0] - one[1] || Math.abs(one[0] - one[1]) - Math.abs(two[0] - two[1]));
const USUAL_SIZES = CORNER_SIZES.filter((size) => Math.min(...size) >= LEAST.corner);

/** True for places in the last few blocks of the wall that this is the end of. */
const inWall = ({ x, z, way, out }: End, deep: number) => (px: number, pz: number): boolean => {
  const [[wx, wz], [fx, fz]] = [WAYS[way]!, WAYS[out]!];
  const [along, front] = [(px - x) * wx + (pz - z) * wz, (px - x) * fx + (pz - z) * fz];
  return along >= 1 && along <= deep && front >= -3 && front <= 2;
};
/** 1 for what ready-made walls are built of, and not for anything that players place one at a time. */
const WALLING = Uint8Array.from({ length: 256 }, (_, block) => Number(MATERIAL[block]?.kind === 'built' && !PLACEABLE.some((name) => BLOCK[name] === block)));
const isWalling = (world: World, { x, y, z }: Cell): boolean => WALLING[world.get(x, y, z)] === 1;
/** True if anything stands on top of the last few blocks of this wall, or right beside them: a tower, which would fall if they were taken away. */
function underTower(world: World, { x, y, z, way, out }: End & { y: number }, deep: number): boolean {
  const [[wx, wz], [fx, fz]] = [WAYS[way]!, WAYS[out]!];
  for (let along = 1; deep > 0 && along <= deep + 1; along++) for (let front = -3; front <= 3; front++) for (let up = WALK + 5; up < WALK + 10; up++) {
    if (isWalling(world, { x: x + wx * along + fx * front, y: y + up, z: z + wz * along + fz * front })) return true;
  }
  return false;
}
/**
 * The blocks a corner can take the place of: the ends of the walls it joins, where those were put down too close together.
 * `over` is the size it would have been if it could be that small. Its steps need the rail open one block further along.
 */
function takes(world: World, way: number, { x, y, z }: Cell, over: Size | null): ((cell: Cell) => boolean) | undefined {
  if (!over) return undefined;
  const ends = endsAt('corner', way, over).map((end) => ({ ...end, x: end.x + x, z: end.z + z }));
  const walls = ends.filter((end, i) => carriesOn(world, end, y, inWall(ends[1 - i]!, LEAST.corner + 1)) && !underTower(world, { ...end, y }, LEAST.corner - over[i]!)).map((end) => inWall(end, LEAST.corner + 1 - over[ends.indexOf(end)]!));
  return (cell) => walls.some((within) => within(cell.x, cell.z)) && isWalling(world, cell);
}
/** The biggest corner on from this end that meets another wall too, or null. */
function cornerTo(world: World, end: End & { y: number }): Size | null {
  const { other, side } = against('corner', FULL, end)!;
  const [[hx, hz], [ox, oz]] = [WAYS[end.way]!, WAYS[other.way]!];
  const wall = inWall(end, LEAST.corner + 1);
  return CORNER_SIZES.find((size) => {
    const [here, there] = [size[side]!, size[1 - side]!];
    // A shorter side brings the far end back by that much.
    const [less, lessThere] = [FULL[0] - here, FULL[1] - there];
    return carriesOn(world, { ...other, x: other.x + hx * less - ox * lessThere, z: other.z + hz * less - oz * lessThere }, end.y, wall);
  }) ?? null;
}

/** How far ahead to look for the next wall of a ring, and how far round a building to look for the nearest wall. */
const AHEAD = 40;
/** How much higher or lower the nearest wall can be before it's left out of it. */
const LEVELS = 9;
/**
 * The next wall round from this end, if one corner could join the two once the space between is filled: how far along this wall the
 * middle of that corner would be, and how far from there the other wall ends. Both count the corner, as its sides do.
 */
function nextWall(world: World, end: End & { y: number }): { here: number; there: number } | null {
  const { other } = against('corner', FULL, end)!;
  const [[hx, hz], [ox, oz]] = [WAYS[end.way]!, WAYS[other.way]!];
  const wall = inWall(end, LEAST.corner + 1);
  for (let sum = 0; sum <= AHEAD * 2; sum++) for (let here = Math.max(0, sum - AHEAD); here <= Math.min(AHEAD, sum); here++) {
    const there = sum - here;
    const [less, lessThere] = [FULL[0] - here, FULL[1] - there];
    if (carriesOn(world, { ...other, x: other.x + hx * less - ox * lessThere, z: other.z + hz * less - oz * lessThere }, end.y, wall)) return { here, there };
  }
  return null;
}

/** The height of the first layer of the nearest wall to here, or null if there isn't one. `y` is about how high it should be. */
function wallNear(world: World, { x, y, z }: Cell): number | null {
  let [nearest, found]: [number, number | null] = [Infinity, null];
  const built = (px: number, py: number, pz: number) => STANDS[world.get(px, py, pz)] === 1;
  const [low, high] = [Math.max(1, y - LEVELS), Math.min(HEIGHT - WALK - 1, y + LEVELS)];
  for (let cx = (x - AHEAD) >> 4; cx <= (x + AHEAD) >> 4; cx++) for (let cz = (z - AHEAD) >> 4; cz <= (z + AHEAD) >> 4; cz++) {
    const cells = world.chunk(cx, cz);
    // A walkway is two wide, so looking at every other block never misses one.
    for (let i = 0; i < 256; i += (i & 15) === 14 ? 18 : 2) {
      const px = (cx << 4) + (i & 15);
      const pz = (cz << 4) + (i >> 4);
      const far = (px - x) ** 2 + (pz - z) ** 2;
      if (far >= nearest || Math.abs(px - x) > AHEAD || Math.abs(pz - z) > AHEAD) continue;
      for (let at = low; at <= high; at++) {
        // Most places are nowhere near a wall, and this finds that out quickly.
        if (!WALLING[cells[i + ((at + WALK - 1) << 8)]!] || built(px, at + WALK, pz)) continue;
        // It has a front that stands up higher, with a foot that sticks out, and it's a wall all the way down.
        const isWall = WAYS.some(([fx, fz]) => [0, 1].some((by) => {
          const there = (front: number, up: number) => built(px + fx * (front + by), at + up, pz + fz * (front + by));
          return there(1, WALK) && there(1, WALK + 1) && there(1, 0) && !there(1, WALK - 3) && !there(2, WALK) && [0, -1].every((front) => !there(front, WALK) && !there(front, WALK + 1) && there(front, WALK - 1) && there(front, 0) && there(front, WALK - 3)) && there(-2, 0) && !there(-3, WALK);
        }));
        if (isWall) { [nearest, found] = [far, at]; break; }
      }
    }
  }
  return found;
}

/** True if something already built is where the walls of this corner would go. A quick look, before the corner itself is worked out. */
function blocked(world: World, size: Size, way: number, at: Cell): boolean {
  const built = (lx: number, lz: number) => {
    const [x, z] = turned(lx, lz, way);
    for (let y = 0; y < WALK + 2; y++) { const block = world.get(at.x + x, at.y + y, at.z + z); if (!isLoose(block) && !isLand(block)) return true; }
    return false;
  };
  for (let side = 3; side <= 6; side++) {
    for (let x = 6 - size[0]; x <= 6; x++) if (built(x, side)) return true;
    for (let z = 6 - size[1]; z <= 6; z++) if (built(side, z)) return true;
  }
  return false;
}

/**
 * How big a piece should be to go on from the end of a wall. A side of a corner can come out shorter than its own thickness,
 * if two walls end that close to each other: then the corner takes the place of the end of the wall as well. If it can meet another wall that's in line with its far end, it's
 * made to. Otherwise it only gets shorter if something built is in the way. `most` is the longest wall the player wants.
 */
function sizeAt(world: World, kind: Ready, end: End & { y: number }, most: number): { size: Size; closes: boolean; next: Next } {
  const meets = (size: Size) => { const to = against(kind, size, end); return to !== null && carriesOn(world, to.other, end.y); };
  if (kind === 'corner') {
    const size = cornerTo(world, end);
    if (size) return { size, closes: true, next: null };
    const clear = (one: Size) => { const to = against(kind, one, end)!; return !blocked(world, one, to.way, to.at); };
    const ahead = nextWall(world, end);
    if (ahead && ahead.here <= FULL[0]) {
      // Its far end comes out in line with the next wall, which is too far off to reach.
      const { side } = against(kind, FULL, end)!;
      for (let there = FULL[1]; there >= LEAST.corner; there--) {
        const one: Size = side ? [there, ahead.here] : [ahead.here, there];
        if (ahead.here < LEAST.corner || clear(one)) return { size: one, closes: false, next: 'wall' };
      }
    }
    return { size: USUAL_SIZES.find(clear) ?? FULL, closes: false, next: ahead && ahead.here > FULL[0] ? 'wallFirst' : null };
  }
  let gap = 1;
  while (gap <= FULL[0] && !meets([gap, FULL[1]])) gap++;
  if (kind !== 'wall') return { size: FULL, closes: gap === FULL[0], next: null };
  if (gap <= most) return { size: [gap, FULL[1]], closes: true, next: null };
  // Up to the first thing that's in the way. Walking along it is the same as looking at ever longer walls.
  const [[dx, dz], [fx, fz]] = [WAYS[(end.way + 2) & 3]!, WAYS[end.out]!];
  const clear = (along: number) => [-2, -1, 0, 1].every((front) => Array.from({ length: WALK + 2 }, (_, y) => world.get(end.x + dx * along + fx * front, end.y + y, end.z + dz * along + fz * front)).every((block) => isLoose(block) || isLand(block)));
  let long = 0;
  while (long < most && clear(long)) long++;
  // If it should meet another wall at a corner, it leaves enough room for one.
  const ahead = gap > FULL[0] ? nextWall(world, end) : null;
  if (ahead && ahead.here > LEAST.corner) long = Math.min(long, ahead.here - LEAST.corner);
  return { size: [long || most, FULL[1]], closes: false, next: ahead && long && ahead.here - long <= FULL[0] ? 'corner' : null };
}
/** How far down one can be dug in, and how high its foundations can be. Walls go further than houses, so that a ring can close on bumpy land. */
const limitsFor = (kind: Ready, t: Tuning) => (kind === 'house' ? { digs: t.readyDigs, fills: t.readyFills } : { digs: t.wallDigs, fills: t.wallFills });
/** Ground further above the aim than this is a cliff or a roof, not where it would stand. */
const ABOVE = 6;
/** How much room to leave between the player and the building. */
const ROOM = 1.2;

/** Which way the player is facing, as one of WAYS. It only changes from `last` once they've clearly turned, so a building doesn't flip back and forth. */
export function aheadOf(yaw: number, last: number | null = null): number {
  const along = ([x, z]: readonly [number, number]) => -Math.sin(yaw) * x - Math.cos(yaw) * z;
  const best = WAYS.reduce((most, way, i) => (along(way) > along(WAYS[most]!) + 1e-6 ? i : most), 0);
  return last !== null && along(WAYS[last]!) > along(WAYS[best]!) - 0.2 ? last : best;
}

export interface Aim { eye: Cell & { yaw: number; pitch: number }; player: Standing; /** Everyone else. */ people: readonly Standing[]; /** Ground that can't be dug: see heartstone.ts. */ keeps(cell: Cell): boolean; biomeAt(x: number, z: number): BiomeName; /** Which way they were facing last, as one of WAYS. */ ahead?: number | null; /** The longest wall they want. */ most?: number }

/** Works out where one would go, or null if the player isn't pointing at anything near enough. `turns` is how many times they've turned it. */
export function spotFor(world: World, kind: Ready, turns: number, { eye, player, people, keeps, biomeAt, ahead = null, most = FULL[0] }: Aim, t: Tuning): Spot | null {
  const look = facing(eye.yaw, eye.pitch);
  // Grass and flowers are never in the way of what someone is pointing at, but the top of the water is.
  const inWay = allFull((x, y, z) => { const block = world.get(x, y, z); return block !== BLOCK.air && !(isPlant(block) && !WET[block]); });
  const target = findTarget(eye, look, t.readyReach, (x, y, z) => (SOLID[world.get(x, y, z)] ? world.boxes(x, y, z) : inWay(x, y, z)));
  if (!target) return null;
  // The way the player is looking, along the ground.
  const flat = { x: -Math.sin(eye.yaw), z: -Math.cos(eye.yaw) };
  // Walls face away, as if the player is standing inside their own base. Houses have their door towards them.
  const way = (aheadOf(eye.yaw, ahead) + turns + (kind === 'house' ? 2 : 0)) & 3;
  let { x, z } = target.front;
  const biome = biomeAt(x, z);
  // At the end of a wall there's only one way round that fits, so that's the way it goes.
  const end = kind === 'house' ? null : endNear(world, target.front);
  if (end) {
    const { closes, ...first } = sizeAt(world, kind, end, most);
    let { size, next } = first;
    let { way, at } = against(kind, size, end)!;
    const over = kind === 'corner' ? size : null;
    const mine = takes(world, way, { ...at }, over);
    if (kind === 'corner') size = [Math.max(LEAST.corner, size[0]), Math.max(LEAST.corner, size[1])];
    const check = () => whyNot(world, kitFor(kind, biome, way, size), at, player, people, keeps, limitsFor(kind, t), mine);
    let why = check();
    // Something can still be in the way, such as a tree, or something small beside the wall and not in line with it.
    const whole = { size, way, at, why };
    while ((why === 'built' || why === 'tree' || why === 'water' || why === 'steep') && kind === 'wall' && !closes && size[0] > LEAST.wall) {
      size = [size[0] - 1, size[1]];
      ({ way, at } = against(kind, size, end)!);
      why = check();
      next = null;
    }
    if (why) ({ size, way, at, why } = whole);
    if (why === 'built' && over && endsAt(kind, way, over).some((one, i) => underTower(world, { ...one, x: one.x + at.x, y: at.y, z: one.z + at.z }, LEAST.corner - over[i]!))) why = 'tower';
    const narrow = why === 'built' && (kind === 'gate' || kind === 'tower') && sizeAt(world, 'wall', end, FULL[0]).closes;
    return { kind, biome, way, size, ...at, joined: `${end.x} ${end.y} ${end.z} ${end.way}`, closes, why: narrow ? 'narrow' : why, over, next };
  }
  const kit = kitFor(kind, biome, way);
  // Further off if it would be on top of them.
  const near = Math.min(...[0, 2].flatMap((i) => [1, 3].map((k) => kit.reach[i]! * flat.x + kit.reach[k]! * flat.z)));
  const short = ROOM - near - ((x + 0.5 - player.x) * flat.x + (z + 0.5 - player.z) * flat.z);
  if (short > 0) { x = Math.round(x + flat.x * short); z = Math.round(z + flat.z * short); }
  const from = Math.max(target.front.y, Math.floor(player.y)) + ABOVE;
  const floors = kit.feet.map((foot) => floorAt(world, x + foot.x, z + foot.z, from)).sort((a, b) => a - b);
  const at = { x, y: floors[floors.length >> 1]!, z };
  const spot = { kind, biome, way, size: FULL, joined: null, closes: false, over: null };
  const wrong = (one: Cell) => whyNot(world, kit, one, player, people, keeps, limitsFor(kind, t));
  const level = kind === 'house' ? null : wallNear(world, at);
  if (level === null || level === at.y) return { ...spot, ...at, why: wrong(at) };
  // At the same height as the nearest wall if it can be, or the two could never meet.
  return wrong({ ...at, y: level }) ? { ...spot, ...at, why: wrong(at), above: at.y - level } : { ...spot, ...at, y: level, why: null };
}

/** What's wrong with putting one here, or null if nothing is. `mine` says which blocks it can take the place of. */
function whyNot(world: World, { cells, hollow, feet, reach }: Kit, at: Cell, player: Standing, people: readonly Standing[], keeps: Aim['keeps'], { digs, fills }: { digs: number; fills: number }, mine?: (cell: Cell) => boolean): Why | null {
  if (at.x + reach[0] <= -HALF || at.z + reach[1] <= -HALF || at.x + reach[2] >= HALF - 1 || at.z + reach[3] >= HALF - 1) return 'edge';
  const filled = (cell: Cell, { x, y, z, wide, tall }: Standing) => Math.abs(at.x + cell.x + 0.5 - x) < (1 + wide) / 2 && Math.abs(at.z + cell.z + 0.5 - z) < (1 + wide) / 2 && at.y + cell.y < y + tall && at.y + cell.y + 1 > y;
  const whoIn = (some: readonly Cell[]) => (some.some((cell) => filled(cell, player)) ? 'you' : people.some((one) => some.some((cell) => filled(cell, one))) ? 'someone' : null);
  const who = whoIn(cells);
  if (who) return who;
  const under: Cell[] = [];
  for (const list of [cells, hollow]) for (const cell of list) {
    const spot = { x: at.x + cell.x, y: at.y + cell.y, z: at.z + cell.z };
    if (spot.y >= HEIGHT) return 'high';
    const block = world.get(spot.x, spot.y, spot.z);
    if (isLoose(block) || mine?.(spot)) continue;
    if (WET[block]) return 'water';
    if (isTree(block)) return 'tree';
    if (block === BLOCK.heartstone) return 'heart';
    if (!isLand(block)) return 'built';
    if (cell.y >= digs) return 'steep';
    if (keeps(spot)) return 'heart';
  }
  for (const { x, z } of feet) for (let down = 1; ; down++) {
    const block = world.get(at.x + x, at.y - down, at.z + z);
    if (WET[block]) return 'water';
    if (isTree(block)) return 'tree';
    if (!isLoose(block)) break;
    if (down > fills || at.y - down < 1) return 'steep';
    under.push({ x, y: -down, z });
  }
  // Nobody can be standing where the foundations go either.
  return whoIn(under);
}

/** Checks a place again with what's there now: what's wrong with it, or null if nothing is. It's for a server, which can't take a player's word for it. */
export const stillWrong = (world: World, { kind, biome, way, size, over, ...at }: Spot, player: Standing, people: readonly Standing[], keeps: Aim['keeps'], t: Tuning): Why | null => whyNot(world, kitFor(kind, biome, way, size), at, player, people, keeps, limitsFor(kind, t), takes(world, way, at, over));

/** True if one of these can come in this size. `over` is the size a corner would have been, before making it big enough to stand. */
export function isSize(kind: Ready, size: unknown, over: unknown): boolean {
  const whole = (one: unknown, least: number): one is Size => Array.isArray(one) && one.length === 2 && one.every((side, i) => Number.isInteger(side) && side >= least && side <= FULL[i]!);
  if (kind === 'corner') return whole(size, LEAST.corner) && (over === null || (whole(over, 0) && size.every((side, i) => side === Math.max(LEAST.corner, over[i]!))));
  return over === null && whole(size, kind === 'wall' ? LEAST.wall : FULL[0]) && size[1] === FULL[1];
}

/** Puts it down, and returns every space that changed. Only for a spot with nothing wrong with it. */
export function putDown(world: World, { kind, biome, way, size, ...at }: Spot): Cell[] {
  const { cells, hollow, feet } = kitFor(kind, biome, way, size);
  const changed: Cell[] = [];
  const set = (x: number, y: number, z: number, block: number, form = 0) => { if (world.set(x, y, z, block, form)) changed.push({ x, y, z }); };
  for (const { x, y, z } of hollow) if (world.get(at.x + x, at.y + y, at.z + z) !== BLOCK.air) set(at.x + x, at.y + y, at.z + z, BLOCK.air);
  for (const { x, z, block } of feet) for (let y = at.y - 1; y > 0 && isLoose(world.get(at.x + x, y, at.z + z)); y--) set(at.x + x, y, at.z + z, block);
  for (const { x, y, z, block, form } of cells) set(at.x + x, at.y + y, at.z + z, block, form);
  return changed;
}

/** How far they have to walk after putting one down before the next is offered, if they haven't looked away. */
const WALKED = 2;
/** One player's ready-made buildings. Call `step` every step, with what they've chosen, or null if they aren't placing one. */
export function createReadyMade(world: World, t: Tuning, keeps: Aim['keeps'], biomeAt: Aim['biomeAt']) {
  let spot: Spot | null = null;
  let ahead: number | null = null;
  /** How far they've turned it, and how many turns they'd asked for a step ago. */
  let [turns, asked] = [0, 0];
  /** The longest wall they want, and where that is. It's forgotten at the end of any other wall. */
  let [most, where] = [FULL[0], ''];
  let wait = 0;
  /** Where they were, and where they were looking, when they put the last one down. */
  let just: { x: number; z: number; yaw: number; pitch: number; choice: string } | null = null;
  return {
    /** Where the chosen one would go, and what's wrong there. */
    get spot(): Spot | null { return spot; },
    /** True straight after one goes down, until they look away or walk on. Another preview would only hide what they've just built. */
    get resting(): boolean { return just !== null; },
    /** Puts one down if they've just clicked and nothing is wrong, and returns every space that changed. */
    step(choice: { kind: Ready; turns: number } | null, clicked: boolean, aim: Omit<Aim, 'keeps' | 'biomeAt' | 'ahead' | 'most'>, dt: number): { put: Spot | null; changed: Cell[] } {
      wait = Math.max(0, wait - dt);
      const { yaw, pitch } = aim.eye;
      const chosen = choice ? `${choice.kind} ${choice.turns}` : '';
      if (just && (just.choice !== chosen || Math.hypot(Math.atan2(Math.sin(yaw - just.yaw), Math.cos(yaw - just.yaw)), pitch - just.pitch) > t.readyRests || Math.hypot(aim.eye.x - just.x, aim.eye.z - just.z) > WALKED)) just = null;
      if (choice && choice.turns !== asked) {
        const by = ((choice.turns - asked + 5) & 3) - 1;
        asked = choice.turns;
        // There's only one way round at the end of a wall, so the same key makes it shorter there instead.
        if (spot?.joined && spot.kind === 'wall' && choice.kind === 'wall') most = ((spot.size[0] - by - 1 + FULL[0]) % FULL[0]) + 1;
        else if (!spot?.joined) turns += by;
      }
      if (choice) ahead = aheadOf(yaw, ahead);
      const look = () => choice && spotFor(world, choice.kind, turns, { ...aim, keeps, biomeAt, ahead, most }, t);
      spot = just ? null : look();
      if (spot?.joined && spot.kind === 'wall') {
        if (spot.joined !== where) { where = spot.joined; if (most < FULL[0]) { most = FULL[0]; spot = look(); } }
      }
      if (!spot || spot.why || !clicked || wait > 0) return { put: null, changed: [] };
      // A double click mustn't put down two.
      wait = t.readyRepeat;
      const put = spot;
      just = { x: aim.eye.x, z: aim.eye.z, yaw, pitch, choice: chosen };
      [most, where] = [FULL[0], ''];
      spot = null;
      return { put, changed: putDown(world, put) };
    },
  };
}
