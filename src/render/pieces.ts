import { BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, Mesh, MeshLambertMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const colour = (code: string) => new MeshLambertMaterial({ color: new Color(code), flatShading: true });
export const [STEEL, GROOVE, IRON, WOOD, LEATHER, STRAW, ROPE, FEATHER, GLOVE, CUFF, SLEEVE] = [
  '#c9d0d6', '#8f989f', '#6d6a6b', '#7d5230', '#4f3220', '#d8b25c', '#8f6b35', '#e9e2d2', '#9a683f', '#6b4429', '#3f6ea5',
].map(colour) as [MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial];

/** A part of a model: its shape, where it goes and what it's made of. */
export const part = (shape: BufferGeometry, material: MeshLambertMaterial, x = 0, y = 0, z = 0): Mesh => {
  const mesh = new Mesh(shape, material);
  mesh.position.set(x, y, z);
  return mesh;
};

/** How long an arrow is, from its tip to the string. */
export const ARROW = 0.69;
/** An arrow pointing along -z, with its tip at 0. */
export function arrowShape(): { shaft: BufferGeometry; head: BufferGeometry; feathers: BufferGeometry } {
  const lie = (shape: BufferGeometry, z: number) => shape.rotateX(-Math.PI / 2).translate(0, 0, z);
  const feather = (turn: number) => new BoxGeometry(0.07, 0.006, 0.13).rotateZ(turn).translate(0, 0, 0.56);
  return {
    shaft: lie(new CylinderGeometry(0.011, 0.011, 0.62, 5), 0.38),
    head: lie(new ConeGeometry(0.028, 0.09, 4), 0.045),
    feathers: mergeGeometries([feather(0), feather(Math.PI / 2)])!,
  };
}
