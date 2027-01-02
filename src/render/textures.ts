import { CanvasTexture, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { kitPictures } from './kit-pictures';

/** Dots along each side of a picture. */
const SIZE = 64;
/** Red, green and blue from 0 to 255, or null for see-through. */
type Colour = readonly [number, number, number];
/** The colour at one spot. x and y run from 0 to 16 from the top left, whatever SIZE is. */
type Paint = (x: number, y: number) => Colour | null;
type SolidPaint = (x: number, y: number) => Colour;

const hex = (code: string): Colour => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16)) as unknown as Colour;
const shade = ([r, g, b]: Colour, by: number): Colour => [r * by, g * by, b * by];
const mix = (a: Colour, b: Colour, t: number): Colour => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 0 below `from`, 1 above `to`, and a smooth slope between. */
const ease = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const wrap = (v: number, by: number) => ((v % by) + by) % by;
/** A number from 0 to 1 that looks random, but is always the same for the same place. */
const chance = (x: number, y: number, seed: number): number => {
  const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Soft, cloudy patches from 0 to 1, `across` by `down` of them. The edges match up with the next block along. */
const cloud = (x: number, y: number, across: number, down: number, seed: number): number => {
  const [u, v] = [(x / 16) * across, (y / 16) * down];
  const [cx, cy] = [Math.floor(u), Math.floor(v)];
  const at = (dx: number, dy: number) => chance(wrap(cx + dx, across), wrap(cy + dy, down), seed);
  const [tx, ty] = [ease(0, 1, u - cx), ease(0, 1, v - cy)];
  return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
};
/** Slightly darker around the edge, so every block can be seen and counted. */
const rim = (x: number, y: number, by = 0.1) => 1 - by * (1 - ease(0, 0.9, Math.min(x, y, 16 - x, 16 - y)));

/** Flat colour with soft patches. */
const plain = (code: string, patches = 0.12): SolidPaint => {
  const colour = hex(code);
  return (x, y) => shade(colour, (1 + (cloud(x, y, 4, 4, 1) - 0.5) * patches + (cloud(x, y, 11, 11, 2) - 0.5) * patches * 0.6) * rim(x, y, 0.07));
};
/** Packed earth with a few darker lumps. */
const earth = (code: string): SolidPaint => {
  const base = plain(code, 0.12);
  return (x, y) => shade(base(x, y), 1 - 0.07 * ease(0.55, 0.85, cloud(x, y, 6, 5, 3)) + 0.05 * ease(0.66, 0.8, cloud(x, y, 7, 6, 4)));
};
/** Soil with an uneven fringe of whatever grows on top, and a little shadow under it. */
const fringed = (top: string, under: string | SolidPaint): SolidPaint => {
  const a = plain(top);
  const below = typeof under === 'string' ? earth(under) : under;
  const hangs = (tuft: number) => 3.4 + chance(wrap(tuft, 8), 0, 5) * 2.8;
  return (x, y) => {
    const tuft = Math.floor(x / 2);
    const side = x / 2 - tuft - 0.5;
    const next = hangs(tuft + Math.sign(side));
    const deep = hangs(tuft) + (next - hangs(tuft)) * ease(0.3, 0.5, Math.abs(side)) * 0.5;
    const soil = shade(below(x, y), 0.78 + 0.22 * ease(0, 1.8, y - deep));
    return mix(shade(a(x, y), 1 - 0.1 * ease(deep - 2.5, deep, y)), soil, ease(-0.15, 0.15, y - deep));
  };
};
/** Splits a block into `n` by `n` uneven pieces. Gives a number for the nearest piece, and how far the spot is from its edge. */
const pieceAt = (x: number, y: number, n: number, seed: number): { tone: number; edge: number } => {
  const [u, v] = [(x / 16) * n, (y / 16) * n];
  const [cx, cy] = [Math.floor(u), Math.floor(v)];
  let [near, second, tone] = [9, 9, 0];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const [i, j] = [wrap(cx + dx, n), wrap(cy + dy, n)];
      const far = Math.hypot(u - cx - dx - 0.15 - chance(i, j, seed) * 0.7, v - cy - dy - 0.15 - chance(i, j, seed + 1) * 0.7);
      if (far < near) [near, second, tone] = [far, near, chance(i, j, seed + 2)];
      else if (far < second) second = far;
    }
  }
  return { tone, edge: second - near };
};
/** Natural rock: big flat facets in rough layers, so it doesn't look like built stone. */
const rocky = (code: string, contrast = 0.1): SolidPaint => {
  const colour = hex(code);
  return (x, y) => {
    // Squashed, so the pieces are wider than they are tall.
    const { tone, edge } = pieceAt(x, y + (cloud(x, y, 3, 3, 6) - 0.5) * 1.5, 3, 24);
    const layer = 0.5 + 0.5 * Math.sin((y / 16) * Math.PI * 2 + (cloud(x, 0, 3, 1, 7) - 0.5) * 2);
    const light = 0.98 + tone * (0.03 + contrast * 0.5) + (layer - 0.5) * contrast * 0.7 + (cloud(x, y, 9, 9, 9) - 0.5) * 0.05;
    return shade(colour, light * (0.94 + 0.06 * ease(0, 0.16, edge)) * rim(x, y, 0.08));
  };
};
/** Cut stones in two offset rows: narrow darker joints, a lit top edge and a shaded bottom one. */
const masonry = (code: string): SolidPaint => {
  const colour = hex(code);
  return (x, y) => {
    const row = Math.floor(y / 8);
    const along = x + (row ? 4 : 0);
    const stone = Math.floor(along / 8);
    const [u, v] = [along - stone * 8, y - row * 8];
    const edge = Math.min(u, 8 - u, v, 8 - v);
    const tone = 0.96 + chance(wrap(stone, 2), row, 11) * 0.07 + (cloud(x, y, 5, 5, 12) - 0.5) * 0.09;
    const lit = 0.07 * ease(1.3, 0.5, Math.min(v, u)) - 0.08 * ease(1.3, 0.5, Math.min(8 - v, 8 - u));
    return shade(colour, (tone + lit) * (0.74 + 0.26 * ease(0.18, 0.5, edge)));
  };
};
/** Four long boards with a flowing grain. */
const boards = (code: string): SolidPaint => {
  const colour = hex(code);
  return (x, y) => {
    const board = Math.floor(y / 4);
    const v = y - board * 4;
    // Only two of the four end here, so they look like long boards rather than bricks.
    const end = board % 2 ? Math.abs(x - (board === 1 ? 11 : 4)) : 16;
    const grain = cloud(x, y + cloud(x, y, 3, 4, 13) * 1.2, 2, 22, 14) - 0.5;
    const gap = Math.min(ease(0.05, 0.38, Math.min(v, 4 - v)), ease(0.05, 0.3, end));
    return shade(colour, (0.97 + chance(board, 0, 15) * 0.08 + grain * 0.15 + 0.05 * ease(1, 0.5, v)) * (0.7 + 0.3 * gap));
  };
};
/** Bark, in upright ridges. */
const bark = (code: string): SolidPaint => {
  const colour = hex(code);
  return (x, y) => {
    const across = x + (cloud(x, y, 4, 3, 16) - 0.5) * 2.2;
    const ridge = Math.abs(wrap(across / 3.2, 1) - 0.5) * 2;
    return shade(colour, 1.06 - 0.28 * ease(0.62, 1, ridge) + (cloud(x, y, 12, 3, 17) - 0.5) * 0.16);
  };
};
/** The cut end of a log. */
const rings = (inside: string, outside: string): SolidPaint => {
  const [a, b] = [hex(inside), bark(outside)];
  return (x, y) => {
    const [dx, dy] = [Math.abs(x - 8), Math.abs(y - 8)];
    // Round in the middle, squarer towards the bark.
    const out = Math.max(dx, dy) * 0.6 + Math.hypot(dx, dy) * 0.4 + (cloud(x, y, 4, 4, 18) - 0.5) * 0.8;
    return mix(shade(a, 1 - 0.11 * ease(0.1, 0.9, 0.5 + 0.5 * Math.sin(out * 3.6)) + (cloud(x, y, 9, 9, 19) - 0.5) * 0.05), b(x, y), ease(6.9, 7.2, Math.max(dx, dy)));
  };
};
/** Pointed leaves lying over each other every which way, with shade in the gaps. Gives how light it is at this spot. */
const leavesAt = (x: number, y: number): number => {
  const n = 6;
  const [u, v] = [(x / 16) * n, (y / 16) * n];
  const [cx, cy] = [Math.floor(u), Math.floor(v)];
  let [top, light] = [-1, 0.72];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const [i, j] = [wrap(cx + dx, n), wrap(cy + dy, n)];
      const height = chance(i, j, 20);
      if (height <= top) continue;
      const [lx, ly] = [cx + dx + 0.2 + chance(i, j, 21) * 0.6, cy + dy + 0.2 + chance(i, j, 22) * 0.6];
      const turn = chance(i, j, 24) * Math.PI * 2;
      const along = (u - lx) * Math.cos(turn) + (v - ly) * Math.sin(turn);
      const across = Math.abs((v - ly) * Math.cos(turn) - (u - lx) * Math.sin(turn));
      // Widest near the stalk, and pointed at the tip.
      const t = (along + 0.72) / 1.5;
      if (t <= 0 || t >= 1 || across > 0.95 * Math.sqrt(t) * (1 - t)) continue;
      // Lighter at the tip, with a faint rib down the middle. Lower leaves are in shade.
      top = height;
      light = 0.8 + height * 0.16 + t * 0.16 - 0.07 * ease(0.07, 0.02, across);
    }
  }
  return light;
};
const leafy = (code: string): SolidPaint => {
  const colour = hex(code);
  return (x, y) => shade(colour, leavesAt(x, y));
};
/** Blades growing up from the ground, as [x at the bottom, x at the tip, height], from 0 to 16. */
const blades = (code: string, list: readonly (readonly [number, number, number])[], tip?: string, root = 0.72, range = 0.4, wide = 1): Paint => {
  const colour = hex(code);
  const end = hex(tip ?? code);
  return (x, y) => {
    const up = 16 - y;
    for (const [from, to, tall] of list) {
      if (up >= tall) continue;
      const along = up / tall;
      const off = x - (from + 0.7 + (to - from) * along ** 1.6);
      if (tip && up > tall - 4.5) {
        if (Math.abs(off) < 0.95) return shade(end, 1 - off * 0.12);
      } else if (Math.abs(off) < (0.2 + 0.75 * (1 - along)) * wide) return shade(colour, root + along * range - off * 0.1 / wide);
    }
    return null;
  };
};
const GRASSY = [[3, 1, 8], [6, 5, 12], [9, 10, 10], [12, 14, 7], [7, 8, 6]] as const;
const flowery = (petals: string): Paint => {
  const stems = blades('#4f7a35', [[3, 2, 7], [8, 9, 10], [12, 13, 6]]);
  const colour = hex(petals);
  return (x, y) => {
    for (const [cx, cy] of [[2.8, 8.4], [9.6, 11.4], [13.2, 7.4]] as const) {
      const far = Math.hypot(x - cx, 16 - y - cy);
      // Five round petals.
      if (far < 1.9 + 0.45 * Math.cos(Math.atan2(16 - y - cy, x - cx) * 5)) return far < 0.7 ? shade(colour, 0.72) : shade(colour, 0.92 + far * 0.05);
    }
    return stems(x, y);
  };
};
/** A low bush: leafy stems fanning up from the ground, as [lean, length], the nearest first. */
const bushy = (code: string): Paint => {
  const colour = hex(code);
  const stems = [[-0.25, 7.5], [0.5, 7.5], [-0.85, 7.5], [1.05, 6.2], [0.12, 10.5], [-0.55, 10], [0.75, 9], [-1.05, 7], [0.38, 11.5], [-0.2, 12]] as const;
  return (x, y) => {
    for (const [i, [lean, long]] of stems.entries()) {
      const [dx, up] = [x - 8 - lean, 16 - y];
      const along = (dx * Math.sin(lean) + up * Math.cos(lean)) / long;
      const off = Math.abs(dx * Math.cos(lean) - up * Math.sin(lean));
      if (along < 0 || along > 1) continue;
      // Small leaves in pairs, pointing up the stem, with one at the tip.
      const leaf = wrap(along * long * 0.55 - off * 0.35, 1);
      const wide = 1.75 * Math.sqrt(leaf) * (1 - leaf) * 2.2 * ease(1.05, 0.75, along) + 0.16;
      if (off < wide) return shade(colour, (1.02 - i * 0.028) * (0.78 + along * 0.4) * (0.9 + 0.16 * ease(0.1, 0.9, off / wide)));
    }
    return null;
  };
};
const fern = (): Paint => {
  const colour = hex('#4f8a45');
  return (x, y) => {
    const up = 16 - y;
    const out = Math.abs(x - 8);
    const arch = 11.5 - (out - 3) ** 2 * 0.5;
    // Leaflets either side of a stalk that arches over.
    const leaflet = 1.9 * (1 - out / 10) * (0.45 + 0.55 * Math.abs(Math.sin(out * 2.4)));
    if (Math.abs(up - arch + 1.6) < leaflet || Math.abs(up - arch * 0.55 + 0.6) < leaflet * 0.8) return shade(colour, 0.75 + up * 0.035);
    return out < 0.45 && up < 7 ? shade(colour, 0.7) : null;
  };
};
const mushroom = (): Paint => (x, y) => {
  const up = 16 - y;
  const cap = (cx: number, tall: number, wide: number): Colour | null => {
    const [dx, dy] = [(x - cx) / wide, (up - tall) / (wide * 0.8)];
    if (dy >= 0 && dx * dx + dy * dy < 1) return shade(hex('#a5573a'), 0.88 + dy * 0.22);
    return Math.abs(x - cx) < 0.9 && up < tall ? hex('#e6dcc3') : null;
  };
  return cap(5.5, 4, 3.4) ?? cap(11.5, 2.2, 2.3);
};

