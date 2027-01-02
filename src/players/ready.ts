import type { Tuning } from './player';
import type { BiomeName } from '../world/biomes';
import { BLOCK } from '../world/blocks';
import type { Cell, FallingBlock } from '../world/collapse';
import { HALF, HEIGHT } from '../world/generate';
import { stored } from '../world/kit/convert';
import { Build } from '../world/kit/grid';
import { type End, ENDS, type Ready, readyMade, WALK } from '../world/kit/ready';
import { settle } from '../world/kit/settle';
import { steady } from '../world/kit/stands';
import { isPlant, MATERIAL, SOLID, WET } from '../world/materials';
import { WAYS } from '../world/shapes';
import { allFull } from '../world/solid';
import type { World } from '../world/world';
import { facing, findTarget } from './aim';

// Putting down a whole building at once. The rules, from "Prefab buildings" in DESIGN.md:
// - It goes on the ground where the player points, far enough off that they're never inside it, and lines up with the grid.
// - The ground under it is levelled a little: low spots are filled with foundations, and high ones dug away.
// - Nothing anyone has built, no tree, no water and nobody can be in the way.
// - Near the end of a wall, another piece moves over to carry it on at the same height.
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
  readonly ends: readonly End[];
  /** The ground it covers: from x, z to x, z. */
  readonly reach: readonly [number, number, number, number];
}

const turned = (x: number, z: number, way: number): [number, number] => (way === 1 ? [z, -x] : way === 2 ? [-x, -z] : way === 3 ? [-z, x] : [x, z]);
const kits = new Map<string, Kit>();
/** One kind of building in a biome's own stone and timber, turned `way` quarter turns. Each is only worked out once. */
export function kitFor(kind: Ready, biome: BiomeName, way: number): Kit {
  const key = `${kind} ${biome} ${way}`;
  const found = kits.get(key);
  if (found) return found;
  const build = readyMade(kind, biome);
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
  const ends = ENDS[kind].map((end) => { const [x, z] = turned(end.x, end.z, way); return { x, z, way: (end.way + way) & 3, out: (end.out + way) & 3 }; });
  const reach = [Math.min(...cells.map(({ x }) => x)), Math.min(...cells.map(({ z }) => z)), Math.max(...cells.map(({ x }) => x)), Math.max(...cells.map(({ z }) => z))] as const;
  const kit = { cells, hollow, feet, ends, reach };
  kits.set(key, kit);
  return kit;
}

const REASONS = {
  built: 'Something is in the way', tree: 'A tree is in the way', water: "It can't stand in water", steep: 'The ground is too uneven here. Try somewhere flatter',
  someone: "Someone's in the way", you: "You're standing in the way", edge: 'Too close to the edge of the world', heart: 'Too close to the Heartstone', high: 'Too high up', nowhere: 'Point at the ground',
};
export type Why = keyof typeof REASONS;
export const whyWords = (why: Why): string => REASONS[why];

/** Where one would go: its middle, and the height of its first layer. `why` is what's wrong with that place, if anything is. */
export interface Spot extends Cell { kind: Ready; biome: BiomeName; way: number; joined: boolean; why: Why | null }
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

