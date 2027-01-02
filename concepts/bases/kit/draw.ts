// Turns a build into something Three.js can draw.
import { BufferGeometry, Float32BufferAttribute, type Material, MeshLambertMaterial, type MeshLambertMaterialParameters, Uint32BufferAttribute, Vector3 } from 'three';
import { type Build, Build as B, chance, type Kind, type Shape } from '../../../src/world/kit/grid';
import { facesOf, glowOf, isCutOut, pictureStack } from '../../../src/render/kit-pictures';
import { type Box, boxesAt, isFull } from '../../../src/world/kit/shapes';

export interface Drawn { solid: BufferGeometry; cutOut: BufferGeometry | null; water: BufferGeometry | null; lamps: Vector3[] }

const SIDES = [
  { n: [1, 0, 0], axis: 0, end: 3, u: 2, v: 1 }, { n: [-1, 0, 0], axis: 0, end: 0, u: 2, v: 1 },
  { n: [0, 1, 0], axis: 1, end: 4, u: 0, v: 2 }, { n: [0, -1, 0], axis: 1, end: 1, u: 0, v: 2 },
  { n: [0, 0, 1], axis: 2, end: 5, u: 0, v: 1 }, { n: [0, 0, -1], axis: 2, end: 2, u: 0, v: 1 },
] as const;
/** Shapes too thin to darken what's next to them. */
const THIN = new Set<Shape>(['plant', 'cloth', 'flag', 'lamp', 'hanging', 'torch', 'sconce', 'branch', 'sail', 'pole', 'finial', 'ladder', 'layer', 'candle', 'rug', 'armour', 'arms', 'pot', 'stool', 'chair']);
const WARM_REACH = 8;

/** Some shapes are made of two materials. */
function partOf(kind: Kind, box: number): string {
  if (kind.shape === 'lamp' || kind.shape === 'hanging') return box === 0 ? 'glow' : 'iron';
  if (kind.shape === 'torch') return box === 0 ? 'oakBeam' : 'flame';
  if (kind.shape === 'candle') return box === 0 ? 'cream' : 'flame';
  if (kind.shape === 'branch') return box < 2 ? 'iron' : box === 2 ? 'cream' : 'flame';
  if (kind.shape === 'sconce') return box < 2 ? 'iron' : 'glow';
  if (kind.shape === 'cauldron') return box < 2 ? 'embersDark' : 'iron';
  if ((kind.shape === 'bedHead' || kind.shape === 'bedFoot') && box >= (kind.shape === 'bedHead' ? 3 : 2)) return partOf(kind, 0);
  if (kind.shape === 'arms') return box === 0 ? kind.block : box === 3 ? 'red' : 'iron';
  if (kind.shape === 'shelf') return box < 6 ? kind.block : 'books';
  if (kind.shape === 'desk') return box < 3 ? kind.block : 'map';
  if (kind.shape === 'armour') return box < 2 ? kind.block : 'iron';
  if (kind.shape === 'bedHead' && box === 2) return 'cream';
  if (kind.shape === 'throne') return box === 1 ? 'red' : kind.block;
  if (kind.shape === 'chest') return box === 0 ? kind.block : 'iron';
  if (kind.shape === 'pot') return 'embersDark';
  const split = kind.block.indexOf('+');
  return split < 0 ? kind.block : box === 0 ? kind.block.slice(0, split) : kind.block.slice(split + 1);
}

class Mesh {
  position: number[] = []; normal: number[] = []; look: number[] = []; light: number[] = []; index: number[] = [];
  finish(): BufferGeometry | null {
    if (!this.index.length) return null;
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    shape.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    shape.setAttribute('look', new Float32BufferAttribute(this.look, 3));
    shape.setAttribute('light', new Float32BufferAttribute(this.light, 3));
    shape.setIndex(new Uint32BufferAttribute(this.index, 1));
    return shape;
  }
}

