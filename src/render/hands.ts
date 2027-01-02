import tuning from '../data/tuning.json';
import { BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, Matrix4, Mesh, MeshLambertMaterial, Quaternion, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MAUL_LANDS, type Weapon } from '../players/fight';
import type { TOOLS } from '../players/build';
import { FORE_GRIP, GRIP_WAY, makeCrossbow } from './crossbow';
import { USUAL_VIEW } from '../players/view';
import { ARROW, arrowShape, CUFF, FEATHER, GLOVE, GROOVE, IRON, LEATHER, part, ROPE, SLEEVE, STEEL, WOOD } from './pieces';
import { AXE, AXE_REST, createSwings, HAMMER, HAMMER_REST, MAUL, MAUL_REST, type Pose, REST, SPEAR, SPEAR_REST, SWORD } from './swings';

const ease = (v: number) => v * v * (3 - 2 * v);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const UP = new Vector3(0, 1, 0);
const clampTo = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));
/** How far a wrist can lean towards the thumb and towards the little finger without looking broken, in radians. */
const [TO_THUMB, TO_LITTLE] = [0.35, 0.7];

/** A rounded rod between two points. */
function rod(from: Vector3, to: Vector3, thick: number, material: MeshLambertMaterial): Mesh {
  const way = new Vector3().subVectors(to, from);
  const mesh = part(new CapsuleGeometry(thick, way.length(), 3, 7), material);
  mesh.position.addVectors(from, to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, way.normalize());
  return mesh;
}

/** The middle of the wrist, seen from the middle of the fist. */
const WRIST = new Vector3(0.056, 0, 0.126);
const WRIST_TURN = Math.atan2(WRIST.x, WRIST.z);

/** A gloved right hand closed around something upright: a palm, four fingers that bend at each joint, and a thumb over them. */
function makeFist(): Group {
  const fist = new Group();
  // Each finger starts at the knuckle, goes around the far side and comes back to the near side.
  [[0.066, 0.0215, 0.97], [0.022, 0.0225, 1], [-0.022, 0.0215, 0.98], [-0.063, 0.019, 0.9]].forEach(([y, thick, long]) => {
    const joints = [[0.058, -0.042], [-0.022 * long!, -0.058], [-0.055 * long!, -0.006], [-0.026, 0.041 * long!]].map(([x, z]) => new Vector3(x, y, z));
    joints.slice(1).forEach((joint, i) => fist.add(rod(joints[i]!, joint, thick! * (1 - i * 0.05), GLOVE)));
    fist.add(part(new SphereGeometry(thick! * 1.2, 7, 5), GLOVE, 0.06, y, -0.042));
  });
  const thumb = [[0.052, 0.03, 0.066], [0.022, 0.078, 0.068], [-0.034, 0.074, 0.064]].map(([x, y, z]) => new Vector3(x, y, z));
  fist.add(rod(thumb[0]!, thumb[1]!, 0.028, GLOVE), rod(thumb[1]!, thumb[2]!, 0.023, GLOVE));
  fist.add(part(new RoundedBoxGeometry(0.05, 0.168, 0.13, 2, 0.02), GLOVE, 0.06, 0, 0.018));
  fist.add(rod(new Vector3(0.058, 0, 0.06), WRIST, 0.046, GLOVE));
  return fist;
}

const [FORE, UPPER] = [0.62, 0.68];
/** The forearm, from the wrist along z: the glove's cuff, a leather guard with two straps, and the end of the sleeve. */
function makeForearm(): Group {
  const tube = (near: number, far: number, from: number, to: number, material: MeshLambertMaterial) => part(new CylinderGeometry(near, far, to - from, 9).rotateX(-Math.PI / 2), material, 0, 0, (from + to) / 2);
  return new Group().add(
    tube(0.05, 0.064, -0.01, 0.09, GLOVE), tube(0.058, 0.074, 0.07, 0.36, CUFF), tube(0.066, 0.068, 0.13, 0.155, ROPE), tube(0.073, 0.075, 0.28, 0.305, ROPE),
    tube(0.094, 0.11, 0.33, FORE, SLEEVE),
  );
}
const makeUpper = () => new Group().add(part(new CylinderGeometry(0.11, 0.13, UPPER, 9).rotateX(-Math.PI / 2), SLEEVE, 0, 0, UPPER / 2), part(new SphereGeometry(0.11, 9, 7), SLEEVE));

