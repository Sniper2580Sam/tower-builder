import { type Biome, BIOME_NAMES, type BiomeName, BIOMES } from '../world/biomes';
import { blockIndex, HEIGHT } from '../world/generate';
import { FULL, type Light } from '../world/light';
import { hash } from '../world/noise';
import type { Moment } from './day';

// When storms come and what they do to the sky. It's all worked out from the world's seed and its clock, so everyone in a
// world sees the same storm. It knows nothing about graphics, so it can be tested by itself.

export type StormKind = 'rain' | 'sea' | 'blizzard' | 'dust';
export const STORM_KINDS = ['rain', 'sea', 'blizzard', 'dust'] as const satisfies readonly StormKind[];
/** What a storm is like in each biome. */
export const STORM_IN: Record<BiomeName, StormKind> = {
  heartlands: 'rain', forest: 'rain', coast: 'sea', frostlands: 'blizzard', highlands: 'blizzard', badlands: 'dust',
};

/** `dark` is how dark the sky has gone, and `fall` is how hard it's raining, snowing or blowing. Both from 0 to 1. */
export interface Storm { dark: number; fall: number }
export interface StormTuning { stormEvery: number; stormMinutes: number; stormChance: number }

/** hash() gives whole numbers up to this. */
const WHOLE = 4294967296;
/** How far apart the middles of storms are, and how far each one reaches, in blocks. Past that it thins out over `EDGE`. */
const APART = 640;
const REACH = 400;
const EDGE = 160;
/** Seconds of darkening sky before anything falls, for it to get going, and for the sky to clear again. */
const WARNING = 40;
const BUILDS = 20;
const CLEARS = 40;

const ease = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** What a storm is like this many seconds after the sky starts to darken, if it lasts `long` seconds in all. */
export function stormAfter(since: number, long: number): Storm {
  return {
    dark: ease(0, WARNING, since) * (1 - ease(long - CLEARS, long, since)),
    fall: ease(WARNING, WARNING + BUILDS, since) * (1 - ease(long - CLEARS - BUILDS, long - CLEARS * 0.5, since)),
  };
}

/** The weather at this place, `time` seconds after the first sunrise. */
export function stormAt(seed: number, time: number, x: number, z: number, t: StormTuning): Storm {
  const [every, long] = [t.stormEvery * 60, t.stormMinutes * 60];
  const turn = Math.floor(time / every);
  const [i, j] = [Math.floor(x / APART), Math.floor(z / APART)];
  const now = { dark: 0, fall: 0 };
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
    const luck = (n: number) => hash(seed + 7001 + turn * 13 + n * 101, a, b) / WHOLE;
    if (luck(0) >= t.stormChance) continue;
    const far = Math.hypot(x - (a + 0.25 + luck(1) * 0.5) * APART, z - (b + 0.25 + luck(2) * 0.5) * APART);
    const share = 1 - ease(REACH, REACH + EDGE, far);
    if (!share) continue;
    const { dark, fall } = stormAfter(time - turn * every - luck(3) * (every - long), long);
    now.dark = Math.max(now.dark, dark * share);
    now.fall = Math.max(now.fall, fall * share);
  }
  return now;
}

/** A bolt of lightning. `at` is when, `way` is which way to look in radians, `far` is in blocks, and `shape` picks how it forks. */
export interface Bolt { at: number; way: number; far: number; shape: number }
/** At most one bolt every this many seconds, and it comes in the first part of them, so two are never close together. */
const BOLTS_EVERY = 12;
/** Seconds a bolt can be seen for. */
export const BOLT_LASTS = 0.7;
const SOUND = 340;
function boltIn(seed: number, turn: number): Bolt | null {
  const luck = (n: number) => hash(seed + 9001 + n * 101, turn, n) / WHOLE;
  if (luck(0) > 0.7) return null;
  return { at: (turn + luck(1) * 0.4) * BOLTS_EVERY, way: luck(2) * Math.PI * 2, far: 350 + luck(3) * 550, shape: Math.floor(luck(4) * 1000) };
}
/** The bolt that can be seen now, if there's a storm to see it in. */
export function boltAt(seed: number, time: number): Bolt | null {
  const bolt = boltIn(seed, Math.floor(time / BOLTS_EVERY));
  return bolt && time >= bolt.at && time < bolt.at + BOLT_LASTS ? bolt : null;
}
/** How bright a bolt is this many seconds after it strikes. It swells and fades once, and never flickers. */
export const boltGlow = (since: number) => ease(0, 0.12, since) * (1 - ease(0.16, BOLT_LASTS, since));
/** The bolt whose thunder gets here during the last `dt` seconds, if any. */
export function thunderAt(seed: number, time: number, dt: number): Bolt | null {
  const turn = Math.floor(time / BOLTS_EVERY);
  for (const bolt of [boltIn(seed, turn), boltIn(seed, turn - 1)]) {
    if (!bolt) continue;
    const heard = bolt.at + bolt.far / SOUND;
    if (heard <= time && heard > time - dt) return bolt;
  }
  return null;
}

