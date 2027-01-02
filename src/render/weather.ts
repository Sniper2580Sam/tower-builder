import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial,
  NearestFilter, PlaneGeometry, RedFormat, RepeatWrapping, type Scene, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { randomFrom } from '../world/noise';
import { type Bolt, boltAt, boltGlow, type Shares, type Weather } from './storms';

/** Rain, snow and dust fill a box this big around the player, in blocks, and start again on the other side. */
const BOX = new Vector3(40, 26, 40);
/** Where things would land is kept in a picture this wide, one dot for each column of blocks. It repeats across the world. */
const ROOFS = 64;
/** Which way the wind blows, as in wind.ts. */
const DOWNWIND = [0.8, 0.6] as const;
/** With effects reduced, this share of it falls. */
const THIN = 0.35;

interface Falling { kinds: (keyof Shares)[]; most: number; colour: string; solid: number; wide: number; long: number; blown: number; falls: number }
/** What comes down in each storm. `blown` and `falls` are in blocks a second, and `solid` is how well it hides what's behind. */
const FALLING: Falling[] = [
  { kinds: ['rain', 'sea'], most: 4500, colour: '#c3d2de', solid: 0.38, wide: 0.022, long: 0.85, blown: 5, falls: 21 },
  { kinds: ['blizzard'], most: 4500, colour: '#f2f6fa', solid: 0.85, wide: 0.085, long: 0.085, blown: 9, falls: 4 },
  { kinds: ['dust'], most: 4500, colour: '#9a6a42', solid: 0.42, wide: 0.035, long: 0.7, blown: 14, falls: 0.8 },
];

/**
 * The storm around the player: rain, snow or dust, and far lightning. `roofAt` is the height things land at in a column,
 * so none of it comes indoors or under water. `addToSky` puts something behind the land, among the clouds.
 */
