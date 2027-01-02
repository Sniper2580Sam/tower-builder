// Makes places in the background, because one can take long enough to be noticed.
import { wildLand, type WildLand } from './land';
import { type Made, makePlace, type Place } from './places';

export interface Ask { seed: number; place: Place }
export interface Answer { seed: number; x: number; z: number; made: Made }

let land: { seed: number; wild: WildLand['wild'] } | null = null;
addEventListener('message', ({ data: { seed, place } }: MessageEvent<Ask>) => {
  if (land?.seed !== seed) land = { seed, wild: wildLand(seed).wild };
  const made = makePlace(place, land.wild);
  postMessage({ seed, x: place.x, z: place.z, made } satisfies Answer);
});