/** A blade that's flat with a sharp edge down both sides, and narrows to a point. It points up, and its edges face along z. */
function bladeShape(low: number, high: number, wide: number, thick: number): BufferGeometry {
  const rings = [[low, 1], [low + (high - low) * 0.5, 0.9], [high - 0.17, 0.74], [high - 0.05, 0.4], [high, 0.02]] as const;
  // Around the blade: an edge, two corners of a flat side, the other edge, and the other flat side.
  const around = [[0, -1], [1, -0.42], [1, 0.42], [0, 1], [-1, 0.42], [-1, -0.42]] as const;
  const spots: number[] = [];
  const spot = (ring: number, i: number) => {
    const [y, size] = rings[ring]!;
    const [x, z] = around[i % 6]!;
    spots.push((x * thick * Math.min(1, size * 1.6)) / 2, y, (z * wide * size) / 2);
  };
  for (let ring = 0; ring + 1 < rings.length; ring++) {
    for (let i = 0; i < 6; i++) for (const [r, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) spot(ring + r, i + j);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
  shape.computeVertexNormals();
  return shape;
}

/** How far the tip is from the hand. */
export const BLADE = 1.3;
/** Points up, with the hand around the middle of the grip and the edge facing -z. */
function makeSword(): Group {
  const sword = new Group();
  const arms = [1, -1].map((side) => {
    const arm = part(new CylinderGeometry(0.018, 0.026, 0.1, 6), STEEL, 0, 0.128, side * 0.075);
    arm.rotation.x = side * (Math.PI / 2 - 0.16);
    return arm;
  });
  const tips = [1, -1].map((side) => part(new SphereGeometry(0.026, 7, 5), STEEL, 0, 0.136, side * 0.125));
  // Leather wound around the grip.
  const winds = [-0.1, 0.1].map((y) => part(new CylinderGeometry(0.029, 0.029, 0.014, 8), ROPE, 0, y));
  sword.add(
    part(bladeShape(0.13, BLADE, 0.105, 0.034), STEEL), part(new BoxGeometry(0.0355, 0.66, 0.02), GROOVE, 0, 0.5),
    part(new RoundedBoxGeometry(0.056, 0.05, 0.085, 1, 0.012), STEEL, 0, 0.125), ...arms, ...tips,
    part(new CylinderGeometry(0.024, 0.026, 0.25, 8), LEATHER), ...winds,
    part(new CylinderGeometry(0.046, 0.046, 0.04, 10).rotateZ(Math.PI / 2), STEEL, 0, -0.16), part(new CylinderGeometry(0.022, 0.022, 0.046, 8).rotateZ(Math.PI / 2), ROPE, 0, -0.16),
  );
  return sword;
}

/** How far the spear's tip is from the right hand, and how much of it is behind that hand. */
export const [SPEAR_TIP, SPEAR_BUTT] = [1.95, 0.55];
/** Points up, with the right hand around it at 0. The left hand holds it further along, and it slides through that hand. */
function makeSpear(): Group {
  const spear = new Group();
  const bands = [1.38, 1.44].map((y) => part(new CylinderGeometry(0.034, 0.034, 0.018, 8), IRON, 0, y));
  spear.add(
    part(new CylinderGeometry(0.021, 0.025, SPEAR_BUTT + 1.42, 8), WOOD, 0, (1.42 - SPEAR_BUTT) / 2),
    part(new CylinderGeometry(0.018, 0.034, 0.2, 8), IRON, 0, 1.5), ...bands,
    part(bladeShape(1.54, SPEAR_TIP, 0.13, 0.036), STEEL), part(new BoxGeometry(0.038, 0.24, 0.016), GROOVE, 0, 1.68),
    part(new CylinderGeometry(0.029, 0.029, 0.24, 8), LEATHER), part(new ConeGeometry(0.03, 0.07, 8).rotateX(Math.PI), IRON, 0, -SPEAR_BUTT - 0.03),
  );
  return spear;
}

/** How far the top of the axe is from the hand, and how far its edge sticks out. */
export const [AXE_TOP, AXE_EDGE] = [1.0, 0.3];
/** One half of the head: a long curved edge that narrows to where it meets the shaft. It faces -z. Each ring is how far out it is, how low and high it reaches, and how thick it is. */
function axeHead(): BufferGeometry {
  const rings = [[0, 0.74, 0.9, 0.07], [0.1, 0.735, 0.905, 0.05], [0.2, 0.67, 0.95, 0.034], [0.265, 0.585, 1.0, 0.024]] as const;
  const spots: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => spots.push(...a, ...b, ...c, ...a, ...c, ...d);
  const corners = ([out, low, high, thick]: typeof rings[number]) => [[thick / 2, low, -out], [thick / 2, high, -out], [-thick / 2, high, -out], [-thick / 2, low, -out]];
  for (let i = 0; i + 1 < rings.length; i++) {
    const [a, b] = [corners(rings[i]!), corners(rings[i + 1]!)];
    for (let j = 0; j < 4; j++) quad(a[j]!, b[j]!, b[(j + 1) % 4]!, a[(j + 1) % 4]!);
  }
  // The sharp edge bulges out between its two points.
  const [, low, high, thick] = rings[3];
  const edge = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [0, low + (high - low) * t, -0.265 - (AXE_EDGE - 0.265) * Math.sin(Math.PI * t) - 0.004]; });
  for (let i = 0; i < 6; i++) {
    const [y0, y1] = [low + ((high - low) * i) / 6, low + ((high - low) * (i + 1)) / 6];
    quad([thick / 2, y0, -0.265], edge[i]!, edge[i + 1]!, [thick / 2, y1, -0.265]);
    quad([-thick / 2, y1, -0.265], edge[i + 1]!, edge[i]!, [-thick / 2, y0, -0.265]);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
  shape.computeVertexNormals();
  return shape;
}
/** Points up, with the hand near the bottom of a long shaft. One broad blade, and a short spike behind it. */
function makeAxe(): Group {
  const axe = new Group();
  const bands = [0.56, 0.62].map((y) => part(new CylinderGeometry(0.032, 0.032, 0.018, 8), IRON, 0, y));
  const winds = [-0.1, 0.1].map((y) => part(new CylinderGeometry(0.032, 0.032, 0.014, 8), ROPE, 0, y));
  axe.add(
    part(new CylinderGeometry(0.023, 0.028, AXE_TOP + 0.22, 8), WOOD, 0, (AXE_TOP - 0.22) / 2), ...bands,
    part(new CylinderGeometry(0.03, 0.03, 0.25, 8), LEATHER), ...winds,
    part(new RoundedBoxGeometry(0.082, 0.19, 0.1, 1, 0.014), IRON, 0, 0.82, 0), part(axeHead(), STEEL, 0, 0, -0.03),
    part(new ConeGeometry(0.036, 0.14, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2), STEEL, 0, 0.82, 0.11),
    part(new SphereGeometry(0.036, 8, 6), IRON, 0, -0.22),
  );
  return axe;
}

/** How far the top of the war hammer is from the right hand, and how far below it the left one holds on. */
export const [MAUL_TOP, MAUL_LEFT] = [0.84, 0.34];
/** Points up: a long shaft with an iron head across the top. A heavy square face in front, and a blunt spike behind. */
function makeMaul(): Group {
  const maul = new Group();
  const across = (shape: BufferGeometry, z: number, steel = false) => part(shape.rotateX(Math.PI / 2), steel ? STEEL : IRON, 0, 0.7, z);
  const low = -MAUL_LEFT - 0.14;
  maul.add(
    part(new CylinderGeometry(0.024, 0.029, MAUL_TOP - low, 8), WOOD, 0, (MAUL_TOP + low) / 2),
    ...[0.46, 0.53].map((y) => part(new CylinderGeometry(0.034, 0.034, 0.022, 8), IRON, 0, y)),
    ...[0, -MAUL_LEFT].map((y) => part(new CylinderGeometry(0.031, 0.031, 0.22, 8), LEATHER, 0, y)),
    part(new RoundedBoxGeometry(0.13, 0.19, 0.14, 1, 0.018), IRON, 0, 0.7),
    part(new RoundedBoxGeometry(0.17, 0.17, 0.15, 1, 0.022), IRON, 0, 0.7, -0.14), part(new RoundedBoxGeometry(0.2, 0.2, 0.06, 1, 0.016), STEEL, 0, 0.7, -0.235),
    across(new CylinderGeometry(0.028, 0.062, 0.17, 4).rotateY(Math.PI / 4), 0.145),
    part(new ConeGeometry(0.03, 0.09, 6), IRON, 0, MAUL_TOP + 0.03), part(new SphereGeometry(0.036, 8, 6), IRON, 0, low),
  );
  return maul;
}

/** A square iron head on a short handle, held near the end. The flat face strikes, and the other end is a wedge. */
function makeHammer(): Group {
  const hammer = new Group();
  const wedge = new CylinderGeometry(0.012, 0.085, 0.13, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2);
  hammer.add(
    part(new CylinderGeometry(0.022, 0.027, 0.62, 8), WOOD, 0, 0.2), part(new CylinderGeometry(0.031, 0.031, 0.2, 8), LEATHER),
    part(new RoundedBoxGeometry(0.125, 0.125, 0.2, 2, 0.014), IRON, 0, 0.46, -0.04), part(new RoundedBoxGeometry(0.142, 0.142, 0.05, 2, 0.012), STEEL, 0, 0.46, -0.15),
    part(wedge, IRON, 0, 0.46, 0.12), part(new BoxGeometry(0.034, 0.03, 0.05), WOOD, 0, 0.53, -0.02),
  );
  return hammer;
}

/** The streak behind a fast blade: how many slices it has, how far apart they are in seconds, and how strong it is at its strongest. */
const [SLICES, APART, STRONGEST] = [9, 0.008, 0.34];
/** A faint streak where the outer half of the blade has just been, so that a quick cut reads as one sweep instead of a few separate pictures. */
function makeStreak() {
  const shape = new BufferGeometry();
  const [spots, colours] = [new Float32Array((SLICES + 1) * 6), new Float32Array((SLICES + 1) * 8).fill(1)];
  shape.setAttribute('position', new BufferAttribute(spots, 3)).setAttribute('color', new BufferAttribute(colours, 4));
  // It's lit like the ground is, so that it's dim at night. Both sides are, whichever way the blade goes.
  shape.setAttribute('normal', new BufferAttribute(new Float32Array((SLICES + 1) * 6).map((_, i) => Number(i % 3 === 1)), 3));
  shape.setIndex(Array.from({ length: SLICES }, (_, i) => [0, 1, 2, 1, 3, 2, 0, 2, 1, 1, 2, 3].map((one) => one + i * 2)).flat());
  const mesh = new Mesh(shape, new MeshLambertMaterial({ color: '#dfe6ec', vertexColors: true, transparent: true, depthWrite: false }));
  mesh.frustumCulled = false;
  const [inner, tip, last] = [new Vector3(), new Vector3(), new Vector3()];
  return {
    mesh,
    /** `where` gives the blade's pose this many seconds ago. `from` and `to` are how far along it the streak begins and ends. */
    draw(where: (ago: number) => { grip: Vector3; blade: Vector3 }, from = BLADE * 0.55, to = BLADE * 0.985): void {
      let fast = 0;
      for (let i = 0; i <= SLICES; i++) {
        const { grip, blade } = where(i * APART);
        inner.copy(grip).addScaledVector(blade, from).toArray(spots, i * 6);
        tip.copy(grip).addScaledVector(blade, to).toArray(spots, i * 6 + 3);
        // Only a blade that's really moving leaves one: nothing below 6 blocks a second, and all of it from 18.
        const speed = i ? tip.distanceTo(last) / APART : 0;
        fast = i === 1 ? speed : Math.min(fast, Math.max(speed, fast * 0.8));
        last.copy(tip);
        const strength = STRONGEST * clamp((fast - 6) / 12) * (1 - i / SLICES);
        colours[i * 8 + 3] = strength * 0.25;
        colours[i * 8 + 7] = strength;
      }
      colours[3] = colours[11]!;
      colours[7] = colours[15]!;
      shape.attributes.position!.needsUpdate = shape.attributes.color!.needsUpdate = true;
      mesh.visible = colours[7]! > 0.004;
    },
  };
}

/** Half the length of the bow, how far the string is from the grip at rest, and how much further it's pulled. */
const [LIMB, BRACE, PULL] = [0.72, 0.24, 0.36];
/** The hand holds the bow this far below its middle, so the arrow goes past just above the fist. */
const HOLD = -0.165;
/** The arrow rests against the right of the bow, so the right hand can slide it straight in. */
const ARROW_REST = new Vector3(0.056, 0, 0);

/** Upright, with the string on the near side. pull() takes the string back this far. */
function makeBow() {
  const bow = new Group();
  const limb = (side: number) => {
    const spots = [[0.1, 0], [0.26, 0.02], [0.46, 0.085], [0.62, 0.175], [LIMB, BRACE]].map(([y, z]) => new Vector3(0, y! * side, z));
    const shape = new TubeGeometry(new CatmullRomCurve3(spots), 14, 0.026, 6);
    // Flat and wide near the grip, and thin at the tips.
    const where = shape.getAttribute('position');
    for (let i = 0; i < where.count; i++) where.setX(i, where.getX(i) * (1.25 - 0.8 * Math.abs(where.getY(i)) / LIMB));
    shape.computeVertexNormals();
    return [part(shape, WOOD), part(new SphereGeometry(0.026, 7, 5), LEATHER, 0, LIMB * side, BRACE)];
  };
  bow.add(...limb(1), ...limb(-1), part(new CylinderGeometry(0.03, 0.03, 0.4, 8), LEATHER, 0, -0.08), part(new CylinderGeometry(0.034, 0.034, 0.016, 8), ROPE, 0, 0.1), part(new CylinderGeometry(0.034, 0.034, 0.016, 8), ROPE, 0, -0.27));
  const strings = [1, -1].map(() => part(new CylinderGeometry(0.005, 0.005, 1, 4), FEATHER));
  const { shaft, head, feathers } = arrowShape();
  const arrow = new Group().add(part(shaft, WOOD), part(head, IRON), part(feathers, FEATHER));
  bow.add(...strings, arrow);
  return {
    bow, arrow, strings,
    pull(back: number, shown: boolean): void {
      const nock = BRACE + back;
      strings.forEach((string, i) => {
        const end = i ? -LIMB : LIMB;
        string.position.set(0, end / 2, (BRACE + nock) / 2);
        string.scale.y = Math.hypot(end, back);
        string.rotation.x = Math.atan2(back, -end);
      });
      arrow.visible = shown;
      // From the string to where it rests on the bow.
      const way = new Vector3(0, 0, nock).sub(ARROW_REST).normalize();
      arrow.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), way);
      arrow.position.set(0, 0, nock).addScaledVector(way, -ARROW);
    },
  };
}

