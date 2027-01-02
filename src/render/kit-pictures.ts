// Every surface in the concept builds, painted by code so all the artwork is our own.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';

const SIZE = 64;
type Colour = [number, number, number];
/** Returns a colour, or null for see-through. x runs right and y runs down, from 0 to 63. */
type Paint = (x: number, y: number) => Colour | null;

const hex = (code: string): Colour => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16)) as Colour;
const shade = (c: Colour, by: number): Colour => [c[0] * by, c[1] * by, c[2] * by];
const mix = (a: Colour, b: Colour, t: number): Colour => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const rand = (x: number, y: number, salt: number) => {
  let h = Math.imul(x + 1013, 374761393) ^ Math.imul(y + 7919, 668265263) ^ Math.imul(salt + 31, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise that repeats every 64 dots, from -1 to 1. */
const soft = (x: number, y: number, sx: number, sy: number, salt: number) => {
  const [nx, ny] = [SIZE / sx, SIZE / sy];
  const [fx, fy] = [x / sx, y / sy];
  const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [tx, ty] = [ease(fx - ix), ease(fy - iy)];
  const at = (a: number, b: number) => rand(((a % nx) + nx) % nx, ((b % ny) + ny) % ny, salt);
  return ((at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty) * 2 - 1;
};
const grain = (x: number, y: number, salt: number, by = 0.05) => (soft(x, y, 16, 16, salt) * 0.55 + soft(x, y, 4, 4, salt + 1) * 0.3 + (rand(x, y, salt + 2) - 0.5) * 0.5) * by;

/** Lit on the top and left edges, dark on the bottom and right, like a cut stone. d is dots from each edge. */
const bevel = (left: number, top: number, right: number, bottom: number, wide = 3) => {
  if (Math.min(left, top) < wide && Math.min(left, top) <= Math.min(right, bottom)) return 1.09;
  return Math.min(right, bottom) < wide ? 0.87 : 1;
};

const plain = (code: string, salt = 1, rough = 0.08): Paint => { const c = hex(code); return (x, y) => shade(c, 1 + grain(x, y, salt, rough)); };

/** Courses of cut stone, two to a block, each offset from the last. */
const bricks = (code: string, salt: number, { rows = 2, wide = 64, gap = 0.62, vary = 0.1, moss = '', cracks = false } = {}): Paint => {
  const c = hex(code);
  const green = moss ? hex(moss) : null;
  const tall = SIZE / rows;
  return (x, y) => {
    const row = Math.floor(y / tall);
    const along = (x + (row % 2) * (wide / 2)) % SIZE;
    const col = Math.floor(along / wide);
    const [u, v] = [along % wide, y % tall];
    const edge = Math.min(u, v, wide - 1 - u, tall - 1 - v);
    let tone = edge < 1 ? gap : bevel(u - 1, v - 1, wide - 2 - u, tall - 2 - v) * (1 + (rand(col, row, salt) - 0.5) * vary) + grain(x, y, salt, 0.09);
    if (cracks) {
      const line = Math.abs(u - wide * 0.45 - soft(v, row * 9, 8, 8, salt + 5) * 9 - (v - tall / 2) * 0.5);
      if (line < 1.1 && edge > 1) tone *= 0.62;
    }
    const out = shade(c, tone);
    if (green) {
      const wet = soft(x, y, 16, 16, salt + 8) * 0.7 + soft(x, y, 8, 8, salt + 9) * 0.5 + (edge < 2 ? 0.35 : 0);
      if (wet > 0.18) return mix(out, shade(green, 0.9 + grain(x, y, salt + 4, 0.3)), Math.min(0.85, (wet - 0.18) * 3));
    }
    return out;
  };
};
/** Rounded field stones packed together with dark gaps. */
const cobble = (code: string, salt: number, moss = ''): Paint => {
  const c = hex(code);
  const green = moss ? hex(moss) : null;
  const points: [number, number, number][] = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) points.push([i * 16 + 3 + rand(i, j, salt) * 10, j * 16 + 3 + rand(i, j, salt + 1) * 10, rand(i, j, salt + 2)]);
  return (x, y) => {
    let [a, b, tone, px, py] = [99, 99, 0, 0, 0];
    for (const [qx, qy, t] of points) for (const ox of [-64, 0, 64]) for (const oy of [-64, 0, 64]) {
      const d = Math.hypot(x - qx - ox, (y - qy - oy) * 1.12);
      if (d < a) { b = a; a = d; tone = t; px = x - qx - ox; py = y - qy - oy; } else if (d < b) b = d;
    }
    const edge = b - a;
    const light = edge < 1.6 ? 0.56 : edge < 3.5 ? 0.82 : 1.02 - (px + py) * 0.008;
    const out = shade(c, light * (0.87 + tone * 0.24) + grain(x, y, salt, 0.08));
    return green && soft(x, y, 16, 16, salt + 6) + (edge < 3 ? 0.5 : 0) > 0.35 ? mix(out, green, 0.7) : out;
  };
};
/** One smooth dressed stone with a fine edge. */
const dressed = (code: string, salt: number): Paint => { const c = hex(code); return (x, y) => shade(c, bevel(x, y, 63 - x, 63 - y, 3) + grain(x, y, salt, 0.07)); };
/** A dressed stone with a sunken panel, for trim and capitals. */
const carved = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => {
    const e = Math.min(x, y, 63 - x, 63 - y);
    const tone = e < 3 ? bevel(x, y, 63 - x, 63 - y, 3) : e >= 11 && e < 14 ? (Math.min(x, y) < Math.min(63 - x, 63 - y) ? 0.72 : 1.12) : e >= 14 ? 0.95 : 1.02;
    return shade(c, tone + grain(x, y, salt, 0.06));
  };
};
const planks = (code: string, salt: number, upright = false): Paint => {
  const c = hex(code);
  return (px, py) => {
    const [x, y] = upright ? [py, px] : [px, py];
    const board = Math.floor(y / 16);
    const v = y % 16;
    const end = Math.floor(rand(board, 3, salt) * 4) * 16;
    const line = soft(x, y * 4, 32, 4, salt + board) * 0.07 + soft(x, y, 64, 2, salt + 3) * 0.05;
    const tone = v < 1 || x === end ? 0.62 : v < 3 ? 1.08 : v > 13 ? 0.9 : 1;
    const nail = (Math.abs(x - end - 4) < 1.3 || Math.abs(x - end + 4) < 1.3) && (Math.abs(v - 5) < 1.3 || Math.abs(v - 11) < 1.3);
    return shade(c, nail ? 0.5 : tone * (0.94 + rand(board, 1, salt) * 0.13) + line);
  };
};
/** A squared timber with the grain running up it. */
const timber = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => shade(c, bevel(x, 20, 63 - x, 20, 5) + soft(x, y, 4, 64, salt) * 0.1 + soft(x, y, 8, 32, salt + 1) * 0.07 + (Math.abs(x - 22 - soft(0, y, 64, 16, salt + 2) * 4) < 0.9 ? -0.2 : 0));
};
/** A beam with iron straps round both ends. */
const strapped = (code: string, salt: number): Paint => {
  const [beam, c] = [timber(code, salt), hex('#4a4f57')];
  return (x, y) => {
    const at = Math.min(Math.abs(y - 14), Math.abs(y - 49));
    if (at > 5) return shade(beam(x, y)!, at < 7 ? 0.72 : 1);
    const stud = Math.hypot(Math.abs(x - 31.5) - 18, at);
    return shade(c, (stud < 2.6 ? 1.45 : at > 3.6 ? 0.82 : 1) + grain(x, y, salt + 9, 0.1));
  };
};
const bark = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => {
    const ridge = Math.abs((((x + soft(x, y, 16, 16, salt) * 3) % 10) + 10) % 10 - 5) / 5;
    return shade(c, 0.74 + ridge * 0.36 + grain(x, y, salt, 0.12) + (soft(x, y, 8, 32, salt + 3) > 0.55 ? -0.12 : 0));
  };
};
const rings = (inside: string, outside: string, salt: number): Paint => {
  const [a, b] = [hex(inside), hex(outside)];
  return (x, y) => {
    const d = Math.max(Math.abs(x - 31.5), Math.abs(y - 31.5)) * 0.55 + Math.hypot(x - 31.5, y - 31.5) * 0.45;
    return d > 27 ? shade(b, 0.9 + grain(x, y, salt, 0.15)) : shade(a, 0.95 + Math.sin(d * 1.5) * 0.06 + grain(x, y, salt, 0.06));
  };
};
/** Overlapping rows of curved clay tiles. */
const tiles = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => {
    const row = Math.floor(y / 16);
    const along = (x + (row % 2) * 8) % 64;
    const [u, v] = [along % 16, y % 16];
    const curve = 1 - Math.abs(u - 7.5) / 7.5;
    const tone = (v < 2 ? 0.55 : 0.84 + v * 0.016) * (0.78 + curve * 0.3);
    return shade(c, tone * (0.9 + rand(Math.floor(along / 16), row, salt) * 0.2) + grain(x, y, salt, 0.06));
  };
};
/** Overlapping rows of flat slates or wooden shakes, each a slightly different width. */
const shingles = (code: string, salt: number, vary = 0.16): Paint => {
  const c = hex(code);
  return (x, y) => {
    const row = Math.floor(y / 16);
    const v = y % 16;
    const starts = [0, 11 + rand(row, 1, salt) * 4, 25 + rand(row, 2, salt) * 5, 41 + rand(row, 3, salt) * 4, 53 + rand(row, 4, salt) * 4];
    const along = (x + row * 9) % 64;
    let n = starts.length - 1;
    while (n > 0 && along < starts[n]!) n--;
    const low = rand(n, row, salt + 4) * 3;
    const tone = v < 1.5 + low ? 0.6 : along - starts[n]! < 1.2 ? 0.7 : 0.9 + v * 0.008;
    return shade(c, tone * (1 - vary / 2 + rand(n, row, salt + 5) * vary) + soft(x, y, 2, 32, salt + 6) * 0.05);
  };
};
const thatch = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => shade(c, 0.9 + soft(x, y, 2, 16, salt) * 0.16 + soft(x, y, 4, 32, salt + 1) * 0.1 - (y % 32 < 3 ? 0.22 : 0) + (rand(x, y, salt) - 0.5) * 0.1);
};
const plaster = (code: string, salt: number): Paint => { const c = hex(code); return (x, y) => shade(c, 1 + soft(x, y, 32, 32, salt) * 0.035 + soft(x, y, 8, 8, salt + 1) * 0.025 + (rand(x, y, salt) - 0.5) * 0.03); };
const metal = (code: string, salt: number, studs = false): Paint => {
  const c = hex(code);
  return (x, y) => {
    const stud = studs && Math.hypot((x % 32) - 16, (y % 32) - 16);
    return shade(c, stud !== false && stud < 4 ? 1.5 - stud * 0.12 : stud !== false && stud < 5.5 ? 0.6 : bevel(x, y, 63 - x, 63 - y, 4) + grain(x, y, salt, 0.12));
  };
};
const cloth = (code: string, salt: number): Paint => { const c = hex(code); return (x, y) => shade(c, 0.97 + Math.sin(x / 5) * 0.05 + ((x + y) % 2 ? 0.02 : -0.02) + grain(x, y, salt, 0.04)); };
/** The two halves of a hanging banner: a border, a chevron and a forked tail. */
const banner = (code: string, mark: string, tail: boolean): Paint => {
  const [c, m] = [cloth(code, 90), hex(mark)];
  return (x, y) => {
    if (tail && y > 40 + Math.abs(x - 31.5) * 0.7) return null;
    const down = tail ? y + 64 : y;
    const v = down - 46 - Math.abs(x - 31.5) * 0.55;
    const emblem = (v > 0 && v < 9) || (v > 15 && v < 21);
    const border = x < 5 || x > 58 || (!tail && y < 6);
    return emblem && Math.abs(x - 31.5) < 21 ? shade(m, 0.97 + grain(x, y, 91, 0.06)) : border ? shade(m, 0.9) : c(x, y);
  };
};
/** Diamond-leaded glass with a light behind it. */
const glass = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => {
    const [a, b] = [(x + y) % 16, (x - y + 128) % 16];
    const frame = x < 4 || x > 59 || y < 3 || y > 60 || Math.abs(x - 31.5) < 2;
    if (frame) return [58, 42, 30];
    return a < 1.6 || b < 1.6 ? [64, 52, 42] : shade(c, 0.86 + rand(Math.floor((x + y) / 16), Math.floor((x - y + 128) / 16), salt) * 0.22 - Math.abs(y - 30) * 0.003);
  };
};
const ground = (code: string, salt: number, under?: string): Paint => {
  const c = hex(code);
  const top: Paint = (x, y) => shade(c, 0.98 + soft(x, y, 16, 16, salt) * 0.07 + soft(x, y, 4, 4, salt + 1) * 0.06 + (rand(x, y, salt + 2) - 0.5) * 0.07);
  if (!under) return top;
  const soil = earth(under, salt + 20);
  return (x, y) => { const deep = 13 + soft(x, 0, 8, 64, salt + 5) * 5 + soft(x, 0, 4, 64, salt + 6) * 4; return y < deep ? shade(top(x, y)!, y > deep - 3 ? 0.84 : 1) : soil(x, y); };
};
const earth = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => shade(c, 0.97 + soft(x, y, 16, 8, salt) * 0.08 + soft(x, y, 4, 4, salt + 1) * 0.07 + (soft(x, y, 8, 8, salt + 2) > 0.72 ? 0.16 : 0) + (rand(x, y, salt) - 0.5) * 0.05);
};
/** Natural rock in uneven layers. */
const strata = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => {
    const band = (y + soft(x, 0, 32, 64, salt) * 5 + 64) / 13;
    return shade(c, (band % 1 < 0.1 ? 0.8 : 1) * (0.95 + rand(Math.floor(band) % 5, 1, salt) * 0.09) + grain(x, y, salt, 0.1));
  };
};
const leaves = (code: string, salt: number): Paint => {
  const c = hex(code);
  return (x, y) => shade(c, 0.84 + rand(Math.floor(x / 8), Math.floor((y + (Math.floor(x / 8) % 2) * 4) / 8), salt) * 0.3 + ((y + (Math.floor(x / 8) % 2) * 4) % 8 > 5 ? -0.1 : 0.03));
};
const flags = (code: string, soil: string, salt: number): Paint => {
  const [a, b] = [cobble(code, salt), earth(soil, salt + 1)];
  return (x, y) => (soft(x, y, 16, 16, salt + 3) > 0.25 ? b(x, y) : a(x, y));
};
const crate = (code: string, salt: number): Paint => {
  const [board, c] = [planks(code, salt), hex(code)];
  return (x, y) => {
    const e = Math.min(x, y, 63 - x, 63 - y);
    const cross = Math.abs(x - y) < 6;
    return e < 9 || cross ? shade(c, (e < 1.5 || (e > 7.5 && e < 9 && !cross) ? 0.55 : 0.8) + grain(x, y, salt, 0.08)) : shade(board(x, y)!, 1.02);
  };
};
const barrel = (code: string, salt: number): Paint => {
  const staves = planks(code, salt, true);
  return (x, y) => ((y > 9 && y < 16) || (y > 47 && y < 54) ? shade([70, 72, 78], 0.9 + grain(x, y, salt, 0.2)) : shade(staves(x, y)!, 1.06 - Math.abs(x - 31.5) * 0.006));
};
const tufts = (code: string, salt: number, bloom = ''): Paint => {
  const c = hex(code);
  return (x, y) => {
    const up = 63 - y;
    for (let i = 0; i < 9; i++) {
      const [from, tall, lean] = [5 + i * 6.6, 24 + rand(i, 1, salt) * 30, (rand(i, 2, salt) - 0.5) * 16];
      if (up > tall) continue;
      const at = from + lean * (up / tall) ** 1.6;
      if (bloom && i % 3 === 1 && Math.hypot(x - from - lean, up - tall + 3) < 4.5) return hex(bloom);
      if (Math.abs(x - at) < 3.6 * (1 - up / tall) + 1.2) return shade(c, 0.84 + (up / 50) * 0.36 + rand(i, 3, salt) * 0.12);
    }
    return null;
  };
};
const embers: Paint = (x, y) => { const hot = soft(x, y, 16, 16, 44) * 0.5 + soft(x, y, 8, 8, 45) * 0.5; return hot > 0 ? mix([232, 110, 30], [255, 214, 110], Math.min(1, hot * 2)) : mix([48, 34, 30], [190, 62, 20], Math.max(0, 1 + hot * 2)); };
const flame: Paint = (x, y) => mix([255, 236, 170], [240, 120, 30], Math.min(1, Math.abs(x - 31.5) / 32 + (63 - y) / 110));