/** True if a wall stops just past this end of a piece, with its walkway and its front lined up. `y` is the height of its first layer. */
export function carriesOn(world: Pick<World, 'get'>, { x, z, way, out }: End, y: number): boolean {
  const [[dx, dz], [fx, fz]] = [WAYS[way]!, WAYS[out]!];
  // Leaves don't count, because building clears them away.
  const solid = (along: number, front: number, up: number) => { const block = world.get(x + dx * along + fx * front, y + up, z + dz * along + fz * front); return SOLID[block] === 1 && !isLoose(block); };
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
/** Where a piece has to go to carry on a wall that ends near `aim`, or null if none does. */
function joining(world: World, { ends }: Kit, aim: Cell): Cell | null {
  for (const by of NEARBY) for (const end of ends) {
    const [x, y, z] = [aim.x + by.x, aim.y + by.y, aim.z + by.z];
    if (y > 0 && carriesOn(world, { ...end, x, z }, y)) return { x: x - end.x, y, z: z - end.z };
  }
  return null;
}
/** Ground further above the aim than this is a cliff or a roof, not where it would stand. */
const ABOVE = 6;
/** How much room to leave between the player and the building. */
const ROOM = 1.2;

export interface Aim { eye: Cell & { yaw: number; pitch: number }; player: Standing; /** Everyone else. */ people: readonly Standing[]; /** Ground that can't be dug: see heartstone.ts. */ keeps(cell: Cell): boolean; biomeAt(x: number, z: number): BiomeName }

/** Works out where one would go, or null if the player isn't pointing at anything near enough. `turns` is how many times they've turned it. */
export function spotFor(world: World, kind: Ready, turns: number, { eye, player, people, keeps, biomeAt }: Aim, t: Tuning): Spot | null {
  const look = facing(eye.yaw, eye.pitch);
  const plants = allFull((x, y, z) => world.get(x, y, z) !== BLOCK.air);
  const target = findTarget(eye, look, t.readyReach, (x, y, z) => (SOLID[world.get(x, y, z)] ? world.boxes(x, y, z) : plants(x, y, z)));
  if (!target) return null;
  // The way the player is looking, along the ground.
  const flat = { x: -Math.sin(eye.yaw), z: -Math.cos(eye.yaw) };
  const ahead = WAYS.reduce((best, [x, z], way) => (flat.x * x + flat.z * z > flat.x * WAYS[best]![0] + flat.z * WAYS[best]![1] + 1e-6 ? way : best), 0);
  // Walls face away, as if the player is standing inside their own base. Houses have their door towards them.
  const way = (ahead + turns + (kind === 'house' ? 2 : 0)) & 3;
  let { x, z } = target.front;
  const biome = biomeAt(x, z);
  const kit = kitFor(kind, biome, way);
  const spot = (at: Cell, joined: boolean) => ({ kind, biome, way, ...at, joined, why: whyNot(world, kit, at, player, people, keeps, t) });
  const join = joining(world, kit, target.front);
  if (join) return spot(join, true);
  // Further off if it would be on top of them.
  const near = Math.min(...[0, 2].flatMap((i) => [1, 3].map((k) => kit.reach[i]! * flat.x + kit.reach[k]! * flat.z)));
  const short = ROOM - near - ((x + 0.5 - player.x) * flat.x + (z + 0.5 - player.z) * flat.z);
  if (short > 0) { x = Math.round(x + flat.x * short); z = Math.round(z + flat.z * short); }
  const from = Math.max(target.front.y, Math.floor(player.y)) + ABOVE;
  const floors = kit.feet.map((foot) => floorAt(world, x + foot.x, z + foot.z, from)).sort((a, b) => a - b);
  return spot({ x, y: floors[floors.length >> 1]!, z }, false);
}

/** What's wrong with putting one here, or null if nothing is. */
function whyNot(world: World, { cells, hollow, feet, reach }: Kit, at: Cell, player: Standing, people: readonly Standing[], keeps: Aim['keeps'], t: Tuning): Why | null {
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
    if (isLoose(block)) continue;
    if (WET[block]) return 'water';
    if (isTree(block)) return 'tree';
    if (block === BLOCK.heartstone) return 'heart';
    if (!isLand(block)) return 'built';
    if (cell.y >= t.readyDigs) return 'steep';
    if (keeps(spot)) return 'heart';
  }
  for (const { x, z } of feet) for (let down = 1; ; down++) {
    const block = world.get(at.x + x, at.y - down, at.z + z);
    if (WET[block]) return 'water';
    if (isTree(block)) return 'tree';
    if (!isLoose(block)) break;
    if (down > t.readyFills || at.y - down < 1) return 'steep';
    under.push({ x, y: -down, z });
  }
  // Nobody can be standing where the foundations go either.
  return whoIn(under);
}

/** Checks a place again with what's there now: what's wrong with it, or null if nothing is. It's for a server, which can't take a player's word for it. */
export const stillWrong = (world: World, { kind, biome, way, ...at }: Spot, player: Standing, people: readonly Standing[], keeps: Aim['keeps'], t: Tuning): Why | null => whyNot(world, kitFor(kind, biome, way), at, player, people, keeps, t);

/** Puts it down, and returns every space that changed. Only for a spot with nothing wrong with it. */
export function putDown(world: World, { kind, biome, way, ...at }: Spot): Cell[] {
  const { cells, hollow, feet } = kitFor(kind, biome, way);
  const changed: Cell[] = [];
  const set = (x: number, y: number, z: number, block: number, form = 0) => { if (world.set(x, y, z, block, form)) changed.push({ x, y, z }); };
  for (const { x, y, z } of hollow) if (world.get(at.x + x, at.y + y, at.z + z) !== BLOCK.air) set(at.x + x, at.y + y, at.z + z, BLOCK.air);
  for (const { x, z, block } of feet) for (let y = at.y - 1; y > 0 && isLoose(world.get(at.x + x, y, at.z + z)); y--) set(at.x + x, y, at.z + z, block);
  for (const { x, y, z, block, form } of cells) set(at.x + x, at.y + y, at.z + z, block, form);
  return changed;
}

/** One player's ready-made buildings. Call `step` every step, with what they've chosen, or null if they aren't placing one. */
export function createReadyMade(world: World, t: Tuning, keeps: Aim['keeps'], biomeAt: Aim['biomeAt']) {
  let spot: Spot | null = null;
  let wait = 0;
  /** Where they were looking when they put the last one down. */
  let just: { yaw: number; pitch: number; choice: string } | null = null;
  return {
    /** Where the chosen one would go, and what's wrong there. */
    get spot(): Spot | null { return spot; },
    /** True straight after one goes down, until they look away. Another preview would only hide what they've just built. */
    get resting(): boolean { return just !== null; },
    /** Puts one down if they've just clicked and nothing is wrong, and returns every space that changed. */
    step(choice: { kind: Ready; turns: number } | null, clicked: boolean, aim: Omit<Aim, 'keeps' | 'biomeAt'>, dt: number): { put: Spot | null; changed: Cell[] } {
      wait = Math.max(0, wait - dt);
      const { yaw, pitch } = aim.eye;
      const chosen = choice ? `${choice.kind} ${choice.turns}` : '';
      if (just && (just.choice !== chosen || Math.hypot(Math.atan2(Math.sin(yaw - just.yaw), Math.cos(yaw - just.yaw)), pitch - just.pitch) > t.readyRests)) just = null;
      spot = just ? null : choice && spotFor(world, choice.kind, choice.turns, { ...aim, keeps, biomeAt }, t);
      if (!spot || spot.why || !clicked || wait > 0) return { put: null, changed: [] };
      // A double click mustn't put down two.
      wait = t.readyRepeat;
      const put = spot;
      just = { yaw, pitch, choice: chosen };
      spot = null;
      return { put, changed: putDown(world, put) };
    },
  };
}
