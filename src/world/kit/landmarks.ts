// Ten small landmarks for the wild land, item 1.26. Each is made from a seed, so no two are quite the same, and has
// something tall that can be recognised from far off, before the haze hides it.
import { randomFrom } from '../noise';
import { chimney, hip, house } from './buildings';
import { Build, turn, WAYS } from './grid';
import { disc, facing, hang, pennant, props, rim, roof } from './parts';
import { climb, furnish } from './rooms';
import { ruin } from './ruin';
import { ease, type Ground, hills, ledges, Site } from './site';
import type { Shot } from './grid';
import { type Region, REGIONS, styleFor, type Style, type Tier } from './style';
import * as yard from './yard';

type Random = () => number;
type Spot = [number, number, number];
/** What a landmark needs while it's being made. */
interface Making { site: Site; s: Style; random: Random; /** 1 or -1, so half of them are the other way round. */ flip: number; /** Whether its door is round the side. */ side: boolean; /** True in the game itself, and not in a picture of it. */ live: boolean; rooms: { name: string; at: Spot }[] }
export interface Plan {
  name: string;
  /** The biome it belongs to, or null for anywhere. */
  home: Region | null;
  tier: Tier;
  about: string;
  /** How far the land round it goes each way, and the shape of that land. */
  reach: [number, number, number, number];
  land(seed: number): Ground;
  sea?: number;
  /** Where a second building stands, and how far round it is made level, so its door isn't blocked by a slope. */
  pad?: [x: number, z: number, r: number];
  paths: [number, number][][] | ((flip: number, side: boolean) => [number, number][][]);
  /** How high to look, and from how far. */
  shot: { up: number; far: number };
  make(m: Making): void;
  /** Where trees can go, or null for none. */
  trees: ((x: number, z: number) => boolean) | null;
}
export interface Landmark { build: Build; name: string; about: string; shot: Shot; road: Spot; rooms: { name: string; at: Spot }[]; site: Site; /** Where trees can grow. */ open(x: number, z: number): boolean }

const between = (random: Random, low: number, high: number) => low + Math.floor(random() * (high - low + 1));
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const gentle = (size: number, high: number, flat: number) => (seed: number): Ground => (x, z) => hills(x, z, size, seed % 997) * high * ease(flat, flat + 14, Math.hypot(x, z));

/** Sets a small thing down on the nearest level patch that's clear, `r` blocks each way, or leaves it out if there isn't one. */
function rest(site: Site, piece: Build, x: number, z: number, way = 0, r = 2): [number, number] | null {
  const level = (px: number, pz: number) => {
    const y = site.ground(px, pz);
    for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) if (site.ground(px + i, pz + k) !== y || site.b.has(px + i, y, pz + k)) return false;
    return y > site.sea;
  };
  for (let ring = 0; ring <= 4; ring++) for (let i = -ring; i <= ring; i++) for (let k = -ring; k <= ring; k++) {
    if (Math.max(Math.abs(i), Math.abs(k)) !== ring || !level(x + i, z + k)) continue;
    site.set(piece, x + i, z + k, way);
    return [x + i, z + k];
  }
  return null;
}

/** A line of blocks in which every one touches the next by a whole side, so that it holds together. */
function limb(b: Build, [x0, y0, z0]: Spot, [x1, y1, z1]: Spot, block: string, over = false): void {
  const at: Spot = [x0, y0, z0];
  const to: Spot = [x1, y1, z1];
  const long = Math.abs(x1 - x0) + Math.abs(y1 - y0) + Math.abs(z1 - z0);
  for (let i = 0; i <= long; i++) {
    if (over) b.put(...at, block); else b.add(...at, block);
    // Whichever way has most of its journey left.
    const left = at.map((v, axis) => Math.abs(to[axis]! - v) / Math.max(1, Math.abs(to[axis]! - [x0, y0, z0][axis]!)));
    const axis = left.indexOf(Math.max(...left)) as 0 | 1 | 2;
    at[axis] += Math.sign(to[axis] - at[axis]);
  }
}

/** A big bare tree. */
function deadTree(b: Build, x: number, y: number, z: number, tall: number, log: string, random: Random): void {
  const lean = (h: number) => Math.round(Math.sin(h / tall * 2.4) * 1.4);
  for (let h = -3; h < tall; h++) { b.put(x + lean(h), y + h, z, log); if (h && lean(h) !== lean(h - 1)) b.put(x + lean(h - 1), y + h, z, log); }
  for (const [dx, dz] of WAYS) for (let h = -2; h < 1 + Math.floor(random() * 3); h++) b.put(x + dx, y + h, z + dz, log);
  const many = between(random, 6, 8);
  for (let i = 0; i < many; i++) {
    const h = Math.round(tall * (0.38 + 0.58 * (i / (many - 1))));
    const a = i * 2.4 + random();
    const out = (tall - h) * 0.45 + 2 + random() * 2;
    const from: Spot = [x + lean(h), y + h, z];
    const tip: Spot = [Math.round(from[0] + Math.cos(a) * out), y + h + between(random, 1, 4), Math.round(z + Math.sin(a) * out)];
    limb(b, from, tip, log);
    // A fork near the end.
    const half: Spot = [Math.round((from[0] + tip[0]) / 2), Math.round((from[1] + tip[1]) / 2), Math.round((from[2] + tip[2]) / 2)];
    if (b.has(...half)) limb(b, half, [half[0] + between(random, -2, 2), half[1] + between(random, 2, 4), half[2] + between(random, -2, 2)], log);
  }
}

/** A tall pole made from a trimmed tree, with a flag. */
function mast(b: Build, x: number, y: number, z: number, tall: number, s: Style): void {
  for (let h = -3; h < tall; h++) b.put(x, y + h, z, h < tall * 0.6 ? s.log : s.timber, h < tall * 0.6 ? 'cube' : 'post');
  for (const [dx, dz] of WAYS) b.put(x + dx, y, z + dz, s.rough, 'stairs', facing(dx, dz)).put(x + dx, y - 1, z + dz, s.rough);
  b.put(x, y + tall, z, s.timber, 'finial');
  pennant(b, x, y + tall - 2, z, s);
}

// 1. Anywhere.

/** About how many blocks tall the trees in each biome get. */
const TREES_REACH: Record<Region, number> = { badlands: 11, coast: 14, heartlands: 14, frostlands: 17, highlands: 20, forest: 21 };

