// Every concept, set up to have its picture taken.
import { Matrix4, Vector3 } from 'three';
import { person, PEOPLE } from '../../src/render/people/figures';
import { STYLES } from '../../src/render/people/parts';
import { gatehouse } from '../../src/world/kit/buildings';
import { Build, chance, type Shot } from '../../src/world/kit/grid';
import { hang, lintel, roof } from '../../src/world/kit/parts';
import { furnish, type Use } from '../../src/world/kit/rooms';
import { type Style, styleFor } from '../../src/world/kit/style';
import { logGate } from '../../src/world/kit/yard';
import { draw } from '../bases/kit/draw';
import { circle, type Flat, grille, heightOn, hinge, type Hole, leaf, Pieces, pointed, round } from './pieces';

export interface Panel { label: string; shot: Shot; make(): Pieces }
/** Pictures side by side in rows. */
export interface Concept { name: string; rows: Panel[][] }

const HALF = 9 / 16;
const GROUND = { grass: 'grassTop', alpineGrass: 'alpineTop', dryGrass: 'dryTop', snow: 'snowTop', forestGrass: 'forestTop' } as const;
/** One wall, facing south with its front at z 1, with a room behind it and a strip of roof over it. */
interface Wall { s: Style; kind: 'stone' | 'timber'; n: number; tall: number; use?: Use; /** Where its upright timbers are, between the corners. */ posts?: number[]; at?: (x: number, y: number) => string | null }

/** Lights everything in the build, then draws it along with the finer parts. */
function finish(b: Build, fine: (p: Pieces) => void, dim: Pieces['dim'] = []): Pieces {
  const p = new Pieces();
  p.dim = dim;
  const { solid, cutOut, water, lamps } = draw(b);
  for (const shape of [solid, cutOut, water]) {
    if (!shape) continue;
    const [place, normal, look, light] = ['position', 'normal', 'look', 'light'].map((name) => shape.getAttribute(name)!) as [typeof shape.attributes.position, typeof shape.attributes.position, typeof shape.attributes.position, typeof shape.attributes.position];
    const index = shape.getIndex()!;
    const tint = shape === water ? [0.5, 0.66, 0.72] as const : undefined;
    for (let i = 0; i < index.count; i += 3) {
      const at = [0, 1, 2].map((k) => index.getX(i + k));
      const middle = [0, 1, 2].map((a) => at.reduce((sum, v) => sum + place!.getComponent(v, a), 0) / 3);
      const shade = dim.find(({ from, to }) => middle.every((m, a) => m > from[a]! - 0.01 && m < to[a]! + 0.01))?.by ?? 1;
      const [q, r, t] = at.map((v) => [place!.getX(v), place!.getY(v), place!.getZ(v), normal!.getX(v), normal!.getY(v), normal!.getZ(v), look!.getX(v), look!.getY(v), light!.getX(v) * shade, light!.getZ(v)]) as [number[], number[], number[]];
      p.triangle(q, r, t, look!.getZ(at[0]!), light!.getY(at[0]!), tint);
    }
  }
  p.lamps = lamps;
  // The same lamplight as the blocks get, so nothing stands out from the wall it's in.
  p.lampLight = (at, way) => Math.min(1.6, lamps.reduce((sum, l) => { const to = l.clone().sub(at); const far = to.length(); return far > 8 ? sum : sum + Math.max(0, 0.15 + (far < 0.6 ? 1 : to.dot(way) / far) * 0.85) * (1 - far / 8) ** 2 * 1.5; }, 0));
  p.build = b;
  // Land to the horizon, past the edge of the blocks.
  const { low, high } = b.bounds();
  const grass = ([...b.cells.values()].find(({ block }) => block in GROUND) ?? { block: 'grass' }).block;
  for (let x = -320; x < 320; x += 8) for (let z = -320; z < 320; z += 8) {
    // Only the parts of each square that are clear of the blocks, in case there's a ditch.
    const [x0, x1, z0, z1] = [low[0], high[0] + 1, low[2], high[2] + 1];
    const [xa, xb] = [Math.min(x + 8, Math.max(x, x0)), Math.max(x, Math.min(x + 8, x1))];
    const [za, zb] = [Math.min(z + 8, Math.max(z, z0)), Math.max(z, Math.min(z + 8, z1))];
    for (const [u0, u1, v0, v1] of [[x, xa, z, z + 8], [xb, x + 8, z, z + 8], [xa, xb, z, za], [xa, xb, zb, z + 8]] as const) if (u1 > u0 && v1 > v0) {
      p.quad([[u0, 0, v0], [u1, 0, v0], [u1, 0, v1], [u0, 0, v1]], [[0, 1, 0]], [[u0 - x, v0 - z], [u1 - x, v0 - z], [u1 - x, v1 - z], [u0 - x, v1 - z]], GROUND[grass as keyof typeof GROUND] ?? 'grassTop');
    }
  }
  fine(p);
  return p;
}
function stand(p: Pieces, who: keyof typeof PEOPLE, x: number, z: number, turn: number, y = 0): void {
  const one = person(STYLES.stout, PEOPLE[who]);
  one.position.set(x, y, z);
  one.rotation.y = turn;
  p.addGroup(one);
}
function lawn(b: Build, s: Style, x0: number, x1: number, z0: number, z1: number, lane = -1): void {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const path = Math.abs(x) <= lane - (chance(x, 0, z, 3) < 0.3 ? 1 : 0) && z > 0;
    if (!b.has(x, -1, z)) b.put(x, -1, z, path ? s.lane : s.grass);
    if (path || b.has(x, 0, z) || (Math.abs(x) <= lane + 1 && z > 0) || (Math.abs(x) < 7 && z < 9)) continue;
    let n = chance(x, 4, z, 6);
    for (const [plant, often] of s.plants) { if (n < often) { b.put(x, 0, z, plant, 'plant'); break; } n -= often; }
  }
}

