import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, type Scene, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Ballista, type Ballistas, PIVOT } from '../players/ballista';
import { arrowShape } from './pieces';
import { fadeIntoSky } from './sky';

const [WOOD, DARK, PALE, METAL, STRING, STEEL, FLIGHT] = ['#7d5230', '#543420', '#a06f44', '#5f5d60', '#d9cba6', '#c9d0d6', '#e9e2d2'];

/** One piece of a model, in one colour. Everything in a part is joined into one shape, so a wall of ballistas stays quick to draw. */
function piece(shape: BufferGeometry, colour: string, x = 0, y = 0, z = 0): BufferGeometry {
  const flat = (shape.index ? shape.toNonIndexed() : shape).translate(x, y, z);
  const { r, g, b } = new Color(colour);
  flat.setAttribute('color', new Float32BufferAttribute(Array.from({ length: flat.getAttribute('position').count }, () => [r, g, b]).flat(), 3));
  return flat;
}
const join = (...pieces: BufferGeometry[]) => mergeGeometries(pieces)!;
const box = (wide: number, high: number, long: number) => new BoxGeometry(wide, high, long);

/** Half the width of the stock at the front, where the arms join it, and how long each arm is. */
const [SIDE, ARM] = [0.13, 0.78];
const FRONT = -0.62;
/** How far the arms sweep back when it has just shot, and when it's fully drawn, in radians. */
const [LOOSE, DRAWN] = [0.28, 0.82];

/** The feet and post. The foot of the block is at 0. */
const BASE = () => join(
  ...[0, Math.PI / 2].map((turn) => piece(box(0.96, 0.13, 0.2).rotateY(turn), WOOD!, 0, 0.065)),
  // Four braces from the feet up to the post.
  ...[0, 1, 2, 3].map((i) => piece(box(0.1, 0.6, 0.11).rotateZ(0.62).translate(0.27, 0.34, 0).rotateY((i * Math.PI) / 2), DARK!)),
  piece(box(0.26, 1, 0.26), WOOD!, 0, 0.5), piece(box(0.31, 0.07, 0.31), METAL!, 0, 0.9), piece(box(0.31, 0.06, 0.31), METAL!, 0, 0.18),
  piece(new CylinderGeometry(0.24, 0.24, 0.09, 10), DARK!, 0, 1.04),
);
/** What tips up and down. The pivot is at 0, and it points along -z. */
const STOCK = () => join(
  piece(box(0.2, 0.15, 1.75), WOOD!, 0, -0.05, 0.14), piece(box(0.05, 0.05, 1.6), DARK!, -0.065, 0.045, 0.1), piece(box(0.05, 0.05, 1.6), DARK!, 0.065, 0.045, 0.1),
  // The frame the arms turn in, with iron bands.
  piece(box(0.46, 0.27, 0.16), PALE!, 0, 0, FRONT), piece(box(0.5, 0.05, 0.19), METAL!, 0, 0.13, FRONT), piece(box(0.5, 0.05, 0.19), METAL!, 0, -0.13, FRONT),
  // A winch at the back, and two handles to turn it by.
  piece(new CylinderGeometry(0.055, 0.055, 0.42, 8).rotateZ(Math.PI / 2), METAL!, 0, -0.02, 0.8),
  ...[-1, 1].flatMap((side) => [piece(box(0.035, 0.28, 0.05).rotateX(side * 0.5), DARK!, side * 0.22, -0.02, 0.8), piece(box(0.05, 0.05, 0.34).rotateX(0.35), PALE!, side * 0.13, -0.15, 1.02)]),
  piece(box(0.24, 0.16, 0.24), DARK!, 0, -0.17, 0),
);
/** One arm, reaching out to the right from where it turns. */
const LIMB = () => join(piece(box(ARM * 0.6, 0.11, 0.1), WOOD!, ARM * 0.28), piece(box(ARM * 0.45, 0.085, 0.075), PALE!, ARM * 0.76), piece(box(0.05, 0.12, 0.11), METAL!, ARM * 0.57), piece(box(0.04, 0.1, 0.1), METAL!, ARM * 0.97));
const BOLT = () => {
  const { shaft, head, feathers } = arrowShape();
  return join(piece(shaft, PALE!), piece(head, STEEL!), piece(feathers, FLIGHT!)).scale(1.9, 1.9, 1.9);
};
/** How long the bolt is, from its tip to the string. */
const LONG = 1.31;