/** A hand, forearm and upper arm. The left is a mirror image of the right. */
function makeArm(side: 1 | -1) {
  const [all, fist, fore, upper] = [new Group(), makeFist(), makeForearm(), makeUpper()];
  fist.scale.x = side;
  all.add(fist, fore, upper);
  const [axis, out, wrist, elbow, shoulder, way, pole, turn, basis] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Quaternion(), new Matrix4()];
  const AHEAD = new Vector3(0, 0, 1);

  /** Where the shoulder is, and which way the elbow hangs. */
  const [from, hangs] = [new Vector3(0.5, -0.92, 0.12), new Vector3(0.55, -1, 0.15)];
  /** Finds the elbow. If the hand is too far away, the shoulder moves towards it. */
  const bend = () => {
    shoulder.copy(from);
    shoulder.x *= side;
    way.subVectors(wrist, shoulder);
    const most = (FORE + UPPER) * 0.985;
    if (way.length() > most) shoulder.copy(wrist).addScaledVector(way.normalize(), -most);
    way.subVectors(wrist, shoulder);
    const far = way.length();
    way.divideScalar(far);
    const along = (UPPER * UPPER - FORE * FORE + far * far) / (2 * far);
    pole.copy(hangs);
    pole.x *= side;
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    elbow.copy(shoulder).addScaledVector(way, along).addScaledVector(pole, Math.sqrt(Math.max(0, UPPER * UPPER - along * along)));
  };
  return {
    all, fist, fore, upper,
    /** Moves the shoulder, and the way the elbow hangs from it. */
    stand(at: Vector3, elbowHangs: Vector3): void {
      from.copy(at);
      hangs.copy(elbowHangs);
    },
    /**
     * Turns something held at `grip` just far enough that the wrist doesn't have to bend further than a real one can,
     * towards the thumb or the little finger. `up` is the way it points, and is changed.
     */
    ease(grip: Vector3, up: Vector3): void {
      for (let i = 0; i < 4; i++) {
        // Roughly where the wrist is: behind the fist, towards the elbow.
        wrist.copy(grip);
        if (i) wrist.addScaledVector(out, WRIST.length());
        bend();
        out.subVectors(elbow, wrist).normalize();
        const angle = out.angleTo(up) - Math.PI / 2;
        const over = angle - clampTo(angle, -TO_THUMB, TO_LITTLE);
        if (over) up.applyAxisAngle(axis.crossVectors(up, out).normalize(), over);
        out.addScaledVector(up, -out.dot(up)).normalize();
      }
    },
    /** Closes the hand around something at `grip` that runs along `up`. `usual` is the way the wrist leans if it has the choice. */
    hold(grip: Vector3, up: Vector3, usual: Vector3, sway = 0.35): void {
      axis.copy(up).normalize();
      wrist.copy(grip);
      bend();
      // The hand turns around the grip until the wrist faces the elbow.
      for (let i = 0; i < 3; i++) {
        out.subVectors(elbow, i ? wrist : grip).divideScalar(FORE).addScaledVector(usual, sway);
        out.addScaledVector(axis, -out.dot(axis)).normalize().applyAxisAngle(axis, -side * WRIST_TURN);
        basis.makeBasis(way.crossVectors(axis, out), axis, out);
        fist.quaternion.setFromRotationMatrix(basis);
        fist.position.copy(grip);
        wrist.copy(WRIST).multiply(fist.scale).applyQuaternion(fist.quaternion).add(grip);
        bend();
      }
      fore.position.copy(wrist);
      fore.quaternion.copy(turn.setFromUnitVectors(AHEAD, way.subVectors(elbow, wrist).normalize()));
      upper.position.copy(elbow);
      upper.quaternion.copy(turn.setFromUnitVectors(AHEAD, way.subVectors(shoulder, elbow).normalize()));
    },
  };
}