export function draw(build: Build): Drawn {
  const { low, high } = build.bounds();
  const [wx, wy, wz] = [high[0] - low[0] + 3, high[1] - low[1] + 3, high[2] - low[2] + 3];
  const grid = new Uint16Array(wx * wy * wz);
  const kinds: (Kind | undefined)[] = [undefined];
  const numbers = new Map<string, number>();
  const at = (x: number, y: number, z: number) => ((y - low[1] + 1) * wz + (z - low[2] + 1)) * wx + (x - low[0] + 1);
  const inside = (x: number, y: number, z: number) => x >= low[0] - 1 && x <= high[0] + 1 && y >= low[1] - 1 && y <= high[1] + 1 && z >= low[2] - 1 && z <= high[2] + 1;
  const lamps: Vector3[] = [];
  const warmAt = new Map<string, Vector3[]>();
  for (const [key, kind] of build.cells) {
    const [x, y, z] = B.place(key);
    const name = `${kind.block}|${kind.shape}|${kind.way}`;
    let number = numbers.get(name);
    if (number === undefined) { number = kinds.length; numbers.set(name, number); kinds.push(kind); }
    grid[at(x, y, z)] = number;
    if (['lamp', 'hanging', 'torch', 'candle', 'sconce', 'branch'].includes(kind.shape) || kind.block === 'embers' || kind.block === 'flame') {
      const lamp = new Vector3(x + 0.5, y + (kind.shape === 'torch' ? 0.75 : kind.shape === 'sconce' || kind.shape === 'branch' ? 0.65 : 0.45), z + 0.5);
      lamps.push(lamp);
      const cell = [x, y, z].map((v) => Math.floor(v / WARM_REACH)).join();
      (warmAt.get(cell) ?? warmAt.set(cell, []).get(cell)!).push(lamp);
    }
  }
  const look = { get: (x: number, y: number, z: number) => (inside(x, y, z) ? kinds[grid[at(x, y, z)]!] : undefined) };
  const boxes = new Map<number, Box[]>();
  const boxesOf = (x: number, y: number, z: number, kind: Kind): Box[] => {
    if (kind.shape === 'cube') return CUBE;
    const key = at(x, y, z);
    let found = boxes.get(key);
    if (!found) boxes.set(key, (found = boxesAt(look, x, y, z, kind)));
    return found;
  };
  const CUBE: Box[] = [[0, 0, 0, 16, 16, 16]];

  /** True if this point is inside something that blocks light. */
  const filled = (px: number, py: number, pz: number): boolean => {
    const [x, y, z] = [Math.floor(px), Math.floor(py), Math.floor(pz)];
    const kind = look.get(x, y, z);
    if (!kind || THIN.has(kind.shape) || kind.block === 'water') return false;
    if (isFull(kind) && kind.shape !== 'path') return true;
    const [a, b, c] = [(px - x) * 16, (py - y) * 16, (pz - z) * 16];
    return boxesOf(x, y, z, kind).some((q) => a > q[0] && a < q[3] && b > q[1] && b < q[4] && c > q[2] && c < q[5]);
  };
  const warmth = (px: number, py: number, pz: number, n: readonly number[]): number => {
    if (!lamps.length) return 0;
    let sum = 0;
    const [cx, cy, cz] = [px, py, pz].map((v) => Math.floor(v / WARM_REACH)) as [number, number, number];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      for (const lamp of warmAt.get(`${cx + i},${cy + j},${cz + k}`) ?? []) {
        const [dx, dy, dz] = [lamp.x - px, lamp.y - py, lamp.z - pz];
        const far = Math.hypot(dx, dy, dz);
        if (far > WARM_REACH) continue;
        const facing = far < 0.6 ? 1 : (dx * n[0]! + dy * n[1]! + dz * n[2]!) / far;
        sum += Math.max(0, 0.15 + facing * 0.85) * (1 - far / WARM_REACH) ** 2 * 1.5;
      }
    }
    return Math.min(1.6, sum);
  };

  const [solid, cutOut, water] = [new Mesh(), new Mesh(), new Mesh()];
  for (const [key, kind] of build.cells) {
    const [x, y, z] = B.place(key);
    if (kind.shape === 'plant') { plant(cutOut, x, y, z, kind); continue; }
    const into = kind.block === 'water' ? water : isCutOut(kind.block) ? cutOut : solid;
    const list = boxesOf(x, y, z, kind);
    const tone = 0.95 + chance(x, y, z, 5) * 0.1;
    const lying = kind.shape === 'lying' || kind.shape === 'beam' || kind.shape === 'rod' ? kind.way % 2 : -1;
    list.forEach((box, number) => {
      const block = partOf(kind, number);
      const faces = facesOf(block);
      const glow = glowOf(block);
      SIDES.forEach((side, s) => {
        const { n, axis, end, u, v } = side;
        const level = box[end]!;
        const outward = n[axis]!;
        // Leave out what's pressed against a neighbour, or hidden inside another box of the same block.
        if (level === 0 || level === 16) {
          if ((level === 16) === outward > 0) {
            const [ax, ay, az] = [x + n[0], y + n[1], z + n[2]];
            const next = look.get(ax, ay, az);
            if (next && (next.block === 'water') === (kind.block === 'water') && !isCutOut(next.block) && next.shape !== 'plant') {
              const touch = 16 - level;
              if (boxesOf(ax, ay, az, next).some((q) => q[axis + (touch === 16 ? 3 : 0)] === touch && q[u]! <= box[u]! && q[u + 3]! >= box[u + 3]! && q[v]! <= box[v]! && q[v + 3]! >= box[v + 3]!)) return;
            } else if (kind.block === 'water' && next) return;
          }
        }
        if (kind.block === 'water' && s !== 2) return;
        if (list.some((q, i) => i !== number && (outward > 0 ? q[axis]! <= level && q[axis + 3]! > level : q[axis]! < level && q[axis + 3]! >= level)
          && q[u]! <= box[u]! && q[u + 3]! >= box[u + 3]! && q[v]! <= box[v]! && q[v + 3]! >= box[v + 3]!)) return;

        // The cut ends of logs show on whichever way they lie.
        const ends = lying === 0 ? axis === 2 : lying === 1 ? axis === 0 : axis === 1;
        const picture = lying >= 0 ? faces[ends ? 1 : 0] : faces[axis !== 1 ? 0 : n[1] > 0 ? 1 : 2];
        const swap = lying === 0 ? axis === 0 : lying === 1 ? axis !== 0 : false;
        const first = into.position.length / 3;
        const shades: number[] = [];
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          const p = [0, 0, 0];
          p[axis] = level / 16;
          p[u] = box[u + (i ? 3 : 0)]! / 16;
          p[v] = box[v + (j ? 3 : 0)]! / 16;
          let light = 1;
          if (!glow && kind.block !== 'water') {
            const out = [0, 0, 0];
            const [su, sv] = [i ? 1 : -1, j ? 1 : -1];
            const probe = (au: number, av: number, far: number) => {
              out[axis] = outward * far; out[u] = su * au; out[v] = sv * av;
              return filled(x + p[0]! + out[0]!, y + p[1]! + out[1]!, z + p[2]! + out[2]!) ? 1 : 0;
            };
            const near = probe(0.12, -0.12, 0.12) + probe(-0.12, 0.12, 0.12);
            const both = probe(0.12, 0.12, 0.12);
            const wide = probe(0.6, -0.1, 0.6) + probe(-0.1, 0.6, 0.6) + probe(0.6, 0.6, 0.6);
            light = (near === 2 ? 0.52 : 1 - near * 0.2 - both * 0.14) * (1 - wide * 0.05);
          }
          shades.push(light);
          const lightOut = light * tone;
          into.position.push(x + p[0]!, y + p[1]! - (kind.block === 'water' ? 0.14 : 0), z + p[2]!);
          into.normal.push(n[0], n[1], n[2]);
          let [pu, pv] = axis === 0 ? [outward > 0 ? 1 - p[2]! : p[2]!, p[1]!] : axis === 1 ? [p[0]!, outward > 0 ? 1 - p[2]! : p[2]!] : [outward > 0 ? p[0]! : 1 - p[0]!, p[1]!];
          if (swap) [pu, pv] = [pv, pu];
          into.look.push(pu, pv, picture);
          into.light.push(lightOut, glow, glow ? 0 : warmth(x + p[0]!, y + p[1]!, z + p[2]!, n));
        }
        // Corners go round one way or the other, depending on the side, so they always face out.
        const flip = (axis === 1 ? outward > 0 : axis === 0 ? outward > 0 : outward < 0);
        const [a, b, c, d] = flip ? [first, first + 3, first + 2, first + 1] : [first, first + 1, first + 2, first + 3];
        if (shades[0]! + shades[2]! >= shades[1]! + shades[3]!) into.index.push(a, b, c, a, c, d);
        else into.index.push(b, c, d, b, d, a);
      });
    });
  }

  function plant(into: Mesh, x: number, y: number, z: number, kind: Kind): void {
    const picture = facesOf(kind.block)[0];
    let [ox, oz] = [(chance(x, 1, z) - 0.5) * 0.3, (chance(x, 2, z) - 0.5) * 0.3];
    // Flowers grow in the middle of their box, wherever that is.
    const under = look.get(x, y - 1, z);
    if (under?.shape === 'box') { const [b] = boxesOf(x, y - 1, z, under); [ox, oz] = [(b![0] + b![3]) / 32 - 0.5, (b![2] + b![5]) / 32 - 0.5]; }
    const warm = warmth(x + 0.5, y + 0.3, z + 0.5, [0, 1, 0]);
    for (const [x0, z0, x1, z1] of [[0.08, 0.08, 0.92, 0.92], [0.08, 0.92, 0.92, 0.08]] as const) {
      for (const back of [false, true]) {
        const first = into.position.length / 3;
        for (const [px, py, pz, pu] of [[x0, 0, z0, 0], [x1, 0, z1, 1], [x1, 1, z1, 1], [x0, 1, z0, 0]] as const) {
          into.position.push(x + px + ox, y + py, z + pz + oz);
          into.normal.push(0, 1, 0);
          into.look.push(pu, py, picture);
          into.light.push(py ? 1.25 : 0.95, 0, warm);
        }
        into.index.push(...(back ? [first, first + 2, first + 1, first, first + 3, first + 2] : [first, first + 1, first + 2, first, first + 2, first + 3]));
      }
    }
  }
  return { solid: solid.finish()!, cutOut: cutOut.finish(), water: water.finish(), lamps };
}

