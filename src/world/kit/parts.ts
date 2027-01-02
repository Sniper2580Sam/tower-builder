// The pieces that buildings are made from: walls, round towers, roofs, windows, doors and so on.
import { Build, chance, type Spot, turn, type Way, WAYS } from './grid';
import type { Style } from './style';

/** The way that points most nearly in this direction. */
export const facing = (dx: number, dz: number): Way => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2);
/** All the places in a disc, with how far out they are. */
export function disc(r: number): { x: number; z: number; d: number }[] {
  const out = [];
  const n = Math.ceil(r);
  for (let x = -n; x <= n; x++) for (let z = -n; z <= n; z++) { const d = Math.hypot(x, z); if (d <= r + 0.3) out.push({ x, z, d }); }
  return out;
}
/** Only the rim of a disc, in order round it. */
export const rim = (r: number) => disc(r).filter(({ x, z }) => WAYS.some(([dx, dz]) => Math.hypot(x + dx, z + dz) > r + 0.3)).sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));

/**
 * Lays a roof over a smooth shape. `height` gives the surface at any place, or null where there's no roof. Every step
 * down becomes a stair, and the layer is always thick enough to hold together.
 */
export function roof(b: Build, [x0, z0]: [number, number], [x1, z1]: [number, number], height: (x: number, z: number) => number | null, cover: string | ((x: number, z: number) => string), { snow = false, over = false, open = false } = {}): void {
  const at = (x: number, z: number) => { const h = height(x, z); return h === null ? null : Math.round(h * 2) / 2; };
  const edges: Spot[] = [];
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const h = at(x, z);
    if (h === null) continue;
    const block = typeof cover === 'string' ? cover : cover(x, z);
    let [low, way] = [Infinity, 0];
    WAYS.forEach(([dx, dz], w) => { const n = at(x + dx, z + dz); if (n !== null && n < low) [low, way] = [n, w]; });
    // Over the edge counts as one step down, but a slope beside it matters more: that's how the steps of a gable join up.
    WAYS.forEach(([dx, dz], w) => { if (at(x + dx, z + dz) === null && h - 1 < low) [low, way] = [h - 1, w]; });
    const top = Math.ceil(h) - 1;
    const put = over ? b.put.bind(b) : b.add.bind(b);
    const drop = h - low;
    const shape = h % 1 ? 'slab' : drop >= 1 ? 'stairs' : 'cube';
    put(x, top, z, block, shape, way);
    let under = block;
    if (snow && block !== 'snowTop' && !(typeof cover === 'function' && !/^(shakes|slate|thatch|bark|terr|clay)/.test(block)) && chance(x >> 1, 9, z >> 1) > 0.1) {
      if (shape === 'cube') b.add(x, top + 1, z, 'snowTop', 'layer');
      else b.put(x, top, z, 'snowTop', shape, way);
      under = 'snowTop';
    }
    // The edges are one block thick, with nothing hanging under them.
    const [ex, ez] = WAYS[way]!;
    if (at(x + ex, z + ez) === null && WAYS.some(([dx, dz]) => { const n = at(x + dx, z + dz); return n !== null && Math.ceil(n) - 1 === top && n >= h; })) continue;
    // A big drop is an open edge, such as the front of a dormer, so leave what's under it showing.
    for (let y = top - 1; y >= Math.min(top - 1, open && drop > 3.5 ? top - 1 : Math.ceil(low) - 1); y--) put(x, y, z, y > low - 0.6 && drop > 1 ? under : block);
    if (WAYS.some(([dx, dz]) => at(x + dx, z + dz) === null)) edges.push([x, top - 1, z]);
  }
  // A lone block under the edge has nothing to hold it.
  for (const [x, y, z] of edges) if (!b.has(x, y - 1, z) && !WAYS.some(([dx, dz]) => b.has(x + dx, y, z + dz))) b.clear(x, y, z);
}