/** With a sword, the arm comes in from the side and swings from the shoulder. To draw a bow, the elbow is lower. */
const [SWORD_SHOULDER, SWORD_ELBOW] = [new Vector3(0.62, -0.62, 0.14), new Vector3(0.5, -1, 0.1)];
const [BOW_SHOULDER, BOW_ELBOW] = [new Vector3(0.5, -0.92, 0.12), new Vector3(0.55, -1, 0.15)];
/** With a spear, both arms come up from below, so that the wrists stay nearly straight along the shaft. */
const [SPEAR_SHOULDER, SPEAR_ELBOW] = [new Vector3(0.6, -1.65, -0.75), new Vector3(0.5, -1, 0.3)];
const [LEFT_SHOULDER, LEFT_ELBOW] = [new Vector3(0.42, -1.5, -0.7), new Vector3(0.7, -1, 0.3)];
/** With a war hammer, each arm has one place to come from while it's upright, and another for when it points ahead. */
const MAUL_LEFT_ARM = { shoulder: [new Vector3(0.66, -0.79, -0.21), new Vector3(0.7, -1.7, -0.8)], elbow: [new Vector3(0.94, -0.35, 0.01), new Vector3(0.48, -0.54, -0.69)] } as const;
const MAUL_RIGHT_ARM = { shoulder: [new Vector3(0.55, -0.87, 0.08), new Vector3(0.67, -0.87, -0.8)], elbow: [new Vector3(0.86, -0.35, 0.5), new Vector3(0.37, -0.78, 0.51)] } as const;
/** Where the left hand likes to be, and how near to and far from the right hand it can hold the shaft. */
const [STEADY, NEAR_HAND, FAR_HAND] = [new Vector3(0.1, -0.46, -1.2), 0.4, 0.85];
/** How a crossbow is held: at the hip and pointing ahead, and tipped up towards the middle while it's loaded. */
const CROSSBOW_REST = { at: new Vector3(0.36, -0.36, -0.95), turn: new Vector3(0.05, 0.1, 0) };
const CROSSBOW_LOADS = { at: new Vector3(0.24, -0.4, -1.0), turn: new Vector3(0.42, 0.16, 0.22) };
/** The right arm has one place to come from while it holds the grip, and another while it loads. */
const CROSSBOW_RIGHT = { shoulder: [new Vector3(0.63, -0.84, 0.42), new Vector3(0.8, -0.38, 0.32)], elbow: [new Vector3(0.76, -0.71, 0.33), new Vector3(1.01, -0.59, 0.09)] } as const;
const CROSSBOW_LEFT = { shoulder: new Vector3(0.5, -0.95, 0.05), elbow: new Vector3(0.5, -1, 0) };
/** Where the hand goes for an arrow: down to the right, out of view. */
const QUIVER = new Vector3(0.75, -1.25, -0.25);
/** The right hand holds the string with its top finger just below the arrow. */
const BELOW_ARROW = 0.166;

