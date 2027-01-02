import type { DRESSED } from '../../world/raiders';
import { Group, Vector3 } from 'three';
import { Body, Maker, type Paint, type Style } from './parts';

const STEEL: Paint = ['#b9c0c7', 'plain', 0.6];
const DARK_IRON: Paint = ['#5b5a5d', 'plain', 0.55];
const MAIL: Paint = ['#a4abb2', 'mail', 0.3];
const BRASS: Paint = ['#cf9a3e', 'plain', 0.55];
const LEATHER: Paint = ['#7a4c2b', 'cloth'];
const DARK_LEATHER: Paint = ['#46311f', 'cloth'];
const WOOD: Paint = ['#96683a', 'wood'];
const FUR: Paint = ['#8a7059', 'fur'];
const LINEN: Paint = ['#e6d9bb', 'cloth'];
const DARK: Paint = ['#2a1d17'];

export type Side = 'friend' | 'raider';
/** Friends wear blue and cream. Raiders wear rust red, dark leather and fur. */
const COLOURS: Record<Side, { main: Paint; sleeve: Paint; legs: Paint; boots: Paint; metal: Paint }> = {
  friend: { main: ['#3b6ca8', 'cloth'], sleeve: LINEN, legs: ['#8d7a5d', 'cloth'], boots: LEATHER, metal: STEEL },
  raider: { main: ['#983a29', 'cloth'], sleeve: ['#51443b', 'cloth'], legs: ['#4d443d', 'cloth'], boots: DARK_LEATHER, metal: DARK_IRON },
};

export interface Person {
  side: Side;
  body: 'surcoat' | 'quilt' | 'mail' | 'apron' | 'leather';
  head: 'plume' | 'kettle' | 'hood' | 'cap' | 'spiked' | 'horned' | 'bald' | 'scarf';
  hair?: string;
  beard?: 'full' | 'moustache';
  braids?: boolean;
  /** Softer jaw and no heavy brow. */
  soft?: boolean;
  mask?: boolean;
  skin?: string;
  fur?: boolean;
  cape?: boolean;
  right?: 'sword' | 'axe' | 'hammer' | 'torch' | 'ram' | 'spear';
  left?: 'shield' | 'bow';
  back?: 'quiver' | 'ladder' | 'tnt';
  /** Height and breadth against the average. */
  tall?: number;
  broad?: number;
}

const TOWER = [[-0.5, -0.6], [0.5, -0.6], [0.42, 0.1], [0.62, 0.22], [0.62, 0.6], [0.34, 0.6], [0.34, 0.4], [0.15, 0.4], [0.15, 0.6], [-0.15, 0.6], [-0.15, 0.4], [-0.34, 0.4], [-0.34, 0.6], [-0.62, 0.6], [-0.62, 0.22], [-0.42, 0.1]] as const;
const sized = (points: readonly (readonly [number, number])[], by: number) => points.map(([x, y]) => [x * by, y * by] as const);

