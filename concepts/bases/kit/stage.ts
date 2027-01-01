// The sky, the sun and the camera: everything around a build when it's shown off.
import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, DirectionalLight, Float32BufferAttribute, Fog, Group, HemisphereLight,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Points, PointsMaterial, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import type { Build } from './grid';
import { draw, materials } from './draw';

export type Mood = 'day' | 'evening' | 'plain' | 'inside';
const MOODS = {
  day: { top: '#4f8fd0', low: '#cfe2ee', sun: '#ffe9c4', strength: 3.3, above: '#cfe3ff', below: '#9a8f72', fill: 1.75, lamp: 0.55, height: 0.85, way: 0.75, fog: '#cfe0ea' },
  evening: { top: '#46639c', low: '#f3bd8c', sun: '#ffb673', strength: 3.3, above: '#a9bce6', below: '#846a5c', fill: 1.35, lamp: 1.5, height: 0.42, way: 0.95, fog: '#dcb79c' },
  inside: { top: '#23272e', low: '#23272e', sun: '#ffe2bd', strength: 2.1, above: '#c9d4e8', below: '#8d7a63', fill: 1.55, lamp: 1.25, height: 0.9, way: 0.35, fog: '#23272e' },
  plain: { top: '#e9e4d8', low: '#e9e4d8', sun: '#fff0d8', strength: 3.1, above: '#eef3ff', below: '#a89c84', fill: 1.9, lamp: 0.55, height: 0.95, way: 0.7, fog: '#e9e4d8' },
};

export interface Shot { /** Where to look, in blocks. */ at: [number, number, number]; /** Degrees round from the south, and up from level. */ turn: number; up: number; far: number; wide?: number }

export function createStage(canvas: HTMLCanvasElement, { shadows = 4096 } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.5, 2500);
  const paint = materials();
  const hemisphere = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadows, shadows);
  sun.shadow.normalBias = 0.05;
  sun.shadow.bias = -0.0004;
  scene.add(hemisphere, sun, sun.target);

  const sky = new Mesh(new SphereGeometry(2000, 32, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { high: { value: new Color() }, low: { value: new Color() }, sun: { value: new Vector3() }, glow: { value: new Color() }, even: { value: 0 } },
    vertexShader: 'varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 way; uniform vec3 high, low, sun, glow; uniform float even;
      void main() { float up = pow(clamp(way.y * 1.5 + 0.06, 0.0, 1.0), 0.62); vec3 c = mix(low, high, up * (1.0 - even));
        float near = max(0.0, dot(normalize(way), sun)); c += glow * (pow(near, 5.0) * 0.16 + pow(near, 60.0) * 0.35) * (1.0 - even);
        gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>
      }`.replace('#include', '\n#include'),
  }));
  sky.frustumCulled = false;
  scene.add(sky);
  const clouds = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: 0.9 }), 260);
  clouds.frustumCulled = false;
  scene.add(clouds);
  {
    const m = new Matrix4();
    let n = 0;
    const r = (i: number) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
    for (let c = 0; c < 26; c++) {
      const [a, far, high] = [(c / 26) * Math.PI * 2 + r(c) * 0.2, 520 + r(c + 50) * 620, 150 + r(c + 90) * 170];
      for (let i = 0; i < 10; i++) {
        const size = 18 + r(c * 10 + i) * 34;
        m.makeScale(size * 1.7, 8 + r(i + c * 7) * 9, size).setPosition(Math.cos(a) * far + (r(c * 31 + i) - 0.5) * 120, high + (r(c * 17 + i * 3) - 0.5) * 15, Math.sin(a) * far + (r(c * 13 + i) - 0.5) * 70);
        clouds.setMatrixAt(n++, m);
      }
    }
    clouds.count = n;
  }

  const spot = document.createElement('canvas');
  spot.width = spot.height = 64;
  const ctx = spot.getContext('2d')!;
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,205,130,1)'); fade.addColorStop(0.25, 'rgba(255,160,70,.42)'); fade.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64);
  const haloPicture = new CanvasTexture(spot);

  let shown = new Group();
  scene.add(shown);

  function light(mood: Mood, middle: Vector3, reach: number) {
    const m = MOODS[mood];
    hemisphere.color.set(m.above); hemisphere.groundColor.set(m.below); hemisphere.intensity = m.fill;
    sun.color.set(m.sun); sun.intensity = m.strength;
    const way = new Vector3(Math.sin(m.way) * Math.cos(m.height), Math.sin(m.height), Math.cos(m.way) * Math.cos(m.height));
    sun.position.copy(middle).addScaledVector(way, 400);
    sun.target.position.copy(middle);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 50, far: 800 });
    sun.shadow.camera.updateProjectionMatrix();
    const u = (sky.material as ShaderMaterial).uniforms;
    u.high!.value.set(m.top); u.low!.value.set(m.low); u.sun!.value.copy(way); u.glow!.value.set(m.sun); u.even!.value = mood === 'plain' || mood === 'inside' ? 1 : 0;
    clouds.visible = mood === 'day' || mood === 'evening';
    (clouds.material as MeshBasicMaterial).color.set(mood === 'evening' ? '#ffdcc2' : '#ffffff');
    scene.fog = mood === 'plain' || mood === 'inside' ? null : new Fog(m.fog, 90 + reach * 2.6, 260 + reach * 8);
    paint.lampLight.value = m.lamp;
  }

  return {
    renderer, scene, camera,
    /** Shows this build instead of whatever was there. Returns how many triangles it took. */
    show(build: Build, mood: Mood): number {
      scene.remove(shown);
      shown.traverse((o) => (o as Mesh).geometry?.dispose());
      shown = new Group();
      const { solid, cutOut, water, lamps } = draw(build);
      for (const [name, shape] of [['solid', solid], ['cutOut', cutOut], ['water', water]] as const) {
        if (!shape) continue;
        const mesh = new Mesh(shape, paint[name]);
        mesh.castShadow = name === 'solid';
        mesh.receiveShadow = true;
        shown.add(mesh);
      }
      if (lamps.length) {
        const dots = new BufferGeometry();
        dots.setAttribute('position', new Float32BufferAttribute(lamps.flatMap((l) => [l.x, l.y, l.z]), 3));
        shown.add(new Points(dots, new PointsMaterial({ map: haloPicture, size: mood === 'evening' ? 4.2 : 2.2, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: mood === 'evening' ? 0.85 : 0.5, fog: false })));
      }
      scene.add(shown);
      const { low, high } = build.bounds();
      const middle = new Vector3((low[0] + high[0]) / 2, 8, (low[2] + high[2]) / 2);
      light(mood, middle, Math.max(high[0] - low[0], high[2] - low[2]) * 0.72 + 6);
      return [solid, cutOut, water].reduce((n, s) => n + (s?.getIndex()?.count ?? 0) / 3, 0);
    },
    look({ at, turn, up, far, wide = 38 }: Shot) {
      const [a, e] = [(turn * Math.PI) / 180, (up * Math.PI) / 180];
      camera.fov = wide;
      camera.position.set(at[0] + Math.sin(a) * Math.cos(e) * far, at[1] + Math.sin(e) * far, at[2] + Math.cos(a) * Math.cos(e) * far);
      camera.lookAt(...at);
      camera.updateProjectionMatrix();
    },
    size(width: number, height: number, ratio = 1) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    render: () => renderer.render(scene, camera),
  };
}
