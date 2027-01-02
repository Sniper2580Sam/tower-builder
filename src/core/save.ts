// What a saved world is, and how it's written down. Plain functions, so a server can use the same format later.
// Following "Worlds and saving" in DESIGN.md, a save is the seed plus everything that has changed.
import { type Wears, WEARS } from '../players/damage';
import { type SavedSiege, SIDES } from './siege';
import { BLOCK } from '../world/blocks';
import { CHUNK, HALF, HEIGHT } from '../world/generate';
import { LAND_VERSION } from '../world/land';
import { isForm, SHAPE } from '../world/shapes';

/**
 * Add one whenever a save is written differently, and teach fromFile to read the older kind too. Files people have
 * already downloaded must always open: tests/saves has one of each version.
 */
export const SAVE_VERSION = 4;

export interface Spot { x: number; y: number; z: number }
export interface Place extends Spot { yaw: number; pitch: number; slot: number }
/** A block on its way down: see Piece in falling.ts. */
export interface InAir extends Spot { block: number; form?: number; speed: number; from: number }
/**
 * Things that were still going on: blocks about to fall and already falling, TNT that was lit (`theirs` if a raider left it), where falling lit TNT
 * fell from, and damage to blocks that haven't broken.
 */
export interface Unsettled { loose: Spot[]; air: InAir[]; lit: (Spot & { left: number; theirs?: boolean })[]; dropped: Spot[]; hurt: (Spot & { force: number })[] }

/** How the player is doing. `calm` is seconds since the last hit, and `down` is seconds until they're back up, or 0. `air` is how much is left, from 0 to 1. `safe` is how long raiders still can't hurt them. */
export interface Condition { health: number; calm: number; down: number; air: number; safe: number }
/** A player in the air or crouched: how fast they're going, and how high they fell from, so that reloading doesn't break the fall. */
export interface Motion { vx: number; vy: number; vz: number; top: number; crouched: boolean }
/** A raid that's going on: how many are still on their way, and everyone who has arrived. `up` is the ledge someone is climbing to, and `tnt` is how much a sapper still has, for sappers only. */
export interface Raid { coming: number; raiders: (Spot & { yaw: number; health: number; wears: Wears; up: Spot | null; tnt?: number })[] }

/** Everything about a world except its blocks. */
export interface About {
  /** Long and random, and nothing to do with the seed: two worlds can share a seed. */
  id: string;
  name: string;
  seed: number;
  /** Which version of the land it was made with: see LAND_VERSION. */
  land: number;
  /** When it was made and last saved, as ISO dates. */
  made: string;
  saved: string;
  /** Where the player was, or null if they haven't played it yet. */
  player: Place | null;
  /** The foot of the Heartstone, or null while it's still in the pack. */
  heartstone: Spot | null;
  /** Seconds played since the first sunrise, for the time of day, or null if it hasn't been played yet. New in version 2. */
  time: number | null;
  /** How much more the Heartstone can take, and seconds since it was last hit, or null if it's whole. This and the next four are new in version 3. */
  heart: { health: number; calm: number } | null;
  /** Null if they're in perfect health, with plenty of air. */
  condition: Condition | null;
  /** Null if they're standing on something. */
  motion: Motion | null;
  raid: Raid | null;
  /** The waves of a raid, or null if there isn't one. New in version 4, like the TNT that sappers carry and leave. */
  siege: SavedSiege | null;
  /** The shape last chosen for a block, for each one that isn't a full block: [block, shape from SHAPE]. */
  shapes: [block: number, shape: number][];
  unsettled: Unsettled;
}
/** `chunks` has the changed blocks of each chunk, packed, under "cx,cz". */
export interface Save extends About { chunks: Map<string, string> }
/** The changed blocks in one chunk: where each is, from blockIndex, and what's there now. A block's form, from shapes.ts, is added as 256 times its number. */
export type Changes = Iterable<readonly [index: number, block: number]>;

/** Something is wrong with a file. The message is meant for the player. */
export class BadSave extends Error {}

const CELLS = CHUNK * CHUNK * HEIGHT;
const SIDE = HALF / CHUNK;
const known = new Set<number>(Object.values(BLOCK));
const nothing = (): Unsettled => ({ loose: [], air: [], lit: [], dropped: [], hurt: [] });