const campsite: Plan = {
  name: 'Campsite', home: null, tier: 1, about: 'A few tents round a fire, under a lookout lashed to a tall trimmed tree.',
  reach: [-24, -22, 24, 24], land: gentle(17, 2, 9), paths: [[[2, 24], [0, 12], [0, 6]]], shot: { up: 5, far: 74 },
  trees: (x, z) => Math.hypot(x, z) > 16 && z < 4,
  make({ site, s, random, flip, rooms }) {
    site.set(yard.campfire(s), 0, 0, between(random, 0, 1));
    const ways = [2, 1, 3].sort(() => random() - 0.5).slice(0, between(random, 2, 3));
    for (const way of ways) {
      const [fx, fz] = WAYS[way]!;
      const grand = way === 2;
      const [x, z] = [fx * (grand ? 10 : 9) + (fz ? between(random, -2, 2) : 0), fz * (grand ? 10 : 9) + (fx ? between(random, -2, 2) : 0)];
      site.set(yard.tent(s, { a: grand ? 3 : 2, c: grand ? 4 : 3, grand: grand && random() < 0.6 }), x, z, way + 2);
      rooms.push({ name: 'tent', at: [x, site.ground(x, z), z] });
    }
    // The lookout: a nest of planks round the trunk, with a rail and a ladder.
    const [x, z, y] = [8 * flip, 9, site.ground(8 * flip, 9)];
    // Always clear of the trees round it, or it couldn't be seen from far away.
    const tall = between(random, 15, 19) + TREES_REACH[s.region] - 11;
    mast(site.b, x, y, z, tall, s);
    const nest = tall - 6;
    // Thick timber where the nest is lashed on, all the way up to the flag.
    for (let h = nest - 2; h < nest + 2; h++) site.b.put(x, y + h, z, s.log);
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
      if (!i && !k) continue;
      if (Math.abs(i) === 2 && Math.abs(k) === 2) continue;
      site.b.put(x + i, y + nest, z + k, s.plank);
      if (Math.abs(i) === 2 || Math.abs(k) === 2) site.b.put(x + i, y + nest + 1, z + k, s.timber, 'fence');
    }
    for (const [dx, dz] of WAYS) { site.b.put(x + dx, y + nest - 1, z + dz, s.timber, 'stairsTop', facing(dx, dz)); }
    climb(site.b, x, z + 1, y, y + nest, 0, s);
    site.b.put(x, y + nest - 1, z + 1, s.timber, 'ladder', 0).put(x - flip, y + nest + 1, z, 'iron', 'lamp');
    rest(site, yard.logPile(s), -9 * flip, 8, 1, 2);
    rest(site, yard.crates(between(random, 1, 99), 6), 12 * flip, 3, 0, 2);
    rest(site, yard.rack(s), -5 * flip, 8, 0, 2);
    rest(site, yard.cart(s), -12 * flip, 13, between(random, 0, 3), 2);
  },
};

const graveyard: Plan = {
  name: 'Graveyard', home: null, tier: 2, about: 'Leaning stones behind a broken wall, a family tomb, and a great dead tree.',
  reach: [-24, -24, 24, 26], land: (seed) => (x, z) => 1.5 - ease(11, 24, Math.hypot(x, z)) * 4 + hills(x, z, 15, seed % 997) * 1.6 * ease(11, 18, Math.hypot(x, z)), paths: [[[1, 26], [0, 15], [0, -6]]], shot: { up: 6, far: 76 },
  trees: (x, z) => Math.hypot(x, z) > 20 && z < -2,
  make({ site, s, random, flip, rooms }) {
    const { b } = site;
    const [a, c] = [between(random, 9, 11), between(random, 10, 12)];
    const y = site.ground(0, 0);
    // A low wall with iron between its piers, and a few places where it has fallen down.
    const edge: [number, number, number][] = [];
    for (let x = -a; x <= a; x++) edge.push([x, -c, 2], [x, c, 0]);
    for (let z = -c + 1; z < c; z++) edge.push([-a, z, 3], [a, z, 1]);
    for (const [x, z, way] of edge) {
      if (z === c && Math.abs(x) <= 2) continue;
      const along = way % 2 ? z + c : x + a;
      const corner = Math.abs(x) === a && Math.abs(z) === c;
      const pier = corner || along % 4 === 0 || (z === c && Math.abs(x) === 3);
      const fallen = !pier && hills(x, z, 6, a * 31 + c) > 0.28;
      for (let h = -4; h < (pier ? 2 : 1); h++) b.put(x, y + h, z, s.wall(x, y + h, z, h + 1, 6));
      if (pier) b.put(x, y + 2, z, s.smooth, corner ? 'pyramid' : 'slab');
      else if (fallen) { b.put(x, y, z, s.rough, 'slab'); } else b.put(x, y + 1, z, 'iron', 'pane');
    }
    // The gate, standing open under an arch.
    for (const e of [-3, 3]) { for (let h = -4; h < 4; h++) b.put(e, y + h, c, h === 3 ? s.smooth : s.brick); b.put(e, y + 4, c, s.smooth, 'pyramid'); for (let h = 0; h < 2; h++) b.put(e - Math.sign(e), y + h, c - 1, 'iron', 'pane').put(e - Math.sign(e), y + h, c - 2, 'iron', 'pane').put(e - Math.sign(e), y + h, c, 'iron', 'pane'); }
    for (let x = -2; x <= 2; x++) b.put(x, y + 3, c, 'iron', 'rod', 1);
    b.put(0, y + 2, c, 'iron', 'hanging');
    // The tomb, facing down the path.
    const back = -c + 4;
    for (let x = -3; x <= 3; x++) for (let z = back - 2; z <= back + 2; z++) {
      for (let h = -4; h < 0; h++) b.put(x, y + h, z, h === -1 ? s.smooth : s.rough);
      const wall = Math.abs(x) === 3 || z === back - 2;
      if (wall) for (let h = 0; h < 4; h++) b.put(x, y + h, z, h === 3 ? s.carved : s.wall(x, y + h, z, h + 2, 8));
    }
    for (const x of [-3, -1, 1, 3]) for (let h = 0; h < 4; h++) b.put(x, y + h, back + 2, Math.abs(x) === 3 ? s.brick : s.smooth, Math.abs(x) === 3 ? 'cube' : 'post');
    for (let x = -3; x <= 3; x++) for (let z = back - 2; z <= back + 2; z++) b.put(x, y + 4, z, s.smooth).strap(x, y + 4, z);
    roof(b, [-4, back - 3], [4, back + 3], (x) => y + 5 + (4 - Math.abs(x)) * 0.5, (_x, z) => (Math.abs(z - back) === 3 ? s.smooth : s.dark), { snow: s.snow });
    for (const x of [-1, 0, 1]) b.put(x, y + 5, back + 2, s.carved);
    b.put(0, y, back, s.smooth, 'slab').put(0, y, back - 1, s.smooth, 'slab').put(0, y + 2, back - 1, 'iron', 'branch', 0).put(-2, y, back + 1, 'cream', 'candle').put(2, y, back - 1, 'cream', 'candle');
    for (let x = -1; x <= 1; x++) b.put(x, y, back + 3, s.smooth, 'slab');
    rooms.push({ name: 'tomb', at: [0, y, back + 1] });
    // Rows of graves, no two stones quite alike.
    for (let z = back + 6; z < c - 2; z += 3) for (let x = -a + 2; x <= a - 2; x += 2) {
      if (Math.abs(x) < 3 || random() < 0.24 || (x * flip > a - 5 && z < 3 && z > -6)) continue;
      const kind = random();
      const [sx, sz] = [x, z - 1];
      const stone = random() < 0.5 ? s.rough : s.smooth;
      const y = Math.min(site.ground(x, z), site.ground(sx, sz));
      if (site.ground(x, z) !== site.ground(sx, sz)) continue;
      b.put(x, y - 1, z, 'mud').put(x, y, z, random() < 0.7 ? 'mud' : s.grass, 'layer');
      if (kind < 0.35) b.put(sx, y, sz, stone, 'half', 2);
      else if (kind < 0.55) b.put(sx, y, sz, stone, 'half', 2).put(sx, y + 1, sz, stone, 'slab');
      else if (kind < 0.75) b.put(sx, y, sz, stone, 'wall').put(sx, y + 1, sz, stone, 'pyramid');
      else if (kind < 0.9) b.put(sx, y, sz, s.timber, 'post').put(sx, y + 1, sz, s.timber, 'post');
      else b.put(sx, y, sz, stone).put(sx, y + 1, sz, stone, 'post').put(sx, y + 2, sz, stone, 'pyramid');
      if (random() < 0.2 && s.plants[1]) b.put(x, y, z, s.plants[1]![0], 'plant');
    }
    deadTree(b, (a - 3) * flip, y, -3, between(random, 17, 21), s.log, random);
    site.set(yard.lampPost(s), -2 * flip - (flip > 0 ? 1 : -1), 5).set(yard.lampPost(s), 5, c + 3);
  },
};