/** One person, standing with their feet at 0 and facing +z. Their arms and legs are groups called `right arm`, `left leg` and so on, so they can be moved. */
export function person(style: Style, who: Person): Group {
  const make = new Maker(style);
  const { bulk } = style;
  // Taller people have longer legs and bodies, but not much bigger heads.
  const tall = who.tall ?? 1;
  const h = style.head * (1 + (tall - 1) * 0.5 + ((who.broad ?? 1) - 1) * 0.3);
  const [torso, leg, arm] = [style.torso * (1 + (tall - 1) * 0.7), style.leg * (1 + (tall - 1) * 1.45), style.arm * tall];
  const wide = style.shoulders * (who.broad ?? 1);
  const thick = bulk * (1 + ((who.broad ?? 1) - 1) * 0.7);
  const { main, sleeve, legs, boots, metal } = COLOURS[who.side];
  const friend = who.side === 'friend';
  const skin: Paint = [who.skin ?? '#d9a27c'];
  const hair: Paint = [who.hair ?? '#4f3521', 'fur'];
  const all = new Group();

  // Legs: thigh, knee, shin and a boot with a sole. Weight on one leg, the other a little out.
  for (const way of [-1, 1]) {
    const thigh = new Group();
    thigh.name = way < 0 ? 'right leg' : 'left leg';
    thigh.position.set(way * wide * 0.17, leg, 0);
    thigh.rotation.set(way > 0 ? -0.2 : 0.02, way * 0.28, way * 0.085);
    const half = leg * 0.47;
    make.body(thigh, new Body([[-half * 1.06, 0.125 * thick, 0.135 * thick], [-half * 0.7, 0.148 * thick, 0.16 * thick], [-half * 0.3, 0.185 * thick, 0.2 * thick], [half * 0.1, 0.2 * thick, 0.215 * thick]]), legs);
    const shin = new Group();
    shin.position.y = -half;
    shin.rotation.x = way > 0 ? 0.24 : 0.02;
    thigh.add(shin);
    const calf = new Body([[-half * 0.92, 0.1 * thick, 0.115 * thick], [-half * 0.72, 0.108 * thick, 0.122 * thick, -0.004], [-half * 0.4, 0.152 * thick, 0.165 * thick, -0.014], [-half * 0.1, 0.145 * thick, 0.15 * thick, -0.004], [half * 0.08, 0.12 * thick, 0.125 * thick]]);
    make.body(shin, calf, legs);
    const top = friend ? 0.72 : 0.8;
    make.body(shin, calf, boots, [0, 0, 0], { high: top, out: 0.013 });
    make.body(shin, calf, friend ? ['#925f38', 'cloth'] : FUR, [0, 0, 0], { low: top - 0.14, high: top + 0.02, out: 0.016, round: 0.016 });
    for (const y of friend ? [0.2] : [0.12, 0.28, 0.44]) make.body(shin, calf, friend ? DARK_LEATHER : LEATHER, [0, 0, 0], { low: y, high: y + 0.07, out: 0.012, round: 0.012 });
    if (who.body === 'surcoat' || who.body === 'mail') make.ball(shin, 0.062 * thick, metal, [0, half * 0.03, 0.045 * thick], [0.95, 1.1, 0.7]);
    // The foot lies along the ground, heel to toe.
    const foot = new Group();
    foot.position.y = -half * 0.94;
    foot.rotation.x = way > 0 ? -0.04 : -0.04;
    shin.add(foot);
    const shoe = make.body(foot, new Body([[-0.085 * thick, 0.03, 0.03], [-0.075 * thick, 0.105 * thick, 0.11 * thick], [0, 0.118 * thick, 0.14 * thick, 0.012], [0.1 * thick, 0.128 * thick, 0.095 * thick, -0.008], [0.17 * thick, 0.11 * thick, 0.07 * thick, -0.016], [0.2 * thick, 0.03, 0.02, -0.02]], 2.5), boots, [0, -0.005, 0]);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.z = -1;
    const sole = make.body(foot, new Body([[-0.095 * thick, 0.06, 0.022], [-0.07 * thick, 0.12 * thick, 0.026], [0.08 * thick, 0.135 * thick, 0.026], [0.15 * thick, 0.11 * thick, 0.022], [0.185 * thick, 0.03, 0.016]], 2.6), DARK, [0, -0.052 * thick, 0]);
    sole.rotation.x = Math.PI / 2;
    all.add(thigh);
  }

  // The trunk: hips, a waist, a chest and sloping shoulders.
  const trunk = new Group();
  trunk.position.y = leg;
  trunk.rotation.y = -0.06;
  all.add(trunk);
  const gut = who.broad && who.broad > 1.1 ? 1.13 : who.soft ? 0.93 : 1;
  const chest = new Body([
    [-torso * 0.1, wide * 0.66, wide * 0.44], [torso * 0.06, wide * 0.66 * gut, wide * 0.44 * gut], [torso * 0.24, wide * 0.62 * gut, wide * 0.41 * gut, 0.004],
    [torso * 0.46, wide * 0.72, wide * 0.46, 0.008], [torso * 0.68, wide * 0.84, wide * 0.5, 0.008], [torso * 0.84, wide * 0.86, wide * 0.44], [torso * 0.95, wide * 0.6, wide * 0.34, -0.006], [torso * 1.02, wide * 0.26, wide * 0.25, -0.006],
  ], 2.45);
  const coat: Paint = { surcoat: main, quilt: [friend ? '#d2c19a' : '#6d5745', 'quilt'] as Paint, mail: MAIL, apron: LINEN, leather: ['#6b4429', 'cloth'] as Paint }[who.body];
  make.body(trunk, chest, coat);
  // The skirt of the coat, hanging in folds.
  const hem = leg * (who.body === 'surcoat' ? 0.44 : who.body === 'mail' ? 0.34 : 0.28);
  const skirt = new Body([[-hem, wide * 0.92, wide * 0.72], [-hem * 0.55, wide * 0.84, wide * 0.63], [-hem * 0.1, wide * 0.73, wide * 0.51], [torso * 0.13, wide * 0.655 * gut, wide * 0.44 * gut]], 2.3, 9, who.body === 'mail' || who.body === 'quilt' ? 0.02 : 0.055);
  if (who.body === 'surcoat') make.body(trunk, new Body([[-hem * 0.84, wide * 0.84, wide * 0.64], [-hem * 0.1, wide * 0.7, wide * 0.48]], 2.3), MAIL, [0, 0, 0], { low: -0.0 });
  // Mail is worn over cloth in their own side's colour.
  make.body(trunk, skirt, who.body === 'mail' ? main : coat);
  if (who.body === 'mail') make.body(trunk, skirt, MAIL, [0, 0, 0], { low: 0.45, high: 1, out: 0.008 });
  make.body(trunk, skirt, who.body === 'surcoat' ? (friend ? LINEN : DARK_LEATHER) : who.body === 'mail' ? BRASS : main, [0, 0, 0], { low: 0, high: who.body === 'mail' ? 0.03 : 0.1, out: 0.004, round: 0.004 });

  const front = (v: number, out = 0) => chest.at(v, 0, out)[2];
  if (who.body === 'surcoat') {
    if (friend) make.cut(trunk, sized(TOWER, wide * 0.23), 0.006, LINEN, [0, torso * 0.6, front(0.55) + 0.006], false, 0.004).rotation.x = -0.05;
    else for (const x of [-1, 0, 1]) make.body(trunk, chest, DARK, [0, 0, 0], { from: x * 0.3 - 0.055, to: x * 0.3 + 0.055, low: 0.42, high: 0.72 - Math.abs(x) * 0.05, out: 0.002, round: 0.006 });
    // Mail at the neck.
    make.body(trunk, chest, MAIL, [0, 0, 0], { low: 0.83, high: 1, out: 0.007 });
  }
  if (who.body === 'mail') make.body(trunk, chest, main, [0, 0, 0], { low: 0.78, high: 1, out: 0.012, round: 0.008 });
  if (who.body === 'leather') {
    for (const y of [0.34, 0.48, 0.62]) make.body(trunk, chest, ['#835636', 'cloth'], [0, 0, 0], { low: y, high: y + 0.15, out: 0.004, round: 0.018 });
    make.body(trunk, chest, sleeve, [0, 0, 0], { low: 0.84, high: 1, out: 0.006 });
  }
  if (who.body === 'quilt') for (const y of [0.42, 0.53, 0.64, 0.75]) {
    make.pill(trunk, 0.009, 0.07, DARK_LEATHER, [0, 0, 0]).position.set(0, chest.at(y, 0)[1], front(y) + 0.008);
    trunk.children.at(-1)!.rotation.z = Math.PI / 2;
  }
  if (who.body === 'apron') {
    make.body(trunk, chest, main, [0, 0, 0], { low: 0.34, high: 0.9, out: 0.01 });
    make.body(trunk, chest, LEATHER, [0, 0, 0], { from: -0.75, to: 0.75, low: 0.1, high: 0.62, out: 0.016, round: 0.008 });
    make.body(trunk, skirt, LEATHER, [0, 0, 0], { from: -0.85, to: 0.85, low: -0.0, high: 1, out: 0.014 });
    for (const way of [-1, 1]) make.body(trunk, chest, DARK_LEATHER, [0, 0, 0], { from: way * 0.55 - 0.1, to: way * 0.55 + 0.1, low: 0.58, high: 0.92, out: 0.016, round: 0.006 });
  }
  const strap = (way: number, paint: Paint, size = 0.13) => {
    // From one shoulder to the other hip, front and back.
    make.body(trunk, chest, paint, [0, 0, 0], { from: -way * 0.8 - size, to: -way * 0.8 + size, low: 0.2, high: 0.9, out: 0.013, round: 0.006, lean: way * 1.7 });
    make.body(trunk, chest, paint, [0, 0, 0], { from: Math.PI + way * 0.8 - size, to: Math.PI + way * 0.8 + size, low: 0.2, high: 0.9, out: 0.013, round: 0.006, lean: -way * 1.7 });
  };
  if (who.body === 'mail') strap(-1, main, 0.2);
  if (who.back === 'quiver') strap(1, DARK_LEATHER);

  // Belt, buckle, a hanging strap end and pouches.
  make.body(trunk, chest, DARK_LEATHER, [0, 0, 0], { low: 0.155, high: 0.25, out: 0.014, round: 0.012 });
  const buckle = make.ring(trunk, 0.033, 0.008, BRASS, [0, chest.at(0.2, 0)[1], front(0.2) + 0.03]);
  buckle.scale.y = 1.15;
  make.pill(trunk, 0.013, 0.1, DARK_LEATHER, [0.05, chest.at(0.1, 0)[1] - 0.02, front(0.2) + 0.024]).rotation.z = 0.2;
  for (const [angle, size] of [[0.95, 1], [-1.15, 0.8]] as const) {
    const [x, y, z] = chest.at(0.13, angle, 0.035);
    const pouch = make.body(trunk, new Body([[-0.05, 0.05, 0.03], [-0.035, 0.095, 0.06], [0.01, 0.095, 0.062], [0.04, 0.08, 0.05], [0.05, 0.03, 0.02]], 3), LEATHER, [x, y - 0.03, z]);
    pouch.rotation.y = angle;
    pouch.scale.setScalar(size);
  }

  // Arms: upper arm, forearm with a bracer, and a hand with fingers.
  const padded = who.body === 'quilt' ? coat : who.body === 'mail' || who.body === 'surcoat' ? MAIL : who.body === 'leather' ? sleeve : LINEN;
  const limb = (way: number, lift: number, bend: number, out: number, holds: boolean): Group => {
    const upper = new Group();
    upper.name = way < 0 ? 'right arm' : 'left arm';
    upper.position.set(way * wide * 0.42, torso * 0.83, 0);
    upper.rotation.set(-lift, 0, way * out);
    trunk.add(upper);
    const ua = arm * 0.5;
    make.body(upper, new Body([[-ua * 1.05, 0.105 * thick, 0.11 * thick], [-ua * 0.75, 0.118 * thick, 0.125 * thick], [-ua * 0.35, 0.14 * thick, 0.15 * thick], [0, 0.155 * thick, 0.165 * thick], [0.05 * thick, 0.11 * thick, 0.12 * thick], [0.07 * thick, 0.02, 0.02]]), padded);
    if (who.body === 'mail' || who.body === 'surcoat') {
      // Two curved plates over the shoulder.
      for (const [y, size] of [[-0.03, 1.02], [0.012, 1]] as const) {
        const plate = make.ball(upper, 0.103 * thick * size, metal, [way * 0.006, y, 0], [1, 0.78, 1.04]);
        plate.rotation.z = -way * 0.25;
      }
    }
    const lower = new Group();
    lower.position.y = -ua;
    lower.rotation.x = -bend;
    upper.add(lower);
    const fa = arm * 0.46;
    const fore = new Body([[-fa, 0.07 * thick, 0.062 * thick], [-fa * 0.7, 0.085 * thick, 0.08 * thick], [-fa * 0.3, 0.112 * thick, 0.112 * thick], [0, 0.108 * thick, 0.112 * thick], [0.045, 0.06, 0.06]]);
    make.body(lower, fore, padded);
    make.body(lower, fore, friend ? LEATHER : DARK_LEATHER, [0, 0, 0], { low: 0.04, high: 0.58, out: 0.01, round: 0.006 });
    for (const y of [0.12, 0.3, 0.48]) make.body(lower, fore, friend ? BRASS : DARK_IRON, [0, 0, 0], { low: y, high: y + 0.035, out: 0.015, round: 0.006 });
    const grip = new Group();
    grip.position.y = -fa - 0.055 * thick;
    lower.add(grip);
    const f = 0.0165 * thick;
    if (holds) {
      // A fist closed around an upright handle.
      grip.rotation.x = lift + bend;
      make.ball(grip, 0.05 * thick, skin, [way * 0.006, 0, -0.024 * thick], [0.85, 1.05, 0.8]);
      make.ball(grip, 0.04 * thick, skin, [0, 0.012, -0.055 * thick], [0.85, 0.9, 1]);
      for (let i = 0; i < 4; i++) {
        const finger = make.ring(grip, 0.03 * thick, f, skin, [0, (1.5 - i) * f * 1.95, 0.004], Math.PI * 1.25);
        finger.rotation.set(Math.PI / 2, 0, way > 0 ? -0.9 : 0.9 + Math.PI * 0.75);
      }
      const thumb = make.pill(grip, f * 1.1, 0.03 * thick, skin, [-way * 0.032 * thick, f * 2.2, 0.01]);
      thumb.rotation.set(0.9, 0, way * 0.5);
    } else {
      make.ball(grip, 0.047 * thick, skin, [0, 0.01, 0], [0.62, 1.1, 0.95]);
      for (let i = 0; i < 4; i++) {
        const z = (1.5 - i) * f * 1.75;
        const long = [0.03, 0.038, 0.034, 0.024][i]! * thick;
        make.pill(grip, f, long, skin, [-way * 0.004, -0.058 * thick, z]).rotation.z = -way * 0.18;
        make.pill(grip, f * 0.9, long * 0.8, skin, [-way * 0.02, -0.098 * thick, z]).rotation.z = -way * 0.55;
      }
      make.pill(grip, f * 1.1, 0.036 * thick, skin, [-way * 0.014, -0.03 * thick, 0.047 * thick]).rotation.set(-0.5, 0, -way * 0.2);
    }
    return grip;
  };
  const ramming = who.right === 'ram';
  const right = limb(-1, ramming ? 0.42 : who.right === 'spear' ? 0.5 : 0.1, ramming ? 0.95 : who.right === 'spear' ? 1.25 : who.right ? 1.25 : 0.25, ramming ? 0.34 : 0.24, !!who.right);
  const left = limb(1, ramming ? 0.42 : who.left ? 0.35 : 0.06, ramming ? 0.95 : who.left ? 1.1 : 0.28, ramming ? 0.34 : 0.22, !!who.left || ramming);

  if (who.fur) {
    // A mantle of shaggy tufts around the shoulders.
    make.body(trunk, chest, FUR, [0, 0, 0], { low: 0.72, high: 0.985, out: 0.03, round: 0.03 });
    for (let row = 0; row < 4; row++) for (let i = 0; i < 26; i++) {
      const angle = ((i + (row % 2) / 2) / 26) * Math.PI * 2;
      const [x, y, z] = chest.at(0.97 - row * 0.085, angle, 0.045 + row * 0.004);
      const tuft = make.cone(trunk, 0.032, 0.11, FUR, [x, y - 0.02, z], 5);
      tuft.rotation.set(Math.PI - 0.5 * Math.cos(angle), 0, -0.55 * Math.sin(angle), 'XYZ');
    }
    for (const way of [-1, 1]) for (let i = 0; i < 13; i++) {
      const turn = (i / 12) * Math.PI - Math.PI / 2;
      const tuft = make.cone(trunk, 0.036, 0.13, FUR, [way * (wide * 0.45 + Math.cos(turn) * 0.065), torso * 0.84 - 0.015, Math.sin(turn) * 0.11], 5);
      tuft.rotation.set(Math.PI - 0.4 * Math.sin(turn), 0, -way * 0.6 * Math.cos(turn));
      make.ball(trunk, 0.1 * thick, FUR, [way * wide * 0.42, torso * 0.845, 0], [1, 0.62, 1.05]);
    }
  }
  if (who.cape) {
    const long = torso * 0.9 + leg * 0.68;
    const cape = new Body([[torso * 0.97 - long, wide * 1.42, wide * 0.98, -0.07], [torso * 0.9 - long * 0.6, wide * 1.2, wide * 0.8, -0.045], [torso * 0.62, wide * 1.03, wide * 0.62, -0.012], [torso * 0.9, wide * 0.84, wide * 0.48, -0.006], [torso * 0.99, wide * 0.5, wide * 0.38, 0]], 2.2, 15, 0.05);
    make.body(trunk, cape, main, [0, 0, 0], { from: 1.95, to: Math.PI * 2 - 1.95 });
    if (!who.fur) make.body(trunk, chest, main, [0, 0, 0], { low: 0.85, high: 0.98, out: 0.016, round: 0.018 });
    make.ball(trunk, 0.024, BRASS, [0, chest.at(0.87, 0)[1], front(0.87) + 0.034], [1, 1, 0.5]);
  }

  // Neck and head.
  const neck = new Group();
  neck.position.set(0, leg + torso, 0);
  all.add(neck);
  make.body(neck, new Body([[-0.05, h * 0.5 * (who.soft ? 0.86 : 1), h * 0.52, -0.01], [style.neck + h * 0.2, h * 0.42 * (who.soft ? 0.86 : 1), h * 0.48, -0.004]]), who.body === 'surcoat' || who.body === 'mail' ? MAIL : skin);
  const top = new Group();
  top.name = 'head';
  top.position.y = style.neck;
  top.rotation.set(0.03, 0.1, 0);
  neck.add(top);
  const jaw = who.soft ? 0.86 : who.broad && who.broad > 1.1 ? 1.1 : 1;
  const skull = new Body([
    [0, h * 0.2, h * 0.16, h * 0.16], [h * 0.05, h * 0.36 * jaw, h * 0.44, h * 0.09], [h * 0.18, h * 0.54 * jaw, h * 0.66, h * 0.03], [h * 0.34, h * 0.645, h * 0.75, h * 0.008],
    [h * 0.5, h * 0.68, h * 0.78, -h * 0.005], [h * 0.68, h * 0.69, h * 0.82, -h * 0.02], [h * 0.84, h * 0.6, h * 0.72, -h * 0.03], [h * 0.95, h * 0.36, h * 0.46, -h * 0.035], [h, h * 0.02, h * 0.02, -h * 0.035],
  ], 2.25);
  make.body(top, skull, skin);
  const on = (v: number, angle: number, out = 0) => skull.at(v, angle, out);
  for (const way of [-1, 1]) {
    // Eyes sit in under the brow, with lids, so they aren't just dots.
    const [x, y, z] = on(0.51, way * 0.4);
    const eye = new Group();
    eye.position.set(x, y, z - h * 0.03);
    eye.rotation.y = way * 0.22;
    make.ball(eye, h * 0.062, ['#f1ece2'], [0, 0, 0], [1.1, 0.78, 0.8]);
    make.ball(eye, h * 0.036, [friend ? '#3f5f78' : '#4b3420'], [-way * h * 0.004, 0, h * 0.029], [1, 1.1, 0.65]);
    make.ball(eye, h * 0.019, DARK, [-way * h * 0.004, 0, h * 0.0475], [1, 1, 0.5]);
    make.ball(eye, h * 0.064, skin, [0, h * 0.036, -h * 0.004], [1.15, 0.5, 0.88]).rotation.z = way * (friend ? 0 : 0.2);
    make.ball(eye, h * 0.06, skin, [0, -h * 0.044, -h * 0.006], [1.1, 0.4, 0.8]);
    top.add(eye);
    const [bx, by, bz] = on(0.595, way * 0.4);
    const brow = make.pill(top, h * (who.soft ? 0.016 : 0.026), h * 0.13, hair, [bx, by + h * (friend ? 0.012 : 0), bz + h * 0.002]);
    brow.rotation.set(0, way * 0.35, Math.PI / 2 + way * (friend ? -0.08 : 0.3));
    // Cheekbone and ear.
    make.ball(top, h * 0.13, skin, [way * h * 0.17, h * 0.375, h * 0.235], [1, 0.6, 0.62]);
    make.ball(top, h * 0.085, skin, [way * h * 0.345, h * 0.46, -h * 0.03], [0.4, 1.05, 0.7]);
  }
  // Nose: a bridge, a tip and nostrils.
  const nose = make.body(top, new Body([[0, h * 0.06, h * 0.05, h * 0.01], [h * 0.025, h * 0.14, h * 0.13, h * 0.03], [h * 0.07, h * 0.1, h * 0.12, h * 0.025], [h * 0.16, h * 0.062, h * 0.08, 0], [h * 0.23, h * 0.06, h * 0.05, -h * 0.02]]), skin, [0, h * 0.325, h * 0.385]);
  if (who.soft) nose.scale.set(0.82, 0.92, 0.85);
  const lip: Paint = [who.skin === '#7d4e35' ? '#6a3a2b' : who.skin === '#96654a' ? '#7f4a3a' : '#b0695a'];
  make.pill(top, h * 0.019, h * 0.13, lip, [0, h * 0.235, h * 0.372]).rotation.z = Math.PI / 2;
  make.pill(top, h * 0.022, h * 0.085, lip, [0, h * 0.205, h * 0.368]).rotation.z = Math.PI / 2;
  if (who.beard === 'full') {
    // The beard wraps the jaw and hangs to the chest in a few locks.
    make.body(top, skull, hair, [0, 0, 0], { from: -1.45, to: 1.45, low: 0, high: 0.265, out: h * 0.03, round: h * 0.045 });
    for (const way of [-1, 1]) make.body(top, skull, hair, [0, 0, 0], { from: way > 0 ? 0.95 : -1.5, to: way > 0 ? 1.5 : -0.95, low: 0.2, high: 0.47, out: h * 0.006, round: h * 0.02 });
    for (const [x, long] of [[0, 0.3], [-0.1, 0.25], [0.1, 0.25], [-0.19, 0.17], [0.19, 0.17]] as const) {
      const lock = make.body(top, new Body([[-h * long, h * 0.02, h * 0.02, h * 0.03], [-h * long * 0.5, h * 0.12, h * 0.11, h * 0.01], [0, h * 0.17, h * 0.17], [h * 0.1, h * 0.1, h * 0.08]]), hair, [h * x, h * 0.1, h * (0.34 - Math.abs(x) * 0.5)]);
      lock.rotation.z = x * 0.8;
    }
  }
  if (who.beard) for (const way of [-1, 1]) {
    const lobe = make.body(top, new Body([[-h * 0.15, h * 0.015, h * 0.015], [-h * 0.08, h * 0.05, h * 0.05, h * 0.006], [0, h * 0.085, h * 0.08, h * 0.012], [h * 0.04, h * 0.02, h * 0.02]]), hair, [way * h * 0.035, h * 0.285, h * 0.395]);
    lobe.rotation.z = way * 1.12;
    lobe.rotation.y = way * 0.35;
  }
  const covered = who.head !== 'bald';
  if (covered) make.body(top, skull, hair, [0, 0, 0], { from: 1.25, to: Math.PI * 2 - 1.25, low: 0.3, high: 0.72, out: h * 0.012, round: h * 0.02 });
  if (who.braids) for (const way of [-1, 1]) for (let i = 0; i < 7; i++) {
    make.ball(top, h * (0.085 - i * 0.005), i === 6 ? main : hair, [way * h * (0.3 + Math.sin(i / 2) * 0.03), h * (0.2 - i * 0.105), h * (0.2 + i * 0.022)], [1, 0.95, 0.85]).rotation.z = i % 2 ? 0.5 : -0.5;
  }

  // Headwear follows the shape of the head.
  const brim = 0.615;
  if (who.head === 'plume' || who.head === 'spiked' || who.head === 'horned') {
    const cap = new Body([[h * 0.58, h * 0.79, h * 0.94, -h * 0.01], [h * 0.78, h * 0.76, h * 0.9, -h * 0.02], [h * 0.98, h * 0.58, h * 0.7, -h * 0.03], [h * 1.12, h * 0.27, h * 0.34, -h * 0.03], [h * 1.17, h * 0.01, h * 0.01, -h * 0.03]], 2.1);
    make.body(top, cap, metal);
    make.body(top, cap, friend ? BRASS : metal, [0, 0, 0], { low: 0, high: 0.17, out: 0.004, round: 0.01 });
    // Ribs over the top, rivets, a nose guard and cheek plates.
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) make.body(top, cap, friend ? BRASS : metal, [0, 0, 0], { from: angle - 0.09, to: angle + 0.09, low: 0.1, high: 0.97, out: 0.002, round: 0.008 });
    for (let i = 0; i < 12; i++) make.ball(top, h * 0.02, friend ? STEEL : BRASS, cap.at(0.085, (i / 12) * Math.PI * 2 + 0.26, 0.014));
    make.body(top, new Body([[0, h * 0.09, h * 0.03, h * 0.02], [h * 0.12, h * 0.085, h * 0.035], [h * 0.28, h * 0.1, h * 0.04, -h * 0.015]], 3), metal, [0, h * 0.37, h * 0.475]);
    for (const way of [-1, 1]) make.body(top, skull, metal, [0, 0, 0], { from: way > 0 ? 1.0 : -1.75, to: way > 0 ? 1.75 : -1.0, low: 0.24, high: brim, out: h * 0.055, round: 0.006 });
    if (who.head === 'plume') {
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        const turn = 0.75 - t * 2.35;
        const feather = make.body(top, new Body([[0, h * 0.07, h * 0.09], [h * 0.16, h * 0.13, h * 0.15, -h * 0.02], [h * 0.32, h * 0.1, h * 0.12, -h * 0.07], [h * 0.4, h * 0.01, h * 0.01, -h * 0.13]]), main, [0, h * 0.74 + Math.cos(turn) * h * 0.4, -h * 0.03 + Math.sin(turn) * h * 0.43]);
        feather.rotation.x = turn;
        feather.scale.setScalar(1 - Math.abs(t - 0.45) * 0.45);
      }
    }
    if (who.head === 'spiked') make.cone(top, h * 0.07, h * 0.36, metal, [0, h * 1.3, -h * 0.03]);
    if (who.head === 'horned') for (const way of [-1, 1]) for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const turn = t * 1.25;
      const bit = make.rod(top, h * 0.085 * (1 - t * 0.88), h * 0.1, LINEN, [way * h * (0.4 + Math.sin(turn) * 0.36), h * (0.86 + (1 - Math.cos(turn)) * 0.62), -h * 0.02], h * 0.085 * (1 - Math.min(1, t + 0.125) * 0.88));
      bit.rotation.z = -way * (Math.PI / 2 - turn);
    }
  }
  if (who.head === 'kettle') {
    const pot = new Body([[h * 0.6, h * 1.3, h * 1.42, -h * 0.01], [h * 0.655, h * 1.1, h * 1.22, -h * 0.01], [h * 0.7, h * 0.82, h * 0.96, -h * 0.015], [h * 0.86, h * 0.74, h * 0.87, -h * 0.02], [h * 1.02, h * 0.5, h * 0.6, -h * 0.03], [h * 1.1, h * 0.01, h * 0.01, -h * 0.03]], 2);
    make.body(top, pot, STEEL);
    make.body(top, pot, STEEL, [0, 0, 0], { low: 0, high: 0.05, round: 0.01 });
    make.body(top, pot, main, [0, 0, 0], { low: 0.42, high: 0.55, out: 0.006, round: 0.008 });
  }
  if (who.head === 'hood' || who.head === 'cap' || who.head === 'scarf') {
    const cloth = who.head === 'cap' ? LINEN : main;
    const crown = who.head === 'hood' ? 0.62 : 0.6;
    // A little higher than the head, or the crown shows through the top.
    make.body(top, skull, cloth, [0, h * 0.04, 0], { low: crown, high: 1, out: h * 0.045, round: h * 0.02 });
    // The cloth is open at the very top, so this closes it.
    { const [, y, z] = skull.at(1, 0); make.body(top, new Body([[-h * 0.03, h * 0.16, h * 0.16], [h * 0.008, h * 0.15, h * 0.15], [h * 0.022, h * 0.01, h * 0.01]]), cloth, [0, y + h * 0.04, z]); }
    make.body(top, skull, cloth, [0, 0, 0], { low: crown - 0.01, high: crown + 0.07, out: h * 0.04, round: h * 0.045 });
    if (who.head === 'hood') {
      make.body(top, skull, cloth, [0, 0, 0], { from: 1.02, to: Math.PI * 2 - 1.02, low: 0.04, high: 0.78, out: h * 0.055, round: h * 0.025 });
      // A cowl around the neck, in folds, and a point at the back.
      const cowl = new Body([[-h * 0.38, wide * 0.92, wide * 0.68], [-h * 0.18, wide * 0.76, wide * 0.6, 0.006], [h * 0.02, h * 0.86, h * 0.94, 0.004], [h * 0.13, h * 0.72, h * 0.84]], 2.1, 9, 0.05);
      make.body(top, cowl, cloth);
      const point = make.cone(top, h * 0.2, h * 0.55, cloth, [0, h * 0.68, -h * 0.5]);
      point.rotation.x = -2.35;
    }
    if (who.head === 'scarf') {
      for (const way of [-1, 1]) make.body(top, new Body([[-h * 0.42, h * 0.02, h * 0.02], [-h * 0.3, h * 0.13, h * 0.03], [0, h * 0.07, h * 0.05]]), cloth, [way * h * 0.05, h * 0.62, -h * 0.47]).rotation.z = way * 0.3;
    }
  }
  if (who.mask) make.body(top, skull, who.head === 'scarf' ? main : DARK_LEATHER, [0, 0, 0], { from: -1.5, to: 1.5, low: 0.03, high: 0.42, out: h * 0.035, round: h * 0.035 });

  // What they carry.
  if (who.right === 'sword') {
    make.cut(right, [[-0.027, 0.1], [0.027, 0.1], [0.022, 0.78], [0, 0.88], [-0.022, 0.78]], 0.004, STEEL, [0, 0, 0], false, 0.007);
    make.rod(right, 0.006, 0.52, ['#8d959d', 'plain', 0.6], [0, 0.37, 0.006]).scale.z = 0.5;
    const guard = make.pill(right, 0.016, 0.2, BRASS, [0, 0.088, 0]);
    guard.rotation.z = Math.PI / 2;
    make.rod(right, 0.016, 0.19, DARK_LEATHER, [0, 0, 0]);
    make.ball(right, 0.03, BRASS, [0, -0.11, 0], [1, 1, 0.7]);
  }
  if (who.right === 'axe') {
    // The edge faces the way they're looking, and the axe leans forward, so that a chop lands with the edge and out in front.
    const axe = new Group();
    axe.rotation.set(0.6, 1.45, 0, 'XYZ');
    right.add(axe);
    make.rod(axe, 0.017, 0.86, WOOD, [0, 0.16, 0]);
    make.cut(axe, [[0.03, 0.04], [0.03, 0.04], [-0.06, 0.06], [-0.17, 0.15], [-0.2, 0], [-0.17, -0.17], [-0.07, -0.055], [0.03, -0.04]], 0.008, DARK_IRON, [0, 0.5, 0], true, 0.008);
    make.cut(axe, [[-0.16, 0.14], [-0.16, 0.14], [-0.205, 0.07], [-0.217, 0], [-0.205, -0.08], [-0.16, -0.16], [-0.187, 0]], 0.003, STEEL, [0, 0.5, 0], true, 0.005);
    make.rod(axe, 0.028, 0.1, DARK_IRON, [0, 0.5, 0]);
    for (const y of [-0.12, 0.3, 0.33]) make.rod(axe, 0.021, 0.02, DARK_LEATHER, [0, y, 0]);
  }
  if (who.right === 'spear') {
    make.rod(right, 0.0165, 2, WOOD, [0, -0.06, 0]);
    make.cut(right, [[0, 1.2], [0.045, 1.02], [0.016, 0.94], [-0.016, 0.94], [-0.045, 1.02]], 0.004, STEEL, [0, 0, 0], false, 0.006);
    make.rod(right, 0.022, 0.06, BRASS, [0, 0.92, 0]);
    make.cut(right, [[0, 0.88], [-0.1, 0.87], [-0.21, 0.89], [-0.16, 0.8], [-0.2, 0.7], [-0.1, 0.72], [0, 0.7]], 0.004, main, [0, 0, 0]);
  }
  if (who.right === 'hammer') {
    make.rod(right, 0.016, 0.42, WOOD, [0, 0.1, 0]);
    const headed = make.body(right, new Body([[-0.1, 0.08, 0.08], [-0.05, 0.075, 0.075], [0.04, 0.07, 0.07], [0.12, 0.075, 0.02]], 4), DARK_IRON, [0, 0.31, 0]);
    headed.rotation.z = Math.PI / 2;
  }
  if (who.right === 'torch') {
    make.rod(right, 0.018, 0.42, WOOD, [0, 0.1, 0], 0.026);
    make.rod(right, 0.036, 0.1, DARK_LEATHER, [0, 0.33, 0], 0.042);
    const flame = new Body([[0, 0.05, 0.05], [0.05, 0.12, 0.12], [0.13, 0.085, 0.085, 0.006], [0.25, 0.004, 0.004, -0.012]], 2, 5, 0.12);
    make.body(right, flame, ['#ef8f2b'], [0, 0.35, 0]);
    make.body(right, flame, ['#ffdc7a'], [0, 0.355, 0.028]).scale.setScalar(0.62);
  }
  if (who.left === 'shield') {
    const shield = new Group();
    shield.position.set(0.03, -0.02, 0.085 * thick);
    shield.rotation.set(0, 0.34, 0);
    left.add(shield);
    if (friend) {
      // A kite shield with curved sides.
      const kite = [[0, 0.3], [0, 0.3], [0.13, 0.285], [0.225, 0.235], [0.225, 0.05], [0.16, -0.18], [0, -0.42], [-0.16, -0.18], [-0.225, 0.05], [-0.225, 0.235], [-0.13, 0.285], [0, 0.3]] as const;
      make.cut(shield, sized(kite, 1.07), 0.012, BRASS, [0, 0, 0], true, 0.008);
      make.cut(shield, kite, 0.03, main, [0, 0, 0.004], true, 0.008);
      make.cut(shield, sized(TOWER, 0.18), 0.008, LINEN, [0, 0.04, 0.032], false, 0.004);
      for (const [x, y] of [[-0.18, 0.21], [0.18, 0.21], [-0.14, -0.16], [0.14, -0.16]] as const) make.ball(shield, 0.014, BRASS, [x, y, 0.03]);
    } else {
      const board = make.rod(shield, 0.27, 0.03, WOOD, [0, 0, 0]);
      board.rotation.x = Math.PI / 2;
      make.ring(shield, 0.27, 0.02, DARK_IRON, [0, 0, 0]);
      for (const x of [-0.16, -0.055, 0.055, 0.16]) make.rod(shield, 0.004, 0.5 - Math.abs(x) * 0.9, DARK, [x, 0, 0.016]);
      // Three claw marks, daubed in paint.
      for (const x of [-1, 0, 1]) make.cut(shield, [[x * 0.09 - 0.05, 0.2 - Math.abs(x) * 0.04], [x * 0.09 - 0.05, 0.2 - Math.abs(x) * 0.04], [x * 0.09 + 0.018, 0.02], [x * 0.09 + 0.04, -0.2 + Math.abs(x) * 0.05], [x * 0.09 - 0.025, 0.01]], 0.002, main, [0, 0, 0.017], true, 0.003);
      make.ball(shield, 0.065, DARK_IRON, [0, 0, 0.018], [1, 1, 0.75]);
      for (let i = 0; i < 10; i++) make.ball(shield, 0.011, STEEL, [Math.cos(i * 0.628) * 0.27, Math.sin(i * 0.628) * 0.27, 0.02]);
    }
  }
  if (who.left === 'bow') {
    const bow = new Group();
    bow.rotation.y = -0.5;
    for (const way of [-1, 1]) for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12;
      // A gentle curve that flicks forward at the tips.
      const z = -0.2 * t * t + 0.07 * t ** 6;
      const bit = make.rod(bow, 0.017 - t * 0.008, 0.055, WOOD, [0, way * t * 0.6, z]);
      bit.rotation.x = way * (-0.66 * t + 0.6 * t ** 5);
    }
    make.rod(bow, 0.003, 1.17, LINEN, [0, 0, -0.14]);
    make.rod(bow, 0.021, 0.13, LEATHER, [0, 0, 0]);
    left.add(bow);
  }
  const rear = chest.at(0.6, Math.PI)[2];
  if (who.back === 'quiver') {
    const quiver = new Group();
    quiver.position.set(-0.07, torso * 0.58, rear - 0.07);
    quiver.rotation.z = 0.42;
    make.rod(quiver, 0.05, 0.46, LEATHER, [0, 0, 0], 0.066);
    for (const y of [-0.17, 0.2]) make.rod(quiver, 0.07, 0.03, y > 0 ? main : DARK_LEATHER, [0, y, 0]);
    for (const [x, z] of [[-0.03, 0.01], [0.03, 0.015], [0, -0.03], [0.008, 0.035]] as const) {
      make.rod(quiver, 0.006, 0.3, WOOD, [x, 0.3, z]);
      for (const turn of [0, Math.PI / 2]) make.cut(quiver, [[0, 0.04], [0.022, 0.02], [0.022, -0.05], [-0.022, -0.05], [-0.022, 0.02]], 0.001, LINEN, [x, 0.41, z], false, 0.002).rotation.y = turn;
    }
    trunk.add(quiver);
  }
  if (who.back === 'ladder') {
    const ladder = new Group();
    ladder.position.set(0, torso * 0.55, rear - 0.07);
    ladder.rotation.z = -0.26;
    for (const x of [-0.15, 0.15]) make.rod(ladder, 0.022, 1.95, WOOD, [x, 0.22, 0]);
    for (let i = 0; i < 8; i++) {
      make.rod(ladder, 0.015, 0.34, WOOD, [0, -0.62 + i * 0.24, 0.005]).rotation.z = Math.PI / 2;
      for (const x of [-0.15, 0.15]) make.ball(ladder, 0.03, LINEN, [x, -0.62 + i * 0.24, 0], [1, 0.7, 1]);
    }
    trunk.add(ladder);
  }
  if (who.back === 'tnt') {
    // The same red crate, dark bands and pale diamond as TNT in the game.
    const crate = new Group();
    crate.position.set(0, torso * 0.56, rear - 0.2);
    const box = (w: number, t: number, d: number, paint: Paint, y: number) => make.cut(crate, [[-w / 2, -t / 2], [w / 2, -t / 2], [w / 2, t / 2], [-w / 2, t / 2]], d, paint, [0, y, 0]);
    box(0.42, 0.42, 0.33, ['#a93129', 'wood'], 0);
    for (const y of [-0.16, 0.16]) box(0.435, 0.06, 0.345, DARK_IRON, y);
    for (const way of [-1, 1]) make.cut(crate, [[0, 0.1], [0.1, 0], [0, -0.1], [-0.1, 0]], 0.004, LINEN, [way * 0.22, 0, 0], false, 0.002).rotation.y = Math.PI / 2;
    make.rod(crate, 0.01, 0.16, LINEN, [0.03, 0.28, 0]).rotation.z = -0.4;
    for (const way of [-1, 1]) make.body(trunk, chest, DARK_LEATHER, [0, 0, 0], { from: way * 0.62 - 0.1, to: way * 0.62 + 0.1, low: 0.3, high: 0.95, out: 0.013, round: 0.008 });
    trunk.add(crate);
  }
  if (ramming) {
    all.updateMatrixWorld(true);
    const middle = right.getWorldPosition(new Vector3()).add(left.getWorldPosition(new Vector3())).multiplyScalar(0.5);
    const ram = new Group();
    ram.position.copy(middle).add(new Vector3(0, 0.05, 0.05));
    ram.rotation.set(0, 0.12, Math.PI / 2 + 0.06);
    make.rod(ram, 0.095, 1.35, WOOD, [0, -0.02, 0], 0.11);
    for (const y of [-0.55, -0.05, 0.42]) make.rod(ram, 0.112, 0.05, DARK_IRON, [0, y, 0], 0.116);
    make.body(ram, new Body([[0.6, 0.27, 0.27], [0.7, 0.28, 0.28], [0.82, 0.18, 0.18], [0.93, 0.03, 0.03]], 2.4), DARK_IRON);
    all.add(ram);
  }
  return all;
}

