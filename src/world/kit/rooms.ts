// Furnishes a room for what it's used for.
import { Build, chance, turn, type Way, WAYS } from './grid';
import type { Style } from './style';

export type Use = 'home' | 'bedroom' | 'barracks' | 'tavern' | 'hall' | 'throne' | 'maps' | 'treasury' | 'store' | 'kitchen' | 'lookout' | 'chief';
/** The inside of a room: the floor is at y, and furniture stands on it from x0, z0 to x1, z1. */
export interface Room { x0: number; z0: number; x1: number; z1: number; y: number; high?: number; /** Where people come in, which stays clear. */ door?: [number, number]; /** Another way through, which stays clear too. */ through?: [number, number] }

export function furnish(b: Build, room: Room, use: Use, s: Style, salt = 1): void {
  const { x0, z0, x1, z1, y, high = 4, door, through } = room;
  if (x1 - x0 < 2 || z1 - z0 < 2) return;
  const blanket = `${s.plankDark}+${s.flag}`;
  const [midX, midZ] = [Math.round((x0 + x1) / 2), Math.round((z0 + z1) / 2)];
  let roll = 0;
  const random = () => chance(x0 * 31 + roll++, y, z0 * 17 + z1, salt);
  const ways = [door, through].filter((way) => !!way);
  const free = (x: number, z: number, h = 0) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && !b.has(x, y + h, z) && !ways.some((way) => Math.abs(x - way[0]) <= 1 && Math.abs(z - way[1]) <= 2)
    // Nobody puts a bed in front of the fire.
    && !WAYS.some(([dx, dz]) => b.get(x + dx, y, z + dz)?.block === 'embers');
  const put = (x: number, h: number, z: number, block: string, shape: Parameters<Build['put']>[4] = 'cube', way = 0) => b.put(x, y + h, z, block, shape, way);

  /** Every place along the walls, with the way that faces into the room, in a shuffled order. */
  const walls: { x: number; z: number; way: Way }[] = [];
  for (let x = x0; x <= x1; x++) walls.push({ x, z: z0, way: 0 }, { x, z: z1, way: 2 });
  for (let z = z0 + 1; z < z1; z++) walls.push({ x: x0, z, way: 1 }, { x: x1, z, way: 3 });
  walls.sort((p, q) => chance(p.x, 1, p.z, salt) - chance(q.x, 1, q.z, salt));
  /** Puts something against a wall, if there's room. `wide` is along the wall and `deep` is out from it. */
  const against = (wide: number, deep: number, place: (at: (along: number, out: number) => [number, number], way: Way) => void, tall = 1, hung = false): boolean => {
    for (const { x, z, way } of walls) {
      const [fx, fz] = WAYS[way]!;
      const [sx, sz] = WAYS[turn(way, 1)]!;
      const at = (along: number, out: number): [number, number] => [x + sx * along + fx * out, z + sz * along + fz * out];
      let room = true;
      for (let i = 0; i < wide && room; i++) for (let k = 0; k < deep && room; k++) for (let h = 0; h < tall; h++) if (!free(...at(i, k), h) || (hung && !k && !b.has(x + sx * i - fx, y + h, z + sz * i - fz))) room = false;
      if (!room) continue;
      place(at, way);
      return true;
    }
    return false;
  };
  const bed = () => against(1, 2, (at, way) => { const [[hx, hz], [fx, fz]] = [at(0, 0), at(0, 1)]; put(hx, 0, hz, blanket, 'bedHead', way); put(fx, 0, fz, blanket, 'bedFoot', way); });
  const bunk = () => against(1, 2, (at, way) => { for (const h of [0, 1.0]) { const [[hx, hz], [fx, fz]] = [at(0, 0), at(0, 1)]; put(hx, h, hz, blanket, 'bedHead', way); put(fx, h, fz, blanket, 'bedFoot', way); } }, 2);
  const chest = () => against(1, 1, (at, way) => { const [x, z] = at(0, 0); put(x, 0, z, s.plank, 'chest', way); });
  const shelves = (wide = 2) => against(wide, 1, (at, way) => { for (let i = 0; i < wide; i++) for (let h = 0; h < Math.min(2, high - 1); h++) { const [x, z] = at(i, 0); put(x, h, z, s.plankDark, 'shelf', way); } }, 2, true);
  const armour = () => against(1, 1, (at, way) => { const [x, z] = at(0, 0); put(x, 0, z, s.timber, 'armour', way); }, 2);
  const arms = () => against(1, 1, (at, way) => { const [x, z] = at(0, 0); put(x, 0, z, s.plankDark, 'chest', way); put(x, 1, z, s.board, 'arms', way); }, 2, true);
  const barrels = () => against(1, 1, (at) => { const [x, z] = at(0, 0); put(x, 0, z, random() < 0.5 ? 'barrel' : 'crate'); if (random() < 0.4 && !b.has(x, y + 1, z)) put(x, 1, z, 'crate', 'small'); });
  const keg = () => against(1, 1, (at, way) => { const [x, z] = at(0, 0); put(x, 0, z, 'barrel', 'keg', way); });
  const desk = (wide = 1) => against(wide, 2, (at, way) => { for (let i = 0; i < wide; i++) { const [x, z] = at(i, 0); put(x, 0, z, s.plank, 'desk', way); } const [cx, cz] = at(0, 1); put(cx, 0, cz, s.plankDark, 'chair', turn(way, 2)); const [lx, lz] = at(wide - 1, 0); put(lx, 1, lz, 'cream', 'candle'); }, 2);
  /** A stone fireplace with a hood, and a pot on the fire. */
  const hasFire = () => { for (let x = x0 - 1; x <= x1 + 1; x++) for (let z = z0 - 1; z <= z1 + 1; z++) if (b.get(x, y, z)?.block === 'embers') return true; return false; };
  const hearth = () => !hasFire() && against(3, 1, (at, way) => {
    for (let i = 0; i < 3; i++) { const [x, z] = at(i, 0); put(x, 0, z, i === 1 ? 'embers' : s.rough, i === 1 ? 'slab' : 'cube'); if (i !== 1) put(x, 1, z, s.rough); else put(x, 1, z, 'iron', 'cauldron'); for (let h = 2; h < high; h++) put(x, h, z, h === 2 ? s.smooth : s.rough, h === 2 ? 'stairsTop' : 'cube', way); }
  }, 2);
  const rug = (w = 1, d = 1) => { for (let i = -w; i <= w; i++) for (let k = -d; k <= d; k++) if (free(midX + i, midZ + k)) put(midX + i, 0, midZ + k, 'rugRed', 'rug'); };
  /** A table with seats down both sides. */
  const table = (x: number, z: number, long: number, along: 'x' | 'z', seat: 'chair' | 'bench') => {
    const cells = Array.from({ length: long }, (_, i): [number, number] => (along === 'x' ? [x + i, z] : [x, z + i]));
    if (!cells.every(([cx, cz]) => free(cx, cz) || b.get(cx, y, cz)?.shape === 'rug')) return false;
    cells.forEach(([cx, cz], i) => {
      put(cx, 0, cz, s.plank, 'table');
      if (i % 3 === 1 || long === 1) put(cx, 1, cz, 'cream', 'candle'); else if (chance(cx, 2, cz, salt) < 0.35) put(cx, 1, cz, 'brass', 'pot');
      for (const e of [-1, 1]) { const [px, pz] = along === 'x' ? [cx, cz + e] : [cx + e, cz]; if (free(px, pz) || b.get(px, y, pz)?.shape === 'rug') put(px, 0, pz, s.plankDark, seat, along === 'x' ? (e > 0 ? 2 : 0) : e > 0 ? 3 : 1); }
    });
    return true;
  };
  const chandelier = (x: number, z: number) => {
    // Hangs from whatever is overhead, as long as that isn't too far up.
    let top = y + 3;
    while (top < y + 14 && !b.has(x, top, z)) top++;
    if (high < 4 || top === y + 14 || [1, 2].some((h) => b.has(x, top - h, z))) return;
    const at = Math.max(y + 2, Math.min(top - 1, y + 4));
    for (let h = at; h < top; h++) b.put(x, h, z, 'iron', 'pole');
    WAYS.forEach(([dx, dz], way) => { if (!b.has(x + dx, at, z + dz)) b.put(x + dx, at, z + dz, 'iron', 'branch', way); });
  };
  const wallLamp = () => { for (const { x, z, way } of walls) if (free(x, z, 2) && !b.has(x, y + 1, z) && b.has(x - WAYS[way]![0], y + 2, z - WAYS[way]![1])) { b.put(x, y + 2, z, 'iron', 'sconce', way); return; } };

  const size = (x1 - x0 + 1) * (z1 - z0 + 1);
  const many = (n: number, make: () => unknown) => { for (let i = 0; i < n; i++) make(); };
  const longways = x1 - x0 > z1 - z0 ? 'x' : 'z';
  switch (use) {
    case 'home':
      hearth(); rug(1, 1); table(midX - (longways === 'x' ? 1 : 0), midZ - (longways === 'z' ? 1 : 0), 2, longways, 'chair'); shelves(2); chest(); barrels(); if (size > 40) { desk(); shelves(2); } wallLamp(); break;
    case 'bedroom':
      many(size > 60 ? 3 : 2, () => { bed(); chest(); }); rug(1, 1); desk(); shelves(2); wallLamp(); break;
    case 'barracks':
      many(Math.min(9, Math.floor(size / 11)), bunk); many(3, chest); arms(); arms(); armour(); armour(); table(midX, midZ - 1, 3, 'z', 'bench'); wallLamp(); wallLamp(); break;
    case 'tavern':
      hearth(); many(3, keg); many(2, barrels); for (let i = x0 + 2; i <= x1 - 3; i += 5) for (const k of z1 - z0 > 6 ? [midZ - 2, midZ + 2] : [midZ]) table(i, k, 3, 'x', 'bench'); shelves(2); chandelier(midX, midZ); wallLamp(); wallLamp(); break;
    case 'hall': {
      // Two long tables, with the lord's seat at the far end.
      for (const e of longways === 'z' ? [midX - 2, midX + 2] : [midX]) table(e, z0 + 5, Math.max(3, z1 - z0 - 8), 'z', 'bench');
      for (let z = z0 + 3; z <= z1 - 1; z++) if (free(midX, z)) put(midX, 0, z, s.flag, 'rug');
      put(midX, 0, z0 + 1, 'brass', 'throne', 0); for (const e of [-2, 2]) { if (free(midX + e, z0 + 1)) put(midX + e, 0, z0 + 1, s.timber, 'armour', 0); b.add(midX + e, y + 3, z0, s.banner, 'cloth', 0); b.add(midX + e, y + 2, z0, `${s.banner}Tail`, 'cloth', 0); }
      for (let z = z0 + 4; z < z1; z += 6) chandelier(midX, z); many(4, arms); hearth(); break;
    }
    case 'throne':
      put(midX, 0, z0 + 1, 'brass', 'throne', 0); for (let z = z0 + 2; z <= z1; z++) if (free(midX, z)) put(midX, 0, z, s.flag, 'rug');
      for (const e of [-2, 2]) { for (let z = z0 + 3; z < z1 - 1; z += 3) if (free(midX + e, z)) put(midX + e, 0, z, s.timber, 'armour', e > 0 ? 3 : 1); b.add(midX + e, y + 4, z0, s.banner, 'cloth', 0); b.add(midX + e, y + 3, z0, `${s.banner}Tail`, 'cloth', 0); }
      chandelier(midX, midZ); many(3, arms); hearth(); wallLamp(); wallLamp(); break;
    case 'maps':
      for (let i = -1; i <= 1; i++) for (let k = 0; k <= 1; k++) if (free(midX + i, midZ + k)) put(midX + i, 0, midZ + k, s.plank, 'desk'); b.add(midX + 1, y + 1, midZ, 'cream', 'candle'); for (const [i, k, w] of [[-2, 0, 1], [2, 1, 3], [0, -1, 0], [0, 2, 2]] as const) if (free(midX + i, midZ + k)) put(midX + i, 0, midZ + k, s.plankDark, 'chair', w);
      many(4, () => shelves(2)); chest(); chandelier(midX, midZ); wallLamp(); break;
    case 'treasury':
      many(6, chest); many(3, () => against(1, 1, (at) => { const [x, z] = at(0, 0); put(x, 0, z, 'brass', random() < 0.5 ? 'small' : 'slab'); })); many(3, arms); many(2, armour); rug(1, 1); if (free(midX, midZ) || b.get(midX, y, midZ)?.shape === 'rug') put(midX, 0, midZ, 'brass', 'pyramid'); wallLamp(); break;
    case 'store': many(Math.floor(size / 5), barrels); many(3, chest); shelves(3); many(2, keg); wallLamp(); break;
    case 'kitchen': hearth(); table(midX, midZ, 2, 'x', 'bench'); many(3, barrels); keg(); shelves(3); wallLamp(); break;
    case 'lookout': chest(); barrels(); against(1, 1, (at) => { const [x, z] = at(0, 0); put(x, 0, z, s.plank, 'stool'); }); arms(); break;
    case 'chief': rug(1, 2); bed(); bed(); chest(); chest(); armour(); arms(); table(midX, midZ, 1, 'x', 'chair'); break;
  }
}

/** A ladder up through the floors, against a post or wall. Opens a hole in each floor it passes. */
export function climb(b: Build, x: number, z: number, from: number, to: number, way: number, s: Style): void {
  for (let y = from; y <= to; y++) b.put(x, y, z, s.timber, 'ladder', way);
}