/** Draws with the picture stack, and adds lamplight and glowing windows. */
export function materials(): Record<'solid' | 'cutOut' | 'water', Material> & { lampLight: { value: number } } {
  const pictures = pictureStack();
  const lampLight = { value: 1 };
  const create = (options: MeshLambertMaterialParameters) => {
    const material = new MeshLambertMaterial(options);
    material.onBeforeCompile = (shader) => {
      const after = (code: string, from: string, to: string) => {
        if (!code.includes(from)) throw new Error(`Three.js no longer has ${from}`);
        return code.replace(from, `${from}\n${to}`);
      };
      shader.uniforms.pictures = { value: pictures };
      shader.uniforms.lampLight = lampLight;
      shader.vertexShader = `attribute vec3 look;\nattribute vec3 light;\nvarying vec3 vLook;\nvarying vec3 vLight;\n${after(shader.vertexShader, '#include <uv_vertex>', 'vLook = look; vLight = light;')}`;
      shader.fragmentShader = `uniform sampler2DArray pictures;\nuniform float lampLight;\nvarying vec3 vLook;\nvarying vec3 vLight;\n${after(
        after(shader.fragmentShader, '#include <map_fragment>', 'vec4 dot1 = texture(pictures, vec3(vLook.xy, floor(vLook.z + 0.5)));\ndiffuseColor *= dot1;\ndiffuseColor.rgb *= vLight.x;'),
        '#include <emissivemap_fragment>', 'totalEmissiveRadiance += dot1.rgb * (vLight.y * (0.55 + 0.6 * lampLight) + vLight.z * vec3(1.0, 0.56, 0.22) * lampLight * 0.8);')}`;
    };
    return material;
  };
  return { solid: create({}), cutOut: create({ alphaTest: 0.3 }), water: create({ transparent: true, opacity: 0.82, depthWrite: false }), lampLight };
}