const blockOf = ({ s, kind, tall, at }: Wall, x: number, y: number): string => at?.(x, y) ?? (kind === 'timber' ? s.fill : s.wall(x, y, 0, y, tall));
function house(w: Wall, lane = 1): Build {
  const { s, kind, n, tall, use = 'home', posts = [] } = w;
  const b = new Build();
  const back = -6;
  for (let x = -n; x <= n; x++) for (let z = back; z <= 0; z++) {
    b.put(x, -1, z, z < 0 && Math.abs(x) < n && z > back ? s.plank : s.rough);
    if (z > back && z < 0 && Math.abs(x) < n) { b.put(x, tall, z, s.plank).strap(x, tall, z); continue; }
    for (let y = 0; y < tall; y++) b.put(x, y, z, kind === 'timber' ? s.fill : s.wall(x, y, z, y, tall));
    b.put(x, tall, z, s.timber, 'lying', z === 0 || z === back ? 1 : 0).strap(x, tall, z);
  }
  for (let x = -n; x <= n; x++) for (let y = 0; y < tall; y++) {
    const corner = Math.abs(x) === n;
    if (kind === 'timber') {
      if (corner || posts.includes(x)) b.put(x, y, 0, s.timber);
      else if (y === 0) b.put(x, y, 0, s.timber, 'lying', 1);
      else if (posts.length ? x < Math.min(...posts) || x > Math.max(...posts) : Math.abs(x) === n - 1) b.put(x, y, 0, `${s.fill}+${s.timber}`, (x < 0) === (y % 2 === 1) ? 'braceLeft' : 'braceRight', 0);
      else b.put(x, y, 0, blockOf(w, x, y), 'half', 0);
    } else b.put(x, y, 0, corner && y % 2 ? s.smooth : blockOf(w, x, y));
  }
  furnish(b, { x0: -n + 1, z0: back + 1, x1: n - 1, z1: -1, y: 0, door: [0, -1] }, use, s, 3);
  roof(b, [-n - 1, back - 1], [n + 1, 1], (x, z) => (Math.abs(x) > n + 1 || z > 1 || z < back - 1 ? null : tall + 0.5 + (1 - z) * 0.75 + 0.5), (x, z) => (Math.abs(x) > n || z > 0 ? s.edge : s.tiles(x, z)), { snow: s.snow });
  // Iron inside the roof and its beams, as the kit does, so that only the openings are being tested.
  for (const key of b.cells.keys()) { const [x, y, z] = Build.place(key); if (y > tall) b.strap(x, y, z); }
  lawn(b, s, -26, 26, back - 24, 16, lane);
  return b;
}
const roomOf = ({ n, tall }: Wall): Pieces['dim'] => [{ from: [-n + 0.5, -0.5, -5.2], to: [n + 0.5, tall + 0.2, 0.02], by: 0.5 }];

/** Takes out the blocks an opening needs, then puts back what's left of each once it's cut to shape. */
function cutInto(b: Build, w: Wall, hole: Hole, [x0, y0, x1, y1]: [number, number, number, number], block: (x: number, y: number) => string | null = (x, y) => blockOf(w, x, y)): (p: Pieces) => void {
  const thick = w.kind === 'timber' ? HALF : 1;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) b.clear(x, y, 0);
  return (p) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const what = block(x, y); if (what) p.cut(x, y, 0, thick, what, hole, { ends: true }); } };
}
/** Boards or dressed stone down the inside of a straight opening. */
function jambs(p: Pieces, left: number, right: number, low: number, high: number, z0: number, z1: number, wide: number, block: string): void {
  for (const x of [left - wide, right]) for (let y = low, i = 0; y < high - 0.01; y += 1, i++) p.box([x - (x === right ? 0.015 : 0), y + 0.006, z0], [x + wide + (x === right ? 0 : 0.015), Math.min(high, y + 1) - 0.006, z1], block, { tone: 0.95 + chance(i, x, 1) * 0.1 });
}
const step = (b: Build, s: Style, x0: number, x1: number) => { for (let x = x0; x <= x1; x++) b.put(x, -1, 1, s.smooth).put(x, -1, 2, s.smooth); };

const look = (turn: number, up: number, far: number, at: [number, number, number] = [0.5, 1.9, 0.6], wide = 38): Shot => ({ at, turn, up, far, wide });
const shut = { label: 'Shut', swing: 0 };
const open = { label: 'Open', swing: 1 };