const IRON = hex('#3e3c40');
const POWDER_RED = hex('#a93129');
const powder = boards('#a93129');
/** A red powder crate with dark iron bands and a pale diamond, so it can't be mistaken for anything else. */
const tntSide: Paint = (x, y) => {
  const band = ease(2.1, 1.9, Math.min(y, 16 - y));
  const far = Math.abs(x - 8) + Math.abs(y - 8);
  // Upright boards, so turned on their side.
  const crate = mix(powder(y, x), hex('#ecd6a8'), ease(4.9, 4.6, far));
  return shade(mix(mix(crate, hex('#342422'), ease(2.7, 2.4, far)), IRON, band), (1 + 0.16 * band * ease(0.9, 0.4, Math.abs(Math.min(y, 16 - y) - 1.1))) * rim(x, y));
};
/** The lid, with the fuse in the middle. */
const tntTop: Paint = (x, y) => {
  const edge = Math.max(Math.abs(x - 8), Math.abs(y - 8));
  const far = Math.hypot(x - 8, y - 8);
  const lid = mix(mix(powder(y, x), POWDER_RED, 0.3), IRON, ease(6.3, 6.6, edge));
  return shade(mix(mix(lid, hex('#342422'), ease(2.3, 2, far)), hex('#f0dcaa'), ease(1.2, 0.9, far)), rim(x, y));
};

