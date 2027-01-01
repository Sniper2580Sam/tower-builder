// The prefab kit. Every building is made facing south (+z), with its foot at y 0 and its middle at 0, 0.
import { Build, chance, type Spot, turn, WAYS } from './grid';
import { arch, bracket, curtain, disc, facing, hang, joists, lintel, pennant, props, rim, roof, roundTower, window } from './parts';
import { climb, furnish, type Use } from './rooms';
import type { Style } from './style';

interface Framed { floors?: number; ridge?: 'x' | 'z'; pitch?: number; over?: number; dormers?: number[]; attic?: boolean; lit?: number; boxes?: boolean }

/**
 * Timber-framed floors with a steep roof, standing on whatever is below `y`. Posts and beams stand a block proud of the
 * walls between them. a and c are how far it reaches each way from the middle. Returns the height of the ridge.
 */
export function framed(b: Build, x: number, y: number, z: number, a: number, c: number, s: Style, { floors = 1, ridge = 'z', pitch = 1, over = 2, dormers = [], attic = true, lit = 0.7, boxes = false }: Framed = {}): number {
  const post = (i: number, n: number) => (i + n) % 4 === 0 || Math.abs(i) === n;
  const sides: [number, number, number][] = [[0, a, c], [2, a, c], [1, c, a], [3, c, a]];
  const STOREY = 5;
  for (let f = 0; f < floors; f++) {
    const base = y + f * STOREY;
    for (let i = -a + 1; i < a; i++) for (let k = -c + 1; k < c; k++) { b.put(x + i, base, z + k, s.plank); for (let h = 1; h < STOREY; h++) b.clear(x + i, base + h, z + k); }
    for (const [way, n, reach] of sides) {
      const [fx, fz] = WAYS[way]!;
      const [sx, sz] = WAYS[turn(way, 1)]!;
      const at = (i: number) => [x + sx * i + fx * reach, z + sz * i + fz * reach] as const;
      for (let i = -n; i <= n; i++) {
        const [px, pz] = at(i);
        b.put(px, base, pz, s.timber, 'lying', turn(way, 1));
        for (let h = 1; h < STOREY; h++) {
          if (post(i, n)) b.put(px, base + h, pz, s.timber);
          else b.put(px, base + h, pz, s.fill, 'half', way);
        }
      }
      // Each frame gets a window, or a pattern of braces.
      for (let i = -n; i < n; i += 4) {
        const [px, pz] = at(i + 2);
        const brace = `${s.fill}+${s.timber}`;
        if ((i / 4 + (way % 2) + f) % 2 === 0 || n <= 4) {
          window(b, [px, base + 2, pz], way, s, { lit: chance(px, base, pz, 21) < lit, box: boxes && f === 0 && chance(px, 7, pz) < 0.6 });
          for (const k of [1, 2, 3]) { const [qx, qz] = at(i + k); b.put(qx, base + 1, qz, brace, k === 2 ? 'stud' : k === 1 ? 'braceLeft' : 'braceRight', way); }
        } else {
          for (const k of [1, 3]) { const [qx, qz] = at(i + k); for (const h of [1, 2, 3, 4]) b.put(qx, base + h, qz, brace, (k === 1) === (h % 2 === 1) ? 'braceLeft' : 'braceRight', way); }
          for (const h of [1, 2, 3, 4]) b.put(px, base + h, pz, brace, 'stud', way);
        }
      }
    }
  }
  const eaves = y + floors * STOREY;
  for (const [way, n, reach] of sides) {
    const [fx, fz] = WAYS[way]!;
    const [sx, sz] = WAYS[turn(way, 1)]!;
    for (let i = -n; i <= n; i++) b.put(x + sx * i + fx * reach, eaves, z + sz * i + fz * reach, s.timber, 'lying', turn(way, 1));
  }
  for (let i = -a + 1; i < a; i++) for (let k = -c + 1; k < c; k++) b.put(x + i, eaves, z + k, s.plank);

  // The roof: a gentle kick at the eaves, then steep.
  const [half, long] = ridge === 'z' ? [a, c] : [c, a];
  const wide = half + over;
  const end = long + (over > 1 ? 2 : 1);
  const climb = (t: number) => (t < 2 ? t * 0.5 : 0.5 + (t - 1) * pitch);
  const main = (u: number, v: number) => (Math.abs(u) > wide || Math.abs(v) > end ? null : eaves + 0.5 + climb(wide - Math.abs(u)));
  const top = eaves + 0.5 + climb(wide);
  const peakOf = Math.min(top, eaves + 7.5);
  const front = half - 1;
  const dorm = (u: number, v: number) => {
    if (Math.abs(u) > front + 1) return null;
    let best: number | null = null;
    for (const d of dormers) if (Math.abs(v - d) <= 3) best = Math.max(best ?? -Infinity, peakOf - Math.abs(v - d));
    return best;
  };
  const height = (px: number, pz: number) => {
    const [u, v] = ridge === 'z' ? [px - x, pz - z] : [pz - z, px - x];
    return main(u, v);
  };
  const dormers2 = (px: number, pz: number) => {
    const [u, v] = ridge === 'z' ? [px - x, pz - z] : [pz - z, px - x];
    const [m, d] = [main(u, v), dorm(u, v)];
    return m !== null && d !== null && d > m + 0.4 ? d : null;
  };
  const reach = Math.max(wide, end) + 1;
  const spot = (u: number, h: number, v: number) => (ridge === 'z' ? [x + u, h, z + v] : [x + v, h, z + u]) as Spot;
  const put = (u: number, h: number, v: number, block: string, shape: Parameters<Build['put']>[4] = 'cube', way = 0) => (ridge === 'z' ? b.put(x + u, h, z + v, block, shape, way) : b.put(x + v, h, z + u, block, shape, turn(way, 1)));
  // Gable walls first, so the roof sits over them.
  const facingEnd = (e: number) => (e > 0 ? 0 : 2) + (ridge === 'z' ? 0 : 1);
  for (const e of [-1, 1]) for (let u = -half; u <= half; u++) {
    const under = Math.floor(main(u, 0)!) - 1;
    for (let h = eaves + 1; h < under; h++) {
      const beam = (h - eaves) % 5 === 0;
      if (beam) put(u, h, e * long, s.timber, 'lying', 1);
      else if (u % 4 === 0 || h === under - 1) put(u, h, e * long, s.timber);
      else put(u, h, e * long, `${s.fill}+${s.timber}`, Math.abs(u) % 4 === 2 ? 'half' : (u % 4 + 4) % 4 === 1 ? 'braceLeft' : 'braceRight', ridge === 'z' ? facingEnd(e) : facingEnd(e) - 1);
      if (!beam && Math.abs(u) % 4 === 2 && h < under - 1) put(u, h, e * long, s.fill, 'half', ridge === 'z' ? facingEnd(e) : facingEnd(e) - 1);
    }
  }
  if (attic && half >= 4) for (const e of [-1, 1]) for (let h = eaves + 2; h < eaves + 4; h++) put(0, h, e * long, 'window', 'pane');
  for (const d of dormers) for (const e of [-1, 1]) for (let v = -2; v <= 2; v++) {
    const from = Math.floor(main(front, 0)!) - 2;
    for (let h = from; h < Math.floor(peakOf) - Math.abs(v) - 1; h++) {
      const glass = v === 0 && h > from + 1 && h < Math.floor(peakOf) - 2;
      put(e * front, h, d + v, glass ? 'window' : Math.abs(v) === 1 ? s.fill : s.timber, glass ? 'pane' : 'cube');
    }
  }
  const uv = (px: number, pz: number) => (ridge === 'z' ? [px - x, pz - z] : [pz - z, px - x]) as [number, number];
  roof(b, [x - reach, z - reach], [x + reach, z + reach], height, (px, pz) => { const [u, v] = uv(px, pz); return Math.abs(v) >= end || Math.abs(u) >= wide ? s.edge : s.tiles(px, pz); }, { snow: s.snow, over: true });
  if (dormers.length) {
    roof(b, [x - reach, z - reach], [x + reach, z + reach], dormers2, (px, pz) => (Math.abs(uv(px, pz)[0]) === front + 1 ? s.edge : s.tiles(px, pz)), { snow: s.snow, over: true, open: true });
    for (const d of dormers) for (const e of [-1, 1]) for (const v of [-2, 2]) for (let u = front - 1; u > 0; u--) for (let h = Math.ceil(main(u, 0)!); h < Math.floor(peakOf) - 3; h++) put(e * u, h, d + v, s.fill);
  }
  const comb = Math.ceil(Math.round(top * 2) / 2) - 1;
  for (let v = -end; v <= end; v++) put(0, comb, v, s.edge).put(ridge === 'z' ? x : x + v, comb + 1, ridge === 'z' ? z + v : z, s.edge, 'slab');
  for (const e of [-1, 1]) put(0, comb + 1, e * end, s.tier >= 3 ? 'brass' : s.timber, 'finial');
  // Tie beams every four blocks carry each floor, and a post stands on each to hold the ridge. Only wide buildings need
  // posts in the rooms as well, set well apart.
  const across = ridge === 'z' ? 'x' : 'z';
  const offset: [number, number] = [x - a, z - c];
  for (let f = 0; f <= floors; f++) joists(b, [x - a + 1, z - c + 1], [x + a - 1, z + c - 1], y + f * STOREY, offset, 4, s.timber, across);
  for (let v = -long; v <= long; v += 4) {
    for (let h = eaves + 1; h < comb; h++) b.add(...spot(0, h, v), s.timber, Math.abs(v) === long ? 'cube' : 'post');
    if (half > 4 && Math.abs(v) < long) for (const u of [-4, 4]) {
      for (let h = y + 1; h < eaves; h++) if ((h - y) % STOREY) put(u, h, v, s.timber, 'post');
      for (let h = eaves + 1; h < Math.floor(main(u, 0)!) - 1; h++) b.add(...spot(u, h, v), s.timber, 'post');
    }
  }
  for (let v = -end; v <= end; v++) b.strap(ridge === 'z' ? x : x + v, comb, ridge === 'z' ? z + v : z);
  return comb + 1;
}