/** Timber posts under a roof, every few blocks, from `from` up to the covering. They carry it, and make an attic look real. */
export function props(b: Build, [x0, z0]: [number, number], [x1, z1]: [number, number], from: number, height: (x: number, z: number) => number | null, every: number, [mx, mz]: [number, number], block: string, allowed: (x: number, z: number) => boolean = () => true): void {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    if ((x - mx) % every || (z - mz) % every || !allowed(x, z)) continue;
    const h = height(x, z);
    if (h === null) continue;
    for (let y = from; y < Math.ceil(h) - 1; y++) b.add(x, y, z, block);
  }
}
/** Iron-strapped tie beams across a floor, every few blocks each way. They let a room go without posts. */
export function joists(b: Build, [x0, z0]: [number, number], [x1, z1]: [number, number], y: number, [mx, mz]: [number, number], every: number, block: string, ways: 'x' | 'z' | 'both' = 'both'): void {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const [alongX, alongZ] = [(z - mz) % every === 0 && ways !== 'z', (x - mx) % every === 0 && ways !== 'x'];
    if (alongX || alongZ) b.put(x, y, z, block, 'lying', alongX ? 1 : 0).strap(x, y, z);
  }
}
/** A lintel over an opening in stone, which can't reach across more than four blocks by itself. The iron is inside it. */
export function lintel(b: Build, x: number, y: number, z0: number, z1: number, half: number, stone: string): void {
  for (let z = z0; z <= z1; z++) for (let i = -half - 1; i <= half + 1; i++) b.put(x + i, y, z, stone).strap(x + i, y, z);
}

/** Squares off the very top of a column, ready for a finial, and returns the height above it. */
export function crown(b: Build, x: number, z: number, block: string): number {
  let y = 190;
  while (y > -60 && !b.has(x, y, z)) y--;
  b.put(x, y, z, block);
  return y + 1;
}

