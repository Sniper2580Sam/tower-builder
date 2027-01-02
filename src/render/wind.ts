import type { Material, WebGLProgramParametersWithUniforms } from 'three';

/** How much each thing sways, next to grass. Leaves are big blocks, so a little goes a long way. */
export const SWAYS = { plant: 1, leaves: 0.28 } as const;
/** Leaves go no further than they would in a wind of this. Any more, and someone beside a tree would see inside them. */
const MOST_FOR_LEAVES = 1.5;
/** The furthest the top of some grass leans, in blocks, in a wind of 1. */
const LEANS = 0.36;

/** `wind` is how strong it is: 0 is still, 1 is a breeze, and storms can go higher. `blown` is how long it has blown, in seconds. */
const WIND = { wind: { value: 0 }, leafWind: { value: 0 }, swell: { value: 0 }, blown: { value: 0 } };
/** `swell` is how rough the water is, from 0 to 1. */
export function setWind(strength: number, swell: number, clock: number): void {
  WIND.wind.value = strength;
  WIND.leafWind.value = Math.min(MOST_FOR_LEAVES, strength);
  WIND.swell.value = swell;
  WIND.blown.value = clock;
}

/**
 * How far something at this place leans. Long, slow gusts roll across the land, with a small, quicker sway on top of
 * them. It only depends on the place and the time, so blocks that touch move together and no gaps open between them.
 * Nothing here goes back and forth more than about once every two seconds: see "No strobing" in DESIGN.md.
 */
const LEAN = /* glsl */ `
uniform float wind, leafWind, blown;
// Less than 0 for leaves.
vec2 lean(vec3 at, float sways) {
  float along = dot(at.xz, vec2(0.8, 0.6));
  float across = dot(at.xz, vec2(-0.6, 0.8));
  float gust = 0.5 + 0.5 * sin(along * 0.11 - blown * 0.75 + 1.3 * sin(across * 0.06 + blown * 0.11));
  float small = sin(blown * 1.9 - along * 0.55 + at.y * 0.4 + 0.8 * sin(across * 0.7));
  float aside = sin(blown * 1.3 + across * 0.6 + at.y * 0.3);
  return ${LEANS} * (sways < 0.0 ? -leafWind : wind) * sways * (vec2(0.8, 0.6) * (0.7 * gust + 0.3 * small * (0.3 + gust)) + vec2(-0.6, 0.8) * 0.2 * aside * (0.3 + gust));
}`;

/** Makes a shader lean things with the wind. `sways` is the shader code for how much each corner does. */
export function blow(shader: Pick<WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader'>, sways: string): void {
  const [start, place] = ['void main() {', '#include <begin_vertex>'];
  if (!shader.vertexShader.includes(start) || !shader.vertexShader.includes(place)) throw new Error('Three.js changed its shaders: check blow in wind.ts');
  Object.assign(shader.uniforms, WIND);
  shader.vertexShader = shader.vertexShader.replace(start, `${LEAN}\n${start}`)
    .replace(place, `${place}\ntransformed.xz += lean((modelMatrix * vec4(position, 1.0)).xyz, ${sways});`);
}

/** How far rough water rises and falls, in blocks. */
const RISES = 0.11;
/** Makes the top of the water heave in a sea storm, lighter on the crests. Like the wind, it's slow, and it never leaves a gap. */
export function heave(shader: Pick<WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader'>): void {
  const [start, place] = ['void main() {', '#include <begin_vertex>'];
  if (!shader.vertexShader.includes(start) || !shader.vertexShader.includes(place)) throw new Error('Three.js changed its shaders: check heave in wind.ts');
  Object.assign(shader.uniforms, WIND);
  shader.vertexShader = shader.vertexShader.replace(start, `uniform float swell, blown;\n${start}`).replace(place, `${place}
    vec3 sea = (modelMatrix * vec4(position, 1.0)).xyz;
    float crest = 0.6 * sin(dot(sea.xz, vec2(0.8, 0.6)) * 0.75 - blown * 1.6 + 1.2 * sin(dot(sea.xz, vec2(-0.6, 0.8)) * 0.22)) + 0.4 * sin(dot(sea.xz, vec2(0.35, 0.94)) * 1.1 - blown * 1.1);
    transformed.y += ${RISES} * swell * lit.z * crest;
    vLook.w *= 1.0 + 0.32 * swell * lit.z * crest;`);
}

/** How much nearer to draw something on a block of leaves, in blocks, in a wind of 1. Enough to clear a leaf seen side on. */
const CLEARS = LEANS * SWAYS.leaves * 2.8;

/**
 * Keeps an outline or cracks in sight on leaves, which lean out over their real place. It looks exactly the same size and
 * stays in the same spot on the screen, but counts as nearer. Turn it on with `on`, from 0 to 1.
 */
export function clearOfLeaves<T extends Material>(material: T, on: { value: number } = { value: 1 }): T {
  material.onBeforeCompile = (shader) => {
    const [start, place] = ['void main() {', '#include <project_vertex>'];
    if (!shader.vertexShader.includes(start) || !shader.vertexShader.includes(place)) throw new Error('Three.js changed its shaders: check clearOfLeaves in wind.ts');
    Object.assign(shader.uniforms, { leafWind: WIND.leafWind, onLeaves: on });
    shader.vertexShader = shader.vertexShader.replace(start, `uniform float leafWind, onLeaves;\n${start}`).replace(place, `${place}
      float away = length(mvPosition.xyz);
      gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.5, ${CLEARS.toFixed(3)} * leafWind * onLeaves / max(away, 0.01))), 1.0);`);
  };
  return material;
}
