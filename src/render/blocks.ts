import { BufferGeometry, type DataArrayTexture, Float32BufferAttribute, Group, type Material, Mesh, MeshLambertMaterial, type MeshLambertMaterialParameters, type Texture } from 'three';
import { BLOCK } from '../world/blocks';
import { CHUNK, HEIGHT } from '../world/generate';
import { isPlant, SOLID } from '../world/materials';
import type { World } from '../world/world';
import { fadeIntoSky } from './sky';
import { LAYER, type Picture, pictureStack, singlePicture } from './textures';

interface Look { side: Picture; top: Picture; bottom: Picture }
const same = (picture: Picture): Look => ({ side: picture, top: picture, bottom: picture });
const turf = (top: Picture, side: Picture): Look => ({ side, top, bottom: 'dirt' });
const log = (bark: Picture, rings: Picture): Look => ({ side: bark, top: rings, bottom: rings });

/** How each block looks from the side, from above and from below. */
const LOOKS: Record<Exclude<keyof typeof BLOCK, 'air'>, Look> = {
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
  tallGrass: same('tallGrass'), flowers: same('flowers'), blueFlowers: same('blueFlowers'), reeds: same('reeds'), dryTuft: same('dryTuft'),
  scrub: same('scrub'), winterGrass: same('winterGrass'), fern: same('fern'), mushrooms: same('mushrooms'),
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
const at = (x: number, y: number, z: number) => ((y + 1) * WIDE + z + 1) * WIDE + x + 1;
const STEP = { x: 1, y: WIDE * WIDE, z: WIDE } as const;

/** The three blocks that can darken each corner of each side: two beside it and one diagonal. As steps in `nearby`. */
const SHADERS = SIDES.map(({ to, corners }) => corners.map((corner) => {
  const front = to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z;
  const ways = ([STEP.x, STEP.y, STEP.z] as const).flatMap((step, axis) => (to[axis] ? [] : [(corner[axis]! * 2 - 1) * step]));
  return [front + ways[0]!, front + ways[1]!, front + ways[0]! + ways[1]!] as const;
}));
/** How light a corner is, by how many blocks crowd it. Gives steps and walls a soft edge. */
const CROWDED = [1, 0.86, 0.72, 0.58] as const;

/** Triangles being gathered. `look` is where on the picture, which picture, and how light. */
class Shape {
  private position: number[] = [];
  private normal: number[] = [];
  private look: number[] = [];
  private index: number[] = [];
  /** Adds a corner, and returns its number. */
  corner(x: number, y: number, z: number, n: readonly [number, number, number], u: number, v: number, layer: number, light: number): number {
    this.position.push(x, y, z);
    this.normal.push(n[0], n[1], n[2]);
    this.look.push(u, v, layer, light);
    return this.position.length / 3 - 1;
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
    shape.setIndex(this.index);
    return shape;
  }
}

const UP = [0, 1, 0] as const;
/** The top of still water sits a little below the banks. */
export const WATER_TOP = 0.875;

export type ChunkShapes = Record<'solid' | 'plants' | 'water', BufferGeometry | null>;

/** Everything there is to see in one chunk. Sides that touch another solid block are left out, because nobody can see them. */
export function chunkShapes(world: World, cx: number, cz: number): ChunkShapes {
  const highest = copyNearby(world, cx, cz);
  const solid = new Shape();
  const plants = new Shape();
  const water = new Shape();

  for (let y = 0; y <= highest; y++) {
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const here = at(x, y, z);
        const block = nearby[here]!;
        if (block === BLOCK.air) continue;
        if (block === BLOCK.water) addWater(water, x, y, z, here);
        else if (isPlant(block)) addPlant(plants, x, y, z, LAYERS[block * 3]!);
        else addSides(solid, x, y, z, here, block);
      }
    }
  }
  return { solid: solid.finish(), plants: plants.finish(), water: water.finish() };
}

