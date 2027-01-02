import type { WebGLProgramParametersWithUniforms } from 'three';

// Worn, rounded edges for the land. Only how it's drawn changes: everything still stands, digs and falls by the grid.
//
// A small box is slid along the edge, and the surface goes where that box is half full of land. So lips sink, the foot of a
// step fills in, and flat ground doesn't move at all. Each side of a block only depends on the 18 blocks around it, so every
// arrangement is worked out once and used again. Where two blocks meet they work out the same place, so there are no gaps.

/** Half the width of the box. Bigger is rounder. Ben chose 0.6 from pictures: see 1.46 in TASKS.md. */
const ROUND = 0.6;
/** Where each side is cut, so that it can bend. */
export const CUTS = [0, 0.3, 0.7, 1] as const;
const LAST = CUTS.length - 1;
/** A side can't move further than this, or it would depend on blocks further away. */
export const MOST = 0.4;
/** How uneven it is, in blocks, so that long edges don't look like they were ruled. */
const ROUGH = 0.035;

/** The blocks around a side, along it from -1 to 1 both ways. `deep` is 0 for its own layer and 1 for the one in front. */
export const bitFor = (u: number, v: number, deep: number) => 1 << (deep * 9 + (v + 1) * 3 + u + 1);

/** One way the land can be arranged around a side of a block. */
export interface Bend {
  /** For each point, row by row: how far it moves along, up and out of the side. */
  moves: Float32Array;
  /** For each point, which way the land faces there. */
  faces: Float32Array;
  /** 1 for each point that's a little uneven. */
  rough: Uint8Array;
  /** How far the middle of it moves out. */
  middle: number;
  /** Which edges bend: 1 for the bottom, 2 for the right, 4 for the top and 8 for the left. 0 for flat ground. */
  edges: number;
}

/** Which blocks are along each edge, a block further than it reaches both ways. */
const ALONG = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([du, dv]) => [-1, 0, 1].flatMap((i) => (du ? [[0, i], [du, i]] : [[i, 0], [i, dv!]]) as [number, number][]));
/** True if the land carries on flat past an edge. */
const isFlat = (land: number, edge: number) => ALONG[edge]!.every(([u, v]) => (land & bitFor(u, v, 0)) !== 0 && (land & bitFor(u, v, 1)) === 0);

/** Places can differ by next to nothing, depending on which side of which block works them out. That mustn't matter. */
const HAIR = 1e-6;
/** How much of the box around `at` is between `from` and `from + 1`, and how fast that changes as it moves along. */
function share(at: number, from: number): [number, number] {
  const [low, high] = [Math.max(at - ROUND, from), Math.min(at + ROUND, from + 1)];
  return high - low <= HAIR ? [0, 0] : [(high - low) / (2 * ROUND), (Number(at + ROUND < from + 1 - HAIR) - Number(at - ROUND > from + HAIR)) / (2 * ROUND)];
}
/** How full of land the box is at a place on a side, and which way it gets fuller. */
function fullness(land: number, [u, v, out]: readonly number[]): [number, number, number, number] {
  const sum: [number, number, number, number] = [0, 0, 0, 0];
  for (let k = 0; k < 2; k++) {
    const [c, dc] = share(out!, k - 1);
    for (let j = -1; j < 2; j++) {
      const [b, db] = share(v!, j);
      for (let i = -1; i < 2; i++) {
        if (!(land & bitFor(i, j, k))) continue;
        const [a, da] = share(u!, i);
        sum[0] += a * b * c;
        sum[1] += da * b * c;
        sum[2] += a * db * c;
        sum[3] += a * b * dc;
      }
    }
  }
  return sum;
}

/**
 * How much of its way a point goes when land fills in an inside corner, from which way it faces up or down. Players' eyes can
 * come within 0.3 of a wall and 0.18 of a ceiling, so there the land can't fill in as far as it does at their feet. Otherwise
 * they'd see into it in a tunnel.
 */
const fillsIn = (up: number) => (up < -0.05 ? 0 : Math.min(1, 0.5 + 0.7 * up));
/** And it never fills in further than this up from the ground, or out from a wall, for anyone lying there. */
const [FOOT, SIDEWAYS] = [0.28, 0.17];

