// The 27 units, in the order they're numbered: each clan's attack, ranged and siege units, and for each the regular, veteran and champion.
import { Group, type Vector3 } from 'three';
import { PEOPLE } from '../../src/render/people/figures';
import { Body } from '../../src/render/people/parts';
import { anvilhead, antler, astride, type At, bar, bend, BONE, box, BRASS, type Clan, COLOURS, DARK_WOOD, group, hopstag, IRON, LEATHER, LINEN, type Made, make, raider, ROPE, STEEL, TNT, v, WOOD } from './parts';

export interface Unit { name: string; make: () => Group; /** How far to turn it for its picture. */ turn?: number }
export interface Row { role: string; units: [Unit, Unit, Unit] }

const RED = [COLOURS.hill.banner, 'cloth'] as const;
const YELLOW = [COLOURS.sea.banner, 'cloth'] as const;
const GREEN = [COLOURS.forest.banner, 'cloth'] as const;
const TEAL = ['#2c5d58', 'cloth'] as const;
const WICKER = ['#c79a4e', 'wood'] as const;
const FIRE = ['#ef8f2b'] as const;
const GLOW = ['#ffdc7a'] as const;

function flame(to: Group, [x, y, z]: At, size = 1): void {
  const shape = new Body([[0, 0.1, 0.1], [0.08, 0.24, 0.24], [0.22, 0.18, 0.18, 0.01], [0.34, 0.1, 0.1, -0.01], [0.48, 0.006, 0.006, 0.02]], 2, 5, 0.14);
  make.body(to, shape, FIRE, [x, y, z]).scale.setScalar(size);
  make.body(to, shape, GLOW, [x, y + 0.005, z + 0.045 * size]).scale.setScalar(size * 0.6);
}
/** A coil of rope, lying flat to z. */
function coil(to: Group, at: At, r: number, turns = 4, turn: At = [0, 0, 0]): Group {
  const made = group(to, at, turn);
  for (let i = 0; i < turns; i++) make.ring(made, r + (i % 2) * 0.018, 0.026, ROPE, [0, (i % 3) * 0.01, (i - turns / 2) * 0.042]);
  return made;
}
/** A bow, upright, with its back to z. */
function bow(to: Group, size: number, paint = WOOD): Group {
  const made = group(to);
  const limb = (way: number) => [[0, 0, 0], [0, way * 0.3, -0.03], [0, way * 0.58, -0.15], [0, way * 0.72, -0.27], [0, way * 0.8, -0.27]].map(([x, y, z]) => [x! * size, y! * size, z! * size] as const);
  for (const way of [-1, 1]) bend(made, limb(way), 0.02 * size, paint);
  bar(made, [0, -0.79 * size, -0.27 * size], [0, 0.79 * size, -0.27 * size], 0.005, LINEN);
  make.rod(made, 0.032 * size, 0.18, LEATHER, [0, 0, 0]);
  return made;
}
/** An axe with its handle upright and its edge to x. A second edge makes it a great axe. */
function axe(to: Group, long: number, size: number, both = false): Group {
  const made = group(to);
  make.rod(made, 0.022, long, WOOD, [0, long * 0.3, 0]);
  const y = long * 0.8 - size * 0.12;
  for (const way of both ? [1, -1] : [1]) {
    make.cut(made, ([[0, 0.05], [0, 0.05], [0.1, 0.07], [0.24, 0.2], [0.3, 0], [0.24, -0.22], [0.1, -0.07], [0, -0.05]] as const).map(([a, b]) => [a * way * size, b * size] as const), 0.014, IRON, [0, y, 0], true, 0.01);
    make.cut(made, ([[0.23, 0.2], [0.23, 0.2], [0.3, 0.1], [0.325, 0], [0.3, -0.11], [0.23, -0.22], [0.27, 0]] as const).map(([a, b]) => [a * way * size, b * size] as const), 0.006, STEEL, [0, y, 0], true, 0.006);
  }
  make.rod(made, 0.04, 0.14 * size, IRON, [0, y, 0]);
  return made;
}
/** A wide oilskin hat, longer at the back. */
function stormHat({ head }: Made, h = 0.44): void {
  const hat = group(head, [0, h * 0.62, -0.03], [-0.16, 0, 0]);
  make.body(hat, new Body([[0, h * 1.95, h * 2.15, -h * 0.2], [h * 0.07, h * 1.3, h * 1.42, -h * 0.05], [h * 0.14, h * 0.88, h * 0.98], [h * 0.36, h * 0.8, h * 0.9], [h * 0.54, h * 0.5, h * 0.56], [h * 0.6, h * 0.02, h * 0.02]], 2), YELLOW);
  make.body(hat, new Body([[h * 0.13, h * 0.9, h * 1.0], [h * 0.22, h * 0.87, h * 0.97]], 2), TEAL, [0, 0, 0], { out: 0.008, round: 0.01 });
}
/** A round cap of leaves, with a tuft of long ones on top. */
function leafCap({ head }: Made, h = 0.42): void {
  make.ball(head, h * 0.5, ['#4c7026'], [0, h * 0.78, -0.02], [0.92, 0.7, 1]);
  const leaf = (x: number, y: number, z: number, long: number, tip: number, turn: number, paint: string) => {
    const stalk = group(head, [x, y, z], [0, turn, 0]);
    make.cut(stalk, [[0, 0], [0, 0], [long * 0.28, long * 0.4], [long * 0.16, long * 0.78], [0, long], [-long * 0.16, long * 0.78], [-long * 0.28, long * 0.4]], 0.012, [paint], [0, 0, 0], true, 0.006).rotation.x = tip;
  };
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9 - row * 2; i++) {
    const turn = ((i + row * 0.5) / (9 - row * 2)) * Math.PI * 2;
    const r = h * (0.5 - row * 0.15);
    leaf(Math.sin(turn) * r, h * (0.86 + row * 0.17), Math.cos(turn) * r - 0.02, 0.2, 2.1 - row * 0.45, turn, row % 2 ? '#6f9a38' : '#557d2a');
  }
  for (let i = 0; i < 6; i++) leaf(0, h * 1.08, -0.02, 0.42 + (i % 2) * 0.1, 0.5 + (i % 3) * 0.12, i * 1.05, i % 2 ? '#7fab42' : '#5f8a2e');
}

// ---------- The hill clan ----------
const hill = (who: Parameters<typeof raider>[1], arms?: Parameters<typeof raider>[2]) => raider('hill', who, arms);

