import { BLOCK, type BlockName } from '../world/blocks';
import { MATERIAL } from '../world/materials';

// What things sound like when they're struck. A hard thing rings with a few notes of its own, which die away at their own
// speeds. A soft one only makes a noise, like a handful of something being dropped. Nothing here needs the page, apart from
// strike(), which plays one.

/** A note: how high, how long until it's gone, and how loud. */
type Note = readonly [pitch: number, length: number, loudness: number];
/** A rush of noise around one pitch. Narrow ones sound more like a note. `soft` is how long it takes to swell up, and `late` is when it starts. */
interface Rush { pitch: number; to?: number; length: number; loudness: number; narrow?: number; soft?: number; late?: number }
export interface Ring { notes: readonly Note[]; rushes: readonly Rush[] }

export const RINGS = {
  glass: { notes: [[1870, 0.22, 0.34], [3120, 0.16, 0.22], [4730, 0.1, 0.12]], rushes: [{ pitch: 5200, length: 0.02, loudness: 0.25 }] },
  ice: { notes: [[1240, 0.09, 0.3], [2130, 0.06, 0.2]], rushes: [{ pitch: 3600, length: 0.04, loudness: 0.35 }, { pitch: 2800, length: 0.03, loudness: 0.2, late: 0.05 }] },
  // Its notes don't line up, which is what makes it sound like metal and not a bell.
  iron: { notes: [[415, 0.5, 0.42], [1130, 0.36, 0.3], [1985, 0.24, 0.17], [2960, 0.14, 0.08]], rushes: [{ pitch: 2400, length: 0.02, loudness: 0.3 }] },
  stone: { notes: [[690, 0.05, 0.4], [1310, 0.035, 0.26]], rushes: [{ pitch: 1750, length: 0.035, loudness: 0.9, narrow: 1.4 }, { pitch: 420, length: 0.07, loudness: 0.5 }] },
  tile: { notes: [[980, 0.1, 0.36], [1720, 0.07, 0.22]], rushes: [{ pitch: 2300, length: 0.03, loudness: 0.45 }] },
  plaster: { notes: [[300, 0.05, 0.4]], rushes: [{ pitch: 950, length: 0.06, loudness: 0.75 }, { pitch: 2600, length: 0.07, loudness: 0.12, late: 0.03, soft: 0.02 }] },
  wood: { notes: [[205, 0.1, 0.75], [470, 0.07, 0.45], [890, 0.04, 0.2]], rushes: [{ pitch: 1000, length: 0.025, loudness: 0.5 }] },
  earth: { notes: [[92, 0.09, 0.7]], rushes: [{ pitch: 330, to: 150, length: 0.13, loudness: 1.5, soft: 0.006 }] },
  sand: { notes: [], rushes: [{ pitch: 1900, to: 1100, length: 0.19, loudness: 0.75, narrow: 0.6, soft: 0.03 }, { pitch: 260, length: 0.08, loudness: 0.6 }] },
  snow: { notes: [], rushes: [0, 0.035, 0.08].map((late, i) => ({ pitch: 1150 - i * 170, length: 0.05, loudness: 0.75 - i * 0.12, narrow: 1.2, soft: 0.006, late })) },
  leaves: { notes: [], rushes: [{ pitch: 4200, length: 0.1, loudness: 0.4, soft: 0.02, narrow: 0.6 }, { pitch: 3300, length: 0.14, loudness: 0.35, soft: 0.04, narrow: 0.6, late: 0.06 }] },
  cloth: { notes: [], rushes: [{ pitch: 520, to: 260, length: 0.1, loudness: 1, soft: 0.012 }, { pitch: 2100, length: 0.07, loudness: 0.14, soft: 0.02 }] },
} as const satisfies Record<string, Ring>;
export type RingName = keyof typeof RINGS;

