import { CanvasTexture, DataArrayTexture, LinearMipmapLinearFilter, NearestFilter, SRGBColorSpace } from 'three';

const SIZE = 16;
/** Red, green and blue from 0 to 255, or null for a see-through dot. */
type Colour = readonly [number, number, number];
type Paint = (x: number, y: number, random: () => number) => Colour | null;

const hex = (code: string): Colour => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16)) as unknown as Colour;
const shade = ([r, g, b]: Colour, by: number): Colour => [r * by, g * by, b * by];

/** Flat colour with a soft, low-contrast grain. */
const plain = (code: string, grain = 0.12): Paint => {
  const colour = hex(code);
  return (_x, _y, random) => shade(colour, 1 - grain / 2 + random() * grain);
};
/** Soil with an uneven fringe of whatever grows on top. */
const fringed = (top: string, under: string): Paint => {
  const [a, b] = [plain(top), plain(under, 0.16)];
  return (x, y, random) => {
    const deep = 3 + [1, 0, 2, 1, 0, 1, 2, 0, 1, 2, 1, 0, 0, 2, 1, 0][x]!;
    return (y < deep ? a : b)(x, y, random);
  };
};
/** Natural rock: a few uneven layers, so it doesn't look like built stone. */
const rocky = (code: string, contrast = 0.1): Paint => {
  const colour = hex(code);
  return (x, y, random) => {
    const layer = Math.floor((y + [0, 0, 1, 1, 2, 2, 1, 1, 0, 0, -1, -1, -2, -2, -1, -1][x]! + 16) / 4);
    return shade(colour, 1 - contrast / 2 + (layer % 2) * contrast + (random() - 0.5) * 0.1);
  };
};
/** Four boards with a grain. */
const boards = (code: string): Paint => {
  const colour = hex(code);
  return (x, y, random) => {
    const board = Math.floor(y / 4);
    const gap = y % 4 === 3 || x === (board * 7 + 3) % 16;
    return shade(colour, (gap ? 0.7 : 0.94 + (board % 2) * 0.06) + random() * 0.08);
  };
};
/** Bark, in upright strips. */
const bark = (code: string): Paint => {
  const colour = hex(code);
  return (x, y, random) => shade(colour, [1, 0.88, 1.04, 0.94, 0.82, 1, 1.06, 0.9][(x + Math.floor(y / 6)) % 8]! + (random() - 0.5) * 0.1);
};
/** The cut end of a log. */
const rings = (inside: string, outside: string): Paint => {
  const [a, b] = [hex(inside), hex(outside)];
  return (x, y, random) => {
    const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    return ring > 6.6 ? shade(b, 0.95 + random() * 0.1) : shade(a, (Math.floor(ring) % 2 ? 0.88 : 1) + random() * 0.05);
  };
};
/** Chunky leaves: lighter and darker dabs, two dots wide. */
const leafy = (code: string): Paint => {
  const colour = hex(code);
  return (x, y, random) => shade(colour, 0.78 + (((Math.floor(x / 2) * 7 + Math.floor(y / 2) * 11 + Math.floor((x * y) / 13)) % 5) / 5) * 0.4 + random() * 0.08);
};
/** Blades growing up from the ground, as [x at the bottom, x at the tip, height] in dots. */
const blades = (code: string, list: readonly (readonly [number, number, number])[], tip?: string): Paint => {
  const colour = hex(code);
  const end = hex(tip ?? code);
  return (x, y) => {
    const up = 15 - y;
    for (const [from, to, tall] of list) {
      if (up >= tall) continue;
      const at = Math.round(from + ((to - from) * up) / tall);
      if (x === at || (x === at + 1 && up < tall * 0.55)) return tip && up > tall - 4 ? end : shade(colour, 0.72 + (up / tall) * 0.4);
    }
    return null;
  };
};
const GRASSY = [[3, 1, 8], [6, 5, 12], [9, 10, 10], [12, 14, 7], [7, 8, 6]] as const;
const flowery = (petals: string): Paint => {
  const stems = blades('#4f7a35', [[3, 2, 7], [8, 9, 10], [12, 13, 6]]);
  const colour = hex(petals);
  return (x, y, random) => {
    const up = 15 - y;
    const bloom = ([[2, 8], [9, 11], [13, 7]] as const).some(([bx, by]) => Math.abs(x - bx) + Math.abs(up - by) < 2);
    return bloom ? colour : stems(x, y, random);
  };
};
const bushy = (code: string, tall: number): Paint => {
  const leaves = leafy(code);
  return (x, y, random) => {
    const up = 15 - y;
    const edge = ((x * 5 + y * 3) % 4) - 1;
    return up < tall - Math.abs(x - 7.5) * 0.9 + edge ? leaves(x, y, random) : null;
  };
};
const fern = (): Paint => {
  const colour = hex('#4f8a45');
  return (x, y) => {
    const up = 15 - y;
    const out = Math.abs(x - 7.5);
    const arch = 11 - (out - 3) * (out - 3) * 0.55;
    return up < arch && up > arch - 4 && (Math.floor(out) + up) % 3 !== 0 ? shade(colour, 0.75 + up * 0.035) : out < 1 && up < 7 ? shade(colour, 0.7) : null;
  };
};
const mushroom = (): Paint => (x, y) => {
  const up = 15 - y;
  const cap = (cx: number, tall: number, wide: number): Colour | null =>
    Math.abs(x - cx) <= wide && up >= tall && up <= tall + 2 - Math.floor(Math.abs(x - cx) / 2) ? hex('#a5573a') : Math.abs(x - cx) < 1 && up < tall ? hex('#e6dcc3') : null;
  return cap(5, 4, 3) ?? cap(11, 2, 2);
};

