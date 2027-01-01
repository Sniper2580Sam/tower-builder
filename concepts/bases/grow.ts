// Makes a whole base from a seed. The same seed always gives the same base, and no two seeds give the same one. The
// region only changes what it is made of, so the same seed somewhere else is the same base in other materials.
import { randomFrom } from '../../src/world/noise';
import { curtain, gatehouse, greatHall, house, keep, squareTower, towerHouse } from './kit/buildings';
import { Build, type Spot, turn, type Way, WAYS } from './kit/grid';
import { palisade, roundTower } from './kit/parts';
import { ease, hills, ledges, outside, Site } from './kit/site';
import { REGIONS, type Region, type Style, styleFor, type Taste, type Tier } from './kit/style';
import * as yard from './kit/yard';

type Flat = [number, number];
export interface Grown { build: Build; /** How far it reaches each way, for pointing a camera at it. */ size: Flat; facts: string[]; /** Where the road comes in from, and a place to stand just inside each building. */ road: Spot; inside: { name: string; at: Spot }[] }

const CLOTHS = ['Red', 'Blue', 'Green', 'Gold', 'Black'] as const;
/** Roofs and plasters that suit each region, besides its usual ones. */
const ROOFS: Record<Region, string[]> = { heartlands: ['terracotta', 'terracotta', 'thatch', 'slate'], highlands: ['slate', 'slate', 'shakes'], coast: ['clay', 'clay', 'terracotta'], frostlands: ['shakes', 'slate'], badlands: ['clay', 'thatch', 'shakes'], forest: ['barkRoof', 'barkRoof', 'thatch', 'shakes'] };
const PLASTERS: Record<Region, string[]> = { heartlands: ['plasterCream', 'plasterWhite', 'plasterOchre'], highlands: ['plasterWhite', 'plasterCream'], coast: ['plasterOchre', 'plasterCream', 'plasterRose'], frostlands: ['plasterCream', 'plasterWhite'], badlands: ['plasterRose', 'plasterOchre'], forest: ['plasterCream', 'plasterOchre'] };

/**
 * The biome a base builds in: whichever covers most of the ground inside its walls, so a base on a border is all one
 * style. If two are exactly even, the one at the middle wins. `biomeAt` comes from the real world.
 */
export function mostlyIn<B>(shape: Flat[], biomeAt: (x: number, z: number) => B): B {
  const [xs, zs] = [shape.map(([x]) => x), shape.map(([, z]) => z)];
  const counts = new Map<B, number>();
  for (let x = Math.min(...xs); x <= Math.max(...xs); x++) for (let z = Math.min(...zs); z <= Math.max(...zs); z++) {
    if (outside(shape, x, z) > 0) continue;
    const biome = biomeAt(x, z);
    counts.set(biome, (counts.get(biome) ?? 0) + 1);
  }
  const most = Math.max(0, ...counts.values());
  const middle = biomeAt(Math.round((Math.min(...xs) + Math.max(...xs)) / 2), Math.round((Math.min(...zs) + Math.max(...zs)) / 2));
  return (counts.get(middle) ?? 0) === most ? middle : ([...counts].find(([, n]) => n === most)?.[0] ?? middle);
}

const made = (fill: (b: Build) => void) => { const b = new Build(); fill(b); return b; };

const dice = (from: number) => {
  const random = randomFrom(from);
  for (let i = 0; i < 5; i++) random();
  return { random, between: (a: number, b: number) => a + Math.floor(random() * (b - a + 1)), maybe: (odds: number) => random() < odds };
};

/**
 * The line of a base's walls, as corners in order: a ring of logs, or a box with its corners cut in steps. A and C are
 * how far it reaches east and south. It doesn't depend on the biome, so use it with mostlyIn to choose one for grow.
 */
export function outline(seed: number, tier: Tier): { shape: Flat[]; A: number; C: number } {
  const { random, between, maybe } = dice(seed * 6007 + tier * 211 + 3);
  const [A, C] = [[17, 16], [29, 27], [40, 35], [56, 48]][tier - 1]!.map((v) => Math.round(v * (0.85 + random() * 0.35))) as Flat;
  const shape = tier === 1 ? wobbly() : stepped();
  function wobbly(): Flat[] {
    const n = between(8, 11);
    const spin = random() * 0.5;
    return Array.from({ length: n }, (_, i) => { const a = ((i + spin) / n) * Math.PI * 2; const r = 0.85 + random() * 0.3; return [Math.round(Math.sin(a) * (A + 2) * r), Math.round(Math.cos(a) * (C + 2) * r)] as Flat; });
  }
  function stepped(): Flat[] {
    const unit = tier === 2 ? 7 : 9;
    // Clockwise from the south-west, as seen from above with south at the bottom.
    const corners: [number, number][] = [[-1, 1], [-1, -1], [1, -1], [1, 1]];
    const out: Flat[] = [];
    corners.forEach(([sx, sz], i) => {
      const steps = maybe(sz < 0 ? 0.7 : 0.35) ? between(1, tier >= 3 ? 2 : 1) : 0;
      const [w, d] = [unit + between(0, 3), unit + between(0, 4)];
      const [cx, cz] = [sx * A, sz * C];
      const points: Flat[] = [];
      for (let k = 0; k <= steps; k++) {
        points.push([cx - sx * w * k, cz - sz * d * (steps - k)]);
        if (k < steps) points.push([cx - sx * w * (k + 1), cz - sz * d * (steps - k)]);
      }
      // Points run from the side wall to the end wall. Turn them round on every other corner.
      out.push(...(i % 2 === 0 ? points.reverse() : points));
    });
    return out;
  }
  return { shape, A, C };
}

