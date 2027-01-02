import {
  BackSide, BufferAttribute, BufferGeometry, Color, HalfFloatType, InstancedMesh, type Material, Matrix4, Mesh, PerspectiveCamera,
  Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, type Texture, Vector2, Vector3, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { Moment } from './day';
import { type CloudPiece, cloudPieces, COPIES, KINDS, SKY_SPAN, whereIsCloud } from './clouds';

/** The colours of the sky right now: see day.ts. */
export const NOW = { high: new Color(), low: new Color(), sun: new Color(), cloud: new Color(), cloudShade: new Color() };

/** What every hazy thing fades into: the picture of the sky behind it, or one colour when `open` is 0, as it is under water. */
export const SKY_UNIFORMS = { skyPicture: { value: null as Texture | null }, skySize: { value: new Vector2(1, 1) }, skyOpen: { value: 1 } };
/** For shaders: the haze colour at this spot on screen, given the plain one. */
export const HAZE_COLOUR = /* glsl */ `
uniform sampler2D skyPicture;
uniform vec2 skySize;
uniform float skyOpen;
vec3 hazeColour(vec3 plain) {
  return mix(plain, linearToOutputTexel(vec4(texture2D(skyPicture, gl_FragCoord.xy / skySize).rgb, 1.0)).rgb, skyOpen);
}`;

/**
 * Makes a material fade into the sky and clouds behind it with distance, not into one flat colour. Otherwise far hills
 * would cut holes in the clouds, and be seen arriving.
 */
export function fadeIntoSky<T extends Material>(material: T): T {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    const fog = '#include <fog_fragment>';
    if (!shader.fragmentShader.includes(fog)) throw new Error(`Three.js no longer has ${fog}: check fadeIntoSky`);
    Object.assign(shader.uniforms, SKY_UNIFORMS);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${HAZE_COLOUR}\nvoid main() {`)
      .replace(fog, 'gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColour(fogColor), smoothstep(fogNear, fogFar, vFogDepth));');
  };
  // Three.js shares shaders between materials whose functions look the same, and these all would.
  material.customProgramCacheKey = () => `sky ${before}`;
  return material;
}

const SKY = /* glsl */ `
uniform vec3 high, low, sun, toSun;
vec3 sky(vec3 way) {
  vec3 colour = mix(low, high, pow(smoothstep(0.0, 0.75, way.y), 0.75));
  float near = max(0.0, dot(way, toSun));
  return mix(colour, sun, 0.5 * pow(near, 24.0) + 0.16 * pow(near, 4.0));
}`;
/** The sun, the moon and the stars, behind the clouds. They're steady: twinkling would shimmer as the view turns. */
const LIGHTS = /* glsl */ `
uniform vec3 toMoon;
uniform float stars, clear;
float chance(vec3 at) { return fract(sin(dot(at, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 lights(vec3 colour, vec3 way) {
  vec3 cell = floor(way * 70.0);
  float luck = chance(cell);
  vec3 star = normalize(cell + 0.3 + 0.4 * vec3(chance(cell + 1.0), chance(cell + 2.0), chance(cell + 3.0)));
  float size = mix(0.0016, 0.0034, fract(luck * 91.0));
  float shown = step(0.986, luck) * smoothstep(size, size * 0.5, distance(way, star)) * smoothstep(0.02, 0.3, way.y);
  colour += vec3(0.85, 0.9, 1.0) * shown * stars * mix(0.35, 1.0, fract(luck * 57.0));
  float moon = distance(way, toMoon);
  colour += vec3(0.34, 0.42, 0.62) * stars * (0.3 * exp(-moon * 9.0) + 0.35 * exp(-moon * 34.0));
  // A few soft darker patches, so it reads as the moon and not a lamp.
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toMoon));
  vec2 face = vec2(dot(way, side), dot(way, cross(toMoon, side))) / 0.052;
  float patches = smoothstep(0.42, 0.3, distance(face, vec2(-0.25, 0.3))) + smoothstep(0.3, 0.2, distance(face, vec2(0.35, -0.1))) + smoothstep(0.24, 0.14, distance(face, vec2(-0.2, -0.45)));
  colour = mix(colour, vec3(0.93, 0.95, 1.0) * (1.0 - 0.17 * patches), stars * smoothstep(0.054, 0.049, moon));
  return mix(colour, mix(sun, vec3(1.0), 0.55), clear * smoothstep(0.058, 0.05, distance(way, toSun)) * smoothstep(-0.07, 0.0, way.y));
}`;

function cloudShape(pieces: readonly CloudPiece[]): BufferGeometry {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(pieces.flatMap((p) => p.corners.flat())), 3));
  shape.setAttribute('light', new BufferAttribute(new Float32Array(pieces.flatMap((p) => [p.light, p.light, p.light, p.light])), 1));
  shape.setIndex(pieces.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
  return shape;
}

/** The sky and its clouds. They're painted into a picture of their own first, so everything else can fade into it. */
export function createSky(renderer: WebGLRenderer) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(75, 1, 1, SKY_SPAN * 2);
  camera.rotation.order = 'YXZ';
  // Half size is plenty for soft, slow shapes, and light work for the graphics card.
  const picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  SKY_UNIFORMS.skyPicture.value = picture.texture;

  const uniforms = {
    high: { value: NOW.high }, low: { value: NOW.low }, sun: { value: NOW.sun }, toSun: { value: new Vector3() },
    cloud: { value: NOW.cloud }, cloudShade: { value: NOW.cloudShade }, toMoon: { value: new Vector3() }, stars: { value: 0 }, clear: { value: 1 },
  };
  const dome = new Mesh(new SphereGeometry(SKY_SPAN, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${SKY}${LIGHTS}\nvarying vec3 way; void main() { vec3 to = normalize(way); gl_FragColor = vec4(lights(sky(to), to), 1.0); }`,
  }));
  dome.renderOrder = -1;
  scene.add(dome);

  const fluff = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `attribute float light; varying float vLight; varying vec3 way;
      void main() {
        vLight = light;
        vec4 at = instanceMatrix * vec4(position, 1.0);
        way = at.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * at;
      }`,
    // Melts into the sky long before the edge, where clouds come and go.
    fragmentShader: /* glsl */ `${SKY}
      uniform vec3 cloud, cloudShade; varying float vLight; varying vec3 way;
      void main() {
        float far = smoothstep(${(SKY_SPAN * 0.3).toFixed(1)}, ${(SKY_SPAN * 0.92).toFixed(1)}, length(way.xz));
        gl_FragColor = vec4(mix(mix(cloudShade, cloud, vLight), sky(normalize(way)), 0.12 + 0.88 * far), 1.0);
      }`,
  });
  const clouds = Array.from({ length: KINDS }, (_, kind) => {
    const mesh = new InstancedMesh(cloudShape(cloudPieces(kind)), fluff, COPIES);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  const matrix = new Matrix4();
  const size = new Vector2();

  return {
    picture: picture.texture,
    /** Puts something in the sky, in blocks from the player. */
    add(thing: Mesh): void { scene.add(thing); },
    /** Sets the time of day. */
    set({ colours, toSun, toMoon, stars, clear }: Moment): void {
      for (const [name, colour] of Object.entries(NOW)) colour.setRGB(...colours[name as keyof typeof NOW], SRGBColorSpace);
      uniforms.toSun.value.set(...toSun);
      uniforms.toMoon.value.set(...toMoon);
      uniforms.stars.value = stars;
      uniforms.clear.value = clear;
    },
    /** Paints the sky as seen from `view`. Call before drawing everything else. `time` is in seconds. */
    paint(view: PerspectiveCamera, time: number): void {
      renderer.getDrawingBufferSize(size);
      SKY_UNIFORMS.skySize.value.copy(size);
      picture.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      camera.rotation.copy(view.rotation);
      if (camera.aspect !== view.aspect || camera.fov !== view.fov) {
        Object.assign(camera, { aspect: view.aspect, fov: view.fov });
        camera.updateProjectionMatrix();
      }
      clouds.forEach((mesh, kind) => {
        for (let i = 0; i < COPIES; i++) {
          const { x, y, z } = whereIsCloud(kind, i, time, view.position);
          mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z));
        }
        mesh.instanceMatrix.needsUpdate = true;
      });
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    },
  };
}
