import type { Place, Places } from '../world/places';
import type { Answer, Ask } from '../world/places.worker';

/** How far beyond the land that's drawn to start making places, in blocks. */
const AHEAD = 130;

/**
 * Has nearby places made in the background before the player can see them. If one isn't ready in time, or the browser can't
 * work in the background, the land makes it itself when it's needed, which only costs a moment.
 */
export function createAhead(seed: number, places: Places) {
  let worker: Worker | null = null;
  try { worker = new Worker(new URL('../world/places.worker.ts', import.meta.url), { type: 'module' }); } catch { /* Made when they're needed instead. */ }
  const asked = new Map<string, Place>();
  worker?.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
    const place = asked.get(`${data.x},${data.z}`);
    if (place && data.seed === seed) places.take(place, data.made);
  });
  worker?.addEventListener('error', () => { worker = null; });
  let last = '';
  return {
    /** Call often, with where the player is and how far away the land is drawn, in blocks. */
    look(x: number, z: number, far: number): void {
      const here = `${x >> 4},${z >> 4},${far}`;
      if (!worker || here === last) return;
      last = here;
      for (const place of places.near(x, z, far + AHEAD)) {
        const key = `${place.x},${place.z}`;
        if (asked.has(key) || places.isMade(place)) continue;
        asked.set(key, place);
        worker.postMessage({ seed, place } satisfies Ask);
      }
    },
  };
}
