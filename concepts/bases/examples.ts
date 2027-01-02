// The concept bases: the kit put together. Every base can be drawn in any region.
import { curtain, gatehouse, greatHall, house, keep, squareTower, towerHouse } from '../../src/world/kit/buildings';
import { Build, type Way } from '../../src/world/kit/grid';
import { palisade, roundTower } from '../../src/world/kit/parts';
import { ease, hills, ledges, outside, Site } from '../../src/world/kit/site';
import type { Shot } from '../../src/world/kit/grid';
import { type Region, styleFor, type Tier } from '../../src/world/kit/style';
import * as yard from '../../src/world/kit/yard';

export interface Base { name: string; tier: Tier; region: Region; size: string; about: string; shot: Shot; build(region: Region): Build }
const round = (from: (b: Build) => void) => { const b = new Build(); from(b); return b; };

/** Frontier: a war camp on a knoll, inside a ring of sharpened logs. */
const camp: Base = {
  name: 'War camp', tier: 1, region: 'forest', size: '34 x 34', about: 'Logs, hide and rope. Quick to raise and quick to burn.',
  shot: { at: [0, 3, 1], turn: 22, up: 31, far: 72 },
  build(region) {
    const s = styleFor(region, 1);
    const fence: [number, number][] = [[-4, 15], [-11, 13], [-16, 6], [-16, -5], [-10, -13], [1, -16], [11, -13], [16, -4], [15, 7], [10, 13], [4, 15]];
    const site = new Site(s, [-36, -36, 36, 36], (x, z) => { const d = outside(fence, x, z); return d < 1.5 ? 0 : -ease(1.5, 15, d) * (4.5 + hills(x, z, 19, 41) * 2) + hills(x, z, 9, 42) * 0.6 * ease(3, 9, d); });
    site.lane([[0, 36], [2, 27], [0, 19], [0, 8]], 1.7).lane([[0, 8], [-3, 2], [0, -6]], 1.2).lane([[0, 6], [9, 2]], 1.1).lay();
    const { b } = site;
    palisade(b, fence, (x, z) => Math.min(0, site.ground(x, z)), 4, s);
    site.set(yard.logGate(s), 0, 15).set(yard.tent(s, { a: 4, c: 5, grand: true }), 0, -8).set(yard.campfire(s), 0, 3);
    site.set(yard.tent(s), -10, 5, 1).set(yard.tent(s), -11, -3, 1).set(yard.tent(s), 9, -5, 3).set(yard.watchtower(s, 11), 10, 6);
    site.set(yard.crates(3, 9), 4, 9).set(yard.crates(8, 7), -8, -9).set(yard.rack(s), -6, 0, 1).set(yard.rack(s), 6, 0, 3).set(yard.cage(s), 11, 0).set(yard.logPile(s), 8, -10, 1).set(yard.cart(s), -5, 10, 1).set(yard.target(s), -13, -7, 1).set(yard.dummy(s), -5, 6);
    for (const [x, z, w] of [[-7, 20, 0], [7, 20, 0], [-16, 15, 3], [17, 14, 1]] as const) site.set(yard.spikes(s, 6), x, z, w);
    for (const [x, z] of [[-3, 21], [4, 24], [-2, 29]] as const) site.set(yard.lampPost(s, 2), x + (x < 0 ? -1 : 0), z);
    site.woods(34, 6, (x, z) => outside(fence, x, z) > 9 && z < 14 - Math.abs(x) * 0.35, 7);
    return site.plants().b;
  },
};

