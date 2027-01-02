import { Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, type MeshLambertMaterial, type PerspectiveCamera, Quaternion, type Scene, SphereGeometry, Vector3 } from 'three';
import { type Arrow, type Blows, type Fight, type Foe, isHandheld } from '../players/fight';
import tuning from '../data/tuning.json';
import { createHands, handDepth, type Held } from './hands';
import { arrowShape, FEATHER, IRON, LEATHER, part, ROPE, STRAW, WOOD } from './pieces';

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

/** Arrows in flight closer to the eyes than this aren't drawn. One shot softly starts right in your face, and a few in a row would flash like a strobe light. */
const CLEAR = 2;
/** How much bigger than an arrow a ballista's bolt is. A crossbow's is short and thick. */
const BIG: Record<Arrow['with'], readonly [number, number, number]> = { bow: [1, 1, 1], crossbow: [1.3, 1.3, 0.85], ballista: [2.1, 2.1, 2.1] };
/** How far the hands can trail behind a quick turn of the view, in radians. */
const TRAIL = 0.11;
const ease = (v: number) => v * v * (3 - 2 * v);

/** They're modelled bigger than life, which is easier to work with. */
const SMALL = 0.42;

/** Weapons in the player's hands, arrows, and the practice dummies. `brightAt` says how well lit a place is, from 0 to 1. */
export function createFightView(scene: Scene, camera: PerspectiveCamera, fight: Fight, dummies: readonly Foe[], brightAt: (x: number, y: number, z: number) => number) {
  const hands = createHands();
  hands.all.scale.setScalar(SMALL);
  hands.all.rotation.order = 'YXZ';
  camera.add(hands.all);
  scene.add(camera);
  const lightHands = lightable(hands.all, onTop);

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

  /** How far the hands are behind the view, side to side and up and down, and where the view last was. */
  const trail = { yaw: 0, pitch: 0 };
  let last: { yaw: number; pitch: number } | null = null;
  const [matrix, turn, ahead, size, place] = [new Matrix4(), new Quaternion(), new Vector3(0, 0, -1), new Vector3(1, 1, 1), new Vector3()];
  const way = new Vector3();
  const shade = new Color();
  const brightOn = ({ x, y, z }: { x: number; y: number; z: number }, up = 0) => brightAt(Math.floor(x), Math.floor(y + up), Math.floor(z));
  /** How well lit the player's hands are. It changes smoothly, as they walk in and out of the light. */
  let glow = 1;

  const fly = ({ x, y, z, vx, vy, vz, with: by }: Arrow, i: number, later: number) => {
    turn.setFromUnitVectors(ahead, way.set(vx, vy, vz).normalize());
    matrix.compose(place.set(x + vx * later, y + vy * later, z + vz * later), turn, size.set(...BIG[by]));
    shade.setScalar(brightOn({ x, y, z }));
    for (const mesh of flying) {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, shade);
    }
  };

  return {
    /** How far the view leans into a cut, in radians. */
    get lean(): number { return hands.lean; },
    /** Call every step, with the weapon that's out. */
    step(dt: number, weapon: Held | null, { swung, shot, hits, smashed }: Pick<Blows, 'swung' | 'shot' | 'hits' | 'smashed'>): void {
      glow += (brightOn(camera.position) - glow) * (1 - Math.exp(-8 * dt));
      // The blade sticks for a moment when it lands, which is what makes a hit feel heavy. Nothing else stops.
      const landed = smashed || hits.some((hit) => isHandheld(hit.with)) ? tuning.hitPause * (weapon === 'axe' ? 1.5 : weapon === 'maul' ? 2 : 1) : 0;
      hands.step(dt, weapon, { swung, landed, drawn: fight.drawn, shot: shot !== null });
      const { x: pitch, y: yaw } = camera.rotation;
      if (last) {
        // The short way around, because the view starts again at zero after a full turn.
        const turned = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw));
        const settle = Math.exp(-11 * dt);
        trail.yaw = Math.max(-TRAIL, Math.min(TRAIL, (trail.yaw - turned * 0.35) * settle));
        trail.pitch = Math.max(-TRAIL, Math.min(TRAIL, (trail.pitch - (pitch - last.pitch) * 0.35) * settle));
      }
      last = { yaw, pitch };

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
    /** `clock` is in seconds, and `later` is how far we are towards the next step. `up` is false while the player is down, and `streaks` with effects reduced. */
    draw(clock: number, later: number, up: boolean, sees: number, streaks: boolean): void {
      hands.all.scale.z = SMALL * handDepth(sees);
      hands.all.visible = up;
      lightHands(glow);
      hands.all.rotation.set(trail.pitch, trail.yaw, 0);
      hands.draw(clock, fight, later, streaks);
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