/** Blocks that go by their name. Anything else goes by what kind of block it is. */
const NAMED: readonly (readonly [RegExp, RingName])[] = [
  [/^(glass|lamp|heartstone)$/, 'glass'], [/^ice$/, 'ice'], [/^(iron|brass|lantern)$/, 'iron'], [/^(sand|gravel|coal|embers)$/, 'sand'], [/^(snow|snowCover|laneSnow)$/, 'snow'],
  [/^(slate|terracotta|clay)$/, 'tile'], [/^plaster/, 'plaster'], [/Cloth$|^(hide|hideRoof|hay|thatch)$/, 'cloth'], [/Leaves$/, 'leaves'],
  [/^(grass|dirt|alpineGrass|dryGrass|forestGrass|moss|mud|lane|lanePale|crop)$/, 'earth'],
  [/Log$|Timber$|Plank|Wood$|^(wood|hardwood|tnt|ballista|crate|barrel|shakes|barkRoof)$/, 'wood'],
];
const ringNames = new Map<number, RingName>();
for (const [name, block] of Object.entries(BLOCK) as [BlockName, number][]) {
  const kind = MATERIAL[block]?.kind;
  ringNames.set(block, NAMED.find(([pattern]) => pattern.test(name))?.[1] ?? (kind === 'plant' || kind === 'water' ? 'leaves' : 'stone'));
}
/** What a block is made of, as far as anyone can hear. */
export const ringOf = (block: number): RingName => ringNames.get(block) ?? 'stone';

/** A sword through the air: it swells up and fades away, with nothing sharp at the start. */
export const SWISH: Ring = { notes: [], rushes: [{ pitch: 380, to: 1100, length: 0.34, loudness: 0.7, narrow: 1.1, soft: 0.13 }, { pitch: 1300, to: 600, length: 0.26, loudness: 0.2, narrow: 0.9, soft: 0.07, late: 0.1 }] };
/** A blow landing on someone: a deep thump with a short, dull edge on it. */
export const THWACK: Ring = { notes: [[118, 0.13, 1], [74, 0.18, 0.7]], rushes: [{ pitch: 620, to: 240, length: 0.09, loudness: 1.3, soft: 0.003 }, { pitch: 1900, to: 900, length: 0.05, loudness: 0.3, narrow: 0.8, soft: 0.004 }] };
/** On top of that, for anyone in mail or plate. */
export const CLINK: Ring = { notes: [[1480, 0.13, 0.2], [2390, 0.1, 0.14], [3520, 0.06, 0.07]], rushes: [{ pitch: 3000, length: 0.03, loudness: 0.14 }] };
/** And for padding, or a straw dummy. */
export const STRAW: Ring = { notes: [], rushes: [{ pitch: 2300, to: 1300, length: 0.14, loudness: 0.35, narrow: 0.6, soft: 0.015 }] };

/** How long it all takes. */
export const lengthOf = ({ notes, rushes }: Ring): number => Math.max(...notes.map(([, length]) => length), ...rushes.map(({ length, late = 0 }) => length + late));

/**
 * Plays one. `high` multiplies every pitch, and `dead` shortens the notes: things set down don't ring for as long as things
 * that are struck. Returns everything that makes a sound, longest last.
 */
export function strike(audio: BaseAudioContext, to: AudioNode, noise: AudioBuffer, start: number, { notes, rushes }: Ring, high = 1, dead = 1): AudioScheduledSourceNode[] {
  const made: [AudioScheduledSourceNode, number][] = [];
  const fade = (length: number, loudness: number, soft: number, from: number) => {
    const shape = audio.createGain();
    shape.gain.setValueAtTime(0.0001, from);
    shape.gain.exponentialRampToValueAtTime(loudness, from + soft);
    shape.gain.exponentialRampToValueAtTime(0.0001, from + length);
    shape.connect(to);
    return shape;
  };
  for (const [pitch, length, loudness] of notes) {
    const note = audio.createOscillator();
    note.frequency.value = pitch * high;
    const long = Math.max(0.02, length * dead);
    note.connect(fade(long, loudness, 0.002, start));
    note.start(start);
    note.stop(start + long);
    made.push([note, long]);
  }
  for (const { pitch, to: end, length, loudness, narrow = 0.9, soft = 0.002, late = 0 } of rushes) {
    const from = start + late;
    const rush = audio.createBufferSource();
    rush.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = narrow;
    filter.frequency.setValueAtTime(pitch * high, from);
    if (end) filter.frequency.exponentialRampToValueAtTime(end * high, from + length);
    // A band of noise is narrower lower down, so low ones need more push to be heard.
    rush.connect(filter).connect(fade(length, loudness * Math.min(3.2, Math.max(1, Math.sqrt(2500 / pitch))), soft, from));
    rush.start(from, Math.random() * 1.5, length + 0.02);
    made.push([rush, late + length]);
  }
  return made.sort((a, b) => a[1] - b[1]).map(([source]) => source);
}
