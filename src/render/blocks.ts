import { BufferGeometry, type DataArrayTexture, Int8BufferAttribute, Float32BufferAttribute, Group, type Material, Mesh, MeshDepthMaterial, MeshLambertMaterial, type MeshLambertMaterialParameters, ShaderChunk, type Texture } from 'three';
import { BLOCK } from '../world/blocks';
import { CHUNK, HEIGHT } from '../world/generate';
import { FULL, type Light, SHINES, stopsLight } from '../world/light';
import { isPlant, MATERIAL, SOLID, WET } from '../world/materials';
import { type Box, boxesAlone, boxesAt, SHAPE, shapeOf, stopsLight as formStopsLight, wayOf } from '../world/shapes';
import { WATER_TOP } from '../players/breath';
import type { World } from '../world/world';
import { fadeIntoSky } from './sky';
import { type Bend, bendFor, bitFor, CUTS, fillFor, isNearEnough, MOST, roughAt, roundOff, softenFrom } from './soften';
import { LAYER, type Picture, pictureStack, singlePicture } from './textures';
import { blow, heave, SWAYS } from './wind';

interface Look { side: Picture; top: Picture; bottom: Picture }
const same = (picture: Picture): Look => ({ side: picture, top: picture, bottom: picture });
const turf = (top: Picture, side: Picture): Look => ({ side, top, bottom: 'dirt' });
const log = (bark: Picture, rings: Picture): Look => ({ side: bark, top: rings, bottom: rings });

/** How each block looks from the side, from above and from below. */
const LOOKS: Record<Exclude<keyof typeof BLOCK, 'air' | 'heartstone'>, Look> = {
  grass: turf('grassTop', 'grassSide'), alpineGrass: turf('alpineTop', 'alpineSide'), dryGrass: turf('dryTop', 'drySide'),
  forestGrass: turf('forestTop', 'forestSide'), snow: turf('snowTop', 'snowSide'), moss: same('moss'),
  dirt: same('dirt'), sand: same('sand'), water: same('water'), ice: same('ice'),
  rock: same('rock'), limestone: same('limestone'), paleStone: same('paleStone'), basalt: same('basalt'), mossStone: same('mossStone'),
  redStone: same('redStone'), sandstone: same('sandstone'), ochre: same('ochre'),
  oakLog: log('oakBark', 'oakRings'), pineLog: log('pineBark', 'pineRings'), oliveLog: log('oliveBark', 'oliveRings'),
  spruceLog: log('spruceBark', 'spruceRings'), acaciaLog: log('acaciaBark', 'acaciaRings'), hardwoodLog: log('hardwoodBark', 'hardwoodRings'),
  oakLeaves: same('oakLeaves'), pineLeaves: same('pineLeaves'), oliveLeaves: same('oliveLeaves'), cypressLeaves: same('cypressLeaves'),
  spruceLeaves: { side: 'spruceSnowy', top: 'snowTop', bottom: 'spruceLeaves' }, acaciaLeaves: same('acaciaLeaves'),
  palmLeaves: same('palmLeaves'), hardwoodLeaves: same('hardwoodLeaves'),
  wood: same('oakWood'), pineWood: same('pineWood'), oliveWood: same('oliveWood'), spruceWood: same('spruceWood'),
  acaciaWood: same('acaciaWood'), hardwood: same('hardwood'), stone: same('stone'),
  tnt: { side: 'tntSide', top: 'tntTop', bottom: 'tntSide' },
  // Only seen while it falls. Standing, it's drawn by itself: see ballista.ts.
  ballista: same('oakWood'),
  glass: same('glass'), iron: same('iron'), fortified: same('fortified'), lamp: { side: 'lampSide', top: 'lampTop', bottom: 'lampTop' },
  tallGrass: same('tallGrass'), flowers: same('flowers'), blueFlowers: same('blueFlowers'), reeds: same('reeds'), dryTuft: same('dryTuft'),
  scrub: same('scrub'), winterGrass: same('winterGrass'), fern: same('fern'), mushrooms: same('mushrooms'),
  seaGrass: same('seaGrass'), kelp: same('kelp'), kelpTop: same('kelpTop'), redWeed: same('redWeed'), shells: same('shells'),
  pinkCoral: same('pinkCoral'), purpleCoral: same('purpleCoral'), yellowCoral: same('yellowCoral'), coralRock: same('coralRock'),
  // Everything that only comes in places the world makes. Their pictures are in kit-pictures.ts.
  limestoneRough: same('limestoneRough'), limestoneBrick: same('limestoneBrick'), limestoneSmooth: same('limestoneSmooth'), limestoneSmall: same('limestoneSmall'),
  graniteRough: same('graniteRough'), graniteBrick: same('graniteBrick'), graniteSmooth: same('graniteSmooth'), graniteSmall: same('graniteSmall'),
  paleRough: same('paleRough'), paleBrick: same('paleBrick'), paleSmooth: same('paleSmooth'), paleSmall: same('paleSmall'), basaltRough: same('basaltRough'),
  basaltBrick: same('basaltBrick'), basaltSmooth: same('basaltSmooth'), basaltSmall: same('basaltSmall'), sandstoneRough: same('sandstoneRough'),
  sandstoneBrick: same('sandstoneBrick'), sandstoneSmooth: same('sandstoneSmooth'), sandstoneSmall: same('sandstoneSmall'), mossRough: same('mossRough'),
  mossBrick: same('mossBrick'), mossSmooth: same('mossSmooth'), mossSmall: same('mossSmall'), limestoneRoughMoss: same('limestoneRoughMoss'),
  graniteRoughMoss: same('graniteRoughMoss'), mossRoughMoss: same('mossRoughMoss'), oakTimber: log('oakBeam', 'oakBeamEnd'), oakPlankDark: same('oakPlankDark'),
  pineTimber: log('pineBeam', 'pineBeamEnd'), pinePlankDark: same('pinePlankDark'), oliveTimber: log('oliveBeam', 'oliveBeamEnd'),
  olivePlankDark: same('olivePlankDark'), spruceTimber: log('spruceBeam', 'spruceBeamEnd'), sprucePlankDark: same('sprucePlankDark'),
  acaciaTimber: log('acaciaBeam', 'acaciaBeamEnd'), acaciaPlankDark: same('acaciaPlankDark'), hardwoodTimber: log('hardwoodBeam', 'hardwoodBeamEnd'),
  hardwoodPlankDark: same('hardwoodPlankDark'), plasterCream: same('plasterCream'), plasterWhite: same('plasterWhite'), plasterOchre: same('plasterOchre'),
  plasterRose: same('plasterRose'), thatch: same('thatch'), slate: same('slate'), terracotta: same('terracotta'), shakes: same('shakes'), clay: same('clay'),
  barkRoof: same('barkRoof'), hideRoof: same('hideRoof'), redCloth: same('redCloth'), blueCloth: same('blueCloth'), greenCloth: same('greenCloth'),
  goldCloth: same('goldCloth'), blackCloth: same('blackCloth'), creamCloth: same('creamCloth'), hide: same('hide'), lane: same('lane'), lanePale: same('lanePale'),
  laneSnow: same('laneSnow'), gravel: same('gravel'), mud: same('mud'), hay: same('hay'), brass: same('brass'), coal: same('coal'), embers: same('embers'),
  crate: same('crate'), barrel: log('barrel', 'barrelTop'), snowCover: same('snowCover'), lantern: same('lantern'), strappedTimber: same('strappedTimber'),
  strappedStone: same('fortified'), crop: same('crop'), redFlowers: same('redFlowers'),
};
/**
 * Blocks that look different while they fall. Bands of snow streaming past would flash like a strobe light, so spruce
 * leaves shed theirs: see "No strobing" in DESIGN.md.
 */