/** TNT with effects reduced: dull, and nearly all one shade, so it doesn't flicker when a blast throws you past a row of it. */
const tntCalm: Paint = (x, y) => {
  const edge = ease(1.2, 0.8, Math.min(x, y, 16 - x, 16 - y));
  const middle = ease(4.9, 4.6, Math.abs(x - 8) + Math.abs(y - 8));
  return shade(mix(mix(hex('#a5796a'), hex('#b58a78'), middle), hex('#94695c'), edge), 1 + (cloud(x, y, 5, 5, 25) - 0.5) * 0.06);
};

/** A clear pane in a thin frame, with a couple of glints so it can be seen. */
const pane: Paint = (x, y) => {
  const edge = Math.min(x, y, 16 - x, 16 - y);
  if (edge < 1) return shade(hex('#5d6770'), 0.85 + edge * 0.25);
  const slant = x + y;
  const along = x - y;
  return (Math.abs(slant - 11) < 0.55 && Math.abs(along) < 4) || (Math.abs(slant - 13.4) < 0.4 && Math.abs(along) < 2) ? hex('#eef6fa') : null;
};
/** A lantern: a glowing middle in an iron-bound wooden frame. */
const lampSide: SolidPaint = (x, y) => {
  const edge = Math.min(x, y, 16 - x, 16 - y);
  const bar = Math.abs(x - 8) < 0.7 || Math.abs(y - 8) < 0.7;
  if (edge < 2.2) return shade(hex('#5b4330'), 0.8 + cloud(x, y, 8, 8, 9) * 0.35);
  if (bar) return hex('#7a5a38');
  return mix(hex('#ffbf5e'), hex('#fff0c4'), ease(7, 1, Math.hypot(x - 8, y - 8)));
};
const lampTop: SolidPaint = (x, y) => shade(mix(hex('#5b4330'), hex('#8a6a45'), ease(3, 6, Math.min(x, y, 16 - x, 16 - y))), 0.85 + cloud(x, y, 8, 8, 9) * 0.3);
/** TNT while a chain of it goes off: still red, but dull and nearly all one shade. */
const tntDull: Paint = (x, y) => {
  const edge = ease(1.2, 0.8, Math.min(x, y, 16 - x, 16 - y));
  const middle = ease(4.9, 4.6, Math.abs(x - 8) + Math.abs(y - 8));
  return shade(mix(mix(hex('#99503f'), hex('#a8634f'), middle), hex('#864535'), edge), 1 + (cloud(x, y, 5, 5, 25) - 0.5) * 0.06);
};