/** A chimney with a wide hearth against an outside wall, or standing straight up through the roof. */
export function chimney(b: Build, x: number, z: number, from: number, to: number, s: Style, smoke = false): void {
  for (let y = from; y <= to; y++) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) b.put(x + dx, y, z + dz, s.tier >= 3 ? (y > to - 2 ? s.smooth : s.wall(x + dx, y, z + dz, y - from + 4, 14)) : s.wall(x + dx, y, z + dz, y - from, 20));
  for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) b.put(x + dx, to - 1, z + dz, s.smooth).put(x + dx, to, z + dz, s.dark, (dx + dz) % 2 ? 'slab' : 'wall');
  if (smoke) b.put(x, to + 1, z, 'embers', 'slab');
  // The fireplace, open towards the middle of the room.
  if (from === 0) { const side = z < 0 ? 1 : 0; const way = z < 0 ? 0 : 2; for (const dx of [0, 1]) b.put(x + dx, 0, z + side, 'embers', 'slab').clear(x + dx, 1, z + side).put(x + dx, 2, z + side, s.smooth, 'stairsTop', way); b.put(x, 1, z + side, 'iron', 'pot'); }
}

export interface HouseOptions extends Framed { /** What goes on downstairs and upstairs. */ use?: [Use, Use]; a?: number; c?: number; chimneys?: [number, number][]; porch?: boolean; door?: number; sign?: boolean }
/** A house, tavern, barracks or manor, depending on how big it is and what's added. */
export function house(s: Style, { a = 4, c = 6, chimneys = [], porch = true, door = 0, use = ['home', 'bedroom'], ...rest }: HouseOptions = {}): Build {
  const b = new Build();
  const stone = s.tier >= 2;
  for (let x = -a; x <= a; x++) for (let z = -c; z <= c; z++) for (let y = -5; y < 0; y++) b.put(x, y, z, s.wall(x, y, z, 0, 8));
  for (let x = -a + 1; x < a; x++) for (let z = -c + 1; z < c; z++) {
    b.put(x, -1, z, s.plank);
    const edge = Math.abs(x) === a - 1 || Math.abs(z) === c - 1;
    if (edge) for (let y = 0; y < 4; y++) b.put(x, y, z, stone ? s.wall(x, y, z, y + 1, 6) : s.board);
    else if (Math.min(a, c) > 4 && Math.abs(x) === 4 && (z + c) % 4 === 0) for (let y = 0; y < 4; y++) b.put(x, y, z, s.timber, 'post');
  }
  // Piers at the corners and along the sides, with a sloping foot between them.
  for (const [way, n, reach] of [[0, a, c], [2, a, c], [1, c, a], [3, c, a]] as const) {
    const [fx, fz] = WAYS[way]!;
    const [sx, sz] = WAYS[turn(way, 1)]!;
    for (let i = -n; i <= n; i++) {
      const [x, z] = [sx * i + fx * reach, sz * i + fz * reach];
      const pier = (i + n) % 4 === 0 || Math.abs(i) === n;
      if (pier) {
        for (let y = 0; y < 3; y++) b.put(x, y, z, stone ? (Math.abs(i) === n && s.tier >= 3 ? s.smooth : s.wall(x, y, z, y + 1, 6)) : s.log);
        b.put(x, 3, z, stone && s.tier >= 3 ? s.smooth : s.timber, Math.abs(i) === n ? 'cube' : 'stairsTop', way);
      } else {
        b.put(x, 0, z, stone ? s.smooth : s.timber, stone ? 'stairs' : 'slab', way);
        if ((i + n) % 4 === 2 && !(way === 0 && Math.abs(i - door) < 2)) window(b, [x - fx, 1, z - fz], way, s, { lit: chance(x, 1, z, 22) < 0.75, shutters: s.tier >= 2 });
      }
    }
  }
  // The front door, under an arch, with a lantern each side.
  for (const dx of [-1, 0, 1]) for (let y = 0; y < 4; y++) b.clear(door + dx, y, c);
  for (let y = 0; y < 3; y++) { b.put(door, y, c - 1, s.plankDark, 'panel', 0); if (y === 2) b.put(door, y, c - 1, s.timber, 'slabTop'); b.put(door - 1, y, c - 1, s.timber).put(door + 1, y, c - 1, s.timber); }
  b.put(door, 0, c, s.smooth, 'slab').put(door, -1, c + 1, s.smooth, 'slab').put(door, -1, c, s.smooth);
  bracket(b, [door - 2, 2, c - (Math.abs(door - 2 + a) % 4 === 0 ? 0 : 1)], 0);
  bracket(b, [door + 2, 2, c - (Math.abs(door + 2 + a) % 4 === 0 ? 0 : 1)], 0);
  // A dormer can't share its bit of roof with a chimney.
  const along = rest.ridge === 'x' ? 0 : 1;
  const dormers = (rest.dormers ?? []).filter((d) => !chimneys.some((spot) => [0, 1].some((i) => Math.abs(spot[along] + i - d) <= 2)));
  const top = framed(b, 0, 4, 0, a, c, s, { floors: 1, ...rest, dormers });
  if (porch) {
    for (const dx of [-2, 2]) { b.put(door + dx, -1, c + 2, s.rough); for (let y = 0; y < 3; y++) b.put(door + dx, y, c + 2, s.timber, 'post'); }
    roof(b, [door - 3, c + 1], [door + 3, c + 3], (x) => 3.5 + 3 - Math.abs(x - door), (x, z) => (Math.abs(x - door) === 3 || z === c + 3 ? s.edge : s.tiles(x, z)), { snow: s.snow, over: true });
    for (let dx = -2; dx <= 2; dx++) b.add(door + dx, 3, c + 2, s.timber, 'lying', 1);
  }
  for (const [x, z] of chimneys) chimney(b, x, z, 0, top + 3, s);
  // A ladder in a corner clear of the chimneys and posts, then everyone's things.
  const corners = [1, -1].flatMap((ez) => [1, -1].map((ex) => ({ lx: ex * ((a - 2) % 4 === 0 && (c - 2) % 4 === 0 ? a - 3 : a - 2), lz: -ez * (c - 2), ex })));
  const { lx, lz, ex } = corners.find((p) => !chimneys.some(([x, z]) => p.lx >= x - 1 && p.lx <= x + 2 && p.lz >= z - 1 && p.lz <= z + 2)) ?? corners[0]!;
  const up = ex > 0 ? 3 : 1;
  climb(b, lx, lz, 0, 4, up, s);
  furnish(b, { x0: -a + 2, z0: -c + 2, x1: a - 2, z1: c - 2, y: 0, door: [door, c - 2] }, use[0], s, a * 7 + c);
  for (let f = 0; f < (rest.floors ?? 1); f++) { if (f) climb(b, lx, lz, 4 + f * 5 - 4, 4 + f * 5, up, s); furnish(b, { x0: -a + 1, z0: -c + 1, x1: a - 1, z1: c - 1, y: 5 + f * 5, door: [lx, lz] }, use[1], s, a * 5 + c + f); }
  return b;
}

