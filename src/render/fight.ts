import {
  BoxGeometry, type BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial,
  type PerspectiveCamera, Quaternion, type Scene, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Arrow, Blows, Fight, Foe, Weapon } from '../players/fight';
import tuning from '../data/tuning.json';

const colour = (code: string) => new MeshLambertMaterial({ color: new Color(code), flatShading: true });
const [STEEL, IRON, WOOD, LEATHER, STRAW, ROPE, FEATHER, GLOVE, SLEEVE] = ['#c3cad0', '#6d6a6b', '#7d5230', '#5b3a22', '#d8b25c', '#8f6b35', '#e9e2d2', '#8a5a36', '#3f6ea5'].map(colour) as MeshLambertMaterial[];

/** A part of a model: its shape, where it goes and what it's made of. */
const part = (shape: BufferGeometry, material: MeshLambertMaterial | undefined, x = 0, y = 0, z = 0): Mesh => {
  const mesh = new Mesh(shape, material);
  mesh.position.set(x, y, z);
  return mesh;
};

/** A gloved fist around something upright. */
function makeFist(): Group {
  const fist = new Group();
  const fingers = [0.042, 0.014, -0.014, -0.042].map((y) => part(new SphereGeometry(0.03, 7, 5).scale(1.35, 0.62, 1.5), GLOVE, -0.012, y, -0.012));
  fist.add(...fingers, part(new SphereGeometry(0.055, 8, 6).scale(0.8, 1.05, 1), GLOVE, 0.03, 0, 0.01));
  return fist;
}

/** A sleeve that starts at the wrist and points along z. */
const makeArm = () => new Group().add(
  part(new CylinderGeometry(0.048, 0.056, 0.09, 8).rotateX(-Math.PI / 2), GLOVE, 0, 0, 0.06), part(new CylinderGeometry(0.062, 0.15, 1.5, 8).rotateX(-Math.PI / 2), SLEEVE, 0, 0, 0.84),
);
/** Where the arm comes from, seen from the eyes: low, and a little to the right. */
const SHOULDER = new Vector3(0.62, -1.15, 0.1);

/** Points up, with the hand at the middle of the grip. */
function makeSword(): Group {
  const sword = new Group();
  const blade = new CylinderGeometry(0.028, 0.045, 0.72, 4).scale(1, 1, 0.34);
  const tip = new ConeGeometry(0.028, 0.1, 4).scale(1, 1, 0.34);
  sword.add(
    part(blade, STEEL, 0, 0.5), part(tip, STEEL, 0, 0.91), part(new BoxGeometry(0.24, 0.04, 0.055), IRON, 0, 0.12),
    part(new CylinderGeometry(0.022, 0.024, 0.2, 6), LEATHER), part(new SphereGeometry(0.036, 8, 6), IRON, 0, -0.12), makeFist(),
  );
  return sword;
}

/** An arrow pointing along -z, with its tip at 0. */
function arrowShape(): { shaft: BufferGeometry; head: BufferGeometry; feathers: BufferGeometry } {
  const lie = (shape: BufferGeometry, z: number) => shape.rotateX(-Math.PI / 2).translate(0, 0, z);
  const feather = (turn: number) => new BoxGeometry(0.07, 0.006, 0.13).rotateZ(turn).translate(0, 0, 0.6);
  return {
    shaft: lie(new CylinderGeometry(0.011, 0.011, 0.62, 5), 0.38),
    head: lie(new ConeGeometry(0.028, 0.09, 4), 0.045),
    feathers: mergeGeometries([feather(0), feather(Math.PI / 2)])!,
  };
}

/** Upright, with the string on the near side. bend() pulls it back. */
function makeBow() {
  const bow = new Group();
  const limbs = [[0, 0.55, 0.13], [0, 0.42, 0.015], [0, 0.18, -0.045], [0, 0, -0.03], [0, -0.18, -0.045], [0, -0.42, 0.015], [0, -0.55, 0.13]].map(([x, y, z]) => new Vector3(x, y, z));
  bow.add(part(new TubeGeometry(new CatmullRomCurve3(limbs), 24, 0.017, 6), WOOD), part(new CylinderGeometry(0.026, 0.026, 0.15, 7), LEATHER, 0, 0, -0.03));
  const strings = [1, -1].map(() => part(new CylinderGeometry(0.004, 0.004, 1, 4), FEATHER));
  const { shaft, head, feathers } = arrowShape();
  const arrow = new Group().add(part(shaft, WOOD), part(head, IRON), part(feathers, FEATHER));
  const fist = makeFist();
  fist.position.z = -0.03;
  bow.add(...strings, arrow, fist);
  return {
    bow,
    /** `drawn` runs from 0 to 1. */
    bend(drawn: number): void {
      const pulled = 0.13 + drawn * 0.3;
      strings.forEach((string, i) => {
        const end = i ? -0.55 : 0.55;
        string.position.set(0, end / 2, (0.13 + pulled) / 2);
        string.scale.y = Math.hypot(end, pulled - 0.13);
        string.rotation.x = Math.atan2(pulled - 0.13, -end);
      });
      arrow.visible = drawn > 0;
      arrow.position.z = pulled - 0.68;
    },
  };
}

