import {
  BoxGeometry, Color, DirectionalLight, Fog, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer,
} from 'three';
import { blocks, SIZE } from '../world/testArea';
import { grassTexture, stoneTexture, woodTexture } from './textures';

export interface View {
  draw(eye: { x: number; y: number; z: number }, yaw: number, pitch: number): void;
}

export function createView(canvas: HTMLCanvasElement): View {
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
  sun.position.set(30, 45, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 120 });
  scene.add(sun);

  const grass = grassTexture();
  grass.repeat.set(SIZE * 2, SIZE * 2);
  const ground = new Mesh(new PlaneGeometry(SIZE * 2, SIZE * 2), new MeshLambertMaterial({ map: grass }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const cube = new BoxGeometry(1, 1, 1);
  const looks = { stone: stoneTexture(), wood: woodTexture() };
  for (const material of ['stone', 'wood'] as const) {
    const mine = blocks.filter((b) => b.material === material);
    const mesh = new InstancedMesh(cube, new MeshLambertMaterial({ map: looks[material] }), mine.length);
    mine.forEach((b, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(b.x + 0.5, b.y + 0.5, b.z + 0.5)));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }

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
