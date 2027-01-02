import type { Button } from '../players/build';
import { BLOCK } from './blocks';
import type { Blocks, Cell, EditableBlocks } from './collapse';
import { HALF, HEIGHT } from './generate';
import { isPlant, MATERIAL, SOLID, WET } from './materials';

// The rules, from "Choosing a location" in DESIGN.md:
// - The Heartstone goes on level natural ground, solid all the way down, with nothing above it but sky. So it's never
//   underground, and nothing can be dug out from under it.
// - Raiders must be able to walk to it, so never on a pillar or cut off by water. Only the land counts here. Anything
//   players have built can be broken through, and a moat dug afterwards can be bridged.
// - The ground right around it can't be dug, so nobody can turn it into a pillar later.

/** Long enough ago not to matter, in seconds. Saves can't hold Infinity. */
export const LONG_AGO = 9999;
/** How many blocks high it stands. */
export const TALL = 3;
/** What this needs from src/data/tuning.json. */
export interface HeartTuning { heartGround: number; heartRoom: number; heartNudge: number; packUpTime: number; heartAgain: number; heartHealth: number; heartHeals: number; healAfter: number }

/** Why the Heartstone can't go somewhere. */
export type Refusal = 'blocked' | 'water' | 'ground' | 'uneven' | 'hollow' | 'ice' | 'sky' | 'cut off' | 'you';
const REFUSALS: Record<Refusal, string> = {
  blocked: "Something's in the way",
  water: "It can't stand in water",
  you: "You're standing in the way",
  uneven: 'It needs level ground. Point somewhere flatter',
  hollow: 'The ground under it is hollow',
  ice: "There's water under the ice here",
  ground: 'It needs natural ground under it',
  sky: 'It needs open sky above it',
  'cut off': 'Too cut off. It must be a place raiders can walk to',
};

const kindOf = (block: number) => MATERIAL[block]?.kind;
const isEmpty = (block: number) => block === BLOCK.air || (isPlant(block) && !WET[block]);

/** The height someone stands at on the land here, ignoring trees and anything built, or null where the water is too deep to wade. */
export function landAt(world: Blocks, x: number, z: number): number | null {
  for (let y = HEIGHT - 1, water = 0; y >= 0; y--) {
    const block = world.get(x, y, z);
    if (WET[block] && ++water > 1) return null;
    if (kindOf(block) === 'terrain' && block !== BLOCK.heartstone) return y + 1;
  }
  return null;
}

/** How far down raiders will drop in one go, and how far up they can step. */
const DROP = 3;
const CLIMB = 1;
/** True if raiders can walk over the land from one height to the next. */
export const canStep = (from: number, to: number) => to - from <= CLIMB && from - to <= DROP;

/** True if someone `room` blocks away could walk here over the land. */
export function canBeReached(world: Blocks, at: Cell, room: number): boolean {
  const heights = new Map<number, number | null>();
  const keyOf = (x: number, z: number) => (x - at.x + 512) * 1024 + z - at.z + 512;
  const height = (x: number, z: number) => {
    const key = keyOf(x, z);
    let found = heights.get(key);
    if (found === undefined) heights.set(key, (found = Math.abs(x) < HALF && Math.abs(z) < HALF ? landAt(world, x, z) : null));
    return found;
  };
  // Backwards, from here out, always carrying on from the furthest place so far. On open land that's nearly a straight line.
  const seen = new Set([keyOf(at.x, at.z)]);
  const edge: { x: number; y: number; z: number }[][] = [[at]];
  for (let far = 0; far >= 0;) {
    const next = edge[far]?.pop();
    if (!next) { far--; continue; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, z] = [next.x + dx, next.z + dz];
      if (seen.has(keyOf(x, z))) continue;
      const y = height(x, z);
      if (y === null || !canStep(y, next.y)) continue;
      const out = Math.max(Math.abs(x - at.x), Math.abs(z - at.z));
      if (out >= room) return true;
      seen.add(keyOf(x, z));
      (edge[out] ??= []).push({ x, y, z });
      far = Math.max(far, out);
    }
  }
  return false;
}

/** Where to come back to beside it: the clear space nearest to its own height, or over whatever's there if it's been closed in. */
export function beside(world: Blocks, { x, y, z }: Cell): { x: number; y: number; z: number } {
  const open = (cx: number, cy: number, cz: number) => !SOLID[world.get(cx, cy, cz)];
  let best = { x: x + (x + 2 < HALF ? 1 : -1), y, z };
  let least = Infinity;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let up = -DROP; up <= DROP; up++) {
    const [cx, cy, cz] = [x + dx, y + up, z + dz];
    if ((!dx && !dz) || cy < 1 || Math.max(Math.abs(cx), Math.abs(cz)) >= HALF - 1) continue;
    if (open(cx, cy - 1, cz) || !open(cx, cy, cz) || !open(cx, cy + 1, cz) || WET[world.get(cx, cy + 1, cz)]) continue;
    const far = Math.abs(up) * 2 + Math.hypot(dx, dz);
    if (far < least) [best, least] = [{ x: cx, y: cy, z: cz }, far];
  }
  return { x: best.x + 0.5, y: best.y, z: best.z + 0.5 };
}