/** A round tower. Its middle is at x, z and its foot at y. Returns the height of its fighting top. */
export function roundTower(b: Build, [x, y, z]: Spot, r: number, tall: number, s: Style, { top = 'cone', deep = 5, foot = true, steep = 0, slits = true, banner = -1, lit = true }: { top?: 'cone' | 'open'; deep?: number; foot?: boolean; steep?: number; slits?: boolean; banner?: number; lit?: boolean } = {}): number {
  const wall = (px: number, py: number, pz: number) => s.wall(px, py, pz, py - y, tall);
  // A wide sloping foot.
  if (foot) for (const c of disc(r + 1)) for (let h = -deep; h <= 1; h++) b.put(x + c.x, y + h, z + c.z, wall(x + c.x, y + h, z + c.z));
  if (foot) for (const c of rim(r + 1)) if (c.d > r + 0.3) b.put(x + c.x, y + 2, z + c.z, s.tier >= 3 ? s.smooth : s.rough, 'stairs', facing(c.x, c.z));
  const inner = r - (r >= 4 ? 1.7 : 1);
  for (const c of disc(r)) {
    for (let h = 0; h < tall; h++) {
      const [px, py, pz] = [x + c.x, y + h, z + c.z];
      if (c.d > inner + 0.3) b.put(px, py, pz, wall(px, py, pz));
      else if (c.d === 0) b.put(px, py, pz, s.timber);
      else if (h % 5 === 0) b.put(px, py, pz, s.plank);
      else b.clear(px, py, pz);
    }
  }
  // Bands of dressed stone round the middle.
  const bands = tall > 15 ? [Math.round(tall * 0.36), Math.round(tall * 0.68)] : tall > 9 ? [Math.round(tall * 0.55)] : [];
  if (s.tier >= 3) for (const h of bands) for (const c of rim(r)) b.put(x + c.x, y + h, z + c.z, s.smooth);
  if (slits) for (let h = 4; h < tall - 3; h += 5) for (let w = 0; w < 4; w++) {
    const way = (w + (h % 2)) % 4;
    const [dx, dz] = WAYS[way]!;
    const n = Math.floor(r + 0.3);
    b.put(x + dx * n, y + h, z + dz * n, lit && (h / 5 + w) % 3 < 1.2 ? 'window' : 'coal', 'pane').put(x + dx * n, y + h + 1, z + dz * n, lit && (h / 5 + w) % 3 < 1.2 ? 'window' : 'coal', 'pane');
    if (s.tier >= 3) b.put(x + dx * (n + 1), y + h - 1, z + dz * (n + 1), s.smooth, 'sill', way);
  }
  // The fighting top sticks out on corbels.
  const ring = disc(r + 1).filter((c) => c.d > r + 0.3).sort((p, q) => Math.atan2(p.x, p.z) - Math.atan2(q.x, q.z));
  ring.forEach((c, i) => {
    const way = facing(c.x, c.z);
    b.put(x + c.x, y + tall - 1, z + c.z, s.tier >= 3 ? s.smooth : s.timber, s.tier >= 4 || i % 2 === 0 ? 'stairsTop' : s.tier === 3 ? 'stairsTop' : 'brace', way);
    b.put(x + c.x, y + tall, z + c.z, s.tier >= 3 ? s.brick : s.plankDark);
    const gap = i % 3 === 2;
    b.put(x + c.x, y + tall + 1, z + c.z, s.tier >= 3 ? s.brick : s.plankDark, gap ? 'slab' : 'cube');
    if (!gap && top === 'open') b.put(x + c.x, y + tall + 2, z + c.z, s.tier >= 3 ? s.smooth : s.plank, 'slab');
  });
  for (const c of disc(r)) b.put(x + c.x, y + tall - 1, z + c.z, s.tier >= 3 && c.d > inner ? s.smooth : s.plank);
  if (top === 'cone') {
    const often = r < 2.5 ? 2 : 3;
    ring.forEach((c, i) => { if (i % often === 0) { b.put(x + c.x, y + tall + 2, z + c.z, s.timber).put(x + c.x, y + tall + 3, z + c.z, s.timber); } });
    const wide = r + 1.7;
    const high = wide * (steep || (s.tier >= 4 ? 2.15 : 1.75));
    const base = y + tall + 4;
    // Flared at the bottom and steep at the top, like a witch's hat.
    const cone = (px: number, pz: number) => { const d = Math.hypot(px - x, pz - z); return d > wide ? null : base + high * (1 - d / wide) ** 1.28 + 0.4; };
    roof(b, [x - 12, z - 12], [x + 12, z + 12], cone, (px, pz) => (Math.hypot(px - x, pz - z) > wide - 1 ? s.edge : s.tiles(px, pz)), { snow: s.snow });
    props(b, [x - 6, z - 6], [x + 6, z + 6], y + tall, cone, r > 3.6 ? 3 : 2, [x, z], s.timber, (px, pz) => Math.hypot(px - x, pz - z) <= r);
    for (let h = y + tall; h < base + high * 0.72; h++) b.add(x, h, z, s.timber);
    ring.forEach((c, i) => { if (i % often === 0) for (let h = base; h < Math.ceil(cone(x + c.x, z + c.z)!) - 1; h++) b.add(x + c.x, h, z + c.z, s.timber); });
    const peak = crown(b, x, z, s.edge);
    b.put(x, peak, z, s.tier >= 3 ? 'brass' : s.timber, 'finial').put(x, peak + 1, z, 'iron', 'pole').put(x, peak + 2, z, 'iron', 'pole').put(x, peak + 3, z, 'iron', 'pole');
    pennant(b, x, peak + 2, z, s);
    b.add(x, y + tall, z + 1, 'iron', 'lamp');
  } else {
    b.put(x, y + tall, z, s.timber).put(x, y + tall + 1, z, s.timber, 'pole');
    for (let h = 2; h < 5; h++) b.put(x, y + tall + h, z, s.timber, 'pole');
    pennant(b, x, y + tall + 3, z, s);
  }
  if (banner >= 0) {
    // Clear of the arrow slits.
    const [dx, dz] = WAYS[turn(banner, 0)]!;
    const n = Math.floor(r + 0.3);
    let h = y + tall - 4;
    while (h > y + 3 && [h, h - 1].some((at) => b.get(x + dx * n, at, z + dz * n)?.shape === 'pane')) h--;
    hang(b, x, h, z, n + 1, banner, s);
  }
  return y + tall;
}

/** A flag streaming from a pole, two blocks deep and three long. */
export function pennant(b: Build, x: number, y: number, z: number, s: Style): void {
  for (const [i, h] of [[1, 0], [1, 1], [2, 0], [2, 1], [3, 1]] as const) b.put(x + i, y + h, z, s.flag, 'flag', 1);
}

/** A banner `out` blocks from x, z, on the side that faces `way`. */
export function hang(b: Build, x: number, y: number, z: number, out: number, way: number, s: Style): void {
  const [dx, dz] = WAYS[turn(way, 0)]!;
  b.put(x + dx * out, y, z + dz * out, s.banner, 'cloth', way).put(x + dx * out, y - 1, z + dz * out, `${s.banner}Tail`, 'cloth', way);
}