/** Packs changes into a short string: the gap to the next block, then the block, for each in order. */
export function packChunk(changes: Changes): string {
  let bytes = '';
  let last = -1;
  const add = (value: number) => {
    // Seven bits at a time. The eighth says there's more to come, so there's no limit to how many kinds of block there are.
    for (; value > 127; value >>= 7) bytes += String.fromCharCode((value & 127) | 128);
    bytes += String.fromCharCode(value);
  };
  for (const [index, block] of [...changes].sort((a, b) => a[0] - b[0])) {
    add(index - last - 1);
    add(block);
    last = index;
  }
  return btoa(bytes);
}

export function unpackChunk(text: string): [index: number, block: number][] {
  let bytes: string;
  try { bytes = atob(text); } catch { throw new BadSave('This world is damaged, so it can\'t be opened.'); }
  const changes: [number, number][] = [];
  let i = 0;
  const next = (): number => {
    let value = 0;
    for (let shift = 0; shift < 28; shift += 7) {
      const byte = bytes.charCodeAt(i++);
      if (Number.isNaN(byte)) break;
      value |= (byte & 127) << shift;
      if (byte < 128) return value;
    }
    throw new BadSave('This world is damaged, so it can\'t be opened.');
  };
  for (let index = -1; i < bytes.length;) {
    index += next() + 1;
    const block = next();
    if (index >= CELLS) throw new BadSave('This world is damaged, so it can\'t be opened.');
    // A block this game doesn't know must be from a newer one.
    if (!known.has(block & 255) || !isForm(block >> 8)) throw new BadSave('This world was saved by a newer version of the game. Reload the page, then try again.');
    changes.push([index, block]);
  }
  return changes;
}

export function toFile({ chunks, ...about }: Save): string {
  return JSON.stringify({ game: 'tower-builder', version: SAVE_VERSION, ...about, chunks: Object.fromEntries(chunks) });
}

/** Reads a downloaded world. Files can come from anywhere, so nothing in one is trusted. Throws BadSave. */
export function fromFile(text: string): Save {
  let file: unknown;
  try { file = JSON.parse(text); } catch { throw new BadSave("This isn't a saved world."); }
  return read(file as Record<string, unknown>);
}

/**
 * A world as this browser keeps it. It might have been written by an older version of the game, or damaged, so it's
 * checked just like a file. Throws BadSave.
 */
export function fromStore(about: object, chunks: ReadonlyMap<string, string>): Save {
  // The very first ones had no version.
  return read({ version: 1, ...about, game: 'tower-builder', chunks: Object.fromEntries(chunks) });
}