/** A gate through the walls, with a timber-framed guard room above and a tower each side. */
export interface GateOptions { grand?: boolean; towers?: 'round' | 'square'; top?: 'house' | 'open'; high?: number; peak?: 'cone' | 'open' }
export function gatehouse(s: Style, { grand = s.tier >= 4, towers = s.tier === 2 ? 'square' : 'round', top = 'house', high = grand ? 24 : s.tier === 2 ? 12 : 17, peak = 'cone' }: GateOptions = {}): Build {
  const b = new Build();
  const [half, deep, tall] = [2, 5, s.tier === 2 ? 8 : 9];
  const wide = half + 4;
  for (let x = -wide; x <= wide; x++) for (let z = -deep; z <= deep; z++) for (let y = -6; y < tall; y++) b.put(x, y, z, s.wall(x, y, z, y, tall));
  arch(b, [0, 0, 0], half, 7, -deep - 1, deep + 1, 0, s.tier >= 3 ? s.smooth : s.rough);
  lintel(b, 0, 7, -deep, deep, half, s.brick);
  if (tall > 8) lintel(b, 0, 8, -deep, deep, half, s.smooth);
  // The stones round the arch, front and back.
  for (const e of [-1, 1]) {
    for (let y = -1; y <= 7; y++) for (const x of [-half - 1, half + 1]) if (y < 6) b.put(x, y, e * (deep + 1), s.tier >= 3 ? s.smooth : s.rough);
    for (let x = -half - 1; x <= half + 1; x++) b.put(x, Math.abs(x) >= 2 ? 6 : 7, e * (deep + 1), x === 0 ? s.carved : s.tier >= 3 ? s.smooth : s.rough, Math.abs(x) === half + 1 || Math.abs(x) === 1 ? 'stairs' : 'cube', x < 0 ? 3 : 1);
    b.put(-1, 7, e * (deep + 1), s.smooth, 'stairs', 3).put(1, 7, e * (deep + 1), s.smooth, 'stairs', 1);
  }
  for (let z = -deep - 1; z <= deep + 1; z++) for (let x = -half; x <= half; x++) b.put(x, -1, z, s.lane);
  // A portcullis, half raised.
  for (let x = -half; x <= half; x++) for (let y = 3; y < 6; y++) if (!b.has(x, y, deep - 2)) b.put(x, y, deep - 2, 'iron', 'pane');
  for (const z of [-2, 1]) for (const x of [-half, half]) bracket(b, [x + Math.sign(x), 3, z], x < 0 ? 1 : 3);
  // A row of corbels carries the floor above.
  for (let x = -wide; x <= wide; x++) for (const e of [-1, 1]) b.put(x, tall - 1, e * (deep + 1), s.tier >= 3 ? s.smooth : s.timber, Math.abs(x) % 2 ? 'brace' : 'stairsTop', e > 0 ? 0 : 2);
  if (top === 'open') battlements(b, 0, tall, 0, wide, deep, s);
  else framed(b, 0, tall, 0, wide, deep + 1, s, { floors: 1, ridge: 'x', pitch: 1.5, over: 1, dormers: grand ? [-3, 3] : [0], lit: 0.95 });
  const r = towers === 'square' ? 2.4 : grand ? 4.3 : 3.3;
  for (const e of [-1, 1]) {
    const x = e * (wide + Math.floor(r));
    if (towers === 'square') squareTower(b, x + e, 1, 3, high, s, { top: peak === 'cone' ? 'hip' : 'open' });
    else roundTower(b, [x + e, 0, 2], r, high, s, { top: peak, banner: 0 });
    for (const y of [5]) hang(b, e * (half + 2), y, 0, deep + 1, 0, s);
    bracket(b, [e * (half + 2), 2, deep], 0);
  }
  if (top === 'house') furnish(b, { x0: -wide + 1, z0: -deep, x1: wide - 1, z1: deep, y: tall + 1 }, 'barracks', s, tall);
  return b;
}