const church: Plan = {
  name: 'Little church', home: null, tier: 3, about: 'A stone chapel with tall windows, and a spire over the door that shows from far off.',
  reach: [-24, -26, 24, 28], land: (seed) => (x, z) => 2 - ease(13, 27, Math.hypot(x, z)) * 4 + hills(x, z, 18, seed % 997) * 1.6 * ease(13, 22, Math.hypot(x, z)), paths: [[[3, 28], [0, 20], [0, 12]]], shot: { up: 11, far: 92 },
  trees: (x, z) => Math.hypot(x, z) > 18 && z < 2,
  make({ site, s, random, flip, rooms }) {
    const b = new Build();
    const [a, long, high] = [4, between(random, 9, 12), between(random, 6, 7)];
    const [z0, z1] = [-long + 2, 4];
    // The nave: stone walls held by buttresses, with a tall window between each pair.
    for (let x = -a; x <= a; x++) for (let z = z0; z <= z1; z++) {
      for (let y = -5; y < 0; y++) b.put(x, y, z, y === -1 && Math.abs(x) < a && z > z0 ? (Math.abs(x) === 0 ? s.smooth : s.lane) : s.rough);
      if (Math.abs(x) === a || z === z0) for (let y = 0; y < high; y++) b.put(x, y, z, y === high - 1 ? s.smooth : s.wall(x, y, z, y, high + 2));
    }
    for (const e of [-1, 1]) for (let z = z0; z <= z1; z += 4) {
      for (let y = -5; y < high - 2; y++) b.put(e * (a + 1), y, z, s.wall(e * (a + 1), y, z, y, high));
      b.put(e * (a + 1), high - 2, z, s.smooth, 'stairs', e > 0 ? 1 : 3);
      if (z + 2 < z1) { for (let y = 2; y < high - 1; y++) b.put(e * a, y, z + 2, 'window', 'pane'); b.put(e * (a + 1), 1, z + 2, s.smooth, 'sill', e > 0 ? 1 : 3); }
    }
    for (const x of [-2, 2]) for (let y = 2; y < high - 1; y++) b.put(x, y, z0, 'window', 'pane');
    // A steep roof on tie beams.
    const pitch = pick(random, [1.5, 2]);
    const slope = (x: number) => high + 0.5 + (a + 1 - Math.abs(x)) * pitch;
    for (let z = z0; z <= z1; z++) for (let x = -a; x <= a; x++) { if ((z - z0) % 4 === 0) b.put(x, high, z, s.timber, 'lying', 1).strap(x, high, z); else if (Math.abs(x) === a) b.put(x, high, z, s.timber, 'lying', 0); }
    roof(b, [-a - 1, z0 - 1], [a + 1, z1], slope, (x, z) => (Math.abs(x) === a + 1 || z === z0 - 1 ? s.edge : s.tiles(x, z)), { snow: s.snow });
    props(b, [-a, z0], [a, z1], high + 1, slope, 4, [0, z0], s.timber);
    for (let x = -a + 1; x < a; x++) for (let y = high; y < slope(x) - 1; y++) b.put(x, y, z0, s.wall(x, y, z0, y, high + 2));
    for (let z = z0 - 1; z <= z1; z++) b.put(0, Math.ceil(slope(0)) - 1, z, s.edge).strap(0, Math.ceil(slope(0)) - 1, z).put(0, Math.ceil(slope(0)), z, s.edge, 'slab');
    // A rose window over the altar.
    for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) b.put(x, high + 1 + y, z0, 'window', 'pane');
    // The tower, with the door at its foot, a bell, and a spire.
    b.join(yard.bellTower(s), 0, 0, z1 + 3, 0);
    for (let y = 0; y < 3; y++) { b.clear(0, y, z1 + 1).clear(0, y, z1 + 2).clear(0, y, z1 + 3).clear(0, y, z1 + 4); if (y < 2) for (const x of [-1, 1]) b.clear(x, y, z1 + 3); }
    b.put(0, 3, z1 + 1, s.smooth).put(0, -1, z1 + 1, s.smooth);
    for (const x of [-1, 0, 1]) b.put(x, -1, z1 + 6, s.smooth, 'slab');
    // Inside: benches either side of a red carpet, an altar, and lamps down the middle.
    for (let z = z0 + 5; z < z1 - 1; z += 2) for (const x of [-3, -2, 2, 3]) b.add(x, 0, z, s.plank, 'bench', 2);
    for (let z = z0 + 3; z <= z1; z++) b.add(0, 0, z, 'rugRed', 'rug');
    for (let x = -1; x <= 1; x++) b.put(x, 0, z0 + 2, s.smooth).put(x, 1, z0 + 2, 'cream', x ? 'candle' : 'layer');
    for (let z = z0 + 4; z < z1; z += 4) b.put(0, high - 1, z, 'iron', 'hanging');
    site.set(b, 0, 0, 0);
    const y = site.ground(0, 0);
    rooms.push({ name: 'church', at: [0, y, 0] });
    // A tiny churchyard, and somewhere to tie a horse.
    for (let i = 0; i < 4; i++) { const [x, z] = [flip * (9 + (i % 2) * 3), -6 + (i >> 1) * 4]; site.b.put(x, site.ground(x, z), z, s.smooth, i % 3 ? 'half' : 'wall', 0); if (i % 3 === 0) site.b.put(x, site.ground(x, z) + 1, z, s.smooth, 'pyramid'); }
    site.set(yard.lampPost(s), -4, 13).set(yard.lampPost(s), 4, 13).set(yard.well(s), -12 * flip, 3);
  },
};

const tradingPost: Plan = {
  name: 'Trading post', home: null, tier: 2, about: 'A merchant\'s house with stalls, a stable and a flag that can be seen for miles.',
  reach: [-28, -22, 28, 26], land: gentle(19, 1.8, 15), paths: [[[-28, 13], [-10, 12], [10, 12], [28, 14]], [[0, 12], [0, 1]]], shot: { up: 7, far: 92 },
  trees: (x, z) => z < -13 || (Math.abs(x) > 23 && z < 6),
  make({ site, s, random, flip, rooms }) {
    site.set(house(s, { a: 8, c: 4, ridge: 'x', dormers: [-4, 4], pitch: 1.5, chimneys: [[pick(random, [-6, 5]), -2]], boxes: true, use: ['tavern', 'store'] }), 0, -6, 0);
    rooms.push({ name: "merchant's house", at: [0, site.ground(0, -6), -4] });
    const goods = [['cabbage', 'hay', 'gold'], ['hide', 'red', 'hay'], ['gold', 'blue', 'cabbage'], ['green', 'hide', 'cream']].sort(() => random() - 0.5);
    rest(site, yard.stall(s, goods[0]!, pick(random, ['red', 'gold', 'green'])), -8 * flip, 5, 0, 2);
    rest(site, yard.stall(s, goods[1]!, 'blue'), -14 * flip, 6, 0, 2);
    if (random() < 0.6) rest(site, yard.stall(s, goods[2]!, 'green'), 7 * flip, 19, 2, 2);
    site.set(yard.stable(s, 4), 17 * flip, -3, flip > 0 ? 3 : 1).set(yard.noticeBoard(s), 5 * flip, 7, 0);
    const [x, z] = [9 * flip, 6];
    mast(site.b, x, site.ground(x, z), z, between(random, 17, 21), s);
    site.b.put(x, site.ground(x, z) + 9, z + 1, 'iron', 'branch', 0);
    hang(site.b, x, site.ground(x, z) + 7, z, 1, 0, s);
    site.set(yard.lampPost(s), -4, 9).set(yard.lampPost(s), 20 * flip, 16);
    rest(site, yard.cart(s), -3 * flip, 16, 1, 2);
    rest(site, yard.cart(s), 14 * flip, 9, 3, 2);
    rest(site, yard.crates(between(random, 1, 99), 9), -12 * flip, -3, 0, 2);
    rest(site, yard.crates(between(random, 1, 99), 6), 11 * flip, -1, 0, 2);
    rest(site, yard.hayPile(), 12 * flip, 2, 0, 1);
    // A rail to tie horses to.
    for (let i = 0; i < 5; i++) site.b.put((3 + i) * -flip, site.ground((3 + i) * -flip, 1), 1, s.timber, 'fence');
  },
};

