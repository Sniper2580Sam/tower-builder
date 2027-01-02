// Smaller prefabs and the things that fill a yard.
import { Build, chance, turn, WAYS } from './grid';
import { chimney, hip } from './buildings';
import { bracket, disc, facing, hang, pennant, rim, roof } from './parts';
import { furnish } from './rooms';
import type { Style } from './style';

const make = (fill: (b: Build) => void) => { const b = new Build(); fill(b); return b; };

/** A ridge tent on poles, with the front tied open. */
export const tent = (s: Style, { a = 2, c = 3, grand = false } = {}): Build => make((b) => {
  const cloth = grand ? s.flag : 'hide';
  const high = a + 1.5;
  for (const e of [-c, c]) for (let y = 0; y < high; y++) b.put(0, y, e, s.timber, 'post');
  for (let x = -a; x <= a; x++) for (let z = -c; z <= c; z++) b.put(x, -1, z, grand ? 'red' : 'hay');
  roof(b, [-a - 1, -c], [a + 1, c], (x) => 0.5 + (a + 1 - Math.abs(x)) * 1.5, (_x, z) => (grand && (z + c) % 4 < 2 ? 'cream' : !grand && Math.abs(z) === c ? 'hideRoof' : cloth));
  for (let x = -a; x <= a; x++) for (let y = 0; y < (a + 0.4 - Math.abs(x)) * 1.5; y++) { b.put(x, y, -c, grand ? 'cream' : 'hide'); if (Math.abs(x) > 1) b.put(x, y, c, grand ? 'cream' : 'hide'); }
  // Flaps tied back either side of the front pole, high enough to walk in under.
  for (const x of [-1, 1]) for (const z of [c, c - 1]) b.clear(x, 1, z);
  const top = Math.ceil(0.5 + (a + 1) * 1.5);
  for (const e of [-c, c]) b.put(0, top, e, s.timber, 'pole');
  furnish(b, { x0: -a + 1, z0: -c + 1, x1: a - 1, z1: c - 1, y: 0, door: [0, c - 1] }, 'chief', s, a + c);
  if (grand) { b.put(0, top + 1, c, s.timber, 'pole').put(0, top + 2, c, s.timber, 'pole'); pennant(b, 0, top + 1, c, s); b.put(0, 3, c - 1, 'iron', 'hanging'); for (let y = 4; y < top && !b.has(0, y, c - 1); y++) b.put(0, y, c - 1, 'iron', 'pole'); for (const x of [-a - 1, a + 1]) { for (let y = 0; y < 4; y++) b.put(x, y, c + 1, s.timber, 'pole'); hang(b, x, 3, c, 2, 0, s); } }
});

export const campfire = (s: Style, seats = true): Build => make((b) => {
  for (const { x, z, d } of disc(2)) { b.put(x, -1, z, 'mud'); if (d > 1.1 && d < 2) b.put(x, 0, z, s.rough, 'slab'); }
  for (const [x, z] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) b.put(x, 0, z, x || z ? 'coal' : 'embers', x || z ? 'slab' : 'cube');
  b.put(0, 1, 0, 'flame', 'pyramid');
  for (const x of [-2, 2]) for (let y = 0; y < 4; y++) b.put(x, y, 0, s.timber, 'post');
  for (let x = -2; x <= 2; x++) b.put(x, 4, 0, s.timber, 'beam', 1);
  b.put(0, 3, 0, 'iron', 'pole').put(0, 2, 0, 'iron', 'cauldron');
  if (seats) for (const [x, z, w] of [[-4, 0, 0], [0, 4, 1], [4, 0, 0], [0, -4, 1]] as const) for (let i = -1; i <= 1; i++) b.put(x + (w ? i : 0), 0, z + (w ? 0 : i), s.log, 'lying', w);
});

