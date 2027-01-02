// What the clans are made of: the game's own people with new colours, poses and gear, and two beasts of our own.
import { CatmullRomCurve3, Color, Group, type Mesh, MeshStandardMaterial, Quaternion, TubeGeometry, Vector3 } from 'three';
import { type Person, person } from '../../src/render/people/figures';
import { Body, Maker, type Paint, STYLES } from '../../src/render/people/parts';

export const make = new Maker(STYLES.stout);
export const IRON: Paint = ['#5b5a5d', 'plain', 0.55];
export const STEEL: Paint = ['#b9c0c7', 'plain', 0.6];
export const BRASS: Paint = ['#cf9a3e', 'plain', 0.55];
export const WOOD: Paint = ['#96683a', 'wood'];
export const DARK_WOOD: Paint = ['#6b4526', 'wood'];
export const BONE: Paint = ['#e4d8ba'];
export const ROPE: Paint = ['#c9ae7c', 'cloth'];
export const LINEN: Paint = ['#e6d9bb', 'cloth'];
export const LEATHER: Paint = ['#46311f', 'cloth'];
export const TNT: Paint = ['#a93129', 'wood'];

export type Clan = 'hill' | 'sea' | 'forest';
/** Each clan's own colours: its banner, then sleeves and legs, leather, padding, fur and metal. The hill clan keeps today's raiders' colours. */
export const COLOURS: Record<Clan, { banner: string; swap: Record<string, string> }> = {
  hill: { banner: '#983a29', swap: {} },
  sea: { banner: '#e0a52c', swap: { '983a29': '#e0a52c', '51443b': '#2c5d58', '4d443d': '#27504c', '6d5745': '#3f7a70', '6b4429': '#356b63', '835636': '#4a8a7d', '8a7059': '#d8cba9', '5b5a5d': '#8b7b4e', '46311f': '#3a3a30' } },
  forest: { banner: '#5f8a2e', swap: { '983a29': '#5f8a2e', '51443b': '#5d4a2c', '4d443d': '#4b3c26', '6d5745': '#7c6a35', '6b4429': '#6a4a26', '835636': '#82602f', '8a7059': '#6f7d3c', '5b5a5d': '#8d7a5c' } },
};

const DULL = new MeshStandardMaterial({ color: '#77736f' });
const clones = new Map<string, MeshStandardMaterial>();
/** Gives the game's raiders another clan's colours. */
function dress(who: Group, clan: Clan): void {
  who.traverse((one) => {
    const mesh = one as Mesh<never, MeshStandardMaterial>;
    if (!mesh.isMesh) return;
    const now = mesh.material.color.getHexString();
    const next = COLOURS[clan].swap[now];
    if (!next) return;
    const key = `${mesh.material.uuid}${next}`;
    let found = clones.get(key);
    if (!found) { found = mesh.material.clone(); found.color = new Color(next); clones.set(key, found); }
    mesh.material = found;
  });
}

export type At = readonly [number, number, number];
export const v = (p: At | Vector3) => (p instanceof Vector3 ? p.clone() : new Vector3(...p));

/** A straight round piece from one place to another. */
export function bar(to: Group, a: At | Vector3, b: At | Vector3, r: number, paint: Paint, end = r): Mesh {
  const [from, till] = [v(a), v(b)];
  const way = till.clone().sub(from);
  const piece = make.rod(to, r, way.length(), paint, [0, 0, 0], end);
  piece.position.copy(from).addScaledVector(way, 0.5);
  piece.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way.normalize());
  return piece;
}
/** A bent round piece through several places: rope, horns and branches. */
export function bend(to: Group, points: readonly (At | Vector3)[], r: number, paint: Paint, pieces = points.length * 8): Mesh {
  return make.add(to, new TubeGeometry(new CatmullRomCurve3(points.map(v)), pieces, r, 8), paint);
}
/** A box, from its middle. */
export function box(to: Group, w: number, h: number, d: number, paint: Paint, [x, y, z]: At = [0, 0, 0]): Mesh {
  return make.cut(to, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, paint, [x, y, z], false, 0.01);
}
export function group(to: Group, [x, y, z]: At = [0, 0, 0], [a, b, c]: At = [0, 0, 0]): Group {
  const made = new Group();
  made.position.set(x, y, z);
  made.rotation.set(a, b, c);
  to.add(made);
  return made;
}

