import {
  Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three';
import type { World } from '../world/world';
import { drawWorld } from './blocks';

export interface View {
  draw(eye: { x: number; y: number; z: number }, yaw: number, pitch: number): void;
}

export function createView(canvas: HTMLCanvasElement, world: World): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const sky = new Color('#a9cfe8');
  const scene = new Scene();
  scene.background = sky;
  scene.fog = new Fog(sky, 40, 110);

  const camera = new PerspectiveCamera(75, 1, 0.05, 200);
  camera.rotation.order = 'YXZ';

  scene.add(new HemisphereLight('#dcecff', '#8d8a6a', 2.1));
  const sun = new DirectionalLight('#fff1d6', 2.6);
  const middle = world.size / 2;
  sun.target.position.set(middle, 12, middle);
  sun.position.set(middle + 40, 72, middle + 27);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  // Far enough to shade the corners.
  const reach = world.size * 0.75;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 160 });
  scene.add(sun, sun.target);

  scene.add(drawWorld(world));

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
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.set(pitch, yaw, 0);
      renderer.render(scene, camera);
    },
  };
}