/** A log watchtower on splayed legs, with a thatched lookout. */
export const watchtower = (s: Style, tall = 10): Build => make((b) => {
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]] as const) {
    for (let y = -3; y <= tall + 4; y++) b.put(x, y, z, s.log);
    b.put(x + Math.sign(x), -1, z + Math.sign(z), s.rough); b.put(x + Math.sign(x), 0, z, s.rough, 'stairs', facing(x, 0)); b.put(x, 0, z + Math.sign(z), s.rough, 'stairs', facing(0, z));
  }
  for (let level = 3; level < tall; level += 4) for (let w = 0; w < 4; w++) { const [fx, fz] = WAYS[w]!; const [sx, sz] = WAYS[turn(w, 1)]!; for (let i = -1; i <= 1; i++) { b.put(sx * i + fx * 2, level, sz * i + fz * 2, s.log, 'lying', turn(w, 1)); if (level + 2 < tall) b.put(sx * i + fx * 2, level + 1 + (i + 1), sz * i + fz * 2, s.timber, 'stairs', turn(w, 3)).put(sx * i + fx * 2, level + (i + 1), sz * i + fz * 2, s.timber, i < 0 ? 'cube' : 'stairsTop', turn(w, 1)); } }
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    const out = Math.max(Math.abs(x), Math.abs(z));
    b.put(x, tall, z, s.plank);
    if (out < 3) continue;
    const way = facing(x, z);
    b.put(x, tall - 1, z, s.timber, (x + z) % 2 === 0 ? 'stairsTop' : 'brace', way).put(x, tall, z, s.timber, 'lying', turn(way, 1)).put(x, tall + 1, z, s.timber, 'fence');
    if (Math.abs(x) === 3 && Math.abs(z) === 3) for (let y = 1; y < 5; y++) b.put(x, tall + y, z, s.timber, 'post');
    b.put(x, tall + 5, z, s.timber, 'lying', turn(way, 1));
  }
  hip(b, 0, tall + 5, 0, 4, 4, s, 1.5, true, tall + 1);
  for (let y = 0; y <= tall; y++) b.put(0, y, 1, s.timber, 'ladder', 0).put(0, y, 0, s.log);
  b.put(1, tall + 1, 1, 'iron', 'lamp');
  hang(b, 0, tall - 1, 0, 4, 0, s);
});

/** Two log towers with a walkway over a timber gate. */
export const logGate = (s: Style): Build => make((b) => {
  for (const e of [-1, 1]) {
    const x0 = e * 5;
    for (let x = x0 - 1; x <= x0 + 1; x++) for (let z = -2; z <= 1; z++) for (let y = -2; y < 6; y++) b.put(x, y, z, Math.abs(x - x0) === 1 || z === 1 || z === -2 ? s.log : s.board);
    for (let x = x0 - 2; x <= x0 + 2; x++) for (let z = -3; z <= 2; z++) {
      b.put(x, 6, z, s.plank);
      const corner = Math.abs(x - x0) === 2 && (z === -3 || z === 2);
      if (Math.abs(x - x0) !== 2 && z !== -3 && z !== 2) continue;
      const way = facing(x - x0, z + 0.5);
      b.put(x, 5, z, s.timber, corner || (x + z) % 2 ? 'stairsTop' : 'brace', way);
      // A fence of sharpened logs round the top, taller at the corners and lower to shoot over.
      const high = corner ? 3 : (x + z) % 3 === 0 ? 2 : 1;
      for (let y = 0; y < high; y++) b.put(x, 7 + y, z, s.log, 'stake');
      b.put(x, 7 + high, z, s.log, 'tip');
    }
    b.put(x0, 7, -1, 'iron', 'lamp');
    hang(b, x0, 5, 0, 3, 0, s);
    bracket(b, [e * 3, 2, 1], 0);
  }
  for (let x = -3; x <= 3; x++) { for (let z = -1; z <= 1; z++) b.put(x, 6, z, z ? s.timber : s.plank, z ? 'lying' : 'cube', 1); b.put(x, 7, 1, s.timber, 'fence').put(x, 7, -1, s.timber, 'fence'); b.put(x, -1, 0, s.lane).put(x, -1, 1, s.lane).put(x, -1, -1, s.lane); }
  for (const x of [-3, 3]) { for (let y = 0; y < 6; y++) b.put(x, y, 0, s.log); b.put(x + -Math.sign(x), 5, 0, s.timber, 'stairsTop', x < 0 ? 1 : 3); }
  // The gates stand open.
  for (const e of [-1, 1]) for (let i = 1; i <= 2; i++) for (let y = 0; y < 5; y++) b.put(e * 3, y, 1 + i, y % 2 ? s.board : s.plankDark, 'panel', e > 0 ? 3 : 1);
});

