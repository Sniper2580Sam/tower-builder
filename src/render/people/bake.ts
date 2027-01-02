import { BufferAttribute, BufferGeometry, type Group, type Mesh, type MeshStandardMaterial, type Object3D, type Texture, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The parts of a person that move. Everything else is the body. */
export const LIMBS = ['body', 'right arm', 'left arm', 'right leg', 'left leg'] as const;
export type Limb = (typeof LIMBS)[number];

/** One limb, ready to draw: where it turns, and a shape for each pattern it's painted with. The colours are in the shapes. */
export interface Part { limb: Limb; at: Vector3; shapes: { shape: BufferGeometry; pattern: Texture }[] }

/** Joins the hundreds of pieces a person is made of into a few, so that a crowd of them stays quick to draw. */
export function bake(person: Group): Part[] {
  person.updateMatrixWorld(true);
  const parts = new Map<Limb, { at: Vector3; pieces: Map<Texture, BufferGeometry[]> }>();
  const limbOf = (piece: Object3D): Object3D | null => {
    for (let one: Object3D | null = piece; one; one = one.parent) if (LIMBS.includes(one.name as Limb)) return one;
    return null;
  };
  person.traverse((one) => {
    const mesh = one as Mesh<BufferGeometry, MeshStandardMaterial>;
    if (!mesh.isMesh) return;
    const limb = limbOf(mesh);
    const name = (limb?.name ?? 'body') as Limb;
    let part = parts.get(name);
    if (!part) parts.set(name, (part = { at: limb ? limb.getWorldPosition(new Vector3()) : new Vector3(), pieces: new Map() }));
    const made = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).translate(-part.at.x, -part.at.y, -part.at.z);
    const count = made.getAttribute('position').count;
    const { r, g, b } = mesh.material.color;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colours.set([r, g, b], i * 3);
    const shape = new BufferGeometry();
    for (const key of ['position', 'normal', 'uv']) shape.setAttribute(key, made.getAttribute(key));
    shape.setAttribute('color', new BufferAttribute(colours, 3));
    shape.setIndex(made.index ?? Array.from({ length: count }, (_, i) => i));
    const pattern = mesh.material.map!;
    const pieces = part.pieces.get(pattern);
    if (pieces) pieces.push(shape); else part.pieces.set(pattern, [shape]);
  });
  return [...parts].map(([limb, { at, pieces }]) => ({ limb, at, shapes: [...pieces].map(([pattern, shapes]) => ({ pattern, shape: mergeGeometries(shapes)! })) }));
}