/** Dark beaten iron plate, with a rivet near each corner. */
const ironPlate: SolidPaint = (x, y) => {
  const rivet = Math.hypot(Math.min(x, 16 - x) - 2.6, Math.min(y, 16 - y) - 2.6);
  const beaten = 0.86 + cloud(x, y, 5, 5, 31) * 0.2 + cloud(x, y, 2, 2, 32) * 0.08;
  return shade(mix(hex('#6d6f76'), hex('#9a9ca3'), ease(1.1, 0.5, rivet)), beaten * rim(x, y));
};

/** A strand of kelp: a wavy stalk with long leaves on both sides. It carries on into the block above, or ends in a point. */
const strand = (code: string, top: boolean): Paint => {
  const colour = hex(code);
  return (x, y) => {
    const up = 16 - y;
    const thin = top ? 1 - ease(6, 14.5, up) : 1;
    if (!thin) return null;
    const stalk = 8 + Math.sin((up / 16) * Math.PI * 2) * 1.1;
    for (const way of [1, -1]) {
      // Two leaves a block on each side, rising and then drooping at the tip.
      const at = wrap(up - (way > 0 ? 0 : 4), 8);
      const out = (x - stalk) * way;
      if (out < 0 || out > 6.6 * thin) continue;
      const along = out / (6.6 * thin);
      const middle = 1.6 + along * 4.6 - along * along * 1.6;
      const off = Math.abs(at - middle);
      const wide = 1.15 * Math.sqrt(along + 0.05) * (1.05 - along) * 2;
      if (off < wide) return shade(colour, 0.95 + along * 0.16 - 0.1 * ease(0.25, 0, off) + (cloud(x, y, 5, 5, 41) - 0.5) * 0.1);
    }
    return Math.abs(x - stalk) < 0.55 * (0.4 + 0.6 * thin) ? shade(colour, 0.92) : null;
  };
};
/** Coral with round stubby branches, as [x, height, x at the top, height at the top, how thick]. */
const branches = (code: string, tips: string, list: readonly (readonly [number, number, number, number, number])[]): Paint => {
  const [colour, end] = [hex(code), hex(tips)];
  return (x, y) => {
    const up = 16 - y;
    let best: Colour | null = null;
    let nearest = 1;
    for (const [x0, y0, x1, y1, thick] of list) {
      const [dx, dy] = [x1 - x0, y1 - y0];
      const along = Math.min(1, Math.max(0, ((x - x0) * dx + (up - y0) * dy) / (dx * dx + dy * dy)));
      const off = Math.hypot(x - x0 - dx * along, up - y0 - dy * along) / thick;
      if (off >= nearest) continue;
      nearest = off;
      // Rounder in the middle, with pale growing tips and little bumps.
      best = shade(mix(colour, end, ease(9, 14, up)), (1.03 - off * off * 0.14) * (0.97 + 0.06 * ease(0.5, 0.8, cloud(x, y, 9, 9, 43))));
    }
    return best;
  };
};
const BRANCHES = [[8, 0, 8, 6, 2.5], [8, 4, 4.4, 9.5, 2], [8, 5, 11.6, 10.4, 2], [4.4, 9.5, 2.6, 12.6, 1.6], [4.4, 9.5, 6.4, 13.2, 1.6], [11.6, 10.4, 10.2, 13.8, 1.6], [11.6, 10.4, 13.8, 12.8, 1.6], [7, 2, 2.8, 5.6, 1.7], [9, 2, 13.4, 6, 1.7]] as const;
const TUBES = [[7.6, 0, 7.4, 13, 2.1], [4.6, 0, 3.8, 8.6, 1.9], [11, 0, 11.6, 10.4, 2], [1.9, 0, 1.8, 4.6, 1.6], [13.8, 0, 14, 6.2, 1.7]] as const;
/** A sea fan: ribs spreading from one foot, joined into a lacy net. */
const fan = (code: string): Paint => {
  const colour = hex(code);
  return (x, y) => {
    const [dx, up] = [x - 8, 16 - y];
    const out = Math.hypot(dx, up - 1);
    const turn = Math.atan2(dx, up - 1);
    if (up < 3.5 && Math.abs(dx) < 0.9) return shade(colour, 0.9);
    if (out > 13.4 + Math.sin(turn * 9) * 0.8 || Math.abs(turn) > 1.22) return null;
    const rib = Math.abs(wrap(turn * 5.2 + Math.sin(out * 0.5) * 0.15, 1) - 0.5) * out * 0.19;
    const ring = Math.abs(wrap(out * 0.52 + Math.cos(turn * 16) * 0.16, 1) - 0.5);
    // No holes in the net: bright rock flashing past behind them flickers.
    return shade(colour, rib < 0.26 ? 0.9 : ring < 0.2 ? 1.03 : 0.96);
  };
};
/** Scallop shells lying on the sand, seen from above, as [x, y, size, which way they point, colour]. */
const scallops = (list: readonly (readonly [number, number, number, number, string])[]): Paint => (x, y) => {
  for (const [cx, cy, size, way, code] of list) {
    const [dx, dy] = [(x - cx) * Math.cos(way) + (y - cy) * Math.sin(way), (y - cy) * Math.cos(way) - (x - cx) * Math.sin(way)];
    const turn = Math.atan2(dx, dy + size * 0.55);
    const out = Math.hypot(dx, dy + size * 0.55) / size;
    const edge = 1.32 - 0.05 * Math.abs(Math.sin(turn * 7)) - turn * turn * 0.24;
    if (Math.abs(turn) < 1.1 && out < edge) return shade(hex(code), (0.8 + 0.24 * Math.abs(Math.cos(turn * 7))) * (0.86 + out * 0.16) * (1 - 0.12 * ease(0.1, 0, Math.abs(wrap(out * 3.4, 1) - 0.5))));
  }
  return null;
};
/** Darker cut stone than usual, with an iron clamp across each upright joint, so it's easy to tell from stone and iron. */
const clampedStone: SolidPaint = (() => {
  const stones = masonry('#7c7e88');
  return (x, y) => {
    const row = Math.floor(y / 8);
    // How far along from the nearest upright joint, and how far down from the middle of the row.
    const along = wrap(x + (row ? 4 : 0) + 4, 8) - 4;
    const down = y - row * 8 - 4;
    const clamp = Math.min(ease(2.75, 2.45, Math.abs(along)), ease(1.15, 0.85, Math.abs(down)));
    const shadow = Math.min(ease(3, 2.5, Math.abs(along)), ease(1.9, 1, Math.abs(down - 0.35)));
    const pin = ease(0.72, 0.42, Math.hypot(Math.abs(along) - 1.75, down));
    return mix(shade(stones(x, y), 1 - 0.25 * shadow), mix(shade(hex('#43444b'), 1.12 - down * 0.12), hex('#a5a7ae'), pin), clamp);
  };
})();