/** A row of sharpened stakes leaning out. */
export const spikes = (s: Style, n = 5): Build => make((b) => { for (let i = 0; i < n; i++) b.put(i - (n >> 1), 0, 0, s.timber, 'lying', 1).put(i - (n >> 1), 0, 1, s.log, 'brace', 2).put(i - (n >> 1), 1, 0, s.log, 'tip'); });

export const crates = (salt = 1, n = 8): Build => make((b) => {
  for (let i = 0; i < n; i++) { const [x, z] = [Math.floor(chance(i, 1, salt) * 3), Math.floor(chance(i, 2, salt) * 3)]; let y = 0; while (b.has(x, y, z)) y++; if (y < 3) b.put(x, y, z, chance(i, 3, salt) < 0.55 ? 'crate' : 'barrel'); }
});
export const logPile = (s: Style): Build => make((b) => { for (let z = -1; z <= 2; z++) { for (const x of [-1, 0, 1]) b.put(x, 0, z, s.log, 'lying', 0); b.put(0, 1, z, s.log, 'lying', 0); if (z < 1) b.put(1, 1, z, s.log, 'lying', 0); } });
export const hayPile = (): Build => make((b) => { b.put(0, 0, 0, 'hay').put(1, 0, 0, 'hay', 'lying', 1).put(0, 0, 1, 'hay', 'lying', 0).put(0, 1, 0, 'hay', 'slab'); });
export const rack = (s: Style): Build => make((b) => { for (const x of [-1, 2]) b.put(x, 0, 0, s.timber, 'post').put(x, 1, 0, s.timber, 'post'); for (const x of [0, 1]) b.put(x, 1, 0, s.timber, 'fence').put(x, 0, 0, 'iron', 'pole').put(x, 2, 0, 'iron', 'finial'); });
export const cage = (s: Style): Build => make((b) => { for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) { b.put(x, 0, z, s.plankDark).put(x, 3, z, s.plankDark, 'slab'); if (x !== 1 || z !== 1) for (const y of [1, 2]) b.put(x, y, z, x % 2 === 0 && z % 2 === 0 ? s.timber : 'iron', x % 2 === 0 && z % 2 === 0 ? 'post' : 'pane'); } });
export const cart = (s: Style): Build => make((b) => {
  // A flat bed on an axle, with low sides, a wheel each side, shafts in front and a leg to prop it up.
  for (let x = -1; x <= 1; x++) for (let z = -2; z <= 1; z++) { b.put(x, 1, z, s.plank, Math.abs(x) === 1 ? 'half' : 'slab', x > 0 ? 3 : 1); }
  for (const x of [-1, 0, 1]) b.put(x, 0, -1, s.timber, 'lying', 1);
  for (const x of [-2, 2]) b.put(x, 0, -1, `${s.wood}Rings`, 'panel', x > 0 ? 1 : 3).put(x, 1, -1, `${s.wood}Rings`, 'panel', x > 0 ? 1 : 3);
  for (const z of [2, 3]) b.put(-1, 1, z, s.timber, 'beam', 0).put(1, 1, z, s.timber, 'beam', 0);
  b.put(0, 1, -2, 'hay').put(0, 1, -1, 'hay').put(0, 2, -1, 'hay', 'slab').put(0, 1, 0, 'hay', 'slab').put(0, 0, 1, s.timber, 'post');
});
export const lampPost = (s: Style, tall = 3): Build => make((b) => { b.put(0, 0, 0, s.tier >= 3 ? s.smooth : s.timber, s.tier >= 3 ? 'wall' : 'post'); for (let y = 1; y <= tall; y++) b.put(0, y, 0, s.timber, 'post'); b.put(0, tall + 1, 0, 'iron', 'lamp'); });
export const signpost = (s: Style): Build => make((b) => { for (let y = 0; y < 4; y++) b.put(0, y, 0, s.timber, 'post'); hang(b, 0, 3, 0, 1, 0, s); b.put(0, 4, 0, s.timber, 'finial'); });