/** How much of each kind of storm there is, adding up to 1. It blends from one to the next at the edge of a biome. */
export type Shares = Record<StormKind, number>;
interface Look { high: string; low: string; cloud: string; cloudShade: string; near: number; far: number; wind: number; sunlight: number }
/** The sky in the middle of the day, how much less far you see, from 0 to 1, how strong the wind is and how much sun gets through. */
const LOOKS: Record<StormKind, Look> = {
  rain: { high: '#5c6873', low: '#8f9ca4', cloud: '#7d8891', cloudShade: '#525d68', near: 0.3, far: 0.85, wind: 1.5, sunlight: 0.3 },
  sea: { high: '#4b5a68', low: '#7f929c', cloud: '#6b7a86', cloudShade: '#435060', near: 0.3, far: 0.85, wind: 1.8, sunlight: 0.25 },
  blizzard: { high: '#8b98a5', low: '#b9c4cc', cloud: '#9eabb6', cloudShade: '#7f8d9a', near: 0.05, far: 0.5, wind: 1.8, sunlight: 0.3 },
  dust: { high: '#a07c56', low: '#c29a6c', cloud: '#b08a61', cloudShade: '#86684a', near: 0.05, far: 0.5, wind: 1.8, sunlight: 0.4 },
};
const parts = (code: string) => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16) / 255);
const PARTS = Object.fromEntries(STORM_KINDS.map((kind) => [kind, Object.fromEntries((['high', 'low', 'cloud', 'cloudShade'] as const).map((name) => [name, parts(LOOKS[kind][name])]))])) as Record<StormKind, Record<'high' | 'low' | 'cloud' | 'cloudShade', number[]>>;
const blend = (shares: Shares, value: (kind: StormKind) => number) => STORM_KINDS.reduce((sum, kind) => sum + shares[kind] * value(kind), 0);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The same moment with a storm overhead: a grey sky, hardly any sun and softer shadows, but still light enough to build. */
export function stormy(moment: Moment, { dark }: Storm, shares: Shares): Moment {
  if (!dark) return moment;
  const { colours, bright } = moment;
  const over = (name: 'high' | 'low' | 'cloud' | 'cloudShade') => colours[name].map((v, c) => mix(v, blend(shares, (kind) => PARTS[kind][name][c]!) * bright, dark * 0.92)) as unknown as Moment['colours']['high'];
  const low = over('low');
  return {
    ...moment,
    strength: moment.strength * mix(1, blend(shares, (kind) => LOOKS[kind].sunlight), dark),
    // Nights are dark enough already.
    bright: bright * (1 - 0.2 * dark * bright), ambient: moment.ambient * (1 - 0.1 * dark * bright),
    stars: moment.stars * (1 - dark), clear: 1 - dark,
    colours: { ...colours, high: over('high'), low, cloud: over('cloud'), cloudShade: over('cloudShade'), sun: colours.sun.map((v, c) => mix(v, low[c]!, dark)) as unknown as Moment['colours']['sun'] },
  };
}
/** How far a storm's haze reaches is a share of this many blocks, however far people choose to see. */
const USUAL = 128;
/** Where haze starts and ends in blocks, if it ends at `clear` on a fine day, and how strong the wind is next to a calm day. */
export function stormAir({ dark, fall }: Storm, shares: Shares, clear: number): { near: number; far: number; wind: number } {
  const [near, far, wind] = (['near', 'far', 'wind'] as const).map((name) => blend(shares, (kind) => LOOKS[kind][name]));
  const upTo = Math.min(clear, USUAL);
  return { near: mix(clear * 0.5, upTo * 0.5 * near!, fall), far: mix(clear, upTo * far!, fall), wind: mix(1, wind!, Math.max(dark * 0.5, fall)) };
}

/** How open the sky is at this place, from 0 in a closed room to 1. */
export function openSky(light: Light, { x, y, z }: { x: number; y: number; z: number }): number {
  const [a, b, c] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  return b < 0 || b >= HEIGHT ? 1 : (light.chunk(a >> 4, c >> 4)[blockIndex(a & 15, b, c & 15)]! >> 4) / FULL;
}

/** Seconds for the look of a storm to change when walking into another biome. */
const CHANGES = 4;
/** The weather around one player. Call step() every step, and read the rest. `now` starts a storm straight away, for playtesting. */
export function createWeather(seed: number, biomeAt: (x: number, z: number) => Biome, t: StormTuning, now = false) {
  const kinds = new Map<Biome, StormKind>(BIOME_NAMES.map((name) => [BIOMES[name], STORM_IN[name]]));
  let storm: Storm = { dark: 0, fall: 0 };
  let thunder: Bolt | null = null;
  let shares: Shares | null = null;
  let since = 0;
  return {
    step(dt: number, time: number, x: number, z: number): void {
      since += dt;
      storm = stormAt(seed, time, x, z, t);
      if (now) {
        const asked = stormAfter(since, t.stormMinutes * 60);
        storm = { dark: Math.max(storm.dark, asked.dark), fall: Math.max(storm.fall, asked.fall) };
      }
      const here = kinds.get(biomeAt(Math.floor(x), Math.floor(z)))!;
      const next = Object.fromEntries(STORM_KINDS.map((kind) => [kind, Number(kind === here)])) as Shares;
      if (shares) for (const kind of STORM_KINDS) next[kind] = shares[kind] + Math.max(-dt / CHANGES, Math.min(dt / CHANGES, next[kind] - shares[kind]));
      shares = next;
      // It can be heard before the rain starts, as a warning.
      thunder = storm.dark > 0.3 && next.rain + next.sea > 0.5 ? thunderAt(seed, time, dt) : null;
    },
    get storm(): Storm { return storm; },
    /** The bolt whose thunder has just got here, if any. */
    get thunder(): Bolt | null { return thunder; },
    /** How loud the rain and the wind are, from 0 to 1. */
    get noise(): { rain: number; wind: number } {
      const { rain, sea, blizzard, dust } = this.shares;
      return { rain: storm.fall * (rain + sea), wind: Math.max(storm.dark * 0.3, storm.fall * (rain * 0.4 + sea * 0.8 + blizzard + dust)) };
    },
    get shares(): Shares { return shares ?? { rain: 1, sea: 0, blizzard: 0, dust: 0 }; },
    /** The world's seed, for the lightning. */
    seed,
  };
}
export type Weather = ReturnType<typeof createWeather>;