// --- Doors ---
const doorShot = look(16, 7, 8.8, [0.1, 1.7, 0.5]);
function plankDoor(swing: number): Panel['make'] {
  return () => {
    const s = styleFor('heartlands', 2);
    const w: Wall = { s, kind: 'timber', n: 4, tall: 4, posts: [-2, 2] };
    const b = house(w, 1);
    step(b, s, 0, 0);
    for (const y of [0, 1]) b.clear(0, y, 0);
    b.put(2, 2, 1, 'iron', 'sconce', 0);
    return finish(b, (p) => {
      jambs(p, 0.1, 0.9, 0, 2, 0, HALF + 0.12, 0.1, s.timber);
      p.box([-0.1, 1.9, 0], [1.1, 2.1, HALF + 0.14], s.timber, { across: true });
      leaf(p, hinge(0.1, 0.02, HALF, swing * 66), { wide: 0.8, top: () => 1.86, block: s.board, straps: [0.35, 1.5], ring: 0.95, brace: true });
      stand(p, 'player', -0.95, 1.9, 0.45);
    }, roomOf(w));
  };
}
function ironDoor(swing: number): Panel['make'] {
  return () => {
    const s = styleFor('highlands', 3);
    const w: Wall = { s, kind: 'stone', n: 4, tall: 4, use: 'store' };
    const b = house(w, 1);
    step(b, s, 0, 0);
    for (const y of [0, 1]) b.clear(0, y, 0);
    b.put(2, 2, 1, 'iron', 'sconce', 0);
    return finish(b, (p) => {
      jambs(p, 0.1, 0.9, 0, 1.9, 0.02, 1.1, 0.3, s.smooth);
      p.box([-0.35, 1.9, 0.02], [1.35, 2.25, 1.12], s.smooth);
      const m = hinge(0.1, 0.02, 0.72, swing * 66);
      leaf(p, m, { wide: 0.8, top: () => 1.86, block: s.board, straps: [0.3, 0.95, 1.7], studs: true, ring: 1.05, thick: 0.22, gap: [0.24, 1.25, 0.56, 1.5] });
      for (const x of [0.32, 0.4, 0.48]) p.box([x - 0.014, 1.25, -0.13], [x + 0.014, 1.5, -0.09], 'iron', { m, tone: 1.4 });
      stand(p, 'guard', -0.95, 1.9, 0.45);
    }, roomOf(w));
  };
}
function roundDoor(swing: number): Panel['make'] {
  return () => {
    const s = styleFor('heartlands', 3);
    const w: Wall = { s, kind: 'stone', n: 4, tall: 5 };
    const b = house(w, 2);
    step(b, s, -1, 1);
    // The middle of the door is on a line between two blocks, so the picture is moved half a block over.
    const curve = round(1, 2, 1);
    const cut = cutInto(b, w, { left: 0, right: 2, top: curve, bottom: 0 }, [0, 0, 1, 2]);
    return finish(b, (p) => {
      cut(p);
      p.band(curve, 0.34, 0.02, 1.12, 9, s.smooth);
      jambs(p, 0, 2, 0, 2, 0.02, 1.12, 0.34, s.smooth);
      leaf(p, hinge(0.02, 0.02, 0.7, swing * 70), { wide: 1.96, top: (x) => heightOn(curve, x + 0.02) - 0.05, block: s.plankDark, straps: [0.45, 1.25, 2.05], studs: true, ring: 1.15 });
      stand(p, 'player', -0.9, 2.2, 0.45);
    }, roomOf(w));
  };
}
function greatDoor(swing: number): Panel['make'] {
  return () => {
    const s = styleFor('coast', 4);
    const w: Wall = { s, kind: 'stone', n: 5, tall: 6, use: 'tavern' };
    const b = house(w, 2);
    step(b, s, -2, 2);
    const curve = pointed(0.5, 2.2, 1.5, 2.2);
    const cut = cutInto(b, w, { left: -1, right: 2, top: curve, bottom: 0 }, [-1, 0, 1, 4]);
    for (const x of [-4, 4]) hang(b, x, 4, 0, 0, 0, s);
    for (const x of [-4, 4]) { b.put(x, 4, 0, s.brick).put(x, 3, 0, s.brick); hang(b, x, 4, 1, 0, 0, s); }
    return finish(b, (p) => {
      cut(p);
      p.band(curve, 0.42, 0.02, 1.16, 15, s.smooth);
      jambs(p, -1, 2, 0, 2.2, 0.02, 1.16, 0.42, s.smooth);
      for (const side of [0, 1]) {
        leaf(p, hinge(side ? 1.98 : -0.98, 0.02, 0.7, (side ? -1 : 1) * swing * 72, side === 1), { wide: 1.47, top: (x) => heightOn(curve, side ? 1.98 - x : x - 0.98) - 0.05, block: s.board, straps: [0.4, 1.35, 2.3], studs: true, ring: 1.2, thick: 0.2, iron: 'brass' });
      }
      stand(p, 'player', -1.6, 2.5, 0.45);
    }, roomOf(w));
  };
}
function barsDoor(swing: number): Panel['make'] {
  return () => {
    const s = styleFor('frostlands', 3);
    const w: Wall = { s, kind: 'stone', n: 4, tall: 4, use: 'treasury' };
    const b = house(w, 1);
    step(b, s, 0, 0);
    const curve = round(0.5, 1.75, 0.5, 0.36);
    const cut = cutInto(b, w, { left: 0, right: 1, top: curve, bottom: 0 }, [0, 0, 0, 2]);
    b.put(-2, 2, 1, 'iron', 'sconce', 0);
    return finish(b, (p) => {
      cut(p);
      p.band(curve, 0.28, 0.02, 1.1, 7, s.smooth);
      jambs(p, 0, 1, 0, 1.75, 0.02, 1.1, 0.28, s.smooth);
      const m = hinge(0.03, 0.02, 0.6, swing * 66);
      for (let i = 0; i <= 5; i++) { const x = 0.04 + i * 0.172; p.tube([[x, 0.02, 0], [x, heightOn(curve, x + 0.03) - 0.07, 0]], 0.026, 'iron', { m, tone: 1.4 }); }
      for (const y of [0.1, 0.85, 1.6]) p.box([0, y - 0.045, -0.035], [0.94, y + 0.045, 0.035], 'iron', { m, tone: 1.3 });
      p.tube(curve.map(([x, y]) => [0.03 + (x - 0.03) * 0.94, y - 0.06, 0] as const), 0.03, 'iron', { m, tone: 1.4 });
      p.box([0.72, 0.72, -0.07], [0.94, 0.98, 0.07], 'iron', { m, tone: 1.7 });
      stand(p, 'player', -0.95, 1.9, 0.45);
    }, roomOf(w));
  };
}
const pair = (make: (swing: number) => Panel['make'], shot: Shot): Panel[][] => [[shut, open].map(({ label, swing }) => ({ label, shot, make: make(swing) }))];
/** The whole gatehouse shut, then the gate shut and open up close. */
const gate = (make: (open: number) => Panel['make'], far: Shot, near: Shot, [no, yes]: [string, string]): Panel[][] => [[{ label: 'The whole gatehouse', shot: far, make: make(0) }], [{ label: no, shot: near, make: make(0) }, { label: yes, shot: near, make: make(1) }]];

// --- Gatehouses ---
const GATE = round(0.5, 4, 2.5);
/** The kit's gatehouse with a smooth round arch right through it, 5 blocks wide. `front` and `back` are where it stops. */
function gateway(s: Style, options: Parameters<typeof gatehouse>[1] = {}): { b: Build; arch: (p: Pieces, half?: boolean) => void } {
  const b = gatehouse(s, options);
  const deep = 5;
  const stone = s.tier >= 3 ? s.smooth : s.rough;
  const blocks = new Map<string, string>();
  for (let z = -deep; z <= deep; z++) for (let x = -2; x <= 2; x++) for (let y = 0; y < 7; y++) {
    blocks.set(`${x},${y},${z}`, s.wall(x, y, z, y, 9));
    b.clear(x, y, z);
  }
  lintel(b, 0, 7, -deep, deep, 2, s.brick);
  for (const e of [-1, 1]) for (let x = -3; x <= 3; x++) for (let y = 0; y <= 7; y++) {
    b.clear(x, y, e * (deep + 1));
    if (Math.abs(x) === 3 && y < 4) b.put(x, y, e * (deep + 1), stone);
  }
  return { b, arch: (p, half = false) => {
    const hole = { left: -2, right: 3, top: GATE, bottom: 0 };
    for (let z = -deep; z <= deep; z++) for (let x = -2; x <= (half ? 0 : 2); x++) for (let y = 4; y < 7; y++) p.cut(x, y, z, z + 1, blocks.get(`${x},${y},${z}`)!, hole);
    if (half) return;
    for (const z of [deep + 1, -deep - 1]) p.band(GATE, 0.95, z + 0.05, z + 0.95, 13, stone);
  } };
}
const passage = (by = 0.55): Pieces['dim'] => [{ from: [-2.02, -0.02, -4.9], to: [3.02, 7.02, 5.2], by }];
const gateShot = look(20, 6, 15.5, [0.5, 3.4, 6]);
/** The whole building, from further off. */
const wholeShot = look(24, 7, 56, [0.5, 11, 2]);