export const well = (s: Style): Build => make((b) => {
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { for (let y = -4; y < 0; y++) if (x || z) b.put(x, y, z, s.rough); if (x || z) b.put(x, 0, z, s.tier >= 3 ? s.smooth : s.rough, x && z ? 'cube' : 'slab').put(x, 0, z, s.tier >= 3 ? s.smooth : s.rough); }
  b.put(0, 0, 0, 'water').put(0, -1, 0, 'water');
  for (const x of [-1, 1]) for (let y = 1; y < 4; y++) b.put(x, y, 0, s.timber, 'post');
  b.put(0, 3, 0, s.timber, 'beam', 1).put(0, 2, 0, 'rope', 'pole').put(0, 1, 0, 'barrel', 'cube');
  roof(b, [-2, -2], [2, 2], (_x, z) => 4.5 + (2 - Math.abs(z)) * 0.5, (x, z) => (Math.abs(z) === 2 || Math.abs(x) === 2 ? s.edge : s.tiles(x, z)), { snow: s.snow });
});

export const stall = (s: Style, goods: string[], cloth = s.flag): Build => make((b) => {
  for (const [x, z] of [[-2, -1], [2, -1], [-2, 1], [2, 1]] as const) for (let y = 0; y < (z > 0 ? 3 : 4); y++) b.put(x, y, z, s.timber, 'post');
  for (let x = -2; x <= 2; x++) {
    if (Math.abs(x) < 2) { b.put(x, 0, 1, x ? 'crate' : 'barrel').put(x, 1, 1, goods[(x + 1) % goods.length]!, 'slab').put(x, 0, -1, 'crate', 'slab'); }
    for (let z = -2; z <= 2; z++) b.put(x, z > 0 ? 3 : 4, z, (x + 2) % 2 ? 'cream' : cloth, 'slab');
  }
});
export const noticeBoard = (s: Style): Build => make((b) => { for (const x of [-2, 2]) for (let y = 0; y < 4; y++) b.put(x, y, 0, s.timber); for (let x = -1; x <= 1; x++) for (const y of [1, 2]) b.put(x, y, 0, chance(x, y, 3) < 0.6 ? `${s.plank}+cream` : s.plank, chance(x, y, 3) < 0.6 ? 'shutter' : 'half'); roof(b, [-3, -1], [3, 1], (_x, z) => 4.5 + (1 - Math.abs(z)) * 0.5, s.edge, { snow: s.snow }); b.put(3, 3, 0, 'iron', 'hanging'); });