// 2. One for each biome.

const windmill: Plan = {
  name: 'Windmill', home: 'heartlands', tier: 3, about: 'Turning sails above a wheat field. The easiest landmark to spot in the Heartlands.',
  reach: [-28, -24, 28, 28], land: (seed) => (x, z) => 3 - ease(9, 26, Math.hypot(x, z + 2)) * 4.4 + hills(x, z, 19, seed % 997) * 1.4 * ease(9, 16, Math.hypot(x, z)), pad: [13, 9, 8], paths: (flip, side) => [[[4, 28], [1, 16], ...(side ? [[6 * flip, 6], [7 * flip, -4], [5 * flip, -4]] : [[0, 5]]) as [number, number][]], [[1, 14], [8 * flip, 9]]], shot: { up: 10, far: 96 },
  trees: (x, z) => Math.hypot(x, z) > 23 && z < 18,
  make({ site, s, random, flip, side, live, rooms }) {
    // Its door faces the road, or the miller's house.
    const way = side ? flip : 0;
    site.set(yard.windmill(s, live), 0, -4, turn(way, 0));
    const [dx, dz] = WAYS[turn(way, 0)]!;
    rooms.push({ name: 'mill', at: [dx * 2, site.ground(0, -4), -4 + dz * 2] });
    site.set(yard.field(s, 9, 11), flip > 0 ? 9 : -18, -13).set(yard.field(s, 7, 9, pick(random, ['crop', 'cabbage'])), flip > 0 ? -18 : 11, -12);
    site.set(house(s, { a: 4, c: 4, chimneys: [[-3, -3]], pitch: 1.5, boxes: true, use: ['store', 'bedroom'] }), 13 * flip, 9, flip > 0 ? 3 : 1);
    rooms.push({ name: "miller's house", at: [13 * flip, site.ground(13 * flip, 9), 9] });
    site.set(yard.lampPost(s), -2, 15);
    rest(site, yard.cart(s), -5 * flip, 9, between(random, 0, 3), 2);
    rest(site, yard.hayPile(), (side ? -6 : 6) * flip, 3, 0, 1);
    rest(site, yard.hayPile(), -8 * flip, 4, 0, 1);
    rest(site, yard.crates(between(random, 1, 99), 6), 7 * flip, 14, 0, 2);
  },
};

const beacon: Plan = {
  name: 'Signal beacon', home: 'highlands', tier: 2, about: 'A fire basket on a ridge-top tower, ready to warn the next valley.',
  reach: [-28, -28, 28, 30], land: (seed) => (x, z) => { const d = Math.hypot(x * 0.72, z); return -ledges(ease(8, 27, d) * 15, 4, 0.5) * (1 - 0.72 * (1 - ease(2, 7, Math.abs(x + Math.sin(z / 6) * 2))) * ease(0, 8, z)) + hills(x, z, 11, seed % 997) * 1.2 * ease(9, 16, d); },
  pad: [-13, 1, 7], paths: [[[0, 30], [-1, 18], [1, 9], [0, 4]]], shot: { up: 4, far: 96 },
  trees: (x, z) => Math.hypot(x, z) > 20 && Math.abs(x) > 8,
  make({ site, s, random, flip, rooms }) {
    const b = new Build();
    const stone = between(random, 8, 11);
    const top = stone + 7;
    // A stone foot that narrows as it climbs.
    for (let y = -5; y < stone; y++) { const r = y < 2 ? 4 : y < stone - 3 ? 3 : 3; for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) { const out = Math.max(Math.abs(x), Math.abs(z)); if (Math.abs(x) === r && Math.abs(z) === r && r === 4) continue; if (out === r || y < 0) b.put(x, y, z, s.wall(x, y, z, y, stone)); } }
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const out = Math.max(Math.abs(x), Math.abs(z)); if (out === 4 && !(Math.abs(x) === 4 && Math.abs(z) === 4)) b.put(x, 2, z, s.rough, 'stairs', facing(x, z)); }
    for (let y = 0; y < 3; y++) b.clear(0, y, 3).clear(0, y, 4).put(0, y, 3, s.plankDark, 'door', 0);
    b.clear(0, 2, 4).put(0, 3, 4, s.smooth, 'sill', 0);
    for (let w = 1; w < 4; w++) { const [dx, dz] = WAYS[w]!; for (const y of [5, 6]) b.put(dx * 3, y, dz * 3, 'coal', 'pane'); }
    // A deck on brackets, then a timber frame that holds the fire up.
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
      const out = Math.max(Math.abs(x), Math.abs(z));
      b.put(x, stone, z, s.plank);
      if (out === 4) b.put(x, stone - 1, z, s.timber, (x + z) % 2 ? 'brace' : 'stairsTop', facing(x, z)).put(x, stone + 1, z, s.timber, 'fence');
    }
    for (const x of [-2, 2]) for (const z of [-2, 2]) for (let y = stone + 1; y < top; y++) b.put(x, y, z, s.timber);
    for (let w = 0; w < 4; w++) { const [fx, fz] = WAYS[w]!; const [sx, sz] = WAYS[turn(w, 1)]!; for (let i = -1; i <= 1; i++) b.put(sx * i + fx * 2, top - 1, sz * i + fz * 2, s.timber, 'lying', turn(w, 1)); for (const e of [-1, 1]) b.put(sx * e + fx * 2, top - 2, sz * e + fz * 2, s.timber, 'stairsTop', turn(w, e > 0 ? 3 : 1)); }
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { const out = Math.max(Math.abs(x), Math.abs(z)); b.put(x, top, z, out === 3 ? 'iron' : s.rough, out === 3 ? 'slab' : 'cube').strap(x, top, z); }
    // The basket, heaped with burning logs.
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
      const out = Math.max(Math.abs(x), Math.abs(z));
      if (Math.abs(x) === 2 && Math.abs(z) === 2) { for (let y = 1; y < 4; y++) b.put(x, top + y, z, 'iron', 'pole'); continue; }
      if (out === 2) b.put(x, top + 1, z, 'iron', 'pane');
      else { b.put(x, top + 1, z, x || z ? s.log : 'embers', x || z ? 'lying' : 'cube', x ? 0 : 1).put(x, top + 2, z, x || z ? 'flame' : 'embers', x || z ? 'pyramid' : 'cube'); }
    }
    b.put(0, top + 3, 0, 'flame', 'pyramid');
    climb(b, 1, -2, 0, stone, 0, s);
    furnish(b, { x0: -2, z0: -2, x1: 2, z1: 2, y: 0, door: [0, 2] }, 'store', s, stone);
    hang(b, 0, stone - 2, 0, 4, 0, s);
    site.set(b, 0, -1, 0);
    rooms.push({ name: 'beacon tower', at: [0, site.ground(0, -1), 0] });
    // The keeper's hut, out of the wind, and plenty to burn.
    site.set(house(s, { a: 4, c: 4, chimneys: [[2, -3]], porch: false }), -13 * flip, 1, flip > 0 ? 1 : 3);
    rooms.push({ name: "keeper's hut", at: [-13 * flip, site.ground(-13 * flip, 1), 1] });
    site.set(yard.lampPost(s), 3 * flip, 7);
    rest(site, yard.logPile(s), 7 * flip, 2, 0, 2);
    rest(site, yard.logPile(s), 7 * flip, -3, 0, 2);
    rest(site, yard.logPile(s), 10 * flip, 0, 1, 2);
  },
};