/** Fills `nearby`, and returns the height of the highest block in the middle chunk. */
function copyNearby(world: World, cx: number, cz: number): number {
  // Below the world counts as solid, so its underside is never drawn. Above it is air.
  nearby.fill(BLOCK.rock, 0, WIDE * WIDE);
  nearby.fill(BLOCK.air, WIDE * WIDE * (HEIGHT + 1));
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cells = world.chunk(cx + dx, cz + dz);
      const [x0, x1] = dx < 0 ? [CHUNK - 1, CHUNK - 1] : dx > 0 ? [0, 0] : [0, CHUNK - 1];
      const [z0, z1] = dz < 0 ? [CHUNK - 1, CHUNK - 1] : dz > 0 ? [0, 0] : [0, CHUNK - 1];
      for (let y = 0; y < HEIGHT; y++) {
        for (let z = z0; z <= z1; z++) {
          const row = (y << 8) | (z << 4);
          const to = at(dx * CHUNK, y, dz * CHUNK + z);
          for (let x = x0; x <= x1; x++) nearby[to + x] = cells[row | x]!;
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
function addSides(shape: Shape, x: number, y: number, z: number, here: number, block: number): void {
  for (let side = 0; side < 6; side++) {
    const { to, corners } = SIDES[side]!;
    if (SOLID[nearby[here + to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z]!]) continue;
    const layer = LAYERS[block * 3 + (to[1] > 0 ? 1 : to[1] < 0 ? 2 : 0)]!;
    let first = 0;
    for (let i = 0; i < 4; i++) {
      const [one, two, diagonal] = SHADERS[side]![i]!;
      const a = SOLID[nearby[here + one]!]!;
      const b = SOLID[nearby[here + two]!]!;
      light[i] = CROWDED[a && b ? 3 : a + b + SOLID[nearby[here + diagonal]!]!]!;
      const [x1, y1, z1] = corners[i]!;
      const number = shape.corner(x + x1, y + y1, z + z1, to, CORNER_UV[i]![0], CORNER_UV[i]![1], layer, light[i]!);
      if (i === 0) first = number;
    }
    // Split along the lighter diagonal, so the shading looks the same whichever way a corner faces.
    if (light[0]! + light[2]! >= light[1]! + light[3]!) shape.join(first, first + 1, first + 2, first + 3);
    else shape.join(first + 1, first + 2, first + 3, first);
  }
}

function addWater(shape: Shape, x: number, y: number, z: number, here: number): void {
  const top = nearby[here + STEP.y] === BLOCK.water ? 1 : WATER_TOP;
  for (const { to, corners } of SIDES) {
    const next = nearby[here + to[0] * STEP.x + to[1] * STEP.y + to[2] * STEP.z]!;
    if (next === BLOCK.water || (SOLID[next] && to[1] <= 0)) continue;
    const [a, b, c, d] = corners.map(([x1, y1, z1], i) =>
      shape.corner(x + x1, y + y1 * top, z + z1, to, CORNER_UV[i]![0], CORNER_UV[i]![1], LAYER.water, 1)) as [number, number, number, number];
    shape.join(a, b, c, d);
    // The other way round as well, to be seen from under the water.
    shape.join(d, c, b, a);
  }
}

/** Two upright pictures that cross in the middle. */
function addPlant(shape: Shape, x: number, y: number, z: number, layer: number): void {
  for (const [x0, z0, x1, z1] of [[0.1, 0.1, 0.9, 0.9], [0.1, 0.9, 0.9, 0.1]] as const) {
    const a = shape.corner(x + x0, y, z + z0, UP, 0, 0, layer, 0.8);
    const b = shape.corner(x + x1, y, z + z1, UP, 1, 0, layer, 0.8);
    const c = shape.corner(x + x1, y + 1, z + z1, UP, 1, 1, layer, 1);
    const d = shape.corner(x + x0, y + 1, z + z0, UP, 0, 1, layer, 1);
    shape.join(a, b, c, d);
    shape.join(d, c, b, a);
  }
}

/** The materials for the three shapes in a chunk. They all draw from one stack of pictures, which can be swapped for another. */
export function blockMaterials(pictures: { value: DataArrayTexture }): Record<keyof ChunkShapes, Material> {
  const create = (options: MeshLambertMaterialParameters) => {
    const material = new MeshLambertMaterial(options);
    material.onBeforeCompile = (shader) => {
      const swap = (code: string, from: string, to: string) => {
        if (!code.includes(from)) throw new Error(`Three.js no longer has ${from}: check blockMaterials`);
        return code.replace(from, `${from}\n${to}`);
      };
      shader.uniforms.pictures = pictures;
      shader.vertexShader = `attribute vec4 look;\nvarying vec4 vLook;\n${swap(shader.vertexShader, '#include <uv_vertex>', 'vLook = look;')}`;
      shader.fragmentShader = `uniform sampler2DArray pictures;\nvarying vec4 vLook;\n${swap(shader.fragmentShader, '#include <map_fragment>',
        'diffuseColor *= texture(pictures, vec3(vLook.xy, floor(vLook.z + 0.5)));\ndiffuseColor.rgb *= vLook.w;')}`;
    };
    return fadeIntoSky(material);
  };
  return {
    solid: create({}),
    plants: create({ alphaTest: 0.5 }),
    water: create({ transparent: true, opacity: 0.74, depthWrite: false }),
  };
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

/** Which TNT to show: see `calm` below. */
export type Calm = 'usual' | 'chain' | 'reduced';
/** What TNT's pictures are swapped for. */
const DULL = { chain: 'tntDull', reduced: 'tntCalm' } as const;

export interface LandView {
  readonly group: Group;
  /** The materials of one falling block, in the order Three.js uses for the sides of a box. */
  faces(block: number): MeshLambertMaterial[];
  /** Draws up to `most` missing chunks around this place, nearest first, and drops the ones left behind. */
  follow(x: number, z: number, most: number): void;
  /** Call after a block changes. It's redrawn at the next follow(). */
  changed(x: number, z: number): void;
  /** Duller TNT: a little while a chain of it goes off, and more with effects reduced. */
  calm(how: Calm): void;
}

/** Draws the chunks around the player. */
export function createLandView(world: World, distance: number): LandView {
  const group = new Group();
  const pictures = { value: pictureStack() };
  const dull = (name: Picture) => pictureStack({ tntSide: name, tntTop: name });
  const stacks = { usual: pictures.value, chain: dull(DULL.chain), reduced: dull(DULL.reduced) };
  const materials = blockMaterials(pictures);
  /** For blocks drawn on their own, made when they're first needed. */
  const singles = new Map<Picture, MeshLambertMaterial>();
  /** Falling TNT's pictures, for each way of showing it. */
  const fallingTnt = new Map<MeshLambertMaterial, Record<Calm, Texture>>();
  const wanted = nearbyChunks(distance);
  const drawn = new Map<string, { cx: number; cz: number; meshes: Mesh[] }>();
  const stale = new Set<string>();

  function add(cx: number, cz: number): void {
    const shapes = chunkShapes(world, cx, cz);
    const meshes = (['solid', 'plants', 'water'] as const).flatMap((kind) => {
      const shape = shapes[kind];
      if (!shape) return [];
      const mesh = new Mesh(shape, materials[kind]);
      mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
      mesh.receiveShadow = true;
      mesh.castShadow = kind === 'solid';
      return [mesh];
    });
    if (meshes.length) group.add(...meshes);
    drawn.set(`${cx},${cz}`, { cx, cz, meshes });
  }

  function drop(key: string): void {
    const { meshes } = drawn.get(key)!;
    for (const mesh of meshes) mesh.geometry.dispose();
    group.remove(...meshes);
    drawn.delete(key);
  }

  return {
    group,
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
      // A block on the edge of a chunk also changes the sides and shading of its neighbours, corners included.
      for (let nx = x - 1; nx <= x + 1; nx++) {
        for (let nz = z - 1; nz <= z + 1; nz++) stale.add(`${Math.floor(nx / CHUNK)},${Math.floor(nz / CHUNK)}`);
      }
    },
    calm(how) {
      pictures.value = stacks[how];
      for (const [material, looks] of fallingTnt) material.map = looks[how];
    },
    follow(x, z, most) {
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
      let left = most;
      for (const { dx, dz } of wanted) {
        if (left === 0) return;
        const cx = px + dx;
        const cz = pz + dz;
        // The sea carries on past the edge of the world, so there's no edge to see.
        if (drawn.has(`${cx},${cz}`)) continue;
        add(cx, cz);
        left--;
      }
    },
  };
}