function shieldBearer(): Group {
  const made = hill({ body: 'mail', head: 'spiked', beard: 'full', fur: true, tall: 1.06, broad: 1.2 }, { fistRight: true, fistLeft: true, right: { lift: 0.9, bend: 1.5, out: 0.5 }, left: { lift: 0.75, bend: 0.75, out: 0.05 } });
  axe(made.right, 0.7, 0.9).rotation.set(0.25, 0.9, 0.1);
  // A shield as tall as they are, with an iron rim and the clan's claw marks.
  const shield = group(made.all, [0.2, 0.84, 0.62], [-0.05, 0.1, 0]);
  const board = [[-0.46, -0.78], [0.46, -0.78], [0.46, 0.66], [0.3, 0.8], [-0.3, 0.8], [-0.46, 0.66]] as const;
  make.cut(shield, board.map(([x, y]) => [x * 1.07, y * 1.04] as const), 0.05, IRON, [0, 0, -0.015], false, 0.012);
  for (let i = 0; i < 5; i++) make.cut(shield, [[-0.088, -0.77], [0.088, -0.77], [0.088, i % 4 ? 0.77 : 0.68], [-0.088, i % 4 ? 0.77 : 0.68]], 0.04, WOOD, [(i - 2) * 0.184, 0, 0.02], false, 0.008);
  for (const y of [-0.5, 0.48]) box(shield, 0.94, 0.07, 0.03, IRON, [0, y, 0.06]);
  for (const x of [-1, 0, 1]) make.cut(shield, [[-0.05, 0.3], [0.05, 0.3], [0.1, 0], [0.02, -0.36], [-0.02, 0]], 0.012, RED, [x * 0.2, 0.0, 0.055], true, 0.004);
  return made.all;
}
function chief(): Group {
  const made = hill({ ...PEOPLE.chief, right: undefined, left: undefined, tall: 1.2, broad: 1.3 }, { fistRight: true, right: { lift: 0.5, bend: 1.35, out: 0.42 }, left: { lift: 0.05, bend: 0.55, out: 0.42 } });
  const great = axe(made.right, 1.75, 1.45, true);
  great.position.y = -0.1;
  great.rotation.z = 0.2;
  return made.all;
}
function archer(): Group {
  // A taller bow and a fan of feathers, so they don't look like our own archers from far off.
  const made = hill({ body: 'quilt', head: 'scarf', mask: true, back: 'quiver', tall: 0.98, broad: 0.92 }, { fistRight: true, fistLeft: true, left: { lift: 1.42, bend: 0.1, out: 0.5 }, right: { lift: 1.2, bend: 2.1, out: 0.6 } });
  for (const [x, lean, tall] of [[-0.09, 0.5, 0.52], [0, 0.05, 0.66], [0.09, -0.4, 0.5]] as const) {
    const plume = group(made.head, [x, 0.36, -0.12], [-0.35, 0, lean]);
    bar(plume, [0, 0, 0], [0, tall, 0], 0.01, LINEN);
    make.cut(plume, [[0, 0.12], [0, 0.12], [0.075, tall * 0.5], [0.05, tall * 0.9], [0, tall + 0.06], [-0.05, tall * 0.9], [-0.075, tall * 0.5]], 0.012, RED, [0, 0, 0], true, 0.005);
  }
  const held = bow(made.left, 1.15);
  held.rotation.y = 0.15;
  bar(made.left, [0, 0.02, -0.55], [0, 0.02, 0.2], 0.009, WOOD);
  make.cone(made.left, 0.022, 0.09, STEEL, [0, 0.02, 0.24], 4).rotation.x = Math.PI / 2;
  return made.all;
}
function crossbow(to: Group, size: number): Group {
  const made = group(to);
  box(made, 0.09 * size, 0.1 * size, 1.1 * size, WOOD, [0, 0, 0]);
  for (const way of [-1, 1]) bend(made, [[0, 0.03 * size, 0.46 * size], [way * 0.3 * size, 0.03 * size, 0.42 * size], [way * 0.6 * size, 0.03 * size, 0.24 * size]], 0.03 * size, IRON);
  for (const way of [-1, 1]) bar(made, [way * 0.6 * size, 0.03 * size, 0.24 * size], [0, 0.07 * size, -0.12 * size], 0.008, LINEN);
  bar(made, [0, 0.08 * size, -0.1 * size], [0, 0.08 * size, 0.62 * size], 0.014 * size, DARK_WOOD);
  make.cone(made, 0.035 * size, 0.12 * size, STEEL, [0, 0.08 * size, 0.66 * size], 4).rotation.x = Math.PI / 2;
  return made;
}
function wallBow(): Group {
  const made = hill({ body: 'quilt', head: 'kettle', beard: 'moustache', skin: '#b9805c', tall: 1, broad: 1.1 }, { fistRight: true, fistLeft: true, right: { lift: 0.6, bend: 1.2, out: 0.06 }, left: { lift: 1.0, bend: 0.75, out: -0.12 } });
  const held = crossbow(made.all, 1.05);
  held.position.set(-0.05, 1.12, 0.48);
  held.rotation.set(-0.06, 0.12, 0);
  // The wall they bring with them, strapped to their back: wide, arched and taller than they are.
  const wall = group(made.all, [0, 1.18, -0.42], [0.08, 0, 0]);
  const arch = [[-0.62, -0.86], [0.62, -0.86], [0.66, 0.5], [0.5, 0.86], [0.2, 1.04], [-0.2, 1.04], [-0.5, 0.86], [-0.66, 0.5]] as const;
  make.cut(wall, arch, 0.07, WOOD, [0, 0, 0], false, 0.02);
  make.cut(wall, arch.map(([x, y]) => [x * 1.06, y * 1.05] as const), 0.03, IRON, [0, 0, -0.02], false, 0.012);
  for (const x of [-0.42, 0.42]) make.cut(wall, [[-0.09, 0.66], [0.09, 0.66], [0.09, -0.8], [-0.09, -0.8]], 0.012, RED, [x, 0, 0.05], false, 0.004);
  for (const x of [-0.45, 0.45]) make.cone(wall, 0.05, 0.26, IRON, [x, -1.02, 0], 6).rotation.x = Math.PI;
  return made.all;
}
function fireArcher(): Group {
  const made = hill({ body: 'leather', head: 'scarf', mask: true, skin: '#96654a', tall: 1.14, broad: 1.02, fur: true }, { fistRight: true, fistLeft: true, left: { lift: 1.3, bend: 0.15, out: 0.62 }, right: { lift: 0.5, bend: 1.5, out: 0.3 } });
  bow(made.left, 1.25, DARK_WOOD).rotation.y = 0.2;
  // A burning arrow in the other hand, and an iron fire basket on a pole.
  bar(made.right, [0, -0.3, 0], [0, 0.42, 0], 0.011, WOOD);
  make.ball(made.right, 0.055, LINEN, [0, 0.44, 0], [0.9, 1.3, 0.9]);
  flame(made.right, [0, 0.44, 0], 0.5);
  const pole = group(made.all, [0.05, 0, -0.32], [-0.04, 0, -0.03]);
  bar(pole, [0, 0.75, 0], [0, 2.12, 0], 0.03, WOOD);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; bend(pole, [[0, 2.1, 0], [Math.cos(a) * 0.19, 2.2, Math.sin(a) * 0.19], [Math.cos(a) * 0.27, 2.48, Math.sin(a) * 0.27]], 0.016, IRON, 8); }
  for (const [r, y] of [[0.235, 2.32], [0.275, 2.48]] as const) make.ring(pole, r, 0.018, IRON, [0, y, 0]).rotation.x = Math.PI / 2;
  make.ball(pole, 0.2, ['#3a2018'], [0, 2.32, 0], [1, 0.6, 1]);
  flame(pole, [0, 2.34, 0], 1.35);
  flame(pole, [0.1, 2.34, 0.06], 0.8);
  flame(pole, [-0.11, 2.34, 0.04], 0.9);
  return made.all;
}
function ramCrew(): Group {
  const all = new Group();
  // One behind the other, with the ram between them at their sides.
  for (const [z, skin, hair] of [[0.72, '#cc9370', '#33221a'], [-0.78, '#a9714d', '#7c3a1d']] as const) {
    const made = hill({ body: 'leather', head: 'bald', skin, hair, beard: 'full', tall: 1.1, broad: 1.34 }, { fistRight: true, fistLeft: true, right: { lift: 0.25, bend: 1.0, out: 0.55 }, left: { lift: 0.9, bend: 0.7, out: -0.35 } });
    made.all.position.set(0.42, 0, z);
    all.add(made.all);
  }
  const ram = group(all, [-0.22, 1.08, 0.1], [Math.PI / 2, 0, 0]);
  make.rod(ram, 0.17, 3.1, WOOD, [0, 0, 0], 0.19);
  for (const y of [-1.4, -0.35, 0.3, 1.25]) make.rod(ram, 0.2, 0.09, IRON, [0, y, 0], 0.205);
  make.body(ram, new Body([[1.45, 0.48, 0.48], [1.62, 0.54, 0.54], [1.86, 0.4, 0.4], [2.06, 0.05, 0.05]], 2.6), IRON);
  for (const [x, y] of [[0.3, 0.72], [0.3, -0.75]] as const) bend(ram, [[0, y - 0.1, -0.15], [x * 0.5, y, -0.33], [0.05, y + 0.1, -0.15]], 0.025, ROPE);
  return all;
}
function barrelRoller(): Group {
  const all = new Group();
  const made = hill({ body: 'quilt', head: 'scarf', mask: true, skin: '#c28a65', tall: 1.02, broad: 1.3, fur: true }, { right: { lift: 1.32, bend: 0.25, out: 0.12 }, left: { lift: 1.32, bend: 0.25, out: 0.12 } });
  made.all.position.z = -1.1;
  made.all.rotation.x = 0.16;
  all.add(made.all);
  // TNT's red planks, dark bands and pale diamond, as a barrel taller than a person's shoulders.
  const barrel = group(all, [0, 0.76, 0.1], [0, 0, Math.PI / 2]);
  make.body(barrel, new Body([[-0.72, 1.16, 1.16], [-0.4, 1.4, 1.4], [0, 1.5, 1.5], [0.4, 1.4, 1.4], [0.72, 1.16, 1.16]], 2), TNT);
  for (const [y, r] of [[-0.66, 0.6], [-0.34, 0.71], [0.34, 0.71], [0.66, 0.6]] as const) make.rod(barrel, r + 0.02, 0.09, IRON, [0, y, 0]);
  for (const way of [-1, 1]) {
    make.rod(barrel, 0.56, 0.03, TNT, [0, way * 0.7, 0]);
    make.cut(barrel, [[0, 0.3], [0.3, 0], [0, -0.3], [-0.3, 0]], 0.02, LINEN, [0, way * 0.725, 0], false, 0.004).rotation.x = Math.PI / 2;
  }
  for (const a of [0.5, 2.6, 4.7]) { const p = make.cut(barrel, [[0, 0.2], [0.2, 0], [0, -0.2], [-0.2, 0]], 0.02, LINEN, [Math.sin(a) * 0.752, 0, Math.cos(a) * 0.752], false, 0.004); p.rotation.y = a; }
  bend(barrel, [[0.5, 0.0, 0.54], [0.68, 0.05, 0.62], [0.82, 0.12, 0.58], [0.95, 0.1, 0.66]], 0.022, LINEN);
  return all;
}