/** Stone for each region: the rough, cut and dressed versions, and a second stone that goes with it. */
const STONES = {
  limestone: ['#9d9687', '#a7a091', '#b9b2a2', '#7f7b73'], granite: ['#767d86', '#838a93', '#9aa1a9', '#5d646c'], pale: ['#bfa97e', '#cdb98c', '#dfcfa6', '#a88b5a'],
  basalt: ['#4d565f', '#5a636d', '#737d87', '#3a4149'], sandstone: ['#c08a58', '#cf9a66', '#e6cca0', '#a9583a'], moss: ['#7f8469', '#8b9077', '#a2a68e', '#62685a'],
} as const;
/** Each tree's wood: bark, beam, plank and dark plank. */
const WOODS = {
  oak: ['#6b4e34', '#60432b', '#a0774a', '#644730'], pine: ['#5b4230', '#4b3326', '#7d5a3a', '#4f3827'], olive: ['#8a7a62', '#6d5539', '#c0a470', '#7c6240'],
  spruce: ['#64524a', '#544238', '#87705c', '#5c493c'], acacia: ['#7d5a42', '#65382a', '#a85f3e', '#713b29'], hardwood: ['#7a563c', '#5f4029', '#8d6340', '#634328'],
} as const;
const ROOFS: Record<string, Paint> = {
  terracotta: tiles('#a85a40', 60), terracottaOld: tiles('#8f4c39', 68), slateOld: shingles('#5d6468', 69), shakesOld: shingles('#5c4739', 71, 0.22), thatchOld: thatch('#a58848', 72), barkRoofOld: shingles('#61603f', 73, 0.24), clayOld: tiles('#a9633a', 74), slate: shingles('#4d5762', 61), shakes: shingles('#6d5443', 62, 0.22), thatch: thatch('#bd9c57', 63), barkRoof: shingles('#6e5a3e', 64, 0.24), clay: tiles('#c4733f', 65), hideRoof: cloth('#b79a72', 66),
};

