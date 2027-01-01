import {
  Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import tuning from '../data/tuning.json';
import { CHUNK } from '../world/generate';
import type { World } from '../world/world';
import { createLandView } from './blocks';

const VIEW = tuning.viewDistance;
/** Shadows are drawn this far from the player, in blocks. */
const SHADOWS = 64;
const SHADOW_PIXELS = 2048;
/** Each takes a few milliseconds. One a frame avoids a hitch, and is far more than walking needs. */
const CHUNKS_PER_FRAME = 1;

export interface View {
  draw(eye: { x: number; y: number; z: number }, yaw: number, pitch: number): void;
}

export function createView(canvas: HTMLCanvasElement, world: World, start: { x: number; z: number }): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const sky = new Color('#a9cfe8');
  const scene = new Scene();
  scene.background = sky;
  scene.fog = new Fog(sky, VIEW * CHUNK * 0.45, VIEW * CHUNK * 0.95);

  const camera = new PerspectiveCamera(75, 1, 0.05, VIEW * CHUNK * 1.5);
  camera.rotation.order = 'YXZ';

  scene.add(new HemisphereLight('#dcecff', '#8d8a6a', 2.1));
  const sun = new DirectionalLight('#fff1d6', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_PIXELS, SHADOW_PIXELS);
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -SHADOWS, right: SHADOWS, top: SHADOWS, bottom: -SHADOWS, near: 1, far: 240 });
  scene.add(sun, sun.target);

  // The sun follows the player, in steps of one shadow pixel so that shadow edges don't shimmer.
  const toSun = new Vector3(30, 45, 20).normalize();
  const across = new Vector3(0, 1, 0).cross(toSun).normalize();
  const along = new Vector3().crossVectors(toSun, across);
  const pixel = (SHADOWS * 2) / SHADOW_PIXELS;
  const moveSun = (eye: { x: number; y: number; z: number }) => {
    const at = new Vector3(eye.x, eye.y, eye.z);
    const snap = (way: Vector3) => Math.round(at.dot(way) / pixel) * pixel;
    sun.target.position.set(0, 0, 0).addScaledVector(across, snap(across)).addScaledVector(along, snap(along))
      .addScaledVector(toSun, at.dot(toSun));
    sun.position.copy(sun.target.position).addScaledVector(toSun, 120);
  };


  const land = createLandView(world, VIEW);
  scene.add(land.group);
  land.follow(start.x, start.z, Infinity);

  const fit = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', fit);
  fit();

  return {
    draw(eye, yaw, pitch) {
      land.follow(eye.x, eye.z, CHUNKS_PER_FRAME);
      moveSun(eye);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.set(pitch, yaw, 0);
      renderer.render(scene, camera);
    },
  };
}