export interface Arm { lift?: number; bend?: number; out?: number }
export interface Made {
  all: Group; trunk: Group; head: Group; right: Group; left: Group;
  /** Where something is, measured from the person's feet. */
  place: (thing: Group, at?: At) => Vector3;
}
/** One of the game's people in a clan's colours. Hands can close on nothing, ready for something new, and arms can be moved. */
export function raider(clan: Clan, who: Omit<Person, 'side'>, arms: { right?: Arm; left?: Arm; fistRight?: boolean; fistLeft?: boolean } = {}): Made {
  const all = person(STYLES.stout, { ...who, side: 'raider', right: who.right ?? (arms.fistRight ? 'hammer' : undefined), left: who.left ?? (arms.fistLeft ? 'bow' : undefined) });
  const hand = (name: string, { lift, bend: crook, out }: Arm = {}, empty = false): Group => {
    const upper = all.getObjectByName(name)!;
    const lower = upper.children.find((c) => c.type === 'Group')!;
    const grip = lower.children.filter((c) => c.type === 'Group').at(-1) as Group;
    // The hand itself is the first seven pieces.
    if (empty) grip.children.splice(7);
    if (lift !== undefined) upper.rotation.x = -lift;
    if (crook !== undefined) lower.rotation.x = -crook;
    if (out !== undefined) upper.rotation.z = (name.startsWith('right') ? -1 : 1) * out;
    // Whatever they hold stays upright, however the arm is turned.
    if (lift !== undefined || crook !== undefined) grip.quaternion.setFromEuler(upper.rotation).multiply(new Quaternion().setFromEuler(lower.rotation)).invert();
    return grip;
  };
  const right = hand('right arm', arms.right, arms.fistRight && !who.right);
  const left = hand('left arm', arms.left, arms.fistLeft && !who.left);
  dress(all, clan);
  // Helmets are darker than our side's.
  all.getObjectByName('head')!.traverse((one) => { const mesh = one as Mesh<never, MeshStandardMaterial>; if (mesh.isMesh && mesh.material.color.getHexString() === 'b9c0c7') mesh.material = DULL; });
  const place = (thing: Group, at: At = [0, 0, 0]) => { all.updateMatrixWorld(true); return all.worldToLocal(thing.localToWorld(v(at))); };
  return { all, trunk: all.getObjectByName('right arm')!.parent as Group, head: all.getObjectByName('head') as Group, right, left, place };
}
/** Bends a person's legs to sit astride something. */
export function astride({ all }: Made, apart = 0.62): void {
  for (const [name, way] of [['right leg', -1], ['left leg', 1]] as const) {
    const thigh = all.getObjectByName(name)!;
    thigh.rotation.set(-1.15, way * 0.5, way * apart);
    thigh.children.find((c) => c.type === 'Group')!.rotation.x = 1.25;
  }
}

/** A long body lying along z, from its back end to its front. Each slice is how far forward, width, height, and how far down it sits. */
function lying(to: Group, slices: readonly (readonly [number, number, number, number?])[], paint: Paint, square = 2.3, folds = 0, foldSize = 0): Mesh {
  const shape = make.body(to, new Body(slices, square, folds, foldSize), paint);
  shape.rotation.x = Math.PI / 2;
  return shape;
}
/** Shaggy tufts hanging along a side. */
function shag(to: Group, count: number, at: (t: number, way: number) => At, size: number, paint: Paint): void {
  for (const way of [-1, 1]) for (let i = 0; i < count; i++) {
    const [x, y, z] = at(i / (count - 1), way);
    const tuft = make.cone(to, size * 0.36, size * (1 + ((i * 7) % 3) * 0.18), paint, [x, y, z], 6);
    tuft.rotation.set(Math.PI + 0.12 * Math.sin(i * 2.1), 0, way * 0.12);
  }
}

export const PELT: Paint = ['#a9814f', 'fur'];
const PALE_PELT: Paint = ['#e0cda4', 'fur'];
const DARK_PELT: Paint = ['#5a4630', 'fur'];
const MOSS: Paint = ['#6f8a35', 'fur'];
const HOOF: Paint = ['#33281f'];

export interface Hop { all: Group; seat: Vector3; head: Group }
/**
 * A hopstag: the back legs and ears of a hare, and the antlers of a stag. `leap` is mid-bound, and `antlers` is how wide they spread.
 */