const PAINTS: Record<string, Paint> = {
  grassTop: ground('#6b8e42', 1), grassSide: ground('#6b8e42', 1, '#7d5a3b'), dirt: earth('#7d5a3b', 3), rock: strata('#868a8f', 4),
  forestTop: ground('#527f48', 5), forestSide: ground('#527f48', 5, '#694a33'), alpineTop: ground('#83934e', 6), alpineSide: ground('#83934e', 6, '#7d5a3b'),
  snowTop: plain('#dfe7ee', 7, 0.04), snowSide: ground('#dfe7ee', 7, '#6d5646'), dryTop: ground('#b6a968', 8), drySide: ground('#b6a968', 8, '#a07a4c'),
  limeRock: strata('#b8b1a0', 9), graniteRock: strata('#7f868e', 10), paleRock: strata('#d8c8a2', 11), basaltRock: strata('#545d68', 12), redRock: strata('#af5938', 13), sandRock: strata('#c78350', 14), ochreRock: strata('#d2a15c', 15), mossRock: strata('#858a72', 16),
  sand: plain('#dfcda0', 17, 0.06), water: plain('#3f8fae', 18, 0.05), ice: plain('#9cc6dd', 19, 0.07), mud: earth('#6a5038', 20), gravel: cobble('#8b8780', 21),
  lane: flags('#a39b8c', '#8c6a47', 22), laneSnow: flags('#8b929a', '#cfd6dc', 23), lanePale: flags('#d5c6a0', '#b89a66', 24),
  plasterCream: plaster('#d9c8a6', 30), plasterOchre: plaster('#cfa45f', 31), plasterWhite: plaster('#d3cfc2', 32), plasterRose: plaster('#cd9a78', 33),
  iron: metal('#4a4f57', 40), ironStuds: metal('#454a52', 41, true), brass: metal('#c69a45', 42), coal: cobble('#33343a', 43),
  glow: () => [255, 205, 120], flame, embers, window: glass('#ffce7a', 46), windowDark: glass('#6f93a3', 47),
  red: cloth('#a8342c', 50), blue: cloth('#34558f', 51), green: cloth('#3f6b41', 52), cream: cloth('#e5d6b4', 53), black: cloth('#33313a', 54), hide: cloth('#b0906a', 55), gold: cloth('#d6a53f', 56),
  hay: thatch('#d0ad55', 57), rope: cloth('#a58a5c', 58), arrowTarget: (x, y) => { const d = Math.hypot(x - 31.5, y - 31.5); return d < 6 ? [214, 165, 60] : d < 14 ? [170, 52, 44] : d < 22 ? [232, 222, 196] : d < 29 ? [170, 52, 44] : [205, 172, 92]; },
  strappedTimber: strapped('#60432b', 86), crate: crate('#a07a4a', 70), barrel: barrel('#8a623c', 71), barrelTop: rings('#9a7147', '#5a5d64', 72), crop: tufts('#d3b355', 73), cabbage: leaves('#7fa35a', 74),
  tallGrass: tufts('#7da04a', 75), flowers: tufts('#6f9646', 76, '#f0d264'), blueFlowers: tufts('#6f9646', 77, '#8f86d8'), redFlowers: tufts('#6f9646', 78, '#c9483c'), fern: tufts('#4f8a45', 79), dryTuft: tufts('#cdb25f', 80), winterGrass: tufts('#b3ab8c', 81), reeds: tufts('#8a9a4c', 82),
  ivy: leaves('#4d7a3c', 83), embersDark: metal('#3a3532', 47),
  books: (x, y) => { const row = y < 32 ? 0 : 1; const n = Math.floor(x / 7); const c = ([[120, 46, 38], [52, 74, 110], [70, 92, 58], [150, 112, 56], [96, 62, 88], [60, 48, 40]] as Colour[])[Math.floor(rand(n, row, 48) * 6)]!; const v = y % 32; return v < 3 + rand(n, row, 49) * 7 ? [38, 28, 22] : shade(c, x % 7 < 1 ? 0.6 : v > 9 && v < 12 ? 1.35 : 1); },
  map: (x, y) => { const e = Math.min(x, y, 63 - x, 63 - y); const coast = soft(x, y, 16, 16, 84); return e < 3 ? [150, 118, 74] : Math.abs(coast) < 0.06 ? [110, 78, 50] : coast > 0 ? [214, 190, 140] : [166, 178, 160]; },
  rugRed: (x, y) => { const e = Math.min(x, y, 63 - x, 63 - y); const d = Math.abs(x - 31.5) + Math.abs(y - 31.5); return shade(e < 5 ? [206, 168, 92] : d < 12 || (d > 20 && d < 25) ? [206, 168, 92] : [140, 42, 38], 0.96 + grain(x, y, 85, 0.1)); },
  ...ROOFS,
};
for (const [name, [rough, cut, smooth, dark]] of Object.entries(STONES)) {
  const salt = name.length * 7 + name.charCodeAt(0);
  Object.assign(PAINTS, {
    [`${name}Rough`]: cobble(rough, salt), [`${name}RoughMoss`]: cobble(rough, salt, '#66793f'), [`${name}Brick`]: bricks(cut, salt + 1), [`${name}BrickMoss`]: bricks(cut, salt + 2, { moss: '#66793f' }),
    [`${name}BrickCracked`]: bricks(cut, salt + 3, { cracks: true }), [`${name}Small`]: bricks(rough, salt + 4, { rows: 4, wide: 32, vary: 0.2 }), [`${name}Smooth`]: dressed(smooth, salt + 5), [`${name}Carved`]: carved(smooth, salt + 6),
    [`${name}Dark`]: bricks(dark, salt + 7), [`${name}DarkSmooth`]: dressed(dark, salt + 8),
  });
}
for (const [name, [outside, beam, board, dark]] of Object.entries(WOODS)) {
  const salt = name.length * 5 + name.charCodeAt(1);
  Object.assign(PAINTS, {
    [`${name}Bark`]: bark(outside, salt), [`${name}Rings`]: rings(board, outside, salt), [`${name}Beam`]: timber(beam, salt + 1), [`${name}BeamEnd`]: rings(board, beam, salt + 2),
    [`${name}Plank`]: planks(board, salt + 3), [`${name}PlankDark`]: planks(dark, salt + 4), [`${name}Board`]: planks(dark, salt + 5, true),
  });
}
for (const [name, code] of Object.entries({ oak: '#689a45', pine: '#4c7552', olive: '#97a673', cypress: '#476b4e', spruce: '#466e5a', acacia: '#939050', palm: '#6a9a48', hardwood: '#47844f' })) PAINTS[`${name}Leaves`] = leaves(code, name.length);
for (const [name, code, mark] of [['Red', '#a8342c', '#eadbb8'], ['Blue', '#34558f', '#eadbb8'], ['Black', '#33313a', '#c9483c'], ['Green', '#3f6b41', '#e5cf8a'], ['Gold', '#d6a53f', '#6a2f28']] as const) {
  PAINTS[`banner${name}`] = banner(code, mark, false);
  PAINTS[`banner${name}Tail`] = banner(code, mark, true);
}