/** Stronghold: stone below and timber above, with a tower house on a mound. */
const outpost: Base = {
  name: 'Border outpost', tier: 2, region: 'frostlands', size: '56 x 52', about: 'Rough stone walls with covered timber galleries, and a tower house on a mound.',
  shot: { at: [0, 6, 0], turn: 30, up: 24, far: 118 },
  build(region) {
    const s = styleFor(region, 2);
    const walls: [number, number][] = [[-24, 22], [-24, -8], [-10, -22], [14, -22], [26, -10], [26, 22]];
    const mound = (x: number, z: number) => 6 * (1 - ease(9.5, 15, Math.hypot(x - 2, z + 9)));
    const site = new Site(s, [-50, -48, 52, 50], (x, z) => {
      const d = outside(walls, x, z);
      if (d < 3.5) return mound(x, z);
      // A dry ditch in front of the walls, except where the road crosses.
      const road = Math.abs(x) < 4 && z > 20;
      const ditch = road || z < -6 ? 0 : 4 * ease(3.5, 5, d) * (1 - ease(9, 11, d));
      return -ditch - ease(10, 30, d) * (z < 0 ? 12 : 3.5) + hills(x, z, 21, 51) * 2.4 * ease(9, 22, d);
    });
    site.lane([[2, 50], [-1, 38], [0, 30], [0, 12]], 1.9).lane([[0, 14], [-13, 12], [-14, 2]], 1.4).lane([[0, 14], [15, 12], [17, 2]], 1.4).lane([[0, 14], [1, 2]], 1.6).lay();
    const { b } = site;
    const wall = (from: [number, number], to: [number, number], out: number) => curtain(b, from, to, 0, 7, out, s, { hoarding: true, deep: 10 });
    wall([-24, 22], [-9, 22], 0); wall([9, 22], [26, 22], 0);
    wall([-24, 20], [-24, -7], 3); wall([26, 20], [26, -9], 1); wall([-9, -22], [13, -22], 2);
    // The back corners cut across in steps.
    for (let i = 0; i < 4; i++) { wall([-23 + i * 4, -9 - i * 4], [-19 + i * 4, -9 - i * 4], 2); wall([-20 + i * 4, -9 - i * 4], [-20 + i * 4, -13 - i * 4], 3); if (i < 3) { wall([25 - i * 4, -11 - i * 4], [21 - i * 4, -11 - i * 4], 2); wall([22 - i * 4, -11 - i * 4], [22 - i * 4, -15 - i * 4], 1); } }
    site.set(gatehouse(s), 0, 21, 0, 0);
    for (const [x, z, a] of [[-24, 22, 3], [26, 22, 3], [-24, -9, 2], [26, -10, 2], [-9, -22, 2], [14, -22, 2]] as const) site.set(round((t) => squareTower(t, 0, 0, a, a === 3 ? 13 : 11, s)), x, z, 0, 0);
    site.set(towerHouse(s), 2, -10, 0, 6);
    // Its stair carries on down the side of the mound to the yard.
    for (let i = 0; i < 6; i++) for (let x = -1; x <= 1; x++) { for (let y = -2; y < 5 - i; y++) b.put(x, y, 5 + i, s.wall(x, y, 5 + i, y + 2, 8)); b.put(x, 5 - i, 5 + i, s.rough, 'stairs', 0); }
    site.set(house(s, { a: 8, c: 4, ridge: 'x', dormers: [-4, 4], pitch: 1.5, chimneys: [[-6, -2]] }), -14, 6, 1, 0).set(yard.forge(s), 18, 2, 3, 0).set(yard.stable(s, 4), 17, 14, 2, 0).set(yard.well(s), 4, 8);
    site.set(yard.ballista(s), 20, -8, 1, 0).set(yard.ballista(s), -18, -7, 3, 0);
    site.set(yard.crates(5, 11), 7, 12).set(yard.logPile(s), 10, 3, 1).set(yard.cart(s), -6, 13, 1).set(yard.hayPile(), 9, 17).set(yard.rack(s), -7, 3).set(yard.target(s), -6, -3, 1).set(yard.target(s), -6, 0, 1).set(yard.dummy(s), -4, 5);
    for (const [x, z] of [[-4, 27], [4, 27], [-5, 34], [4, 42], [-4, 11], [5, 4], [11, 12]] as const) site.set(yard.lampPost(s), x, z);
    for (const [x, z, w] of [[-13, 33, 0], [-20, 33, 0], [13, 33, 0], [20, 33, 0], [37, 10, 1], [37, 0, 1]] as const) site.set(yard.spikes(s, 5), x, z, w);
    site.woods(46, 7, (x, z) => outside(walls, x, z) > 15 && !(Math.abs(x) < 8 && z > 0) && !(z > 22 && Math.abs(x) < 24), 9);
    return site.plants().b;
  },
};