// ---------- The sea clan ----------
const sea = (who: Parameters<typeof raider>[1], arms?: Parameters<typeof raider>[2]) => raider('sea', who, arms);

function diver(): Group {
  const made = sea({ body: 'leather', head: 'bald', skin: '#b9805c', hair: '#2b211b', soft: true, tall: 0.94, broad: 0.98 }, { fistRight: true, right: { lift: 0.3, bend: 0.9, out: 0.75 }, left: { lift: 0.15, bend: 0.5, out: 0.6 } });
  // A tight cap with a tall fin down the middle, and a reed to breathe through.
  const h = 0.45;
  make.body(made.head, new Body([[h * 0.56, h * 0.76, h * 0.88, -0.006], [h * 0.8, h * 0.72, h * 0.84, -0.012], [h * 0.98, h * 0.42, h * 0.52, -0.014], [h * 1.06, 0.01, 0.01, -0.014]]), TEAL);
  make.cut(made.head, [[0.2, 0.26], [0.2, 0.4], [0.08, 0.68], [-0.1, 0.78], [-0.3, 0.72], [-0.26, 0.5], [-0.36, 0.36], [-0.27, 0.18], [-0.1, 0.32]], 0.02, YELLOW, [0, 0, 0], false, 0.012).rotation.y = -Math.PI / 2;
  for (const way of [-1, 1]) { make.ring(made.head, 0.062, 0.016, BRASS, [way * 0.085, 0.235, 0.185]).rotation.y = way * 0.3; }
  bend(made.head, [[0.07, 0.08, 0.19], [0.2, 0.06, 0.2], [0.25, 0.25, 0.08], [0.27, 0.85, -0.05]], 0.02, ['#a8a24f', 'wood']);
  // A short hooked blade, and webbed feet.
  make.cut(made.right, [[-0.025, 0.06], [0.03, 0.06], [0.05, 0.4], [0.16, 0.56], [0.33, 0.54], [0.25, 0.68], [0.06, 0.66], [-0.03, 0.44]], 0.012, STEEL, [0, 0, 0], false, 0.008).rotation.y = -0.5;
  make.rod(made.right, 0.022, 0.2, ROPE, [0, 0, 0]);
  for (const way of [-1, 1]) {
    const fin = group(made.all, [way * 0.17, 0.035, 0.2], [0, way * 0.32, 0]);
    make.cut(fin, [[-0.06, 0], [0.06, 0], [0.2, 0.42], [0.09, 0.38], [0, 0.47], [-0.09, 0.38], [-0.2, 0.42]], 0.025, YELLOW, [0, 0, 0], false, 0.01).rotation.x = Math.PI / 2;
  }
  return made.all;
}
function netter(): Group {
  const made = sea({ body: 'quilt', head: 'bald', skin: '#8a5a40', hair: '#1f1612', beard: 'full', tall: 1.06, broad: 1.06 }, { fistRight: true, fistLeft: true, right: { lift: 0.25, bend: 1.3, out: 0.55 }, left: { lift: 1.0, bend: 0.5, out: 1.15 } });
  stormHat(made);
  // A three-pronged fish spear.
  make.rod(made.right, 0.022, 2.1, WOOD, [0, 0.1, 0]);
  bend(made.right, [[-0.17, 1.55, 0], [-0.16, 1.28, 0], [0, 1.18, 0], [0.16, 1.28, 0], [0.17, 1.55, 0]], 0.019, IRON);
  bar(made.right, [0, 1.1, 0], [0, 1.58, 0], 0.019, IRON);
  for (const x of [-0.17, 0, 0.17]) make.cone(made.right, 0.045, 0.15, STEEL, [x, 1.62, 0], 4);
  // The net hangs open from the other hand, with stones round its edge.
  const top = made.place(made.left);
  const net = (i: number, j: number): At => {
    const [a, t] = [(i / 12) * Math.PI * 2, j / 7];
    const r = 0.06 + t ** 0.75 * 0.44;
    return [top.x + 0.08 * t + Math.cos(a) * r, top.y - 0.02 - t * 0.98 + Math.sin(a * 3) * 0.03 * t, top.z + Math.sin(a) * r * 0.55];
  };
  for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) for (const way of [0.5, -0.5]) bar(made.all, net(i + (j % 2) * 0.5, j), net(i + (j % 2) * 0.5 + way, j + 1), 0.0085, ROPE);
  for (let i = 0; i < 12; i++) make.ball(made.all, 0.04, ['#8b8f92'], net(i + 0.5, 7));
  return made.all;
}
function anchor(to: Group, size: number): Group {
  const made = group(to);
  make.rod(made, 0.055 * size, 1.1 * size, IRON, [0, 0, 0], 0.045 * size);
  make.ring(made, 0.11 * size, 0.03 * size, IRON, [0, 0.65 * size, 0]);
  bar(made, [-0.34 * size, 0.42 * size, 0], [0.34 * size, 0.42 * size, 0], 0.045 * size, WOOD);
  bend(made, [[-0.55 * size, -0.18 * size, 0], [-0.4 * size, -0.43 * size, 0], [0, -0.57 * size, 0], [0.4 * size, -0.43 * size, 0], [0.55 * size, -0.18 * size, 0]], 0.06 * size, IRON, 24);
  for (const way of [-1, 1]) make.cut(made, [[0, 0.2], [0.13, -0.1], [-0.13, -0.1]], 0.04 * size, IRON, [way * 0.54 * size, -0.14 * size, 0], false, 0.015).rotation.z = -way * 0.35;
  return made;
}
function chain(to: Group, points: (At | Vector3)[], size = 0.05): void {
  for (let k = 1; k < points.length; k++) {
    const [a, b] = [v(points[k - 1]!), v(points[k]!)];
    const many = Math.max(1, Math.round(a.distanceTo(b) / (size * 1.5)));
    for (let i = 0; i < many; i++) {
      const link = make.ring(to, size * 0.72, size * 0.24, IRON, a.clone().lerp(b, (i + 0.5) / many).toArray());
      link.lookAt(link.position.clone().add(v([b.y - a.y, a.x - b.x, 0.4])));
      if (i % 2) link.rotateY(1.3);
    }
  }
}
function anchorBreaker(): Group {
  const made = sea({ body: 'leather', head: 'bald', skin: '#c98f6c', hair: '#b4562a', beard: 'full', tall: 1.24, broad: 1.42, fur: true }, { fistRight: true, fistLeft: true, right: { lift: 2.55, bend: 0.5, out: 0.55 }, left: { lift: 0.3, bend: 1.2, out: 0.5 } });
  const hold = made.place(made.right);
  const held = anchor(made.all, 1.25);
  held.position.copy(hold).add(v([-0.1, 0.5, -0.02]));
  held.rotation.set(0, 0.25, Math.PI + 0.12);
  // The chain runs from the anchor's ring, across their chest to the other hand, and hangs.
  const other = made.place(made.left);
  held.updateMatrixWorld(true);
  const ring = held.localToWorld(v([0, 0.8, 0]));
  chain(made.all, [ring, [ring.x + 0.14, ring.y - 0.3, 0.3], [-0.05, 1.12, 0.47], other, [other.x + 0.06, other.y - 0.55, other.z], [other.x - 0.02, 0.1, other.z + 0.05]], 0.07);
  return made.all;
}
function javelin(to: Group, a: At | Vector3, b: At | Vector3, thick = 0.018): void {
  const [from, till] = [v(a), v(b)];
  const way = till.clone().sub(from).normalize();
  bar(to, from, till, thick, WOOD);
  const tip = make.cone(to, thick * 2.6, 0.2, STEEL, till.clone().addScaledVector(way, 0.08).toArray(), 4);
  tip.quaternion.setFromUnitVectors(v([0, 1, 0]), way);
  bar(to, till.clone().addScaledVector(way, -0.1), till.clone().addScaledVector(way, -0.02), thick * 1.5, YELLOW);
}
function spearThrower(): Group {
  const made = sea({ body: 'leather', head: 'scarf', skin: '#7d4e35', hair: '#1f1612', soft: true, tall: 1.05, broad: 0.9 }, { fistRight: true, right: { lift: 2.3, bend: 0.75, out: 0.5 }, left: { lift: 1.35, bend: 0.1, out: 0.5 } });
  const hold = made.place(made.right);
  javelin(made.all, hold.clone().add(v([-0.06, -0.12, -0.85])), hold.clone().add(v([0.06, 0.16, 0.95])));
  // Two more on their back, spread like a fan.
  for (const [x, lean] of [[-0.05, -0.35], [0.06, 0.38]] as const) javelin(made.all, [x - lean * 0.4, 0.7, -0.3], [x + lean * 1.2, 2.2, -0.34]);
  return made.all;
}
function harpooner(): Group {
  const made = sea({ body: 'quilt', head: 'bald', skin: '#d0a07e', hair: '#c9c2b4', beard: 'full', tall: 1.08, broad: 1.26 }, { fistRight: true, fistLeft: true, right: { lift: 1.0, bend: 0.9, out: 0.45 }, left: { lift: 0.35, bend: 1.15, out: 0.45 } });
  stormHat(made);
  // A heavy barbed harpoon, tied to the coil they carry.
  const hold = made.place(made.right);
  const harpoon = group(made.all, hold.toArray(), [0.35, 0, 0.12]);
  make.rod(harpoon, 0.036, 2.2, DARK_WOOD, [0, 0.2, 0]);
  make.rod(harpoon, 0.026, 0.4, IRON, [0, 1.45, 0]);
  make.cut(harpoon, [[0, 0.36], [0.17, -0.12], [0.05, -0.02], [-0.05, -0.02], [-0.17, -0.12]], 0.03, STEEL, [0, 1.68, 0], false, 0.012);
  const other = made.place(made.left);
  coil(made.all, [other.x + 0.04, other.y - 0.3, other.z + 0.02], 0.27, 7, [0, 0.5, 0]);
  const tied = made.all.worldToLocal(harpoon.localToWorld(v([0, 1.24, 0])));
  harpoon.updateMatrixWorld(true);
  tied.copy(harpoon.localToWorld(v([0, 1.24, 0])));
  bend(made.all, [tied, [tied.x + 0.12, tied.y - 0.5, tied.z - 0.05], [-0.2, 0.85, 0.62], [other.x - 0.16, other.y - 0.1, other.z + 0.1]], 0.02, ROPE);
  return made.all;
}
function deckBow(): Group {
  const all = new Group();
  const made = sea({ body: 'mail', head: 'kettle', beard: 'full', hair: '#5b3a22', skin: '#c28a65', tall: 1.12, broad: 1.2 }, { fistRight: true, fistLeft: true, right: { lift: 1.0, bend: 0.5, out: 0 }, left: { lift: 1.0, bend: 0.5, out: 0 } });
  made.all.position.z = -0.95;
  all.add(made.all);
  // A ship's bow on three legs, wider than two people.
  const stand = group(all, [0, 0, 0.1]);
  for (const a of [0.9, Math.PI, -0.9]) bar(stand, [Math.sin(a) * 0.5, 0.02, Math.cos(a) * 0.5], [0, 0.95, 0], 0.045, DARK_WOOD);
  const top = group(stand, [0, 1.05, 0], [-0.05, 0, 0]);
  box(top, 0.17, 0.15, 1.7, WOOD, [0, 0, 0]);
  box(top, 0.5, 0.26, 0.16, IRON, [0, 0.02, 0.62]);
  for (const way of [-1, 1]) {
    bend(top, [[way * 0.2, 0.04, 0.64], [way * 0.68, 0.06, 0.62], [way * 1.12, 0.1, 0.4], [way * 1.24, 0.12, 0.44]], 0.055, WOOD);
    bar(top, [way * 1.15, 0.1, 0.4], [0, 0.11, -0.4], 0.014, ROPE);
  }
  bar(top, [0, 0.12, -0.4], [0, 0.12, 1.15], 0.032, DARK_WOOD);
  make.cone(top, 0.085, 0.28, STEEL, [0, 0.12, 1.26], 4).rotation.x = Math.PI / 2;
  for (const turn of [0, Math.PI / 2]) make.cut(top, [[0, 0.1], [0.1, 0], [0, -0.1], [-0.1, 0]], 0.01, YELLOW, [0, 0.12, -0.3], false, 0.004).rotation.set(0, Math.PI / 2, turn);
  return all;
}
function hook(to: Group, size: number): Group {
  const made = group(to);
  make.rod(made, 0.032 * size, 0.42 * size, IRON, [0, 0.1 * size, 0]);
  make.ring(made, 0.055 * size, 0.018 * size, IRON, [0, 0.36 * size, 0]);
  for (let i = 0; i < 3; i++) {
    const claw = group(made, [0, 0, 0], [0, (i * Math.PI * 2) / 3 + 0.4, 0]);
    bend(claw, [[0, -0.08 * size, 0], [0.13 * size, -0.2 * size, 0], [0.27 * size, -0.12 * size, 0], [0.31 * size, 0.07 * size, 0]], 0.03 * size, IRON);
    make.cone(claw, 0.048 * size, 0.13 * size, STEEL, [0.32 * size, 0.12 * size, 0], 5);
  }
  return made;
}
function grappler(): Group {
  const made = sea({ body: 'leather', head: 'scarf', mask: true, skin: '#a9714d', tall: 0.98, broad: 1.06 }, { fistRight: true, fistLeft: true, right: { lift: 2.9, bend: 0.1, out: 0.32 }, left: { lift: 0.55, bend: 1.1, out: 0.4 } });
  const [a, b] = [made.place(made.right), made.place(made.left)];
  // The hook is being swung: the rope leaves the hand sideways and the hook hangs out at the end.
  const end = v([a.x - 0.78, a.y + 0.22, a.z + 0.1]);
  bend(made.all, [b, [0.18, 1.0, 0.5], [-0.28, 1.35, 0.42], a, [a.x - 0.3, a.y + 0.2, a.z], end], 0.021, ROPE, 60);
  const claw = hook(made.all, 1.25);
  claw.position.copy(end).add(v([-0.35, -0.18, 0.03]));
  claw.rotation.z = -1.05;
  coil(made.all, [b.x + 0.06, b.y - 0.24, b.z], 0.21, 6, [0, 0.4, 0]);
  return made.all;
}
function boarder(): Group {
  const made = sea({ body: 'quilt', head: 'hood', skin: '#96654a', hair: '#1f1612', soft: true, mask: true, tall: 1.08, broad: 0.98 }, { fistRight: true, fistLeft: true, right: { lift: 1.5, bend: 0.35, out: -0.1 }, left: { lift: 1.0, bend: 0.9, out: -0.05 } });
  // A ship's ladder twice their height, with iron hooks to hang it on a wall.
  const ladder = group(made.all, [0.0, 0.12, 0.66], [0.07, 0.12, 0.07]);
  for (const x of [-0.24, 0.24]) {
    bar(ladder, [x, 0, 0], [x, 3.1, 0], 0.036, WOOD);
    bend(ladder, [[x, 2.95, 0], [x, 3.28, 0.03], [x, 3.4, 0.22], [x, 3.26, 0.4], [x, 3.08, 0.4]], 0.034, IRON);
  }
  for (let i = 0; i < 9; i++) { bar(ladder, [-0.27, 0.22 + i * 0.34, 0], [0.27, 0.22 + i * 0.34, 0], 0.026, WOOD); for (const x of [-0.24, 0.24]) make.ball(ladder, 0.05, ROPE, [x, 0.22 + i * 0.34, 0], [1, 0.8, 1]); }
  return made.all;
}
function winchHauler(): Group {
  const made = sea({ body: 'mail', head: 'bald', skin: '#8a5a40', hair: '#2b211b', beard: 'full', tall: 1.16, broad: 1.46, fur: true }, { fistRight: true, fistLeft: true, right: { lift: 0.25, bend: 0.5, out: 0.75 }, left: { lift: 0.55, bend: 1.2, out: 0.42 } });
  // A ship's winch on their back, with a handle at each end.
  const drum = group(made.all, [0, 1.62, -0.5]);
  bar(drum, [-0.62, 0, 0], [0.62, 0, 0], 0.17, DARK_WOOD);
  for (let i = 0; i < 9; i++) make.ring(drum, 0.27 + (i % 2) * 0.02, 0.055, ROPE, [(i - 4) * 0.105, 0, 0]).rotation.y = Math.PI / 2;
  for (const way of [-1, 1]) {
    const wheel = make.rod(drum, 0.46, 0.08, WOOD, [way * 0.6, 0, 0]);
    wheel.rotation.z = Math.PI / 2;
    make.ring(drum, 0.46, 0.035, IRON, [way * 0.6, 0, 0]).rotation.y = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.5; bar(drum, [way * 0.68, 0, 0], [way * 0.68, Math.cos(a) * 0.74, Math.sin(a) * 0.74], 0.034, WOOD); }
    bar(made.all, [way * 0.5, 1.6, -0.5], [way * 0.34, 0.95, -0.28], 0.05, DARK_WOOD);
  }
  // The claw it pulls with, hanging from one hand.
  const a = made.place(made.right);
  bend(made.all, [[-0.2, 1.9, -0.45], [-0.42, 1.98, -0.1], [-0.5, 1.5, 0.3], a], 0.032, ROPE);
  const claw = hook(made.all, 1.75);
  claw.position.copy(a).add(v([-0.02, -0.66, 0]));
  return made.all;
}