/** Every picture a block can show, by name. The ones for buildings the world makes are in kit-pictures.ts. Colours are from "Biomes" in DESIGN.md. */
const PICTURES = {
  grassTop: plain('#6b8e42'), grassSide: fringed('#6b8e42', '#7d5a3b'),
  dirt: earth('#7d5a3b'),
  rock: rocky('#868a8f', 0.06),
  water: plain('#3f8fae', 0.05),
  ice: plain('#8fbdd8', 0.08),
  sand: plain('#dfcda0', 0.08),
  limestone: rocky('#b8b1a0', 0.06),
  alpineTop: plain('#83934e'), alpineSide: fringed('#83934e', '#7d5a3b'),
  paleStone: rocky('#d8c8a2', 0.05),
  dryTop: plain('#b0a468'), drySide: fringed('#b0a468', '#a07a4c'),
  snowTop: plain('#d3dce4', 0.05), snowSide: fringed('#d3dce4', '#6d5646'),
  basalt: rocky('#545d68', 0.08),
  redStone: rocky('#af5938', 0.08),
  sandstone: rocky('#c78350', 0.07),
  ochre: rocky('#d2a15c', 0.06),
  forestTop: plain('#527f48'), forestSide: fringed('#527f48', '#694a33'),
  moss: plain('#71854f', 0.16),
  mossStone: rocky('#858a72', 0.06),
  oakBark: bark('#6b4e34'), pineBark: bark('#5b4230'), oliveBark: bark('#8a7a62'), spruceBark: bark('#54443a'), acaciaBark: bark('#7d5a42'), hardwoodBark: bark('#634530'),
  oakRings: rings('#c49a62', '#6b4e34'), pineRings: rings('#a9794a', '#5b4230'), oliveRings: rings('#d9bd84', '#8a7a62'),
  spruceRings: rings('#a89a88', '#54443a'), acaciaRings: rings('#c8704c', '#7d5a42'), hardwoodRings: rings('#7a5138', '#634530'),
  oakLeaves: leafy('#689a45'), pineLeaves: leafy('#4c7552'), oliveLeaves: leafy('#97a673'), cypressLeaves: leafy('#476b4e'),
  spruceLeaves: leafy('#466e5a'), spruceSnowy: fringed('#d3dce4', leafy('#466e5a')), acaciaLeaves: leafy('#939050'), palmLeaves: leafy('#6a9a48'), hardwoodLeaves: leafy('#47844f'),
  oakWood: boards('#b98a4f'), pineWood: boards('#76502f'), oliveWood: boards('#dcc07f'), spruceWood: boards('#9a8f84'), acaciaWood: boards('#b0573a'), hardwood: boards('#54372a'),
  stone: masonry('#98979a'),
  tallGrass: blades('#7da04a', GRASSY), flowers: flowery('#f0d264'), blueFlowers: flowery('#8f86d8'),
  reeds: blades('#8a9a4c', [[3, 3, 14], [6, 7, 16], [10, 10, 13], [13, 12, 15]], '#7a5233'),
  dryTuft: blades('#cdb25f', GRASSY), scrub: bushy('#77744a'), winterGrass: blades('#b3ab8c', [[4, 2, 6], [7, 7, 8], [11, 13, 6]]),
  fern: fern(), mushrooms: mushroom(),
  seaGrass: blades('#86a56b', [[7.4, 7.8, 14], [4.4, 3.4, 12], [10.6, 11.8, 12.6], [1.6, 0.8, 9.5], [13.4, 14.4, 10]], undefined, 0.94, 0.08, 2.5),
  kelp: strand('#8d9b52', false), kelpTop: strand('#949f56', true), redWeed: bushy('#a24b4e'),
  pinkCoral: branches('#cf7484', '#d98a92', BRANCHES), purpleCoral: fan('#a983c8'), yellowCoral: branches('#cf9048', '#d9a45c', TUBES),
  shells: scallops([[4.6, 5, 2.5, 0.5, '#f3ddc8'], [11.4, 10.6, 2.1, 2.6, '#e9b6a4'], [5.6, 12.6, 1.5, 4.4, '#cfc3d6']]),
  coralRock: rocky('#c99a8b', 0.1),
  tntSide, tntTop, tntCalm, tntDull,
  glass: pane, lampSide, lampTop, iron: ironPlate, fortified: clampedStone,
  ...kitPictures,
} satisfies Record<string, Paint>;