/** An open smithy: a big hearth, an anvil and a cooling trough under a lean-to. */
export const forge = (s: Style): Build => make((b) => {
  for (let x = -5; x <= 5; x++) for (let z = -4; z <= 4; z++) for (let y = -4; y < 0; y++) b.put(x, y, z, y === -1 ? (x > -2 ? s.lane : s.plank) : s.rough);
  for (let x = -5; x <= 5; x++) for (let z = -4; z <= 4; z++) for (let y = 0; y < 5; y++) {
    const edge = x === -5 || z === -4 || (x === -1 && z > -4) || (x < -1 && z === 4);
    if (edge && !(x === -1 && z > -2 && z < 1 && y < 3)) b.put(x, y, z, (x === -5 || x === -1) && Math.abs(z) === 4 ? (s.tier >= 3 ? s.smooth : s.log) : s.tier >= 2 ? s.wall(x, y, z, y, 7) : s.board);
  }
  for (const z of [0, 4]) for (let y = 0; y < 4; y++) b.put(5, y, z, s.timber);
  for (let y = 0; y < 4; y++) b.put(2, y, 4, s.timber);
  for (let x = 0; x <= 5; x++) b.put(x, 4, 4, s.timber, 'lying', 1); for (let z = -4; z <= 4; z++) b.put(5, 4, z, s.timber, 'lying', 0);
  for (const [x, w] of [[1, 3], [3, 1], [4, 3]] as const) b.put(x, 3, 4, s.timber, 'stairsTop', turn(w, 2));
  // The hearth, glowing under its hood.
  for (let x = 1; x <= 4; x++) for (const z of [-3, -2]) { b.put(x, 0, z, s.rough); b.put(x, 1, z, x === 2 || x === 3 ? 'embers' : s.rough, x === 2 || x === 3 ? 'slab' : 'cube'); if (x === 1 || x === 4) b.put(x, 2, z, s.rough); b.put(x, 3, z, s.brick, z === -2 ? 'stairsTop' : 'cube', 0); }
  for (let x = -5; x <= 5; x++) for (let z = -4; z <= 4; z++) if (!b.has(x, 4, z)) b.put(x, 4, z, s.plank);
  b.put(1, 0, 1, s.log).put(1, 1, 1, 'iron', 'small').put(4, 0, 1, 'barrel').put(4, 0, 2, 'water').put(3, 0, 3, 'coal', 'slab').put(0, 0, -3, 'coal').put(0, 0, -2, 'coal', 'slab');
  b.put(3, 3, 1, 'iron', 'hanging').put(-3, 1, 4, 'window', 'pane').put(-3, 2, 4, 'window', 'pane').put(-5, 1, 0, 'window', 'pane').put(-5, 2, 0, 'window', 'pane');
  const t = 7;
  roof(b, [-6, -6], [6, 6], (_x, z) => 4.5 + (t - 1 - Math.abs(z) < 2 ? (t - 1 - Math.abs(z)) * 0.5 : 0.5 + (t - 2 - Math.abs(z))), (x, z) => (Math.abs(x) === 6 || Math.abs(z) === 6 ? s.edge : s.tiles(x, z)), { snow: s.snow });
  for (const e of [-5, 5]) for (let z = -3; z <= 3; z++) for (let y = 5; y < 8 - Math.abs(z); y++) b.put(e, y, z, s.fill);
  for (const x of [-3, 1]) for (let y = 5; y < 8; y++) b.add(x, y, 0, s.timber);
  for (let x = -6; x <= 6; x++) b.put(x, 10, 0, s.edge, 'slab').put(x, 9, 0, s.edge);
  chimney(b, 2, -4, 4, 13, s);
});

/** An open-fronted stable with stalls, hay and a loft. */
export const stable = (s: Style, a = 6): Build => make((b) => {
  for (let x = -a; x <= a; x++) for (let z = -3; z <= 3; z++) for (let y = -4; y < 0; y++) b.put(x, y, z, y === -1 ? 'hay' : s.rough);
  for (let x = -a; x <= a; x++) for (let y = 0; y < 4; y++) { b.put(x, y, -3, y === 0 && s.tier >= 2 ? s.rough : s.board); if (x === -a || x === a) for (let z = -3; z <= 3; z++) b.put(x, y, z, Math.abs(z) === 3 ? s.timber : y === 0 && s.tier >= 2 ? s.rough : s.board); }
  for (let x = -a; x <= a; x += 4) { for (let y = 0; y < 4; y++) b.put(x, y, 3, s.timber); for (let z = -2; z <= 2; z++) b.put(x, 0, z, s.timber, 'fence').put(x, 1, z, s.timber, 'fence'); if (x < a) { b.put(x + 1, 3, 3, s.timber, 'stairsTop', 1).put(x + 3, 3, 3, s.timber, 'stairsTop', 3); for (const k of [1, 3]) b.put(x + k, 0, 3, s.timber, 'fence'); b.put(x + 2, 0, -2, 'hay').put(x + 1, 0, -2, 'barrel', 'small'); } }
  for (let x = -a; x <= a; x++) for (let z = -3; z <= 3; z++) b.put(x, 4, z, Math.abs(z) === 3 ? s.timber : s.plank, Math.abs(z) === 3 ? 'lying' : 'cube', 1);
  for (let x = -a; x <= a; x += 4) for (let y = 5; y < 7; y++) b.put(x, y, 0, s.timber);
  for (const e of [-a, a]) for (let z = -2; z <= 2; z++) for (let y = 5; y < 7 - Math.abs(z); y++) b.put(e, y, z, s.fill);
  roof(b, [-a - 1, -5], [a + 1, 5], (_x, z) => 4.5 + (5 - Math.abs(z) < 2 ? (5 - Math.abs(z)) * 0.5 : 0.5 + (4 - Math.abs(z))), (x, z) => (Math.abs(x) === a + 1 || Math.abs(z) === 5 ? s.edge : s.tiles(x, z)), { snow: s.snow });
  for (let x = -a - 1; x <= a + 1; x++) b.put(x, 9, 0, s.edge, 'slab').put(x, 8, 0, s.edge);
  b.put(2, 3, 1, 'iron', 'hanging');
});