/** A square stone tower with a timber top, or an open one with battlements. */
export function squareTower(b: Build, x: number, z: number, a: number, tall: number, s: Style, { top = 'hip' as 'hip' | 'open', y = 0 } = {}): void {
  for (let i = -a - 1; i <= a + 1; i++) for (let k = -a - 1; k <= a + 1; k++) {
    const out = Math.max(Math.abs(i), Math.abs(k));
    for (let h = -5; h < tall; h++) {
      if (out === a + 1) { if (h <= 1) b.put(x + i, y + h, z + k, s.wall(x + i, h, z + k, h, tall)); else if (h === 2) b.put(x + i, y + h, z + k, s.tier >= 3 ? s.smooth : s.rough, 'stairs', facing(i, k)); } else if (out === a || h < 0) b.put(x + i, y + h, z + k, Math.abs(i) === a && Math.abs(k) === a && s.tier >= 3 && h > 2 ? s.smooth : s.wall(x + i, h, z + k, h, tall));
      else if (!i && !k) b.put(x, y + h, z, s.timber); else if (h % 5 === 4) b.put(x + i, y + h, z + k, s.plank); else b.clear(x + i, y + h, z + k);
    }
  }
  for (let w = 0; w < 4; w++) {
    const [dx, dz] = WAYS[w]!;
    for (let h = 4; h < tall - 2; h += 5) for (let k = 0; k < 2; k++) b.put(x + dx * a, y + h + k, z + dz * a, (h + w) % 2 ? 'window' : 'coal', 'pane');
  }
  if (top === 'hip') {
    // A timber gallery that hangs over the walls.
    const g = a + 1;
    for (let i = -g; i <= g; i++) for (let k = -g; k <= g; k++) {
      const out = Math.max(Math.abs(i), Math.abs(k));
      b.put(x + i, y + tall, z + k, s.plank);
      if (out !== g) continue;
      const way = facing(i, k);
      const corner = Math.abs(i) === g && Math.abs(k) === g;
      b.put(x + i, y + tall - 1, z + k, s.timber, corner || (i + k) % 2 === 0 ? 'stairsTop' : 'brace', way);
      b.put(x + i, y + tall, z + k, s.timber, 'lying', turn(way, 1));
      const post = corner || (Math.abs(i) === g ? k : i) % 3 === 0;
      b.put(x + i, y + tall + 1, z + k, post ? s.timber : s.board).put(x + i, y + tall + 2, z + k, s.timber, post ? 'cube' : 'slab');
      if (post) b.put(x + i, y + tall + 3, z + k, s.timber);
      b.put(x + i, y + tall + 4, z + k, s.timber, 'lying', turn(way, 1));
    }
    hip(b, x, y + tall + 4, z, g + 1, g + 1, s, 1.5, true, y + tall + 1);
    b.put(x + 1, y + tall + 1, z, 'iron', 'lamp');
  } else {
    battlements(b, x, y + tall, z, a, a, s);
  }
}