const bends = [-1, 0, 1].map(() => new Map<number, Bend>());
/** How a side bends, from which of the blocks around it are solid: see bitFor. `tilt` is 1 for the top of a block, -1 for the bottom and 0 for the rest, which go up from edge 0 to edge 2. */
export function bendFor(land: number, tilt: -1 | 0 | 1): Bend {
  const found = bends[tilt + 1]!.get(land);
  if (found) return found;
  const many = CUTS.length ** 2;
  const bend: Bend = { moves: new Float32Array(many * 3), faces: new Float32Array(many * 3), rough: new Uint8Array(many), middle: 0, edges: 0 };
  for (let edge = 0; edge < 4; edge++) if (!isFlat(land, edge)) bend.edges |= 1 << edge;
  CUTS.forEach((v, row) => CUTS.forEach((u, column) => {
    const i = row * CUTS.length + column;
    const from = [u, v, 0];
    const to = [...from];
    const was = fullness(land, from);
    const before = was[0];
    let now = was;
    for (let go = 0; go < 6; go++) {
      const steep = now[1] ** 2 + now[2] ** 2 + now[3] ** 2;
      if (steep < 0.02) break;
      const by = Math.max(-0.2, Math.min(0.2, (0.5 - now[0]) / steep));
      for (let axis = 0; axis < 3; axis++) to[axis] = Math.max(from[axis]! - MOST, Math.min(from[axis]! + MOST, to[axis]! + now[axis + 1]! * by));
      now = fullness(land, to);
    }
    const size = Math.hypot(now[1], now[2], now[3]);
    if (before > 0.5 + HAIR) {
      const rises = tilt ? 2 : 1;
      // From where it began, because which way it faces can turn sharply on the way.
      const by = fillsIn(-was[rises + 1]! / Math.max(1e-3, Math.hypot(was[1], was[2], was[3])) * (tilt || 1));
      for (let axis = 0; axis < 3; axis++) {
        const most = axis === rises ? FOOT : SIDEWAYS;
        to[axis] = from[axis]! + Math.max(-most, Math.min(most, (to[axis]! - from[axis]!) * by));
      }
    }
    for (let axis = 0; axis < 3; axis++) {
      bend.moves[i * 3 + axis] = Math.round((to[axis]! - from[axis]!) * 1e5) / 1e5;
      bend.faces[i * 3 + axis] = size > 0.1 ? -now[axis + 1]! / size : Number(axis === 2);
    }
    bend.rough[i] = Number(size > 0.1 && Math.abs(before - 0.5) > 0.05);
  }));
  const inner = CUTS.length + 1;
  bend.middle = [inner, inner + 1, inner * 2 - 1, inner * 2].reduce((sum, i) => sum + bend.moves[i * 3 + 2]!, 0) / 4;
  bends[tilt + 1]!.set(land, bend);
  return bend;
}

/** How uneven it is at a place in the world, from -ROUGH to ROUGH. It's the same whichever block asks. */
export function roughAt(x: number, y: number, z: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return (v - Math.floor(v) - 0.5) * 2 * ROUGH;
}

/**
 * The triangles of a side whose `edges` bend, as places in its points, three at a time. An edge that doesn't bend is left
 * whole, with only its two ends, because the flat side next to it has nothing to join on to in between.
 */
const fills = new Map<number, readonly number[]>();
export function fillFor(edges: number): readonly number[] {
  const found = fills.get(edges);
  if (found) return found;
  const point = (row: number, column: number) => {
    const end = (v: number) => (v * 2 < LAST ? 0 : LAST);
    if (row === 0 && !(edges & 1)) column = end(column);
    else if (row === LAST && !(edges & 4)) column = end(column);
    if (column === LAST && !(edges & 2)) row = end(row);
    else if (column === 0 && !(edges & 8)) row = end(row);
    return row * CUTS.length + column;
  };
  const fill: number[] = [];
  const add = (...three: [number, number, number]) => { if (new Set(three).size === 3) fill.push(...three); };
  for (let row = 0; row < LAST; row++) for (let column = 0; column < LAST; column++) {
    const [a, b, c, d] = [point(row, column), point(row, column + 1), point(row + 1, column + 1), point(row + 1, column)];
    // Split towards the middle, so all four corners look alike.
    if (row * 2 < LAST === column * 2 < LAST) { add(a, b, c); add(a, c, d); } else { add(a, b, d); add(b, c, d); }
  }
  fills.set(edges, fill);
  return fill;
}

/** The land is fully rounded up to the first of these from the eye, in blocks, and square past the second. It fades between them, so nothing jumps. */
const [NEAR, FAR] = [44, 64];
/** True if any of a chunk could be rounded with the eye here, or a little nearer. `chunk` is how wide one is. */
export const isNearEnough = (x: number, z: number, cx: number, cz: number, chunk: number, spare = chunk) =>
  Math.hypot(Math.max(0, cx * chunk - x, x - (cx + 1) * chunk), Math.max(0, cz * chunk - z, z - (cz + 1) * chunk)) < FAR + spare;

const EYE = { softEye: { value: [0, 0] as [number, number] } };
/** Sets where the eye is, for the shaders. */
export const softenFrom = (x: number, z: number): void => { EYE.softEye.value = [x, z]; };

/**
 * Makes a shader round off the land. Each corner's `soft` is how far it moves, as shares of MOST, and then its flat side
 * counting from 1, or 0 if it never moves. Anything built counts from 7, and is rounded however far off it is.
 */
export function roundOff(shader: Pick<WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader'>): void {
  const [start, place, normal] = ['void main() {', '#include <begin_vertex>', '#include <beginnormal_vertex>'];
  if (!shader.vertexShader.includes(start) || !shader.vertexShader.includes(place)) throw new Error('Three.js changed its shaders: check roundOff in soften.ts');
  Object.assign(shader.uniforms, EYE);
  shader.vertexShader = shader.vertexShader.replace(start, `attribute vec4 soft;
uniform vec2 softEye;
float softness() { return soft.w * 127.0 > 6.5 ? 1.0 : 1.0 - smoothstep(${NEAR.toFixed(1)}, ${FAR.toFixed(1)}, distance((modelMatrix * vec4(position, 1.0)).xz, softEye)); }
${start}`)
    .replace(place, `${place}\nif (soft.w > 0.0) transformed += soft.xyz * ${MOST.toFixed(2)} * softness();`)
    .replace(normal, `${normal}
if (soft.w > 0.0) {
  float side = mod(floor(soft.w * 127.0 + 0.5) - 1.0, 6.0);
  float way = mod(side, 2.0) < 0.5 ? 1.0 : -1.0;
  vec3 flatNormal = side < 1.5 ? vec3(way, 0.0, 0.0) : side < 3.5 ? vec3(0.0, way, 0.0) : vec3(0.0, 0.0, way);
  objectNormal = normalize(mix(flatNormal, objectNormal, softness()));
}`);
}