/** A great crossbow on a turntable. */
export const ballista = (s: Style): Build => make((b) => {
  for (const { x, z } of disc(1)) b.put(x, 0, z, s.timber, 'slab');
  b.put(0, 1, 0, s.timber, 'post');
  // The stock, with a bolt lying along it, and the bow across its front with the arms swept back.
  for (let z = -2; z <= 2; z++) b.put(0, 2, z, s.timber, 'lying', 0);
  for (let z = -1; z <= 2; z++) b.put(0, 3, z, s.plank, 'sill', 1);
  b.put(0, 2, 3, 'iron', 'rod', 0);
  for (const e of [-1, 1]) b.put(e, 2, 2, s.timber, 'lying', 1).put(e, 3, 2, 'iron', 'small').put(e * 2, 2, 2, s.timber, 'stairsTop', 0).put(e * 2, 2, 1, s.timber, 'lying', 0).put(e * 3, 2, 1, s.timber, 'stairsTop', 0).put(e * 3, 2, 0, s.timber, 'beam', 0);
  for (const e of [-1, 1]) for (const x of [1, 2, 3]) b.put(e * x, 2, x === 3 ? -1 : 0, 'rope', 'rod', x === 3 ? 0 : 1);
});
export const target = (s: Style): Build => make((b) => { b.put(0, 1, 0, 'target').put(0, 0, 0, s.timber, 'post').put(1, 0, -1, s.timber, 'post'); });
export const dummy = (s: Style): Build => make((b) => { b.put(0, 0, 0, s.timber, 'post').put(0, 1, 0, 'hay', 'post').put(0, 2, 0, 'hide', 'small').put(1, 1, 0, s.timber, 'beam', 1).put(-1, 1, 0, s.timber, 'beam', 1); });

/**
 * A stone windmill with a turning timber cap. In the game its sails turn, so they can't be blocks: the brass end of the axle
 * is there instead, and `src/render/signs.ts` looks for it.
 */