const lighthouse: Plan = {
  name: 'Lighthouse', home: 'coast', tier: 3, about: 'A striped tower on a headland, with its lamp lit and a jetty below.',
  reach: [-30, -24, 30, 36], sea: -5, pad: [-14, -2, 8], paths: [[[-4, -24], [-2, -10], [0, 2]], [[0, 4], [9, 9], [10, 14]]], shot: { up: 12, far: 118 },
  land: (seed) => (x, z) => { const shore = 15 + Math.sin(x / 7 + seed) * 2.4 - Math.abs(x) * 0.24; const land = 2 * ease(-22, -6, z) + hills(x, z, 14, seed % 997) * 1.3 * ease(8, 15, Math.hypot(x, z)); return land + (-11 - land) * ease(shore - 1, shore + (Math.abs(x - 10) < 4 ? 9 : 4), z); },
  trees: (x, z) => z < -8 && Math.hypot(x, z) > 15 && Math.abs(x + 3) > 4,
  make({ site, s, random, flip, rooms }) {
    const b = new Build();
    const tall = between(random, 23, 27);
    const stripe = pick(random, ['terracotta', 'clay', 'red']);
    const wide = (y: number) => 4.6 - Math.max(0, y) * (1.7 / tall);
    for (let y = -6; y < tall; y++) {
      const r = wide(y);
      const shell = new Set(rim(r).map((c) => `${c.x},${c.z}`));
      const inside = new Set(rim(r - 1).map((c) => `${c.x},${c.z}`));
      for (const c of disc(r)) {
        const edge = shell.has(`${c.x},${c.z}`) || (y > 0 && wide(y - 1) !== r && inside.has(`${c.x},${c.z}`) && c.d > r - 1.6);
        if (edge || y < 0) b.put(c.x, y, c.z, y < 4 ? s.wall(c.x, y, c.z, y, 8) : Math.floor((y - 4) / 5) % 2 ? stripe : 'plasterWhite');
        else if (!c.x && !c.z) b.put(0, y, 0, s.timber); else if (y % 6 === 0) b.put(c.x, y, c.z, s.plank);
      }
    }
    for (let y = 0; y < 3; y++) { for (let z = 3; z <= 5; z++) b.clear(0, y, z); b.put(0, y, 4, s.plankDark, 'door', 0); }
    for (const e of [-1, 1]) for (let y = 0; y < 4; y++) b.put(e, y, 5, s.smooth);
    for (const x of [-1, 0, 1]) b.put(x, 3, 5, s.smooth).put(x, -1, 6, s.smooth, 'slab');
    b.put(0, 4, 5, s.smooth, 'slab');
    for (let y = 8; y < tall - 3; y += 6) { const way = (y / 2) % 4; const [dx, dz] = WAYS[way]!; const n = Math.floor(wide(y) + 0.3); for (const h of [0, 1]) for (let k = n - 1; k <= n; k++) b.clear(dx * k, y + h, dz * k).put(dx * n, y + h, dz * n, 'window', 'pane'); }
    for (let y = 0; y <= tall; y++) b.put(0, y, -1, s.timber, 'ladder', 2);
    // The gallery, on stone brackets.
    for (const c of disc(4.4)) { b.put(c.x, tall, c.z, c.d > 2.6 ? s.smooth : s.plank); if (c.d > 3.6) b.put(c.x, tall + 1, c.z, 'iron', 'fence'); }
    for (const c of rim(3.6)) b.put(c.x, tall - 1, c.z, s.smooth, 'stairsTop', facing(c.x, c.z));
    b.put(0, tall, -1, s.timber, 'ladder', 2);
    // The lamp, in a room of glass.
    for (const c of rim(2)) for (let y = 1; y < 5; y++) { const post = (c.x === 2 * Math.sign(c.z) && Math.abs(c.z) === 1) || (c.z === -2 * Math.sign(c.x) && Math.abs(c.x) === 1); b.put(c.x, tall + y, c.z, post ? 'iron' : 'window', post ? 'post' : 'pane'); }
    for (let y = 1; y < 3; y++) b.clear(0, tall + y, 2);
    b.put(0, tall + 1, 0, 'brass').put(0, tall + 2, 0, 'glow').put(0, tall + 3, 0, 'glow').put(0, tall + 4, 0, 'iron', 'pole');
    for (const c of disc(2)) b.put(c.x, tall + 5, c.z, s.smooth);
    const peak = (x: number, z: number) => { const d = Math.hypot(x, z); return d > 3.4 ? null : tall + 6 + (1 - d / 3.5) ** 0.8 * 4; };
    roof(b, [-4, -4], [4, 4], peak, (x, z) => (Math.hypot(x, z) > 2.6 ? s.edge : stripe === 'red' ? s.tiles(x, z) : stripe), {});
    for (let y = tall + 6; y < tall + 9; y++) b.add(0, y, 0, s.timber);
    b.put(0, tall + 10, 0, 'brass', 'finial').put(0, tall + 11, 0, 'iron', 'pole');
    site.set(b, 0, 0, 0);
    rooms.push({ name: 'lighthouse', at: [0, site.ground(0, 0), 3] });
    site.set(house(s, { a: 4, c: 6, pitch: 1.5, chimneys: [[2, -5]], dormers: [0], boxes: true }), -14 * flip, -2, flip > 0 ? 1 : 3);
    rooms.push({ name: "keeper's cottage", at: [-14 * flip, site.ground(-14 * flip, -2), -2] });
    // A low wall along the cliff.
    for (let x = -12; x <= 12; x++) { const z = 9; if (x > 5 && x < 12) continue; if (site.ground(x, z) > -2 && random() > 0.1) site.b.put(x, site.ground(x, z), z, s.rough, 'wall'); }
    // The jetty, and a little boat tied up beside it.
    for (let z = 13; z <= 30; z++) for (let x = 9; x <= 11; x++) {
      const y = Math.max(-4, Math.min(-4, site.ground(x, z)));
      if (site.ground(x, z) > y + 1) continue;
      site.b.put(x, y, z, s.plank);
      if (x !== 10 && z % 4 === 2) { for (let h = y - 1; h >= site.ground(x, z); h--) site.b.put(x, h, z, s.timber); for (let h = 1; h < 3; h++) site.b.put(x, y + h, z, s.timber, 'post'); if (z > 24) site.b.put(x, y + 3, z, 'iron', 'lamp'); }
    }
    for (let z = -2; z <= 2; z++) { const end = Math.abs(z) === 2; for (let x = -1; x <= 1; x++) { const [px, pz] = [7 + x, 25 + z]; if (end && x) continue; site.b.put(px, -6, pz, s.plank, 'slabTop').put(px, -5, pz, s.plankDark, x || end ? 'half' : 'layer', end ? (z > 0 ? 0 : 2) : x > 0 ? 1 : 3); if (!x && !end) site.b.put(px, -5, pz, s.plank, 'layer'); } }
    site.set(yard.lampPost(s), -5, 6);
    rest(site, yard.crates(between(random, 1, 99), 6), 5 * flip, -5, 0, 2);
  },
};

