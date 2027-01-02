// The parts that doors, gates and windows are made from: curved cuts in a wall, arch stones, planks, straps and glass.
// Walls here face south (+z), and every measurement is in blocks.
import { Euler, Matrix3, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';
import { facesOf } from '../../src/render/kit-pictures';
import { type Build, chance } from '../../src/world/kit/grid';
import { Soup } from './render';

export type Flat = readonly [number, number];
type Spot3 = readonly [number, number, number];

/** Curves run from left to right, or clockwise from the left for a whole circle. */
export const round = (x: number, y: number, r: number, rise = r, n = 40): Flat[] => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * rise] as const; });
export const pointed = (x: number, y: number, half: number, rise: number, n = 20): Flat[] => {
  const r = (half * half + rise * rise) / (2 * half);
  const end = Math.atan2(rise, r - half);
  const left = Array.from({ length: n + 1 }, (_, i) => { const a = (end * i) / n; return [half - r + Math.cos(a) * r, Math.sin(a) * r] as const; });
  return [...left.map(([u, v]) => [x - u, y + v] as const), ...left.slice(0, -1).reverse().map(([u, v]) => [x + u, y + v] as const)];
};
export const circle = (x: number, y: number, r: number, n = 72): Flat[] => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (Math.PI * 2 * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const; });
/** How high a curve is here. */
export const heightOn = (curve: readonly Flat[], x: number): number => {
  for (let i = 0; i + 1 < curve.length; i++) {
    const [[ax, ay], [bx, by]] = [curve[i]!, curve[i + 1]!];
    if (x >= Math.min(ax, bx) - 1e-9 && x <= Math.max(ax, bx) + 1e-9) return Math.abs(bx - ax) < 1e-9 ? Math.max(ay, by) : ay + ((by - ay) * (x - ax)) / (bx - ax);
  }
  return x < curve[0]![0] ? curve[0]![1] : curve.at(-1)![1];
};

/** An opening in a wall. Each edge is a level line or a curve. */
export interface Hole { left: number; right: number; top: number | readonly Flat[]; bottom: number | readonly Flat[] }
const edge = (side: number | readonly Flat[], x: number) => (typeof side === 'number' ? side : heightOn(side, x));

export interface Options { m?: Matrix4; /** Runs the grain sideways. */ across?: boolean; tone?: number; glow?: number; /** Moves the picture. */ shift?: Flat; holes?: Flat[][]; scale?: number }

export class Pieces extends Soup {
  /** Rooms and passages, which get less light from the sky. */
  dim: { from: Spot3; to: Spot3; by: number }[] = [];
  lampLight = (_at: Vector3, _way: Vector3) => 0;
  /** The plain blocks, for checking against the collapse rule. */
  build?: Build;

  private corner(p: Vector3, n: Vector3, u: number, v: number, tone: number): number[] {
    const inside = this.dim.find(({ from, to }) => p.x > from[0] && p.x < to[0] && p.y > from[1] && p.y < to[1] && p.z > from[2] && p.z < to[2]);
    return [p.x, p.y, p.z, n.x, n.y, n.z, u, v, tone * (inside?.by ?? 1), this.lampLight(p, n)];
  }
  /** A flat or gently curved patch with four corners, in order round it. */
  quad(spots: readonly Spot3[], normals: readonly Spot3[], uv: readonly Flat[], block: string, { m, tone = 1, glow = 0 }: Options = {}): void {
    const turned = m ? new Matrix3().getNormalMatrix(m) : null;
    const corners = spots.map((s, i) => {
      const p = new Vector3(...s); const n = new Vector3(...(normals[i] ?? normals[0]!));
      if (m) { p.applyMatrix4(m); n.applyMatrix3(turned!).normalize(); }
      return this.corner(p, n, uv[i]![0], uv[i]![1], tone);
    });
    const picture = pictureOf(block);
    for (let i = 1; i + 1 < corners.length; i++) this.triangle(corners[0]!, corners[i]!, corners[i + 1]!, picture, glow);
  }