/** Citadel: cut stone, round towers and tiled roofs on two levels, above a river. */
const citadel: Base = {
  name: 'River citadel', tier: 3, region: 'heartlands', size: '84 x 76', about: 'Cut stone on two levels, round towers, and a bridge as the only way in.',
  shot: { at: [0, 9, 2], turn: 32, up: 23, far: 172 },
  build(region) {
    const s = styleFor(region, 3);
    const walls: [number, number][] = [[-38, 30], [-38, -14], [-22, -34], [24, -34], [40, -16], [40, 30]];
    const inner = (z: number) => (z < -2 ? 6 : 0);
    const river = (x: number, z: number) => Math.abs(z - 48 - Math.sin(x / 19) * 5 - (x > 30 ? (x - 30) * 0.25 : 0));
    const site = new Site(s, [-66, -58, 68, 72], (x, z) => {
      const d = outside(walls, x, z);
      const deep = river(x, z);
      if (d < 4) return inner(z);
      const land = (z < -2 ? 6 : 0) * (1 - ease(4, 22, d)) - ease(4, 26, d) * 4 + hills(x, z, 26, 61) * 3.4 * ease(5, 24, d);
      return Math.min(land, land + (-11 - land) * (1 - ease(5, 12, deep)));
    }, -5);
    site.lane([[3, 72], [0, 62], [0, 36], [0, 10]], 2.1).lane([[0, 14], [-20, 14], [-28, 6]], 1.5).lane([[0, 14], [22, 14], [30, 6]], 1.5).lane([[0, -8], [0, -14]], 2).lane([[-26, -10], [26, -10]], 1.5).lay(12);
    const { b } = site;
    const tall = 10;
    const wall = (from: [number, number], to: [number, number], out: number, y = 0) => curtain(b, from, to, y, tall, out, s, { deep: 12 });
    wall([-38, 30], [-11, 30], 0); wall([11, 30], [40, 30], 0);
    wall([-38, 28], [-38, -14], 3); wall([40, 28], [40, -16], 1); wall([-22, -34], [24, -34], 2, 4);
    wall([-36, -15], [-30, -15], 2); wall([-30, -16], [-30, -24], 3, 2); wall([-28, -25], [-23, -25], 2, 4); wall([-22, -26], [-22, -34], 3, 4);
    wall([38, -17], [32, -17], 2); wall([32, -18], [32, -25], 1, 2); wall([30, -26], [25, -26], 2, 4); wall([24, -27], [24, -34], 1, 4);
    // The inner court stands six higher, behind a low wall with a broad stair.
    for (let x = -36; x <= 38; x++) {
      if (Math.abs(x) <= 4) { for (let i = 0; i < 6; i++) { for (let y = -2; y < i; y++) b.put(x, y, 3 - i, s.smooth); b.put(x, i, 3 - i, s.smooth, 'stairs', 0); } continue; }
      for (let y = -2; y < 6; y++) b.put(x, y, -2, s.wall(x, y, -2, y + 2, 9));
      const pier = Math.abs(x) % 6 === 5;
      if (pier) { for (let y = -2; y < 5; y++) b.put(x, y, -1, s.wall(x, y, -1, y + 2, 9)); b.put(x, 5, -1, s.smooth, 'stairs', 0); }
      b.put(x, 6, -2, s.smooth, pier ? 'cube' : 'wall'); if (pier && Math.abs(x) % 12 === 5) b.put(x, 7, -2, 'iron', 'lamp');
    }
    site.set(gatehouse(s), 0, 29, 0, 0);
    const towers: [number, number, number, number][] = [[-38, 30, 22, 0], [40, 30, 22, 0], [-38, 7, 17, 0], [40, 7, 17, 0], [-37, -15, 21, 0], [39, -17, 21, 0], [-22, -34, 20, 4], [24, -34, 20, 4], [1, -35, 15, 4]];
    for (const [x, z, h, y] of towers) site.set(round((t) => roundTower(t, [0, 0, 0], h > 20 ? 4.3 : 3.4, h, s, { top: h > 16 ? 'cone' : 'open', deep: 12, banner: z > 0 ? 0 : -1 })), x, z, 0, y);
    site.set(keep(s), 0, -19, 0, 6);
    site.set(greatHall(s, { a: 5, c: 8 }), -20, -12, 1, 6).set(house(s, { a: 8, c: 4, ridge: 'x', dormers: [-4, 4], pitch: 1.5, chimneys: [[-6, -2], [4, -2]] }), 20, -14, 0, 6);
    site.set(house(s, { a: 10, c: 4, ridge: 'x', dormers: [-6, 0, 6], pitch: 1.5, chimneys: [[7, -2]] }), -27, 15, 1, 0).set(yard.forge(s), 31, 15, 3, 0).set(yard.stable(s, 4), 18, 21, 2, 0).set(house(s, { a: 4, c: 4, chimneys: [[-3, -3]], pitch: 1.5, boxes: true }), -13, 19, 2, 0).set(house(s, { a: 4, c: 6, pitch: 1.5, dormers: [0], chimneys: [[2, -5]] }), 27, 3, 3, 0);
    site.set(yard.well(s), -10, 8, 0, 0).set(yard.stall(s, ['cabbage', 'hay', 'gold']), 11, 9, 3, 0).set(yard.stall(s, ['hide', 'red', 'hay'], 'blue'), 9, 14, 3, 0).set(yard.ballista(s), 1, -35, 2, 19).set(yard.cart(s), 7, 20).set(yard.crates(5, 11), 22, 10).set(yard.crates(9, 9), -20, 9).set(yard.hayPile(), 24, 24).set(yard.rack(s), -22, 20, 1).set(yard.target(s), -13, 1).set(yard.target(s), -17, 1).set(yard.dummy(s), -14, 5);
    for (const [x, z] of [[-4, 12], [4, 12], [-4, 20], [5, 21], [-18, 10], [19, 12], [-5, 6], [5, 6]] as const) site.set(yard.lampPost(s), x, z);
    for (const [x, z] of [[-9, -9], [9, -9], [-31, -6], [31, -8]] as const) site.set(yard.lampPost(s), x, z, 0, 6);
    bridge(site, 0, 35, 61, s);
    site.woods(64, 8, (x, z) => outside(walls, x, z) > 11 && river(x, z) > 13 && !(Math.abs(x) < 9 && z > 30), 11);
    return site.plants().b;
  },
};