export type Picture = keyof typeof PICTURES;
const NAMES = Object.keys(PICTURES) as Picture[];
/** Which layer of the stack a picture is on. */
export const LAYER = Object.fromEntries(NAMES.map((name, i) => [name, i])) as Record<Picture, number>;

/** Every dot of one picture, from the top left. The same name always paints the same. */
function dotsOf(name: Picture): (Colour | null)[] {
  const paint = PICTURES[name] as Paint;
  const middle = (i: number) => ((i + 0.5) * 16) / SIZE;
  const dots: (Colour | null)[] = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) dots.push(paint(middle(x), middle(y)));
  return dots;
}

/** One picture on its own, for things that aren't part of a chunk. */
export function singlePicture(name: Picture): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  dotsOf(name).forEach((dot, i) => {
    if (!dot) return;
    ctx.fillStyle = `rgb(${dot.map(Math.round).join(',')})`;
    ctx.fillRect(i % SIZE, Math.floor(i / SIZE), 1, 1);
  });
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  return result;
}

/** Dark jagged cracks on a clear background, from a few at stage 1 to many at stage 3. */
export function crackTexture(stage: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  let state = 51001;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  ctx.strokeStyle = 'rgb(20 16 12 / 82%)';
  ctx.lineCap = ctx.lineJoin = 'round';
  // The same cracks at every stage, with more added, so they seem to grow.
  for (let i = 0; i < stage * 3; i++) {
    let [x, y] = [32 + (random() - 0.5) * 20, 32 + (random() - 0.5) * 20];
    let way = random() * Math.PI * 2;
    // Thinner towards the tip.
    for (let j = 0; j < 20; j++) {
      ctx.beginPath();
      ctx.lineWidth = 2.6 - j * 0.09;
      ctx.moveTo(x, y);
      way += (random() - 0.5) * 1.3;
      x += Math.cos(way) * 2;
      y += Math.sin(way) * 2;
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  return result;
}

/** One picture as the graphics card wants it, kept so it's only painted once. */
const painted = new Map<Picture, Uint8Array>();
function bytesOf(name: Picture): Uint8Array {
  const kept = painted.get(name);
  if (kept) return kept;
  const bytes = new Uint8Array(SIZE * SIZE * 4);
  const dots = dotsOf(name);
  // See-through dots take the picture's average colour, so edges don't go dark in the distance.
  const solid = dots.filter((d) => d !== null);
  const average = [0, 1, 2].map((i) => solid.reduce((sum, d) => sum + d[i]!, 0) / solid.length) as unknown as Colour;
  dots.forEach((dot, i) => {
    // The bottom row comes first.
    const at = ((SIZE - 1 - Math.floor(i / SIZE)) * SIZE + (i % SIZE)) * 4;
    (dot ?? average).forEach((v, k) => { bytes[at + k] = Math.min(255, Math.round(v)); });
    bytes[at + 3] = dot ? 255 : 0;
  });
  painted.set(name, bytes);
  return bytes;
}

/** All the pictures in one stack, so a whole chunk can be drawn in one go. `instead` shows some of them as others. */
export function pictureStack(instead: Partial<Record<Picture, Picture>> = {}): DataArrayTexture {
  const data = new Uint8Array(SIZE * SIZE * 4 * NAMES.length);
  NAMES.forEach((name, layer) => data.set(bytesOf(instead[name] ?? name), layer * SIZE * SIZE * 4));
  const stack = new DataArrayTexture(data, SIZE, SIZE, NAMES.length);
  stack.colorSpace = SRGBColorSpace;
  stack.magFilter = LinearFilter;
  stack.minFilter = LinearMipmapLinearFilter;
  stack.generateMipmaps = true;
  stack.anisotropy = 4;
  stack.needsUpdate = true;
  return stack;
}
