import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  type MeshLambertMaterial, MeshLambertMaterial as Lambert, NormalBlending, Points, Quaternion, type Scene, ShaderMaterial, Vector3,
} from 'three';
import type { Struck } from '../players/build';
import type { Blast } from '../players/tnt';
import { BLOCK } from '../world/blocks';
import { MATERIAL } from '../world/materials';
import type { Collapses, Happenings } from '../world/falling';
import { SHAPE, shapeOf } from '../world/shapes';
import type { IsSolid } from '../world/solid';
import { FILLED_AT, fallingShade, fillWindows, joinColumns, type Windows } from './columns';
import type { Effects } from './effects';
import { fadeIntoSky } from './sky';
import { roundOff } from './soften';
import { crackTexture } from './textures';
import { clearOfLeaves } from './wind';

/** The most of each drawn at once, so that a huge collapse stays smooth. */
const MOST = { pieces: 6000, shaped: 1500, cracks: 4000, rubble: 1600, dust: 900 };
/** How long rubble lies around, in seconds. */
const RUBBLE_STAYS = 12;
/** What rubble from a chain of TNT is darkened towards. */
const SCORCHED = new Color('#5c5044');
/** Glass, fences and bars break up as soon as they fall, so they and the sky behind them never stream past like a strobe light. */
const FLIMSY = new Set<number>([SHAPE.fence, SHAPE.pane, SHAPE.bars]);
const shatters = (block: number, form = 0) => !!MATERIAL[block]?.clear || FLIMSY.has(shapeOf(form));
const SHARDS = new Color('#9db3bb');
/** What falling blocks look like with effects reduced, in daylight. */
const PLAIN = '#857f72';
/** At most one block in this many, going down a wall, tumbles freely. */
const LOOSE_EVERY = 5;

/** Quarter turns, as a block can only be turned in right angles and still fit its place. */
const TURNS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Quaternion().setFromEuler(
  new Euler((i & 3) * Math.PI / 2, ((i * 3) & 3) * Math.PI / 2, (i >> 2) * Math.PI / 2),
));

/** `off` is a thin block it was chipped from, if any. The bit starts inside that block's space, so it can fall through it. */
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; spin: number; turn: number; age: number; colour: Color; off?: { x: number; y: number; z: number } }
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; age: number; life: number; colour: Color }

/** The six faces of a falling block, in the order of Three.js's box: right, left, top, bottom, front, back. */
export type FaceMaterials = (block: number) => MeshLambertMaterial[];
/** What a block of a form looks like by itself: see shapes.ts. */
export type FormShape = (form: number) => BufferGeometry;

/** The average colour of a block, for its dust and rubble. */
function averageColour(material: MeshLambertMaterial): Color {
  const canvas = material.map!.image as HTMLCanvasElement;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  const sum = [0, 0, 0];
  let dots = 0;
  for (let i = 0; i < data.length; i += 4) {
    // Plants are partly see-through, which would count as black.
    if (!data[i + 3]) continue;
    dots++;
    for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!;
  }
  const [r, g, b] = sum.map((v) => v / Math.max(1, dots) / 255) as [number, number, number];
  return new Color().setRGB(r, g, b, 'srgb');
}

/** Everything with rounded edges, for cracks to lie on. */
export interface Ground {
  /** True if this block is rounded. */
  has(x: number, y: number, z: number, form: number): boolean;
  /** The sides of some of its blocks that can be seen. */
  sides(cells: readonly { x: number; y: number; z: number }[]): BufferGeometry | null;
  /** Goes up whenever a block changes. */
  changes(): number;
}

