import {
  BackSide, BufferAttribute, BufferGeometry, Color, HalfFloatType, InstancedMesh, type Material, Matrix4, Mesh, type PerspectiveCamera,
  PerspectiveCamera as Camera, Scene, ShaderMaterial, SphereGeometry, type Texture, Vector2, Vector3, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { type CloudPiece, cloudPieces, COPIES, KINDS, SKY_SPAN, whereIsCloud } from './clouds';

/** The colours of the day. Change these to make it dusk or night. */
export const DAY = { high: new Color('#5b9fda'), low: new Color('#bcd8e4'), sun: new Color('#ffdca2'), cloud: new Color('#fffaf0'), cloudShade: new Color('#b4c3d4') };

/** What every hazy thing fades into: the picture of the sky behind it, or one colour when `open` is 0, as it is under water. */
const behind = { skyPicture: { value: null as Texture | null }, skySize: { value: new Vector2(1, 1) }, skyOpen: { value: 1 } };
export const SKY_UNIFORMS = behind;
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
    Object.assign(shader.uniforms, behind);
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

function cloudShape(pieces: readonly CloudPiece[]): BufferGeometry {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(pieces.flatMap((p) => p.corners.flat())), 3));
  shape.setAttribute('light', new BufferAttribute(new Float32Array(pieces.flatMap((p) => [p.light, p.light, p.light, p.light])), 1));
  shape.setIndex(pieces.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
  return shape;
}

/** The sky and its clouds. They're painted into a picture of their own first, so everything else can fade into it. */
export function createSky(renderer: WebGLRenderer, toSun: Vector3) {
  const scene = new Scene();
  const camera = new Camera(75, 1, 1, SKY_SPAN * 2);
  camera.rotation.order = 'YXZ';
  // Half size is plenty for soft, slow shapes, and light work for the graphics card.
  const picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  behind.skyPicture.value = picture.texture;

  const uniforms = {
    high: { value: DAY.high }, low: { value: DAY.low }, sun: { value: DAY.sun }, toSun: { value: toSun },
    cloud: { value: DAY.cloud }, cloudShade: { value: DAY.cloudShade },
  };
  const dome = new Mesh(new SphereGeometry(SKY_SPAN, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${SKY}\nvarying vec3 way; void main() { gl_FragColor = vec4(sky(normalize(way)), 1.0); }`,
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
    /** Paints the sky as seen from `view`. Call before drawing everything else. `time` is in seconds. */
    paint(view: PerspectiveCamera, time: number): void {
      renderer.getDrawingBufferSize(size);
      behind.skySize.value.copy(size);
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