function logs(swing: number): Panel['make'] {
  return () => {
    const s = styleFor('forest', 1);
    const b = new Build();
    b.join(logGate(s), 0, 0, 0);
    for (const e of [-1, 1]) for (let i = 1; i <= 2; i++) for (let y = 0; y < 5; y++) b.clear(e * 3, y, 1 + i);
    for (const e of [-1, 1]) for (let x = 7; x < 16; x++) { const h = 5 + (chance(x, e, 1, 3) < 0.4 ? 1 : 0); for (let y = -1; y < h; y++) b.put(e * x, y, 0, s.log, 'stake'); b.put(e * x, h, 0, s.log, 'tip'); }
    b.clear(-2, 5, 0).clear(2, 5, 0);
    lawn(b, s, -26, 26, -26, 18, 3);
    return finish(b, (p) => {
      for (const side of [0, 1]) {
        const m = hinge(side ? 3 : -2, 0.05, 0.75, (side ? -1 : 1) * swing * 82, side === 1);
        for (let i = 0; i < 6; i++) {
          const [x, r, high] = [0.215 + i * 0.41, 0.2, 5.1 + chance(i, side, 2) * 0.35];
          const ring = (y: number, k = 1) => Array.from({ length: 10 }, (_, j) => { const a = (j / 10) * Math.PI * 2; return [x + Math.cos(a) * r * k, y, Math.sin(a) * r * k] as const; });
          const [low, top] = [ring(0), ring(high)];
          for (let j = 0; j < 10; j++) {
            const k = (j + 1) % 10;
            const n = [j, k].map((q) => [Math.cos((q / 10) * Math.PI * 2), 0, Math.sin((q / 10) * Math.PI * 2)] as const);
            p.quad([low[j]!, low[k]!, top[k]!, top[j]!], [n[0]!, n[1]!, n[1]!, n[0]!], [[j / 10, 0], [(j + 1) / 10, 0], [(j + 1) / 10, high], [j / 10, high]], s.log, { m, tone: 0.9 + chance(i, side, 4) * 0.2 });
            p.quad([top[j]!, top[k]!, [x, high + 0.45, 0]], [[n[0]![0], 0.5, n[0]![2]], [n[1]![0], 0.5, n[1]![2]], [0, 1, 0]], [[0.2, 0.2], [0.4, 0.2], [0.3, 0.5]], s.plank, { m });
          }
        }
        for (const y of [0.9, 3.9]) { p.box([0, y - 0.16, -0.38], [2.46, y + 0.16, -0.18], s.timber, { m, across: true }); for (const x of [0.2, 0.63, 1.03, 1.45, 1.86, 2.26]) p.tube([[x, y - 0.1, 0.2], [x, y + 0.1, 0.2]], 0.05, 'rope', { m }); }
        p.plate([[0.05, 1.1], [0.35, 1.1], [2.42, 3.7], [2.1, 3.7]], -0.36, -0.2, s.timber, { m, across: true });
      }
      if (swing) { p.box([-2.2, 0, -2.1], [-1.95, 4.6, -1.85], s.timber); } 
      stand(p, 'raider', -0.2, 4, Math.PI - 0.3); stand(p, 'raiderArcher', 1.7, 4.6, Math.PI + 0.1);
      if (swing) stand(p, 'player', 1.2, -1.4, 0); 
    });
  };
}
function oak(swing: number): Panel['make'] {
  return () => {
    const s = styleFor('highlands', 2);
    const { b, arch } = gateway(s);
    lawn(b, s, -30, 30, -26, 30, 3);
    return finish(b, (p) => {
      arch(p);
      for (const side of [0, 1]) {
        const m = hinge(side ? 2.97 : -1.97, 0.03, 5.5, (side ? -1 : 1) * swing * 88, side === 1);
        const gap: [number, number, number, number] | undefined = side ? undefined : [1.15, 0.25, 2.1, 2.2];
        leaf(p, m, { wide: 2.45, top: (x) => heightOn(GATE, side ? 2.97 - x : x - 1.97) - 0.06, block: s.board, straps: [0.6, 1.9, 3.2, 4.5], studs: true, thick: 0.26, planks: 9, ...(gap && { gap }) });
        if (gap) {
          const small = m.clone().multiply(hinge(gap[0] + 0.02, gap[1] + 0.02, -0.02, swing ? 0 : 75));
          leaf(p, small, { wide: 0.9, top: () => 1.9, block: s.plankDark, straps: [0.35, 1.5], ring: 1, thick: 0.14 });
          for (const [a, z] of [[[gap[0] - 0.09, gap[1] - 0.09, gap[2] + 0.09, gap[1]], 0.06], [[gap[0] - 0.09, gap[3], gap[2] + 0.09, gap[3] + 0.09], 0.06], [[gap[0] - 0.09, gap[1], gap[0], gap[3]], 0.06], [[gap[2], gap[1], gap[2] + 0.09, gap[3]], 0.06]] as const) p.box([a[0], a[1], 0], [a[2], a[3], z], s.timber, { m, tone: 0.9 });
        }
      }
      if (swing) { stand(p, 'player', -0.3, 7.5, 0.3); stand(p, 'archer', 1.3, 6.3, 0.1); } else { stand(p, 'player', -0.3, 6.4, 0.3); stand(p, 'guard', 2.6, 7.9, -0.2); }
    }, passage());
  };
}
function portcullis(up: number): Panel['make'] {
  return () => {
    const s = styleFor('heartlands', 3);
    const { b, arch } = gateway(s);
    lawn(b, s, -30, 30, -26, 30, 3);
    return finish(b, (p) => {
      arch(p);
      const low = up * 4.35;
      grille(p, -2, 3, low + 0.02, (x) => Math.min(low + 6.6, heightOn(GATE, x)), 5.4, { wood: s.timber, every: 0.56, thick: 0.085 });
      if (up) { stand(p, 'player', -0.4, 7.6, 0.3); stand(p, 'mason', 1.5, 6.6, 0); } else { stand(p, 'raider', -0.6, 8.4, Math.PI - 0.3); stand(p, 'ramCrew', 1.4, 7.9, Math.PI + 0.2); stand(p, 'guard', 0.7, 2.6, 0); }
    }, passage());
  };
}
function drawbridge(up: number): Panel['make'] {
  return () => {
    const s = styleFor('frostlands', 3);
    const { b, arch } = gateway(s);
    for (let x = -30; x <= 30; x++) for (let z = 7; z <= 12; z++) { for (let y = -5; y <= -1; y++) b.clear(x, y, z); b.put(x, -5, z, s.rock); for (let y = -4; y <= -2; y++) b.put(x, y, z, 'water'); }
    for (let x = -30; x <= 30; x++) for (const z of [13, 6]) for (let y = -5; y <= -1; y++) if (!b.has(x, y, z)) b.put(x, y, z, y === -1 && z === 13 ? (Math.abs(x) <= 3 ? s.smooth : s.grass) : s.rough);
    for (let x = -3; x <= 3; x++) b.put(x, -1, 6, s.smooth);
    for (const x of [-4, 4]) b.put(x, -1, 13, s.smooth).put(x, 0, 13, s.smooth, 'wall').put(x, 1, 13, 'iron', 'lamp');
    lawn(b, s, -30, 30, -26, 5, -1); lawn(b, s, -30, 30, 14, 34, 3);
    return finish(b, (p) => {
      arch(p);
      const m = new Matrix4().makeTranslation(0.5, 0.0, 7.05).multiply(new Matrix4().makeRotationX(up ? -1.5 : 0));
      // Boards across the bridge, on two long beams.
      for (let i = 0; i < 14; i++) { const z = i * 0.44; p.box([-2.45, -0.18, z + 0.01], [2.45, 0, z + 0.43], s.plankDark, { m, across: true, tone: 0.88 + chance(i, 2, 2) * 0.22 }); }
      for (const x of [-1.7, 1.5]) p.box([x, -0.42, 0], [x + 0.24, -0.18, 6.1], s.timber, { m });
      for (const z of [1.2, 3.2, 5.4]) p.box([-2.47, 0, z], [2.47, 0.035, z + 0.16], 'iron', { m, across: true, tone: 1.2 });
      for (const x of [-2.3, 2.3]) {
        const end = new Vector3(x, 0.1, 5.5).applyMatrix4(m);
        const wall: [number, number, number] = [0.5 + x * 1.18, 7.45, 6.02];
        p.ring(end.x, end.y, end.z, 0.15, 0.04);
        p.chain(wall, [end.x, end.y, end.z], 0.34);
        p.box([wall[0] - 0.22, wall[1] - 0.22, 6], [wall[0] + 0.22, wall[1] + 0.22, 6.12], s.smooth); p.box([wall[0] - 0.12, wall[1] - 0.12, 6.1], [wall[0] + 0.12, wall[1] + 0.12, 6.13], 'dark');
      }
      if (up) { stand(p, 'raider', -1, 14.6, Math.PI - 0.3); stand(p, 'climber', 1.2, 15.2, Math.PI + 0.2); } else { stand(p, 'player', -0.2, 11, 0.3); stand(p, 'archer', 1.5, 9, 0.1); }
    }, passage());
  };
}
function trapFront(): Pieces {
  const s = styleFor('coast', 4);
  const { b, arch } = gateway(s);
  lawn(b, s, -34, 34, -26, 34, 3);
  return finish(b, (p) => {
    arch(p);
    grille(p, -2, 3, 3.9, (x) => heightOn(GATE, x), 4.5, { every: 0.5 });
    for (const side of [0, 1]) leaf(p, hinge(side ? 2.97 : -1.97, 0.03, -3.4, 0, side === 1), { wide: 2.45, top: (x) => heightOn(GATE, side ? 2.97 - x : x - 1.97) - 0.06, block: s.board, straps: [0.6, 1.9, 3.2, 4.5], studs: true, thick: 0.26, planks: 9, iron: 'brass' });
    stand(p, 'raider', -0.7, 7.4, Math.PI - 0.2); stand(p, 'sapper', 1.2, 8.2, Math.PI + 0.2); stand(p, 'raider', 0.9, 2.4, Math.PI);
  }, passage(0.5));
}
function trapInside(): Pieces {
  const s = styleFor('coast', 4);
  const { b, arch } = gateway(s);
  // Cut in half along the middle, to see inside.
  for (const key of [...b.cells.keys()]) { const [x, y, z] = Build.place(key); if (y !== -1 && (x > 0 || y > 15 || z > 9)) b.cells.delete(key); }
  const holes = [-2, 1];
  for (const z of holes) for (const y of [7, 8, 9]) b.clear(0, y, z);
  for (let z = -18; z <= 22; z++) for (let x = -20; x <= 20; x++) if (!b.has(x, -1, z)) b.put(x, -1, z, Math.abs(x) <= 2 ? s.lane : s.grass);
  return finish(b, (p) => {
    arch(p, true);
    for (const z of [4.5, -4.5]) grille(p, -2, 1, 0.02, (x) => heightOn(GATE, x), z, { every: 0.5 });
    for (const z of [4.1, -4.9]) p.box([-1.9, 7, z + 0.3], [1, 8.9, z + 0.5], 'dark');
    for (const z of [4.5, -4.5]) for (const x of [-1.2, 0.3]) p.chain([x, 9, z], [x, 5.9 + (x > 0 ? 0.5 : -0.4), z], 0.3);
    leaf(p, hinge(-1.97, 0.03, -3.2, 0), { wide: 2.45, top: (x) => heightOn(GATE, x - 1.97) - 0.06, block: s.board, straps: [0.6, 1.9, 3.2, 4.5], studs: true, thick: 0.26, planks: 9, iron: 'brass' });
    for (const z of [-2, 1]) for (let i = 0; i < 4; i++) { const at = [0.5 + chance(i, z, 1) * 0.3, 6.6 - i * 1.15, z + 0.3 + chance(i, z, 2) * 0.4] as const; p.box([at[0] - 0.14, at[1] - 0.14, at[2] - 0.14], [at[0] + 0.14, at[1] + 0.14, at[2] + 0.14], s.rough); }
    stand(p, 'raider', -0.6, 2.9, 2.4); stand(p, 'raiderArcher', -0.9, -0.3, 2.9); stand(p, 'raider', 0.1, -1.5, 3.4); stand(p, 'sapper', 0.2, 6.9, Math.PI);
    stand(p, 'archer', -0.6, 2.4, Math.PI / 2, 10); stand(p, 'mason', -0.5, -0.7, Math.PI / 2, 10);
  }, [{ from: [-2.02, -0.02, -4.9], to: [1.4, 7.02, 5], by: 0.72 }]);
}

