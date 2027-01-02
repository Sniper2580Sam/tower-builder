import type { Tuning } from '../players/player';
import { BLOCK } from '../world/blocks';
import { MATERIAL } from '../world/materials';
import type { Raider, RaidStep, Raiders } from '../world/raiders';

// A full raid, from the horn to the end. Raiders come in waves. Before each one there's a horn and a wait, with the side
// they're coming from, and then they attack. Beating every wave wins, and losing the Heartstone loses. What each raider does
// is up to src/world/raiders.ts.

interface Spot { x: number; z: number }

/** What a saved world needs to carry on with a raid. */
export interface SavedSiege {
  /** How many waves have been sent. */
  wave: number;
  /** Seconds until the next one turns up, or null while one is attacking. */
  wait: number | null;
  /** Seconds since the last one was sent. */
  since: number;
  /** Seconds since the first one turned up. */
  time: number;
  beaten: number;
  /** How many built blocks have gone, and which side the first one was on. */
  lost: number;
  side: string | null;
  /** Where the next wave is gathering, if that's known yet and they haven't turned up. */
  muster: { x: number; y: number; z: number } | null;
}

/** How a raid went. */
export interface Outcome { won: boolean; waves: number; beaten: number; time: number; lost: number; side: string | null }

/** What has just happened, for the sound and the words on screen. 'nobody' is when there's nowhere raiders could come from. */
export type SiegeNews = { what: 'horn'; wave: number } | { what: 'over'; outcome: Outcome } | { what: 'nobody' } | null;

/** What the raid looks like from outside: what's shown along the top of the screen. */
export type SiegeState =
  | { phase: 'quiet' }
  | { phase: 'waiting'; wave: number; waves: number; seconds: number; side: string | null }
  | { phase: 'attack'; wave: number; waves: number; left: number };

export const SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;
/** Which side of one place another is on. The sun rises in the east, and north is -z, as on the compass. */
export function sideOf(from: Spot, to: Spot): (typeof SIDES)[number] {
  const turn = Math.atan2(to.x - from.x, from.z - to.z) / (Math.PI / 4);
  return SIDES[(Math.round(turn) + 8) % 8]!;
}

/** The nearest raider who's still fighting, or null. */
export function nearestTo({ x, z }: Spot, raiders: readonly Raider[]): Raider | null {
  const far = (one: Raider) => Math.hypot(one.x - x, one.z - z);
  return raiders.reduce<Raider | null>((best, one) => (one.beaten === null && !one.leaving && (!best || far(one) < far(best)) ? one : best), null);
}

interface Gone extends Spot { block: number }

export function createSiege(raiders: Raiders, t: Tuning, from: SavedSiege | null = null) {
  const waves = t.raidWaves;
  let now: SavedSiege | null = from && { ...from };
  /** Someone has asked for the next wave to come straight away. */
  let hurried = false;
  let horn = false;
  if (now && now.wave >= waves.length) now.wait = null;
  if (now && (now.wait !== null || now.muster)) raiders.scout(now.muster);

  function wait(seconds: number): void {
    now!.wait = seconds;
    now!.muster = null;
    horn = true;
    raiders.scout();
  }

  return {
    /** True from the first horn until it's won or lost. */
    get on() { return now !== null; },
    /** The raid button: starts a raid, or brings the next wave straight away. Returns false if neither can happen now. */
    call(): boolean {
      if (!now) {
        now = { wave: 0, wait: 0, since: 0, time: 0, beaten: 0, lost: 0, side: null, muster: null };
        wait(t.raidWarning);
        return true;
      }
      if (now.wait === null) return false;
      hurried = true;
      return true;
    },
    get state(): SiegeState {
      if (!now) return { phase: 'quiet' };
      if (now.wait === null) return { phase: 'attack', wave: now.wave, waves: waves.length, left: raiders.left };
      return { phase: 'waiting', wave: now.wave + 1, waves: waves.length, seconds: now.wait, side: raiders.goal && raiders.muster && sideOf(raiders.goal, raiders.muster) };
    },
    /** For a saved world, or null if there's no raid. */
    saved(): SavedSiege | null { return now && { ...now, muster: raiders.muster }; },
    /**
     * Call every step, after the raiders. `gone` is every block that has just been broken, blown up or started to fall, and
     * `lost` is true if the Heartstone has just gone.
     */
    step(dt: number, happened: Pick<RaidStep, 'beaten'>, gone: readonly Gone[], lost: boolean): SiegeNews {
      if (!now) return null;
      now.beaten += happened.beaten.length;
      if (now.wave > 0) {
        now.time += dt;
        now.since += dt;
        for (const { x, z, block } of gone) {
          // TNT is there to go off, so it isn't a loss.
          if (MATERIAL[block]?.kind !== 'built' || block === BLOCK.tnt) continue;
          now.lost++;
          if (raiders.goal) now.side ??= sideOf(raiders.goal, { x, z });
        }
      }
      const end = (won: boolean): SiegeNews => {
        const { wave, beaten, time, lost: blocks, side } = now!;
        now = null;
        hurried = horn = false;
        return { what: 'over', outcome: { won, waves: wave, beaten, time, lost: blocks, side } };
      };
      if (lost) return end(false);
      if (now.wait !== null) {
        now.wait = hurried ? 0 : Math.max(0, now.wait - dt);
        if (raiders.nowhere && !now.wave) { now = null; hurried = horn = false; return { what: 'nobody' }; }
        // Part of the way through, whoever is already here is all there is to beat.
        if (raiders.nowhere) { Object.assign(now, { wave: waves.length, wait: null }); hurried = horn = false; return null; }
        // They can't come until there's somewhere for them to come from.
        if (now.wait <= 0 && raiders.muster) {
          raiders.send(waves[now.wave]!);
          Object.assign(now, { wave: now.wave + 1, wait: null, since: 0 });
          hurried = false;
        }
      } else if (now.wave < waves.length) {
        // The next wave doesn't wait for the last straggler.
        if (raiders.left <= t.raidStragglers || now.since > t.raidPatience) wait(t.raidBetween);
      } else if (!raiders.left) return end(true);
      if (!horn) return null;
      horn = false;
      return { what: 'horn', wave: now.wave + 1 };
    },
  };
}
export type Siege = ReturnType<typeof createSiege>;

/** Puts a raid into words: a headline, and a line or two about how it went. */
export function report({ won, waves, beaten, time, lost, side }: Outcome): { headline: string; lines: string[] } {
  const minutes = Math.floor(Math.round(time) / 60);
  const seconds = Math.round(time) % 60;
  const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
  const took = [minutes && many(minutes, 'minute', 'minutes'), (seconds || !minutes) && many(seconds, 'second', 'seconds')].filter(Boolean).join(' ');
  return {
    headline: won ? 'You held them off' : 'The Heartstone is broken',
    lines: [
      won ? `${many(beaten, 'raider', 'raiders')} beaten in ${took}` : `They broke it in wave ${Math.max(1, waves)}, after ${took}. You beat ${many(beaten, 'raider', 'raiders')}`,
      lost ? `You lost ${many(lost, 'block', 'blocks')}, starting on the ${side ?? 'inside'}${side ? ' side' : ''}` : 'You didn\'t lose a single block',
    ],
  };
}