const IRON = hex('#3e3c40');
const POWDER_RED = hex('#b0342a');
/** A red powder crate with dark iron bands and a pale diamond, so it can't be mistaken for anything else. */
const tntSide: Paint = (x, y, random) => {
  const light = 0.9 + random() * 0.14;
  if (y < 2 || y > 13) return shade(IRON, light);
  const far = Math.abs(x - 7.5) + Math.abs(y - 7.5);
  if (far < 4.5) return shade(hex(far < 2.5 ? '#342422' : '#ecd6a8'), light);
  return shade(POWDER_RED, light * (x % 4 === 3 ? 0.78 : 1));
};
/** The lid, with the fuse in the middle. */
const tntTop: Paint = (x, y, random) => {
  const light = 0.9 + random() * 0.14;
  const edge = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
  if (edge > 6) return shade(IRON, light);
  if (edge < 2) return shade(hex(edge < 1 ? '#f0dcaa' : '#342422'), light);
  return shade(POWDER_RED, light * (x % 4 === 3 ? 0.78 : 1));
};

/** TNT with effects reduced: dull, and nearly all one shade, so it doesn't flicker when a blast throws you past a row of it. */
const tntCalm: Paint = (x, y, random) => {
  const edge = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) > 7;
  const middle = Math.abs(x - 7.5) + Math.abs(y - 7.5) < 4.5;
  return shade(hex(edge ? '#704a40' : middle ? '#926252' : '#825044'), 0.97 + random() * 0.06);
};