// --- Windows ---
interface Kit { stone: Style; timber: Style }
const kit: Kit = { stone: styleFor('heartlands', 3), timber: styleFor('heartlands', 2) };
const walls = (n: number, tall: number, posts: number[] = []): { label: string; w: Wall }[] => [{ label: 'In stone', w: { s: kit.stone, kind: 'stone', n, tall } }, { label: 'In timber and plaster', w: { s: kit.timber, kind: 'timber', n, tall, posts } }];
/** Glass in any outline, with lead between the panes. */
const glaze = (p: Pieces, outline: readonly Flat[], z: number, lit = true) => p.plate(outline, z - 0.02, z + 0.02, lit ? 'leadedLit' : 'leaded', { glow: lit ? 0.5 : 0 });
const front = (w: Wall) => (w.kind === 'timber' ? HALF : 1);
const trim = (w: Wall) => (w.kind === 'timber' ? w.s.timber : w.s.smooth);
function sill(p: Pieces, w: Wall, x0: number, x1: number, y: number): void {
  const f = front(w);
  p.box([x0 - 0.3, y - 0.2, f - 0.3], [x1 + 0.3, y, f + 0.24], trim(w), { across: true });
  p.box([x0 - 0.15, y - 0.32, f - 0.3], [x1 + 0.15, y - 0.2, f + 0.13], trim(w), { across: true, tone: 0.9 });
}
function roundTopped(w: Wall): Pieces {
  const b = house(w, -1);
  const curve = round(1, 3, 1);
  const cut = cutInto(b, w, { left: 0, right: 2, top: curve, bottom: 1 }, [0, 1, 1, 3]);
  return finish(b, (p) => {
    cut(p);
    const f = front(w);
    glaze(p, [[0, 1], [2, 1], ...[...curve].reverse()], f * 0.5);
    p.band(curve, 0.3, f * 0.3, f + 0.1, w.kind === 'timber' ? 5 : 9, trim(w));
    jambs(p, 0, 2, 1, 3, f * 0.3, f + 0.1, 0.3, trim(w));
    p.box([0.93, 1, f * 0.4], [1.07, 3, f * 0.75], trim(w)); p.box([0, 2.94, f * 0.4], [2, 3.06, f * 0.75], trim(w), { across: true });
    for (const side of [0.5, 1.5]) p.band(round(side, 3.03, 0.43), -0.07, f * 0.42, f * 0.7, 5, trim(w));
    sill(p, w, 0, 2, 1);
  }, roomOf(w));
}
function pointedWindow(w: Wall): Pieces {
  const b = house(w, -1);
  const curve = pointed(0.5, 3, 1.5, 2.4);
  const cut = cutInto(b, w, { left: -1, right: 2, top: curve, bottom: 1 }, [-1, 1, 1, 5]);
  return finish(b, (p) => {
    cut(p);
    const f = front(w);
    const [a, z] = [f * 0.4, f * 0.75];
    glaze(p, [[-1, 1], [2, 1], ...[...curve].reverse()], f * 0.5);
    p.band(curve, 0.32, f * 0.3, f + 0.12, w.kind === 'timber' ? 8 : 14, trim(w));
    jambs(p, -1, 2, 1, 3, f * 0.3, f + 0.12, 0.32, trim(w));
    // Two smaller arches side by side, with a ring above them.
    p.box([0.43, 1, a], [0.57, 3.35, z], trim(w));
    for (const x of [-0.25, 1.25]) p.band(pointed(x, 2.75, 0.68, 0.95), 0.09, a, z, 6, trim(w));
    p.band(circle(0.5, 4.17, 0.44), 0.1, a, z, 8, trim(w));
    for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2 + Math.PI / 4; p.band(circle(0.5 + Math.cos(t) * 0.22, 4.17 + Math.sin(t) * 0.22, 0.17, 24), 0.045, a, z, 4, trim(w), { gap: 0 }); }
    for (const y of [2]) p.box([-1, y - 0.05, a], [2, y + 0.05, z - 0.06], trim(w), { across: true });
    sill(p, w, -1, 2, 1);
  }, roomOf(w));
}
function roseWindow(w: Wall): Pieces {
  const b = house(w, -1);
  const ring = circle(0.5, 2.5, 1.5);
  const [top, bottom] = [ring.slice(0, 37), ring.slice(36)];
  const cut = cutInto(b, w, { left: -1, right: 2, top, bottom }, [-1, 1, 1, 3]);
  return finish(b, (p) => {
    cut(p);
    const f = front(w);
    const [a, z] = [f * 0.4, f * 0.75];
    glaze(p, ring.slice(0, -1), f * 0.5);
    p.band(ring, 0.3, f * 0.3, f + 0.12, w.kind === 'timber' ? 9 : 17, trim(w), { gap: w.kind === 'timber' ? 0.002 : 0.012 });
    p.band(circle(0.5, 2.5, 0.36), 0.12, a, z, 8, trim(w));
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4 + Math.PI / 8;
      const m = new Matrix4().makeTranslation(0.5, 2.5, 0).multiply(new Matrix4().makeRotationZ(t));
      p.box([0.45, -0.05, a], [1.5, 0.05, z], trim(w), { m, across: true });
      const u = t + Math.PI / 8;
      p.band(circle(0.5 + Math.cos(u) * 1.12, 2.5 + Math.sin(u) * 1.12, 0.3, 24), 0.06, a, z - 0.03, 6, trim(w), { gap: 0 });
    }
  }, roomOf(w));
}
function bayWindow(w: Wall): Pieces {
  const b = house(w, -1);
  for (let x = -1; x <= 1; x++) for (let y = 1; y <= 3; y++) b.clear(x, y, 0);
  const wood = w.kind === 'timber' ? w.s.timber : w.s.smooth;
  return finish(b, (p) => {
    const f = front(w);
    // Seen from above: straight sides that curve round to the front.
    const plan = round(0.5, f - 0.1, 1.5, 1.25, 6);
    const flat = (points: readonly Flat[], y0: number, y1: number, block: string, options = {}) => p.plate(points.map(([x, z]) => [x, -z] as const), y0, y1, block, { m: new Matrix4().makeRotationX(-Math.PI / 2), ...options });
    const grown = (by: number) => round(0.5, f - 0.1, 1.5 + by, 1.25 + by, 6);
    flat(grown(0.1), 0.85, 1.05, wood); flat(grown(0), 1.05, 1.75, w.kind === 'timber' ? w.s.fill : w.s.brick); flat(grown(0.08), 1.75, 1.87, wood); flat(grown(0.08), 3.6, 3.8, wood);
    // It narrows to nothing underneath, so it looks held up.
    for (let i = 0; i < 6; i++) flat(round(0.5, f - 0.1, 1.5 * (1 - (i + 1) / 7) ** 0.7, 1.25 * (1 - (i + 1) / 7) ** 0.7, 6), 0.85 - (i + 1) * 0.13, 0.85 - i * 0.13, wood, { tone: 1 - i * 0.03 });
    for (let i = 0; i < 6; i++) {
      const [[ax, az], [bx, bz]] = [plan[i]!, plan[i + 1]!];
      const long = Math.hypot(bx - ax, bz - az);
      const m = new Matrix4().makeTranslation(ax, 0, az).multiply(new Matrix4().makeRotationY(-Math.atan2(bz - az, bx - ax)));
      p.plate([[0.05, 1.87], [long - 0.05, 1.87], [long - 0.05, 3.6], [0.05, 3.6]], -0.03, 0.01, 'leadedLit', { m, glow: 0.5 });
      p.box([-0.06, 1.87, -0.08], [0.06, 3.6, 0.07], wood, { m }); p.box([long - 0.06, 1.87, -0.08], [long + 0.06, 3.6, 0.07], wood, { m });
      p.box([0, 2.95, -0.05], [long, 3.03, 0.05], wood, { m, across: true });
      // A little tiled roof, leaning back to the wall.
      for (let k = 0; k < 4; k++) {
        const size = (t: number) => round(0.5, f - 0.1, 1.72 * (1 - t) + 0.25 * t, 1.47 * (1 - t) + 0.05 * t, 6);
        const [low, high] = [size(k / 4), size((k + 1) / 4 + 0.03)];
        const [y0, y1] = [3.8 + k * 0.26, 3.8 + (k + 1) * 0.26];
        const q = [[low[i]![0], y0 + 0.06, low[i]![1]], [low[i + 1]![0], y0 + 0.06, low[i + 1]![1]], [high[i + 1]![0], y1 + 0.02, high[i + 1]![1]], [high[i]![0], y1 + 0.02, high[i]![1]]] as const;
        const n = new Vector3().crossVectors(new Vector3(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]), new Vector3(q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2])).normalize();
        if (n.y < 0) n.negate();
        p.quad(q, [[n.x, n.y, n.z]], [[i * 0.5, k * 0.5], [i * 0.5 + 0.5, k * 0.5], [i * 0.5 + 0.5, k * 0.5 + 0.5], [i * 0.5, k * 0.5 + 0.5]], w.s.roof);
      }
    }
    flat(grown(0.22), 3.8, 3.86, w.s.edge);
  }, roomOf(w));
}
function slit(inside: boolean): Pieces {
  const s = styleFor('heartlands', 3);
  const w: Wall = { s, kind: 'stone', n: 4, tall: 5, use: 'lookout' };
  const b = house(w, -1);
  for (let y = 1; y <= 3; y++) b.clear(0, y, 0);
  if (inside) for (const key of [...b.cells.keys()]) { const [x, y, z] = Build.place(key); if (z < -2 && y > -1 && Math.abs(x) < 9) b.cells.delete(key); }
  return finish(b, (p) => {
    // Narrow outside and wide inside, so a defender can aim to either side.
    const cross: Flat[] = [[0.43, 1.35], [0.57, 1.35], [0.57, 2.2], [0.8, 2.2], [0.8, 2.34], [0.57, 2.34], [0.57, 3.15], [0.43, 3.15], [0.43, 2.34], [0.2, 2.34], [0.2, 2.2], [0.43, 2.2]];
    for (let y = 1; y <= 3; y++) {
      const part = (low: number, high: number) => cross.length && p.plate([[0, low], [1, low], [1, high], [0, high]], 0.8, 1, s.wall(0, y, 0, y, 5), { shift: [0, -y] });
      if (y === 1) { part(1, 1.35); p.box([0, 1.35, 0.8], [0.43, 2, 1], s.smooth); p.box([0.57, 1.35, 0.8], [1, 2, 1], s.smooth); }
      if (y === 2) { for (const [x0, x1] of [[0, 0.43], [0.57, 1]] as const) { p.box([x0, 2, 0.8], [x1, 2.2, 1], s.smooth); p.box([x0, 2.34, 0.8], [x1, 3, 1], s.smooth); } p.box([0, 2.2, 0.8], [0.2, 2.34, 1], s.smooth); p.box([0.8, 2.2, 0.8], [1, 2.34, 1], s.smooth); }
      if (y === 3) { p.box([0, 3, 0.8], [0.43, 3.15, 1], s.smooth); p.box([0.57, 3, 0.8], [1, 3.15, 1], s.smooth); p.box([0, 3.15, 0.8], [1, 4, 1], s.smooth); }
      p.quad([[0, y, 0], [0, y + 1, 0], [0.4, y + 1, 0.8], [0.4, y, 0.8]], [[0.89, 0, -0.45]], [[0, 0], [0, 1], [0.9, 1], [0.9, 0]], s.smooth, { tone: 0.9 });
      p.quad([[1, y, 0], [1, y + 1, 0], [0.6, y + 1, 0.8], [0.6, y, 0.8]], [[-0.89, 0, -0.45]], [[0, 0], [0, 1], [0.9, 1], [0.9, 0]], s.smooth, { tone: 0.9 });
    }
    p.box([-0.12, 0.86, 0.95], [1.12, 1.02, 1.14], s.smooth);
    if (inside) stand(p, 'archer', -0.35, -1.5, 0.25);
    else stand(p, 'raider', 2.1, 3, 2.7);
  }, inside ? [] : roomOf(w));
}
const both = (make: (w: Wall) => Pieces, n: number, tall: number, shot: Shot, posts: number[] = []): Panel[][] => [walls(n, tall, posts).map(({ label, w }) => ({ label, shot, make: () => make(w) }))];