const FALLING_LOOKS: Record<number, Look> = { [BLOCK.spruceLeaves]: same('spruceLeaves') };
const NAMES = Object.fromEntries(Object.entries(BLOCK).map(([name, block]) => [block, name])) as Record<number, keyof typeof LOOKS>;
const lookOf = (block: number): Look => LOOKS[NAMES[block]!];

/** What a block looks like from the side and from above, for drawing it on the page. */
export function blockPictures(block: number): { side: HTMLCanvasElement; top: HTMLCanvasElement } {
  const { side, top } = lookOf(block);
  const canvas = (name: Picture) => singlePicture(name).image as HTMLCanvasElement;
  return { side: canvas(side), top: canvas(top) };
}

/** The picture for each block's side, top and bottom: LAYERS[block * 3 + 0, 1 or 2]. */
const LAYERS = new Uint8Array(256 * 3);
for (const [name, look] of Object.entries(LOOKS)) {
  LAYERS.set([LAYER[look.side], LAYER[look.top], LAYER[look.bottom]], BLOCK[name as keyof typeof LOOKS] * 3);
}

/** 1 for blocks that hide whatever is behind them. Glass is solid, but doesn't. */
const HIDES = new Uint8Array(256);
MATERIAL.forEach((m, block) => { HIDES[block] = SOLID[block] && !m?.clear ? 1 : 0; });
/** 1 for leaves, and 1 for anything that can move in the wind or isn't there at all. */
const LEAFY = new Uint8Array(256);
for (const [name, block] of Object.entries(BLOCK)) if (name.endsWith('Leaves')) LEAFY[block] = 1;
export const isLeafy = (block: number) => LEAFY[block] === 1;
const LOOSE = LEAFY.map((leafy, block) => (leafy || block === BLOCK.air || isPlant(block) ? 1 : 0));
/** Stands in for any block that isn't a full one, in the copy below: one that lets light past, and one that doesn't. */
const THIN = 255;
const THICK = 254;

/** 1 for the land, which has rounded edges. */
const LAND = new Uint8Array(256);
MATERIAL.forEach((m, block) => { LAND[block] = Number(m?.kind === 'terrain' && HIDES[block] === 1); });
/** 1 for anything that has to meet the land exactly, so the land beside it stays square: whatever is built, and trees. */
const PINS = new Uint8Array(256);
MATERIAL.forEach((m, block) => { PINS[block] = Number(!!m && SOLID[block] === 1 && !LAND[block]); });
[THIN, THICK, BLOCK.heartstone, BLOCK.ballista].forEach((block) => { PINS[block] = 1; });