/** A stone bridge on arches, running along z from one bank to the other. */
function bridge(site: Site, x: number, from: number, to: number, s: ReturnType<typeof styleFor>): void {
  const { b } = site;
  for (let z = from; z <= to; z++) {
    const k = (z - from) % 8;
    for (let i = -3; i <= 3; i++) {
      b.put(x + i, -1, z, Math.abs(i) === 3 ? s.smooth : s.lane);
      b.put(x + i, -2, z, s.brick);
      if (k <= 1) for (let y = -16; y < -2; y++) b.put(x + i, y, z, s.wall(x + i, y, z, y + 12, 12));
      else if (k === 2 || k === 7) { b.put(x + i, -3, z, s.brick).put(x + i, -4, z, s.smooth, 'stairsTop', k === 2 ? 0 : 2); } else if (k === 3 || k === 6) b.put(x + i, -3, z, s.smooth, 'stairsTop', k === 3 ? 0 : 2);
      if (i === 3 || i === -3) { b.put(x + i, 0, z, s.smooth, k === 0 ? 'cube' : 'wall'); if (k === 0) b.put(x + i, 1, z, 'iron', 'lamp'); }
    }
    if (k <= 1) for (const e of [-4, 4]) { for (let y = -16; y < -3; y++) b.put(x + e, y, z, s.wall(x + e, y, z, y + 12, 12)); b.put(x + e, -3, z, s.smooth, 'stairs', e > 0 ? 1 : 3); }
  }
}

