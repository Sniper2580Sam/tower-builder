// Only whole-number mixing and basic arithmetic here, so every computer makes exactly the same world.

/** A repeatable random whole number for a place. */
export function hash(seed: number, x: number, z: number): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Repeatable random numbers from 0 up to 1. */
export function randomFrom(seed: number): () => number {
  let n = 0;
  return () => hash(seed, n++, 7) / 4294967296;
}

const slope = (h: number, x: number, z: number): number => {
  switch (h & 7) {
    case 0: return x + z;
    case 1: return x - z;
    case 2: return z - x;
    case 3: return -x - z;
    case 4: return 1.414 * x;
    case 5: return -1.414 * x;
    case 6: return 1.414 * z;
    default: return -1.414 * z;
  }
};
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Smooth hills and hollows, roughly from -1 to 1. Bigger size means wider hills. */
export function noise(seed: number, x: number, z: number, size: number): number {
  const px = x / size;
  const pz = z / size;
  const ix = Math.floor(px);
  const iz = Math.floor(pz);
  const fx = px - ix;
  const fz = pz - iz;
  const u = fade(fx);
  const top = slope(hash(seed, ix, iz), fx, fz) * (1 - u) + slope(hash(seed, ix + 1, iz), fx - 1, fz) * u;
  const low = slope(hash(seed, ix, iz + 1), fx, fz - 1) * (1 - u) + slope(hash(seed, ix + 1, iz + 1), fx - 1, fz - 1) * u;
  const v = fade(fz);
  return top * (1 - v) + low * v;
}

/** Smooth lumps in all three directions, from -1 to 1, one block apart. */
export function lumps(seed: number, x: number, y: number, z: number): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [fade(x - ix), fade(y - iy), fade(z - iz)];
  let total = 0;
  for (let corner = 0; corner < 8; corner++) {
    const [dx, dy, dz] = [corner & 1, (corner >> 1) & 1, corner >> 2];
    const value = hash(hash(seed, ix + dx, iy + dy), iz + dz, 7) / 2147483648 - 1;
    total += value * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return total;
}

/** Noise with smaller detail added on top. */
export function rough(seed: number, x: number, z: number, size: number, layers = 3): number {
  let total = 0;
  let strength = 1;
  let most = 0;
  for (let i = 0; i < layers; i++) {
    total += noise(seed + i * 101, x, z, size / (1 << i)) * strength;
    most += strength;
    strength /= 2;
  }
  return total / most;
}

/** 0 below `from`, 1 above `to`, and smooth between. Works backwards too. */
export function ramp(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