/** Each side of a block: which way it faces, and its corners, anticlockwise from bottom left. */
const SIDES = [
  { to: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { to: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { to: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { to: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { to: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { to: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const;
const CORNER_UV = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

/** A copy of one chunk with a border one block wide from the chunks around it. */
const WIDE = CHUNK + 2;
const nearby = new Uint8Array(WIDE * WIDE * (HEIGHT + 2));
/** How bright each of those is: see Light. */
const bright = new Uint8Array(WIDE * WIDE * (HEIGHT + 2));
const at = (x: number, y: number, z: number) => ((y + 1) * WIDE + z + 1) * WIDE + x + 1;
const STEP = { x: 1, y: WIDE * WIDE, z: WIDE } as const;

/** The three blocks that can darken each corner of each side: two beside it and one diagonal. As steps in `nearby`. */
const SHADERS = SIDES.map(({ to, corners }) => corners.map((corner) => {
  const front = to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z;
  const ways = ([STEP.x, STEP.y, STEP.z] as const).flatMap((step, axis) => (to[axis] ? [] : [(corner[axis]! * 2 - 1) * step]));
  return [front + ways[0]!, front + ways[1]!, front + ways[0]! + ways[1]!] as const;
}));
/** The four spaces beside the one in front of each side. As steps in `nearby`. */
const AROUND = SIDES.map(({ to }) => {
  const front = to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z;
  return ([STEP.x, STEP.y, STEP.z] as const).flatMap((step, axis) => (to[axis] ? [] : [front + step, front - step]));
});
/** How light a corner is, by how many blocks crowd it. Gives steps and walls a soft edge. */
const CROWDED = [1, 0.86, 0.72, 0.58] as const;

/**
 * Triangles being gathered. `look` is where on the picture, which picture, and how crowded the corner is. `lit` is how
 * much daylight and lamplight reach it, from 0 to 1. Lamps themselves go over 1, so they glow. Last in `lit` is how much
 * it sways in the wind, or how much the sea lifts it: see wind.ts.
 */
class Shape {
  private position: number[] = [];
  private normal: number[] = [];
  private look: number[] = [];
  private lit: number[] = [];
  private soft: number[] = [];
  private index: number[] = [];
  /** How many quarter turns to give the pictures that corners are added with. */
  turn = 0;
  /** Adds a corner, and returns its number. */
  corner(x: number, y: number, z: number, n: readonly [number, number, number], u: number, v: number, layer: number, light: number, sky: number, lamp: number, sways = 0): number {
    this.position.push(x, y, z);
    this.normal.push(n[0], n[1], n[2]);
    for (let i = 0; i < this.turn; i++) [u, v] = [v, 1 - u];
    this.look.push(u, v, layer, light);
    this.lit.push(sky, lamp, sways);
    this.soft.push(0, 0, 0, 0);
    return this.position.length / 3 - 1;
  }
  /** Moves the last corner added by this much, near the player: see soften.ts. `side` is the side of the block it's on. */
  bend(x: number, y: number, z: number, side: number): void {
    const from = this.soft.length - 4;
    const share = (by: number) => Math.round(Math.max(-1, Math.min(1, by / MOST)) * 127);
    this.soft[from] = share(x);
    this.soft[from + 1] = share(y);
    this.soft[from + 2] = share(z);
    this.soft[from + 3] = side + 1;
  }
  /** Joins corners in threes, counting from `first`. */
  fill(first: number, threes: readonly number[]): void {
    for (const one of threes) this.index.push(first + one);
  }
  /** Joins four corners, anticlockwise from `a`. Splits them from a to c. */
  join(a: number, b: number, c: number, d: number): void {
    this.index.push(a, b, c, a, c, d);
  }
  finish(): BufferGeometry | null {
    if (!this.index.length) return null;
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    shape.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    shape.setAttribute('look', new Float32BufferAttribute(this.look, 4));
    shape.setAttribute('lit', new Float32BufferAttribute(this.lit, 3));
    shape.setAttribute('soft', new Int8BufferAttribute(this.soft, 4, true));
    shape.setIndex(this.index);
    return shape;
  }
}

const UP = [0, 1, 0] as const;

export type ChunkShapes = Record<'solid' | 'plants' | 'water', BufferGeometry | null>;

/** Everything there is to see in one chunk. Sides that touch another solid block are left out, because nobody can see them. `soft` rounds the edges of the land, which is only worth it near the player. */
export function chunkShapes(world: World, cx: number, cz: number, light?: Light, soft = false): ChunkShapes {
  const highest = copyNearby(world, cx, cz, light);
  const origin = soft ? { x: cx * CHUNK, z: cz * CHUNK } : null;
  const solid = new Shape();
  const plants = new Shape();
  const water = new Shape();

  for (let y = 0; y <= highest; y++) {
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const here = at(x, y, z);
        const block = nearby[here]!;
        // The Heartstone and ballistas are drawn by themselves: see heartstone.ts and ballista.ts.
        if (block === BLOCK.air || block === BLOCK.heartstone || block === BLOCK.ballista || block >= THICK) continue;
        if (WET[block]) addWater(water, x, y, z, here);
        else if (soft && LAND[block]) addShore(water, x, y, z, here);
        if (block === BLOCK.water) continue;
        if (block === BLOCK.shells) addFlat(plants, x, y, z, soft ? sinkOn(here - STEP.y) : 0, LAYERS[block * 3]!, bright[here]!);
        // Mushrooms are too stiff for the wind, and it can't reach plants under water.
        else if (isPlant(block)) addPlant(plants, x, y, z, soft ? sinkOn(here - STEP.y) : 0, LAYERS[block * 3]!, bright[here]!, block !== BLOCK.mushrooms && !WET[block]);
        // Glass is cut out like plants, so the gaps can be seen through.
        else addSides(HIDES[block] ? solid : plants, x, y, z, here, block, LAND[block] ? origin : null);
      }
    }
  }
  const forms = world.forms(cx, cz);
  const cells = world.chunk(cx, cz);
  forms?.forEach((form, index) => {
    if (!form) return;
    const [x, y, z] = [index & 15, index >> 8, (index >> 4) & 15];
    const block = cells[index]!;
    addBoxes(HIDES[block] ? solid : plants, x, y, z, at(x, y, z), block, form, boxesAt(world, cx * CHUNK + x, y, cz * CHUNK + z, form));
  });
  return { solid: solid.finish(), plants: plants.finish(), water: water.finish() };
}

/** Fills `nearby` and `bright`, and returns the height of the highest block in the middle chunk. */
function copyNearby(world: World, cx: number, cz: number, light?: Light): number {
  // Below the world counts as solid, so its underside is never drawn. Above it is air.
  nearby.fill(BLOCK.rock, 0, WIDE * WIDE);
  nearby.fill(BLOCK.air, WIDE * WIDE * (HEIGHT + 1));
  bright.fill(light ? 0 : FULL << 4, 0, WIDE * WIDE * (HEIGHT + 1));
  bright.fill(FULL << 4, WIDE * WIDE * (HEIGHT + 1));
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cells = world.chunk(cx + dx, cz + dz);
      const forms = world.forms(cx + dx, cz + dz);
      const levels = light?.chunk(cx + dx, cz + dz);
      const [x0, x1] = dx < 0 ? [CHUNK - 1, CHUNK - 1] : dx > 0 ? [0, 0] : [0, CHUNK - 1];
      const [z0, z1] = dz < 0 ? [CHUNK - 1, CHUNK - 1] : dz > 0 ? [0, 0] : [0, CHUNK - 1];
      for (let y = 0; y < HEIGHT; y++) {
        for (let z = z0; z <= z1; z++) {
          const row = (y << 8) | (z << 4);
          const to = at(dx * CHUNK, y, dz * CHUNK + z);
          for (let x = x0; x <= x1; x++) nearby[to + x] = cells[row | x]!;
          if (forms) for (let x = x0; x <= x1; x++) { const form = forms[row | x]!; if (form) nearby[to + x] = formStopsLight(form) ? THICK : THIN; }
          if (levels) for (let x = x0; x <= x1; x++) bright[to + x] = levels[row | x]!;
        }
      }
    }
  }
  const cells = world.chunk(cx, cz);
  let last = cells.length - 1;
  while (last > 0 && cells[last] === BLOCK.air) last--;
  return last >> 8;
}

const light = [0, 0, 0, 0];
const DIM = new Uint8Array(256);
for (let block = 0; block < 256; block++) DIM[block] = stopsLight(block) && block !== THIN ? 1 : 0;
/** The eight blocks around the corner of a block nearest to 0. As steps in `nearby`. */
const MEET = [0, STEP.x].flatMap((x) => [0, STEP.y].flatMap((y) => [0, STEP.z].map((z) => -x - y - z)));
/** True if a corner can sway: only leaves, plants and air meet there. Anything else stands still, and would show a gap. */
const swings = (corner: number) => MEET.every((step) => LOOSE[nearby[corner + step]!]);

/** For each side: the steps in `nearby` along it, up it and out of it, and the same as directions. */
const FRAMES = SIDES.map(({ to, corners: [a, b, , d] }) => {
  const [u, v] = [b.map((n, i) => n - a[i]!), d.map((n, i) => n - a[i]!)];
  const step = (way: readonly number[]) => way[0]! * STEP.x + way[1]! * STEP.y + way[2]! * STEP.z;
  return { u, v, out: to, from: a, steps: [step(u), step(v), step(to)] as const };
});
/** The places around a side, as steps in `nearby`, in the order of their bits: see bitFor. */
const PLACES = FRAMES.map(({ steps: [u, v, out] }) => [0, 1].flatMap((deep) => [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => a * u + b * v + deep * out))));
/** How the land bends at one side of a block, which edges do, and which of the blocks around it have to be met exactly. Null if it's flat. */
function bendAt(here: number, side: number): { bend: Bend; pins: number; edges: number } | null {
  const places = PLACES[side]!;
  let [land, pins] = [0, 0];
  for (let i = 0; i < 18; i++) {
    const block = nearby[here + places[i]!]!;
    land |= HIDES[block]! << i;
    pins |= PINS[block]! << i;
  }
  const bend = bendFor(land, side === 2 ? 1 : side === 3 ? -1 : 0);
  if (!bend.edges || pins & bitFor(0, 0, 1)) return null;
  let { edges } = bend;
  if (pins) for (let edge = 0; edge < 4; edge++) if (pins & BESIDE[edge]!) edges &= ~(1 << edge);
  return edges ? { bend, pins, edges } : null;
}
/** The blocks next to each edge of a side, in the order of Bend's edges. */
const both = (u: number, v: number) => bitFor(u, v, 0) | bitFor(u, v, 1);
const BESIDE = [both(0, -1), both(1, 0), both(0, 1), both(-1, 0)];
/** The blocks that touch each point of a side. */
const TOUCHING = CUTS.flatMap((v) => CUTS.map((u) => {
  const [du, dv] = [u === 0 ? -1 : u === 1 ? 1 : 0, v === 0 ? -1 : v === 1 ? 1 : 0];
  return du || dv ? both(du, 0) | both(0, dv) | both(du, dv) : 0;
}));
/** How far the ground sinks in the middle of the top of this block, if it's land. Plants go down with it. */
function sinkOn(here: number): number {
  if (!LAND[nearby[here]!]) return 0;
  const bent = bendAt(here, 2);
  return bent ? bent.bend.middle : 0;
}

const ANYWHERE = { x: 0, z: 0 };
/** Just the sides of some blocks of land that can be seen, rounded off like the rest of it, with a picture to put on them: cracks. Places are in the world. */
export function landSides(world: Pick<World, 'get' | 'form'>, cells: readonly { x: number; y: number; z: number }[]): BufferGeometry | null {
  const shape = new Shape();
  const here = at(1, 1, 1);
  for (const { x, y, z } of cells) {
    for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) {
      const [bx, by, bz] = [x + dx, y + dy, z + dz];
      const form = world.form(bx, by, bz);
      nearby[at(1 + dx, 1 + dy, 1 + dz)] = by < 0 ? BLOCK.rock : by >= HEIGHT ? BLOCK.air : form ? (formStopsLight(form) ? THICK : THIN) : world.get(bx, by, bz);
    }
    if (!LAND[nearby[here]!]) continue;
    shape.turn = (x * 7 + y * 13 + z * 5) & 3;
    addSides(shape, x, y, z, here, nearby[here]!, ANYWHERE);
  }
  const sides = shape.finish();
  // Where on the picture comes first in `look`.
  if (sides) sides.setAttribute('uv', new Float32BufferAttribute([...sides.getAttribute('look').array].filter((_, i) => i % 4 < 2), 2));
  return sides;
}

/** True for blocks whose edges are rounded. */
export const isLand = (block: number): boolean => LAND[block] === 1;
/** `origin` is where the chunk is in the world, for land whose edges should be rounded. */
function addSides(shape: Shape, x: number, y: number, z: number, here: number, block: number, origin: { x: number; z: number } | null): void {
  for (let side = 0; side < 6; side++) {
    const { to, corners } = SIDES[side]!;
    const front = here + to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z;
    if (HIDES[nearby[front]!] || (nearby[front] === block && !HIDES[block])) continue;
    const leafy = LEAFY[block];
    const layer = LAYERS[block * 3 + (to[1] > 0 ? 1 : to[1] < 0 ? 2 : 0)]!;
    let first = 0;
    const bent = origin && bendAt(here, side);
    // A slab or a stair in front has no light of its own, so it takes the light from beside that.
    const blocked = DIM[nearby[front]!]!;
    let near = bright[front]!;
    if (blocked) for (const step of AROUND[side]!) if (!DIM[nearby[here + step]!] && bright[here + step]! > near) near = bright[here + step]!;
    for (let i = 0; i < 4; i++) {
      const [one, two, diagonal] = SHADERS[side]![i]!;
      const a = HIDES[nearby[here + one]!]!;
      const b = HIDES[nearby[here + two]!]!;
      light[i] = CROWDED[a && b ? 3 : a + b + HIDES[nearby[here + diagonal]!]!]!;
      // The average of the open blocks around this corner, so light fades smoothly across a wall.
      let [sky, lamp, open] = blocked ? [0, 0, 0] : [near >> 4, near & 15, 1];
      for (const step of [one, two, diagonal]) {
        if (DIM[nearby[here + step]!] || (step === diagonal && a && b)) continue;
        sky += bright[here + step]! >> 4;
        lamp += bright[here + step]! & 15;
        open++;
      }
      if (!open) [sky, lamp, open] = [near >> 4, near & 15, 1];
      if (bent) { [skies[i], lamps[i]] = [sky / open / FULL, lamp / open / FULL]; continue; }
      const [x1, y1, z1] = corners[i]!;
      const number = shape.corner(x + x1, y + y1, z + z1, to, CORNER_UV[i]![0], CORNER_UV[i]![1], layer, light[i]!, sky / open / FULL, SHINES[block] ? 2 : lamp / open / FULL, leafy && swings(here + x1 * STEP.x + y1 * STEP.y + z1 * STEP.z) ? -SWAYS.leaves : 0);
      if (i === 0) first = number;
    }
    if (bent) { addBent(shape, x, y, z, side, layer, bent, origin); continue; }
    // Split along the lighter diagonal, so the shading looks the same whichever way a corner faces.
    if (light[0]! + light[2]! >= light[1]! + light[3]!) shape.join(first, first + 1, first + 2, first + 3);
    else shape.join(first + 1, first + 2, first + 3, first);
  }
}

const [skies, lamps] = [[0, 0, 0, 0], [0, 0, 0, 0]];
const facing: [number, number, number] = [0, 0, 0];
/** One side of a block of land that isn't flat. It's as light as its four corners say, in `light`, `skies` and `lamps`. */
function addBent(shape: Shape, x: number, y: number, z: number, side: number, layer: number, { bend: { moves, faces, rough }, pins, edges }: NonNullable<ReturnType<typeof bendAt>>, origin: { x: number; z: number }): void {
  const { u: along, v: up, out, from } = FRAMES[side]!;
  let first = -1;
  for (let i = 0; i < TOUCHING.length; i++) {
    const [u, v] = [CUTS[i % CUTS.length]!, CUTS[Math.floor(i / CUTS.length)]!];
    const [a, b, c, d] = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
    const [px, py, pz] = [x + from[0] + along[0]! * u + up[0]! * v, y + from[1] + along[1]! * u + up[1]! * v, z + from[2] + along[2]! * u + up[2]! * v];
    const still = (pins & TOUCHING[i]!) !== 0;
    const [fu, fv, fo] = [faces[i * 3]!, faces[i * 3 + 1]!, faces[i * 3 + 2]!];
    for (let axis = 0; axis < 3; axis++) facing[axis] = along[axis]! * fu + up[axis]! * fv + out[axis]! * fo;
    const number = shape.corner(px, py, pz, still ? out : facing, u, v, layer, light[0]! * a + light[1]! * b + light[2]! * c + light[3]! * d, skies[0]! * a + skies[1]! * b + skies[2]! * c + skies[3]! * d, lamps[0]! * a + lamps[1]! * b + lamps[2]! * c + lamps[3]! * d);
    if (first < 0) first = number;
    if (still) continue;
    const by = rough[i] ? roughAt(px + origin.x, py, pz + origin.z) : 0;
    const [mu, mv, mo] = [moves[i * 3]! + fu * by, moves[i * 3 + 1]! + fv * by, moves[i * 3 + 2]! + fo * by];
    shape.bend(along[0]! * mu + up[0]! * mv + out[0] * mo, along[1]! * mu + up[1]! * mv + out[1] * mo, along[2]! * mu + up[2]! * mv + out[2] * mo, side);
  }
  shape.fill(first, fillFor(edges));
}

/** Where a point on one side of a block is on its picture. Goes with CORNER_UV. */
const onPicture = (side: number, x: number, y: number, z: number): [number, number] =>
  (side === 0 ? [1 - z, y] : side === 1 ? [z, y] : side === 2 ? [x, 1 - z] : side === 3 ? [x, z] : side === 4 ? [x, y] : [1 - x, y]);
/** Which of a block's pictures shows on a side: 0 for the sides, 1 for the top and 2 for the bottom. A log on its side has its ends at the front and back. */
function faceOf(form: number, side: number): number {
  if (shapeOf(form) === SHAPE.lying) return side >> 1 === (wayOf(form) & 1 ? 0 : 2) ? 1 : 0;
  return side === 2 ? 1 : side === 3 ? 2 : 0;
}
/** The corners of one side of a box, as places in the block and on its picture. Wood grain runs along posts and beams. */
function corners(box: Box, side: number, form: number): { x: number; y: number; z: number; u: number; v: number }[] {
  const shape = shapeOf(form);
  // The bark of a log on its side runs along it.
  const turned = (shape === SHAPE.lying && faceOf(form, side) === 0 && !((side === 2 || side === 3) && !(wayOf(form) & 1))) || (shape === SHAPE.post && side !== 2 && side !== 3) || (shape === SHAPE.beam && wayOf(form) === 0 && (side === 2 || side === 3));
  return SIDES[side]!.corners.map(([cx, cy, cz]) => {
    const [x, y, z] = [box[cx ? 3 : 0]! / 16, box[cy ? 4 : 1]! / 16, box[cz ? 5 : 2]! / 16];
    const [u, v] = onPicture(side, x, y, z);
    return { x, y, z, u: turned ? v : u, v: turned ? u : v };
  });
}

/** Shapes made of two materials: what each part after the first is made of, whatever the block is. */
const PARTS: Partial<Record<number, (part: number) => Picture | null>> = {
  ...Object.fromEntries([SHAPE.braceLeft, SHAPE.braceRight, SHAPE.cross, SHAPE.stud].map((shape) => [shape, (part: number) => (part ? 'oakBeam' : null)])),
  [SHAPE.lantern]: (part) => (part ? 'kitIron' : null), [SHAPE.shelf]: (part) => (part > 5 ? 'books' : null), [SHAPE.bed]: (part) => (part ? 'redCloth' : null), [SHAPE.chest]: (part) => (part ? 'kitIron' : null),
};
/** A block that isn't a full one. */
function addBoxes(shape: Shape, x: number, y: number, z: number, here: number, block: number, form: number, boxes: readonly Box[]): void {
  const fronts = SIDES.map(({ to }) => here + to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z);
  // The brightest place around it, for a side with no lit space in front.
  const nearest = Math.max(0, ...[here, ...fronts].filter((place) => !DIM[nearby[place]!]).map((place) => ((bright[place]! >> 4) << 8) | bright[place]!)) & 255;
  const parts = PARTS[shapeOf(form)];
  for (const [part, box] of boxes.entries()) for (let side = 0; side < 6; side++) {
    const [axis, front] = [side >> 1, fronts[side]!];
    const atEdge = side & 1 ? box[axis]! <= 0 : box[axis + 3]! >= 16;
    if (atEdge && HIDES[nearby[front]!]) continue;
    const level = !atEdge && nearby[here] === THIN ? bright[here]! : DIM[nearby[front]!] ? nearest : bright[front]!;
    const other = parts?.(part);
    const layer = other ? LAYER[other] : LAYERS[block * 3 + faceOf(form, side)]!;
    const [a, b, c, d] = corners(box, side, form).map((at) => shape.corner(x + at.x, y + at.y, z + at.z, SIDES[side]!.to, at.u, at.v, layer, 1, (level >> 4) / FULL, SHINES[block] && !other ? 2 : (level & 15) / FULL)) as [number, number, number, number];
    shape.join(a, b, c, d);
  }
}

/** A block of this form by itself, with its middle at 0, for drawing one that's falling or cracked. */
export function formShape(form: number): BufferGeometry {
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  for (const box of boxesAlone(form)) for (let side = 0; side < 6; side++) {
    const first = position!.length / 3;
    for (const { x, y, z, u, v } of corners(box, side, form)) {
      position!.push(x - 0.5, y - 0.5, z - 0.5);
      normal!.push(...SIDES[side]!.to);
      uv!.push(u, v);
    }
    index!.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(position!, 3));
  shape.setAttribute('normal', new Float32BufferAttribute(normal!, 3));
  shape.setAttribute('uv', new Float32BufferAttribute(uv!, 2));
  shape.setIndex(index!);
  return shape;
}

function addWater(shape: Shape, x: number, y: number, z: number, here: number): void {
  const top = WET[nearby[here + STEP.y]!] ? 1 : WATER_TOP;
  for (const { to, corners } of SIDES) {
    const next = nearby[here + to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z]!;
    if (WET[next] || (HIDES[next] && to[1] <= 0)) continue;
    const level = bright[here + to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z]!;
    const [a, b, c, d] = corners.map(([x1, y1, z1], i) =>
      shape.corner(x + x1, y + y1 * top, z + z1, to, CORNER_UV[i]![0], CORNER_UV[i]![1], LAYER.water, 1, (level >> 4) / FULL, (level & 15) / FULL, y1 && top < 1 ? 1 : 0)) as [number, number, number, number];
    shape.join(a, b, c, d);
    // The other way round as well, to be seen from under the water.
    shape.join(d, c, b, a);
  }
}

/** The water's surface carries on half a block into a rounded bank, which hides all of it but the part over its sunken edge. */
function addShore(shape: Shape, x: number, y: number, z: number, here: number): void {
  for (const dz of [-1, 1]) for (const dx of [-1, 1]) {
    const beside = [here + dx * STEP.x, here + dz * STEP.z, here + dx * STEP.x + dz * STEP.z].find((place) => WET[nearby[place]!] && !WET[nearby[place + STEP.y]!]);
    if (beside === undefined) continue;
    const level = bright[beside + STEP.y]!;
    const [a, b, c, d] = SIDES[2].corners.map(([cx, , cz]) => {
      const [px, pz] = [(cx + Number(dx > 0)) / 2, (cz + Number(dz > 0)) / 2];
      // It rises and falls with the water beside it.
      return shape.corner(x + px, y + WATER_TOP, z + pz, UP, px, 1 - pz, LAYER.water, 1, (level >> 4) / FULL, (level & 15) / FULL, 1);
    }) as [number, number, number, number];
    shape.join(a, b, c, d);
    shape.join(d, c, b, a);
  }
}

/** Two upright pictures that cross in the middle. Only the top sways, and only out in the open: there's no wind indoors. */
function addPlant(shape: Shape, x: number, y: number, z: number, sinks: number, layer: number, level: number, bends: boolean): void {
  const [sky, lamp] = [(level >> 4) / FULL, (level & 15) / FULL];
  const sways = bends ? SWAYS.plant * sky : 0;
  const corner = (...at: Parameters<Shape['corner']>) => { const number = shape.corner(...at); if (sinks) shape.bend(0, sinks, 0, 2); return number; };
  for (const [x0, z0, x1, z1] of [[0.1, 0.1, 0.9, 0.9], [0.1, 0.9, 0.9, 0.1]] as const) {
    const a = corner(x + x0, y, z + z0, UP, 0, 0, layer, 0.8, sky, lamp);
    const b = corner(x + x1, y, z + z1, UP, 1, 0, layer, 0.8, sky, lamp);
    const c = corner(x + x1, y + 1, z + z1, UP, 1, 1, layer, 1, sky, lamp, sways);
    const d = corner(x + x0, y + 1, z + z0, UP, 0, 1, layer, 1, sky, lamp, sways);
    shape.join(a, b, c, d);
    shape.join(d, c, b, a);
  }
}

/** A picture lying on the ground, turned one of four ways. */
function addFlat(shape: Shape, x: number, y: number, z: number, sinks: number, layer: number, level: number): void {
  const turn = (x * 7 + z * 11 + (x >> 1)) & 3;
  const [a, b, c, d] = SIDES[2].corners.map(([cx, , cz], i) => {
    const number = shape.corner(x + cx, y + 0.03, z + cz, UP, CORNER_UV[(i + turn) & 3]![0], CORNER_UV[(i + turn) & 3]![1], layer, 1, (level >> 4) / FULL, (level & 15) / FULL);
    if (sinks) shape.bend(0, sinks, 0, 2);
    return number;
  }) as [number, number, number, number];
  shape.join(a, b, c, d);
}

const SUN = 'getDirectionalLightInfo( directionalLight, directLight );';
/** How bright daylight of this level looks, from 0 to 1, for the shader and for things that aren't part of a chunk. Never quite black, so it's always clear where a block will go. */
const DARKEST = 0.06;
/**
 * How light it is outdoors, for the shader. As the sky darkens, `darkest` is a bigger share of it, so a closed room is
 * the same at night as in the day, and lamps are `washed` out less.
 */
const OUTDOORS = { darkest: { value: DARKEST }, washed: { value: 0 }, bright: 1 };
/** Sets how light it is outdoors, from 0 to 1. `ambient` is how much of that comes from the whole sky. */
export function setOutdoors(bright: number, ambient: number): void {
  OUTDOORS.darkest.value = DARKEST / ambient;
  OUTDOORS.washed.value = WASHED_OUT * bright ** 2;
  OUTDOORS.bright = bright;
}
const FADE = 1.3;
const daylight = (level: number) => OUTDOORS.darkest.value + (1 - DARKEST) * (level / FULL) * Math.exp(-FADE * (1 - level / FULL));
/** The colour of lamplight at full strength, and how it falls away. */
const LAMPLIGHT = [4, 2.55, 1.2] as const;
/** How much of a lamp's light is lost in full daylight, where you'd hardly notice it. */
const WASHED_OUT = 0.8;
/**
 * How bright something looks here compared with full light outdoors, for anything that moves through the world instead of
 * being part of it. That's from 0 to 1 in the day. At night it's more than 1 beside a lamp.
 */
export const brightness = (level: number) => Math.min(1, daylight(level >> 4) * OUTDOORS.bright + 0.9 * ((level & 15) / FULL) ** 1.9) / OUTDOORS.bright;
const LIT = `
  float sky = clamp(vLit.x, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= darkest + ${1 - DARKEST} * sky * exp(-${FADE.toFixed(1)} * (1.0 - sky));
  reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * vec3(${LAMPLIGHT.map((v) => v.toFixed(2)).join(', ')}) * pow(clamp(vLit.y, 0.0, 1.0), 1.9) * (1.0 - washed * sky);
  totalEmissiveRadiance += diffuseColor.rgb * step(1.5, vLit.y) * 0.9;`;

/** The materials for the three shapes in a chunk. They all draw from one stack of pictures, which can be swapped for another. */
export function blockMaterials(pictures: { value: DataArrayTexture }): Record<keyof ChunkShapes, Material> {
  const create = (options: MeshLambertMaterialParameters, moves: 'sways' | 'heaves' = 'sways') => {
    const material = new MeshLambertMaterial(options);
    material.onBeforeCompile = (shader) => {
      const swap = (code: string, from: string, to: string) => {
        if (!code.includes(from)) throw new Error(`Three.js no longer has ${from}: check blockMaterials`);
        return code.replace(from, `${from}\n${to}`);
      };
      Object.assign(shader.uniforms, { pictures, darkest: OUTDOORS.darkest, washed: OUTDOORS.washed });
      shader.vertexShader = `attribute vec4 look;\nattribute vec3 lit;\nvarying vec4 vLook;\nvarying vec2 vLit;\n${swap(shader.vertexShader, '#include <uv_vertex>', 'vLook = look;\nvLit = lit.xy;')}`;
      if (moves === 'heaves') heave(shader);
      else blow(shader, 'lit.z');
      roundOff(shader);
      const painted = swap(shader.fragmentShader, '#include <map_fragment>', 'diffuseColor *= texture(pictures, vec3(vLook.xy, floor(vLook.z + 0.5)));\ndiffuseColor.rgb *= vLook.w;');
      // The sun only reaches where daylight does. Shadows handle that near the player, and this does it further away.
      const sunlit = ShaderChunk.lights_fragment_begin.replace(SUN, `${SUN}\ndirectLight.color *= smoothstep(0.05, 0.6, vLit.x);`);
      if (sunlit === ShaderChunk.lights_fragment_begin) throw new Error('Three.js changed how it works out sunlight: check blockMaterials');
      shader.fragmentShader = `uniform sampler2DArray pictures;\nuniform float darkest;\nuniform float washed;\nvarying vec4 vLook;\nvarying vec2 vLit;\n${swap(painted.replace('#include <lights_fragment_begin>', sunlit), '#include <lights_fragment_end>', LIT)}`;
    };
    fadeIntoSky(material);
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => `${moves} ${key}`;
    return material;
  };
  return {
    solid: create({}),
    plants: create({ alphaTest: 0.5 }),
    water: create({ transparent: true, opacity: 0.74, depthWrite: false }, 'heaves'),
  };
}

/** Shadows of leaves sway with them. Otherwise leaves would move in and out of their own shadows, and flicker. */
function swayingShadow(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec3 lit;\n${shader.vertexShader}`;
    blow(shader, 'lit.z');
    roundOff(shader);
  };
  return material;
}

/** The chunks within `distance` chunks of the middle one, nearest first. */
export function nearbyChunks(distance: number): { dx: number; dz: number }[] {
  const found: { dx: number; dz: number }[] = [];
  for (let dx = -distance; dx <= distance; dx++) {
    for (let dz = -distance; dz <= distance; dz++) if (dx * dx + dz * dz <= (distance + 0.5) ** 2) found.push({ dx, dz });
  }
  return found.sort((a, b) => a.dx ** 2 + a.dz ** 2 - b.dx ** 2 - b.dz ** 2);
}

/** How far the land is always drawn, in blocks, wherever in the middle chunk the player stands. */
export function certainDistance(distance: number): number {
  const drawn = new Set(nearbyChunks(distance).map(({ dx, dz }) => `${dx},${dz}`));
  let nearest = Infinity;
  // The worst case is standing in the corner nearest the first missing chunk. All four corners are alike.
  for (let dx = 0; dx <= distance + 1; dx++) {
    for (let dz = 0; dz <= distance + 1; dz++) {
      if (!drawn.has(`${dx},${dz}`)) nearest = Math.min(nearest, Math.hypot(Math.max(0, dx - 1), Math.max(0, dz - 1)) * CHUNK);
    }
  }
  return nearest;
}

/** Chunks that only changed brightness can wait a frame or two. This many are redrawn each time. */
const RELIT_PER_FRAME = 2;
/** Which TNT to show: see `calm` below. */
export type Calm = 'usual' | 'chain' | 'reduced';
/** What TNT's pictures are swapped for. */
const DULL = { chain: 'tntDull', reduced: 'tntCalm' } as const;

export interface LandView {
  readonly group: Group;
  /** Goes up whenever a block changes. */
  readonly changes: number;
  /** The materials of one falling block, in the order Three.js uses for the sides of a box. */
  faces(block: number): MeshLambertMaterial[];
  /**
   * Draws up to `most` missing chunks within `distance` chunks of this place, nearest first, and drops the ones left
   * behind. Returns how far the land is complete from here, in blocks.
   */
  follow(x: number, z: number, distance: number, most: number): number;
  /** Call after a block changes. It's redrawn at the next follow(). */
  changed(x: number, z: number): void;
  /** Call with the chunks whose light has changed. They're redrawn over the next few frames, nearest first. */
  relit(chunks: readonly (readonly [cx: number, cz: number])[]): void;
  /** Duller TNT: a little while a chain of it goes off, and more with effects reduced. */
  calm(how: Calm): void;
}

/** Draws the chunks around the player. */
export function createLandView(world: World, light: Light): LandView {
  const group = new Group();
  const pictures = { value: pictureStack() };
  const dull = (name: Picture) => pictureStack({ tntSide: name, tntTop: name });
  const stacks = { usual: pictures.value, chain: dull(DULL.chain), reduced: dull(DULL.reduced) };
  const materials = blockMaterials(pictures);
  const shadow = swayingShadow();
  /** For blocks drawn on their own, made when they're first needed. */
  const singles = new Map<Picture, MeshLambertMaterial>();
  /** Falling TNT's pictures, for each way of showing it. */
  const fallingTnt = new Map<MeshLambertMaterial, Record<Calm, Texture>>();
  let wanted = { distance: 0, chunks: nearbyChunks(0), certain: 0 };
  const drawn = new Map<string, { cx: number; cz: number; meshes: Mesh[]; soft: boolean }>();
  const eye = { x: 0, z: 0 };
  const stale = new Set<string>();
  const relit = new Set<string>();

  let changes = 0;
  function add(cx: number, cz: number): void {
    // A chunk that's rounded stays that way as the player walks off, since by then it looks no different.
    const soft = isNearEnough(eye.x, eye.z, cx, cz, CHUNK);
    const shapes = chunkShapes(world, cx, cz, light, soft);
    relit.delete(`${cx},${cz}`);
    const meshes = (['solid', 'plants', 'water'] as const).flatMap((kind) => {
      const shape = shapes[kind];
      if (!shape) return [];
      const mesh = new Mesh(shape, materials[kind]);
      mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
      mesh.receiveShadow = true;
      mesh.castShadow = kind === 'solid';
      mesh.customDepthMaterial = shadow;
      return [mesh];
    });
    if (meshes.length) group.add(...meshes);
    drawn.set(`${cx},${cz}`, { cx, cz, meshes, soft });
  }

  function drop(key: string): void {
    const { meshes } = drawn.get(key)!;
    for (const mesh of meshes) mesh.geometry.dispose();
    group.remove(...meshes);
    drawn.delete(key);
  }

  return {
    group,
    get changes() { return changes; },
    faces(block) {
      const { side, top, bottom } = FALLING_LOOKS[block] ?? lookOf(block);
      return [side, side, top, bottom, side, side].map((name) => {
        let material = singles.get(name);
        if (!material) {
          singles.set(name, (material = fadeIntoSky(new MeshLambertMaterial({ map: singlePicture(name) }))));
          if (name === 'tntSide' || name === 'tntTop') fallingTnt.set(material, { usual: material.map!, chain: singlePicture(DULL.chain), reduced: singlePicture(DULL.reduced) });
        }
        return material;
      });
    },
    changed(x, z) {
      changes++;
      // A block on the edge of a chunk also changes the sides and shading of its neighbours, corners included.
      for (let nx = x - 1; nx <= x + 1; nx++) {
        for (let nz = z - 1; nz <= z + 1; nz++) stale.add(`${Math.floor(nx / CHUNK)},${Math.floor(nz / CHUNK)}`);
      }
    },
    relit(chunks) {
      for (const [cx, cz] of chunks) if (drawn.has(`${cx},${cz}`)) relit.add(`${cx},${cz}`);
    },
    calm(how) {
      pictures.value = stacks[how];
      for (const [material, looks] of fallingTnt) material.map = looks[how];
    },
    follow(x, z, distance, most) {
      if (wanted.distance !== distance) wanted = { distance, chunks: nearbyChunks(distance), certain: certainDistance(distance) };
      [eye.x, eye.z] = [x, z];
      softenFrom(x, z);
      // Straight away, so a broken block never lingers.
      for (const key of stale) {
        const old = drawn.get(key);
        if (!old) continue;
        drop(key);
        add(old.cx, old.cz);
      }
      stale.clear();
      const px = Math.floor(x / CHUNK);
      const pz = Math.floor(z / CHUNK);
      for (const [key, { cx, cz }] of drawn) if (Math.hypot(cx - px, cz - pz) > distance + 2) drop(key);
      const far = (key: string) => { const { cx, cz } = drawn.get(key)!; return Math.hypot(cx - px, cz - pz); };
      for (const key of [...relit].filter((key) => drawn.has(key) || !relit.delete(key)).sort((a, b) => far(a) - far(b)).slice(0, RELIT_PER_FRAME)) {
        const { cx, cz } = drawn.get(key)!;
        drop(key);
        add(cx, cz);
      }
      // Round off the ones the player is getting close to, one at a time. They're ready well before anyone could see the difference.
      for (const key of [...drawn].filter(([, { cx, cz, soft }]) => !soft && isNearEnough(x, z, cx, cz, CHUNK, CHUNK / 2)).map(([key]) => key).sort((a, b) => far(a) - far(b)).slice(0, 1)) {
        const { cx, cz } = drawn.get(key)!;
        drop(key);
        add(cx, cz);
      }
      let left = most;
      let ready = wanted.certain;
      for (const { dx, dz } of wanted.chunks) {
        const cx = px + dx;
        const cz = pz + dz;
        // The sea carries on past the edge of the world, so there's no edge to see.
        if (drawn.has(`${cx},${cz}`)) continue;
        if (left > 0) {
          add(cx, cz);
          left--;
        } else {
          // How far it is to the nearest edge of this missing chunk.
          ready = Math.min(ready, Math.hypot(Math.max(0, cx * CHUNK - x, x - (cx + 1) * CHUNK), Math.max(0, cz * CHUNK - z, z - (cz + 1) * CHUNK)));
        }
      }
      return ready;
    },
  };
}