/** A neutral village: a market square with everything round it. */
const village: Base = {
  name: 'Market village', tier: 2, region: 'heartlands', size: '66 x 60', about: 'Neutral. A market, a notice board for jobs, a tavern, a smithy and a mill.',
  shot: { at: [0, 5, 0], turn: 24, up: 27, far: 126 },
  build(region) {
    const s = styleFor(region, 3);
    const rustic = styleFor(region, 2);
    const stream = (x: number, z: number) => Math.abs(x + 31 - Math.sin(z / 13) * 4);
    const site = new Site(s, [-50, -44, 48, 46], (x, z) => { const d = Math.hypot(x * 0.9, z); const land = hills(x, z, 27, 71) * 3.2 * ease(19, 40, d) + (z < -24 ? ease(-24, -40, z) * 5 : 0); return stream(x, z) < 6 ? Math.min(land, land + (-5 - land) * (1 - ease(2.5, 6, stream(x, z)))) : land; }, -1);
    site.lane([[4, 46], [2, 32], [0, 20], [0, 0]], 2).lane([[0, 2], [-22, 4], [-50, 2]], 1.8).lane([[0, 0], [18, -4], [34, -6], [48, -3]], 1.7).lane([[0, 0], [2, -20]], 1.5);
    for (let x = -9; x <= 9; x++) for (let z = -8; z <= 8; z++) if (Math.hypot(x, z * 1.1) < 9.5) site.lane([[x, z], [x, z]], 0.4);
    site.lay();
    site.set(yard.well(s), 0, 0).set(yard.bellTower(s), 2, -14).set(yard.noticeBoard(s), -3, -7);
    site.set(yard.stall(s, ['cabbage', 'hay', 'gold'], 'red'), -6, 4, 1).set(yard.stall(s, ['hide', 'blue', 'hay'], 'blue'), 7, 3, 3).set(yard.stall(s, ['gold', 'cabbage', 'red'], 'green'), 5, -5, 0);
    site.set(house(s, { a: 8, c: 4, ridge: 'x', pitch: 1.5, dormers: [-4, 4], chimneys: [[-6, -2], [5, -2]], boxes: true }), -15, -10, 0);
    site.set(house(rustic, { a: 4, c: 6, pitch: 1.5, dormers: [0], chimneys: [[2, -3]], boxes: true }), 18, 7, 3).set(house(s, { a: 4, c: 4, pitch: 1.5, chimneys: [[-3, -3]], boxes: true }), 10, 20, 2).set(house(rustic, { a: 4, c: 6, pitch: 1.5, chimneys: [[2, 2]], boxes: true }), -9, 20, 2).set(house(s, { a: 4, c: 4, pitch: 1.5, chimneys: [[-3, 1]], boxes: true }), -22, 11, 1).set(house(rustic, { a: 4, c: 4, chimneys: [[-3, -3]], pitch: 1.5 }), 17, -14, 0);
    site.set(yard.forge(rustic), 33, 2, 2).set(yard.windmill(s), 32, -24).set(yard.stable(rustic), 30, 18, 3);
    site.set(yard.field(s), 20, 26).set(yard.field(s, 7, 8, 'cabbage'), 30, 27).set(yard.field(s, 9, 7), 16, -30).set(yard.field(s, 7, 7, 'cabbage'), -14, -26);
    site.set(yard.cart(s), 4, 12).set(yard.crates(4, 8), -10, 2).set(yard.crates(6, 8), 10, -6).set(yard.hayPile(), 23, 12).set(yard.logPile(s), 24, -4, 1);
    for (const [x, z] of [[-8, -2], [8, -1], [-3, 11], [4, 21], [-3, 30], [-18, 1], [20, -7], [34, -9], [-26, 7]] as const) site.set(yard.lampPost(s), x, z);
    // A little bridge over the stream.
    for (let x = -38; x <= -25; x++) for (let z = 1; z <= 5; z++) { const y = 0 + (x > -36 && x < -27 ? 1 : 0); site.b.put(x, y - 1, z, s.plank); if (z === 1 || z === 5) site.b.put(x, y, z, s.timber, 'fence'); else if (x === -36 || x === -27) site.b.put(x, 0, z, s.plank, 'slab'); if ((x + 38) % 5 === 1 && (z === 1 || z === 5)) for (let k = -7; k < y; k++) site.b.add(x, k, z, s.timber); }
    site.woods(44, 7, (x, z) => Math.hypot(x, z) > 34 && stream(x, z) > 6 && !(Math.hypot(x - 32, z + 24) < 14), 13);
    return site.plants(1.2).b;
  },
};