  /** A flat shape with some thickness, from z0 to z1. */
  plate(outline: readonly Flat[], z0: number, z1: number, block: string, options: Options = {}): void {
    const { m, across = false, tone = 1, glow = 0, shift = [0, 0], holes = [], scale = 1 } = options;
    const turned = m ? new Matrix3().getNormalMatrix(m) : null;
    const picture = pictureOf(block);
    const look = (x: number, y: number): Flat => { const [u, v] = [(x + shift[0]) * scale, (y + shift[1]) * scale]; return across ? [v, u] : [u, v]; };
    const put = (x: number, y: number, z: number, n: Spot3, [u, v]: Flat, by = tone) => {
      const p = new Vector3(x, y, z); const way = new Vector3(...n);
      if (m) { p.applyMatrix4(m); way.applyMatrix3(turned!).normalize(); }
      return this.corner(p, way, u, v, by);
    };
    const flat = (points: readonly Flat[]) => points.map(([x, y]) => new Vector2(x, y));
    const all = [...outline, ...holes.flat()];
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat(outline), holes.map(flat)) as [number, number, number][]) for (const [z, way] of [[z1, 1], [z0, -1]] as const) {
      const [p, q, r] = [a, b, c].map((i) => put(all[i]![0], all[i]![1], z, [0, 0, way], look(...all[i]!))) as [number[], number[], number[]];
      this.triangle(p, q, r, picture, glow);
    }
    for (const [ring, inner] of [[outline, false], ...holes.map((h) => [h, true] as const)] as const) {
      const n = ring.length;
      let area = 0;
      for (let i = 0; i < n; i++) { const [[x, y], [q, r]] = [ring[i]!, ring[(i + 1) % n]!]; area += x * r - q * y; }
      const out = (area > 0) !== inner ? 1 : -1;
      const normals = ring.map(([x, y], i): Flat => { const [p, q] = ring[(i + 1) % n]!; const long = Math.hypot(p - x, q - y) || 1; return [((q - y) / long) * out, (-(p - x) / long) * out]; });
      const soft = (i: number, j: number): Spot3 => {
        const [a, b] = [normals[i]!, normals[j]!];
        if (a[0] * b[0] + a[1] * b[1] < 0.8) return [a[0], a[1], 0];
        const long = Math.hypot(a[0] + b[0], a[1] + b[1]);
        return [(a[0] + b[0]) / long, (a[1] + b[1]) / long, 0];
      };
      let along = 0;
      for (let i = 0; i < n; i++) {
        const [[x, y], [p, q]] = [ring[i]!, ring[(i + 1) % n]!];
        const long = Math.hypot(p - x, q - y);
        if (long < 1e-6) continue;
        const [from, to] = [soft(i, (i + n - 1) % n), soft(i, (i + 1) % n)];
        const uv = (s: number, z: number): Flat => (across !== Math.abs(q - y) > Math.abs(p - x) ? [z, s] : [s, z]);
        const c = [put(x, y, z0, from, uv(along, z0)), put(p, q, z0, to, uv(along + long, z0)), put(p, q, z1, to, uv(along + long, z1)), put(x, y, z1, from, uv(along, z1))] as const;
        this.triangle(c[0], c[1], c[2], picture, glow); this.triangle(c[0], c[2], c[3], picture, glow);
        along += long;
      }
    }
  }
  box([x0, y0, z0]: Spot3, [x1, y1, z1]: Spot3, block: string, options: Options = {}): void {
    this.plate([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, block, options);
  }

  /** What's left of one wall block when an opening with curved edges is cut through it. */
  cut(cx: number, cy: number, z0: number, z1: number, block: string, hole: Hole, { m, tone = 1, ends = false }: Options & { ends?: boolean } = {}): void {
    const xs = new Set([cx, cx + 1]);
    for (const side of [hole.top, hole.bottom]) if (typeof side !== 'number') for (const [x] of side) if (x > cx && x < cx + 1) xs.add(x);
    for (const x of [hole.left, hole.right]) if (x > cx && x < cx + 1) xs.add(x);
    const sorted = [...xs].sort((a, b) => a - b);
    const shade = tone * (0.95 + chance(cx, cy, 3, 5) * 0.1);
    const slope = (side: number | readonly Flat[], x: number) => (typeof side === 'number' ? 0 : (heightOn(side, x + 0.004) - heightOn(side, x - 0.004)) / 0.008);
    for (let i = 0; i + 1 < sorted.length; i++) {
      const [a, b] = [sorted[i]!, sorted[i + 1]!];
      const middle = (a + b) / 2;
      const open = middle > hole.left && middle < hole.right;
      const part = (low: [number, number], high: [number, number]) => {
        if (high[0] - low[0] < 1e-6 && high[1] - low[1] < 1e-6) return;
        const corners: Flat[] = [[a, low[0]], [b, low[1]], [b, high[1]], [a, high[0]]];
        const uv = corners.map(([x, y]): Flat => [x - cx, y - cy]);
        this.quad(corners.map(([x, y]) => [x, y, z1]), [[0, 0, 1]], uv, block, { m, tone: shade });
        this.quad(corners.map(([x, y]) => [x, y, z0]), [[0, 0, -1]], uv.map(([u, v]) => [1 - u, v]), block, { m, tone: shade });
      };
      if (!open) { part([cy, cy], [cy + 1, cy + 1]); continue; }
      const keep = (y: number) => Math.min(cy + 1, Math.max(cy, y));
      for (const [side, up] of [[hole.top, 1], [hole.bottom, -1]] as const) {
        const e = [a, b].map((x) => edge(side, Math.min(hole.right, Math.max(hole.left, x)))) as [number, number];
        if (up > 0) part([keep(e[0]), keep(e[1])], [cy + 1, cy + 1]); else part([cy, cy], [keep(e[0]), keep(e[1])]);
        if (Math.max(...e) <= cy + 1e-6 || Math.min(...e) >= cy + 1 - 1e-6) continue;
        // The inside of the curve.
        const normals = [a, a, b, b].map((x): Spot3 => { const s = slope(side, Math.min(hole.right - 0.004, Math.max(hole.left + 0.004, x))); const long = Math.hypot(s, 1); return [(up * s) / long, -up / long, 0]; });
        const long = Math.hypot(b - a, e[1] - e[0]);
        this.quad([[a, keep(e[0]), z0], [a, keep(e[0]), z1], [b, keep(e[1]), z1], [b, keep(e[1]), z0]], [normals[0]!, normals[1]!, normals[2]!, normals[3]!], [[a, z0], [a, z1], [a + long, z1], [a + long, z0]], block, { m, tone: shade * 0.92 });
      }
    }
    if (ends) for (const x of [cx, cx + 1]) for (const [low, high] of [[cy, Math.max(cy, Math.min(cy + 1, edge(hole.bottom, x)))], [Math.min(cy + 1, Math.max(cy, edge(hole.top, x))), cy + 1]] as const) {
      if (high - low > 1e-4) this.quad([[x, low, z0], [x, low, z1], [x, high, z1], [x, high, z0]], [[x === cx ? -1 : 1, 0, 0]], [[0, low], [1, low], [1, high], [0, high]], block, { m, tone: shade });
    }
  }

  /** Stones, or lengths of timber, round the outside of a curve. */
  band(curve: readonly Flat[], wide: number, z0: number, z1: number, count: number, block: string, { gap = 0.012, tone = 1, ...options }: Options & { gap?: number } = {}): void {
    const far = [0];
    for (let i = 1; i < curve.length; i++) far.push(far[i - 1]! + Math.hypot(curve[i]![0] - curve[i - 1]![0], curve[i]![1] - curve[i - 1]![1]));
    const closed = Math.hypot(curve[0]![0] - curve.at(-1)![0], curve[0]![1] - curve.at(-1)![1]) < 1e-6;
    const outward = curve.map((_, i): Flat => {
      const before = i > 0 ? i - 1 : closed ? curve.length - 2 : 0;
      const after = i + 1 < curve.length ? i + 1 : closed ? 1 : i;
      const unit = (a: number, b: number): Flat => { const [dx, dy] = [curve[b]![0] - curve[a]![0], curve[b]![1] - curve[a]![1]]; const l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
      const [p, q] = [before === i ? unit(i, after) : unit(before, i), after === i ? unit(before, i) : unit(i, after)];
      const k = 1 + p[0] * q[0] + p[1] * q[1];
      return [(p[0] + q[0]) / k, (p[1] + q[1]) / k];
    });
    const at = (s: number): { p: Flat; n: Flat } => {
      let i = 0;
      while (i + 2 < far.length && far[i + 1]! < s) i++;
      const t = Math.min(1, Math.max(0, (s - far[i]!) / (far[i + 1]! - far[i]!)));
      const mix = (a: Flat, b: Flat): Flat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      return { p: mix(curve[i]!, curve[i + 1]!), n: mix(outward[i]!, outward[i + 1]!) };
    };
    const total = far.at(-1)!;
    for (let k = 0; k < count; k++) {
      const [a, b] = [(total * k) / count + gap / 2, (total * (k + 1)) / count - gap / 2];
      const stops = [a, ...far.filter((s) => s > a + 1e-4 && s < b - 1e-4), b];
      // A hair inside the cut, so the two don't flicker through each other.
      const inner = stops.map((s) => { const { p, n } = at(s); return [p[0] - n[0] * 0.015, p[1] - n[1] * 0.015] as const; });
      const outer = stops.map((s) => { const { p, n } = at(s); return [p[0] + n[0] * wide, p[1] + n[1] * wide] as const; });
      // Each stone is a different part of the picture, and a little lighter or darker.
      const middle = at((a + b) / 2);
      const lies = Math.abs(middle.n[1]) > Math.abs(middle.n[0]);
      this.plate([...inner, ...outer.reverse()], z0, z1, block, { across: lies, tone: tone * (0.93 + chance(k, count, 7) * 0.14), shift: [chance(k, 1, 2) * 0.3 + 0.1, chance(k, 2, 2) * 0.3 + 0.1], scale: 0.8, ...options });
    }
  }

  /** A round bar along a path. */
  tube(path: readonly Spot3[], r: number, block: string, { m, tone = 1 }: Options = {}, closed = false): void {
    const points = path.map((p) => new Vector3(...p));
    const n = points.length;
    const rings = points.map((p, i) => {
      const [a, b] = closed ? [points[(i + n - 1) % n]!, points[(i + 1) % n]!] : [points[Math.max(0, i - 1)]!, points[Math.min(n - 1, i + 1)]!];
      const way = b.clone().sub(a).normalize();
      const side = new Vector3().crossVectors(way, Math.abs(way.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).normalize();
      const other = new Vector3().crossVectors(way, side);
      return Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2; const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a)); return { p: p.clone().addScaledVector(out, r).toArray() as Spot3, n: out.toArray() as Spot3 }; });
    });
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < 8; k++) {
      const [a, b] = [rings[i]!, rings[(i + 1) % n]!];
      const c = [a[k]!, a[(k + 1) % 8]!, b[(k + 1) % 8]!, b[k]!];
      this.quad(c.map((q) => q.p), c.map((q) => q.n), [[k / 8, 0.3], [(k + 1) / 8, 0.3], [(k + 1) / 8, 0.6], [k / 8, 0.6]], block, { m, tone });
    }
  }
  ring(x: number, y: number, z: number, r: number, thick: number, block = 'iron', options: Options = {}): void {
    this.tube(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z] as const; }), thick, block, options, true);
  }
  /** A chain of oval links from one place to another. */
  chain(from: Spot3, to: Spot3, link = 0.26): void {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const way = b.clone().sub(a);
    const n = Math.max(1, Math.round(way.length() / (link * 0.72)));
    const along = way.clone().normalize();
    const side = new Vector3().crossVectors(along, Math.abs(along.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).normalize();
    const other = new Vector3().crossVectors(along, side);
    for (let i = 0; i < n; i++) {
      const middle = a.clone().addScaledVector(way, (i + 0.5) / n);
      const out = i % 2 ? side : other;
      this.tube(Array.from({ length: 10 }, (_, k) => { const t = (k / 10) * Math.PI * 2; return middle.clone().addScaledVector(along, Math.cos(t) * link * 0.5).addScaledVector(out, Math.sin(t) * link * 0.27).toArray() as Spot3; }), link * 0.1, 'iron', {}, true);
    }
  }
}

