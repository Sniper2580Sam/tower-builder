import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from 'three';

const SIZE = 16;
type Colour = [number, number, number];

/** Draws a 16 by 16 pixel texture. The same seed always gives the same picture. */
function texture(seed: number, paint: (x: number, y: number, random: () => number) => Colour): CanvasTexture {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      ctx.fillStyle = `rgb(${paint(x, y, random).map(Math.round).join(',')})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const result = new CanvasTexture(canvas);
  result.magFilter = NearestFilter;
  result.colorSpace = SRGBColorSpace;
  result.wrapS = result.wrapT = RepeatWrapping;
  result.anisotropy = 4;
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

const shade = (r: number, g: number, b: number, by: number): Colour => [r * by, g * by, b * by];

const grass = (random: () => number) => shade(104, 146, 74, 0.86 + random() * 0.24);
const dirt = (random: () => number) => shade(128, 94, 62, 0.82 + random() * 0.28);

export const grassTexture = () => texture(7001, (_x, _y, random) => grass(random));
export const dirtTexture = () => texture(11001, (_x, _y, random) => dirt(random));
/** Dirt with a ragged fringe of grass along the top. */
export const grassSideTexture = () => texture(15001, (_x, y, random) => (y < 3 + random() * 3 ? grass(random) : dirt(random)));

/** Natural rock: uneven layers, so it doesn't look like built stone. */
export const rockTexture = () => texture(31001, (x, y, random) => {
  const layer = Math.floor((y + Math.round(Math.sin((x / 16) * Math.PI * 2))) / 3);
  return shade(118, 120, 124, 0.84 + (layer % 2) * 0.1 + random() * 0.14);
});

/** Rough stones in two offset rows, with darker gaps. */
export const stoneTexture = () => texture(21001, (x, y, random) => {
  const row = Math.floor(y / 8);
  const gap = y % 8 === 7 || (x + row * 4) % 8 === 7;
  return shade(142, 141, 138, (gap ? 0.66 : 0.9) + random() * 0.14);
});

/** Four planks with a grain. */
export const woodTexture = () => texture(42001, (x, y, random) => {
  const plank = Math.floor(y / 4);
  const gap = y % 4 === 3 || x === (plank * 7 + 3) % 16;
  return shade(166, 122, 74, (gap ? 0.68 : 0.9 + (plank % 2) * 0.06) + random() * 0.1);
});

/** TNT with effects reduced: dull, and nearly all one shade, so it doesn't flicker when a blast throws you past a row of it. */
export const calmTntTexture = () => texture(55001, (x, y, random) => {
  const light = 0.97 + random() * 0.06;
  if (Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) > 7) return shade(112, 74, 64, light);
  return Math.abs(x - 7.5) + Math.abs(y - 7.5) < 4.5 ? shade(146, 98, 82, light) : shade(130, 80, 68, light);
});
/** A red powder crate with dark iron bands and a pale diamond, so it can't be mistaken for anything else. */
export const tntTexture = () => texture(53001, (x, y, random) => {
  const light = 0.9 + random() * 0.14;
  if (y < 2 || y > 13) return shade(62, 60, 64, light);
  const far = Math.abs(x - 7.5) + Math.abs(y - 7.5);
  if (far < 4.5) return far < 2.5 ? shade(52, 36, 34, light) : shade(236, 214, 168, light);
  return shade(176, 52, 42, light * (x % 4 === 3 ? 0.78 : 1));
});
/** The lid, with the fuse in the middle. */
export const tntTopTexture = () => texture(54001, (x, y, random) => {
  const light = 0.9 + random() * 0.14;
  const edge = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
  if (edge > 6) return shade(62, 60, 64, light);
  if (edge < 1) return shade(240, 220, 170, light);
  return edge < 2 ? shade(52, 36, 34, light) : shade(176, 52, 42, light * (x % 4 === 3 ? 0.78 : 1));
});