/** Falling blocks, cracks, rubble and dust. It only shows what the rules in src/world/falling.ts decide. */
export function createCollapseView(scene: Scene, faces: FaceMaterials, formShape: FormShape, isSolid: IsSolid, isLeafy: (x: number, y: number, z: number) => boolean, brightAt: (x: number, y: number, z: number) => number, land: Ground, haze: { near: number; far: number }, effects: Effects) {
  const group = new Group();
  scene.add(group);
  const cube = new BoxGeometry(1, 1, 1);
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();
  const turned = new Quaternion();
  const axis = new Vector3();
  const shade = new Color();
  const random = (from: number, to: number) => from + Math.random() * (to - from);

  const shapes = new Map<number, BufferGeometry>();
  const shapeOf = (form = 0) => {
    if (!form) return cube;
    let shape = shapes.get(form);
    if (!shape) shapes.set(form, (shape = formShape(form)));
    return shape;
  };
  const instances = (material: Lambert | MeshBasicMaterial | MeshLambertMaterial[], most: number, shadows: boolean, form = 0) => {
    // Shaped blocks are the same picture all over.
    const mesh = new InstancedMesh(shapeOf(form), form && Array.isArray(material) ? material[0]! : material, most);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = shadows;
    group.add(mesh);
    return mesh;
  };

  /** One for each kind of block, and each form of it. */
  const falling = new Map<number, InstancedMesh>();
  // With effects reduced, falling blocks are all one flat shade and don't tip. Otherwise the lines on a tall wall, or its
  // light and dark sides, still stream past like a strobe light when it falls right beside you.
  const plain = instances(fadeIntoSky(new MeshBasicMaterial({ color: PLAIN })), MOST.pieces, false);
  const colours = new Map<number, Color>();
  const paleOf = ({ r, g, b }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const paleness = (block: number) => paleOf(colourOf(block));
  const colourOf = (block: number) => {
    let colour = colours.get(block);
    if (!colour) colours.set(block, (colour = MATERIAL[block]?.clear ? SHARDS : averageColour(faces(block)[0]!)));
    return colour;
  };

  const crackLook = (stage: number) => new MeshBasicMaterial({
    map: crackTexture(stage), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  /** Cracks in anything rounded are one shape for each stage, made again only when something about it changes. */
  const grounds = [1, 2, 3].map((stage) => {
    const look = crackLook(stage);
    look.onBeforeCompile = roundOff;
    look.polygonOffsetFactor = look.polygonOffsetUnits = -2;
    const mesh = new Mesh(new BufferGeometry(), fadeIntoSky(look));
    mesh.frustumCulled = mesh.visible = false;
    group.add(mesh);
    return { mesh, key: '', cells: [] as { x: number; y: number; z: number }[] };
  });
  const crackLooks = [1, 2, 3].map((stage) => fadeIntoSky(crackLook(stage)));
  const leafCracks = [1, 2, 3].map((stage) => fadeIntoSky(clearOfLeaves(crackLook(stage))));
  /** One for each stage of cracking, each form, and leaves. */
  const cracks = new Map<number, InstancedMesh>();

  const rubble = instances(fadeIntoSky(new Lambert()), MOST.rubble, true);
  const bits: Bit[] = [];
  const puffs: Puff[] = [];
  let windows: Windows = new Map();
  /** The most blocks that have been in the air at once since the last time there were none. */
  let most = 0;

  const cloud = new BufferGeometry();
  const spot = (size: number) => new BufferAttribute(new Float32Array(MOST.dust * size), size).setUsage(DynamicDrawUsage);
  const [position, colour, look] = [spot(3), spot(3), spot(2)];
  cloud.setAttribute('position', position).setAttribute('tint', colour).setAttribute('look', look);
  const dust = new Points(cloud, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: NormalBlending,
    uniforms: { tall: { value: 1 }, near: { value: haze.near }, far: { value: haze.far } },
    // look.x is the size in blocks, and look.y how solid it is.
    vertexShader: `
      attribute vec3 tint; attribute vec2 look; uniform float tall;
      varying vec3 vTint; varying float vSolid; varying float vFar;
      void main() {
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        vTint = tint; vSolid = look.y; vFar = length(seen.xyz);
        gl_PointSize = look.x * tall * projectionMatrix[1][1] * 0.5 / max(0.1, -seen.z);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      uniform float near; uniform float far;
      varying vec3 vTint; varying float vSolid; varying float vFar;
      void main() {
        float edge = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vTint, edge * vSolid * (1.0 - smoothstep(near, far, vFar)));
        #include <colorspace_fragment>
      }`,
  }));
  dust.frustumCulled = false;
  group.add(dust);

  function puff(x: number, y: number, z: number, block: number, size: number, push: number): Puff {
    if (puffs.length >= MOST.dust) puffs.shift();
    // Greyer than the block it came from. Not pale: blocks falling through pale dust flicker like a strobe light.
    const tint = colourOf(block).clone().lerp(new Color('#8f887d'), 0.6);
    const made = { x, y, z, vx: random(-push, push), vy: random(0.1, 0.9), vz: random(-push, push), size, age: 0, life: random(1.2, 3), colour: tint };
    puffs.push(made);
    return made;
  }

  function shatter(x: number, y: number, z: number, block: number, pieces: number, speed: number, small = shatters(block)): Bit[] {
    const made: Bit[] = [];
    // Rubble raining past you inside a tower flickers too. The dust and the plain columns still show the collapse.
    if (effects.reduced) return made;
    for (let i = 0; i < pieces; i++) {
      if (bits.length >= MOST.rubble) bits.shift();
      const bit = {
        x: x + random(0.15, 0.85), y: y + random(0.15, 0.8), z: z + random(0.15, 0.85),
        vx: random(-1, 1) * speed, vy: random(0.3, 1) * speed, vz: random(-1, 1) * speed,
        size: small ? random(0.06, 0.16) : random(0.14, 0.36), spin: random(-9, 9), turn: random(0, 6), age: 0, colour: colourOf(block).clone().multiplyScalar(random(0.8, 1.1)),
      };
      bits.push(bit);
      made.push(bit);
    }
    return made;
  }

  /** True if a bit can't go here. */
  const blocked = ({ off }: Bit, x: number, y: number, z: number) => isSolid(x, y, z) && !(off && off.x === x && off.y === y && off.z === z);

  return {
    /** Starts the effects for what has just happened. */
    show({ fell, landed, broken }: Happenings): void {
      // Fewer bits each when there's a lot going on.
      const share = Math.min(1, 120 / (landed.length + broken.length + 1));
      for (const { x, y, z, block, form, force } of landed) {
        if (shatters(block, form)) continue;
        const speed = Math.min(3.2, 1 + force * 0.085);
        // As dusty as the blocks it came from, when there's a lot coming down.
        const dusty = (colour: Color) => colour.multiplyScalar(fallingShade(paleOf(colour), FILLED_AT, most));
        for (const bit of shatter(x, y, z, block, Math.max(1, Math.round(5 * share)), speed)) dusty(bit.colour);
        if (Math.random() < share) dusty(puff(x + 0.5, y + 0.2, z + 0.5, block, random(1.4, 2.4) + Math.min(2, force / 20), 2.2).colour);
        // Hides the ground at the foot of a falling wall: rubble bouncing over white snow flickers.
        if (Math.random() < share) {
          const low = puff(x + 0.5 + random(-0.6, 0.6), y + 0.3, z + 0.5 + random(-0.6, 0.6), block, 2.6, 1);
          low.vy = random(0, 0.2);
          dusty(low.colour);
        }
      }
      for (const { x, y, z, block } of broken) {
        shatter(x, y, z, block, 6, 2.5);
        puff(x + 0.5, y + 0.5, z + 0.5, block, 2, 1);
      }
      for (const { x, y, z, block, form } of fell) {
        // Only a few shards, however big the wall: hundreds of specks falling against a bright sky flicker too.
        if (shatters(block, form)) { if (Math.random() < 40 / fell.length) shatter(x, y, z, block, 3, 1.2, true); }
        else if (Math.random() < Math.min(0.5, 60 / fell.length)) puff(x + 0.5, y + 0.5, z + 0.5, block, 1.3, 0.5);
      }
    },

    /** A little dust that trickles from the top of a block, as a hint. */
    trickle({ x, y, z, block }: { x: number; y: number; z: number; block: number }): void {
      for (let i = 0; i < 18; i++) {
        // All round the outside of the post. Inside it, they'd be hidden and in the dark.
        const [way, far] = [random(0, Math.PI * 2), random(0.72, 0.95)];
        const made = puff(x + 0.5 + Math.cos(way) * far, y + random(0.3, 0.95), z + 0.5 + Math.sin(way) * far, block, random(0.35, 0.7), 0.12);
        made.vy = -random(0.3, 1.1);
        // Paler than other dust, so it shows in the shade. There's too little of it to flicker.
        made.colour.lerp(new Color('#d8cdb8'), 0.6);
      }
    },

    /** A few chips from a block that someone hit, and more when it breaks. */
    chip({ cell, block, done, at }: Struck): void {
      const thin = Math.floor(at.x) === cell.x && Math.floor(at.y) === cell.y && Math.floor(at.z) === cell.z;
      for (const bit of shatter(at.x - 0.5, at.y - 0.5, at.z - 0.5, block, done < 1 ? 2 : 6, 1.6, true)) {
        for (const way of ['x', 'y', 'z'] as const) bit[way] = at[way] + (bit[way] - at[way]) * 0.35;
        if (thin) bit.off = cell;
        // Away from the middle of the block, so they don't pour down through it.
        for (const [way, speed] of [['x', 'vx'], ['z', 'vz']] as const) bit[speed] += (at[way] - cell[way] - 0.5) * 2.5;
      }
    },

    /** Throws what a blast destroyed outwards, with smoke. Less of both if it isn't `fresh`: see tnt.ts. */
    blast({ at, gone }: Blast, fresh: boolean): void {
      const share = Math.min(1, (fresh ? 90 : 8) / gone.length);
      for (const { x, y, z, block } of gone) {
        if (Math.random() > share) continue;
        const [dx, dy, dz] = [x - at.x, y - at.y, z - at.z];
        const by = random(5, 11) / (1 + Math.hypot(dx, dy, dz));
        for (const bit of shatter(x, y, z, block, 2, 3)) {
          bit.vx += dx * by;
          bit.vy += Math.abs(dy) * by + 2;
          bit.vz += dz * by;
          // Scorched, because pale sand or snow flying past dark smoke, over and over, flickers.
          if (!fresh) bit.colour.lerp(SCORCHED, 0.7);
        }
      }
      for (let i = 0; i < (fresh ? 26 : 8); i++) {
        puff(at.x + 0.5 + random(-1.5, 1.5), at.y + 0.5 + random(-0.5, 1.5), at.z + 0.5 + random(-1.5, 1.5), BLOCK.rock, random(1.8, 3.6), 5);
        const smoke = puffs.at(-1)!;
        smoke.vy = random(0.5, 3);
        smoke.colour.multiplyScalar(fresh ? random(0.35, 0.8) : random(0.7, 0.9));
      }
    },

    step(dt: number, collapses: Collapses): void {
      most = collapses.pieces.length ? Math.max(most, collapses.pieces.length) : 0;
      // A trickle of dust from under blocks that are about to go.
      const doomed = collapses.warnings;
      for (let i = 0; i < Math.min(3, doomed.length); i++) {
        if (Math.random() > 0.35) continue;
        const { x, y, z, block } = doomed[Math.floor(Math.random() * doomed.length)]!;
        puff(x + Math.random(), y, z + Math.random(), block, random(0.3, 0.7), 0.15);
        puffs.at(-1)!.vy = -random(0.8, 2);
      }
      // Ticked in the middle of a collapse.
      if (effects.reduced) bits.length = 0;
      for (const bit of bits) {
        bit.age += dt;
        if (bit.vy === 0 && bit.vx === 0) {
          // Lying still, unless what it's on has gone.
          if (!blocked(bit, Math.floor(bit.x), Math.floor(bit.y - bit.size / 2 - 0.02), Math.floor(bit.z))) bit.vy = -0.1;
          continue;
        }
        bit.vy -= 22 * dt;
        bit.turn += bit.spin * dt;
        for (const way of ['x', 'z'] as const) {
          const speed = way === 'x' ? 'vx' : 'vz';
          const old = bit[way];
          bit[way] += bit[speed] * dt;
          if (!blocked(bit, Math.floor(bit.x), Math.floor(bit.y), Math.floor(bit.z))) continue;
          bit[way] = old;
          bit[speed] *= -0.3;
        }
        bit.y += bit.vy * dt;
        const under = Math.floor(bit.y - bit.size / 2);
        if (bit.vy < 0 && blocked(bit, Math.floor(bit.x), under, Math.floor(bit.z))) {
          bit.y = under + 1 + bit.size / 2;
          if (bit.vy > -2.5) bit.vx = bit.vy = bit.vz = bit.spin = 0;
          else {
            bit.vy *= -0.32;
            bit.vx *= 0.55;
            bit.vz *= 0.55;
            bit.spin *= 0.5;
          }
        }
      }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i]!.age > RUBBLE_STAYS || bits[i]!.y < 0) bits.splice(i, 1);
      for (const p of puffs) {
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= 1 - 1.5 * dt;
        p.vz *= 1 - 1.5 * dt;
      }
      for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i]!.age > puffs[i]!.life) puffs.splice(i, 1);
    },

    /** `ahead` is how far we are towards the next step, in seconds. `tall` is the height of the picture in pixels, and `outdoors` how light it is outside, from 0 to 1. */
    draw(collapses: Collapses, dug: readonly Struck[], ahead: number, tall: number, outdoors: number): void {
      for (const mesh of [...falling.values(), ...cracks.values(), plain]) mesh.count = 0;
      (plain.material as MeshBasicMaterial).color.set(PLAIN).multiplyScalar(outdoors);
      if (effects.reduced) {
        for (const { x, z, bottom, top } of joinColumns(collapses.pieces, isSolid, ahead).slice(0, MOST.pieces)) {
          plain.setMatrixAt(plain.count++, matrix.makeScale(1, top - bottom, 1).setPosition(x + 0.5, (top + bottom) / 2, z + 0.5));
        }
      }
      const all = effects.reduced ? [] : collapses.pieces;
      const whole = all.filter(({ block, form }) => !shatters(block, form));
      const filled = fillWindows(whole, isSolid, windows, all.filter(({ block, form }) => shatters(block, form)));
      windows = filled.windows;
      const solid = whole.filter(({ form }) => !form);
      // The sky shows past slabs, stairs and posts, so each turns into a whole lump as it picks up speed, growing from inside.
      const shaped = whole.filter(({ form }) => form);
      const lumps = solid.length + filled.filling.length + shaped.length;
      [...solid, ...filled.filling, ...shaped, ...shaped.map((piece) => ({ ...piece, form: 0 }))].forEach(({ x, y, z, block, form = 0, speed, from }, i) => {
        const kind = block | (form << 8);
        const room = form ? MOST.shaped : MOST.pieces;
        let mesh = falling.get(kind);
        if (!mesh) falling.set(kind, (mesh = instances(faces(block), room, true, form)));
        if (mesh.count >= room) return;
        const now = y - speed * ahead;
        // Most of a wall comes down in one piece, hardly tipping, while loose blocks here and there tumble freely. If
        // they all tumbled, or several in a row going down, light and dark rows would stream past like a strobe light when
        // a big wall falls close by.
        const far = from - now;
        const roll = Math.sin(x * 12.9898 + z * 78.233 + from * 37.719);
        const chance = Math.abs(Math.sin(x * 91.17 + z * 47.53 + Math.floor(from / LOOSE_EVERY) * 13.71) * 43758.5453) % 1;
        const loose = i < solid.length && chance < 0.6 && Math.floor(from) % LOOSE_EVERY === Math.abs(x * 3 + z) % LOOSE_EVERY;
        const tilt = loose ? Math.min(1.4, far * 0.12) * (0.4 + Math.abs(roll)) : Math.min(0.12, far * 0.03) * roll;
        axis.set(roll, 0.2, Math.cos(x * 39.425 + z * 11.135 + from * 83.155)).normalize();
        turned.setFromAxisAngle(axis, tilt);
        // As light as whatever it's falling past.
        mesh.setColorAt(mesh.count, shade.setScalar(brightAt(x, Math.floor(now + 0.5), z) * fallingShade(paleness(block), speed, most, filled.filling[i - solid.length]?.storey)));
        mesh.setMatrixAt(mesh.count++, matrix.compose(at.set(x + 0.5, now + 0.5, z + 0.5), turned, scale.setScalar(i >= lumps ? Math.min(1, speed / FILLED_AT) : loose ? 0.98 : 1)));
      });
      const crack = (x: number, y: number, z: number, hurt: number, form = 0) => {
        const stage = Math.min(2, Math.floor(hurt * 3));
        if (land.has(x, y, z, form)) { grounds[stage]!.cells.push({ x, y, z }); return; }
        const leafy = isLeafy(x, y, z);
        const kind = stage | (Number(leafy) << 2) | (form << 3);
        let mesh = cracks.get(kind);
        if (!mesh) cracks.set(kind, (mesh = instances((leafy ? leafCracks : crackLooks)[stage]!, form ? MOST.shaped : MOST.cracks, false, form)));
        // Turned a different way on each block, so a cracked wall doesn't look like wallpaper.
        turned.copy(TURNS[form ? 0 : ((x * 7 + y * 13 + z * 5) ^ (y * x)) & 7]!);
        if (mesh.count < (form ? MOST.shaped : MOST.cracks)) mesh.setMatrixAt(mesh.count++, matrix.compose(at.set(x + 0.5, y + 0.5, z + 0.5), turned, scale.setScalar(1.002)));
      };
      // Blasts give no warning, so their cracks would only flicker for an instant.
      for (const { x, y, z, form, left, warning } of collapses.warnings) if (warning) crack(x, y, z, 1 - left / warning, form);
      const hitByHand = new Set<string>();
      for (const { cell: { x, y, z }, form, done } of dug) {
        hitByHand.add(`${x},${y},${z}`);
        crack(x, y, z, done, form);
      }
      for (const { x, y, z, form, hurt } of collapses.damaged()) if (!hitByHand.has(`${x},${y},${z}`)) crack(x, y, z, hurt, form);
      for (const ground of grounds) {
        const key = ground.cells.length ? `${land.changes()} ${ground.cells.map(({ x, y, z }) => `${x},${y},${z}`).join(' ')}` : '';
        if (key !== ground.key) {
          const sides = key ? land.sides(ground.cells) : null;
          ground.mesh.geometry.dispose();
          if (sides) ground.mesh.geometry = sides;
          ground.mesh.visible = sides !== null;
          ground.key = key;
        }
        ground.cells.length = 0;
      }

      rubble.count = bits.length;
      bits.forEach((bit, i) => {
        axis.set(0.6, 0.5, 0.62).normalize();
        turned.setFromAxisAngle(axis, bit.turn);
        // Shrinks away at the end.
        const size = bit.size * Math.min(1, (RUBBLE_STAYS - bit.age) / 1.5);
        rubble.setMatrixAt(i, matrix.compose(at.set(bit.x, bit.y, bit.z), turned, scale.setScalar(Math.max(0.001, size))));
        rubble.setColorAt(i, shade.copy(bit.colour).multiplyScalar(brightAt(Math.floor(bit.x), Math.floor(bit.y), Math.floor(bit.z))));
      });
      for (const mesh of [...falling.values(), rubble]) if (mesh.count && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      // Only send what's being drawn to the graphics card.
      for (const mesh of [...falling.values(), ...cracks.values(), rubble, plain]) if (mesh.count) mesh.instanceMatrix.needsUpdate = true;

      puffs.forEach((p, i) => {
        const old = p.age / p.life;
        position.setXYZ(i, p.x, p.y, p.z);
        // Dust isn't lit by the sun or moon like everything else, so it has to darken by itself at night.
        const lit = brightAt(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) * outdoors;
        colour.setXYZ(i, p.colour.r * lit, p.colour.g * lit, p.colour.b * lit);
        look.setXY(i, p.size * (0.6 + old * 1.6), (effects.reduced ? 0.25 : 0.55) * (1 - old) * Math.min(1, old * 10));
      });
      cloud.setDrawRange(0, puffs.length);
      position.needsUpdate = colour.needsUpdate = look.needsUpdate = true;
      dust.material.uniforms.tall!.value = tall;
      dust.material.uniforms.near!.value = haze.near;
      dust.material.uniforms.far!.value = haze.far;
    },
  };
}