/** A steep roof that slopes up from all four sides, flared at the eaves. a and c include the overhang. */
export function hip(b: Build, x: number, y: number, z: number, a: number, c: number, s: Style, pitch = 1.2, finial = true, posts = y + 1): number {
  const climb = (t: number) => (t < 2 ? t * 0.5 : 0.5 + (t - 1) * pitch);
  const height = (px: number, pz: number) => { const t = Math.min(a - Math.abs(px - x), c - Math.abs(pz - z)); return t < 0 ? null : y + 0.5 + climb(t); };
  roof(b, [x - a, z - c], [x + a, z + c], height, (px, pz) => (Math.min(a - Math.abs(px - x), c - Math.abs(pz - z)) === 0 ? s.edge : s.tiles(px, pz)), { snow: s.snow });
  const peak = Math.round((y + 0.5 + climb(Math.min(a, c))) * 2) / 2;
  const top = Math.ceil(peak);
  props(b, [x - a + 2, z - c + 2], [x + a - 2, z + c - 2], posts, height, 4, [x, z], s.timber);
  const long = Math.abs(a - c);
  for (let i = -long; i <= long; i++) b.put(x + (a > c ? i : 0), top - 1, z + (c > a ? i : 0), s.edge).put(x + (a > c ? i : 0), top, z + (c > a ? i : 0), s.edge, 'slab');
  if (finial) for (const e of long ? [-1, 1] : [0]) { const [px, pz] = [x + (a > c ? e * long : 0), z + (c > a ? e * long : 0)]; b.put(px, top, pz, s.tier >= 3 ? 'brass' : s.timber, 'finial'); if (s.tier >= 2 && (!long || e > 0)) { for (let h = 1; h < 5; h++) b.put(px, top + h, pz, 'iron', 'pole'); pennant(b, px, top + 3, pz, s); } }
  return top;
}

/** Corbels, a parapet and merlons round the top of something square. */
export function battlements(b: Build, x: number, y: number, z: number, a: number, c: number, s: Style): void {
  for (let i = -a - 1; i <= a + 1; i++) for (let k = -c - 1; k <= c + 1; k++) {
    if (Math.abs(i) <= a && Math.abs(k) <= c) { b.put(x + i, y - 1, z + k, Math.abs(i) > a - 2 || Math.abs(k) > c - 2 ? s.smooth : s.plank); continue; }
    const way = facing(i / (a + 1), k / (c + 1));
    const corner = Math.abs(i) === a + 1 && Math.abs(k) === c + 1;
    b.put(x + i, y - 1, z + k, s.smooth, corner || (i + k) % 2 === 0 || s.tier >= 4 ? 'stairsTop' : 'brace', way);
    b.put(x + i, y, z + k, s.brick);
    const n = Math.abs(i) === a + 1 ? k + c + 1 : i + a + 1;
    const merlon = corner || n % 4 === 0 || n % 4 === 1;
    b.put(x + i, y + 1, z + k, s.brick, merlon ? 'cube' : 'slab');
    if (merlon) b.put(x + i, y + 2, z + k, s.smooth, corner ? 'pyramid' : 'slab');
  }
}

/** A stone tower with a timber-framed house on top, jutting out all round. */
export function towerHouse(s: Style): Build {
  const b = new Build();
  const [a, tall] = [7, 12];
  for (let x = -a - 1; x <= a + 1; x++) for (let z = -a - 1; z <= a + 1; z++) {
    const out = Math.max(Math.abs(x), Math.abs(z));
    for (let y = -10; y < tall; y++) {
      if (out === a + 1) { if (y <= 1) b.put(x, y, z, s.wall(x, y, z, y, tall)); else if (y === 2) b.put(x, y, z, s.rough, 'stairs', facing(x, z)); } else if (out >= a - 1 || y < 0) b.put(x, y, z, s.wall(x, y, z, y, tall));
      else if (y === 5) b.put(x, y, z, s.plank); else if (Math.abs(x) === 4 && z % 4 === 0) b.put(x, y, z, s.timber, 'post');
    }
  }
  for (let w = 0; w < 4; w++) { const [fx, fz] = WAYS[w]!; const [sx, sz] = WAYS[turn(w, 1)]!; for (const i of [-3, 3]) for (const y of [3, 8]) for (const h of [0, 1]) b.put(sx * i + fx * a, y + h, sz * i + fz * a, y === 8 ? 'window' : 'coal', 'pane').clear(sx * i + fx * (a - 1), y + h, sz * i + fz * (a - 1)); for (let i = -a - 1; i <= a + 1; i++) b.put(sx * i + fx * (a + 1), tall - 1, sz * i + fz * (a + 1), s.timber, Math.abs(i) % 4 === 0 ? 'stairsTop' : 'brace', w); }
  joists(b, [-a + 2, -a + 2], [a - 2, a - 2], 5, [0, 0], 4, s.timber);
  furnish(b, { x0: -a + 2, z0: -a + 2, x1: a - 2, z1: a - 2, y: 0, high: 5 }, 'store', s, 4);
  for (let y = 6; y < 9; y++) b.clear(-2, y, a - 1);
  furnish(b, { x0: -a + 2, z0: -a + 2, x1: a - 2, z1: a - 2, y: 6, high: 6, door: [-2, a - 2] }, 'hall', s, 5);
  const top = framed(b, 0, tall, 0, a + 1, a + 1, s, { floors: 1, pitch: 1.5, over: 2, dormers: [-3, 3], lit: 0.95 });
  chimney(b, 3, -4, tall + 5, top + 3, s);
  climb(b, a - 2, -a + 2, 0, tall, 3, s);
  furnish(b, { x0: -a, z0: -a, x1: a, z1: a, y: tall + 1, door: [a - 2, -a + 2] }, 'bedroom', s, 6);
  // A stair up to a door on the first floor.
  for (let i = 0; i < 6; i++) for (let x = -1; x <= 1; x++) { for (let y = -10; y < i; y++) b.put(x - 2, y, a + 7 - i, s.wall(x, y, a + 7 - i, y, 8)); b.put(x - 2, i, a + 7 - i, s.rough, 'stairs', 0); }
  for (let x = -3; x <= -1; x++) for (let y = 2; y < 6; y++) b.put(x, y, a + 1, s.wall(x, y, a + 1, y, 8));
  for (let y = 6; y < 9; y++) b.put(-2, y, a, s.plankDark, 'panel', 0);
  for (const x of [-4, 0]) b.put(x, 6, a + 1, s.timber, 'post').put(x, 7, a + 1, s.timber, 'post').put(x, 5, a + 1, s.rough);
  bracket(b, [-4, 8, a], 0); hang(b, 5, 9, 0, a + 1, 0, s); hang(b, -5, 9, 0, a + 1, 0, s);
  return b;
}