/** Walks along a straight line, giving each step and the place `side` blocks to its outer side. */
export function along([ax, az]: [number, number], [bx, bz]: [number, number], out: number, each: (place: (side: number) => [number, number], i: number, last: number) => void): void {
  const n = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
  const [ox, oz] = WAYS[turn(out, 0)]!;
  for (let i = 0; i <= n; i++) {
    const [x, z] = [Math.round(ax + ((bx - ax) * i) / Math.max(1, n)), Math.round(az + ((bz - az) * i) / Math.max(1, n))];
    each((side) => [x + ox * side, z + oz * side], i, n);
  }
}

/** A stone curtain wall, three thick, from one place to another. `out` is the way the enemy comes from. */
export function curtain(b: Build, from: [number, number], to: [number, number], y: number, tall: number, out: number, s: Style, { deep = 6, hoarding = false, lamps = true } = {}): void {
  const stone = s.tier >= 3 ? s.smooth : s.rough;
  along(from, to, out, (place, i, last) => {
    const pier = i % 7 === 3;
    for (let side = -2; side <= 0; side++) {
      const [x, z] = place(side);
      for (let h = -deep; h < tall; h++) b.put(x, y + h, z, h === tall - 1 && s.tier >= 3 ? s.smooth : s.wall(x, y + h, z, h, tall));
      for (let h = tall; h < tall + 4; h++) b.clear(x, y + h, z);
    }
    const [x, z] = place(1);
    for (let h = -deep; h <= 1; h++) b.put(x, y + h, z, s.wall(x, y + h, z, h, tall));
    b.put(x, y + 2, z, stone, 'stairs', out);
    if (pier) {
      for (let h = 2; h < tall - 3; h++) b.put(x, y + h, z, s.wall(x, y + h, z, h, tall));
      b.put(x, y + tall - 3, z, stone, 'stairs', out);
    } else if (i % 7 === 6 || i % 7 === 0) {
      if (s.tier >= 3 && i % 7 === 6) { const [sx, sz] = place(0); b.clear(sx, y + tall - 5, sz).clear(sx, y + tall - 4, sz); b.put(x, y + tall - 6, z, s.smooth, 'sill', out); }
    }
    // The top sticks out over whoever is below.
    b.put(x, y + tall - 1, z, s.tier >= 3 ? s.smooth : s.timber, i % 2 && s.tier < 4 ? 'brace' : 'stairsTop', out);
    const merlon = i % 4 < 2;
    if (!hoarding) {
      b.put(x, y + tall, z, s.tier >= 3 ? s.brick : s.rough);
      b.put(x, y + tall + 1, z, s.tier >= 3 ? s.brick : s.rough, merlon ? 'cube' : 'slab');
      if (merlon) b.put(x, y + tall + 2, z, stone, 'slab');
    } else {
      // A covered timber gallery.
      b.put(x, y + tall, z, s.board).put(x, y + tall + 1, z, s.board, i % 4 === 1 ? 'slab' : 'cube');
      const post = i % 4 === 3 || i === 0 || i === last;
      if (post) for (const side of [1, -2]) { const [px, pz] = place(side); for (let h = 0; h < 4; h++) b.put(px, y + tall + h, pz, s.timber, h && side < 0 ? 'post' : 'cube'); }
      const slope: [number, number, string][] = [[2, 3, s.edge], [1, 4, s.cover], [0, 5, s.cover], [-1, 5, s.cover], [-2, 4, s.cover], [-3, 3, s.edge]];
      for (const [side, h, block] of slope) {
        const [px, pz] = place(side);
        b.put(px, y + tall + h, pz, s.snow && block === s.cover ? 'snowTop' : block, 'stairs', side >= 0 ? out : turn(out, 2));
        if (side !== 2 && side !== -3) b.add(px, y + tall + h - 1, pz, block);
      }
    }
    // A rail along the inside edge.
    const [rx, rz] = place(-2);
    if (!hoarding) b.put(rx, y + tall, rz, s.tier >= 3 ? s.smooth : s.timber, s.tier >= 3 ? 'wall' : 'fence');
    if (lamps && !hoarding && i % 14 === 7) { b.put(rx, y + tall, rz, s.tier >= 3 ? s.smooth : s.timber, 'cube').put(rx, y + tall + 1, rz, 'iron', 'lamp'); }
    // Shallow piers on the inside.
    if (i % 7 === 3) { const [px, pz] = place(-3); for (let h = -2; h < tall - 2; h++) b.put(px, y + h, pz, s.wall(px, y + h, pz, h, tall)); b.put(px, y + tall - 2, pz, stone, 'stairs', turn(out, 2)); }
  });
}