/** Every picture a block can show, by name. Colours are from "Biomes" in DESIGN.md. */
const PICTURES = {
  grassTop: plain('#6b8e42'), grassSide: fringed('#6b8e42', '#7d5a3b'),
  dirt: plain('#7d5a3b', 0.16),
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
  spruceLeaves: leafy('#466e5a'), spruceSnowy: fringed('#d3dce4', '#466e5a'), acaciaLeaves: leafy('#939050'), palmLeaves: leafy('#6a9a48'), hardwoodLeaves: leafy('#47844f'),
  oakWood: boards('#b98a4f'), pineWood: boards('#76502f'), oliveWood: boards('#dcc07f'), spruceWood: boards('#9a8f84'), acaciaWood: boards('#b0573a'), hardwood: boards('#54372a'),
  /** Cut stones in two offset rows, with darker gaps. */
  stone: ((x, y, random) => shade(hex('#98979a'), (y % 8 === 7 || (x + Math.floor(y / 8) * 4) % 8 === 7 ? 0.7 : 0.95) + random() * 0.1)) as Paint,
  tallGrass: blades('#7da04a', GRASSY), flowers: flowery('#f0d264'), blueFlowers: flowery('#8f86d8'),
  reeds: blades('#8a9a4c', [[3, 3, 14], [6, 7, 16], [10, 10, 13], [13, 12, 15]], '#7a5233'),
  dryTuft: blades('#cdb25f', GRASSY), scrub: bushy('#77744a', 9), winterGrass: blades('#b3ab8c', [[4, 2, 6], [7, 7, 8], [11, 13, 6]]),
  fern: fern(), mushrooms: mushroom(),
  tntSide, tntTop, tntCalm,
} satisfies Record<string, Paint>;

export type Picture = keyof typeof PICTURES;
const NAMES = Object.keys(PICTURES) as Picture[];
/** Which layer of the stack a picture is on. */
export const LAYER = Object.fromEntries(NAMES.map((name, i) => [name, i])) as Record<Picture, number>;

/** Every dot of one picture, from the top left. The same name always paints the same. */
function dotsOf(name: Picture): (Colour | null)[] {
  let state = 7001 + LAYER[name] * 7919;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const dots: (Colour | null)[] = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) dots.push((PICTURES[name] as Paint)(x, y, random));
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
  result.magFilter = NearestFilter;
  result.colorSpace = SRGBColorSpace;
  return result;
}

/** Dark jagged cracks on a clear background, from a few at stage 1 to many at stage 3. */
export function crackTexture(stage: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  let state = 51001;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = 'rgb(20 16 12 / 82%)';
  // The same cracks at every stage, with more added, so they seem to grow.
  for (let i = 0; i < stage * 3; i++) {
    let [x, y] = [16 + (random() - 0.5) * 10, 16 + (random() - 0.5) * 10];
    let way = random() * Math.PI * 2;
    for (let j = 0; j < 20; j++) {
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      way += (random() - 0.5) * 1.3;
      x += Math.cos(way);
      y += Math.sin(way);
    }
  }
  const result = new CanvasTexture(canvas);
  result.magFilter = NearestFilter;
  result.colorSpace = SRGBColorSpace;
  return result;
}

/** All the pictures in one stack, so a whole chunk can be drawn in one go. `instead` shows some of them as others. */
export function pictureStack(instead: Partial<Record<Picture, Picture>> = {}): DataArrayTexture {
  const data = new Uint8Array(SIZE * SIZE * 4 * NAMES.length);
  NAMES.forEach((name, layer) => {
    const dots = dotsOf(instead[name] ?? name);
    // See-through dots take the picture's average colour, so edges don't go dark in the distance.
    const solid = dots.filter((d) => d !== null);
    const average = [0, 1, 2].map((i) => solid.reduce((sum, d) => sum + d[i]!, 0) / solid.length) as unknown as Colour;
    dots.forEach((dot, i) => {
      // The bottom row comes first.
      const at = (layer * SIZE * SIZE + (SIZE - 1 - Math.floor(i / SIZE)) * SIZE + (i % SIZE)) * 4;
      (dot ?? average).forEach((v, k) => { data[at + k] = Math.min(255, Math.round(v)); });
      data[at + 3] = dot ? 255 : 0;
    });
  });
  const stack = new DataArrayTexture(data, SIZE, SIZE, NAMES.length);
  stack.colorSpace = SRGBColorSpace;
  stack.magFilter = NearestFilter;
  stack.minFilter = LinearMipmapLinearFilter;
  stack.generateMipmaps = true;
  stack.anisotropy = 4;
  stack.needsUpdate = true;
  return stack;
}
