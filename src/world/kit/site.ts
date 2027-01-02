// The ground a base stands on: hills, water, paths, trees and grass.
import { BLOCK } from '../blocks';
import { randomFrom } from '../noise';
import { growTree, type Tree } from '../trees';
import { Build, chance, patchy, WAYS } from './grid';
import { line } from './parts';
import type { Style } from './style';

const NAMES = new Map(Object.entries(BLOCK).map(([name, number]) => [number as number, name]));
export type Ground = (x: number, z: number) => number;

/** How many blocks it takes a place's own land to become the real land, at its edges. */
export const EASES = 11;
/** A rolling height, from -1 to 1, in hills about `size` across. */
export const hills = (x: number, z: number, size: number, salt: number) => (patchy(x, 0, z, size, salt) * 0.65 + patchy(x, 0, z, size / 2.3, salt + 1) * 0.35) * 2 - 1;
export const ease = (from: number, to: number, at: number) => { const t = Math.max(0, Math.min(1, (at - from) / (to - from))); return t * t * (3 - 2 * t); };
/** Turns a slope into ledges with cliffs between them. */
export const ledges = (h: number, size: number, sharp = 0.7) => { const base = Math.floor(h / size); const t = h / size - base; return (base + ease(sharp, 1, t)) * size; };
/** How far a place is outside a shape made of straight sides. Negative inside. */
export function outside(shape: [number, number][], x: number, z: number): number {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, az] = shape[i]!;
    const [bx, bz] = shape[j]!;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside ? -best : best;
}

export class Site {
  readonly b = new Build();
  private heights = new Map<string, number>();
  private lanes = new Map<string, number>();
  /**
   * `height` gives the layer a building would stand on: 0 is the middle of the base. Water fills up to `sea`.
   *
   * `real` is the height of the game's own land, measured from the same place. With it, the land eases into the real land
   * at the edges, and nothing natural is laid, because the game does that: only the buildings and paths are in `b`.
   */
  constructor(readonly s: Style, readonly reach: [number, number, number, number], private shape: Ground, readonly sea = -99, readonly wet: (x: number, z: number) => boolean = () => true, private real?: Ground) {
    this.b.land = (x, z) => this.ground(x, z);
    if (!real) return;
    this.b.cut = new Set();
    const [x0, z0, x1, z1] = reach;
    const own = shape;
    this.shape = (x, z) => {
      const inside = ease(0, EASES, Math.min(x - x0, x1 - x, z - z0, z1 - z));
      return inside === 1 ? own(x, z) : own(x, z) * inside + real(x, z) * (1 - inside);
    };
  }