export function hopstag({ leap = false, antlers = 0.5, tines = 3, size = 1, pelt = PELT }: { leap?: boolean; antlers?: number; tines?: number; size?: number; pelt?: Paint } = {}): Hop {
  const all = new Group();
  const beast = group(all, [0, leap ? 1.15 : 0, 0], [leap ? -0.32 : 0, 0, 0]);
  const trunk = group(beast, [0, 0.98, 0], [leap ? 0 : -0.1, 0, 0]);
  lying(trunk, [[-0.78, 0.1, 0.1, 0.02], [-0.7, 0.46, 0.5, 0.02], [-0.45, 0.66, 0.72, 0], [-0.1, 0.56, 0.6, 0.02], [0.22, 0.54, 0.6, 0.02], [0.48, 0.5, 0.6, -0.02], [0.68, 0.34, 0.44, -0.08], [0.76, 0.08, 0.1, -0.1]], pelt);
  // Pale underneath, and a round tail.
  lying(trunk, [[-0.5, 0.3, 0.3, 0.2], [-0.1, 0.4, 0.34, 0.16], [0.3, 0.4, 0.36, 0.15], [0.56, 0.3, 0.34, 0.1]], PALE_PELT);
  make.ball(trunk, 0.17, PALE_PELT, [0, 0.16, -0.8]);
  for (const way of [-1, 1]) {
    // Back legs: a big thigh, a shin that folds back and a long foot.
    const hip = group(trunk, [way * 0.3, -0.02, -0.42], [leap ? 0.95 : 0.1, 0, 0]);
    make.ball(hip, 0.31, pelt, [0, -0.06, 0.02], [0.62, 1.12, 1.15]);
    bar(hip, [way * 0.02, -0.2, 0.2], [way * 0.04, -0.5, -0.2], 0.115, pelt, 0.07);
    bar(hip, [way * 0.04, -0.5, -0.2], leap ? [way * 0.04, -0.98, -0.16] : [way * 0.04, -0.84, 0.1], 0.07, pelt, 0.06);
    const foot = group(hip, leap ? [way * 0.04, -1.1, -0.12] : [way * 0.04, -0.84, 0.18], [leap ? 1.25 : 0, 0, 0]);
    make.ball(foot, 0.2, DARK_PELT, [0, 0, 0], [0.5, 0.38, 1.15]);
    // Front legs: thin and straight, with hooves.
    const shoulder = group(trunk, [way * 0.19, -0.1, 0.46], [leap ? -1.0 : 0.1, 0, 0]);
    make.ball(shoulder, 0.19, pelt, [0, 0, 0], [0.6, 1.2, 0.9]);
    bar(shoulder, [0, -0.1, 0], [0, -0.48, 0.03], 0.085, pelt, 0.055);
    const knee = group(shoulder, [0, -0.48, 0.03], [leap ? 1.3 : 0, 0, 0]);
    bar(knee, [0, 0, 0], [0, -0.34, 0], 0.055, DARK_PELT, 0.045);
    bar(knee, [0, -0.33, 0], [0, -0.44, 0.02], 0.055, HOOF, 0.075);
  }
  // Neck, with a pale ruff, and a long soft face.
  bend(trunk, [[0, 0.05, 0.5], [0, 0.3, 0.68], [0, 0.56, 0.76]], 0.17, pelt);
  for (let i = 0; i < 9; i++) make.cone(trunk, 0.07, 0.28, PALE_PELT, [Math.sin((i - 4) * 0.35) * 0.19, 0.16 - Math.abs(i - 4) * 0.01, 0.62 + Math.cos((i - 4) * 0.35) * 0.13], 6).rotation.x = Math.PI - 0.25;
  const head = group(trunk, [0, 0.66, 0.8], [leap ? 0.3 : 0.12, 0, 0]);
  lying(head, [[-0.22, 0.1, 0.1, -0.02], [-0.16, 0.3, 0.32, -0.02], [0.02, 0.33, 0.35, 0], [0.2, 0.24, 0.25, 0.04], [0.34, 0.19, 0.18, 0.06], [0.42, 0.06, 0.06, 0.06]], pelt);
  make.ball(head, 0.05, HOOF, [0, -0.02, 0.41], [1.25, 0.8, 0.8]);
  for (const way of [-1, 1]) {
    make.ball(head, 0.045, ['#1d1611'], [way * 0.145, 0.05, 0.1], [0.6, 1, 1]);
    make.ball(head, 0.013, ['#ffffff'], [way * 0.17, 0.068, 0.115]);
    // Long ears, laid back in a leap.
    const ear = group(head, [way * 0.12, 0.14, -0.1], [leap ? -1.25 : -0.45, 0, -way * (leap ? 0.3 : 0.55)]);
    make.ball(ear, 0.26, pelt, [0, 0.3, 0], [0.42, 1.35, 0.24]);
    make.ball(ear, 0.21, ['#d8a98a'], [0, 0.3, 0.026], [0.36, 1.3, 0.2]);
    antler(head, [way * 0.07, 0.15, 0], way, antlers, tines);
  }
  // Saddle cloth and girth.
  make.body(trunk, new Body([[-0.3, 0.62, 0.68, 0.01], [-0.1, 0.6, 0.66, 0.01], [0.12, 0.58, 0.64, 0.01]], 2.3), [COLOURS.forest.banner, 'cloth'], [0, 0, 0], { from: Math.PI / 2 + 0.25, to: Math.PI * 1.5 - 0.25, out: 0.012, round: 0.02 }).rotation.x = Math.PI / 2;
  all.scale.setScalar(size);
  all.updateMatrixWorld(true);
  return { all, head, seat: trunk.localToWorld(new Vector3(0, 0.33, -0.1)) };
}
/** One antler, curving out and up, with points along it. */
export function antler(to: Group, [x, y, z]: At, way: number, wide: number, tines: number, paint: Paint = BONE, thick = 0.032): void {
  const stem = new CatmullRomCurve3([v([x, y, z]), v([x + way * wide * 0.45, y + wide * 0.32, z - wide * 0.1]), v([x + way * wide * 0.86, y + wide * 0.72, z - wide * 0.06]), v([x + way * wide * 0.92, y + wide * 1.25, z + wide * 0.08])]);
  make.add(to, new TubeGeometry(stem, 24, thick * (0.8 + wide * 0.45), 8), paint);
  for (let i = 0; i < tines; i++) {
    const from = stem.getPoint(0.25 + (i / Math.max(1, tines - 1)) * 0.6);
    const long = wide * (0.5 - i * 0.05);
    bar(to, from, from.clone().add(v([way * long * (0.15 - i * 0.18), long, long * 0.28])), thick * (0.75 + wide * 0.35), paint, 0.006);
  }
  make.ball(to, thick * (0.8 + wide * 0.45), paint, stem.getPoint(1).toArray());
}