/** True if the land is level right under and round this space, so it isn't on the edge of a step or squeezed in beside one. */
function isLevel(world: Blocks, { x, y, z }: Cell): boolean {
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    if (kindOf(world.get(x + dx, y - 1, z + dz)) !== 'terrain' || kindOf(world.get(x + dx, y, z + dz)) === 'terrain') return false;
  }
  return true;
}

/** Why the Heartstone can't stand with its foot in this space, or null if it can. `ground` is how far round it the ground is kept. */
export function whyNot(world: Blocks, { x, y, z }: Cell, room: number, ground: number): Refusal | null {
  if (y < 1 || y + TALL > HEIGHT) return 'sky';
  for (let up = 0; up < TALL; up++) {
    const block = world.get(x, y + up, z);
    if (!isEmpty(block)) return WET[block] ? 'water' : 'blocked';
  }
  for (let above = y + TALL; above < HEIGHT; above++) if (!isEmpty(world.get(x, above, z))) return 'sky';
  if (kindOf(world.get(x, y - 1, z)) !== 'terrain') return 'ground';
  if (!isLevel(world, { x, y, z })) return 'uneven';
  // Right round it too, so it isn't down a well.
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let above = y + TALL; above < HEIGHT; above++) {
    if (!isEmpty(world.get(x + dx, above, z + dz))) return 'sky';
  }
  // All the ground it will keep has to be solid right down, or a cellar and a moat could bring it down later.
  for (let dx = -ground; dx <= ground; dx++) for (let dz = -ground; dz <= ground; dz++) {
    let under = y - 1;
    while (under >= 0 && kindOf(world.get(x + dx, under, z + dz)) !== 'terrain') under--;
    for (; under >= 0; under--) {
      const block = world.get(x + dx, under, z + dz);
      if (kindOf(block) !== 'terrain') return block === BLOCK.water ? 'ice' : 'hollow';
    }
  }
  return canBeReached(world, { x, y, z }, room) ? null : 'cut off';
}

/** Where someone's eyes are, and which way they're looking. A yaw of 0 faces -z. */
export interface Eye { x: number; y: number; z: number; yaw: number; pitch: number }
/** True if the foot of a Heartstone here would be well inside the view, with nothing solid in the way. */
export function inSight(world: Blocks, eye: Eye, { x, y, z }: Cell): boolean {
  const [dx, dy, dz] = [x + 0.5 - eye.x, y + 0.7 - eye.y, z + 0.5 - eye.z];
  const far = Math.hypot(dx, dy, dz);
  const flat = Math.cos(eye.pitch);
  if (-Math.sin(eye.yaw) * flat * dx + Math.sin(eye.pitch) * dy - Math.cos(eye.yaw) * flat * dz < far * IN_VIEW) return false;
  for (let i = 1; i < far * 4; i++) {
    const at = i / (far * 4);
    if (SOLID[world.get(Math.floor(eye.x + dx * at), Math.floor(eye.y + dy * at), Math.floor(eye.z + dz * at))]) return false;
  }
  return true;
}
/** The cosine of how far off the middle of the view still counts: about 33 degrees. */
const IN_VIEW = 0.84;

/** Checking whether raiders can get somewhere takes a while, so it stops looking after this many places they can't. */
const TRIES = 3;
/** Seconds between looking again at a place that hasn't changed. */
const CHECK_AGAIN = 0.25;
/**
 * Where the Heartstone goes when someone points here, and why it can't, or null if it can. Most land is gently stepped, so
 * if this isn't level it goes to the nearest place up to `heartNudge` blocks away that is, if that's `free`: out of the
 * player's way, and where they can see it.
 */
export function settle(world: Blocks, at: Cell, t: Pick<HeartTuning, 'heartRoom' | 'heartGround' | 'heartNudge'>, free: (cell: Cell) => boolean = () => true): { at: Cell; problem: Refusal | null } {
  const problem = whyNot(world, at, t.heartRoom, t.heartGround);
  if (problem !== 'uneven') return { at, problem };
  const near: Cell[] = [];
  for (let dx = -t.heartNudge; dx <= t.heartNudge; dx++) for (let dz = -t.heartNudge; dz <= t.heartNudge; dz++) {
    const y = landAt(world, at.x + dx, at.z + dz);
    if (y !== null && Math.abs(y - at.y) <= DROP) near.push({ x: at.x + dx, y, z: at.z + dz });
  }
  const far = ({ x, y, z }: Cell) => Math.hypot(x - at.x, y - at.y, z - at.z);
  let cut = 0;
  for (const cell of near.sort((a, b) => far(a) - far(b))) {
    if (far(cell) > t.heartNudge) break;
    if (!isLevel(world, cell) || !free(cell)) continue;
    const wrong = whyNot(world, cell, t.heartRoom, t.heartGround);
    if (!wrong) return { at: cell, problem: null };
    if (wrong === 'cut off' && ++cut === TRIES) return { at, problem: wrong };
  }
  return { at, problem };
}