export interface KeepOptions { grand?: boolean; turrets?: boolean; roofed?: boolean; tall?: number }
/** The lord's tower: thick walls, corner turrets, tall windows and a great roof inside the battlements. */
export function keep(s: Style, { grand = s.tier >= 4, turrets = true, roofed = true, tall = grand ? 33 : s.tier === 3 ? 24 : 14 }: KeepOptions = {}): Build {
  const b = new Build();
  const [a, c] = grand ? [9, 9] : s.tier === 3 ? [7, 7] : [6, 6];
  for (let x = -a - 1; x <= a + 1; x++) for (let z = -c - 1; z <= c + 1; z++) {
    const out = Math.max(Math.abs(x) - a, Math.abs(z) - c);
    for (let y = -6; y < tall; y++) {
      if (out === 1) { if (y <= 2) b.put(x, y, z, s.wall(x, y, z, y, tall)); else if (y === 3) b.put(x, y, z, s.smooth, 'stairs', facing(x, z)); continue; }
      if (out >= -1 || y < 0) b.put(x, y, z, s.wall(x, y, z, y, tall));
      else if (y === 0) b.put(x, y, z, s.rough);
      else if (y % 7 === 1) b.put(x, y, z, s.plank);
      else if (grand && Math.abs(x) === 4 && Math.abs(z) === 4 && y > 1) b.put(x, y, z, y % 7 === 0 ? s.carved : s.smooth, y % 7 === 0 ? 'cube' : 'post');
    }
  }
  for (let y = 1; y < tall; y += 7) joists(b, [-a + 2, -c + 2], [a - 2, c - 2], y, [0, 0], 4, s.timber);
  const floors = Math.floor((tall - 3) / 7);
  for (let w = 0; w < 4; w++) {
    const [fx, fz] = WAYS[w]!;
    const [sx, sz] = WAYS[turn(w, 1)]!;
    const n = a;
    for (let i = -n + 3; i <= n - 3; i++) {
      const pilaster = (i + n - 3) % 4 === 0;
      const [x, z] = [sx * i + fx * (c + 1), sz * i + fz * (c + 1)];
      for (let y = 3; y < tall - 1; y++) {
        if (pilaster) b.put(x, y, z, y % 7 === 6 ? s.smooth : s.wall(x, y, z, y, tall));
        else if (y % 7 === 6) b.put(x, y, z, s.smooth, 'slabTop');
      }
      if ((i + n - 3) % 4 === 2) for (let f = 0; f < floors; f++) {
        const y = 7 * f + (f ? 1 : 2) + 1;
        if (w === 0 && f === 0 && Math.abs(i) < 3) continue;
        for (let h = 0; h < 3; h++) b.put(x - fx, y + h, z - fz, 'window', 'pane').clear(x - fx * 2, y + h, z - fz * 2);
        b.put(x, y - 1, z, s.smooth, 'sill', w).put(x, y + 3, z, s.smooth, 'stairsTop', w);
      }
    }
  }
  battlements(b, 0, tall, 0, a, c, s);
  joists(b, [-a + 2, -c + 2], [a - 2, c - 2], tall - 1, [0, 0], 4, s.timber);
  // Turrets hang off the corners on rings of corbels, so the tower below stays clean.
  const r = grand ? 2.3 : 1.6;
  const from = tall - (grand ? 7 : 5);
  if (turrets) for (const [x, z] of [[-a, -c], [a, -c], [-a, c], [a, c]] as const) {
    for (const [step, size] of (grand ? [[1, 2.3], [2, 1.5], [3, 1]] : [[1, 1.6], [2, 1]]) as [number, number][]) for (const p of disc(size)) {
      const [px, pz] = [x + p.x - (step > 1 ? Math.sign(x) * (step > 2 ? 1 : 0) : 0), z + p.z - (step > 2 ? Math.sign(z) : 0)];
      if (Math.abs(px) <= a && Math.abs(pz) <= c) continue;
      const rimmed = WAYS.some(([dx, dz]) => Math.hypot(p.x + dx, p.z + dz) > size + 0.3);
      b.put(px, from - step, pz, s.smooth, rimmed ? 'stairsTop' : 'cube', facing(p.x, p.z));
    }
    for (const p of disc(r)) b.put(x + p.x, from - 1, z + p.z, s.smooth).strap(x + p.x, from - 1, z + p.z);
    roundTower(b, [x, from, z], r, tall + (grand ? 4 : 2) - from, s, { top: 'cone', slits: false, foot: false, steep: 1.9 });
    for (const [sx, sz] of [[Math.sign(x), 0], [0, Math.sign(z)]] as const) for (const h of [3, 4]) b.put(x + sx * Math.floor(r + 0.3), from + h, z + sz * Math.floor(r + 0.3), 'window', 'pane');
  }
  // A pier clasps each corner, all the way up to the turret it carries.
  for (const [x, z] of [[-a, -c], [a, -c], [-a, c], [a, c]] as const) for (let y = -6; y < from; y++) for (const [i, k] of [[1, 1], [1, 0], [0, 1]] as const) b.put(x + Math.sign(x) * i, y, z + Math.sign(z) * k, y % 7 === 6 ? s.smooth : s.wall(x + i, y, z + k, y, tall));
  // A steep roof set back behind the battlements.
  if (roofed) for (let x = -a + 2; x <= a - 2; x++) for (let z = -c + 2; z <= c - 2; z++) if (Math.max(Math.abs(x), Math.abs(z)) === a - 2) for (let y = tall; y < tall + 3; y++) b.put(x, y, z, s.tier >= 3 ? s.brick : s.fill);
  if (roofed) for (let w = 0; w < 4; w++) for (const i of [-3, 0, 3]) { const [fx, fz] = WAYS[w]!; const [sx, sz] = WAYS[turn(w, 1)]!; b.put(sx * i + fx * (a - 2), tall + 1, sz * i + fz * (a - 2), 'window', 'pane'); }
  if (roofed) hip(b, 0, tall + 3, 0, a, c, s, grand ? 2 : 1.75, true, tall);
  else { for (let h = 0; h < 7; h++) b.put(0, tall + h, 0, s.timber, h < 2 ? 'cube' : 'pole'); pennant(b, 0, tall + 5, 0, s); }
  // A room on every floor: the throne room at the bottom, then maps, a bedroom, the treasury and stores.
  const rooms: Use[] = ['throne', 'maps', 'bedroom', 'treasury', 'store'];
  for (let x = -1; x <= 1; x++) for (let y = 2; y < 6; y++) b.clear(x, y, c).clear(x, y, c - 1);
  for (let f = 0; f * 7 + 2 < tall - 4; f++) { const y = f * 7 + 2; furnish(b, { x0: -a + 2, z0: -c + 2, x1: a - 2, z1: c - 2, y, high: 6, door: f ? [a - 2, -c + 2] : [0, c - 2] }, rooms[f % rooms.length]!, s, f + 3); climb(b, a - 2, -c + 2, y, Math.min(y + 6, tall - 1), 3, s); }
  // A porch and a wide stair up to the door.
  const d = c + 1;
  for (let x = -4; x <= 4; x++) for (let z = d; z <= d + 4; z++) for (let y = -6; y < 8; y++) if (Math.abs(x) > 2 || z === d || y < 2 || y > 6) b.put(x, y, z, s.wall(x, y, z, y, 12));
  for (let x = -2; x <= 2; x++) for (let z = d; z <= d + 4; z++) for (let y = 2; y < (Math.abs(x) === 2 ? 5 : 6); y++) b.clear(x, y, z);
  for (const x of [-2, 2]) for (let z = d + 1; z <= d + 4; z++) b.put(x, 5, z, s.smooth, 'stairsTop', x < 0 ? 1 : 3);
  for (let y = 2; y < 6; y++) for (let x = -1; x <= 1; x++) b.put(x, y, d, s.plankDark);
  for (let step = 0; step < 3; step++) for (let x = -3; x <= 3; x++) { for (let y = -6; y < 1 - step; y++) b.put(x, y, d + 5 + step, s.wall(x, y, d + 5, 0, 8)); b.put(x, 1 - step, d + 5 + step, s.smooth, 'stairs', 0); }
  for (const x of [-4, 4]) { for (let y = -5; y < 3; y++) b.put(x, y, d + 7, s.smooth); b.put(x, 3, d + 7, 'iron', 'lamp'); bracket(b, [x, 4, d + 4], 0); }
  for (let x = -5; x <= 5; x++) b.put(x, 8, d + 5, s.smooth, 'stairsTop', 0);
  roof(b, [-5, d], [5, d + 5], (x) => 8 + 0.5 + (5 - Math.abs(x)) * 1, (x, z) => (Math.abs(x) === 5 || z === d + 5 ? s.edge : s.tiles(x, z)), { snow: s.snow });
  for (let x = -4; x <= 4; x++) for (let y = 8; y < 12 - Math.abs(x); y++) b.put(x, y, d + 4, s.brick);
  b.put(0, 9, d + 4, 'window', 'pane').put(0, 10, d + 4, 'window', 'pane');
  lintel(b, 0, 7, d, d + 4, 2, s.brick);
  // Banners on the outer pilasters.
  for (const i of [-a + 3, a - 3]) if (b.has(i, tall - 5, c + 1) && b.has(i, tall - 6, c + 1)) hang(b, i, tall - 5, 0, c + 2, 0, s);
  return b;
}