/** A row of sharpened logs, any shape of path. */
export function palisade(b: Build, path: [number, number][], ground: (x: number, z: number) => number, tall: number, s: Style, { gap = () => false }: { gap?: (x: number, z: number) => boolean } = {}): void {
  const places = line(path);
  places.forEach(([x, z]) => {
    if (gap(x, z)) return;
    const y = ground(x, z);
    const h = tall + (chance(x, 1, z, 3) < 0.35 ? 1 : 0) - (chance(x, 2, z, 3) < 0.16 ? 1 : 0);
    for (let k = -2; k < h; k++) b.put(x, y + k, z, s.log, k < 0 ? 'cube' : 'stake');
    b.put(x, y + h, z, s.log, 'tip');
    if (s.tier >= 2) { b.put(x, y - 1, z, s.rough).put(x, y, z, s.rough); }
  });
}
/** Every block along a path of straight lines, joined side to side. */
export function line(path: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  const seen = new Set<string>();
  const add = (x: number, z: number) => { const k = `${x},${z}`; if (!seen.has(k)) { seen.add(k); out.push([x, z]); } };
  for (let i = 0; i + 1 < path.length; i++) {
    let [x, z] = path[i]!;
    const [tx, tz] = path[i + 1]!;
    const [dx, dz] = [Math.abs(tx - x), Math.abs(tz - z)];
    const [sx, sz] = [Math.sign(tx - x), Math.sign(tz - z)];
    let e = dx - dz;
    add(x, z);
    while (x !== tx || z !== tz) {
      // One way at a time, so there are no gaps at the corners.
      if (e * 2 > -dz && x !== tx && (e >= 0 || z === tz)) { e -= dz; x += sx; } else { e += dx; z += sz; }
      add(x, z);
    }
  }
  return out;
}

/** A pointed or round arch cut through a wall, `half` blocks either side of the middle. Runs along `way`. */
export function arch(b: Build, [x, y, z]: Spot, half: number, tall: number, from: number, to: number, way: number, trim: string): void {
  const [fx, fz] = WAYS[turn(way, 0)]!;
  const [sx, sz] = WAYS[turn(way, 1)]!;
  for (let d = from; d <= to; d++) for (let i = -half; i <= half; i++) {
    const [px, pz] = [x + fx * d + sx * i, z + fz * d + sz * i];
    const edge = half - Math.abs(i);
    const top = tall - (edge === 0 ? 2 : edge === 1 ? 1 : 0);
    for (let h = 0; h < top; h++) b.clear(px, y + h, pz);
    if (edge < 2 && half > 1) b.put(px, y + top, pz, trim, 'stairsTop', i < 0 ? turn(way, 1) : turn(way, 3));
  }
}

/** A window with a sill and shutters in a wall that faces `way`. x, y, z is the bottom of the glass. */
export function window(b: Build, [x, y, z]: Spot, way: number, s: Style, { tall = 2, wide = 1, lit = true, shutters = true, box = false } = {}): void {
  const [fx, fz] = WAYS[turn(way, 0)]!;
  const [sx, sz] = WAYS[turn(way, 1)]!;
  for (let i = 0; i < wide; i++) {
    const [px, pz] = [x + sx * i, z + sz * i];
    for (let h = 0; h < tall; h++) b.put(px, y + h, pz, lit ? 'window' : 'windowDark', 'pane');
    b.add(px + fx, y - 1, pz + fz, box ? s.plankDark : s.timber, box ? 'box' : 'sill', way);
    if (box) b.add(px + fx, y, pz + fz, 'redFlowers', 'plant');
  }
  if (shutters) for (const i of [-1, wide]) for (let h = 0; h < tall; h++) {
    const [px, pz] = [x + sx * i, z + sz * i];
    const wall = b.get(px, y + h, pz);
    if (wall?.shape === 'half') b.put(px, y + h, pz, `${wall.block}+${s.board}`, 'shutter', way);
    else b.add(px + fx, y + h, pz + fz, s.board, 'panel', way);
  }
}
/** A lantern hanging from a bracket on a wall that faces `way`. */
export function bracket(b: Build, [x, y, z]: Spot, way: number): void {
  const [fx, fz] = WAYS[turn(way, 0)]!;
  b.put(x + fx, y + 1, z + fz, 'iron', 'rod', way).put(x + fx, y, z + fz, 'iron', 'hanging', way);
}
