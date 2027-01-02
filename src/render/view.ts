import {
  BoxGeometry, Color, DirectionalLight, EdgesGeometry, Fog, HemisphereLight, LineBasicMaterial, LineSegments, PCFShadowMap,
  PerspectiveCamera, Scene, ShaderChunk, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { STEP } from '../core/loop';
import type { Friend } from '../core/online/guest';
import tuning from '../data/tuning.json';
import type { Ballistas } from '../players/ballista';
import { isUnder } from '../players/breath';
import type { Plan, Struck } from '../players/build';
import { type Blows, type Fight, type Foe, isHandheld } from '../players/fight';
import type { Spot } from '../players/ready';
import type { Blast, Tnt } from '../players/tnt';
import { RANGES } from '../players/view';
import { BLOCK } from '../world/blocks';
import { blockIndex, CHUNK, HEIGHT } from '../world/generate';
import type { Light } from '../world/light';
import { isPlant } from '../world/materials';
import { type Heartstone, TALL } from '../world/heartstone';
import type { Raider } from '../world/raiders';
import type { World } from '../world/world';
import type { Collapses, Happenings } from '../world/falling';
import { createLandmarksView } from './landmarks';
import { createBallistaView } from './ballista';
import { brightness, createLandView, formShape, isLeafy, isRound, roundSides, setOutdoors } from './blocks';
import { createCollapseView } from './collapse';
import { type Moment, momentAt } from './day';
import { TIPPED } from './down';
import type { Effects } from './effects';
import { createFightView } from './fight';
import type { Held } from './hands';
import { createFollow, PACES } from './follow';
import { createGhost } from './ghost';
import { createReadyView } from './ready';
import { createBars } from './bars';
import { createHeartView } from './heartstone';
import { createFriendsView, createRaidersView } from './raiders';
import type { Settings } from './settings';
import { createSky, NOW, SKY_UNIFORMS } from './sky';
import { stormAir, stormy, type Weather } from './storms';
import { createTntView } from './tnt';
import { createWeatherView } from './weather';
import { clearOfLeaves, setWind } from './wind';

/** How many degrees wider the view gets when sprinting. */
const WIDER = 7;
/** Shadows are drawn this far from the player, in blocks. */
const SHADOWS = 64;
const SHADOW_PIXELS = 2048;
/** How far the sun or moon moves before shadows are drawn from the new place, in radians. */
const TURNS = 0.0015;
/** How much light comes from the whole sky in the middle of the day. */
const FULL_DAY = momentAt(tuning.dayMinutes * 30, tuning).ambient;
/** The haze under water, in daylight. */
const WATERY = '#2f6f8c';
/** Each takes a few milliseconds. One a frame avoids a hitch, and is far more than walking needs. */
const CHUNKS_PER_FRAME = 1;
/** How far the land is drawn before a world opens, in chunks. */
const FIRST = 8;
/** The haze never comes closer than this, in blocks, and rolls back this many blocks a second. */
const [HAZE, ROLLS] = [48, 50];

// Three.js measures haze straight ahead, so land at the sides of the screen looks nearer than it is, and hills pop
// into view there. This measures the real distance.
const AHEAD = '- mvPosition.z';
if (!ShaderChunk.fog_vertex.includes(AHEAD)) throw new Error('Three.js changed how it draws haze: check the fix in view.ts');
ShaderChunk.fog_vertex = ShaderChunk.fog_vertex.replace(AHEAD, 'length( mvPosition.xyz )');

interface Place { x: number; y: number; z: number }

export interface View {
  /**
   * `target` is the block to outline, if any, and `plan` is a shaped block to show before it's placed. `ahead` is how far
   * we are towards the next step, in seconds. `up` is false while the player's hands are out of sight.
   * `time` is in seconds since the first sunrise: see day.ts. `tip` is how far the view has tipped onto its side, from 0 to 1.
   */
  draw(eye: Place, yaw: number, pitch: number, target: Place | null, plan: Plan | null, ahead: number, up: boolean, time: number, tip: number): void;
  /** Call every frame, before `draw`, with the ready-made building they're about to put down, if any. */
  offer(spot: Spot | null, time: number): void;
  /** Call after a block changes. */
  changed(block: Place): void;
  /** Call with the chunks whose light has changed: see Light. */
  relit(chunks: readonly [number, number][]): void;
  /** Call every step, with what has just fallen, landed and blown up. */
  step(dt: number, happened: Happenings, blasts: readonly Blast[]): void;
  /** Call every step, with the block the player has just hit, if any, and every block that's cracked from being hit. */
  dug(struck: Struck | null, dug: readonly Struck[]): void;
  /** A little dust from the top of a block, as a hint. */
  hint(at: { x: number; y: number; z: number; block: number }): void;
  /** Call every step, with whether the player is sprinting. */
  running(dt: number, fast: boolean): void;
  /** Call every step, with the weapon or tool that's out, what it did and how much the player was hurt. */
  fought(dt: number, weapon: Held | null, blows: Blows, hurt: number): void;
}

export function createView(canvas: HTMLCanvasElement, world: World, light: Light, collapses: Collapses, tnt: Tnt, heart: Heartstone, fight: Fight, ballistas: Ballistas, dummies: readonly Foe[], raiders: readonly Raider[], weather: Weather, effects: Effects, settings: Settings, start: { x: number; z: number }, friends: readonly Friend[] | null = null): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const sky = createSky(renderer);
  // Solid haze before the land runs out, so new land is never seen arriving. It rolls back as the land behind it gets ready.
  const air = { colour: NOW.low, near: HAZE * 0.5, far: HAZE };
  /** Where the haze ends on a fine day. */
  let clearTo = HAZE;
  let hazeAt = -Infinity;
  const spread = (land: number, time: number) => {
    const ready = Math.max(HAZE, land - 1);
    // Steadily outwards, and quickly inwards if the land can't keep up.
    const passed = Math.min(0.1, Math.max(0, time - hazeAt));
    hazeAt = time;
    clearTo = ready > clearTo ? Math.min(ready, clearTo + passed * ROLLS) : ready;
  };
  const underwater = { colour: new Color(WATERY), near: 0, far: 18 };
  const fog = new Fog(NOW.low, air.near, air.far);
  scene.fog = fog;
  const lookThrough = (through: typeof air) => {
    const { colour, near, far } = through;
    fog.color = colour;
    scene.background = through === air ? sky.picture : colour;
    SKY_UNIFORMS.skyOpen.value = through === air ? 1 : 0;
    fog.near = near;
    fog.far = far;
  };

  const camera = new PerspectiveCamera(settings.view.sees, 1, 0.05, RANGES.far.most * CHUNK * 1.5);
  camera.rotation.order = 'YXZ';

  const ambient = new HemisphereLight();
  scene.add(ambient);
  /** The sun in the day, and the moon at night. */
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_PIXELS, SHADOW_PIXELS);
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -SHADOWS, right: SHADOWS, top: SHADOWS, bottom: -SHADOWS, near: 1, far: 240 });
  scene.add(sun, sun.target);

  // The sun follows the player, in steps of one shadow pixel so that shadow edges don't shimmer.
  const [toLight, across, along] = [new Vector3(), new Vector3(), new Vector3()];
  const pixel = (SHADOWS * 2) / SHADOW_PIXELS;
  const moveSun = (eye: { x: number; y: number; z: number }) => {
    const at = new Vector3(eye.x, eye.y, eye.z);
    const snap = (way: Vector3) => Math.round(at.dot(way) / pixel) * pixel;
    sun.target.position.set(0, 0, 0).addScaledVector(across, snap(across)).addScaledVector(along, snap(along))
      .addScaledVector(toLight, at.dot(toLight));
    sun.position.copy(sun.target.position).addScaledVector(toLight, 120);
  };
  let moment: Moment;
  const setTime = (time: number) => {
    moment = stormy(momentAt(time, tuning), weather.storm, weather.shares);
    const { colours, bright } = moment;
    sky.set(moment);
    ambient.color.setRGB(...colours.above, SRGBColorSpace);
    ambient.groundColor.setRGB(...colours.below, SRGBColorSpace);
    ambient.intensity = moment.ambient;
    sun.color.setRGB(...colours.light, SRGBColorSpace);
    sun.intensity = moment.strength;
    underwater.colour.set(WATERY).multiplyScalar(bright);
    setOutdoors(bright, moment.ambient / FULL_DAY);
    // For the same reason, the light turns in tiny steps too, each moving a shadow by less than a pixel.
    const way = new Vector3(...(moment.by === 'sun' ? moment.toSun : moment.toMoon));
    if (toLight.lengthSq() && way.angleTo(toLight) < TURNS) return;
    toLight.copy(way);
    across.set(0, 1, 0).cross(toLight).normalize();
    along.crossVectors(toLight, across);
  };

  const far = createLandmarksView(scene, world, effects);
  const land = createLandView(world, light, far);
  scene.add(land.group);
  // The rest arrives while the player looks around, so seeing further doesn't make a world slower to open.
  air.far = land.follow(start.x, start.z, Math.min(FIRST, settings.view.far), Infinity) - 1;
  air.near = air.far * 0.5;

  // Slightly bigger than a block, so the lines don't sink into it.
  const onLeaves = { value: 0 };
  const edges = (x: number, y: number, z: number, color: string) =>
    new LineSegments(new EdgesGeometry(new BoxGeometry(x, y, z)), clearOfLeaves(new LineBasicMaterial({ color }), onLeaves));
  // A dark line around the block, and a light one just inside each side, so one of them shows whatever the colour.
  // The light ones also stay in sight in a corner, where the blocks next door hide the dark one.
  const [out, inset] = [1.004, 0.975];
  const outline = edges(out, out, out, '#1b1b1b').add(
    edges(out, inset, inset, '#f2f2f2'), edges(inset, out, inset, '#f2f2f2'), edges(inset, inset, out, '#f2f2f2'),
  );
  outline.visible = false;
  scene.add(outline);

  // Rounding can put a speck of dust just inside a wall, where it's dark. Then it's as bright as the space above.
  const brightAt = (x: number, y: number, z: number): number => {
    const at = world.isSolid(x, y, z) ? y + 1 : y;
    return at < 0 || at >= HEIGHT ? 1 : brightness(light.chunk(x >> 4, z >> 4)[blockIndex(x & 15, at, z & 15)]!);
  };
  const falls = createCollapseView(scene, land.faces, formShape, world.isSolid, (x, y, z) => isLeafy(world.get(x, y, z)), brightAt, { has: (x, y, z, form) => isRound(world.get(x, y, z), form), sides: (cells) => roundSides(world, cells), changes: () => land.changes }, air, effects);
  const bangs = createTntView(scene, tuning.blastRadius, effects, land.faces(BLOCK.tnt), brightAt);
  const ghost = createGhost(scene, world);
  const readyView = createReadyView(scene);
  const stone = createHeartView(scene, world, tuning.heartGround, air, effects);
  const blades = createFightView(scene, camera, fight, dummies, brightAt);
  const crowd = createRaidersView(scene, raiders, brightAt);
  /** The other players, in a shared world. */
  const others = friends && createFriendsView(scene, friends, brightAt);
  const storm = createWeatherView(scene, sky.add, (x, z) => {
    const cells = world.chunk(x >> 4, z >> 4);
    for (let y = HEIGHT - 1; y >= 0; y--) { const block = cells[blockIndex(x & 15, y, z & 15)]!; if (block !== BLOCK.air && !isPlant(block)) return y + 1; }
    return 0;
  }, weather);
  const bows = createBallistaView(scene, ballistas, brightAt, air);
  const bars = createBars(scene, settings.shows, world.boxes);
  let cracked: readonly Struck[] = [];
  /** How hard the view is shaking. */
  let shake = 0;
  /** A small nudge of the view from a hit, which settles again. */
  let kick = 0;
  /** How much of a sprint the view shows, from 0 to 1. */
  let rush = 0;
  /** Seconds played, for shaking the view, moving the clouds and the wind. */
  let clock = 0;
  /** When to stop keeping a chain of TNT calm. */
  let calmUntil = 0;
  const seen = new Vector3();
  const follow = createFollow(world.isSolid);

  const fit = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', fit);
  fit();

  return {
    changed: ({ x, z }) => land.changed(x, z),
    relit: (chunks) => land.relit(chunks),
    dug(struck, all) {
      if (struck) falls.chip(struck);
      // Cracks are drawn on a block's sides, and a ballista hasn't any.
      cracked = all.filter(({ block }) => block !== BLOCK.ballista);
    },
    hint: (at) => falls.trickle(at),
    step(dt, happened, blasts) {
      for (const block of [...happened.fell, ...happened.broken, ...blasts.flatMap((b) => b.gone)]) land.changed(block.x, block.z);
      falls.show(happened);
      const fresh = bangs.show(blasts);
      for (const blast of blasts) falls.blast(blast, fresh);
      falls.step(dt, collapses);
      bangs.step(dt, tnt.fuses);
      // Blasts and heavy landings nearby shake the view a little.
      let jolt = 0;
      // More TNT is about to go beside it, so this is a chain, and its first blast counts too.
      const chain = (!fresh && blasts.length > 0) || blasts.some(({ at }) => tnt.fuses.some((f) => Math.hypot(f.x - at.x, f.y - at.y, f.z - at.z) <= tuning.blastRadius * 2));
      if (chain) calmUntil = clock + 1;
      // As far as a blast throws the player: see throwPlayer.
      if ((effects.reduced || clock < calmUntil) && blasts.some(({ at }) => Math.hypot(at.x - seen.x, at.y - seen.y, at.z - seen.z) < tuning.blastRadius * 2 + 2)) {
        follow.thrown(clock, effects.reduced ? PACES.reduced : PACES.chain);
      }
      for (const { at } of blasts) jolt += (fresh ? 1500 : 150) / (60 + ((at.x - seen.x) ** 2 + (at.y - seen.y) ** 2 + (at.z - seen.z) ** 2));
      for (const { x, y, z, force } of happened.landed) jolt += force / (20 + ((x - seen.x) ** 2 + (y - seen.y) ** 2 + (z - seen.z) ** 2) * 2);
      shake = Math.min(1, shake * Math.exp(-7 * dt) + jolt * 0.06);
      clock += dt;
      storm.step(dt);
    },
    running(dt, fast) {
      rush += (Number(fast) - rush) * (1 - Math.exp(-8 * dt));
    },
    fought(dt, weapon, blows, hurt) {
      blades.step(dt, weapon, blows);
      crowd.step(dt);
      others?.step(dt);
      bars.step(dt, [...dummies, ...raiders]);
      if (blows.hits.some((hit) => isHandheld(hit.with))) kick += 0.012;
      if (blows.shot) kick += 0.008 * blows.shot;
      kick = Math.min(0.05, kick + hurt * 0.004) * Math.exp(-11 * dt);
    },
    offer: readyView.show,
    draw(eye, yaw, pitch, target, plan, ahead, up, time, tip) {
      setTime(time);
      ghost.show(plan);
      seen.set(eye.x, eye.y, eye.z);
      outline.visible = target !== null;
      onLeaves.value = Number(target !== null && isLeafy(world.get(target.x, target.y, target.z)));
      // All of the Heartstone is outlined together.
      const whole = target && heart.at && world.get(target.x, target.y, target.z) === BLOCK.heartstone ? heart.at : null;
      if (whole) {
        outline.scale.set(1, TALL, 1);
        outline.position.set(whole.x + 0.5, whole.y + TALL / 2, whole.z + 0.5);
      } else if (target) {
        // Just big enough for its shape.
        const boxes = world.form(target.x, target.y, target.z) ? world.boxes(target.x, target.y, target.z) : [];
        const [low, high] = [[0, 1, 2].map((i) => Math.max(0, Math.min(16, ...boxes.map((box) => box[i]!))) / 16), [3, 4, 5].map((i) => Math.min(16, Math.max(0, ...boxes.map((box) => box[i]!))) / 16)];
        const [from, to] = boxes.length ? [low, high] : [[0, 0, 0], [1, 1, 1]];
        outline.scale.set(to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!);
        outline.position.set(target.x + (from[0]! + to[0]!) / 2, target.y + (from[1]! + to[1]!) / 2, target.z + (from[2]! + to[2]!) / 2);
      }
      // Bright red blocks would flash in and out behind the smoke.
      land.calm(effects.reduced ? 'reduced' : clock < calmUntil ? 'chain' : 'usual');
      spread(land.follow(eye.x, eye.z, settings.view.far, CHUNKS_PER_FRAME), performance.now() / 1000);
      const gale = stormAir(weather.storm, weather.shares, clearTo);
      [air.near, air.far] = [gale.near, gale.far];
      setWind(effects.reduced ? 0 : tuning.wind * gale.wind, effects.reduced ? 0 : weather.storm.fall * weather.shares.sea, clock + ahead);
      moveSun(eye);
      const from = follow.from(eye, clock + ahead);
      const under = isUnder(from.x, from.y, from.z, world.isWater);
      lookThrough(under ? underwater : air);
      storm.draw(seen, time, moment.bright, effects.reduced, under);
      far.draw(from, clock + ahead, moment, { near: air.near, far: air.far, wind: gale.wind, fall: weather.storm.fall });
      camera.position.set(from.x, from.y, from.z);
      // Shaking or jolting the view over and over makes the edge between white snow and dark trees flicker.
      const still = effects.reduced || clock < calmUntil;
      const sway = still ? 0 : shake * 0.01 * tuning.collapseShake;
      const nudge = still ? 0 : kick;
      camera.rotation.set(pitch + nudge + Math.sin(clock * 53) * sway, yaw + Math.sin(clock * 41) * sway, nudge * 0.6 + (still ? 0 : blades.lean) + tip * TIPPED + Math.sin(clock * 37) * sway);
      const fov = settings.view.sees + (effects.reduced ? 0 : rush * WIDER);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      blades.draw(clock + ahead, ahead, up, settings.view.sees, !effects.reduced);
      crowd.draw(ahead / STEP);
      others?.draw(ahead / STEP, eye);
      bows.draw(camera.position, yaw, pitch);
      bars.draw(ahead / STEP, camera, innerHeight);
      falls.draw(collapses, cracked, ahead, canvas.height, moment.bright);
      bangs.draw(tnt.fuses, ahead / STEP);
      stone.draw(heart, camera.position, clock + ahead);
      sky.paint(camera, clock);
      renderer.render(scene, camera);
    },
  };
}