/** A long stone hall with buttresses, tall windows and a steep roof. */
export function greatHall(s: Style, { a = 5, c = 12 } = {}): Build {
  const b = new Build();
  const tall = 10;
  const slope = (x: number) => { const t = a + 2 - Math.abs(x); return tall + 0.5 + (t < 2 ? t * 0.5 : 0.5 + (t - 1) * 1.5) - 1; };
  for (let x = -a; x <= a; x++) for (let z = -c; z <= c; z++) {
    const edge = Math.abs(x) === a || Math.abs(z) === c;
    for (let y = -5; y < tall; y++) if (edge || y < 0) b.put(x, y, z, y === -1 && !edge ? s.smooth : s.wall(x, y, z, y, tall));
  }
  for (const e of [-1, 1]) for (let z = -c; z <= c; z++) {
    const way = e > 0 ? 1 : 3;
    const x = e * (a + 1);
    b.put(x, 0, z, s.wall(x, 0, z, 0, tall)).put(x, 1, z, s.smooth, 'stairs', way);
    for (let y = -5; y < 0; y++) b.put(x, y, z, s.wall(x, y, z, 0, tall));
    const pier = (z + c) % 4 === 0;
    if (pier) {
      for (let y = 0; y < tall - 1; y++) b.put(x, y, z, s.wall(x, y, z, y, tall));
      for (let y = -5; y < tall - 5; y++) b.put(x + e, y, z, s.wall(x + e, y, z, y, tall));
      b.put(x + e, tall - 5, z, s.smooth, 'stairs', way).put(x, tall - 1, z, s.smooth, 'stairs', way);
    } else if ((z + c) % 4 === 2) {
      for (let y = 3; y < 8; y++) b.put(e * a, y, z, 'window', 'pane');
      b.put(x, 2, z, s.smooth, 'sill', way).put(x, 8, z, s.smooth, 'stairsTop', way);
      for (const k of [-1, 1]) for (let y = 3; y < 8; y++) b.add(x, y, z + k, s.smooth, 'panel', way);
    }
    if (!pier) b.put(x, tall - 1, z, s.smooth, 'stairsTop', way);
  }
  for (const e of [-1, 1]) {
    // The end walls rise past the roof, with a stone coping.
    for (let x = -a; x <= a; x++) { const t = Math.ceil(slope(x)) + 1; for (let y = tall; y < t; y++) b.put(x, y, e * c, s.wall(x, y, e * c, y, tall + 8)); b.put(x, t, e * c, s.smooth, x ? 'stairs' : 'cube', x < 0 ? 3 : 1); if (Math.abs(x) < a) b.put(x, t - 1, e * c, s.smooth); }
    // A great round window at each end.
    lintel(b, 0, tall + 4, e * c, e * c, 2, s.brick);
    for (const { x, z: y, d } of disc(2.3)) b.put(x, tall + 1 + y, e * c, d > 1.9 ? s.smooth : 'window', d > 1.9 ? 'cube' : 'pane');
    for (const x of [-a, a]) { for (let y = -5; y < tall + 3; y++) b.put(x, y, e * (c + 1), s.wall(x, y, c, y, tall)); b.put(x, tall + 3, e * (c + 1), s.smooth, 'pyramid'); }
    for (let x = -a + 1; x < a; x++) { b.put(x, 0, e * (c + 1), s.smooth, 'stairs', e > 0 ? 0 : 2); for (let y = -5; y < 0; y++) b.put(x, y, e * (c + 1), s.rough); if (Math.abs(x) > 1) b.put(x, tall - 3, e * (c + 1), s.smooth, 'slabTop'); }
  }
  // Tie beams and posts hold up the long roof.
  for (let z = -c; z <= c; z += 4) { for (let x = -a + 1; x < a; x++) b.add(x, tall, z, s.timber, 'lying', 1).strap(x, tall, z); for (const e of [-1, 1]) b.add(e * (a - 1), tall - 1, z, s.timber, 'stairsTop', e > 0 ? 3 : 1).add(e * (a - 1), tall - 2, z, s.timber, 'brace', e > 0 ? 3 : 1); for (const x of [-2, 0, 2]) for (let y = tall; y < Math.floor(slope(x)) - 1; y++) b.add(x, y, z, s.timber, 'post').strap(x, y, z); }
  roof(b, [-a - 2, -c + 1], [a + 2, c - 1], slope, (x, z) => (Math.abs(x) === a + 2 ? s.edge : s.tiles(x, z)), { snow: s.snow, over: true });
  const ridge = Math.ceil(Math.round(slope(0) * 2) / 2);
  for (let z = -c + 1; z < c; z++) b.put(0, ridge - 1, z, s.edge).strap(0, ridge - 1, z).put(0, ridge, z, s.edge, 'slab');
  for (const e of [-1, 1]) b.put(0, ridge + 1, e * c, s.smooth).put(0, ridge + 2, e * c, 'brass', 'finial');
  // A slender spire half way along, with a bell in it.
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) for (let y = ridge - 3; y < ridge + 4; y++) b.put(x, y, z, s.timber, y < ridge ? 'cube' : 'post');
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) b.put(x, ridge, z, s.timber).put(x, ridge + 4, z, s.timber);
  b.put(0, ridge + 3, 0, 'brass', 'small').put(0, ridge + 1, 0, s.timber, 'pole').put(0, ridge + 2, 0, s.timber, 'pole');
  roof(b, [-2, -2], [2, 2], (x, z) => { const t = 2 - Math.max(Math.abs(x), Math.abs(z)); return Math.abs(x) === 2 && Math.abs(z) === 2 ? null : ridge + 5 + [0, 3, 6][t]!; }, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) === 2 ? s.edge : s.tiles(x, z)), { snow: s.snow });
  b.put(0, ridge + 11, 0, 'brass', 'finial');
  arch(b, [0, 0, 0], 2, 7, c - 1, c + 1, 0, s.smooth);
  lintel(b, 0, 8, c, c, 2, s.brick);
  for (let x = -2; x <= 2; x++) for (let y = 0; y < (Math.abs(x) === 2 ? 5 : 6); y++) b.put(x, y, c - 1, s.plankDark, 'cube');
  for (const x of [-3, 3]) bracket(b, [x, 3, c], 0);
  furnish(b, { x0: -a + 1, z0: -c + 1, x1: a - 1, z1: c - 2, y: 0, high: 10, door: [0, c - 2] }, 'hall', s, c);
  for (let x = -2; x <= 2; x++) b.put(x, -1, c + 1, s.smooth).put(x, -1, c + 2, s.smooth, 'slab');
  return b;
}
export { curtain, rim };
