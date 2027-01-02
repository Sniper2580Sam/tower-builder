// What a shared world's server and its players say to each other. Everything is JSON text, one message at a time, and
// always arrives in the order it was sent. Long lists are flat rows of numbers, because a big collapse has thousands.
import { BLOCK } from '../../world/blocks';
import { HALF, HEIGHT } from '../../world/generate';
import { LAND_VERSION } from '../../world/land';
import { isForm } from '../../world/shapes';

/** Add one whenever any of this changes, so an old page and a new server never talk past each other. */
export const PROTOCOL = 1;
/** As many as DESIGN.md allows in one world. */
export const MOST_PLAYERS = 8;
/** The longest message a player can send, in letters. Real ones are far shorter. */
export const LONGEST = 16_384;
/** Updates are sent this often, counted in steps of the game: 20 times a second. */
export const SEND_EVERY = 3;

/** The first thing a player says. `seed` is the world they'd like, for when they're the one who opens it: only a world in the same browser asks. */
export interface Hello { hello: typeof PROTOCOL; land: number; name: string; seed?: number }
export const helloFrom = (name: string, seed?: number): Hello => ({ hello: PROTOCOL, land: LAND_VERSION, name, ...(seed !== undefined && { seed }) });

/** Where a player is and how they're doing: x, y, z, yaw, pitch, and CROUCHED and DOWN added together. */
export type Pose = [x: number, y: number, z: number, yaw: number, pitch: number, how: number];
export const [CROUCHED, DOWN] = [1, 2];

/**
 * Something a player does to the world. They see it straight away, and the server checks it and does it for everyone. `n`
 * counts up, and the server says which was the last it dealt with. `was` is what the player saw there, with its form
 * times 256: if that's changed meanwhile, someone else got there first.
 */
export type Act = { n: number } & (
  | { do: 'hit' | 'break' | 'take'; at: Spot; was: number }
  | { do: 'place'; at: Spot; now: number }
  | { do: 'mend' | 'light'; at: Spot }
  | { do: 'snuff'; fuse: number }
  | { do: 'ready'; at: Spot; kind: string; biome: string; way: number; /** See Spot in src/players/ready.ts. */ size: readonly [number, number]; over: readonly [number, number] | null });
export type Spot = [x: number, y: number, z: number];
export interface Said { me?: Pose; acts?: Act[] }

/** What the other players are shown someone doing. `done` is how close a block is to breaking, from 0 to 1. */
export type Deed = [who: number, did: 'hit' | 'break' | 'take' | 'place' | 'mend' | 'ready', x: number, y: number, z: number, value: number, done: number];

/** Each list is rows of numbers, one after another. A `value` is a block with its form times 256. */
export interface News {
  /** Seconds since the first sunrise. */
  time: number;
  /** The last act of this player's that has been dealt with. */
  ack: number;
  /** Every block that's different: x, y, z, value. In order, because one can change twice. */
  set?: number[];
  /** x, y, z, value, seconds of warning. */
  warned?: number[];
  /** Blocks that were about to fall, and aren't any more: x, y, z. */
  calmed?: number[];
  /** x, y, z, value. */
  fell?: number[];
  /** x, y, z, value, force, where it fell from. */
  landed?: number[];
  /** x, y, z, value. */
  broken?: number[];
  /** Each blast: where it was, then x, y, z, block for everything it destroyed. */
  blasts?: { at: Spot; gone: number[] }[];
  /** How damaged a block is now, from 0 to 1: x, y, z, share. */
  hurt?: number[];
  /** All the TNT that's lit: number, x, y, z, seconds left, seconds lit. */
  fuses?: number[];
  /** Players who have moved. */
  poses?: [who: number, ...Pose][];
  came?: [who: number, name: string][];
  went?: number[];
  deeds?: Deed[];
}

/** The whole world as it is right now, for someone who has just joined. */
export interface Welcome {
  welcome: number;
  seed: number;
  time: number;
  /** Changed chunks, packed as they are in a saved world. */
  chunks: Record<string, string>;
  /** x, y, z, value, seconds left, seconds of warning. */
  warned: number[];
  /** x, y, z, value, speed, where it fell from. */
  pieces: number[];
  hurt: number[];
  fuses: number[];
  people: { who: number; name: string; pose: Pose }[];
}
/** Instead of a welcome. The words are for the player. */
export interface Refusal { no: string }

export const rows = (list: readonly number[] | undefined, wide: number): number[][] => {
  const found: number[][] = [];
  if (list) for (let i = 0; i + wide <= list.length; i += wide) found.push(list.slice(i, i + wide));
  return found;
};
/** Three decimals are plenty, and a lot shorter. */
export const short = (n: number) => Math.round(n * 1000) / 1000;

const blocks = new Set<number>(Object.values(BLOCK));
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export const isSpot = (at: unknown): at is Spot => Array.isArray(at) && at.length === 3 && at.every(Number.isInteger) && at[1] >= 0 && at[1] < HEIGHT && Math.abs(at[0]) <= HALF && Math.abs(at[2]) <= HALF;
export const isValue = (value: unknown): value is number => isNumber(value) && Number.isInteger(value) && value >= 0 && blocks.has(value & 255) && isForm(value >> 8);
export function isPose(pose: unknown): pose is Pose {
  if (!Array.isArray(pose) || pose.length !== 6 || !pose.every(isNumber)) return false;
  const [x, y, z, , pitch] = pose as Pose;
  return Math.abs(x) <= HALF && Math.abs(z) <= HALF && y >= -1 && y <= HEIGHT * 4 && Math.abs(pitch) <= Math.PI / 2;
}
/** A name to show, or something better than nothing. */
export const nameFrom = (name: unknown, otherwise: string): string => (typeof name === 'string' && name.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 20).trim()) || otherwise;