/** Two pictures the kit doesn't have: leaded glass with no frame round each block, so it can fill any shape. */
export const EXTRA = ['leadedLit', 'leaded', 'dark'] as const;
let base = 0;
export const startExtra = (layers: number) => { base = layers; };
const pictureOf = (block: string) => { const extra = EXTRA.indexOf(block as never); return extra >= 0 ? base + extra : facesOf(block)[0]; };
export function paintExtra(name: (typeof EXTRA)[number], x: number, y: number): [number, number, number] {
  if (name === 'dark') return [26, 24, 26];
  const [a, b] = [(x + y) % 16, (x - y + 128) % 16];
  if (a < 1.5 || b < 1.5) return [64, 52, 42];
  const pane = chance(Math.floor((x + y) / 16) % 4, Math.floor((x - y + 128) / 16) % 4, 9);
  const c = name === 'leadedLit' ? [255, 206, 122] : [112, 150, 168];
  return c.map((n) => n * (0.84 + pane * 0.24)) as [number, number, number];
}

/** Swings something round an upright hinge at x, z. */
export const hinge = (x: number, y: number, z: number, degrees: number, mirror = false): Matrix4 =>
  new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationFromEuler(new Euler(0, (degrees * Math.PI) / 180, 0))).multiply(new Matrix4().makeScale(mirror ? -1 : 1, 1, 1));

