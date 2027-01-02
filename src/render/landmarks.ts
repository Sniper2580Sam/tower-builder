import { AdditiveBlending, BoxGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, NormalBlending, PlaneGeometry, type Scene, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from '../world/world';
import type { Moment } from './day';
import type { Effects } from './effects';
import { type Fire, type Lamp, type Mill, type Signs, signsIn } from './signs';
import { fadeIntoSky } from './sky';

// Smoke, turning sails and lights that can be seen from far off: see signs.ts for where they go. Everything here is slow, so that none of
// it can flicker: see "No strobing" in DESIGN.md.

interface Place { x: number; y: number; z: number }

/** At most this many lines of smoke at once, nearest first, and this many puffs in each. */
const [FIRES, PUFFS] = [40, 26];
/** Seconds for a puff to rise all the way, and how high it goes, in blocks. */
const [LASTS, RISES] = [17, 15];
/** A signal fire's smoke is this much bigger. */
const BIG = 1.8;
/** Seconds for a windmill's sails to go right round in a breeze. Each one crosses the sun for a moment every quarter of that. */
const TURN = 18;
/** Seconds for a lighthouse's beams to go right round. There are two, so one comes past every half of that. */
const SWEEP = 26;
/** How long a beam is, and how wide at its far end, in blocks. */
const [BEAM, SPREAD] = [70, 7];

const ease = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
/** How strongly the lamps of beacons and lighthouses shine, from 0 by day to 1 at night. `bright` is how bright it is outdoors. */
export const lampsAt = (bright: number): number => 1 - ease(0.45, 0.85, bright);
/** How far round a windmill's sails have gone after this step, in radians. They turn faster in a storm, but never much. */
export const turnSails = (turned: number, dt: number, wind: number): number => (turned + (dt * Math.PI * 2 * Math.min(1.8, 0.6 + 0.4 * wind)) / TURN) % (Math.PI * 2);

/** Four sails that turn in the plane of x and y, 9 blocks long, around 0. */
function sailShapes(): { spars: BoxGeometry; cloth: BoxGeometry } {
  const [spars, cloth]: [BoxGeometry[], BoxGeometry[]] = [[], []];
  for (let i = 0; i < 4; i++) {
    const turned = (shape: BoxGeometry) => shape.rotateZ((i * Math.PI) / 2);
    spars.push(turned(new BoxGeometry(0.34, 9.4, 0.3).translate(0, 4.7, 0)), turned(new BoxGeometry(0.14, 7, 0.14).translate(2.1, 6, -0.08)));
    for (let y = 2.6; y < 9.6; y += 1.15) spars.push(turned(new BoxGeometry(2.2, 0.12, 0.12).translate(1.05, y, -0.08)));
    // A little off square, as if the wind were filling it.
    cloth.push(turned(new BoxGeometry(1.95, 6.9, 0.07).rotateY(-0.16).translate(1.14, 6, 0.1)));
  }
  spars.push(new BoxGeometry(0.9, 0.9, 0.7));
  return { spars: mergeGeometries(spars)! as BoxGeometry, cloth: mergeGeometries(cloth)! as BoxGeometry };
}

const SMOKE_PLACE = /* glsl */ `
attribute vec3 from;
// Which puff it is from 0 to 1, how big the fire is, and a number of its own.
attribute vec3 kind;
uniform float clock, wind, near, far;
varying vec2 vAt;
varying float vFade, vOwn, vAge;
void main() {
  float age = fract(clock / ${LASTS.toFixed(1)} + kind.x + kind.z);
  float high = ${RISES.toFixed(1)} * kind.y * (1.0 - pow(1.0 - age, 1.5));
  // It leans further over the higher it gets, and wanders slowly on the way.
  float lean = wind * 0.34 * high * high / (high + 5.0);
  vec3 at = from + vec3(lean + 0.5 * sin(kind.z * 40.0 + high * 0.4) * age, high, lean * 0.35 + 0.5 * cos(kind.z * 23.0 + high * 0.33) * age);
  vec4 seen = viewMatrix * vec4(at, 1.0);
  float size = kind.y * mix(0.55, 2.1, pow(age, 0.8));
  vFade = smoothstep(0.0, 0.07, age) * pow(1.0 - age, 1.25) * (1.0 - smoothstep(near, far, -seen.z))
    // Nobody walking through it is blinded by it.
    * smoothstep(1.0, 5.0, length(seen.xyz));
  vAt = position.xy * 2.0;
  vOwn = kind.x * 31.0 + kind.z * 17.0;
  vAge = age;
  seen.xy += position.xy * size * 2.0;
  gl_Position = projectionMatrix * seen;
}`;
const SMOKE_LOOK = /* glsl */ `
uniform vec3 light, shade;
uniform float thick;
varying vec2 vAt;
varying float vFade, vOwn, vAge;
void main() {
  // A soft round puff with a lumpy edge, lighter on top.
  float turn = atan(vAt.y, vAt.x);
  float edge = 0.82 + 0.1 * sin(turn * 3.0 + vOwn) + 0.06 * sin(turn * 5.0 - vOwn * 1.7);
  float much = 1.0 - smoothstep(edge * 0.35, edge, length(vAt));
  gl_FragColor = vec4(mix(shade, light, 0.5 + 0.5 * vAt.y), much * vFade * thick);
  if (gl_FragColor.a < 0.004) discard;
  #include <colorspace_fragment>
}`;

const GLOW_LOOK = /* glsl */ `
uniform vec3 tint;
uniform float much;
varying vec2 vAt;
void main() {
  float near = max(0.0, 1.0 - length(vAt));
  gl_FragColor = vec4(tint, much * (0.55 * pow(near, 2.5) + 0.45 * pow(near, 9.0)));
  #include <colorspace_fragment>
}`;
const GLOW_PLACE = /* glsl */ `
uniform float size;
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.0;
  vec4 seen = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // A little nearer than the lamp, so that the lamp's own room doesn't cut it in half.
  seen.xyz *= 1.0 - min(0.5, 2.6 / max(1.0, length(seen.xyz)));
  seen.xy += position.xy * size;
  gl_Position = projectionMatrix * seen;
}`;
const BEAM_PLACE = /* glsl */ `
varying float vOut;
varying vec3 vSide, vSeen;
void main() {
  vOut = uv.y;
  vSide = normalize(normalMatrix * normal);
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vSeen = seen.xyz;
  gl_Position = projectionMatrix * seen;
}`;
const BEAM_LOOK = /* glsl */ `
uniform vec3 tint;
uniform float much;
varying float vOut;
varying vec3 vSide, vSeen;
void main() {
  // Brightest through its middle, and it thins out towards the far end and right in front of the eyes.
  float through = pow(abs(dot(normalize(vSide), normalize(vSeen))), 2.0);
  gl_FragColor = vec4(tint, much * through * pow(1.0 - vOut, 1.6) * smoothstep(2.0, 16.0, length(vSeen)));
  #include <colorspace_fragment>
}`;

/** A cone that opens out along x, with no ends. Its uv runs from 0 at the lamp to 1 at the far end. */
function beamShape(): PlaneGeometry {
  const shape = new PlaneGeometry(1, 1, 18, 8);
  const [where, out] = [shape.getAttribute('position'), shape.getAttribute('uv')];
  const normals = shape.getAttribute('normal');
  for (let i = 0; i < where.count; i++) {
    const [turn, along] = [out.getX(i) * Math.PI * 2, out.getY(i)];
    const wide = 0.5 + (SPREAD - 0.5) * along;
    where.setXYZ(i, 1.2 + along * BEAM, Math.sin(turn) * wide, Math.cos(turn) * wide);
    normals.setXYZ(i, 0, Math.sin(turn), Math.cos(turn));
  }
  return shape;
}

const TINTS = { beacon: '#ff9a3c', lighthouse: '#ffe2a0' } as const;
/** How wide each lamp's glow is, in blocks. */
const SIZES = { beacon: 17, lighthouse: 20 } as const;

/** Give it to createLandView, so it knows which chunks are drawn. */
export function createLandmarksView(scene: Scene, world: World, effects: Effects) {
  const found = new Map<string, Signs>();
  let changed = true;

  const puff = new PlaneGeometry(1, 1);
  const smoke = new InstancedBufferGeometry();
  smoke.index = puff.index;
  smoke.setAttribute('position', puff.getAttribute('position'));
  const from = new InstancedBufferAttribute(new Float32Array(FIRES * PUFFS * 3), 3);
  const kind = new InstancedBufferAttribute(new Float32Array(FIRES * PUFFS * 3), 3);
  smoke.setAttribute('from', from).setAttribute('kind', kind);
  const smokeLook = new ShaderMaterial({
    vertexShader: SMOKE_PLACE, fragmentShader: SMOKE_LOOK, transparent: true, depthWrite: false, blending: NormalBlending,
    uniforms: { clock: { value: 0 }, wind: { value: 1 }, near: { value: 1 }, far: { value: 2 }, light: { value: new Color() }, shade: { value: new Color() }, thick: { value: 0 } },
  });
  const plumes = new Mesh(smoke, smokeLook);
  plumes.frustumCulled = false;
  plumes.visible = false;
  // After the water, which is see-through too.
  plumes.renderOrder = 3;
  scene.add(plumes);

  const { spars, cloth } = sailShapes();
  const [wood, canvas] = ['#7a5638', '#efe3c8'].map((color) => fadeIntoSky(new MeshLambertMaterial({ color, side: DoubleSide })));
  const mills = new Map<string, { all: Group; turns: Group }>();
  let turned = 0;
  let last: number | null = null;

  const [glowShape, coneShape] = [new PlaneGeometry(1, 1), beamShape()];
  const lamps = new Map<string, { all: Group; glow: ShaderMaterial; beams: Group | null; beam: ShaderMaterial | null; lamp: Lamp }>();
  const shining = (vertexShader: string, fragmentShader: string, tint: string) => new ShaderMaterial({ vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { tint: { value: new Color(tint) }, much: { value: 0 }, size: { value: 1 } } });

  const nameOf = ({ x, y, z }: Place) => `${x},${y},${z}`;
  /** Adds what's new and takes away what's gone. */
  function keep<T extends Place, Shown extends { all: Group }>(shown: Map<string, Shown>, wanted: readonly T[], make: (one: T) => Shown, drop: (one: Shown) => void = () => {}): void {
    const names = new Set(wanted.map(nameOf));
    for (const [name, one] of shown) if (!names.has(name)) { scene.remove(one.all); drop(one); shown.delete(name); }
    for (const one of wanted) if (!shown.has(nameOf(one))) {
      const made = make(one);
      made.all.position.set(one.x, one.y, one.z);
      scene.add(made.all);
      shown.set(nameOf(one), made);
    }
  }
  const makeMill = ({ along }: Mill) => {
    const [all, turns] = [new Group(), new Group()];
    for (const mesh of [new Mesh(spars, wood), new Mesh(cloth, canvas)]) { mesh.castShadow = mesh.receiveShadow = true; turns.add(mesh); }
    all.add(turns);
    if (along) all.rotation.y = Math.PI / 2;
    return { all, turns };
  };
  const makeLamp = (lamp: Lamp) => {
    const all = new Group();
    const glow = shining(GLOW_PLACE, GLOW_LOOK, TINTS[lamp.kind]);
    glow.uniforms.size!.value = SIZES[lamp.kind];
    const halo = new Mesh(glowShape, glow);
    halo.frustumCulled = false;
    halo.renderOrder = 4;
    all.add(halo);
    if (lamp.kind === 'beacon') return { all, glow, beams: null, beam: null, lamp };
    const beam = shining(BEAM_PLACE, BEAM_LOOK, TINTS.lighthouse);
    const beams = new Group().add(...[0, Math.PI].map((turn) => { const cone = new Mesh(coneShape, beam); cone.rotation.set(0, turn, -0.03); cone.renderOrder = 4; return cone; }));
    all.add(beams);
    return { all, glow, beams, beam, lamp };
  };

  /** Fills in every puff, nearest fires first. */
  function light(eye: Place): void {
    const far = (one: Fire) => Math.hypot(one.x - eye.x, one.z - eye.z);
    const all = [...found.values()].flatMap(({ fires }) => fires).sort((a, b) => far(a) - far(b));
    // A fire on the edge of two chunks is found in both.
    const fires = all.filter((one, i) => !all.slice(0, i).some((other) => Math.hypot(one.x - other.x, one.z - other.z) < 4)).slice(0, FIRES);
    fires.forEach((fire, i) => {
      const own = Math.abs(Math.sin(fire.x * 12.9898 + fire.z * 78.233) * 43758.5453) % 1;
      for (let k = 0; k < PUFFS; k++) {
        from.setXYZ(i * PUFFS + k, fire.x, fire.y, fire.z);
        kind.setXYZ(i * PUFFS + k, k / PUFFS, fire.big ? BIG : 1, own);
      }
    });
    smoke.instanceCount = fires.length * PUFFS;
    plumes.visible = fires.length > 0;
    from.needsUpdate = kind.needsUpdate = true;
  }

  const [white, grey, black] = [new Color(), new Color(), new Color(0, 0, 0)];
  const away = new Vector3();
  return {
    /** For checking how fast things move. */
    get sails() { return turned; },
    drew(cx: number, cz: number): void {
      const signs = signsIn(world, cx, cz);
      const before = found.get(`${cx},${cz}`);
      if (!before && !signs.fires.length && !signs.mills.length && !signs.lamps.length) return;
      found.set(`${cx},${cz}`, signs);
      changed = true;
    },
    dropped(key: string): void { if (found.delete(key)) changed = true; },
    /** `clock` is in seconds. `near` and `far` are where the haze starts and ends, and `fall` is how hard it's raining. */
    draw(eye: Place, clock: number, moment: Pick<Moment, 'bright' | 'colours'>, { near, far, wind, fall }: { near: number; far: number; wind: number; fall: number }): void {
      if (changed) {
        changed = false;
        light(eye);
        const all = [...found.values()];
        keep(mills, all.flatMap((one) => one.mills), makeMill);
        keep(lamps, all.flatMap((one) => one.lamps), makeLamp, ({ glow, beam }) => { glow.dispose(); beam?.dispose(); });
      }
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, clock - last));
      last = clock;
      turned = turnSails(turned, dt, effects.reduced ? 0 : wind);
      const { uniforms } = smokeLook;
      white.setRGB(...moment.colours.cloud, SRGBColorSpace);
      grey.setRGB(...moment.colours.cloudShade, SRGBColorSpace);
      uniforms.light!.value.copy(grey).lerp(white, 0.35);
      uniforms.shade!.value.copy(grey).lerp(black, 0.3);
      uniforms.clock!.value = clock;
      uniforms.wind!.value = effects.reduced ? 0.6 : Math.min(3, wind);
      [uniforms.near!.value, uniforms.far!.value] = [near, far];
      uniforms.thick!.value = (effects.reduced ? 0.55 : 0.85) * (1 - 0.4 * fall);
      for (const { turns } of mills.values()) turns.rotation.z = -turned;
      const shine = lampsAt(moment.bright);
      for (const { all, glow, beams, beam } of lamps.values()) {
        all.visible = shine > 0.01;
        // Light carries further through haze than anything else, and then fades out too.
        const clear = 1 - ease(near * 1.2, far * 1.15, away.set(eye.x, eye.y, eye.z).distanceTo(all.position));
        glow.uniforms.much!.value = shine * clear;
        if (beams && beam) {
          // With effects reduced, it points one way.
          beams.rotation.y = effects.reduced ? 0.6 : -(clock / SWEEP) * Math.PI * 2;
          beam.uniforms.much!.value = 0.42 * shine * clear;
        }
      }
    },
  };
}