const lodge: Plan = {
  name: 'Hunting lodge', home: 'frostlands', tier: 2, about: 'A steep timber lodge, half buried in snow, with a stone chimney taller than the trees.',
  reach: [-28, -26, 28, 28], land: (seed) => (x, z) => hills(x, z, 16, seed % 997) * 2.2 * ease(13, 22, Math.hypot(x, z)) + ease(-12, -26, z) * 4, paths: [[[2, 28], [-1, 18], [0, 9]]], shot: { up: 8, far: 88 },
  trees: (x, z) => Math.hypot(x, z) > 17 && z < 6,
  make({ site, s, random, flip, rooms }) {
    const b = new Build();
    const [a, c] = [between(random, 7, 8), between(random, 7, 9)];
    const slope = (x: number) => 0.5 + (a + 1 - Math.abs(x)) * 2;
    const ridge = Math.ceil(slope(0));
    for (let x = -a; x <= a; x++) for (let z = -c; z <= c; z++) for (let y = -5; y < 0; y++) b.put(x, y, z, y === -1 && Math.abs(x) < a && Math.abs(z) < c ? s.plank : s.rough);
    // The gables are log below and boards above, with a wide window.
    for (const e of [-1, 1]) for (let x = -a; x <= a; x++) for (let y = 0; y < slope(x) - 1; y++) {
      const z = e * c;
      const beam = x === 0 || y === 5 || y === 10 || Math.abs(x) === 4;
      b.put(x, y, z, beam ? s.timber : y < 5 ? s.log : s.board, y < 5 && !beam ? 'lying' : 'cube', 1);
    }
    for (const e of [-1, 1]) { for (const x of [-2, -1, 1, 2]) for (let y = 7; y < 10; y++) b.put(x, y, e * c, 'window', 'pane'); for (const x of [-6, 6]) if (Math.abs(x) < a - 1) b.put(x, 1, e * c, 'window', 'pane'); }
    roof(b, [-a - 1, -c - 2], [a + 1, c + 2], slope, (x, z) => (Math.abs(z) === c + 2 ? s.edge : s.tiles(x, z)), { snow: true });
    // Rafters that carry it, and crossed beams at each end of the ridge.
    for (let z = -c + 2; z < c; z += 4) { for (let x = -a + 1; x < a; x++) { for (let y = Math.ceil(slope(Math.abs(x) + 1)) - 3; y <= Math.ceil(slope(x)) - 3; y++) if (y >= 0) b.add(x, y, z, s.timber).strap(x, y, z); if (Math.abs(x) <= 2) b.put(x, 10, z, s.timber, 'lying', 1).strap(x, 10, z); } }
    // Low walls inside, where the roof comes down too far to stand.
    for (const e of [-1, 1]) for (let z = -c + 1; z < c; z++) for (let y = 0; y < 4; y++) b.add(e * (a - 1), y, z, y === 3 ? s.timber : s.board);
    // A beam under the ridge, on a post in the middle and the two gables.
    for (let y = 5; y < ridge - 2; y++) b.put(0, y, 0, s.timber);
    for (let z = -c; z <= c; z++) b.put(0, ridge - 3, z, s.timber, 'lying', 0).strap(0, ridge - 3, z);
    for (let z = -c - 2; z <= c + 2; z++) b.put(0, ridge - 1, z, s.edge).strap(0, ridge - 1, z).put(0, ridge, z, 'snowTop', 'layer');
    for (const e of [-1, 1]) for (const k of [-1, 1]) b.put(0, ridge, e * (c + 2), s.timber).put(k, ridge + 1, e * (c + 2), s.timber, 'stairsTop', k > 0 ? 1 : 3).put(0, ridge + 1, e * (c + 2), s.timber);
    // A loft over the back half, open to the hall.
    for (let x = -a + 3; x <= a - 3; x++) for (let z = -c + 1; z <= -1; z++) b.put(x, 5, z, z === -1 ? s.timber : s.plank, z === -1 ? 'lying' : 'cube', 1).strap(x, 5, z);
    for (let x = -a + 4; x <= a - 4; x++) b.put(x, 6, -1, s.timber, 'fence');
    // Beside a rafter, never under one.
    const up = c === 8 ? -3 : -2;
    climb(b, a - 4, up, 0, 5, 0, s);
    b.clear(a - 4, 6, -1);
    // A wall under its edge, with a way through to the store behind.
    for (let x = -a + 2; x <= a - 2; x++) for (let y = 0; y < 5; y++) if (!(x === -a + 3 && y < 3)) b.put(x, y, 0, x % 4 === 0 || y === 4 ? s.timber : s.board, y === 4 ? 'lying' : 'cube', 1);
    furnish(b, { x0: -a + 2, z0: -c + 4, x1: a - 2, z1: -1, y: 0, door: [-a + 3, -1], through: [a - 4, up] }, 'store', s, a * 3 + c);
    // The door, with antlers over it, up a couple of snowy steps.
    for (let y = 0; y < 3; y++) { b.put(0, y, c, s.plankDark, 'door', 0); for (const x of [-1, 1]) b.put(x, y, c, s.timber); }
    for (const x of [-1, 0, 1]) b.put(x, 3, c, s.timber, 'lying', 1).put(x, -1, c + 1, s.plank).put(x, -1, c + 2, s.plank, 'stairs', 0);
    for (const e of [-1, 1]) b.put(e, 4, c + 1, 'cream', 'beam', 1).put(e * 2, 4, c + 1, 'cream', 'post').put(e * 2, 5, c + 1, 'cream', 'post').put(e * 3, 5, c + 1, 'cream', 'beam', 1).put(e * 3, 6, c + 1, 'cream', 'post');
    b.put(0, 4, c + 1, s.timber);
    for (const e of [-1, 1]) b.put(e * 2, 2, c + 1, 'iron', 'sconce', 0);
    const side = flip * (a - 3);
    chimney(b, side - (flip > 0 ? 0 : 1), -c + 1, 0, ridge + 4, s);
    furnish(b, { x0: -a + 2, z0: 1, x1: a - 2, z1: c - 1, y: 0, door: [0, c - 1], through: [-a + 3, 1] }, 'hall', s, a + c);
    furnish(b, { x0: -a + 4, z0: -c + 1, x1: a - 4, z1: -2, y: 6, door: [a - 4, up] }, 'bedroom', s, a * c);
    site.set(b, 0, 0, 0);
    const floor = site.ground(0, 0);
    rooms.push({ name: 'lodge', at: [0, floor, c - 2] }, { name: 'store', at: [0, floor, -3] }, { name: 'loft', at: [0, floor + 6, -4] });
    // Hides drying on frames, a sled, and firewood for the winter.
    for (const [x, z] of [[-12 * flip, 8], [-12 * flip, 13]] as const) { const y = site.ground(x, z); for (const e of [-2, 2]) for (let h = site.ground(x + e, z); h < y + 4; h++) site.b.put(x + e, h, z, s.timber, 'post'); for (let i = -2; i <= 2; i++) site.b.put(x + i, y + 4, z, s.timber, 'rod', 1); for (const i of [-1, 0, 1]) for (const h of i ? [3] : [2, 3]) site.b.put(x + i, y + h, z, 'hide', 'sail', 0); }
    site.set(yard.lampPost(s), 3 * flip, 15).set(yard.campfire(s, false), -4 * flip, 20);
    rest(site, yard.logPile(s), 12 * flip, 2, 0, 2);
    rest(site, yard.logPile(s), 12 * flip, 6, 0, 2);
    rest(site, yard.rack(s), 6 * flip, 12, 0, 2);
    rest(site, yard.target(s), 15 * flip, 13, 2, 1);
    const sled = new Build();
    for (let i = -2; i <= 1; i++) for (const e of [-1, 0, 1]) sled.put(e, 0, i, e || i === -2 ? s.plank : 'hide', 'slab');
    for (const e of [-1, 1]) sled.put(e, 0, 2, s.timber, 'stairs', 2);
    sled.put(0, 0, 3, 'rope', 'rod', 0).put(0, 0, 2, s.timber, 'beam', 1);
    rest(site, sled, 9 * flip, 17, between(random, 0, 3));
  },
};