export const windmill = (s: Style, turns = false): Build => make((b) => {
  const tall = 15;
  for (let y = -4; y < tall; y++) { const r = 4.4 - Math.max(0, y) * 0.1; const edge = new Set(rim(r).map((c) => `${c.x},${c.z}`)); for (const c of disc(r)) if (y < 0 || edge.has(`${c.x},${c.z}`)) b.put(c.x, y, c.z, y < 4 ? s.wall(c.x, y, c.z, y, 10) : s.fill); else if (y % 5 === 0) b.put(c.x, y, c.z, s.plank); else if (!c.x && !c.z) b.put(0, y, 0, s.timber); }
  for (const c of rim(5)) b.put(c.x, 4, c.z, s.timber, 'stairsTop', facing(c.x, c.z)).put(c.x, 5, c.z, s.plank).put(c.x, 6, c.z, s.timber, 'fence');
  for (const c of rim(4)) b.put(c.x, 5, c.z, s.plank);
  for (let w = 0; w < 4; w++) { const [dx, dz] = WAYS[w]!; for (const [y, n] of [[8, 4], [12, 3]] as const) if (w || y < 10) b.put(dx * n, y, dz * n, 'window', 'pane').put(dx * n, y + 1, dz * n, 'window', 'pane'); }
  for (let y = 0; y < 3; y++) b.put(0, y, 4, s.plankDark, 'door', 0);
  for (const c of disc(4)) b.put(c.x, tall, c.z, c.d > 3.1 ? s.timber : s.plank);
  roof(b, [-5, -5], [5, 5], (x, z) => { const d = Math.hypot(x, z); return d > 4.5 ? null : tall + 1 + (1 - d / 4.6) ** 0.75 * 6.5; }, (x, z) => (Math.hypot(x, z) > 3.9 ? s.edge : s.tiles(x, z)), { snow: s.snow });
  for (let z = 1; z <= 6; z++) b.put(0, tall - 1, z, s.timber, 'lying', 0);
  b.put(0, tall - 1, 7, 'iron', 'rod', 0);
  for (let z = 1; z <= 6; z++) b.put(0, tall - 1, z, 'iron', 'lying', 0);
  for (let y = 15; y < 22; y++) b.add(0, y, 0, s.timber);
  if (turns) { b.put(0, tall - 1, 6, 'brass', 'rod', 0); return; }
  // Four sails, set like a plus sign.
  for (let w = 0; w < 4; w++) for (let i = 1; i <= 9; i++) {
    const [u, v] = [[0, 1], [1, 0], [0, -1], [-1, 0]][w]! as [number, number];
    b.put(u * i, tall - 1 + v * i, 6, s.timber, v ? 'pole' : 'rod', 1);
    if (i > 2) for (const k of [1, 2]) b.put(u * i + v * k, tall - 1 + v * i - u * k, 6, 'cream', 'sail', 0);
  }
});

/** A bell tower with an open belfry, for a village square. */
export const bellTower = (s: Style): Build => make((b) => {
  for (let y = -4; y < 15; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) { const edge = Math.abs(x) === 2 || Math.abs(z) === 2; const corner = Math.abs(x) === 2 && Math.abs(z) === 2; if (edge || y < 0) b.put(x, y, z, corner && y >= 0 ? s.smooth : y < 9 ? s.wall(x, y, z, y, 12) : s.fill); }
  for (let w = 0; w < 4; w++) { const [dx, dz] = WAYS[w]!; for (const y of [5, 6, 11, 12]) b.put(dx * 2, y, dz * 2, 'window', 'pane'); }
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { const out = Math.max(Math.abs(x), Math.abs(z)); if (out === 3) b.put(x, 8, z, s.smooth, 'slabTop').put(x, 14, z, s.timber, 'stairsTop', facing(x, z)).put(x, 15, z, s.timber, 'lying', turn(facing(x, z), 1)); else b.put(x, 15, z, s.plank); if (out === 3 && (Math.abs(x) === Math.abs(z) || !x || !z)) for (let y = 16; y < 20; y++) b.put(x, y, z, s.timber, 'post'); else if (out === 3) b.put(x, 16, z, s.timber, 'fence'); if (out === 3) b.put(x, 20, z, s.timber, 'lying', turn(facing(x, z), 1)); }
  for (let y = 18; y < 20; y++) b.put(0, y, 0, s.timber, 'pole');
  b.put(0, 17, 0, 'brass', 'pyramid').put(0, 16, 0, 'brass', 'slabTop');
  for (let x = -2; x <= 2; x++) b.put(x, 20, 0, 'iron', 'lying', 1).put(0, 20, x, 'iron', 'lying', 0);
  hip(b, 0, 20, 0, 4, 4, s, 2.1, true, 21);
  for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) b.add(x, 21, z, s.timber).add(x, 22, z, s.timber);
  for (let y = 0; y < 3; y++) b.put(0, y, 2, s.plankDark, 'door', 0);
  bracket(b, [2, 3, 2], 0);
});
export const field = (s: Style, w = 7, d = 9, crop = 'crop'): Build => make((b) => { for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) { const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1; b.put(x, -1, z, edge ? s.grass : x === (w >> 1) ? (s.region === 'frostlands' ? 'iceBlock' : 'water') : 'mud'); if (edge) { if (!(z === d - 1 && x === 2)) b.put(x, 0, z, s.timber, 'fence'); } else if (x !== w >> 1) b.put(x, 0, z, crop, crop === 'crop' ? 'plant' : 'small'); } });