/** The ones the game itself uses, by the game's name for each. */
const IN_GAME = {
  limestoneRough: 'limestoneRough', limestoneBrick: 'limestoneBrick', limestoneSmooth: 'limestoneSmooth', limestoneSmall: 'limestoneSmall', graniteRough: 'graniteRough',
  graniteBrick: 'graniteBrick', graniteSmooth: 'graniteSmooth', graniteSmall: 'graniteSmall', paleRough: 'paleRough', paleBrick: 'paleBrick', paleSmooth: 'paleSmooth',
  paleSmall: 'paleSmall', basaltRough: 'basaltRough', basaltBrick: 'basaltBrick', basaltSmooth: 'basaltSmooth', basaltSmall: 'basaltSmall',
  sandstoneRough: 'sandstoneRough', sandstoneBrick: 'sandstoneBrick', sandstoneSmooth: 'sandstoneSmooth', sandstoneSmall: 'sandstoneSmall', mossRough: 'mossRough',
  mossBrick: 'mossBrick', mossSmooth: 'mossSmooth', mossSmall: 'mossSmall', limestoneRoughMoss: 'limestoneRoughMoss', graniteRoughMoss: 'graniteRoughMoss',
  mossRoughMoss: 'mossRoughMoss', oakBeam: 'oakBeam', oakBeamEnd: 'oakBeamEnd', oakPlankDark: 'oakPlankDark', pineBeam: 'pineBeam', pineBeamEnd: 'pineBeamEnd',
  pinePlankDark: 'pinePlankDark', oliveBeam: 'oliveBeam', oliveBeamEnd: 'oliveBeamEnd', olivePlankDark: 'olivePlankDark', spruceBeam: 'spruceBeam',
  spruceBeamEnd: 'spruceBeamEnd', sprucePlankDark: 'sprucePlankDark', acaciaBeam: 'acaciaBeam', acaciaBeamEnd: 'acaciaBeamEnd', acaciaPlankDark: 'acaciaPlankDark',
  hardwoodBeam: 'hardwoodBeam', hardwoodBeamEnd: 'hardwoodBeamEnd', hardwoodPlankDark: 'hardwoodPlankDark', plasterCream: 'plasterCream', plasterWhite: 'plasterWhite',
  plasterOchre: 'plasterOchre', plasterRose: 'plasterRose', thatch: 'thatch', slate: 'slate', terracotta: 'terracotta', shakes: 'shakes', clay: 'clay',
  barkRoof: 'barkRoof', hideRoof: 'hideRoof', redCloth: 'red', blueCloth: 'blue', greenCloth: 'green', goldCloth: 'gold', blackCloth: 'black', creamCloth: 'cream',
  hide: 'hide', lane: 'lane', lanePale: 'lanePale', laneSnow: 'laneSnow', gravel: 'gravel', mud: 'mud', hay: 'hay', brass: 'brass', coal: 'coal', embers: 'embers',
  crate: 'crate', barrel: 'barrel', barrelTop: 'barrelTop', snowCover: 'snowTop', lantern: 'glow', strappedTimber: 'strappedTimber', crop: 'crop',
  redFlowers: 'redFlowers', books: 'books', kitIron: 'iron',
} as const;
export type KitPicture = keyof typeof IN_GAME;
/** Painters for the game's own pictures, where x and y run from 0 to 16. */
export const kitPictures = Object.fromEntries(Object.entries(IN_GAME).map(([name, paint]) => [name, (x: number, y: number) => PAINTS[paint]!(Math.floor(x * 4), Math.floor(y * 4))])) as Record<KitPicture, (x: number, y: number) => Colour | null>;