export interface Leaf { wide: number; top: (x: number) => number; block: string; /** Heights of the iron straps. */ straps?: number[]; studs?: boolean; ring?: number; planks?: number; thick?: number; iron?: string; /** A hole for a smaller door: left, bottom, right, top. */ gap?: [number, number, number, number]; brace?: boolean; flip?: number }
/** One side of a door, hinged at x 0 and facing +z. Its front is at z 0. */
export function leaf(into: Pieces, m: Matrix4, { wide, top, block, straps = [], studs = false, ring, planks = Math.max(2, Math.round(wide * 4)), thick = 0.16, iron = 'iron', gap, brace = false }: Leaf): void {
  const each = wide / planks;
  for (let i = 0; i < planks; i++) {
    const [a, b] = [i * each + 0.008, (i + 1) * each - 0.008];
    const line = Array.from({ length: 7 }, (_, k): Flat => { const x = b + ((a - b) * k) / 6; return [x, top(x)]; });
    const options = { m, tone: 0.9 + chance(i, planks, 5) * 0.2, shift: [chance(i, 4, 1), chance(i, 5, 1)] as Flat };
    const middle = (a + b) / 2;
    if (gap && middle > gap[0] && middle < gap[2]) {
      if (gap[1] > 0.01) into.plate([[a, 0], [b, 0], [b, gap[1]], [a, gap[1]]], -thick, 0, block, options);
      into.plate([[a, gap[3]], [b, gap[3]], ...line], -thick, 0, block, options);
    } else into.plate([[a, 0], [b, 0], ...line], -thick, 0, block, options);
  }
  // A darker board behind, so nothing shows through the cracks.
  if (!gap) into.plate([[0.01, 0.01], [wide - 0.01, 0.01], ...Array.from({ length: 13 }, (_, k): Flat => { const x = wide - 0.01 - ((wide - 0.02) * k) / 12; return [x, top(x) - 0.02]; })], -thick * 0.7, -thick * 0.3, 'dark', { m });
  for (const y of straps) {
    for (const [x0, x1] of gap && y > gap[1] && y < gap[3] ? [[0, gap[0]], [gap[2], wide]] as const : [[0, wide]] as const) {
      const long = (x1 - x0) * (gap ? 1 : 0.9);
      if (long < 0.15) continue;
      const end = x0 + long;
      for (const [z0, z1] of [[0, 0.035], [-thick - 0.035, -thick]] as const) into.plate([[x0, y - 0.07], [end - 0.14, y - 0.055], [end - 0.1, y - 0.1], [end, y], [end - 0.1, y + 0.1], [end - 0.14, y + 0.055], [x0, y + 0.07]], z0, z1, iron, { m, tone: 1.15 });
      for (let x = x0 + 0.12; x < end - 0.16; x += 0.24) into.box([x - 0.025, y - 0.025, 0.03], [x + 0.025, y + 0.025, 0.06], iron, { m, tone: 1.5 });
    }
    into.tube([[0, y - 0.11, 0.02], [0, y + 0.11, 0.02]], 0.045, iron, { m });
  }
  if (studs) for (let i = 0; i < planks; i++) for (let y = 0.2; y < top((i + 0.5) * each) - 0.1; y += 0.3) {
    const x = (i + 0.5) * each;
    if (straps.some((s) => Math.abs(s - y) < 0.12) || (gap && x > gap[0] - 0.05 && x < gap[2] + 0.05 && y > gap[1] && y < gap[3])) continue;
    into.box([x - 0.032, y - 0.032, 0], [x + 0.032, y + 0.032, 0.03], iron, { m, tone: 1.4 });
  }
  if (brace) for (const [y0, y1] of straps.slice(1).map((y, i) => [straps[i]!, y] as const)) into.plate([[0.06, y0 + 0.08], [0.24, y0 + 0.08], [wide - 0.06, y1 - 0.08], [wide - 0.24, y1 - 0.08]], 0, 0.05, block, { m, tone: 0.8, across: true });
  if (ring) { into.box([wide - 0.24, ring - 0.02, 0], [wide - 0.1, ring + 0.12, 0.03], iron, { m, tone: 1.2 }); into.ring(wide - 0.17, ring - 0.04, 0.05, 0.085, 0.016, iron, { m, tone: 1.3 }); into.ring(wide - 0.17, ring - 0.04, -thick - 0.05, 0.085, 0.016, iron, { m, tone: 1.3 }); }
}