// --- How the curve fills in ---
const ROUND = circle(0.5, 2.5, 1.5);
const CIRCLE: Hole = { left: -1, right: 2, top: ROUND.slice(0, 37), bottom: ROUND.slice(36) };
/** The same round window each time, in a wall where the blocks on the left have been swapped and one on the right is gone. */
function fillIn(w: Wall, { changed = false, copies = false }: { changed?: boolean; copies?: boolean }): Pieces {
  const swapped = 'basaltBrick';
  const before = w.at;
  const b = house(w, -1);
  const block = (x: number, y: number): string | null => {
    // Copying goes by the block beside it. The ones in the middle copy the one above or below.
    if (copies) return x === 0 ? blockOf({ ...w, at: before }, 0, y === 1 ? 0 : 4) : changed && x < 0 ? swapped : blockOf({ ...w, at: before }, x < 0 ? -2 : 2, y);
    return blockOf(w, x, y);
  };
  const cut = cutInto(b, w, CIRCLE, [-1, 1, 1, 3], block);
  if (changed) {
    for (let y = 0; y <= 4; y++) for (const x of [-2, -3]) b.put(x, y, 0, swapped);
    b.clear(2, 3, 0);
  }
  return finish(b, (p) => {
    cut(p);
    const f = front(w);
    glaze(p, ROUND.slice(0, -1), f * 0.45);
    p.band(ROUND, -0.13, f * 0.3, f * 0.7, 12, w.s.timber);
    p.box([0.45, 1.05, f * 0.34], [0.55, 3.95, f * 0.66], w.s.timber); p.box([-0.95, 2.45, f * 0.34], [1.95, 2.55, f * 0.66], w.s.timber, { across: true });
  }, roomOf(w));
}
/** Curved blocks put in one at a time round a hole, each made of whatever was picked. */
function byHand(w: Wall, { x0 = -1, x1 = 1, broken = false }: { x0?: number; x1?: number; broken?: boolean } = {}): Pieces {
  const b = house(w, -1);
  const [y0, y1] = [1, 3];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) b.clear(x, y, 0);
  return finish(b, (p) => {
    const f = front(w);
    const quarter = (right: boolean, high: boolean): Hole => {
      const [cx, cy] = [right ? x1 : x0 + 1, high ? y1 : y0 + 1];
      const ring = circle(cx, cy, 1);
      return high ? { left: x0, right: x1 + 1, top: ring.slice(0, 37), bottom: -9 } : { left: x0, right: x1 + 1, top: 99, bottom: ring.slice(36) };
    };
    const block = w.kind === 'timber' ? w.s.timber : w.s.smooth;
    for (const right of [false, true]) for (const high of [false, true]) if (!(broken && right && high)) p.cut(right ? x1 : x0, high ? y1 : y0, 0, f + 0.06, block, quarter(right, high), { ends: true });
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const [right, high] = [x === x1, y === y1];
      const corner = (x === x0 || x === x1) && (y === y0 || y === y1) && !(broken && right && high);
      const middle: Flat = [right ? x : x + 1, high ? y : y + 1];
      const arc = Array.from({ length: 13 }, (_, i): Flat => { const a = (i / 12) * (Math.PI / 2); return [middle[0] + Math.cos(a) * (right ? 1 : -1), middle[1] + Math.sin(a) * (high ? 1 : -1)]; });
      glaze(p, corner ? [middle, ...arc] : [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], f * 0.45);
      // A bar between each pane, because each is a block of its own.
      if (x < x1) p.box([x + 0.96, y, f * 0.34], [x + 1.04, y + 1, f * 0.56], w.s.timber);
      if (y < y1) p.box([x, y + 0.96, f * 0.34], [x + 1, y + 1.04, f * 0.56], w.s.timber, { across: true });
    }
  }, roomOf(w));
}
const fillShot = look(13, 3, 9.2, [0.5, 2.45, 0.6]);
const laterShot = look(13, 3, 8.6, [0.3, 2.35, 0.6]);
const [brick, plaster] = walls(5, 5, [-4, 4]).map(({ w }) => w) as [Wall, Wall];
const fills = (now: (w: Wall) => Pieces, label: string, later: () => Pieces): Panel[][] => [[{ label: 'In stone', shot: fillShot, make: () => now(brick) }, { label: 'In plaster', shot: fillShot, make: () => now(plaster) }], [{ label, shot: laterShot, make: later }]];
const LATER = 'Later: darker stone on the left, and a block broken on the right';