/** Dominion: ring inside ring, stepping up a mountain to a great keep. */
const dominion: Base = {
  name: 'Mountain fortress', tier: 4, region: 'highlands', size: '128 x 112', about: 'Three rings stepping up a crag. Each must fall before the next.',
  shot: { at: [0, 15, -2], turn: 32, up: 19, far: 262 },
  build(region) {
    const s = styleFor(region, 4);
    const outer: [number, number][] = [[-58, 46], [-58, -10], [-40, -44], [42, -44], [60, -10], [60, 46]];
    const middle = { x0: -36, x1: 38, z0: -38, z1: 12 };
    const top = { x0: -20, x1: 22, z0: -34, z1: -8 };
    const inMiddle = (x: number, z: number, m = 0) => x >= middle.x0 - m && x <= middle.x1 + m && z >= middle.z0 - m && z <= middle.z1 + m;
    const inTop = (x: number, z: number) => x >= top.x0 && x <= top.x1 && z >= top.z0 && z <= top.z1;
    const moat = (x: number, z: number) => { const d = outside(outer, x, z); return z > 38 && d > 5 && d < 17; };
    const site = new Site(s, [-88, -74, 90, 88], (x, z) => {
      const d = outside(outer, x, z);
      if (d < 4) return inTop(x, z) ? 16 : inMiddle(x, z) ? 9 : 0;
      if (moat(x, z)) return -10;
      const side = Math.max(ease(34, -6, z), ease(58, 84, Math.abs(x - 1)) * 0.75);
      const crag = -ease(3, 27, d) * (30 * side + 2) + hills(x, z, 22, 81) * (3 + 6 * side) * ease(5, 20, d);
      // The road comes up to the height of the bridge on a low bank.
      const bank = (1 - ease(5, 15, Math.abs(x - 1))) * (1 - ease(70, 87, z)) * ease(40, 60, z);
      return (ledges(crag, 5, 0.55) + hills(x, z, 8, 83) * 0.8) * (1 - bank);
    }, -4, (x, z) => moat(x, z));
    site.lane([[4, 88], [0, 76], [0, 54], [0, 30]], 2.4).lane([[0, 32], [-38, 32], [-46, 8]], 1.8).lane([[0, 32], [40, 32], [48, 8]], 1.8).lane([[0, 32], [0, 18]], 2.3).lane([[-28, -2], [30, -2]], 1.8).lane([[0, 8], [0, -4]], 2.1).lay(14);
    const { b } = site;
    const wall = (from: [number, number], to: [number, number], out: number, y: number, tall: number, deep = 14) => curtain(b, from, to, y, tall, out, s, { deep });
    // The outer ring.
    wall([-58, 46], [-13, 46], 0, 0, 10); wall([13, 46], [60, 46], 0, 0, 10); wall([-58, 44], [-58, -10], 3, 0, 10); wall([60, 44], [60, -10], 1, 0, 10);
    wall([-40, -44], [42, -44], 2, 4, 12, 20);
    for (let i = 0; i < 3; i++) { const [x, z] = [-57 + i * 6, -11 - i * 11]; wall([x, z], [x + 6, z], 2, i * 2, 10, 18); wall([x + 6, z], [x + 6, z - 11], 3, i * 2, 10, 18); wall([59 - i * 6, z], [53 - i * 6, z], 2, i * 2, 10, 18); wall([54 - i * 6, z], [54 - i * 6, z - 11], 1, i * 2, 10, 18); }
    // The middle ring, on its terrace.
    wall([middle.x0, middle.z1], [-9, middle.z1], 0, 9, 9); wall([10, middle.z1], [middle.x1, middle.z1], 0, 9, 9); wall([middle.x0, middle.z1 - 2], [middle.x0, middle.z0], 3, 9, 9); wall([middle.x1, middle.z1 - 2], [middle.x1, middle.z0], 1, 9, 9);
    // The terrace under the great keep.
    for (const [ax, az, bx, bz, out] of [[top.x0, top.z1, top.x1, top.z1, 0], [top.x0, top.z1, top.x0, top.z0, 3], [top.x1, top.z1, top.x1, top.z0, 1]] as const) { const n = Math.max(Math.abs(bx - ax), Math.abs(bz - az)); for (let i = 0; i <= n; i++) { const [x, z] = [ax + Math.sign(bx - ax) * i, az + Math.sign(bz - az) * i]; if (out === 0 && Math.abs(x - 1) <= 4) continue; for (let y = 7; y < 16; y++) b.put(x, y, z, s.wall(x, y, z, y - 7, 10)); b.put(x, 16, z, s.smooth, i % 6 === 0 ? 'cube' : 'wall'); if (i % 12 === 0) b.put(x, 17, z, 'iron', 'lamp'); } }
    // The stair up to it meets the keep's own steps, with a landing either side of them.
    for (let i = 0; i < 7; i++) for (let x = -3; x <= 5; x++) { for (let y = 7; y < 9 + i; y++) b.put(x, y, top.z1 + 9 - i, s.smooth); b.put(x, 9 + i, top.z1 + 9 - i, s.smooth, 'stairs', 0); }
    for (let x = -3; x <= 5; x++) for (const z of [top.z1, top.z1 + 1, top.z1 + 2]) for (let y = 7; y < 16; y++) b.put(x, y, z, s.smooth);
    // The ramp from the outer court up to the middle gate.
    for (let i = 0; i < 9; i++) for (let x = -4; x <= 4; x++) { for (let y = -2; y < i; y++) b.put(x, y, 28 - i, s.wall(x, y, 28 - i, y + 2, 9)); b.put(x, i, 28 - i, s.smooth, 'stairs', 0); if (Math.abs(x) === 4) b.put(x, i, 28 - i, s.smooth).put(x, i + 1, 28 - i, s.smooth, 'wall'); }
    for (const z of [18, 19]) for (let x = -4; x <= 4; x++) { for (let y = -2; y < 8; y++) b.put(x, y, z, s.wall(x, y, z, y + 2, 9)); b.put(x, 8, z, Math.abs(x) === 4 ? s.smooth : s.lane); if (Math.abs(x) === 4) b.put(x, 9, z, s.smooth, 'wall'); }
    site.set(gatehouse(s), 0, 45, 0, 0).set(gatehouse(styleFor(region, 3)), 0, 11, 0, 9);
    const tower = (x: number, z: number, y: number, r: number, h: number, cone = true, banner = -1) => site.set(round((t) => roundTower(t, [0, 0, 0], r, h, s, { top: cone ? 'cone' : 'open', deep: 18, banner })), x, z, 0, y);
    for (const [x, z] of [[-58, 46], [60, 46]] as const) tower(x, z, 0, 5.3, 25, true, 0);
    for (const [x, z] of [[-35, 46], [36, 46]] as const) tower(x, z, 0, 3.4, 16, false, 0);
    for (const [x, z] of [[-58, 18], [60, 18]] as const) tower(x, z, 0, 3.4, 16, false);
    for (const [x, z] of [[-58, -10], [60, -10]] as const) tower(x, z, 0, 4.3, 21);
    for (const [x, z] of [[-40, -44], [42, -44]] as const) tower(x, z, 4, 4.8, 24);
    for (const [x, z] of [[-14, -45], [16, -45]] as const) tower(x, z, 4, 3.4, 18, false);
    for (const [x, z] of [[middle.x0, middle.z1], [middle.x1, middle.z1]] as const) tower(x, z, 9, 3.9, 20, true, 0);
    for (const [x, z] of [[middle.x0, -9], [middle.x1, -9]] as const) tower(x, z, 9, 3.4, 17);
    site.set(keep(s), 1, -22, 0, 16);
    site.set(greatHall(s, { a: 5, c: 8 }), -27, -25, 0, 9).set(house(s, { a: 8, c: 4, ridge: 'x', dormers: [-4, 4], pitch: 1.5, chimneys: [[-1, -2]] }), 30, -25, 3, 9).set(house(s, { a: 8, c: 4, ridge: 'x', dormers: [-4, 4], pitch: 1.5, chimneys: [[5, -2]] }), 24, 4, 2, 9).set(house(s, { a: 4, c: 6, pitch: 1.5, dormers: [0], chimneys: [[2, -3]] }), -27, 2, 1, 9);
    const low = (piece: Build, x: number, z: number, way: Way) => site.set(piece, x, z, way, 0);
    low(house(s, { a: 10, c: 4, ridge: 'x', dormers: [-6, 0, 6], pitch: 1.5, chimneys: [[-8, -2], [7, -2]] }), -48, 24, 1); low(house(s, { a: 10, c: 4, ridge: 'x', dormers: [-6, 0, 6], pitch: 1.5, chimneys: [[-8, -2]] }), 50, 5, 3);
    low(yard.forge(s), 50, 26, 3); low(yard.stable(s, 8), 25, 37, 2); low(yard.stable(s, 8), -25, 37, 2); low(house(s, { a: 4, c: 6, pitch: 1.5, dormers: [0], chimneys: [[2, -3]] }), -20, 24, 3); low(house(s, { a: 4, c: 6, pitch: 1.5, chimneys: [[2, -3]] }), 21, 24, 1); low(house(s, { a: 4, c: 4, pitch: 1.5, chimneys: [[-3, -3]] }), -47, 1, 1); low(yard.bellTower(s), -34, 23, 0); low(yard.well(s), 12, 33, 0); low(yard.stall(s, ['cabbage', 'hay', 'gold']), -11, 34, 1); low(yard.cart(s), 9, 27, 0); low(yard.ballista(s), 40, 20, 1); low(yard.ballista(s), 36, 24, 1);
    for (const [x, z] of [[-13, 30], [34, 30], [44, 14], [-42, 14], [-44, -6]] as const) low(yard.crates(x + 60, 10), x, z, 0);
    for (const [x, z, y] of [[-6, 34, 0], [6, 34, 0], [-6, 36, 0], [-24, 29, 0], [24, 30, 0], [-41, 31, 0], [44, 33, 0], [-10, 2, 9], [12, 1, 9], [-20, -4, 9], [20, -4, 9], [-14, -12, 16], [16, -12, 16]] as const) site.set(yard.lampPost(s), x, z, 0, y);
    for (const [x, z] of [[-36, 46], [36, 46]] as const) site.set(yard.ballista(s), x, z, 0, 17);
    bridge(site, 0, 52, 68, s);
    site.woods(170, 6, (x, z) => outside(outer, x, z) > 9 && !moat(x, z) && !(Math.abs(x) < 10 && z > 40), 17);
    return site.plants().b;
  },
};
export const BASES: Record<string, Base> = { camp, outpost, citadel, dominion, village };