export function grow(seed: number, tier: Tier, region: Region): Grown {
  const { random, between, maybe } = dice(seed * 7919 + tier * 101 + 17);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const facts: string[] = [];

  // What this clan likes. Parts of the base can be older, built a tier lower.
  const taste: Taste = { cloth: pick(CLOTHS), roof: pick(ROOFS[region]), plaster: pick(PLASTERS[region]) };
  const s = styleFor(region, tier, taste);
  const older = styleFor(region, Math.max(tier === 1 ? 1 : 2, tier - 1) as Tier, { ...taste, roof: maybe(0.5) ? REGIONS[region].poorRoof : taste.roof! });
  const mixed = (odds: number) => (maybe(odds) ? older : s);
  facts.push(`${taste.cloth} banners`);

  // 1. The outline.
  const { shape, A, C } = outline(seed, tier);
  const inside = (x: number, z: number) => outside(shape, x, z);

  // 2. Which way in, and the lie of the land.
  const front = tier === 1 ? null : longestSouth();
  function longestSouth(): { z: number; x0: number; x1: number } {
    let best = { z: C, x0: 0, x1: 0 };
    shape.forEach(([ax, az], i) => { const [bx, bz] = shape[(i + 1) % shape.length]!; if (az === bz && az === C && Math.abs(bx - ax) > best.x1 - best.x0) best = { z: az, x0: Math.min(ax, bx), x1: Math.max(ax, bx) }; });
    return best;
  }
  const gateHalf = tier === 2 ? 11 : tier === 3 ? 12 : 15;
  const gateAt: Flat = front ? [between(front.x0 + gateHalf + 2, Math.max(front.x0 + gateHalf + 2, front.x1 - gateHalf - 2)), C] : [between(-3, 3), 0];
  if (!front) { let z = 0; while (inside(gateAt[0], z) < 0) z++; gateAt[1] = z; }
  const [gx, gz] = gateAt;

  const setting = pick(tier === 1 ? ['knoll', 'hollow', 'knoll'] : tier === 2 ? ['hill', 'plain', 'ridge'] : ['river', 'crag', 'hill', 'moat'] as const);
  const rise = tier >= 3 || (tier === 2 && maybe(0.45)) ? between(4, tier >= 3 ? 7 : 5) : 0;
  const terraceZ = rise ? Math.round(C * (-0.18 + random() * 0.3)) : -999;
  const stairX = rise ? Math.max(-A + 14, Math.min(A - 14, gx + between(-8, 8))) : 0;
  const level = (x: number, z: number) => {
    if (!rise || z > terraceZ + rise) return 0;
    if (z <= terraceZ) return rise;
    return Math.abs(x - stairX) <= 3 ? terraceZ + rise - z : 0;
  };
  facts.push({ knoll: 'on a knoll', hollow: 'in a clearing', hill: 'on a hill', plain: 'behind a ditch', ridge: 'on a ridge', river: 'above a river', crag: 'on a crag', moat: 'inside a moat' }[setting]!);
  if (rise) facts.push('two levels');

  const margin = tier === 1 ? 17 : tier === 2 ? 24 : setting === 'river' || setting === 'moat' ? 34 : 27;
  const far = { x: Math.max(...shape.map(([x]) => Math.abs(x))) + margin, z: Math.max(...shape.map(([, z]) => Math.abs(z))) + margin };
  const onRoad = (x: number, z: number) => z > gz - 2 && Math.abs(x - gx - Math.sin((z - gz) / 11) * 2.5 * ease(6, 20, z - gz)) < 4;
  const bend = random() * 9;
  const river = (x: number, z: number) => Math.abs(z - gz - 16 - Math.sin((x + bend * 7) / 17) * 3);
  const water = (x: number, z: number): number => {
    if (setting === 'river') return river(x, z) - 6;
    if (setting === 'moat') { const d = inside(x, z); return Math.abs(d - 11) - 5; }
    return 99;
  };
  // A bridge runs from the gate to where the far bank is level ground again.
  const bridged = setting === 'river' || setting === 'moat';
  let landing = gz + 10;
  while (bridged && landing < far.z - 6 && [-3, 0, 3].some((i) => water(gx + i, landing) < 5)) landing++;
  const site = new Site(s, [-far.x, -far.z, far.x, far.z], (x, z) => {
    const d = inside(x, z);
    if (d < (tier === 1 ? 1.5 : 3.6)) return level(x, z);
    const behind = rise && z <= terraceZ ? rise : 0;
    const roll = hills(x + seed * 37, z - seed * 53, 22, 41) * (setting === 'crag' ? 6 : 3) * ease(6, 22, d);
    const fall = setting === 'knoll' || setting === 'hill' ? 5 : setting === 'ridge' ? 3 + 10 * ease(0, C, -z) : setting === 'crag' ? 3 + 17 * Math.max(ease(C * 0.6, -C * 0.4, z), ease(A, A + 22, Math.abs(x)) * 0.5) : setting === 'hollow' ? -2.5 : 2;
    let h = behind * (1 - ease(4, 18, d)) - fall * ease(4, tier === 1 ? 13 : 24, d) + roll;
    if (setting === 'crag') h = ledges(h, 4, 0.5);
    if (setting === 'plain' && !onRoad(x, z)) h -= 4 * ease(4.5, 6, d) * (1 - ease(9, 11, d));
    const wet = water(x, z);
    if (bridged && z > gz + 10) h *= Math.max(ease(0, 9, z - landing), ease(5, 14, Math.abs(x - gx)));
    return wet < 5 ? Math.min(h, -10 + Math.max(0, h + 10) * ease(0, 5, wet)) : h;
  }, -4, (x, z) => water(x, z) < 5);

  // 3. Where things stand. Every building claims its ground, and nothing may overlap.
  const taken = new Map<string, string>();
  const claim = (x: number, z: number, by: string) => taken.set(`${x},${z}`, by);
  const isFree = (x: number, z: number) => !taken.has(`${x},${z}`);
  const wallRoom = tier === 1 ? 2 : 4;
  const footprints = new Map<Build, Flat[][]>();
  const footprint = (piece: Build, way: Way): Flat[] => {
    let turned = footprints.get(piece);
    if (!turned) {
      const flat = new Set<string>();
      for (const key of piece.cells.keys()) { const [x, y, z] = Build.place(key); if (y >= 0 && y < 5) flat.add(`${x},${z}`); }
      const first = [...flat].map((k) => k.split(',').map(Number) as Flat);
      turned = [first];
      for (let i = 1; i < 4; i++) turned.push(turned[i - 1]!.map(([x, z]) => [z, -x] as Flat));
      footprints.set(piece, turned);
    }
    return turned[way]!;
  };
  const at = (x: number, z: number, way: number, [dx, dz]: Flat): Flat => { for (let i = 0; i < turn(way, 0); i++) [dx, dz] = [dz, -dx]; return [x + dx, z + dz]; };
  const fits = (piece: Build, x: number, z: number, way: Way, gap: number) => {
    const base = level(x, z);
    for (const [dx, dz] of footprint(piece, way)) for (const [i, k] of gap ? [[0, 0], [gap, 0], [-gap, 0], [0, gap], [0, -gap]] : [[0, 0]]) {
      const [px, pz] = [x + dx + i!, z + dz + k!];
      if (!isFree(px, pz) || inside(px, pz) > -wallRoom || level(px, pz) !== base) return false;
    }
    return true;
  };
  /** `door` is the ground in front of it, and `inner` is a place to stand inside. */
  interface Placed { name: string; piece: Build; x: number; z: number; way: Way; inner?: Spot }
  const placed: Placed[] = [];
  const put = (name: string, piece: Build, x: number, z: number, way: Way, door?: Flat, inner?: Spot): boolean => {
    const real = door && at(x, z, way, door);
    if (real) {
      const path = walk(real, footprint(piece, way).map(([dx, dz]) => `${x + dx},${z + dz}`));
      if (!path) return false;
      for (const [px, pz] of path) claim(px, pz, 'path');
      paths.push(path);
    }
    for (const [dx, dz] of footprint(piece, way)) claim(x + dx, z + dz, name);
    if (inner) { const [ix, iz] = at(x, z, way, [inner[0], inner[2]]); inner = [ix, inner[1] + level(x, z), iz]; }
    placed.push({ name, piece, x, z, way, inner });
    return true;
  };
  const paths: Flat[][] = [];
  const entry: Flat = [gx, tier === 1 ? gz - 4 : gz - 8];
  /** The shortest way on foot from the gate, going round buildings and up stairs one step at a time. */
  function walk([tx, tz]: Flat, blocked: string[] = []): Flat[] | null {
    const block = new Set(blocked);
    const from = new Map<string, Flat | null>([[entry.join(), null]]);
    const queue: Flat[] = [entry];
    const open = (x: number, z: number) => { const what = taken.get(`${x},${z}`); return (what === undefined || what === 'path' || what === 'square') && !block.has(`${x},${z}`) && inside(x, z) < -wallRoom + 1; };
    for (const [x, z] of queue) {
      if (x === tx && z === tz) { const out: Flat[] = []; let here: Flat | null = [x, z]; while (here) { out.push(here); here = from.get(here.join()) ?? null; } return out.reverse(); }
      for (const [dx, dz] of WAYS) { const next: Flat = [x + dx, z + dz]; if (from.has(next.join()) || !open(...next) || Math.abs(level(...next) - level(x, z)) > 1) continue; from.set(next.join(), [x, z]); queue.push(next); }
    }
    return null;
  }
  const middle: Flat = [Math.round(gx * 0.5), Math.round((gz + (rise ? terraceZ + rise : -C * 0.3)) / 2)];
  /** Looks for a good spot: backed on to a wall or the edge of the yard, and facing the middle. */
  const place = (name: string, piece: Build, door: Flat | undefined, { inner, tries = 200, gap = 2, want, upper }: { tries?: number; gap?: number; want?: Flat; upper?: boolean; inner?: Spot } = {}): boolean => {
    const options: { x: number; z: number; way: Way; score: number }[] = [];
    for (let i = 0; i < tries; i++) {
      const [x, z] = [between(-A + 5, A - 5), between(-C + 5, C - 5)];
      if (upper !== undefined && rise && (z <= terraceZ) !== upper) continue;
      const way = between(0, 3) as Way;
      if (!fits(piece, x, z, way, gap)) continue;
      const [fx, fz] = WAYS[way]!;
      const goal = want ?? (rise && z <= terraceZ ? [stairX, Math.round((terraceZ - C) / 2)] as Flat : middle);
      const away = Math.hypot(goal[0] - x, goal[1] - z) || 1;
      const facingIn = ((goal[0] - x) * fx + (goal[1] - z) * fz) / away;
      let back = 0;
      while (back < 30 && inside(x - fx * back, z - fz * back) < -wallRoom && isFree(x - fx * back, z - fz * back)) back++;
      options.push({ x, z, way, score: want ? -away : facingIn * 9 - back * 0.7 + random() * 5 });
    }
    options.sort((a, b) => b.score - a.score);
    for (const { x, z, way } of options.slice(0, 30)) if (put(name, piece, x, z, way, door, inner)) return true;
    return false;
  };

  // Keep the way in clear, and a square in front of the gate.
  const gateDeep = tier === 1 ? 4 : 8;
  for (let x = gx - (tier === 1 ? 8 : gateHalf + 2); x <= gx + (tier === 1 ? 8 : gateHalf + 2); x++) for (let z = gz - gateDeep; z <= gz + 8; z++) claim(x, z, 'gate');
  for (let x = gx - 3; x <= gx + 3; x++) for (let z = gz - gateDeep - 2; z < gz - gateDeep + 1; z++) claim(x, z, 'square');
  if (rise) for (let x = stairX - 5; x <= stairX + 5; x++) for (let z = terraceZ - 2; z <= terraceZ + rise + 2; z++) claim(x, z, Math.abs(x - stairX) <= 3 ? 'path' : 'stair');
  if (rise) for (let x = -A - 4; x <= A + 4; x++) for (const z of [terraceZ, terraceZ + 1]) if (Math.abs(x - stairX) > 3) claim(x, z, 'terrace');

  // 4. The heart of the base.
  const heart = tier === 1 ? pick(['tent', 'tent', 'hall']) : tier === 2 ? pick(['towerHouse', 'towerHouse', 'hall', 'tower']) : pick(['keep', 'keep', 'openKeep', 'plainKeep', 'donjon']);
  const back: Flat = [Math.round((random() - 0.5) * A * 0.9), -C + 15];
  const centre = (): [Build, Flat, Spot] => {
    switch (heart) {
      case 'tent': return [yard.tent(s, { a: 4, c: between(4, 6), grand: true }), [0, 8], [0, 0, 1]];
      case 'towerHouse': return [towerHouse(s), [-2, 15], [-2, 6, 5]];
      case 'tower': return [made((b) => { squareTower(b, 0, 0, 4, 19, s); doorway(b, 5, s); }), [0, 7], [1, 0, 2]];
      case 'donjon': return [made((b) => { roundTower(b, [0, 0, 0], tier === 4 ? 8.3 : 6.3, tier === 4 ? 36 : 27, s, { top: 'cone', banner: 0 }); doorway(b, tier === 4 ? 9 : 7, s); }), [0, tier === 4 ? 11 : 9], [2, 1, 2]];
      case 'hall': return tier === 1 ? [house(s, { a: 4, c: 6, pitch: 1.5, chimneys: [[2, -3]] }), [0, 9], [0, 0, 4]] : [house(s, { a: 6, c: 10, pitch: 1.5, dormers: [-4, 4], chimneys: [[3, -8], [-4, -1]] }), [0, 13], [0, 0, 8]];
      default: return [keep(s, { grand: tier === 4, turrets: heart !== 'plainKeep', roofed: heart !== 'openKeep', tall: (tier === 4 ? 30 : 21) + between(0, 7) }), [0, tier === 4 ? 19 : 17], [0, 2, tier === 4 ? 7 : 5]];
    }
  };
  const [heartPiece, heartDoor, heartInner] = centre();
  facts.push({ tent: "a chief's tent", hall: 'a great timber hall', towerHouse: 'a tower house', tower: 'a tall watch tower', donjon: 'a round keep', keep: 'a turreted keep', openKeep: 'an open-topped keep', plainKeep: 'a plain square keep' }[heart]!);
  let set = false;
  for (let i = 0; i < 260 && !set; i++) { const [x, z] = [back[0] + between(-1, 1) * (i >> 4), back[1] + between(0, 2 + (i >> 5))]; if (fits(heartPiece, x, z, 0, 2)) set = put(heart, heartPiece, x, z, 0, heartDoor, heartInner); }
  if (!set) place(heart, heartPiece, heartDoor, { tries: 900, gap: 1, inner: heartInner });

  // 5. Everything else, as much as there's room for.
  const home = (style: Style, big = false): [Build, Flat, Spot] => {
    const wide = big || maybe(0.3);
    const [a, c] = wide ? [pick([8, 10]), 4] : [4, pick([4, 6, 8])];
    const pitch = maybe(0.75) ? 1.5 : 1;
    const dormers = pitch > 1 && maybe(0.7) ? (wide ? (a === 10 ? [-6, 0, 6] : [-4, 4]) : c >= 6 ? [0] : []) : [];
    const chimneys: Flat[] = [wide ? [pick([-a + 2, a - 3]), -2] : [pick([-3, 2]), pick([-3, 1])]];
    if (wide && maybe(0.4)) chimneys.push([0, -2]);
    return [house(style, { a, c, ridge: wide ? 'x' : 'z', pitch, dormers, chimneys, porch: maybe(0.8), floors: maybe(0.18) && tier >= 3 ? 2 : 1, boxes: maybe(0.3), use: big ? ['barracks', 'barracks'] : wide ? [pick(['tavern', 'home', 'store'] as const), 'bedroom'] : [pick(['home', 'home', 'kitchen', 'store'] as const), 'bedroom'] }), [0, c + 3], [0, 0, c - 2]];
  };
  type Item = [string, () => [Build, Flat, Spot], boolean?];
  const list: Item[] = [];
  if (tier === 1) {
    for (let i = 0, n = between(3, 6); i < n; i++) list.push(['tent', () => [yard.tent(s, { a: 2, c: between(2, 3) }), [0, 5], [0, 0, 0]]]);
    list.push(['watchtower', () => [yard.watchtower(s, between(8, 13)), [0, 5], [0, 0, 2]]]);
    if (maybe(0.5)) list.push(['watchtower', () => [yard.watchtower(s, between(7, 10)), [0, 5], [0, 0, 2]]]);
    if (maybe(0.7)) list.push(['stable', () => [yard.stable(s, 4), [0, 6], [2, 0, 0]]]);
    if (maybe(0.4)) list.push(['hut', () => [house(s, { a: 4, c: 4, chimneys: [[-3, -3]] }), [0, 7], [0, 0, 2]]]);
  } else {
    if (tier >= 3) list.push(['great hall', () => { const c = pick([8, 12]); return [greatHall(mixed(0.15), { a: 5, c }), [0, c + 3], [0, 0, c - 4]]; }, true]);
    list.push(['barracks', () => home(mixed(0.2), true)], ['forge', () => [yard.forge(mixed(0.4)), [3, 6], [3, 0, 1]]], ['stable', () => [yard.stable(mixed(0.5), pick([4, 6, 8])), [0, 6], [2, 0, 0]]]);
    for (let i = 0, n = [0, 0, between(1, 3), between(3, 6), between(7, 11)][tier]!; i < n; i++) list.push(['house', () => home(mixed(0.35)), i % 2 === 1]);
    if (tier >= 3 && maybe(0.5)) list.push(['bell tower', () => [yard.bellTower(s), [0, 4], [0, 0, 1]]]);
    if (maybe(0.3)) list.push(['windmill', () => [yard.windmill(mixed(0.3)), [0, 9], [1, 1, 1]]]);
  }
  const counts = new Map<string, number>();
  for (const [name, make, upper] of list) { const [piece, door, inner] = make(); if (place(name, piece, door, { inner, tries: 900, gap: tier === 1 ? 1 : 2, upper: upper && rise ? true : undefined }) || place(name, piece, door, { inner, tries: 1400, gap: 1 })) counts.set(name, (counts.get(name) ?? 0) + 1); }
  // If the big ones didn't fit, fill the gaps with cottages and tents, so no base looks empty.
  const few = [0, 3, 4, 7, 11][tier]!;
  for (let i = 0; i < 8 && tier > 1 && placed.length < few; i++) if (!place('house', house(mixed(0.35), { a: 4, c: 4, chimneys: [[-3, -3]] }), [0, 7], { inner: [0, 0, 2], tries: 900, gap: 1 })) place('tent', yard.tent(s, { a: 2, c: 3 }), [0, 5], { inner: [0, 0, 0], tries: 900, gap: 1 });
  facts.push(`${placed.length} buildings`);
  place('well', tier === 1 ? yard.campfire(s) : yard.well(s), undefined, { want: middle, gap: 1, tries: 300 });
  // Loose things, tucked in beside the buildings they belong to.
  const near = (name: string) => { const p = placed.find((q) => q.name === name); return p ? ([p.x, p.z] as Flat) : undefined; };
  const bits: [Build, Flat | undefined][] = [[yard.rack(s), near('barracks')], [yard.target(s), near('barracks')], [yard.target(s), near('barracks')], [yard.dummy(s), near('barracks')], [yard.hayPile(), near('stable')], [yard.cart(s), near('stable')], [yard.logPile(s), near('forge')], [yard.cage(s), undefined]];
  for (let i = 0; i < [0, 3, 5, 9, 16][tier]!; i++) bits.push([yard.crates(seed * 3 + i, between(5, 11)), undefined]);
  for (let i = 0, n = [0, 0, between(1, 2), between(1, 3), between(3, 5)][tier]!; i < n; i++) bits.push([yard.ballista(s), undefined]);
  if (tier >= 2 && maybe(0.6)) bits.push([yard.stall(s, ['cabbage', 'hay', 'gold']), middle]);
  // Kitchen gardens and working corners, so a big yard isn't left bare.
  for (let i = 0, n = [0, 0, 1, between(2, 3), between(6, 9)][tier]!; i < n; i++) {
    // Every biome has to use up the same rolls of the dice, or the same seed would be laid out differently.
    const crop = maybe(0.6) && region !== 'frostlands' ? 'crop' : 'cabbage';
    bits.push([i % 3 !== 2 ? yard.field(s, between(5, 8), between(6, 9), crop) : pick([() => yard.logPile(s), () => yard.cart(s), () => yard.target(s), () => yard.hayPile()])(), undefined]);
  }
  for (const [piece, want] of bits) place('bit', piece, undefined, { want, gap: 1, tries: 120 });

  // 6. Lay the land, then put it all up.
  const road: Flat[] = Array.from({ length: far.z - gz + 9 }, (_, i) => { const z = far.z - i; return [Math.round(gx + Math.sin((z - gz) / 11) * 2.5 * ease(6, 20, z - gz)), z] as Flat; });
  site.lane(road, tier === 1 ? 1.5 : 2.1);
  for (const path of paths) site.lane(path.filter((_, i) => i % 2 === 0 || i === path.length - 1), tier === 1 ? 1 : 1.5);
  site.lay(12);
  const { b } = site;
  for (const { piece, x, z, way } of placed) site.set(piece, x, z, way, level(x, z));
  if (rise) {
    for (let x = -A - 1; x <= A + 1; x++) {
      if (inside(x, terraceZ + 1) > -1) continue;
      const step = Math.abs(x - stairX);
      if (step <= 3) { for (let i = 0; i < rise; i++) { for (let y = -2; y < i; y++) b.put(x, y, terraceZ + rise - i, s.smooth); b.put(x, i, terraceZ + rise - i, tier === 2 ? s.rough : s.smooth, 'stairs', 0); } continue; }
      for (let y = -2; y < rise; y++) b.put(x, y, terraceZ + 1, s.wall(x, y, terraceZ + 1, y + 2, rise + 3));
      const pier = ((x - stairX) % 6 + 6) % 6 === 4;
      if (pier) { for (let y = -2; y < rise - 1; y++) b.add(x, y, terraceZ + 2, s.wall(x, y, terraceZ + 2, y + 2, rise + 3)); b.add(x, rise - 1, terraceZ + 2, s.smooth, 'stairs', 0); }
      b.put(x, rise, terraceZ + 1, tier === 2 ? s.timber : s.smooth, pier ? 'cube' : tier === 2 ? 'fence' : 'wall');
      if (pier && ((x - stairX) % 12 + 12) % 12 === 4) b.put(x, rise + 1, terraceZ + 1, 'iron', 'lamp');
    }
  }

  // 7. The defences.
  if (tier === 1) {
    palisade(b, [...shape, shape[0]!], (x, z) => Math.min(0, site.ground(x, z)), between(3, 4), s, { gap: (x, z) => Math.abs(x - gx) <= 6 && Math.abs(z - gz) < 5 });
    site.set(yard.logGate(s), gx, gz, 0, 0);
    for (let i = 0, n = between(4, 8); i < n; i++) { const a = (i / n) * Math.PI * 2 + random(); const [x, z] = [Math.round(Math.sin(a) * (A + 8)), Math.round(Math.cos(a) * (C + 8))]; if (!onRoad(x, z) && inside(x, z) > 3) site.set(yard.spikes(s, between(4, 6)), x, z, Math.abs(Math.sin(a)) > 0.7 ? (Math.sin(a) > 0 ? 1 : 3) : Math.cos(a) > 0 ? 0 : 2); }
  } else {
    const tall = (tier === 2 ? 7 : 9) + between(0, 2);
    const hoarding = tier === 2 ? maybe(0.7) : false;
    const crown = pick(['cone', 'cone', 'open'] as const);
    const kind = tier === 2 ? pick(['square', 'square', 'round'] as const) : pick(['round', 'round', 'square'] as const);
    const spacing = between(17, 27);
    const baseAt = (x: number, z: number) => Math.max(0, level(x, Math.min(z, C)) - 2);
    const tower = (x: number, z: number, big: boolean) => {
      const base = baseAt(x, z);
      const style = mixed(0.18);
      const h = tall + (big ? between(tier === 4 ? 10 : 6, tier === 4 ? 16 : 11) : between(3, tier === 4 ? 8 : 6));
      const capped = big ? crown : crown === 'cone' ? pick(['cone', 'open'] as const) : 'open';
      site.set(made((t) => (kind === 'square' ? squareTower(t, 0, 0, big ? 3 : 2, h, style, { top: capped === 'cone' ? 'hip' : 'open' }) : roundTower(t, [0, 0, 0], big ? pick([3.9, 4.3, 4.8]) : 3.3, h, style, { top: capped, deep: 14, banner: z > C - 3 ? 0 : -1 }))), x, z, 0, base);
    };
    // All the walls first, because each clears the way along its top, and then the towers on them.
    const along: Flat[] = [];
    shape.forEach((from, i) => {
      const to = shape[(i + 1) % shape.length]!;
      const [dx, dz] = [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])];
      const mid: Flat = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      const out = ([0, 1, 2, 3] as const).find((w) => WAYS[w][0] * dx + WAYS[w][1] * dz === 0 && inside(mid[0] + WAYS[w][0] * 2, mid[1] + WAYS[w][1] * 2) > 0)!;
      const long = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
      // Break the wall where the gate is, and where the ground steps up.
      let parts: [number, number][] = [[0, long]];
      if (dz === 0 && from[1] === C && Math.min(from[0], to[0]) < gx && Math.max(from[0], to[0]) > gx) { const g = Math.abs(gx - from[0]); parts = [[0, g - gateHalf + 2], [g + gateHalf - 2, long]]; }
      if (dz !== 0 && rise) { const k = (terraceZ - from[1]) * dz; if (k > 2 && k < long - 2) parts = [[0, k], [k, long]]; }
      for (const [a0, a1] of parts) { if (a1 - a0 < 1) continue; const [p, q]: [Flat, Flat] = [[from[0] + dx * a0, from[1] + dz * a0], [from[0] + dx * a1, from[1] + dz * a1]]; const base = Math.max(0, baseAt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)); curtain(b, p, q, base, tall, out, s, { hoarding, deep: 14 }); }
      const between2 = Math.floor(long / spacing);
      for (let k = 1; k < between2; k++) { const t = Math.round((long * k) / between2); const [x, z] = [from[0] + dx * t, from[1] + dz * t]; if (Math.abs(x - gx) < gateHalf + 5 && z === C) continue; along.push([x, z]); }
    });
    const stands: Flat[] = [];
    shape.forEach(([x, z], i) => {
      const [p, n] = [shape[(i + shape.length - 1) % shape.length]!, shape[(i + 1) % shape.length]!];
      // Towers go on corners that stick out. The ones that fold inwards don't need them.
      const outer = inside(x + Math.sign(x - (p[0] + n[0]) / 2) * 2, z + Math.sign(z - (p[1] + n[1]) / 2) * 2) > 0;
      const crowded = shape.slice(0, i).some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 8);
      // The gatehouse has towers of its own.
      const byGate = z === C && Math.abs(x - gx) < gateHalf + 8;
      if (outer && !crowded && !byGate) stands.push([x, z]);
      if (outer && !crowded && !byGate) tower(x, z, Math.hypot(x, z) > Math.hypot(A, C) * 0.72 || maybe(0.4));
    });
    // Towers along the walls, wherever there's room between the corner ones.
    for (const [x, z] of along) if (stands.every(([ox, oz]) => Math.hypot(ox - x, oz - z) > 11)) { stands.push([x, z]); tower(x, z, false); }
    const gate = tier === 3 && maybe(0.2) ? older : s;
    site.set(gatehouse(gate, { grand: tier === 4 && maybe(0.6), towers: gate.tier === 2 ? 'square' : 'round', top: maybe(0.7) ? 'house' : 'open', high: tall + between(6, tier === 4 ? 14 : 9), peak: maybe(0.75) ? 'cone' : 'open' }), gx, gz - 1, 0, 0);
    facts.push(hoarding ? 'timber galleries' : 'battlements', `${kind} towers`);
    if (bridged) crossing(site, gx, gz + 6, landing, s);
    if (tier === 2 || maybe(0.3)) for (let i = 0; i < 6; i++) { const x = gx + (i % 2 ? 1 : -1) * (8 + (i >> 1) * 8); if (water(x, gz + 12) > 6) site.set(yard.spikes(s, 5), x, gz + 12, 0); }
  }

  // 8. Lamps along the ways, trees round about and grass everywhere else.
  let since = 0;
  const lamps: Flat[] = [];
  for (const path of [road.filter(([, z]) => z > gz + 8), ...paths]) for (const [x, z] of path) {
    if (++since % 11) continue;
    for (const [i, k] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) { const [px, pz] = [x + i, z + k]; const y = inside(px, pz) < 0 ? level(px, pz) : site.ground(px, pz); if (lamps.some(([lx, lz]) => Math.hypot(lx - px, lz - pz) < 9) || [0, 1, 2, 3, 4, 5, 6].some((h) => b.has(px, y + h, pz)) || site.isLane(px, pz) || water(px, pz) < 6 || !b.has(px, y - 1, pz)) continue; site.set(yard.lampPost(s, tier === 1 ? 2 : 3), px, pz, 0, y); lamps.push([px, pz]); break; }
  }
  site.woods([0, 34, 46, 60, 110][tier]!, 7, (x, z) => inside(x, z) > (tier === 1 ? 8 : 12) && water(x, z) > 7 && !(Math.abs(x - gx) < (tier === 1 ? 24 : 10) && z > gz - (tier === 1 ? 6 : 0)), seed + 5);
  site.plants();
  // Where two walls cross, the lower one can take the stand from under the other's lamp.
  for (const [key, kind] of [...b.cells]) if (kind.shape === 'lamp') { const [x, y, z] = Build.place(key); if (!b.has(x, y - 1, z)) b.clear(x, y, z); }
  const start = road[3]!;
  const insides = placed.flatMap(({ name, inner }) => (inner ? [{ name, at: inner }] : []));
  return { build: b, size: [far.x - margin, far.z - margin], facts, road: [start[0], site.ground(...start), start[1]], inside: insides };
}