/** A straw body on a post, with a wooden shield. Its foot is at 0. */
function makeDummy(): Group {
  const dummy = new Group();
  const arms = new CylinderGeometry(0.075, 0.095, 1.05, 7).rotateZ(Math.PI / 2);
  dummy.add(
    part(new CylinderGeometry(0.06, 0.07, 0.75, 6), WOOD, 0, 0.35), part(new CylinderGeometry(0.27, 0.21, 0.78, 9), STRAW, 0, 1.02), part(arms, STRAW, 0, 1.27),
    part(new SphereGeometry(0.2, 9, 7), STRAW, 0, 1.68), part(new CylinderGeometry(0.245, 0.25, 0.06, 9), ROPE, 0, 0.9), part(new CylinderGeometry(0.11, 0.11, 0.06, 8), ROPE, 0, 1.46),
    part(new CylinderGeometry(0.19, 0.19, 0.05, 10).rotateX(Math.PI / 2), LEATHER, 0, 1.1, 0.27), part(new CylinderGeometry(0.06, 0.06, 0.07, 8).rotateX(Math.PI / 2), IRON, 0, 1.1, 0.29),
  );
  dummy.traverse((one) => { one.castShadow = one.receiveShadow = true; });
  return dummy;
}

/** Always in front of the world, so that held things never poke through a wall you're standing against. */
function onTop(material: MeshLambertMaterial): MeshLambertMaterial {
  const copy = material.clone();
  copy.onBeforeCompile = (shader) => {
    const spot = '#include <project_vertex>';
    if (!shader.vertexShader.includes(spot)) throw new Error(`Three.js no longer has ${spot}: check onTop`);
    // Squeezes its depth into the nearest hundredth, which nothing else gets close enough to reach.
    shader.vertexShader = shader.vertexShader.replace(spot, `${spot}\ngl_Position.z = (gl_Position.z + gl_Position.w) * 0.01 - gl_Position.w;`);
  };
  return copy;
}

/** Gives a model materials of its own, and returns a way to set how brightly it's lit, from 0 to 1. */
function lightable(model: Group, copy = (material: MeshLambertMaterial) => material.clone()): (bright: number) => void {
  const own = new Map<MeshLambertMaterial, MeshLambertMaterial>();
  model.traverse((one) => {
    if (!(one instanceof Mesh)) return;
    const was = one.material as MeshLambertMaterial;
    if (!own.has(was)) own.set(was, copy(was));
    one.material = own.get(was);
  });
  return (bright) => { for (const [was, mine] of own) mine.color.copy(was.color).multiplyScalar(bright); };
}

const AHEAD = new Vector3(0, 0, 1);
/** Arrows in flight closer to the eyes than this aren't drawn. One shot softly starts right in your face, and a few in a row would flash like a strobe light. */
const CLEAR = 2;
const SWING = tuning.swordRepeat * 0.8;
const ease = (v: number) => v * v * (3 - 2 * v);