const archway: Plan = {
  name: 'Natural stone arch', home: 'badlands', tier: 1, about: 'Wind and water wore this through solid rock. Someone keeps a lantern under it.',
  reach: [-30, -22, 30, 24], land: (seed) => (x, z) => ledges(hills(x, z, 21, seed % 997) * 3 * ease(12, 24, Math.hypot(x, z * 1.3)) + 0.4, 2, 0.5), paths: [[[4, 24], [0, 10], [0, -10], [-5, -22]]], shot: { up: 9, far: 100 },
  trees: (x, z) => Math.hypot(x * 0.7, z) > 16 && Math.abs(x) > 8 && z < 2,
  make({ site, random, s, flip }) {
    const { b } = site;
    const seed = between(random, 1, 9999);
    const [wide, tall, deep] = [between(random, 12, 15), between(random, 16, 21), between(random, 3, 4)];
    const bands = ['redRock', 'redRock', 'sandRock', 'redRock', 'ochreRock', 'redRock', 'sandRock'];
    /** How far inside the rock a place is. Less than 0 is open air. */
    const rock = (x: number, y: number, z: number): number => {
      const r = Math.hypot(x / wide, y / tall);
      const thick = 3.1 + 2.6 * (1 - ease(0, tall * 0.7, y)) + hills(x + y, z, 7, seed) * 1.1 + (Math.sign(x) === flip ? 0.9 : 0);
      const across = deep + 1.6 * (1 - ease(0, tall * 0.55, y)) + hills(x, y, 6, seed + 3) * 1.2;
      const drift = Math.sin(x / 9 + seed) * 1.6;
      // Harder bands stick out, and softer ones are worn back.
      const worn = y % 7 === 4 ? -0.5 : y % 7 === 2 ? 0.35 : 0;
      return Math.min(thick - Math.abs(r - 1) * (wide + tall) * 0.5, across - Math.abs(z - drift)) + worn;
    };
    const solid = new Set<string>();
    const reach = wide + 9;
    const base = Math.min(...[-wide, wide].map((x) => site.ground(x, 0)));
    for (let x = -reach; x <= reach; x++) for (let z = -9; z <= 9; z++) for (let y = 0; y < tall + 9; y++) if (rock(x, y, z) > 0) solid.add(`${x},${y},${z}`);
    // A broken stump beside it, left from an arch that fell long ago.
    const [sx, sz, high] = [flip * (wide + 11), -6, between(random, 6, 9)];
    for (const c of disc(4)) for (let y = 0; y < high; y++) if (c.d < 4.2 - y * 0.28 + hills(c.x + y, c.z, 4, seed) * 0.9) solid.add(`${sx + c.x},${y},${sz + c.z}`);
    // Keep only what's joined to the ground.
    const kept = new Set([...solid].filter((key) => key.split(',')[1] === '0'));
    for (const key of kept) { const [x, y, z] = key.split(',').map(Number) as Spot; for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) { const next = `${x + dx},${y + dy},${z + dz}`; if (solid.has(next)) kept.add(next); } }
    for (const key of kept) { const [x, y, z] = key.split(',').map(Number) as Spot; b.put(x, base + y, z, bands[(((base + y) % 7) + 7) % 7]!); if (y === 0) for (let h = base - 1; h >= site.ground(x, z); h--) b.add(x, h, z, bands[((h % 7) + 7) % 7]!); }
    for (const key of kept) { const [x, y, z] = key.split(',').map(Number) as Spot; if (!kept.has(`${x},${y + 1},${z}`) && random() < 0.05) b.add(x, base + y + 1, z, 'dryTuft', 'plant'); }
    // Somebody has been here: a lantern on a hook, and a ring of stones.
    const y = site.ground(0, 2);
    site.set(yard.campfire(s, false), -4 * flip, 2, 1);
    rest(site, yard.crates(between(random, 1, 99), 4), 3 * flip, 1, 0, 2);
    b.put(4 * flip, y, 5, s.timber, 'post').put(4 * flip, y + 1, 5, s.timber, 'post').put(4 * flip, y + 2, 5, s.timber, 'post').put(4 * flip, y + 3, 5, 'iron', 'lamp');
  },
};