/** Checks everything, and fills in anything that older versions didn't have. */
function read(file: Record<string, unknown>): Save {
  if (!file || file.game !== 'tower-builder' || typeof file.version !== 'number') throw new BadSave("This isn't a saved world.");
  if (file.version > SAVE_VERSION) throw new BadSave('This world was saved by a newer version of the game. Reload the page, then try again.');

  const { seed, chunks } = file;
  if (!Number.isSafeInteger(seed) || !chunks || typeof chunks !== 'object') throw new BadSave('This world is damaged, so it can\'t be opened.');
  const good = new Map<string, string>();
  for (const [key, packed] of Object.entries(chunks)) {
    // Only written one way, so no chunk can be in there twice.
    const [, cx, cz] = /^(0|-?[1-9]\d*),(0|-?[1-9]\d*)$/.exec(key) ?? [];
    const inside = (c: string | undefined) => c !== undefined && Number(c) >= -SIDE && Number(c) < SIDE;
    if (!inside(cx) || !inside(cz) || typeof packed !== 'string') throw new BadSave('This world is damaged, so it can\'t be opened.');
    unpackChunk(packed);
    good.set(key, packed);
  }
  const words = (value: unknown, other: string) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 60) : other);
  const day = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : new Date(0).toISOString());
  const messy = (file.unsettled ?? {}) as Record<string, unknown>;
  const spots = <K extends string>(value: unknown, extra: K[]) => (Array.isArray(value) ? value : [])
    .filter((spot: unknown) => hasNumbers(spot, ['x', 'y', 'z', ...extra]) && isBlock(spot as unknown as Spot))
    .map((spot) => Object.fromEntries(['x', 'y', 'z', ...extra].map((key) => [key, (spot as Record<string, number>)[key]])) as unknown as Spot & Record<K, number>);
  return {
    id: words(file.id, newId()),
    name: words(file.name, nameFor(seed as number)),
    seed: seed as number,
    land: typeof file.land === 'number' ? file.land : 0,
    made: day(file.made),
    saved: day(file.saved),
    player: readPlace(file.player),
    // Saves from before there was a Heartstone have one in the pack.
    heartstone: spots([file.heartstone], [])[0] ?? null,
    time: typeof file.time === 'number' && file.time >= 0 && file.time < 1e10 ? file.time : null,
    heart: hasNumbers(file.heart, ['health', 'calm']) && file.heart.health! >= 0 ? { health: file.heart.health!, calm: Math.max(0, file.heart.calm!) } : null,
    condition: hasNumbers(file.condition, ['health', 'calm', 'down']) && (file.condition.health! > 0 || file.condition.down! > 0)
      ? { health: Math.max(0, file.condition.health!), calm: Math.max(0, file.condition.calm!), down: Math.max(0, file.condition.down!), air: hasNumbers(file.condition, ['air']) ? file.condition.air! : 1, safe: hasNumbers(file.condition, ['safe']) ? Math.max(0, file.condition.safe!) : 0 } : null,
    motion: readMotion(file.motion),
    raid: readRaid(file.raid),
    siege: readSiege(file.siege),
    shapes: (Array.isArray(file.shapes) ? file.shapes : []).filter((pair): pair is [number, number] => Array.isArray(pair) && known.has(pair[0]) && Object.values<unknown>(SHAPE).includes(pair[1])).slice(0, 256).map(([block, shape]) => [block, shape]),
    unsettled: {
      loose: spots(messy.loose, []),
      air: (Array.isArray(messy.air) ? messy.air : []).slice(0, 50_000).filter(isInAir).map(({ x, y, z, block, form, speed, from }) => ({ x, y, z, block, ...(isForm(form!) && form && { form }), speed, from })),
      lit: (Array.isArray(messy.lit) ? messy.lit : []).flatMap((one: unknown) => spots([one], ['left']).map((spot) => ({ ...spot, ...((one as { theirs?: unknown }).theirs === true && { theirs: true }) }))),
      dropped: spots(messy.dropped, []),
      hurt: spots(messy.hurt, ['force']).filter(({ force }) => force > 0),
    },
    chunks: good,
  };
}

const hasNumbers = (value: unknown, keys: string[]): value is Record<string, number> =>
  !!value && typeof value === 'object' && keys.every((key) => Number.isFinite((value as Record<string, unknown>)[key]));
const isBlock = ({ x, y, z }: Spot) => [x, y, z].every(Number.isInteger) && y >= 0 && y < HEIGHT && Math.abs(x) <= HALF && Math.abs(z) <= HALF;

const isInAir = (value: unknown): value is InAir => hasNumbers(value, ['x', 'y', 'z', 'block', 'speed', 'from'])
  && isBlock({ x: value.x!, y: Math.floor(value.y!), z: value.z! }) && known.has(value.block!) && value.block !== BLOCK.air && value.speed! >= 0 && value.from! >= value.y!;

/** Faster than anyone could go, in blocks a second. */
const FASTEST = 200;
function readMotion(value: unknown): Motion | null {
  if (!hasNumbers(value, ['vx', 'vy', 'vz', 'top'])) return null;
  const { vx, vy, vz, top, crouched } = value as unknown as Motion;
  return [vx, vy, vz].some((speed) => Math.abs(speed) > FASTEST) || top > HEIGHT * 2 ? null : { vx, vy, vz, top, crouched: crouched === true };
}

/** Ledges are always right beside whoever is climbing. */
const isLedge = (up: unknown, { x, z }: Spot): up is Spot => hasNumbers(up, ['x', 'y', 'z']) && Math.abs(up.x! - x) < 3 && Math.abs(up.z! - z) < 3 && up.y! >= 0 && up.y! < HEIGHT * 2;