// ---------- The forest clan ----------
const forest = (who: Parameters<typeof raider>[1], arms?: Parameters<typeof raider>[2]) => raider('forest', who, arms);

function mount(beast: { all: Group; seat: Vector3 }, rider: Made, lean = 0): Group {
  const all = new Group();
  all.add(beast.all);
  astride(rider);
  // Their hips go on the saddle.
  rider.all.position.copy(beast.seat).add(v([0, -rider.trunk.position.y + 0.06, 0]));
  rider.all.rotation.x = lean;
  all.add(rider.all);
  return all;
}
function beastRider(): Group {
  const made = forest({ body: 'quilt', head: 'hood', mask: true, skin: '#b9805c', tall: 0.92, broad: 0.96 }, { fistRight: true, fistLeft: true, right: { lift: 0.35, bend: 1.2, out: 0.4 }, left: { lift: 0.7, bend: 0.7, out: 0.1 } });
  const all = mount(hopstag({ antlers: 0.34, tines: 2 }), made);
  all.updateMatrixWorld(true);
  const hold = made.right.getWorldPosition(v([0, 0, 0]));
  const spear = group(all, hold.toArray(), [1.62, 0.06, 0]);
  make.rod(spear, 0.026, 2.5, WOOD, [0, 0.45, 0]);
  make.cut(spear, [[0, 0.24], [0.08, 0.02], [0.03, -0.1], [-0.03, -0.1], [-0.08, 0.02]], 0.016, STEEL, [0, 1.78, 0], false, 0.01);
  make.cut(spear, [[0, 1.55], [0, 1.12], [0.42, 1.22], [0.3, 1.36], [0.42, 1.5]], 0.01, GREEN, [0, 0, 0], false, 0.004).rotation.y = Math.PI / 2;
  return all;
}
function leaper(): Group {
  const made = forest({ body: 'leather', head: 'bald', hair: '#7c3a1d', beard: 'full', skin: '#cc9370', tall: 1.0, broad: 1.15, fur: true }, { fistRight: true, fistLeft: true, right: { lift: 2.5, bend: 0.5, out: 0.5 }, left: { lift: 0.9, bend: 0.6, out: 0.1 } });
  // A wooden club with stone teeth, up over their head.
  const club = group(made.right, [0, 0, 0], [0.35, 0, 0.3]);
  make.body(club, new Body([[-0.2, 0.05, 0.05], [0.2, 0.07, 0.07], [0.6, 0.18, 0.18], [0.95, 0.26, 0.26], [1.08, 0.12, 0.12]], 2.2), WOOD);
  for (let i = 0; i < 12; i++) { const a = i * 2.4; const spike = make.cone(club, 0.035, 0.15, BONE, [Math.sin(a) * 0.13, 0.55 + (i % 4) * 0.13, Math.cos(a) * 0.13], 5); spike.rotation.set(Math.cos(a) * 1.5, 0, -Math.sin(a) * 1.5); }
  return mount(hopstag({ leap: true, antlers: 0.6, tines: 3, size: 1.1, pelt: ['#8b5f3a', 'fur'] }), made, -0.2);
}
function banner(to: Group, at: At, tall: number, size = 1): void {
  const pole = group(to, at);
  bar(pole, [0, 0, 0], [0, tall, 0], 0.03, WOOD);
  bar(pole, [-0.3 * size, tall - 0.08, 0], [0.3 * size, tall - 0.08, 0], 0.022, WOOD);
  make.cut(pole, [[-0.26 * size, 0], [0.26 * size, 0], [0.26 * size, -0.8 * size], [0.13 * size, -0.66 * size], [0, -0.84 * size], [-0.13 * size, -0.66 * size], [-0.26 * size, -0.8 * size]], 0.015, GREEN, [0, tall - 0.1, 0], false, 0.005);
  for (const way of [-1, 1]) for (const [a, b] of [[[0, -0.58], [0.13, -0.3]], [[0.06, -0.44], [0.16, -0.5]]] as const) bar(pole, [way * a[0] * size, tall - 0.1 + a[1] * size, 0.02], [way * b[0] * size, tall - 0.1 + b[1] * size, 0.02], 0.016, BONE);
}
function antlerLord(): Group {
  const made = forest({ body: 'mail', head: 'bald', hair: '#d8d2c4', beard: 'full', skin: '#c28a65', fur: true, tall: 1.12, broad: 1.26 }, { fistRight: true, fistLeft: true, right: { lift: 0.5, bend: 1.3, out: 0.6 }, left: { lift: 0.8, bend: 0.7, out: 0.1 } });
  make.body(made.head, new Body([[0.28, 0.345, 0.4, -0.01], [0.36, 0.35, 0.4, -0.01]], 2.2), BRASS, [0, 0, 0], { out: 0.012, round: 0.012 });
  for (const way of [-1, 1]) antler(made.head, [way * 0.13, 0.36, 0], way, 0.3, 2);
  axe(made.right, 1.25, 1.1).rotation.set(0.1, -0.5, 0.12);
  banner(made.all, [0.16, 1.0, -0.36], 2.0);
  const beast = hopstag({ antlers: 1.15, tines: 5, size: 1.38, pelt: ['#d9cdb4', 'fur'] });
  return mount(beast, made);
}
function slinger(): Group {
  const made = forest({ body: 'quilt', head: 'bald', hair: '#4b2f1c', skin: '#d0a07e', soft: true, mask: true, tall: 0.82, broad: 0.88 }, { fistRight: true, right: { lift: 2.85, bend: 0.25, out: 0.35 }, left: { lift: 1.2, bend: 0.2, out: 0.35 } });
  leafCap(made);
  const a = made.place(made.right);
  // The sling is going round over their head.
  const stone = v([a.x - 0.62, a.y + 0.34, a.z + 0.16]);
  for (const side of [-0.03, 0.03]) bend(made.all, [a, [a.x - 0.22, a.y + 0.28 + side, a.z + side], [stone.x + 0.06, stone.y + side * 1.6, stone.z + side]], 0.012, LEATHER);
  make.ball(made.all, 0.1, LEATHER, stone.toArray(), [1.2, 0.7, 1]);
  make.ball(made.all, 0.085, ['#9a9a93'], [stone.x + 0.02, stone.y + 0.04, stone.z]);
  const bag = group(made.all, [0.3, 0.62, 0.05]);
  make.ball(bag, 0.15, ['#7c6a35', 'cloth'], [0, 0, 0], [0.9, 1.1, 0.9]);
  for (const [x, z] of [[0, 0.03], [0.07, -0.03], [-0.06, -0.02]] as const) make.ball(bag, 0.06, ['#8f8f88'], [x, 0.14, z]);
  return made.all;
}
/** A mantlewing: a made-up hunting bird with a big hooked beak, ear tufts and short broad wings. */
function mantlewing(size = 1): Group {
  const all = new Group();
  const [feather, pale] = [['#7a5a3a', 'fur'], ['#d9c08e', 'fur']] as const;
  make.body(all, new Body([[0, 0.12, 0.12, -0.02], [0.08, 0.26, 0.26], [0.24, 0.32, 0.3], [0.38, 0.26, 0.26], [0.48, 0.3, 0.3, 0.02], [0.6, 0.27, 0.27, 0.02], [0.68, 0.04, 0.04]], 2.1), feather);
  make.ball(all, 0.12, pale, [0, 0.2, 0.08], [0.95, 1.2, 0.8]);
  for (const way of [-1, 1]) {
    make.cone(all, 0.05, 0.2, feather, [way * 0.1, 0.72, 0], 6).rotation.z = -way * 0.3;
    make.ball(all, 0.05, GLOW, [way * 0.075, 0.52, 0.135], [1, 1, 0.5]);
    make.ball(all, 0.026, ['#1d1611'], [way * 0.075, 0.52, 0.158]);
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const plume = make.cut(all, [[0, 0.05], [0.42 + t * 0.2, 0.035], [0.5 + t * 0.22, 0], [0.42 + t * 0.2, -0.045], [0, -0.05]].map(([x, y]) => [x! * way, y!] as const), 0.016, i % 2 ? feather : pale, [way * 0.1, 0.36, -0.03 - i * 0.012], false, 0.008);
      plume.rotation.z = way * (-0.55 + t * 1.3);
    }
    for (let i = 0; i < 3; i++) bar(all, [way * 0.07, 0.05, 0.02], [way * (0.04 + i * 0.03), -0.05, 0.08], 0.014, BRASS);
  }
  bend(all, [[0, 0.5, 0.15], [0, 0.49, 0.25], [0, 0.4, 0.28]], 0.032, BRASS);
  for (const x of [-1, 0, 1]) make.cut(all, [[-0.04, 0], [0.04, 0], [0.05, -0.34], [0, -0.38], [-0.05, -0.34]], 0.014, feather, [x * 0.06, 0.08, -0.12], false, 0.006).rotation.set(0.4, 0, x * 0.22);
  all.scale.setScalar(size);
  return all;
}
function birdKeeper(): Group {
  const made = forest({ body: 'leather', head: 'hood', hair: '#94542a', skin: '#8a5a40', soft: true, tall: 1.1, broad: 0.9, cape: true }, { fistRight: true, fistLeft: true, right: { lift: 0.3, bend: 1.2, out: 0.45 }, left: { lift: 2.2, bend: 0.5, out: 0.75 } });
  // A thick glove, with the bird on it. The other hand has a tall staff with a perch.
  const hold = made.place(made.left);
  make.ball(made.left, 0.1, LEATHER, [0, 0, 0]);
  const bird = mantlewing(1.25);
  bird.position.copy(hold).add(v([0.03, 0.12, 0.02]));
  bird.rotation.y = -0.1;
  made.all.add(bird);
  make.rod(made.right, 0.026, 1.9, WOOD, [0, -0.02, 0]);
  make.ring(made.right, 0.15, 0.024, WOOD, [0, 1.07, 0]);
  for (const x of [-0.08, 0.0, 0.08]) { bar(made.right, [x, 0.95, 0], [x, 0.72, 0.01], 0.006, LINEN); make.cut(made.right, [[0, 0.05], [0.03, 0], [0.02, -0.12], [-0.02, -0.12], [-0.03, 0]], 0.006, ['#d9c08e'], [x, 0.68, 0.01], false, 0.004); }
  return made.all;
}
function hive(to: Group, at: At, size: number): void {
  const made = group(to, at);
  make.body(made, new Body([[-0.3, 0.44, 0.44], [-0.2, 0.52, 0.52], [0, 0.5, 0.5], [0.16, 0.38, 0.38], [0.27, 0.16, 0.16], [0.3, 0.02, 0.02]], 2), WICKER);
  for (const [y, r] of [[-0.28, 0.225], [-0.2, 0.262], [-0.11, 0.262], [-0.02, 0.252], [0.07, 0.226], [0.15, 0.188], [0.22, 0.13]] as const) make.ring(made, r, 0.034, WICKER, [0, y, 0]).rotation.x = Math.PI / 2;
  make.ball(made, 0.07, ['#2a1d17'], [0, -0.14, 0.25], [1, 1, 0.4]);
  // Stingers, going about their business.
  for (let i = 0; i < 7; i++) { const a = i * 2.3; make.ball(made, 0.02, i % 2 ? GLOW : ['#2a1d17'], [Math.cos(a) * (0.36 + (i % 3) * 0.06), -0.2 + i * 0.07, Math.sin(a) * 0.34], [1, 0.8, 1.4]); }
  made.scale.setScalar(size);
}
function hiveThrower(): Group {
  const made = forest({ body: 'apron', head: 'bald', skin: '#b9805c', hair: '#33221a', tall: 1.14, broad: 1.34 }, { fistRight: true, fistLeft: true, right: { lift: 0.7, bend: 2.1, out: 0.75 }, left: { lift: 0.7, bend: 2.1, out: 0.75 } });
  // A wide straw hat with a veil under it.
  make.body(made.head, new Body([[0.27, 1.12, 1.12, 0], [0.31, 0.9, 0.9], [0.45, 0.42, 0.42], [0.62, 0.3, 0.3], [0.66, 0.02, 0.02]], 2), ['#dcb869', 'wood']);
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; bar(made.head, [Math.sin(a) * 0.36, 0.3, Math.cos(a) * 0.36], [Math.sin(a) * 0.27, -0.1, Math.cos(a) * 0.27], 0.006, LINEN); }
  for (const [y, r] of [[0.18, 0.335], [0.04, 0.3], [-0.1, 0.27]] as const) make.ring(made.head, r, 0.007, LINEN, [0, y, 0]).rotation.x = Math.PI / 2;
  // A pole across their shoulders, with a hive hanging from each end.
  const y = made.place(made.right).y;
  bend(made.all, [[-1.14, y - 0.1, 0.08], [-0.5, y + 0.01, 0.13], [0.5, y + 0.01, 0.13], [1.14, y - 0.1, 0.08]], 0.04, WOOD);
  for (const way of [-1, 1]) {
    for (const x of [-0.16, 0.16]) bar(made.all, [way * 1.05, y - 0.08, 0.08], [way * 1.05 + x, y - 0.46, 0.08], 0.012, ROPE);
    hive(made.all, [way * 1.05, y - 0.72, 0.08], 1.05);
  }
  return made.all;
}
function young(): Group {
  const beast = anvilhead();
  const made = forest({ body: 'quilt', head: 'scarf', mask: true, skin: '#a9714d', tall: 0.8, broad: 0.92 }, { fistRight: true, right: { lift: 0.9, bend: 1.1, out: 0.5 }, left: { lift: 0.7, bend: 0.7, out: 0.1 } });
  bend(made.right, [[0, -0.1, 0], [0, 0.5, 0.02], [0, 1.1, 0.16]], 0.018, WOOD);
  const all = mount({ all: beast.all, seat: beast.back }, made);
  make.ball(all, 0.42, GREEN, [0, beast.back.y - 0.06, beast.back.z], [1, 0.3, 0.95]);
  return all;
}
function towerBeast(): Group {
  const size = 1.3;
  const beast = anvilhead({ size });
  const all = new Group();
  all.add(beast.all);
  // A timber tower on its back, with a bridge that drops onto the wall.
  const [w, low, high] = [1.5, 1.95, 4.3];
  const tower = group(all, [0, 0, -0.3]);
  box(tower, w + 0.15, 0.14, w + 0.2, DARK_WOOD, [0, low + 0.1, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) bar(tower, [x * w * 0.52, low - 0.35, z * w * 0.52], [x * w * 0.45, high + 0.75, z * w * 0.45], 0.08, DARK_WOOD);
  for (const [turn, x, z] of [[0, 0, 1], [0, 0, -1], [Math.PI / 2, 1, 0], [Math.PI / 2, -1, 0]] as const) {
    const side = group(tower, [x * w * 0.47, 0, z * w * 0.47], [0, turn, 0]);
    for (let i = 0; i < 6; i++) box(side, w * 0.155, high - low - 0.1, 0.06, WOOD, [(i - 2.5) * w * 0.16, (high + low) / 2, 0]);
    for (const y of [low + 0.45, high - 0.25]) box(side, w * 0.98, 0.12, 0.11, DARK_WOOD, [0, y, 0]);
    bar(side, [-w * 0.42, low + 0.5, 0.06], [w * 0.42, high - 0.3, 0.06], 0.05, DARK_WOOD);
    if (!(z === 1)) for (const i of [-1, 0, 1]) box(side, w * 0.2, 0.46, 0.08, WOOD, [i * w * 0.34, high + 0.3, 0]);
  }
  box(tower, w, 0.1, w, DARK_WOOD, [0, high, 0]);
  const bridge = group(tower, [0, high + 0.06, w * 0.5], [-0.95, 0, 0]);
  for (let i = 0; i < 5; i++) box(bridge, w * 0.17, 0.07, 1.35, WOOD, [(i - 2) * w * 0.18, 0, 0.68]);
  for (const z of [0.25, 1.05]) box(bridge, w * 0.92, 0.05, 0.12, DARK_WOOD, [0, 0.05, z]);
  for (const x of [-1, 1]) { const tip = tower.worldToLocal(bridge.localToWorld(v([0, 0, 0]))); bridge.updateMatrixWorld(true); tip.set(x * w * 0.42, high + 0.06 + Math.sin(0.95) * 1.3, w * 0.5 + Math.cos(0.95) * 1.3); chain(tower, [[x * w * 0.45, high + 0.7, w * 0.42], tip], 0.045); }
  // The people it carries.
  for (const [x, z, made] of [[-0.34, 0.1, forest({ body: 'quilt', head: 'hood', mask: true, tall: 0.95, broad: 0.95 }, { fistRight: true, right: { lift: 0.5, bend: 1.3, out: 0.4 } })], [0.36, -0.15, forest({ body: 'leather', head: 'bald', beard: 'full', skin: '#cc9370', tall: 1.05, broad: 1.1 }, { fistRight: true, right: { lift: 0.5, bend: 1.3, out: 0.4 } })]] as const) {
    made.all.position.set(x, high + 0.05, z - 0.3);
    axe(made.right, 0.9, 1).rotation.set(0.1, 0.4, 0);
    all.add(made.all);
  }
  banner(all, [-w * 0.45, high + 0.3, -0.3 - w * 0.42], 2.1, 1.1);
  return all;
}
const oldOne = () => anvilhead({ size: 1.9, rear: 0.42, old: true }).all;

const game = (name: keyof typeof PEOPLE) => () => raider('hill', PEOPLE[name]).all;
export const CLANS: { clan: Clan; name: string; rows: [Row, Row, Row] }[] = [
  {
    clan: 'hill', name: 'Hill clan', rows: [
      { role: 'Attack', units: [{ name: 'Raider', make: game('raider'), turn: -24 }, { name: 'Shield-bearer', make: shieldBearer, turn: -22 }, { name: 'Clan chief', make: chief, turn: 12 }] },
      { role: 'Ranged', units: [{ name: 'Archer', make: archer, turn: -50 }, { name: 'Crossbow and wall', make: wallBow, turn: -30 }, { name: 'Fire archer', make: fireArcher, turn: -22 }] },
      { role: 'Siege', units: [{ name: 'Sapper', make: game('sapper'), turn: -55 }, { name: 'Ram crew', make: ramCrew, turn: 54 }, { name: 'Barrel roller', make: barrelRoller, turn: -58 }] },
    ],
  },
  {
    clan: 'sea', name: 'Sea clan', rows: [
      { role: 'Attack', units: [{ name: 'Diver', make: diver, turn: -30 }, { name: 'Netter', make: netter, turn: 0 }, { name: 'Anchor breaker', make: anchorBreaker, turn: 5 }] },
      { role: 'Ranged', units: [{ name: 'Spear thrower', make: spearThrower, turn: 52 }, { name: 'Harpooner', make: harpooner, turn: 12 }, { name: 'Deck bow', make: deckBow, turn: -32 }] },
      { role: 'Siege', units: [{ name: 'Grappler', make: grappler, turn: 5 }, { name: 'Ladder carrier', make: boarder, turn: -38 }, { name: 'Winch hauler', make: winchHauler, turn: -24 }] },
    ],
  },
  {
    clan: 'forest', name: 'Forest clan', rows: [
      { role: 'Attack', units: [{ name: 'Beast rider', make: beastRider, turn: -58 }, { name: 'Leaper', make: leaper, turn: -66 }, { name: 'Antler lord', make: antlerLord, turn: -34 }] },
      { role: 'Ranged', units: [{ name: 'Slinger', make: slinger, turn: 5 }, { name: 'Bird keeper', make: birdKeeper, turn: 0 }, { name: 'Hive thrower', make: hiveThrower, turn: 0 }] },
      { role: 'Siege', units: [{ name: 'Anvilhead', make: young, turn: -48 }, { name: 'Tower beast', make: towerBeast, turn: -42 }, { name: 'The old one', make: oldOne, turn: -52 }] },
    ],
  },
];
