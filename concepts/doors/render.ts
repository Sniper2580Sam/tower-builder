// Draws a scene without a browser or a graphics card, so a cloud session can take its own pictures.
// It follows the light, shadows and colours of concepts/bases/kit/stage.ts, one dot at a time.
import { Color, Group, Matrix3, type Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import type { Shot } from '../../src/world/kit/grid';

/** What each corner holds: place, normal, where on the picture, daylight and lamplight. */
const STRIDE = 10;
/** Triangles to draw. `picture` is a layer of the picture stack, or -1 for a plain colour. */
export class Soup {
  corners: number[] = [];
  picture: number[] = [];
  glow: number[] = [];
  tint: number[] = [];
  lamps: Vector3[] = [];
  triangle(a: readonly number[], b: readonly number[], c: readonly number[], picture: number, glow = 0, tint: readonly [number, number, number] = [1, 1, 1]): void {
    for (const p of [a, b, c]) for (let i = 0; i < STRIDE; i++) this.corners.push(p[i]!);
    this.picture.push(picture); this.glow.push(glow); this.tint.push(...tint);
  }
  /** Adds people and anything else made of plain coloured meshes. */
  addGroup(group: Group): void {
    group.updateMatrixWorld(true);
    group.traverse((thing) => {
      const mesh = thing as Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const shape = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
      const [place, normal] = [shape.getAttribute('position')!, shape.getAttribute('normal')!];
      const turned = new Matrix3().getNormalMatrix(mesh.matrixWorld);
      const colours = shape.getAttribute('color');
      const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as MeshStandardMaterial[];
      const [p, n] = [new Vector3(), new Vector3()];
      for (let i = 0; i < place.count; i += 3) {
        const material = materials[shape.groups.find((g) => i >= g.start && i < g.start + g.count)?.materialIndex ?? 0] ?? materials[0]!;
        const c = material.color ?? new Color(1, 1, 1);
        const corners = [0, 1, 2].map((k) => {
          p.fromBufferAttribute(place, i + k).applyMatrix4(mesh.matrixWorld);
          n.fromBufferAttribute(normal, i + k).applyMatrix3(turned).normalize();
          return [p.x, p.y, p.z, n.x, n.y, n.z, 0, 0, 1, 0];
        }) as [number[], number[], number[]];
        const own = colours ? [colours.getX(i), colours.getY(i), colours.getZ(i)] : [1, 1, 1];
        this.triangle(...corners, -1, 0, [c.r * own[0]!, c.g * own[1]!, c.b * own[2]!]);
      }
    });
  }
}

export interface Pictures { data: Uint8Array; size: number; layers: number }
interface Level { size: number; data: Float32Array }
const toLight = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** The pictures at full size and each half of it, in linear light. */
export function shrink({ data, size, layers }: Pictures): Level[] {
  const first = new Float32Array(size * size * 4 * layers);
  for (let i = 0; i < first.length; i++) first[i] = i % 4 === 3 ? data[i]! / 255 : toLight(data[i]! / 255);
  const levels: Level[] = [{ size, data: first }];
  for (let s = size / 2; s >= 1; s /= 2) {
    const from = levels.at(-1)!;
    const next = new Float32Array(s * s * 4 * layers);
    for (let l = 0; l < layers; l++) for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let c = 0; c < 4; c++) {
      const at = (i: number, j: number) => from.data[((l * from.size + y * 2 + j) * from.size + x * 2 + i) * 4 + c]!;
      next[((l * s + y) * s + x) * 4 + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
    }
    levels.push({ size: s, data: next });
  }
  return levels;
}

export interface Light { top: string; low: string; sun: string; strength: number; above: string; below: string; fill: number; lamp: number; height: number; way: number; fog: string; far?: number }
export const DAY: Light = { top: '#4f8fd0', low: '#cfe2ee', sun: '#ffe9c4', strength: 3.3, above: '#cfe3ff', below: '#9a8f72', fill: 1.75, lamp: 0.55, height: 0.52, way: 0.62, fog: '#cfe0ea' };

const SHADOW = 3072;
/** Draws the scene and returns red, green and blue for each dot, from the top left. */
export function render(soup: Soup, levels: Level[], { at, turn, up, far, wide = 38 }: Shot, width: number, height: number, light: Light = DAY, fine = 2): Uint8Array {
  const [W, H] = [width * fine, height * fine];
  const rad = Math.PI / 180;
  const eye = new Vector3(at[0] + Math.sin(turn * rad) * Math.cos(up * rad) * far, at[1] + Math.sin(up * rad) * far, at[2] + Math.cos(turn * rad) * Math.cos(up * rad) * far);
  const ahead = new Vector3(...at).sub(eye).normalize();
  const right = new Vector3().crossVectors(ahead, new Vector3(0, 1, 0)).normalize();
  const over = new Vector3().crossVectors(right, ahead);
  const zoom = H / 2 / Math.tan((wide * rad) / 2);
  const count = soup.picture.length;
  const P = soup.corners;
  const NEAR = 0.2;

  // The sun's own view, for shadows.
  const sun = new Vector3(Math.sin(light.way) * Math.cos(light.height), Math.sin(light.height), Math.cos(light.way) * Math.cos(light.height));
  const su = new Vector3().crossVectors(new Vector3(0, 1, 0), sun).normalize();
  const sv = new Vector3().crossVectors(sun, su);
  const reach = Math.max(10, far * 0.85);
  const grid = (reach * 2) / SHADOW;
  const shade = new Float32Array(SHADOW * SHADOW).fill(-1e9);
  const middle = [at[0] * su.x + at[1] * su.y + at[2] * su.z, at[0] * sv.x + at[1] * sv.y + at[2] * sv.z];
  const alpha = (t: number, u: number, v: number) => {
    const { size, data } = levels[0]!;
    const [x, y] = [Math.floor((u - Math.floor(u)) * size) % size, Math.min(size - 1, Math.floor(Math.max(0, v - Math.floor(v - 1e-6)) * size))];
    return data[((soup.picture[t]! * size + y) * size + x) * 4 + 3]!;
  };
  const cut = new Uint8Array(count);
  {
    const seen = new Map<number, number>();
    const { size, data } = levels[0]!;
    for (let t = 0; t < count; t++) {
      const layer = soup.picture[t]!;
      if (layer < 0) continue;
      let has = seen.get(layer);
      if (has === undefined) { has = 0; for (let i = 0; i < size * size; i++) if (data[(layer * size * size + i) * 4 + 3]! < 0.5) has = 1; seen.set(layer, has); }
      cut[t] = has;
    }
  }
  for (let t = 0; t < count; t++) {
    if (soup.glow[t]! > 0 || cut[t]) continue;
    const q = [0, 1, 2].map((k) => { const i = (t * 3 + k) * STRIDE; const [x, y, z] = [P[i]!, P[i + 1]!, P[i + 2]!]; return [(x * su.x + y * su.y + z * su.z - middle[0]! + reach) / grid, (x * sv.x + y * sv.y + z * sv.z - middle[1]! + reach) / grid, x * sun.x + y * sun.y + z * sun.z]; }) as [number[], number[], number[]];
    fill(q, SHADOW, SHADOW, (i, a, b, c) => { const d = a * q[0][2]! + b * q[1][2]! + c * q[2][2]!; if (d > shade[i]!) shade[i] = d; });
  }
  const lit = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    const [px, py, pz] = [x + nx * 0.045, y + ny * 0.045, z + nz * 0.045];
    const u = (px * su.x + py * su.y + pz * su.z - middle[0]! + reach) / grid - 0.5;
    const v = (px * sv.x + py * sv.y + pz * sv.z - middle[1]! + reach) / grid - 0.5;
    const d = px * sun.x + py * sun.y + pz * sun.z + 0.02;
    if (u < 3 || v < 3 || u > SHADOW - 4 || v > SHADOW - 4) return 1;
    let open = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (shade[(Math.round(v) + j * 2) * SHADOW + Math.round(u) + i * 2]! <= d) open++;
    return open / 9;
  };

  // What's in front at each dot: which triangle, and where on it.
  const depth = new Float32Array(W * H);
  const which = new Int32Array(W * H).fill(-1);
  const [partB, partC] = [new Float32Array(W * H), new Float32Array(W * H)];
  const detail = new Float32Array(count);
  for (let t = 0; t < count; t++) {
    // Each corner as sideways, up and away from the eye, with how much of each original corner it is.
    let poly = [0, 1, 2].map((k) => {
      const i = (t * 3 + k) * STRIDE;
      const [x, y, z] = [P[i]! - eye.x, P[i + 1]! - eye.y, P[i + 2]! - eye.z];
      return [x * right.x + y * right.y + z * right.z, x * over.x + y * over.y + z * over.z, x * ahead.x + y * ahead.y + z * ahead.z, k === 1 ? 1 : 0, k === 2 ? 1 : 0];
    });
    if (poly.every((p) => p[2]! < NEAR)) continue;
    if (poly.some((p) => p[2]! < NEAR)) {
      const out: number[][] = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % 3]!;
        if (p[2]! >= NEAR) out.push(p);
        if ((p[2]! >= NEAR) !== (q[2]! >= NEAR)) { const s = (NEAR - p[2]!) / (q[2]! - p[2]!); out.push(p.map((v, i) => v + (q[i]! - v) * s)); }
      });
      poly = out;
    }
    const spots = poly.map((p) => [W / 2 + (p[0]! / p[2]!) * zoom, H / 2 - (p[1]! / p[2]!) * zoom, 1 / p[2]!, p[3]! / p[2]!, p[4]! / p[2]!]);
    for (let k = 1; k + 1 < spots.length; k++) {
      const q = [spots[0]!, spots[k]!, spots[k + 1]!] as [number[], number[], number[]];
      if (k === 1 && soup.picture[t]! >= 0 && poly.length === 3) {
        const uv = [0, 1, 2].map((c) => { const i = (t * 3 + c) * STRIDE; return [P[i + 6]!, P[i + 7]!]; });
        const dots = Math.abs((uv[1]![0]! - uv[0]![0]!) * (uv[2]![1]! - uv[0]![1]!) - (uv[2]![0]! - uv[0]![0]!) * (uv[1]![1]! - uv[0]![1]!)) * 4096;
        const seen = Math.abs((q[1][0]! - q[0][0]!) * (q[2][1]! - q[0][1]!) - (q[2][0]! - q[0][0]!) * (q[1][1]! - q[0][1]!));
        detail[t] = Math.max(0, Math.min(6, 0.5 * Math.log2(dots / Math.max(1e-6, seen)) - 0.35));
      }
      fill(q, W, H, (i, a, b, c) => {
        const near = a * q[0][2]! + b * q[1][2]! + c * q[2][2]!;
        if (near <= depth[i]!) return;
        const [pb, pc] = [(a * q[0][3]! + b * q[1][3]! + c * q[2][3]!) / near, (a * q[0][4]! + b * q[1][4]! + c * q[2][4]!) / near];
        if (cut[t]) {
          const [i0, i1, i2] = [t * 3 * STRIDE, (t * 3 + 1) * STRIDE, (t * 3 + 2) * STRIDE];
          const pa = 1 - pb - pc;
          if (alpha(t, P[i0 + 6]! * pa + P[i1 + 6]! * pb + P[i2 + 6]! * pc, P[i0 + 7]! * pa + P[i1 + 7]! * pb + P[i2 + 7]! * pc) < 0.3) return;
        }
        depth[i] = near; which[i] = t; partB[i] = pb; partC[i] = pc;
      });
    }
  }

  const rgb = (code: string) => { const c = new Color(code); return [c.r, c.g, c.b]; };
  const [top, low, sunny, above, below, fog] = [light.top, light.low, light.sun, light.above, light.below, light.fog].map(rgb) as number[][];
  const colour = new Float32Array(W * H * 3);
  const fogFrom = light.far ?? Math.max(34, far * 1.4);
  const v = new Float64Array(STRIDE);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const at0 = j * W + i;
    const t = which[at0]!;
    if (t < 0) {
      const y = ahead.y * zoom + over.y * (H / 2 - j);
      const len = Math.hypot(zoom, H / 2 - j, i - W / 2);
      const rise = Math.min(1, Math.max(0, (y / len) * 1.5 + 0.06)) ** 0.62;
      for (let c = 0; c < 3; c++) colour[at0 * 3 + c] = -(low![c]! + (top![c]! - low![c]!) * rise);
      continue;
    }
    const [pb, pc] = [partB[at0]!, partC[at0]!];
    const pa = 1 - pb - pc;
    const [i0, i1, i2] = [t * 3 * STRIDE, (t * 3 + 1) * STRIDE, (t * 3 + 2) * STRIDE];
    for (let k = 0; k < STRIDE; k++) v[k] = P[i0 + k]! * pa + P[i1 + k]! * pb + P[i2 + k]! * pc;
    const long = Math.hypot(v[3]!, v[4]!, v[5]!) || 1;
    const [nx, ny, nz] = [v[3]! / long, v[4]! / long, v[5]! / long];
    const paint = [1, 1, 1];
    const layer = soup.picture[t]!;
    if (layer >= 0) {
      const { size, data } = levels[Math.min(levels.length - 1, Math.round(detail[t]!))]!;
      const [x, y] = [v[6]! * size - 0.5, v[7]! * size - 0.5];
      const [x0, y0] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - x0, y - y0];
      const wrap = (n: number) => ((n % size) + size) % size;
      const [xa, xb, ya, yb] = [wrap(x0), wrap(x0 + 1), wrap(y0), wrap(y0 + 1)];
      const base = layer * size;
      for (let c = 0; c < 3; c++) {
        paint[c] = (data[((base + ya) * size + xa) * 4 + c]! * (1 - fx) + data[((base + ya) * size + xb) * 4 + c]! * fx) * (1 - fy)
          + (data[((base + yb) * size + xa) * 4 + c]! * (1 - fx) + data[((base + yb) * size + xb) * 4 + c]! * fx) * fy;
      }
    }
    const facing = nx * sun.x + ny * sun.y + nz * sun.z;
    const sunlight = facing > 0 ? facing * light.strength * lit(v[0]!, v[1]!, v[2]!, nx, ny, nz) : 0;
    const away = 1 / depth[at0]!;
    const mist = Math.min(1, Math.max(0, (away - fogFrom) / (fogFrom * 2.2)));
    for (let c = 0; c < 3; c++) {
      const sky = (below![c]! + (above![c]! - below![c]!) * (0.5 * ny + 0.5)) * light.fill;
      const own = paint[c]! * soup.tint[t * 3 + c]!;
      const warm = [1, 0.56, 0.22][c]!;
      const out = (own * v[8]! * (sunlight * sunny![c]! + sky)) / Math.PI + own * (soup.glow[t]! * (0.55 + 0.6 * light.lamp) + v[9]! * warm * light.lamp * 0.8);
      colour[at0 * 3 + c] = out * (1 - mist) + fog![c]! * mist;
    }
  }

  // A soft glow round each lamp that isn't hidden.
  for (const lamp of soup.lamps) {
    const d = lamp.clone().sub(eye);
    const away = d.dot(ahead);
    if (away < 1) continue;
    const [x, y, r] = [W / 2 + (d.dot(right) / away) * zoom, H / 2 - (d.dot(over) / away) * zoom, (0.75 / away) * zoom];
    for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(H, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(W, x + r); i++) {
      const f = 1 - Math.hypot(i - x, j - y) / r;
      const k = j * W + i;
      if (f <= 0 || colour[k * 3]! < 0 || depth[k]! > 1 / (away - 0.6)) continue;
      colour[k * 3]! += f * f * 0.3; colour[k * 3 + 1]! += f * f * 0.17; colour[k * 3 + 2]! += f * f * 0.06;
    }
  }

  const out = new Uint8Array(width * height * 3);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const sum = [0, 0, 0];
    for (let b = 0; b < fine; b++) for (let a = 0; a < fine; a++) {
      const k = ((j * fine + b) * W + i * fine + a) * 3;
      const dot = [colour[k]!, colour[k + 1]!, colour[k + 2]!];
      // The sky is already a finished colour.
      const shown = dot[0]! < 0 ? dot.map((n) => -n) : film(dot);
      for (let c = 0; c < 3; c++) sum[c]! += toScreen(shown[c]!);
    }
    for (let c = 0; c < 3; c++) out[(j * width + i) * 3 + c] = Math.round(Math.min(1, sum[c]! / fine / fine) * 255);
  }
  return out;
}