const treehouse: Plan = {
  name: 'Treehouse', home: 'forest', tier: 2, about: 'A hermit\'s home round the trunk of a giant tree, with a rope bridge to a lookout.',
  reach: [-30, -26, 32, 28], land: (seed) => (x, z) => hills(x, z, 18, seed % 997) * 2 * ease(8, 18, Math.hypot(x, z)), paths: [[[-3, 28], [0, 16], [0, 7]]], shot: { up: 15, far: 118 },
  trees: (x, z) => Math.hypot(x, z) > 24 && z < 12 && x < 24,
  make({ site, s, random, flip, rooms }) {
    const { b } = site;
    const ground = site.ground(0, 0);
    const [floor, tall] = [ground + between(random, 9, 11), ground + between(random, 30, 35)];
    const log = s.log;
    const leaf = `${s.wood}Leaves`;
    /** A tree with a thick trunk, spreading roots and a wide crown. `bare` is where its branches start. */
    const grow = (x: number, z: number, top: number, thick: number, bare: number) => {
      const from = site.ground(x, z);
      const radius = (y: number) => thick * (1 - 0.45 * ((y - from) / (top - from)));
      for (let y = from - 4; y <= top; y++) for (const c of disc(Math.max(0, radius(y)))) b.put(x + c.x, y, z + c.z, log);
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + random() * 0.4; const out = thick + 1.6 + random() * 2; limb(b, [x, from + 2, z], [Math.round(x + Math.cos(a) * out), from - 1, Math.round(z + Math.sin(a) * out)], log, true); }
      const tips: Spot[] = [[x, top, z]];
      const many = Math.round(thick * 5) + 4;
      for (let i = 0; i < many; i++) {
        const y = Math.round(bare + ((top - bare) * i) / many);
        const a = i * 2.4 + random() * 0.5;
        const out = (5 + thick * 2) * (1 - 0.55 * ((y - bare) / (top - bare))) * (0.8 + random() * 0.4);
        const tip: Spot = [Math.round(x + Math.cos(a) * out), y + between(random, 1, 3), Math.round(z + Math.sin(a) * out)];
        limb(b, [x, y, z], tip, log);
        tips.push(tip);
        if (out > 5) tips.push([Math.round(x + Math.cos(a) * out * 0.55), y + 2, Math.round(z + Math.sin(a) * out * 0.55)]);
        for (const e of [-1, 1]) if (out > 5) { const fork: Spot = [Math.round(tip[0] + Math.cos(a + e) * 3), tip[1] + 1, Math.round(tip[2] + Math.sin(a + e) * 3)]; limb(b, tip, fork, log); tips.push(fork); }
      }
      for (const [tx, ty, tz] of tips) for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) for (let k = -3; k <= 3; k++) {
        const d = Math.hypot(i, j * 1.35, k);
        if (d < 3.3 - random() * 0.7 && Math.abs(i) + Math.abs(j) + Math.abs(k) <= 4) b.add(tx + i, ty + j, tz + k, leaf);
      }
    };
    const [lx, lz] = [18 * flip, -7];
    grow(0, 0, tall, 2.7, floor + 9);
    grow(lx, lz, floor + 15, 1.6, floor + 7);
    /** A round deck on a trunk, held up by struts from lower down. */
    const deck = (x: number, z: number, y: number, r: number, trunk: number) => {
      for (const c of disc(r)) if (c.d > trunk) b.put(x + c.x, y, z + c.z, c.d > r - 0.7 ? s.timber : s.plank);
      for (const c of rim(r)) b.put(x + c.x, y + 1, z + c.z, s.timber, 'fence');
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; limb(b, [Math.round(x + Math.cos(a) * trunk), y - 4, Math.round(z + Math.sin(a) * trunk)], [Math.round(x + Math.cos(a) * (r - 1)), y - 1, Math.round(z + Math.sin(a) * (r - 1))], s.timber); }
    };
    deck(0, 0, floor, 7, 2);
    deck(lx, lz, floor + 1, 3.4, 1);
    // The hut, built right round the trunk.
    const trunk = [...b.cells].filter(([key]) => { const [x, y, z] = Build.place(key); return Math.hypot(x, z) <= 2.6 && y > floor && y < floor + 18; });
    const a = 4;
    for (let x = -a; x <= a; x++) for (let z = -a; z <= a; z++) for (let y = 1; y < 5; y++) {
      const [ex, ez] = [Math.abs(x) === a, Math.abs(z) === a];
      if (!ex && !ez) { b.clear(x, floor + y, z); continue; }
      if (ex && ez) b.put(x, floor + y, z, log);
      else if (y === 4) b.put(x, floor + y, z, s.timber, 'lying', ez ? 1 : 0);
      else b.put(x, floor + y, z, y === 1 ? s.board : s.fill, 'half', ez ? (z > 0 ? 0 : 2) : x > 0 ? 1 : 3);
    }
    for (const [x, z] of [[a, 1], [a, -1], [-a, 1], [-a, -1], [2, -a], [-2, -a], [3, a], [-3, a]] as const) for (const y of [2, 3]) b.put(x, floor + y, z, 'window', 'pane');
    for (let y = 1; y < 4; y++) b.put(0, floor + y, a, y < 4 ? s.plankDark : s.timber, 'door', 0).put(-1, floor + y, a, s.timber).put(1, floor + y, a, s.timber);
    hip(b, 0, floor + 5, 0, a + 2, a + 2, s, 1.5, false, floor + 5);
    for (let x = -a; x <= a; x++) for (let z = -a; z <= a; z++) b.add(x, floor + 5, z, s.plank);
    for (const [key, kind] of trunk) { const [x, y, z] = Build.place(key); b.put(x, y, z, kind.block); }
    for (const [x, z] of [[3, 3], [-3, -3]] as const) b.put(x, floor + 4, z, 'iron', 'hanging');
    b.put(-3, floor + 1, 2, `${s.plankDark}+${s.flag}`, 'bedFoot', 0).put(-3, floor + 1, 1, `${s.plankDark}+${s.flag}`, 'bedHead', 0).put(3, floor + 1, -2, s.plank, 'table').put(3, floor + 2, -2, 'cream', 'candle').put(2, floor + 1, -3, s.plank, 'stool').put(-2, floor + 1, -3, s.plank, 'chest', 0).put(3, floor + 1, 2, 'barrel');
    rooms.push({ name: 'treehouse', at: [3, floor + 1, 3] });
    // A rope bridge, sagging in the middle.
    const [fromX, toX] = [6 * flip, lx - 3 * flip];
    const steps = Math.abs(toX - fromX);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = fromX + flip * i;
      const z = Math.round(-1 + (lz + 1) * t);
      const y = Math.round(floor + t - Math.sin(t * Math.PI) * 1.6);
      for (const k of [-1, 0, 1]) { b.clear(x, y + 1, z + k); b.put(x, y, z + k, s.plank).strap(x, y, z + k); for (let h = 2; h < 4; h++) if (!k && b.get(x, y + h, z)?.block === leaf) b.clear(x, y + h, z); }
      for (const k of [-2, 2]) b.put(x, y, z + k, s.timber, 'lying', 1).strap(x, y, z + k).put(x, y + 1, z + k, 'rope', 'fence');
    }
    // Two stripped trunks prop it up.
    for (const t of [0.34, 0.72]) {
      const i = Math.round(steps * t);
      const [px, pz] = [fromX + flip * i, Math.round(-1 + (lz + 1) * (i / steps))];
      for (let y = site.ground(px, pz) - 3; y < Math.round(floor + i / steps - Math.sin((i / steps) * Math.PI) * 1.6); y++) b.put(px, y, pz, log);
    }
    rooms.push({ name: 'lookout', at: [lx + 2 * flip, floor + 2, lz] });
    // Up the front of the trunk, through a gap in the deck.
    for (let y = ground; y <= floor; y++) { let z = 7; while (z > 1 && !b.has(0, y, z - 1)) z--; if (y < floor) b.add(0, y, 6, s.timber, 'ladder', 0).add(0, y, 5, log); }
    b.put(0, floor, 6, s.timber, 'ladder', 0);
    b.clear(0, floor + 1, 7).clear(0, floor + 1, 6);
    // Lanterns under the deck, a mushroom bed and a woodpile.
    for (let i = 0; i < 4; i++) { const [x, z] = [[5, 4], [-5, 4], [5, -4], [-5, -4]][i]!; let y = floor - 1; while (b.has(x!, y, z!)) y--; b.add(x!, y, z!, 'iron', 'hanging'); }
    site.set(yard.campfire(s, false), -7 * flip, 14).set(yard.lampPost(s), 3, 17);
    rest(site, yard.logPile(s), -9 * flip, 6, 1, 2);
    rest(site, yard.crates(between(random, 1, 99), 5), 8 * flip, 7, 0, 2);
  },
};

export const LANDMARKS: Record<string, Plan> = { campsite, graveyard, church, tradingPost, windmill, beacon, lighthouse, lodge, archway, treehouse };
export const landmarkNames = Object.fromEntries(Object.entries(LANDMARKS).map(([key, { name }]) => [key, name]));

/** Makes one. The same seed always gives the same one. Landmarks that belong to a biome are always made from its materials. */
/** `real` is the height of the game's own land, measured from where this stands: see Site. */
export function landmark(kind: string, seed: number, region: Region, real?: Ground): Landmark {
  const plan = kind === 'ruin' ? ruin : LANDMARKS[kind]!;
  const where = plan.home ?? region;
  const random = randomFrom(seed * 7919 + kind.length * 104729 + kind.charCodeAt(0));
  const { cloth } = REGIONS[where];
  const s = styleFor(where, plan.tier, { cloth: pick(random, [cloth, 'Red', 'Blue', 'Green', 'Gold'] as const) });
  const flip = random() < 0.5 ? 1 : -1;
  const natural = plan.land(seed);
  const [padX, padZ, r] = plan.pad ?? [0, 0, -99];
  const level = (x: number, z: number) => { const near = 1 - ease(r, r + 5, Math.hypot(x - padX * flip, z - padZ)); return near ? natural(x, z) * (1 - near) + natural(padX * flip, padZ) * near : natural(x, z); };
  const site = new Site(s, plan.reach, level, plan.sea ?? -99, undefined, real);
  const side = (seed & 2) > 0;
  const paths = typeof plan.paths === 'function' ? plan.paths(flip, side) : plan.paths;
  for (const path of paths) site.lane(path, 1.3);
  site.lay();
  const rooms: Landmark['rooms'] = [];
  plan.make({ site, s, random, flip, side, live: real !== undefined, rooms });
  const [, , x1, z1] = plan.reach;
  if (plan.trees) site.woods(Math.round((x1 * z1) / 45), 6, plan.trees, seed + 3);
  const { b } = site.plants();
  const [rx, rz] = paths[0]![0]!;
  const start: [number, number] = [Math.max(plan.reach[0] + 2, Math.min(x1 - 2, rx)), Math.max(plan.reach[1] + 2, Math.min(z1 - 2, rz))];
  return { build: b, name: plan.name, about: plan.about, shot: { at: [0, plan.shot.up, 0], turn: 28, up: 17, far: plan.shot.far }, road: [start[0], site.ground(...start), start[1]], rooms, site, open: (x, z) => !!plan.trees?.(x, z) };
}
