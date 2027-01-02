/** What the sky and light are like at one moment. It knows nothing about graphics, so it can be tested by itself. */
export interface Moment {
  /** Which way the sun and the moon are, as steps of length 1. */
  toSun: Way;
  toMoon: Way;
  /** Which of the two lights the land and casts shadows, and how strongly. They never do it both at once. */
  by: 'sun' | 'moon';
  strength: number;
  /** How bright it is outdoors, from about a third at night to 1 in the day. */
  bright: number;
  /** How much of the stars and moon shows, from 0 to 1. */
  stars: number;
  /** How much of the sun can be seen, from 0 behind storm clouds to 1. */
  clear: number;
  /** How much light comes from the whole sky, and its colours, from 0 to 1 for red, green and blue. */
  ambient: number;
  colours: Record<Name, Colour>;
}
export type Way = readonly [number, number, number];
export type Colour = readonly [number, number, number];

/**
 * `high` and `low` are the sky overhead and at the horizon, `sun` is the glow around the sun, and `above` and `below` are
 * the light from the sky and back up from the ground. Moonlight is blue but pale, so colours can still be told apart.
 */
const COLOURS = {
  night: { high: '#0f1a38', low: '#2c3d63', sun: '#2c3d63', cloud: '#56688f', cloudShade: '#33446b', above: '#a3b9ec', below: '#6f7ba0', light: '#b4caf8' },
  dusk: { high: '#2f4677', low: '#c98a78', sun: '#f08a55', cloud: '#c79a9c', cloudShade: '#6d6a8c', above: '#b9bce0', below: '#a08a86', light: '#ffae74' },
  golden: { high: '#5587c4', low: '#f1c9a0', sun: '#ffb469', cloud: '#ffe2c0', cloudShade: '#c1a6ab', above: '#e0dfee', below: '#b9a083', light: '#ffc282' },
  day: { high: '#5b9fda', low: '#bcd8e4', sun: '#ffdca2', cloud: '#fffaf0', cloudShade: '#b4c3d4', above: '#e6edf8', below: '#b8aa8c', light: '#ffe9c8' },
} as const;
/** The same, for strengths. `light` is the sun or moon, and `ambient` is the whole sky. */
const STRENGTHS = {
  night: { ambient: 1.05, bright: 0.33, stars: 1 },
  dusk: { ambient: 1.35, bright: 0.48, stars: 0.15 },
  golden: { ambient: 1.9, bright: 0.8, stars: 0 },
  day: { ambient: 2.35, bright: 1, stars: 0 },
} as const;
/** How high the sun is for each, from -1 straight below to 1 straight above. It blends from one to the next. */
const WHEN = [['night', -0.24], ['dusk', -0.04], ['golden', 0.13], ['day', 0.42]] as const;
const SUNLIGHT = 2.55;
const MOONLIGHT = 1.25;
/** The sun leans over to one side at midday, so walls always have a light side and a dark side. */
const LEAN = 0.62;
/** The moon only crosses the middle of the sky, so it gives light all night and its shadows turn slowly. In half turns. */
const MOON_PATH = [0.3, 0.7] as const;

export interface Lengths { dayMinutes: number; nightMinutes: number }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const parts = (code: string): Colour => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16) / 255) as unknown as Colour;
type Name = keyof typeof COLOURS.day;
const NAMES = Object.keys(COLOURS.day) as Name[];
/** The colours above, worked out once. */
const PARTS = Object.fromEntries(Object.entries(COLOURS).map(([when, codes]) => [when, Object.fromEntries(NAMES.map((name) => [name, parts(codes[name])]))])) as Record<keyof typeof COLOURS, Record<Name, Colour>>;
/** Across the sky from one horizon to the other, where `turn` is from 0 to 1. */
const across = (turn: number): Way => {
  const a = Math.PI * turn;
  return [Math.cos(a), Math.sin(a) * Math.cos(LEAN), Math.sin(a) * Math.sin(LEAN)];
};

/** Times to begin at, for playtesting, as shares of the day, or of the night for the last two. */
const TIMES = { sunrise: [0.01, 'day'], morning: [0.3, 'day'], midday: [0.5, 'day'], sunset: [0.965, 'day'], night: [0.3, 'night'], dawn: [0.9, 'night'] } as const;
export type TimeName = keyof typeof TIMES;
export const TIME_NAMES = Object.keys(TIMES) as TimeName[];

/** Seconds since sunrise on the first day. */
export function timeOf(name: TimeName, { dayMinutes, nightMinutes }: Lengths): number {
  const [share, half] = TIMES[name];
  return 60 * (half === 'day' ? share * dayMinutes : dayMinutes + share * nightMinutes);
}

/** What it's like `time` seconds after the first sunrise. */
export function momentAt(time: number, { dayMinutes, nightMinutes }: Lengths): Moment {
  const [day, night] = [dayMinutes * 60, nightMinutes * 60];
  const since = ((time % (day + night)) + day + night) % (day + night);
  const turn = since < day ? since / day : 1 + (since - day) / night;
  const toSun = across(turn);
  const toMoon = across(mix(...MOON_PATH, Math.min(1, Math.max(0, turn - 1))));
  const high = toSun[1];

  let i = WHEN.findIndex(([, at]) => high < at);
  if (i < 0) i = WHEN.length;
  const [a, from] = WHEN[Math.max(0, i - 1)]!;
  const [b, to] = WHEN[Math.min(WHEN.length - 1, i)]!;
  const t = to === from ? 0 : ease(from, to, high);
  const colours = Object.fromEntries(NAMES.map((name) => [name, PARTS[a][name].map((v, c) => mix(v, PARTS[b][name][c]!, t))])) as unknown as Moment['colours'];
  const strength = (name: keyof typeof STRENGTHS.day) => mix(STRENGTHS[a][name], STRENGTHS[b][name], t);

  // The sun has faded out before the moon fades in, so shadows never jump from one side to the other.
  const by = high > -0.06 ? 'sun' : 'moon';
  return {
    toSun, toMoon, by,
    strength: by === 'sun' ? SUNLIGHT * ease(-0.02, 0.3, high) : MOONLIGHT * ease(-0.08, -0.3, high),
    clear: 1, bright: strength('bright'), stars: strength('stars'), ambient: strength('ambient'), colours,
  };
}