  ground(x: number, z: number): number {
    const key = `${x},${z}`;
    let h = this.heights.get(key);
    if (h === undefined) this.heights.set(key, (h = Math.round(this.shape(x, z))));
    return h;
  }
  /** A path between places, a few blocks wide, which climbs by steps. */
  lane(path: [number, number][], wide = 1.5): this {
    for (const [x, z] of line(path)) for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) if (Math.hypot(i, k) <= wide + (chance(x + i, 0, z + k, 31) - 0.5) * 0.9) this.lanes.set(`${x + i},${z + k}`, 1);
    return this;
  }
  isLane(x: number, z: number): boolean { return this.lanes.has(`${x},${z}`); }

  /** Lays the land itself. Call it first. */
  lay(depth = 9): this {
    const { s, b } = this;
    const [x0, z0, x1, z1] = this.reach;
    if (this.real) return this.pave();
    let lowest = Infinity;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) lowest = Math.min(lowest, this.ground(x, z));
    const bottom = Math.max(lowest - 3, -depth - 14);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const h = this.ground(x, z);
      const around = [this.ground(x + 1, z), this.ground(x - 1, z), this.ground(x, z + 1), this.ground(x, z - 1)];
      const drop = h - Math.min(...around);
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      const from = edge ? bottom : Math.min(h - 1, ...around.map((n) => n - 1));
      const lane = this.isLane(x, z);
      // Judged on the smooth shape of the land, so bare rock runs in bands instead of in single blocks.
      const slope = Math.hypot(this.shape(x + 1.5, z) - this.shape(x - 1.5, z), this.shape(x, z + 1.5) - this.shape(x, z - 1.5)) / 3;
      const cliff = drop >= 1 && slope > 1.3;
      for (let y = h - 1; y >= from; y--) {
        const down = h - 1 - y;
        const soil = 2 + Math.round(patchy(x, 0, z, 6, 32) * 2);
        let block = down < soil ? s.soil : s.rock;
        if (s.region === 'badlands') block = ['redRock', 'redRock', 'sandRock', 'redRock', 'ochreRock', 'redRock', 'sandRock'][((y % 7) + 7) % 7]!;
        if (down === 0) block = h < this.sea && this.wet(x, z) ? (s.region === 'coast' ? 'sand' : 'gravel') : cliff && s.region !== 'badlands' ? s.rock : lane ? s.lane : s.grass;
        if (cliff && down && down < 3) block = s.rock;
        b.add(x, y, z, block);
      }
      if (this.wet(x, z)) for (let y = h; y < this.sea; y++) b.add(x, y, z, s.region === 'frostlands' && y === this.sea - 1 ? 'iceBlock' : 'water');
      // Half steps where a path climbs.
      if (lane) { const up = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, k]) => this.ground(x + i!, z + k!) === h + 1 && this.isLane(x + i!, z + k!)); if (up) b.add(x, h, z, s.tier >= 2 ? s.smooth : s.plank, 'slab'); }
    }
    return this;
  }
  /** Just the paths, over land that's already there. */
  private pave(): this {
    const { s, b } = this;
    for (const key of this.lanes.keys()) {
      const [x, z] = key.split(',').map(Number) as [number, number];
      const [x0, z0, x1, z1] = this.reach;
      if (x < x0 || z < z0 || x > x1 || z > z1) continue;
      const h = this.ground(x, z);
      if (h < this.sea && this.wet(x, z)) continue;
      b.add(x, h - 1, z, s.lane);
      if (WAYS.some(([i, k]) => this.ground(x + i, z + k) === h + 1 && this.isLane(x + i, z + k))) b.add(x, h, z, s.tier >= 2 ? s.smooth : s.plank, 'slab');
    }
    return this;
  }
  /** Sets a building down with its middle at x, z. `up` lifts it from the ground there. */
  set(piece: Build, x: number, z: number, way = 0, y = this.ground(x, z)): this {
    this.b.join(piece, x, y, z, way);
    // Foundations go on down until they meet the land.
    const feet = new Map<string, [number, number, number, string]>();
    for (const [key, kind] of piece.cells) {
      let [px, py, pz] = Build.place(key);
      if (py >= 0 || kind.block === 'air') continue;
      for (let i = 0; i < ((way % 4) + 4) % 4; i++) [px, pz] = [pz, -px];
      const old = feet.get(`${px},${pz}`);
      if (!old || py < old[1]) feet.set(`${px},${pz}`, [px, py, pz, kind.block]);
    }
    for (const [px, py, pz, block] of feet.values()) for (let h = y + py - 1; h >= this.ground(x + px, z + pz); h--) this.b.add(x + px, h, z + pz, block);
    return this;
  }

  /** Trees from the game itself, kept clear of everything else. */
  trees(list: [number, number][], kind?: Tree): this {
    if (this.real) return this;
    const wood = this.s.wood === 'hardwood' ? 'hardwood' : this.s.wood;
    for (const [x, z] of list) {
      const y = this.ground(x, z);
      if (this.b.has(x, y, z)) continue;
      const tree = kind ?? (this.s.region === 'coast' && chance(x, 5, z) < 0.45 ? 'cypress' : (wood as Tree));
      for (const c of growTree(tree, randomFrom(x * 7919 + z * 104729 + 5))) {
        const [px, py, pz] = [x + c.x, y + c.y, z + c.z];
        const [x0, z0, x1, z1] = this.reach;
        if (px < x0 || pz < z0 || px > x1 || pz > z1) continue;
        this.b.add(px, py, pz, NAMES.get(c.block)!);
        if (this.s.snow && NAMES.get(c.block)!.endsWith('Leaves') && chance(px, py, pz, 33) < 0.75) this.b.add(px, py + 1, pz, 'snowTop', 'layer');
      }
    }
    return this;
  }
  /** Scatters trees outside the base, wherever `allowed` says. */
  woods(many: number, apart: number, allowed: (x: number, z: number) => boolean, salt = 1, kind?: Tree): this {
    const [x0, z0, x1, z1] = this.reach;
    const placed: [number, number][] = [];
    for (let i = 0; i < many * 25 && placed.length < many; i++) {
      const [x, z] = [Math.round(x0 + 3 + chance(i, 1, salt) * (x1 - x0 - 6)), Math.round(z0 + 3 + chance(i, 2, salt) * (z1 - z0 - 6))];
      if (!allowed(x, z) || this.isLane(x, z) || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < apart)) continue;
      const near = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([a, c]) => this.ground(x + a!, z + c!));
      if (Math.max(...near) - Math.min(...near) > 3) continue;
      placed.push([x, z]);
    }
    return this.trees(placed, kind);
  }
  /** Grass and flowers wherever there's bare ground. Call it last. */
  plants(thick = 1): this {
    if (this.real) return this;
    const [x0, z0, x1, z1] = this.reach;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const y = this.ground(x, z);
      if (this.isLane(x, z) || this.b.has(x, y, z) || this.b.get(x, y - 1, z)?.block !== this.s.grass) continue;
      let roll = chance(x, 8, z) / (0.35 + patchy(x, 0, z, 7, 34) * 1.4) / thick;
      for (const [plant, share] of this.s.plants) { if (roll < share) { this.b.put(x, y, z, plant, 'plant'); break; } roll -= share; }
    }
    return this;
  }
}
