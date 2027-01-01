import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, type Texture } from 'three';
import { BLOCK } from '../world/blocks';
import { blockIndex, CHUNK, HALF, HEIGHT } from '../world/generate';
import type { World } from '../world/world';
import { calmTntTexture, dirtTexture, grassSideTexture, grassTexture, rockTexture, stoneTexture, tntTexture, tntTopTexture, woodTexture } from './textures';

const TEXTURES = {
  grassTop: grassTexture, grassSide: grassSideTexture, dirt: dirtTexture, rock: rockTexture, wood: woodTexture, stone: stoneTexture,
  tntSide: tntTexture, tntTop: tntTopTexture,
} satisfies Record<string, () => Texture>;
type Look = keyof typeof TEXTURES;

/** How each block looks from the side, from above and from below. */
const LOOKS: Record<number, { side: Look; top: Look; bottom: Look }> = {
  [BLOCK.grass]: { side: 'grassSide', top: 'grassTop', bottom: 'dirt' },
  [BLOCK.dirt]: { side: 'dirt', top: 'dirt', bottom: 'dirt' },
  [BLOCK.rock]: { side: 'rock', top: 'rock', bottom: 'rock' },
  [BLOCK.wood]: { side: 'wood', top: 'wood', bottom: 'wood' },
  [BLOCK.stone]: { side: 'stone', top: 'stone', bottom: 'stone' },
  [BLOCK.tnt]: { side: 'tntSide', top: 'tntTop', bottom: 'tntSide' },
};

/** Each side of a block: which way it faces, and its corners, anticlockwise from bottom left. */
const SIDES = [
  { to: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { to: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { to: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { to: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { to: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { to: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const;

/** The sides in one chunk that touch air, grouped by how they look. Buried sides are never seen. */
export function visibleSides(world: World, cx: number, cz: number): Map<Look, BufferGeometry> {
  const cells = world.chunk(cx, cz);
  const parts = new Map<Look, { position: number[]; normal: number[]; uv: number[]; index: number[] }>();
  for (let y = 0; y < HEIGHT; y++) {
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const block = cells[blockIndex(x, y, z)]!;
        if (block === BLOCK.air) continue;
        for (const { to, corners } of SIDES) {
          const nx = x + to[0];
          const ny = y + to[1];
          const nz = z + to[2];
          const here = nx >= 0 && nx < CHUNK && nz >= 0 && nz < CHUNK && ny >= 0 && ny < HEIGHT;
          if (here ? cells[blockIndex(nx, ny, nz)] !== BLOCK.air : world.isSolid(cx * CHUNK + nx, ny, cz * CHUNK + nz)) continue;
          const look = LOOKS[block]![to[1] > 0 ? 'top' : to[1] < 0 ? 'bottom' : 'side'];
          let part = parts.get(look);
          if (!part) parts.set(look, (part = { position: [], normal: [], uv: [], index: [] }));
          const first = part.position.length / 3;
          for (const [x1, y1, z1] of corners) {
            part.position.push(x + x1, y + y1, z + z1);
            part.normal.push(to[0], to[1], to[2]);
          }
          part.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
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

/** The chunks within `distance` chunks of the middle one, nearest first. */
export function nearbyChunks(distance: number): { dx: number; dz: number }[] {
  const found: { dx: number; dz: number }[] = [];
  for (let dx = -distance; dx <= distance; dx++) {
    for (let dz = -distance; dz <= distance; dz++) if (dx * dx + dz * dz <= (distance + 0.5) ** 2) found.push({ dx, dz });
  }
  return found.sort((a, b) => a.dx ** 2 + a.dz ** 2 - b.dx ** 2 - b.dz ** 2);
}

/** How far the land is always drawn, in blocks, wherever in the middle chunk the player stands. */
export function certainDistance(distance: number): number {
  const drawn = new Set(nearbyChunks(distance).map(({ dx, dz }) => `${dx},${dz}`));
  let nearest = Infinity;
  // The worst case is standing in the corner nearest the first missing chunk. All four corners are alike.
  for (let dx = 0; dx <= distance + 1; dx++) {
    for (let dz = 0; dz <= distance + 1; dz++) {
      if (!drawn.has(`${dx},${dz}`)) nearest = Math.min(nearest, Math.hypot(Math.max(0, dx - 1), Math.max(0, dz - 1)) * CHUNK);
    }
  }
  return nearest;
}

export interface LandView {
  readonly group: Group;
  /** The materials of one block, in the order Three.js uses for the sides of a box. */
  faces(block: number): MeshLambertMaterial[];
  /** Draws up to `most` missing chunks around this place, nearest first, and drops the ones left behind. */
  follow(x: number, z: number, most: number): void;
  /** Call after a block changes. It's redrawn at the next follow(). */
  changed(x: number, z: number): void;
  /** Draws TNT in duller colours, for when effects are reduced. */
  calm(on: boolean): void;
}

/** Draws the chunks around the player. */
export function createLandView(world: World, distance: number): LandView {
  const group = new Group();
  const materials = Object.fromEntries(
    Object.entries(TEXTURES).map(([look, texture]) => [look, new MeshLambertMaterial({ map: texture() })]),
  ) as Record<Look, MeshLambertMaterial>;
  const calmTnt = calmTntTexture();
  const usual = { tntSide: materials.tntSide.map, tntTop: materials.tntTop.map };
  const wanted = nearbyChunks(distance);
  const drawn = new Map<string, { cx: number; cz: number; meshes: Mesh[] }>();
  const stale = new Set<string>();
  const last = HALF / CHUNK;

  function add(cx: number, cz: number): void {
    const meshes = [...visibleSides(world, cx, cz)].map(([look, shape]) => {
      const mesh = new Mesh(shape, materials[look]);
      mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
    if (meshes.length) group.add(...meshes);
    drawn.set(`${cx},${cz}`, { cx, cz, meshes });
  }

  function drop(key: string): void {
    const { meshes } = drawn.get(key)!;
    for (const mesh of meshes) mesh.geometry.dispose();
    group.remove(...meshes);
    drawn.delete(key);
  }

  return {
    group,
    faces(block) {
      const { side, top, bottom } = LOOKS[block]!;
      return [side, side, top, bottom, side, side].map((look) => materials[look]);
    },
    changed(x, z) {
      // A block on the edge of a chunk also uncovers or hides the side of its neighbour next door.
      for (const [nx, nz] of [[x, z], [x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]] as const) {
        stale.add(`${Math.floor(nx / CHUNK)},${Math.floor(nz / CHUNK)}`);
      }
    },
    calm(on) {
      for (const look of ['tntSide', 'tntTop'] as const) materials[look].map = on ? calmTnt : usual[look];
    },
    follow(x, z, most) {
      // Straight away, so a broken block never lingers.
      for (const key of stale) {
        const old = drawn.get(key);
        if (!old) continue;
        drop(key);
        add(old.cx, old.cz);
      }
      stale.clear();
      const px = Math.floor(x / CHUNK);
      const pz = Math.floor(z / CHUNK);
      for (const [key, { cx, cz }] of drawn) if (Math.hypot(cx - px, cz - pz) > distance + 2) drop(key);
      let left = most;
      for (const { dx, dz } of wanted) {
        if (left === 0) return;
        const cx = px + dx;
        const cz = pz + dz;
        if (cx < -last || cx >= last || cz < -last || cz >= last || drawn.has(`${cx},${cz}`)) continue;
        add(cx, cz);
        left--;
      }
    },
  };
}