/** More raiders than anyone could send. */
const CROWD = 200;
/** More TNT than any sapper carries. */
const MOST_TNT = 9;
function readRaid(value: unknown): Raid | null {
  if (!hasNumbers(value, ['coming'])) return null;
  const { coming, raiders } = value as unknown as { coming: number; raiders: unknown };
  return {
    coming: Math.max(0, Math.min(CROWD, Math.floor(coming))),
    raiders: (Array.isArray(raiders) ? raiders : []).slice(0, CROWD)
      .filter((one): one is Raid['raiders'][number] => hasNumbers(one, ['x', 'y', 'z', 'yaw', 'health']) && one.health! > 0 && Math.abs(one.x!) < HALF - 1 && Math.abs(one.z!) < HALF - 1 && one.y! >= 0 && one.y! < HEIGHT * 2)
      .map(({ x, y, z, yaw, health, wears, up, tnt }) => ({ x, y, z, yaw, health, wears: WEARS.includes(wears) ? wears : 'mail', up: isLedge(up, { x, y, z }) ? { x: up.x, y: up.y, z: up.z } : null, ...(Number.isInteger(tnt) && tnt! >= 0 && { tnt: Math.min(MOST_TNT, tnt!) }) })),
  };
}

function readSiege(value: unknown): SavedSiege | null {
  if (!hasNumbers(value, ['wave', 'since', 'time', 'beaten', 'lost'])) return null;
  const { wave, wait, since, time, beaten, lost, side, muster } = value as unknown as SavedSiege;
  const count = (n: number) => Math.max(0, Math.floor(n));
  return {
    wave: count(wave), since: Math.max(0, since), time: Math.max(0, time), beaten: count(beaten), lost: count(lost),
    // Before the first wave there has to be a wait.
    wait: Number.isFinite(wait) ? Math.max(0, wait!) : wave < 1 ? 0 : null,
    side: (SIDES as readonly (string | null)[]).includes(side) ? side : null,
    muster: hasNumbers(muster, ['x', 'y', 'z']) && isBlock(muster as unknown as Spot) ? { x: muster.x!, y: muster.y!, z: muster.z! } : null,
  };
}

/** Where the player was, or null to begin at the start if that makes no sense. */
function readPlace(value: unknown): Place | null {
  if (!hasNumbers(value, ['x', 'y', 'z', 'yaw', 'pitch', 'slot'])) return null;
  const { x, y, z, yaw, pitch, slot } = value as unknown as Place;
  // Nobody can get closer to the edge than this, because it's solid.
  if (Math.abs(x) > HALF - 0.3 || Math.abs(z) > HALF - 0.3 || y < 0 || y > HEIGHT * 2 || Math.abs(pitch) > Math.PI / 2) return null;
  return { x, y, z, yaw, pitch, slot: Math.max(0, Math.floor(slot)) };
}

/** Browsers only have randomUUID on secure addresses, and a server on a home network isn't on one. */
export const newId = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** A brand new world. */
export function newWorld(seed: number, now = new Date()): Save {
  const date = now.toISOString();
  return { id: newId(), name: nameFor(seed), seed, land: LAND_VERSION, made: date, saved: date, player: null, heartstone: null, time: null, heart: null, condition: null, motion: null, raid: null, siege: null, shapes: [], unsettled: nothing(), chunks: new Map() };
}

/** Turns whatever someone typed into a seed. A whole number is used as it is, and the same words always give the same seed. */
export function seedFrom(typed: string): number {
  const text = typed.trim();
  if (/^-?\d{1,15}$/.test(text)) return Number(text);
  if (!text) return crypto.getRandomValues(new Uint32Array(1))[0]!;
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  return hash >>> 0;
}

const FIRST = ['Ash', 'Oak', 'Raven', 'Wolf', 'Stone', 'Thorn', 'Amber', 'Frost', 'Elder', 'Bram', 'Hazel', 'Iron', 'Larch', 'Falcon', 'Heron', 'Mist', 'Rowan', 'Stag', 'Winter', 'Copper'];
const LAST = ['ford', 'vale', 'holt', 'wick', 'mere', 'moor', 'combe', 'stead', 'march', 'reach', 'barrow', 'dale', 'watch'];
/** A name for a world, from its seed, so people have something better than a number to call it. */
export function nameFor(seed: number): string {
  const mixed = Math.imul(seed ^ (seed >>> 15) ^ 0x5bd1e995, 2654435761) >>> 0;
  return FIRST[mixed % FIRST.length]! + LAST[Math.floor(mixed / FIRST.length) % LAST.length]!;
}