/** Weapons in the player's hands, arrows, and the practice dummies. `brightAt` says how well lit a place is, from 0 to 1. */
export function createFightView(scene: Scene, camera: PerspectiveCamera, fight: Fight, dummies: readonly Foe[], brightAt: (x: number, y: number, z: number) => number) {
  const hand = new Group();
  hand.scale.setScalar(0.42);
  camera.add(hand);
  scene.add(camera);
  const sword = makeSword();
  const { bow, bend } = makeBow();
  const arm = makeArm();
  hand.add(sword, bow, arm);
  const lightHand = lightable(hand, onTop);

  const { shaft, head, feathers } = arrowShape();
  const flying = ([[shaft, WOOD], [head, IRON], [feathers, FEATHER]] as const).map(([shape, material]) => {
    const mesh = new InstancedMesh(shape, material, 100);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });

  const figures = dummies.map((foe) => {
    const model = makeDummy();
    scene.add(model);
    return { foe, model, light: lightable(model), rock: 0, turn: 0, down: 0 };
  });

  /** Seconds into the swing, and how much longer it's held still because it just hit something. */
  let swing = SWING;
  let pause = 0;
  let out = 0;
  /** How far the bow is raised to aim, from 0 to 1. */
  let aim = 0;
  let held: Weapon | null = null;
  const [matrix, turn, ahead, size, place] = [new Matrix4(), new Quaternion(), new Vector3(0, 0, -1), new Vector3(1, 1, 1), new Vector3()];
  const way = new Vector3();
  const shade = new Color();
  const brightOn = ({ x, y, z }: { x: number; y: number; z: number }, up = 0) => brightAt(Math.floor(x), Math.floor(y + up), Math.floor(z));
  /** How well lit the player's hands are. It changes smoothly, as they walk in and out of the light. */
  let glow = 1;

  const fly = ({ x, y, z, vx, vy, vz }: Arrow, i: number, later: number) => {
    turn.setFromUnitVectors(ahead, way.set(vx, vy, vz).normalize());
    matrix.compose(place.set(x + vx * later, y + vy * later, z + vz * later), turn, size);
    shade.setScalar(brightOn({ x, y, z }));
    for (const mesh of flying) {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, shade);
    }
  };

  return {
    /** Call every step, with the weapon that's out. */
    step(dt: number, weapon: Weapon | null, { swung, hits }: Blows): void {
      if (weapon !== held) {
        held = weapon;
        out = aim = 0;
        swing = SWING;
      }
      glow += (brightOn(camera.position) - glow) * (1 - Math.exp(-8 * dt));
      out = Math.min(1, out + dt * 3.2);
      // Lowers slowly, so that it stays up through a few quick shots instead of bobbing.
      aim = Math.max(0, Math.min(1, aim + (fight.drawn > 0 ? 5 : -1.2) * dt));
      if (swung) swing = 0;
      // The blade sticks for a moment when it lands, which is what makes a hit feel heavy. Nothing else stops.
      if (hits.some((hit) => hit.with === 'sword')) pause = tuning.hitPause;
      if (pause > 0 && swing > SWING * 0.35) pause -= dt;
      else swing = Math.min(SWING, swing + dt);

      for (const figure of figures) {
        const beaten = figure.foe.health.now <= 0;
        for (const hit of hits) if (hit.foe === figure.foe) {
          figure.rock = Math.min(1, 0.45 + hit.by * 0.06);
          // Which way it was hit from: it rocks away from there.
          figure.turn = Math.atan2(camera.position.x - figure.foe.x, camera.position.z - figure.foe.z);
        }
        figure.rock *= Math.exp(-3.5 * dt);
        figure.down = Math.max(0, Math.min(1, figure.down + (beaten ? 3.2 : -1.6) * dt));
      }
    },
    /** `clock` is in seconds, and `later` is how far we are towards the next step. `up` is false while the player is down. */
    draw(clock: number, later: number, up: boolean): void {
      hand.visible = up;
      lightHand(glow);
      sword.visible = held === 'sword';
      bow.visible = held === 'bow';
      const low = (1 - ease(out)) * 0.85;
      if (held === 'sword') {
        const through = swing / SWING;
        // A quick cut down and across, and on out of sight. Then it comes back up from below, because crossing the view
        // both ways at every swing would flicker like a strobe light.
        const back = Math.max(0, (through - 0.6) / 0.4);
        const cut = back ? 0 : ease(Math.min(1, through / 0.4));
        const sunk = back ? 1 - ease(back) : ease(Math.max(0, (through - 0.4) / 0.2));
        sword.position.set(0.5 - cut * 0.5, -0.5 - low - sunk * 1.1, -0.85 - cut * 0.3);
        sword.rotation.set(-0.35 - cut * 1.15, 0.25 + cut * 0.35, 0.12 + cut * 0.75);
      }
      if (held === 'bow') {
        const { drawn } = fight;
        bend(drawn);
        // Trembles a little at full draw.
        const shiver = drawn >= 1 ? Math.sin(clock * 31) * 0.003 : 0;
        const aimed = ease(aim);
        bow.position.set(0.42 - aimed * 0.2 + shiver, -0.34 - low + aimed * 0.1, -0.95);
        bow.rotation.set(0, 0.16 - aimed * 0.06, -0.3);
      }
      arm.visible = held !== null;
      if (held) {
        // Always from the shoulder to the grip, whichever way the weapon is turned.
        arm.position.copy((held === 'sword' ? sword : bow).position);
        arm.quaternion.setFromUnitVectors(AHEAD, way.subVectors(SHOULDER, arm.position).normalize());
      }
      const arrows = fight.arrows.filter(({ x, y, z, stuck }) => stuck !== null || camera.position.distanceTo(way.set(x, y, z)) > CLEAR);
      arrows.forEach((arrow, i) => fly(arrow, i, arrow.stuck === null ? later : 0));
      for (const mesh of flying) {
        mesh.count = arrows.length;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      for (const { foe, model, light, rock, turn: from, down } of figures) {
        light(brightOn(foe, 0.5));
        const lean = rock * 0.35 * Math.cos(clock * 9) + ease(down) * 1.45;
        model.position.set(foe.x, foe.y, foe.z);
        model.rotation.set(-lean, 0, 0);
        model.rotation.order = 'YXZ';
        model.rotation.y = from;
      }
    },
  };
}
