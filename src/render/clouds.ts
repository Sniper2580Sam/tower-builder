import tuning from '../data/tuning.json';
import { HEIGHT } from '../world/generate';

/** How many different clouds there are, and how many of each. */
export const KINDS = 7;
export const COPIES = 6;
/** Clouds fill a square this far each way around the player, in blocks, then start again on the other side. */
export const SKY_SPAN = 1000;
/** The size of one lump of cloud, in blocks. */
const LUMP = { wide: 13, tall: 9 };

/** One flat side of a cloud. Its corners are in order, and `light` runs from 0 to 1. */
export interface CloudPiece { corners: [number, number, number][]; light: number }

const chance = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Which lumps make up one kind of cloud: wide and flat at the bottom, heaped up towards the middle. */
export function cloudLumps(kind: number): Set<string> {
  const lumps = new Set<string>();
  const long = 3 + Math.floor(chance(kind, 1) * 4);
  const deep = 2 + Math.floor(chance(kind, 2) * 2);
  const peak = Math.round((chance(kind, 3) - 0.5) * long);
  for (let x = -long; x <= long; x++) {
    for (let z = -deep; z <= deep; z++) {
      const out = Math.hypot(x / (long + 0.5), z / (deep + 0.5)) + (chance(x + kind * 31, z + 50) - 0.5) * 0.45;
      if (out > 1) continue;
      const near = Math.max(0, 1 - Math.hypot((x - peak) / (long * 0.75), z / (deep + 0.5)));
      const tall = 1 + Math.round(near * 2.6 + (chance(x + kind * 17, z + 90) - 0.5) * 0.8);
      for (let y = 0; y < Math.max(1, tall); y++) lumps.add(`${x},${y},${z}`);
    }
  }
  return lumps;
}

const SIDES = [
  { to: [0, 1, 0], light: 1, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { to: [0, -1, 0], light: 0, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { to: [1, 0, 0], light: 0.9, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { to: [-1, 0, 0], light: 0.5, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { to: [0, 0, 1], light: 0.78, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { to: [0, 0, -1], light: 0.6, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const;

/** The sides of one kind of cloud that can be seen from outside. */
export function cloudPieces(kind: number): CloudPiece[] {
  const lumps = cloudLumps(kind);
  const pieces: CloudPiece[] = [];
  for (const lump of lumps) {
    const [x, y, z] = lump.split(',').map(Number) as [number, number, number];
    for (const { to, light, corners } of SIDES) {
      if (lumps.has(`${x + to[0]},${y + to[1]},${z + to[2]}`)) continue;
      pieces.push({ light, corners: corners.map(([cx, cy, cz]) => [(x + cx) * LUMP.wide, (y + cy) * LUMP.tall, (z + cz) * LUMP.wide]) });
    }
  }
  return pieces;
}

const wrap = (v: number) => ((((v + SKY_SPAN) % (SKY_SPAN * 2)) + SKY_SPAN * 2) % (SKY_SPAN * 2)) - SKY_SPAN;

/** Where a cloud is, measured from the player. Clouds drift slowly with the wind, and are always above the highest land. */
export function whereIsCloud(kind: number, copy: number, time: number, eye: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  const id = kind * COPIES + copy;
  // Spread out evenly with a little wandering, so they neither bunch up nor line up.
  const across = Math.ceil(Math.sqrt(KINDS * COPIES));
  const gap = (SKY_SPAN * 2) / across;
  const spot = (id * 19) % (across * across);
  return {
    x: wrap(((spot % across) + chance(id, 5) * 0.8) * gap + time * tuning.cloudSpeed - eye.x),
    y: HEIGHT + 30 + chance(id, 6) * 50 - eye.y,
    z: wrap((Math.floor(spot / across) + chance(id, 7) * 0.8) * gap - eye.z),
  };
}