export interface Anvil { all: Group; back: Vector3; trunk: Group }
/** An anvilhead: a shaggy, humped beast with a flat slab of bone across its forehead. `rear` lifts it onto its back legs. */
export function anvilhead({ size = 1, rear = 0, old = false }: { size?: number; rear?: number; old?: boolean } = {}): Anvil {
  const all = new Group();
  const pelt: Paint = [old ? '#6e6355' : '#7b5c3c', 'fur'];
  // It turns about its back feet when it rears.
  const beast = group(all, [0, 0, -0.85], [-rear, 0, 0]);
  const trunk = group(beast, [0, 1.05, 0.85]);
  lying(trunk, [[-1.2, 0.2, 0.2, 0.05], [-1.1, 0.8, 0.85, 0.05], [-0.75, 1.1, 1.15, 0], [-0.2, 1.16, 1.25, -0.08], [0.25, 1.24, 1.5, -0.2], [0.65, 1.12, 1.35, -0.14], [0.95, 0.8, 0.95, 0], [1.1, 0.4, 0.5, 0.05]], pelt, 2.4);
  // The hump, a mane down the middle and skirts of hair.
  make.ball(trunk, 0.52, pelt, [0, 0.62, 0.32], [0.9, 0.78, 1.15]);
  for (let i = 0; i < 15; i++) make.cone(trunk, 0.13, 0.36, old ? MOSS : DARK_PELT, [((i % 3) - 1) * 0.12, 0.98 - Math.abs(i - 9) ** 1.5 * 0.022, -0.85 + i * 0.12], 6).rotation.x = -0.7;
  shag(trunk, 13, (t, way) => [way * (0.5 + Math.sin(t * Math.PI) * 0.06), -0.38, -0.95 + t * 1.75], old ? 0.62 : 0.42, pelt);
  if (old) shag(trunk, 9, (t, way) => [way * 0.56, 0.1 + Math.sin(t * 3) * 0.06, -0.8 + t * 1.5], 0.5, MOSS);
  for (const way of [-1, 1]) {
    for (const [z, front] of [[-0.72, false], [0.62, true]] as const) {
      const leg = group(trunk, [way * 0.36, -0.3, z], [front && rear ? -0.5 : 0, 0, 0]);
      bar(leg, [0, 0.1, 0], [0, -0.38, 0.02], 0.27, pelt, 0.19);
      const shin = group(leg, [0, -0.38, 0.02], [front && rear ? 1.0 : 0, 0, 0]);
      bar(shin, [0, 0.03, 0], [0, -0.26, 0], 0.19, DARK_PELT, 0.19);
      bar(shin, [0, -0.24, 0], [0, -0.37, 0.01], 0.2, HOOF, 0.24);
    }
  }
  bend(trunk, [[0, 0.1, -1.15], [0, 0.05, -1.35], [0.04, -0.25, -1.45]], 0.05, pelt);
  make.ball(trunk, 0.11, DARK_PELT, [0.04, -0.32, -1.46], [0.8, 1.4, 0.8]);
  // The head hangs low. Its anvil is wider than the head, with a blunt horn at each side.
  const head = group(trunk, [0, 0.02, 1.16], [rear ? 0.35 : 0.1, 0, 0]);
  lying(head, [[-0.3, 0.5, 0.6, 0], [0, 0.68, 0.78, 0.02], [0.28, 0.6, 0.66, 0.1], [0.5, 0.44, 0.42, 0.2], [0.6, 0.14, 0.12, 0.22]], pelt);
  const bone: Paint = [old ? '#c9bd9c' : '#e0d3b2'];
  const slab = make.cut(head, [[-0.62, 0.2], [-0.56, 0.34], [-0.3, 0.3], [0, 0.34], [0.3, 0.3], [0.56, 0.34], [0.62, 0.2], [0.4, 0.02], [0.3, -0.24], [0, -0.3], [-0.3, -0.24], [-0.4, 0.02]], 0.2, bone, [0, 0.2, 0.36], false, 0.05);
  slab.rotation.x = -0.32;
  for (const y of [-0.08, 0.1]) make.cut(head, [[-0.24, 0], [0.24, 0], [0.2, 0.035], [-0.2, 0.035]], 0.02, ['#a3946f'], [0, 0.17 + y, 0.5 - y * 0.3], false, 0.004).rotation.x = -0.32;
  for (const way of [-1, 1]) {
    bend(head, [[way * 0.52, 0.42, 0.34], [way * 0.78, 0.44, 0.4], [way * 0.92, 0.6, 0.52], [way * 0.92, old ? 0.86 : 0.74, 0.6]], old ? 0.085 : 0.07, bone);
    make.cone(head, old ? 0.085 : 0.07, 0.3, bone, [way * 0.92, old ? 1.0 : 0.88, 0.62], 10).rotation.x = 0.25;
    make.ball(head, 0.05, ['#1d1611'], [way * 0.325, 0.0, 0.34]);
    make.ball(head, 0.014, ['#ffffff'], [way * 0.36, 0.02, 0.365]);
    if (old) bend(head, [[way * 0.2, -0.28, 0.46], [way * 0.28, -0.34, 0.72], [way * 0.27, -0.16, 0.88]], 0.05, BONE);
    if (old) make.ball(head, 0.05, BONE, [way * 0.27, -0.16, 0.88]);
    make.ball(head, 0.14, pelt, [way * 0.42, 0.06, -0.02], [1.2, 0.55, 0.4]).rotation.z = -way * 0.5;
  }
  make.ball(head, 0.17, ['#4b382b'], [0, -0.22, 0.55], [1.2, 0.75, 0.6]);
  for (let i = 0; i < 5; i++) make.cone(head, 0.07, 0.34, old ? MOSS : DARK_PELT, [(i - 2) * 0.1, -0.44, 0.2 + (i % 2) * 0.06], 6).rotation.x = Math.PI;
  all.scale.setScalar(size);
  all.updateMatrixWorld(true);
  return { all, trunk, back: trunk.localToWorld(new Vector3(0, 0.66, -0.35)) };
}