/**
 * How much deeper to draw the hands when the player has chosen a narrower view than usual. Without this, they'd look so
 * much bigger that a sword swung over snow would be close to flickering. In a wider view they simply look smaller.
 */
export const handDepth = (sees: number): number => Math.max(1, Math.tan((USUAL_VIEW.sees * Math.PI) / 360) / Math.tan((sees * Math.PI) / 360));

/** Anything that can be in the player's hands. Blocks aren't shown yet. */
export type Held = Weapon | (typeof TOOLS)[number];

/** The player's arms and whatever is in their hands, seen from the eyes. Put `all` in front of the camera. */
export function createHands() {
  const all = new Group();
  const sword = makeSword();
  const spear = makeSpear();
  const axe = makeAxe();
  const maul = makeMaul();
  const hammer = makeHammer();
  const { crossbow, bolt, strings: cords, load } = makeCrossbow();
  const streak = makeStreak();
  const { bow, arrow, strings, pull } = makeBow();
  const [right, left] = [makeArm(1), makeArm(-1)];
  all.add(sword, axe, maul, spear, hammer, bow, crossbow, right.all, left.all, streak.mesh);
  const swings = createSwings(SWORD, REST, tuning.swordRepeat);
  const chops = createSwings(AXE, AXE_REST, tuning.axeRepeat);
  const smashes = createSwings(MAUL, MAUL_REST, tuning.maulRepeat, MAUL_LANDS);
  const thrusts = createSwings(SPEAR, SPEAR_REST, tuning.spearRepeat);
  const taps = createSwings(HAMMER, HAMMER_REST, tuning.hammerRepeat);
  let held: Held | null = null;
  /** How far the weapon has come out, how far the bow is raised to aim, and how far the right hand is on its way to the string, from 0 to 1. */
  let [out, aim, grab] = [0, 0, 0];
  /** How far back the right hand last had the string, how far it's let go since, and seconds since the last shot. */
  let [pulled, recoil, shot] = [0, 0, Infinity];
  const [basis, back, side, string, nock, spot, turn] = [new Matrix4(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Quaternion()];
  const lower = new Vector3();

  /** For anything swung with one hand: the sword, the axe and the hammer. */
  const placeSword = ({ grip, blade, edge }: Pose, low: number, sword: Group) => {
    sword.position.copy(grip);
    right.stand(SWORD_SHOULDER, SWORD_ELBOW);
    right.ease(sword.position, blade);
    back.copy(edge).addScaledVector(blade, -edge.dot(blade)).normalize().negate();
    basis.makeBasis(side.crossVectors(blade, back), blade, back);
    sword.quaternion.setFromRotationMatrix(basis);
    sword.position.y -= low;
    right.hold(sword.position, blade, back);
  };
  const placeMaul = ({ grip, blade, edge }: Pose, low: number) => {
    maul.position.copy(grip);
    // The arms follow it round: in from behind while it's upright, and from below once it points ahead.
    const over = ease(clamp(-blade.z * 1.15 - 0.15));
    const between = ([from, to]: readonly [Vector3, Vector3], out: Vector3) => out.copy(from).lerp(to, over);
    right.stand(between(MAUL_RIGHT_ARM.shoulder, spot), between(MAUL_RIGHT_ARM.elbow, string));
    right.ease(maul.position, blade);
    back.copy(edge).addScaledVector(blade, -edge.dot(blade)).normalize().negate();
    basis.makeBasis(side.crossVectors(blade, back), blade, back);
    maul.quaternion.setFromRotationMatrix(basis);
    maul.position.y -= low;
    right.hold(maul.position, blade, back);
    left.stand(between(MAUL_LEFT_ARM.shoulder, spot), between(MAUL_LEFT_ARM.elbow, string));
    left.hold(spot.copy(maul.position).addScaledVector(blade, -MAUL_LEFT), blade, string.set(-0.5, 0, 0.8));
  };
  const placeSpear = ({ grip, blade, edge }: Pose, low: number) => {
    spear.position.copy(grip);
    spear.position.y -= low;
    back.copy(edge).addScaledVector(blade, -edge.dot(blade)).normalize();
    basis.makeBasis(side.crossVectors(blade, back), blade, back);
    spear.quaternion.setFromRotationMatrix(basis);
    right.stand(SPEAR_SHOULDER, SPEAR_ELBOW);
    right.hold(spear.position, blade, back.set(0.3, -1, 0.4));
    const along = clampTo(spot.copy(STEADY).sub(grip).dot(blade), NEAR_HAND, FAR_HAND);
    left.stand(LEFT_SHOULDER, LEFT_ELBOW);
    left.hold(spot.copy(spear.position).addScaledVector(blade, along), blade, back.set(-0.3, -1, 0.4));
  };
  const placeBow = (drawn: number, clock: number, low: number) => {
    const up = ease(aim);
    // Trembles a little at full draw.
    const shiver = drawn >= 1 ? Math.sin(clock * 31) * 0.003 : 0;
    // The hand brings the arrow up to the string first, and then draws.
    const taken = PULL * ease(clamp((drawn - 0.2) / 0.8));
    if (drawn > 0) pulled = taken;
    // The string shakes for a moment after a shot.
    const hum = shot < 0.25 ? Math.sin(shot * 150) * 0.02 * (1 - shot / 0.25) : 0;
    pull(drawn > 0 ? taken : hum, drawn > 0 && grab > 0.02);
    bow.position.set(0.24 - up * 0.12 + shiver, -0.3 - low + up * 0.17, -1.1);
    bow.rotation.set(0.1 - up * 0.02, 0.12, -0.5 + up * 0.14);
    bow.updateMatrix();
    turn.copy(bow.quaternion);
    left.stand(BOW_SHOULDER, BOW_ELBOW);
    left.hold(spot.set(0, HOLD, 0).applyMatrix4(bow.matrix), string.set(0, 1, 0).applyQuaternion(turn), back.set(-1, 0, 0.5).applyQuaternion(turn), 0.9);
    // The fingers wrap around the string just below the arrow.
    nock.set(0, 0, BRACE + pulled);
    lower.set(0, LIMB, pulled).normalize();
    spot.copy(nock).addScaledVector(lower, -BELOW_ARROW);
    spot.z += recoil * 0.12;
    spot.applyMatrix4(bow.matrix);
    lower.applyQuaternion(turn);
    // In from the right, clear of the bow and the other hand.
    const away = 1 - ease(grab);
    spot.lerp(side.copy(QUIVER).setY(QUIVER.y - low), away);
    spot.x += Math.sin(Math.PI * away) * 0.22;
    right.stand(BOW_SHOULDER, BOW_ELBOW);
    right.hold(spot, lower, back.set(0.6, 0, 1), 0.35);
    // On its way up, the arrow comes with the hand.
    if (grab < 1 && arrow.visible) arrow.position.add(side.copy(spot).sub(nock.addScaledVector(string.set(0, LIMB, pulled).normalize(), -BELOW_ARROW).applyMatrix4(bow.matrix)).applyQuaternion(turn.invert()));
    right.all.visible = grab > 0;
  };
  const placeCrossbow = (loading: number, low: number) => {
    // The string shakes for a moment after a shot, and the whole thing kicks.
    const { hand, way, away, carries, laid, tip } = load(loading, shot < 0.25 ? Math.sin(shot * 150) * 0.03 * (1 - shot / 0.25) : 0);
    const kick = shot < 1 ? Math.exp(-shot * 9) * Math.min(1, shot * 40) : 0;
    crossbow.position.copy(CROSSBOW_REST.at).lerp(CROSSBOW_LOADS.at, tip);
    crossbow.position.y -= low - kick * 0.03;
    crossbow.position.z += kick * 0.12;
    const [aims, loads] = [CROSSBOW_REST.turn, CROSSBOW_LOADS.turn];
    crossbow.rotation.set(aims.x + (loads.x - aims.x) * tip + kick * 0.07, aims.y + (loads.y - aims.y) * tip, aims.z + (loads.z - aims.z) * tip);
    crossbow.updateMatrix();
    turn.copy(crossbow.quaternion);
    left.stand(CROSSBOW_LEFT.shoulder, CROSSBOW_LEFT.elbow);
    left.hold(spot.copy(FORE_GRIP).applyMatrix4(crossbow.matrix), string.copy(GRIP_WAY).applyQuaternion(turn), back.set(-0.5, 0, 1).applyQuaternion(turn), 0.35);
    spot.copy(hand).applyMatrix4(crossbow.matrix).lerp(side.copy(QUIVER).setY(QUIVER.y - low), away);
    // Around the stock, and over it with a bolt.
    spot.x += Math.sin(Math.PI * away) * 0.16;
    if (carries) spot.y += Math.sin(Math.PI * away) * 0.3;
    right.stand(nock.copy(CROSSBOW_RIGHT.shoulder[0]).lerp(CROSSBOW_RIGHT.shoulder[1], tip), lower.copy(CROSSBOW_RIGHT.elbow[0]).lerp(CROSSBOW_RIGHT.elbow[1], tip));
    right.hold(spot, string.copy(way).applyQuaternion(turn), back.set(0.2, 0, 1), 0.35);
    // The bolt comes up with the hand.
    if (carries && !laid) bolt.position.add(side.copy(spot).sub(nock.copy(hand).applyMatrix4(crossbow.matrix)).applyQuaternion(turn.invert()));
  };

  return {
    all,
    /** For checking that nothing goes through anything else. */
    parts: { sword, axe, maul, spear, hammer, bow, arrow, strings, crossbow, bolt, cords, right, left },
    /** Call every step, with the weapon or tool that's out. `landed` is how long the blade sticks in what it just hit. */
    step(dt: number, weapon: Held | null, did: { swung: boolean; landed: number; drawn: number; shot: boolean }): void {
      if (weapon !== held) {
        held = weapon;
        out = aim = grab = pulled = recoil = 0;
        shot = Infinity;
        swings.reset();
        chops.reset();
        smashes.reset();
        thrusts.reset();
        taps.reset();
      }
      out = Math.min(1, out + dt * 3.2);
      (held === 'spear' ? thrusts : held === 'axe' ? chops : held === 'maul' ? smashes : held === 'hammer' ? taps : swings).step(dt, did.swung, did.landed);
      if (did.shot) shot = 0;
      shot += dt;
      const drawing = did.drawn > 0;
      // Lowers slowly, so that it stays up through a few quick shots instead of bobbing.
      aim = clamp(aim + (drawing ? 5 : -1.2) * dt);
      recoil = drawing ? 0 : Math.min(1, recoil + dt * 9);
      grab = clamp(grab + (drawing ? 7 : shot < 0.12 ? 0 : -3.5) * dt);
    },
    /** `clock` is in seconds, `drawn` is how far the bow is drawn, `loading` is how far the crossbow is loaded, and `later` is how many seconds after the last step this is. `streaks` is false to leave out the streak behind the blade. */
    draw(clock: number, { drawn, loading }: { drawn: number; loading: number }, later: number, streaks = true): void {
      streak.mesh.visible = false;
      sword.visible = held === 'sword';
      axe.visible = held === 'axe';
      maul.visible = held === 'maul';
      spear.visible = held === 'spear';
      hammer.visible = held === 'hammer';
      bow.visible = held === 'bow';
      crossbow.visible = held === 'crossbow';
      left.all.visible = bow.visible || crossbow.visible || spear.visible || maul.visible;
      right.all.visible = held !== null;
      const low = (1 - ease(out)) * 0.95;
      if (held === 'sword' || held === 'axe') {
        const cuts = held === 'axe' ? chops : swings;
        const before = (ago: number) => {
          const then = cuts.now(later - ago);
          right.stand(SWORD_SHOULDER, SWORD_ELBOW);
          right.ease(then.grip, then.blade);
          return then;
        };
        if (streaks && cuts.cutting) { if (held === 'axe') streak.draw(before, AXE_TOP * 0.6, AXE_TOP); else streak.draw(before); }
        placeSword(cuts.now(later), low, held === 'axe' ? axe : sword);
      }
      if (held === 'hammer') placeSword(taps.now(later), low, hammer);
      if (held === 'maul') placeMaul(smashes.now(later), low);
      if (held === 'spear') placeSpear(thrusts.now(later), low);
      if (held === 'bow') placeBow(drawn, clock, low);
      if (held === 'crossbow') placeCrossbow(loading < 1 ? Math.min(1, loading + later / tuning.crossbowReload) : 1, low);
    },
    /** How far the view leans into a cut, in radians. */
    get lean(): number { return held === 'sword' ? swings.lean : held === 'axe' ? chops.lean : held === 'maul' ? smashes.lean : 0; },
  };
}