/** Draws every ballista. They turn by themselves, so they aren't part of the land. */
export function createBallistaView(scene: Scene, ballistas: Ballistas, brightAt: (x: number, y: number, z: number) => number, haze: { far: number }) {
  const shapes = { base: BASE(), stock: STOCK(), limb: LIMB(), bolt: BOLT(), string: piece(new CylinderGeometry(0.009, 0.009, 1, 4).rotateX(Math.PI / 2), STRING!) };
  const make = () => {
    const material = fadeIntoSky(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    const add = (to: Group, shape: BufferGeometry) => {
      const mesh = new Mesh(shape, material);
      mesh.castShadow = mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    const [all, head, left, right] = [new Group(), new Group(), new Group(), new Group()];
    head.rotation.order = 'YXZ';
    head.position.y = PIVOT;
    add(all, shapes.base);
    add(head, shapes.stock);
    left.position.set(-SIDE, 0, FRONT);
    right.position.set(SIDE, 0, FRONT);
    left.scale.x = -1;
    add(left, shapes.limb);
    add(right, shapes.limb);
    const bolt = add(head, shapes.bolt);
    const strings = [add(head, shapes.string), add(head, shapes.string)];
    head.add(left, right);
    all.add(head);
    scene.add(all);
    return { all, head, left, right, bolt, strings, material };
  };
  const models = new Map<Ballista, ReturnType<typeof make>>();
  const nock = new Vector3();

  return {
    /** `yaw` and `pitch` are where the player is looking, for the one they're using. */
    draw(eye: Vector3, yaw: number, pitch: number): void {
      const all = ballistas.all;
      for (const [one, { all: model, material }] of models) if (!all.includes(one)) {
        scene.remove(model);
        material.dispose();
        models.delete(one);
      }
      for (const one of all) {
        let model = models.get(one);
        if (!model) models.set(one, (model = make()));
        // Too far to see, where the land may not be in memory.
        model.all.visible = Math.hypot(one.x - eye.x, one.z - eye.z) < haze.far;
        if (!model.all.visible) continue;
        const { head, left, right, bolt, strings, material } = model;
        model.all.position.set(one.x + 0.5, one.y, one.z + 0.5);
        const held = one === ballistas.manned;
        // It jumps back a little as it shoots.
        const kick = Math.exp(-one.wound * 18) * 0.05;
        head.rotation.set(held ? Math.max(-0.95, Math.min(0.85, pitch)) : one.pitch, held ? yaw : one.yaw, 0);
        head.position.set(Math.sin(head.rotation.y) * kick, PIVOT, Math.cos(head.rotation.y) * kick);
        const bend = LOOSE + (DRAWN - LOOSE) * one.wound;
        right.rotation.y = -bend;
        left.rotation.y = bend;
        const [tipX, tipZ] = [SIDE + Math.cos(bend) * ARM, FRONT + Math.sin(bend) * ARM];
        // Almost straight across after a shot, and a deep V once it's drawn.
        nock.set(0, 0.075, tipZ + 0.02 + one.wound * 0.52);
        strings.forEach((string, i) => {
          const side = i ? 1 : -1;
          string.position.set((side * tipX) / 2, 0.04, (tipZ + nock.z) / 2);
          string.scale.z = Math.hypot(tipX, nock.z - tipZ);
          string.rotation.y = Math.atan2(side * tipX, tipZ - nock.z);
        });
        bolt.visible = one.wound > 0.2;
        bolt.position.set(0, nock.y, nock.z - LONG);
        material.color.setScalar(brightAt(one.x, one.y + 1, one.z));
      }
    },
  };
}