export function createWeatherView(scene: Scene, addToSky: (thing: Mesh) => void, roofAt: (x: number, z: number) => number, weather: Weather) {
  const heights = new Uint8Array(ROOFS * ROOFS);
  const roofs = new DataTexture(heights, ROOFS, ROOFS, RedFormat);
  roofs.wrapS = roofs.wrapT = RepeatWrapping;
  roofs.magFilter = roofs.minFilter = NearestFilter;
  roofs.unpackAlignment = 1;
  const eyes = { value: new Vector3() };
  const shade = new Color();

  const sheets = FALLING.map(({ kinds, most, colour, solid, wide, long, blown, falls }, n) => {
    const flat = new PlaneGeometry(1, 1);
    const shape = new InstancedBufferGeometry();
    shape.setIndex(flat.getIndex()).setAttribute('position', flat.getAttribute('position'));
    shape.instanceCount = most;
    const random = randomFrom(n + 1);
    shape.setAttribute('start', new InstancedBufferAttribute(Float32Array.from({ length: most * 4 }, random), 4));
    const moves = new Vector3(DOWNWIND[0] * blown, -falls, DOWNWIND[1] * blown);
    const moved = new Vector3();
    const look = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: {
        eye: eyes, roofs: { value: roofs }, moved: { value: moved }, way: { value: moves.clone().normalize() }, size: { value: new Vector2(wide, long) },
        level: { value: 0 }, tint: { value: new Color() }, solid: { value: solid },
      },
      vertexShader: /* glsl */ `
        attribute vec4 start; uniform vec3 eye, moved, way; uniform vec2 size; uniform sampler2D roofs; uniform float level;
        varying float vShown; varying vec2 vAt;
        const vec3 box = vec3(${BOX.toArray().map((v) => v.toFixed(1)).join(', ')});
        void main() {
          vec3 near = mod(start.xyz * box + moved - eye, box) - box * 0.5;
          vec3 at = eye + near;
          float away = length(near);
          float roof = texture2D(roofs, (floor(at.xz) + 0.5) / ${ROOFS.toFixed(1)}).r * 255.0;
          // Fewer at first. Right in front of the eye, or at the edge of the box, it fades, so nothing big or sudden crosses the view.
          vShown = clamp((level - start.w) * 6.0, 0.0, 1.0) * smoothstep(0.8, 3.0, away) * (1.0 - smoothstep(13.0, 19.0, away)) * step(roof, at.y - size.y * 0.5);
          vAt = position.xy;
          vec3 side = normalize(cross(way, near + vec3(0.0001, 0.0, 0.0)));
          vec3 along = size.x == size.y ? normalize(cross(side, near)) : way;
          gl_Position = vShown > 0.0 ? projectionMatrix * viewMatrix * vec4(at + side * position.x * size.x + along * position.y * size.y, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint; uniform float solid; varying float vShown; varying vec2 vAt;
        void main() {
          gl_FragColor = vec4(tint, solid * vShown * (1.0 - 0.6 * abs(vAt.y * 2.0)));
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(shape, look);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = false;
    scene.add(mesh);
    return { kinds, mesh, look, moves, moved, colour: new Color(colour) };
  });

  const bolt = createBolt(addToSky);
  let looked = '';
  let stale = 0;

  function lookUp(x: number, z: number): void {
    const reach = BOX.x / 2 + 1;
    for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) {
      heights[((z + dz) & (ROOFS - 1)) * ROOFS + ((x + dx) & (ROOFS - 1))] = roofAt(x + dx, z + dz);
    }
    roofs.needsUpdate = true;
  }

  return {
    step(dt: number): void {
      stale += dt;
      for (const { moved, moves } of sheets) {
        moved.addScaledVector(moves, dt);
        // Small numbers, so nothing starts to judder after hours of play.
        for (const way of ['x', 'y', 'z'] as const) moved[way] %= BOX[way];
      }
    },
    /** `bright` is how light it is outdoors, and `time` is the world's clock in seconds. Nothing falls in sight of anyone who's `under` water. */
    draw(eye: { x: number; y: number; z: number }, time: number, bright: number, reduced: boolean, under: boolean): void {
      const { storm, shares } = weather;
      eyes.value.set(eye.x, eye.y, eye.z);
      for (const { kinds, mesh, look, colour } of sheets) {
        const level = storm.fall * kinds.reduce((sum, kind) => sum + shares[kind], 0) * (reduced ? THIN : 1);
        mesh.visible = level > 0 && !under;
        look.uniforms.level!.value = level * 1.2;
        // Bluer as it gets darker, like everything else at night.
        const [r, g, b] = [2.3, 2.1, 1.7].map((power) => bright ** power) as [number, number, number];
        (look.uniforms.tint!.value as Color).copy(colour).multiply(shade.setRGB(r, g, b));
      }
      if (storm.fall > 0) {
        const [x, z] = [Math.floor(eye.x), Math.floor(eye.z)];
        // Blocks can change too, so look again every quarter of a second.
        if (looked !== `${x},${z}` || stale > 0.25) lookUp(x, z);
        if (stale > 0.25) stale = 0;
        looked = `${x},${z}`;
      }
      const strikes = !reduced && storm.fall > 0.4 && shares.rain + shares.sea > 0.5 ? boltAt(weather.seed, time) : null;
      bolt.show(strikes, strikes ? boltGlow(time - strikes.at) * storm.fall : 0);
    },
  };
}

/** One thin, jagged bolt a long way off, with a soft glow round it. The rest of the screen stays as it was. */
function createBolt(addToSky: (thing: Mesh) => void) {
  const line = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: '#eaf0ff', transparent: true, depthWrite: false, side: DoubleSide }));
  const glow = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { much: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float much; varying vec2 at; void main() { float near = max(0.0, 1.0 - length(at)); gl_FragColor = vec4(vec3(0.55, 0.62, 0.8) * near * near * much, 1.0); }',
  }));
  let drawn: number | null = null;
  for (const mesh of [glow, line]) { mesh.visible = false; mesh.frustumCulled = false; addToSky(mesh); }

  /** From the clouds down to the ground, with one fork. */
  function fork(shape: number): void {
    const random = randomFrom(shape);
    const corners: number[] = [];
    const run = (x: number, y: number, to: number, wide: number) => {
      const steps = Math.max(3, Math.round((y - to) / 20));
      for (let i = 0; i < steps; i++) {
        const [x2, y2, thin] = [x + (random() - 0.5) * 26, y - (y - to) / (steps - i), wide * (1 - (i + 1) / steps / 2)];
        corners.push(x - wide, y, 0, x + wide, y, 0, x2 + thin, y2, 0, x - wide, y, 0, x2 + thin, y2, 0, x2 - thin, y2, 0);
        if (i === 2 && wide > 1) run(x2, y2, to + 60, 0.8);
        [x, y, wide] = [x2, y2, thin];
      }
    };
    run(0, 190, -30, 1.7);
    line.geometry.dispose();
    line.geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  }

  return {
    show(bolt: Bolt | null, much: number): void {
      line.visible = glow.visible = bolt !== null && much > 0;
      if (!bolt) return;
      if (drawn !== bolt.shape) fork(bolt.shape);
      drawn = bolt.shape;
      const [x, z] = [Math.sin(bolt.way) * bolt.far, Math.cos(bolt.way) * bolt.far];
      // Further off is taller, or trees and hills would hide most of them.
      const tall = Math.sqrt(bolt.far / 350);
      line.position.set(x, 0, z);
      line.scale.setScalar(tall);
      glow.position.set(x, 90 * tall, z);
      glow.scale.set(360 * tall, 420 * tall, 1);
      for (const mesh of [line, glow]) mesh.rotation.y = bolt.way;
      (line.material as MeshBasicMaterial).opacity = much;
      (glow.material as ShaderMaterial).uniforms.much!.value = much * 0.5;
    },
  };
}