/** Crossed bars with points at the bottom, hung at x, y, z. */
export function grille(into: Pieces, left: number, right: number, low: number, top: (x: number) => number, z: number, { wood = '', every = 0.5, thick = 0.055 } = {}): void {
  const count = Math.round((right - left) / every);
  const step = (right - left) / count;
  for (let i = 0; i <= count; i++) {
    const x = Math.min(right - thick, Math.max(left + thick, left + i * step));
    const high = top(x);
    if (high <= low + 0.3) continue;
    into.box([x - thick, low + 0.24, z - thick], [x + thick, high, z + thick], wood || 'iron', { tone: wood ? 1 : 1.2 });
    into.plate([[x - thick * 1.3, low + 0.26], [x, low], [x + thick * 1.3, low + 0.26]], z - thick, z + thick, 'iron', { tone: 1.5 });
  }
  for (let y = low + 0.45; y < top((left + right) / 2); y += every) {
    let [a, b] = [left, right];
    while (a < b && top(a) < y + thick) a += 0.02;
    while (b > a && top(b) < y + thick) b -= 0.02;
    if (b - a > 0.2) into.box([a, y - thick, z - thick * 1.5], [b, y + thick, z + thick * 1.5], wood || 'iron', { across: true, tone: wood ? 0.95 : 1.1 });
    if (wood) for (let i = 1; i < count; i++) { const x = left + i * step; if (x > a && x < b) into.box([x - 0.03, y - 0.03, z + thick * 1.5], [x + 0.03, y + 0.03, z + thick * 1.5 + 0.03], 'iron', { tone: 1.6 }); }
  }
}