const NAMES = Object.keys(PAINTS);
const LAYER = new Map(NAMES.map((name, i) => [name, i]));
/** Surfaces that give off light. */
const GLOWS: Record<string, number> = { glow: 1.5, flame: 1.6, embers: 1.1, window: 0.9 };

/** What each block looks like: [sides, top, bottom]. Most are the same all over. */
const FACES: Record<string, readonly [string, string, string]> = {
  grass: ['grassSide', 'grassTop', 'dirt'], forestGrass: ['forestSide', 'forestTop', 'dirt'], alpineGrass: ['alpineSide', 'alpineTop', 'dirt'], snow: ['snowSide', 'snowTop', 'dirt'], dryGrass: ['drySide', 'dryTop', 'dirt'],
  barrel: ['barrel', 'barrelTop', 'barrelTop'], iceBlock: ['ice', 'ice', 'ice'], target: ['arrowTarget', 'hay', 'hay'],
};
for (const name of Object.keys(WOODS)) {
  FACES[`${name}Log`] = [`${name}Bark`, `${name}Rings`, `${name}Rings`];
  FACES[`${name}Timber`] = [`${name}Beam`, `${name}BeamEnd`, `${name}BeamEnd`];
}
export const hasBlock = (block: string) => block in FACES || LAYER.has(block);
/** The picture numbers for a block's sides, top and bottom. */
export function facesOf(block: string): readonly [number, number, number] {
  const names = FACES[block] ?? [block, block, block];
  return names.map((name) => { const n = LAYER.get(name); if (n === undefined) throw new Error(`No picture called ${name} (for ${block})`); return n; }) as unknown as [number, number, number];
}
export const glowOf = (block: string) => GLOWS[block] ?? 0;
/** Blocks with see-through parts. */
export const isCutOut = (block: string) => block.endsWith('Tail') || ['crop', 'tallGrass', 'flowers', 'blueFlowers', 'redFlowers', 'fern', 'dryTuft', 'winterGrass', 'reeds'].includes(block);

export function pictureStack(): DataArrayTexture {
  const data = new Uint8Array(SIZE * SIZE * 4 * NAMES.length);
  NAMES.forEach((name, layer) => {
    const paint = PAINTS[name]!;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const dot = paint(x, y);
      const at = (layer * SIZE * SIZE + (SIZE - 1 - y) * SIZE + x) * 4;
      const c = dot ?? paint(31, 60) ?? [90, 120, 60];
      for (let i = 0; i < 3; i++) data[at + i] = Math.max(0, Math.min(255, Math.round(c[i]!)));
      data[at + 3] = dot ? 255 : 0;
    }
  });
  const stack = new DataArrayTexture(data, SIZE, SIZE, NAMES.length);
  stack.colorSpace = SRGBColorSpace;
  stack.magFilter = LinearFilter;
  stack.minFilter = LinearMipmapLinearFilter;
  stack.generateMipmaps = true;
  stack.anisotropy = 8;
  stack.needsUpdate = true;
  return stack;
}