/** What the player is doing this step. */
export interface Asked {
  /** The key that takes the Heartstone out of the pack, puts it back, and packs it up again once it's placed. */
  key: Button;
  placing: Button;
  slot: number;
  /** The block being pointed at, and the space in front of it. */
  target: { block: Cell; front: Cell } | null;
  eye: Eye;
  /** True if a block here would be inside the player. */
  touches(cell: Cell): boolean;
  /** True while they're trying to break the block being pointed at. */
  digging: boolean;
  /** True while there are raiders about. It can't be packed up then. */
  raid: boolean;
}

/** One base's Heartstone: in the pack, in someone's hands, or standing. `at` is the space its foot fills. `from` is how much of it was left in a saved world. */
export function createHeartstone(world: EditableBlocks, t: HeartTuning, placed: Cell | null, from: { health: number; calm: number } | null = null) {
  const stands = (cell: Cell | null) => !!cell && Array.from({ length: TALL }, (_, up) => world.get(cell.x, cell.y + up, cell.z)).every((block) => block === BLOCK.heartstone);
  let at = stands(placed) ? placed : null;
  let held = false;
  let busy = false;
  let heldSlot = 0;
  let packing = 0;
  let spot: Cell | null = null;
  let refusal: Refusal | null = null;
  /** What's wrong with the place last checked, apart from someone standing in it. */
  let problem: Refusal | null = null;
  /** How much more it can take, and seconds since it was last hit. */
  let health = at && from ? Math.min(t.heartHealth, from.health) : t.heartHealth;
  let calm = at && from ? from.calm : Infinity;
  let lost = false;
  /** Seconds since it was last taken out. Taking it out and putting it away over and over would make the copy of it flash. */
  let out = Infinity;
  /** Something to tell the player for a moment, and how many more seconds to show it. */
  let news = { words: '', left: 0 };
  /** The place last pointed at, and how long ago it was checked. Checking takes a moment, and nearly every step is the same place as the last. */
  let checked = '';
  let since = 0;

  const column = (cell: Cell): Cell[] => Array.from({ length: TALL }, (_, up) => ({ x: cell.x, y: cell.y + up, z: cell.z }));
  const fill = (cell: Cell, block: number): Cell[] => column(cell).filter((c) => world.set(c.x, c.y, c.z, block));

  function tell(words: string, left = 3): void { news = { words, left }; }

  /** True if this is the Heartstone, or ground it stops people digging. */
  function keeps({ x, y, z }: Cell): boolean {
    if (!at) return false;
    const block = world.get(x, y, z);
    return block === BLOCK.heartstone || (y < at.y && Math.abs(x - at.x) <= t.heartGround && Math.abs(z - at.z) <= t.heartGround && kindOf(block) === 'terrain');
  }

  /** The space on the ground nearest to what's being pointed at. */
  function spotAt(target: Asked['target']): Cell | null {
    if (!target) return null;
    const { x, y, z } = isPlant(world.get(target.block.x, target.block.y, target.block.z)) ? target.block : target.front;
    let down = 0;
    while (down < DROP && y - down > 1 && isEmpty(world.get(x, y - down - 1, z))) down++;
    return { x, y: y - down, z };
  }

  return {
    /** Where it stands, or null while it's being carried. */
    get at() { return at; },
    /** True while it's out of the pack, ready to place. */
    get held() { return held; },
    /** True while the hands have it, and until the button that placed it is let go. They can't build as well. */
    get busy() { return held || busy; },
    /** Where it would go, while it's held. */
    get spot() { return spot; },
    /** Why it can't go there, or null if it can. */
    get refusal() { return refusal; },
    /** How much of it is left, from 1 down to 0. */
    get strength() { return at ? Math.max(0, health / t.heartHealth) : 1; },
    /** What a saved world needs to know about it, or null if it's whole. At 0, it breaks as soon as the world is opened. */
    get wounds() { return at && health < t.heartHealth ? { health: Math.max(0, health), calm: Math.min(calm, LONG_AGO) } : null; },
    /** How it's doing: being hit, left alone but not mending yet, mending, or whole. */
    get state(): 'attacked' | 'hurt' | 'mending' | 'whole' {
      if (!at || (health >= t.heartHealth && calm >= 4)) return 'whole';
      return calm < 4 ? 'attacked' : calm <= t.healAfter ? 'hurt' : 'mending';
    },
    /** True on the step it breaks or falls, but not when it's packed up. */
    get lost() { return lost; },
    /** Raiders are hitting it. It breaks at the next step() if that's too much. */
    hit(by: number): void { health -= by; calm = 0; },
    /** Says something to the player about it, for a moment. */
    tell,
    /** How close it is to being packed up, from 0 to 1. */
    get packing() { return packing / t.packUpTime; },
    /** Something that has just happened, if there's anything to say about it. */
    get news(): string { return news.left > 0 ? news.words : ''; },
    /** What to tell the player about it, or nothing. `key` is the name of the key that takes it out. */
    words(aimed: Cell | null, key: string): string {
      if (news.left > 0) return news.words;
      // The bar at the top of the screen says so when it's being hit, and it can't be packed up then.
      if (at) return calm >= 4 && aimed && world.get(aimed.x, aimed.y, aimed.z) === BLOCK.heartstone ? `Hold ${key} to pack up the Heartstone` : '';
      if (!held) return `${key}: take out the Heartstone`;
      if (!spot) return 'Point at the ground nearby to place the Heartstone';
      return refusal ? REFUSALS[refusal] : 'Right click to place the Heartstone';
    },
    keeps,
    /** Call every step. Returns the blocks that changed. */
    step({ key, placing, slot, target, eye, touches, digging, raid }: Asked, dt: number): Cell[] {
      if (!placing.held) busy = false;
      news.left -= dt;
      out += dt;
      lost = false;
      calm += dt;
      if (calm > t.healAfter) health = Math.min(t.heartHealth, health + t.heartHeals * dt);
      if (at && (health <= 0 || !stands(at))) {
        // Until a broken one can be repaired, it just goes back in the pack. Nothing but raiders should be able to bring it
        // down, but if anything does, it's never lost.
        const rest = column(at).filter((c) => world.get(c.x, c.y, c.z) === BLOCK.heartstone && world.set(c.x, c.y, c.z, BLOCK.air));
        at = null;
        lost = true;
        packing = 0;
        tell(health <= 0 ? 'The raiders broke the Heartstone. It is back in your pack' : 'The Heartstone fell, so it is back in your pack', 6);
        return rest;
      }
      if (at) {
        if (digging && target && keeps(target.block) && world.get(target.block.x, target.block.y, target.block.z) !== BLOCK.heartstone) tell('The Heartstone protects this ground', 1.5);
        const aimed = target && world.get(target.block.x, target.block.y, target.block.z) === BLOCK.heartstone;
        packing = key.held && aimed && !raid ? packing + dt : 0;
        if (key.clicked && aimed && raid) tell("You can't move it with raiders about or on their way");
        if (packing < t.packUpTime) return [];
        const gone = fill(at, BLOCK.air);
        at = null;
        packing = 0;
        return gone;
      }
      if (key.clicked && (held || out >= t.heartAgain)) {
        held = !held;
        heldSlot = slot;
        if (held) out = 0;
      }
      // Choosing a block puts it away again.
      if (slot !== heldSlot) held = false;
      const pointed = held ? spotAt(target) : null;
      if (!pointed) { checked = ''; spot = refusal = problem = null; return []; }
      const same = (a: Cell | null, b: Cell) => a?.x === b.x && a.y === b.y && a.z === b.z;
      const outOfTheWay = (cell: Cell) => !column(cell).some(touches);
      // Where it's moved to has to be somewhere they can see, or they'd never know.
      const free = (cell: Cell) => outOfTheWay(cell) && inSight(world, eye, cell);
      const shown = spot;
      const here = `${pointed.x},${pointed.y},${pointed.z}`;
      since += dt;
      // The land, the player and the view can all change while it's held. It stays where it is for as long as it can.
      const stays = here === checked && !!shown && (same(shown, pointed) || free(shown));
      if (!stays) {
        ({ at: spot, problem } = settle(world, pointed, t, free));
        since = 0;
      } else if (placing.clicked || since > CHECK_AGAIN) {
        since = 0;
        if (problem || whyNot(world, shown!, t.heartRoom, t.heartGround)) ({ at: spot, problem } = settle(world, pointed, t, free));
      }
      checked = here;
      const going = spot!;
      refusal = problem ?? (outOfTheWay(going) ? null : 'you');
      // It only ever goes where the copy was, or right where they're pointing.
      if (!placing.clicked || refusal || !(same(shown, going) || same(pointed, going))) return [];
      at = going;
      held = false;
      busy = true;
      health = t.heartHealth;
      calm = Infinity;
      spot = null;
      return fill(at, BLOCK.heartstone);
    },
  };
}
export type Heartstone = ReturnType<typeof createHeartstone>;