/** The same film-like curve Three.js uses, with the stage's exposure. */
function film(c: number[]): number[] {
  const [r, g, b] = c.map((n) => (n * 0.92) / 0.6) as [number, number, number];
  const curve = (n: number) => (n * (n + 0.0245786) - 0.000090537) / (n * (0.983729 * n + 0.432951) + 0.238081);
  const [x, y, z] = [curve(0.59719 * r + 0.35458 * g + 0.04823 * b), curve(0.076 * r + 0.90834 * g + 0.01566 * b), curve(0.0284 * r + 0.13383 * g + 0.83777 * b)];
  return [1.60475 * x - 0.53108 * y - 0.07367 * z, -0.10208 * x + 1.10813 * y - 0.00605 * z, -0.00327 * x - 0.07276 * y + 1.07602 * z].map((n) => Math.min(1, Math.max(0, n)));
}

/** Visits every dot inside a triangle, with how much of each corner it is. */
function fill([a, b, c]: [number[], number[], number[]], width: number, height: number, each: (i: number, a: number, b: number, c: number) => void): void {
  const [ax, ay, bx, by, cx, cy] = [a[0]!, a[1]!, b[0]!, b[1]!, c[0]!, c[1]!];
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (Math.abs(area) < 1e-9) return;
  const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))];
  const [y0, y1] = [Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5))];
  const slack = -1e-7;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [px, py] = [x + 0.5, y + 0.5];
    const pb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area;
    const pc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
    const pa = 1 - pb - pc;
    if (pa >= slack && pb >= slack && pc >= slack) each(y * width + x, pa, pb, pc);
  }
}
