import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, type Texture } from 'three';
import { getBlock, type Kind, solidIn, type World } from '../world/world';
import { dirtTexture, grassSideTexture, grassTexture, rockTexture, stoneTexture, woodTexture } from './textures';

type Look = 'grassTop' | 'grassSide' | 'dirt' | 'rock' | 'wood' | 'stone';
type Solid = Exclude<Kind, 'air'>;

/** Each side of a block: which way it faces, and its corners, anticlockwise from bottom left. */
const SIDES = [
  { to: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { to: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { to: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { to: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { to: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { to: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const;
const CORNER_UV = [0, 0, 1, 0, 1, 1, 0, 1];

function lookOf(kind: Solid, up: number): Look {
  if (kind !== 'grass') return kind;
  return up > 0 ? 'grassTop' : up < 0 ? 'dirt' : 'grassSide';
}

/** Only the sides that touch air, grouped by how they look. Buried sides are never seen. */
export function visibleSides(world: World): Map<Look, BufferGeometry> {
  const isSolid = solidIn(world);
  const parts = new Map<Look, { position: number[]; normal: number[]; uv: number[]; index: number[] }>();
  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.size; z++) {
      for (let x = 0; x < world.size; x++) {
        const kind = getBlock(world, x, y, z);
        if (kind === 'air') continue;
        for (const { to, corners } of SIDES) {
          if (isSolid(x + to[0], y + to[1], z + to[2])) continue;
          const look = lookOf(kind, to[1]);
          let part = parts.get(look);
          if (!part) parts.set(look, (part = { position: [], normal: [], uv: [], index: [] }));
          const first = part.position.length / 3;
          for (const [cx, cy, cz] of corners) {
            part.position.push(x + cx, y + cy, z + cz);
            part.normal.push(...to);
          }
          part.uv.push(...CORNER_UV);
          part.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
      }
    }
  }
  const shapes = new Map<Look, BufferGeometry>();
  for (const [look, part] of parts) {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(part.position, 3));
    shape.setAttribute('normal', new Float32BufferAttribute(part.normal, 3));
    shape.setAttribute('uv', new Float32BufferAttribute(part.uv, 2));
    shape.setIndex(part.index);
    shapes.set(look, shape);
  }
  return shapes;
}

const TEXTURES: Record<Look, () => Texture> = {
  grassTop: grassTexture, grassSide: grassSideTexture, dirt: dirtTexture, rock: rockTexture, wood: woodTexture, stone: stoneTexture,
};

export function drawWorld(world: World): Group {
  const group = new Group();
  for (const [look, shape] of visibleSides(world)) {
    const mesh = new Mesh(shape, new MeshLambertMaterial({ map: TEXTURES[look]() }));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