/** A low door with a step, for towers that don't come with one. */
function doorway(b: Build, z: number, s: Style): void {
  for (let y = 0; y < 4; y++) for (let x = -2; x <= 2; x++) for (const k of [z - 1, z]) b.put(x, y, k, Math.abs(x) === 2 || y === 3 ? s.smooth : s.plankDark);
  for (let x = -2; x <= 2; x++) b.put(x, 4, z, s.smooth, 'stairs', 0);
  for (let x = -1; x <= 1; x++) b.put(x, 0, z + 1, s.smooth, 'slab');
  for (let y = 0; y < 3; y++) for (let x = -1; x <= 1; x++) b.clear(x, y, z);
}

/** A bridge on stone piers, running north to south. */
export function crossing(site: Site, x: number, from: number, to: number, s: Style): void {
  const { b } = site;
  for (let z = from; z <= to; z++) {
    const k = (z - from) % 8;
    for (let i = -3; i <= 3; i++) {
      b.put(x + i, -1, z, Math.abs(i) === 3 ? s.smooth : s.lane).put(x + i, -2, z, s.brick);
      if (k <= 1) for (let y = -16; y < -2; y++) b.put(x + i, y, z, s.wall(x + i, y, z, y + 12, 12));
      else if (k === 2 || k === 7) b.put(x + i, -3, z, s.brick).put(x + i, -4, z, s.smooth, 'stairsTop', k === 2 ? 0 : 2);
      else if (k === 3 || k === 6) b.put(x + i, -3, z, s.smooth, 'stairsTop', k === 3 ? 0 : 2);
      if (Math.abs(i) === 3) { b.put(x + i, 0, z, s.smooth, k === 0 ? 'cube' : 'wall'); if (k === 0) b.put(x + i, 1, z, 'iron', 'lamp'); else b.clear(x + i, 1, z); } else for (let y = 0; y < 4; y++) b.clear(x + i, y, z);
    }
    if (k <= 1) for (const e of [-4, 4]) { for (let y = -16; y < -3; y++) b.put(x + e, y, z, s.wall(x + e, y, z, y + 12, 12)); b.put(x + e, -3, z, s.smooth, 'stairs', e > 0 ? 1 : 3); }
  }
}