/** The people to choose from. */
export const PEOPLE = {
  player: { side: 'friend', body: 'surcoat', head: 'plume', beard: 'moustache', cape: true, right: 'sword', left: 'shield' },
  archer: { side: 'friend', body: 'quilt', head: 'hood', hair: '#94542a', skin: '#cf9670', soft: true, braids: true, left: 'bow', back: 'quiver', tall: 0.92, broad: 0.86 },
  guard: { side: 'friend', body: 'mail', head: 'kettle', hair: '#241a15', skin: '#7d4e35', beard: 'full', right: 'spear', tall: 1.07, broad: 1.02 },
  mason: { side: 'friend', body: 'apron', head: 'cap', hair: '#b08a52', beard: 'full', right: 'hammer', tall: 0.84, broad: 1.22 },
  raider: { side: 'raider', body: 'surcoat', head: 'spiked', beard: 'full', fur: true, right: 'axe', left: 'shield', broad: 1.1 },
  ramCrew: { side: 'raider', body: 'leather', head: 'bald', skin: '#cc9370', hair: '#33221a', beard: 'full', right: 'ram', tall: 1.1, broad: 1.34 },
  sapper: { side: 'raider', body: 'quilt', head: 'scarf', skin: '#c28a65', mask: true, right: 'torch', back: 'tnt', tall: 0.82, broad: 0.94 },
  climber: { side: 'raider', body: 'leather', head: 'hood', skin: '#96654a', hair: '#1f1612', soft: true, mask: true, back: 'ladder', right: 'axe', tall: 1.06, broad: 0.84 },
  raiderArcher: { side: 'raider', body: 'quilt', head: 'hood', mask: true, left: 'bow', back: 'quiver', tall: 0.95, broad: 0.95 },
  chief: { side: 'raider', body: 'mail', head: 'horned', hair: '#843c1f', beard: 'full', fur: true, cape: true, right: 'axe', left: 'shield', tall: 1.15, broad: 1.24 },
} satisfies Record<string, Person>;

/** The plain raiders, by what they wear. Each has a different outline as well, so that players can tell them apart from a distance. */
export const RAIDERS: Record<(typeof DRESSED)[number], Person> = {
  leather: { side: 'raider', body: 'leather', head: 'bald', skin: '#cc9370', hair: '#33221a', beard: 'full', right: 'axe', tall: 1.02, broad: 1.04 },
  padding: { side: 'raider', body: 'quilt', head: 'scarf', skin: '#c28a65', mask: true, right: 'axe', tall: 0.96, broad: 1.12 },
  mail: { side: 'raider', body: 'mail', head: 'spiked', beard: 'full', fur: true, right: 'axe', left: 'shield', broad: 1.1 },
};
