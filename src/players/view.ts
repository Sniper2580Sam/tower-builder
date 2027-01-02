import tuning from '../data/tuning.json';
import { CHUNK } from '../world/generate';

/** What the player has chosen about looking around: how fast the mouse turns the view, how wide the view is, and how far it goes. */
export interface ViewChoice {
  /** Per cent of the usual speed. */
  mouse: number;
  /** Degrees from the top of the screen to the bottom. */
  sees: number;
  /** How far the land is drawn, in chunks 16 blocks wide. */
  far: number;
}

/** What each slider can be set to. Nothing outside these is ever used. */
export const RANGES: Record<keyof ViewChoice, { least: number; most: number; step: number }> = {
  mouse: { least: 10, most: 300, step: 5 },
  sees: { least: 60, most: 95, step: 1 },
  far: { least: 6, most: 20, step: 1 },
};
export const USUAL_VIEW: Readonly<ViewChoice> = { mouse: 100, sees: 75, far: tuning.viewDistance };

const parts = Object.keys(RANGES) as (keyof ViewChoice)[];

/** The nearest setting the slider can show. */
export function within(part: keyof ViewChoice, value: number): number {
  const { least, most, step } = RANGES[part];
  return Math.min(most, Math.max(least, least + Math.round((value - least) / step) * step));
}

/** Reads what was saved earlier. Anything missing or broken goes back to the usual setting. */
export function readView(saved: string | null): ViewChoice {
  let found: Partial<Record<keyof ViewChoice, unknown>> | null = null;
  try { found = JSON.parse(saved ?? 'null') as typeof found; } catch { /* broken */ }
  const view = { ...USUAL_VIEW };
  for (const part of parts) {
    const value = found?.[part];
    if (typeof value === 'number' && Number.isFinite(value)) view[part] = within(part, value);
  }
  return view;
}

/** What the player has chosen to see on the screen. */
export interface ShowChoice {
  /** Health bars over anyone who has been hurt. */
  foes: boolean;
  /** The compass along the top. */
  compass: boolean;
  /** Whether the world may give hints. */
  hints: boolean;
}
export const USUAL_SHOWS: Readonly<ShowChoice> = { foes: true, compass: true, hints: true };

/** Reads what was saved earlier. Anything missing or broken goes back to the usual setting. */
export function readShows(saved: string | null): ShowChoice {
  let found: Partial<Record<keyof ShowChoice, unknown>> | null = null;
  try { found = JSON.parse(saved ?? 'null') as typeof found; } catch { /* broken */ }
  const shows = { ...USUAL_SHOWS };
  for (const part of Object.keys(shows) as (keyof ShowChoice)[]) {
    const value = found?.[part];
    if (typeof value === 'boolean') shows[part] = value;
  }
  return shows;
}

/** A setting in words, for next to its slider. */
export const viewWords = (part: keyof ViewChoice, value: number) => (part === 'mouse' ? `${value}%` : part === 'sees' ? `${value}°` : `${value * CHUNK}`);