export const CONCEPTS: Concept[] = [
  { name: 'Plank door', rows: pair(plankDoor, doorShot) },
  { name: 'Iron-bound door', rows: pair(ironDoor, doorShot) },
  { name: 'Round-topped door', rows: pair(roundDoor, look(16, 7, 9.8, [0.45, 2, 0.5])) },
  { name: 'Great double doors', rows: pair(greatDoor, look(14, 6, 12.6, [0.2, 2.7, 0.5])) },
  { name: 'Barred door', rows: pair(barsDoor, doorShot) },
  { name: 'Log gate', rows: gate(logs, look(22, 9, 30, [0.5, 4.6, 0]), look(16, 7, 15, [0.5, 3.1, 1]), ['Shut', 'Open']) },
  { name: 'Oak gates with a small door', rows: gate(oak, wholeShot, gateShot, ['Shut, with the small door open', 'Open']) },
  { name: 'Portcullis', rows: gate(portcullis, wholeShot, gateShot, ['Down', 'Up']) },
  { name: 'Drawbridge', rows: gate((open) => drawbridge(1 - open), look(26, 10, 56, [0.5, 10.4, 4]), look(26, 13, 23, [0.5, 2.6, 8]), ['Up', 'Down']) },
  { name: 'Double gate trap', rows: [[{ label: 'The whole gatehouse', shot: look(24, 7, 78, [0.5, 17, 2]), make: trapFront }], [{ label: 'Cut in half, to see inside', shot: look(76, 9, 19, [0, 5.4, 0.8]), make: trapInside }]] },
  { name: 'Round-topped window', rows: both(roundTopped, 4, 5, look(16, 3, 8, [1, 2.45, 0.6]), [-2, 3]) },
  { name: 'Pointed window', rows: both(pointedWindow, 5, 7, look(16, 3, 10.4, [0.5, 3.3, 0.6]), [-3, 3]) },
  { name: 'Round window', rows: both(roseWindow, 5, 5, look(16, 3, 8.8, [0.5, 2.45, 0.6]), [-3, 3]) },
  { name: 'Bay window', rows: both(bayWindow, 5, 5, look(30, 5, 9.6, [0.6, 2.5, 1]), [-3, 3]) },
  { name: 'Arrow slit', rows: [[{ label: 'From outside', shot: look(14, 3, 8, [0.5, 2.2, 0.6]), make: () => slit(false) }, { label: 'From inside', shot: look(196, 12, 5.6, [0.3, 1.9, 0]), make: () => slit(true) }]] },
  { name: 'Cut into your wall', rows: fills((w) => fillIn(w, {}), LATER, () => fillIn(brick, { changed: true })) },
  { name: 'Copies the blocks beside it', rows: fills((w) => fillIn(w, { copies: true }), LATER, () => fillIn(brick, { copies: true, changed: true })) },
  { name: 'Curved blocks you place yourself', rows: fills((w) => byHand(w), 'Later: made wider, with one corner broken', () => byHand(brick, { x0: -2, x1: 1, broken: true })) },
];
