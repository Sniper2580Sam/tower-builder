import { Box3, type BufferGeometry, Ray, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { chunkShapes, roundSides } from '../src/render/blocks';
import { MOST } from '../src/render/soften';
import { BLOCK } from '../src/world/blocks';
import { CHUNK, HEIGHT, type Land } from '../src/world/generate';
import { formOf, SHAPE } from '../src/world/shapes';
import { World } from '../src/world/world';

/** A world with flat ground up to `ground`, and whatever `build` puts in it. */
function built(ground: number, build: (put: (x: number, y: number, z: number, block: number, form?: number) => void) => void): World {
  const world = new World({ chunk: () => { const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT); cells.fill(BLOCK.rock, 0, ground << 8); return cells; } } as unknown as Land);
  build((x, y, z, block, form = 0) => world.set(x, y, z, block, form));
  return world;
}
/** Its triangles as they look close up. */
function triangles(shape: BufferGeometry | null): Triangle[] {
  if (!shape) return [];
  const [position, soft, index] = [shape.getAttribute('position'), shape.getAttribute('soft'), shape.getIndex()!];
  const point = (i: number) => new Vector3().fromBufferAttribute(position, i).add(new Vector3(soft.getX(i), soft.getY(i), soft.getZ(i)).multiplyScalar(MOST));
  return Array.from({ length: index.count / 3 }, (_, i) => new Triangle(point(index.getX(i * 3)), point(index.getX(i * 3 + 1)), point(index.getX(i * 3 + 2))));
}
let seed = 7;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)]!;
/** How many of these lines go into the surface more often than they come out. That takes a hole. */
function holes(all: Triangle[], lines: number, middle: Vector3, size: number): number {
  const boxes = all.map((one) => new Box3().setFromPoints([one.a, one.b, one.c]).expandByScalar(1e-4));
  const faces = all.map((one) => one.getNormal(new Vector3()));
  const near = () => new Vector3(random() - 0.5, random() - 0.5, random() - 0.5);
  const hit = new Vector3();
  let bad = 0;
  for (let i = 0; i < lines; i++) {
    const from = near().normalize().multiplyScalar(30).add(middle);
    const ray = new Ray(from, near().multiplyScalar(size).add(middle).sub(from).normalize());
    let sum = 0;
    all.forEach((one, n) => { if (ray.intersectsBox(boxes[n]!) && ray.intersectTriangle(one.a, one.b, one.c, false, hit)) sum += Math.sign(faces[n]!.dot(ray.direction)); });
    if (sum) bad++;
  }
  return bad;
}
/** Any plump shape, any way round. */
const anyForm = () => { const shape = pick([SHAPE.full, SHAPE.full, SHAPE.slab, SHAPE.stairs, SHAPE.half, SHAPE.lying]); return shape === SHAPE.full ? 0 : formOf(shape, Math.floor(random() * 4), random() < 0.3 && shape !== SHAPE.lying); };

const MATERIALS = [BLOCK.stone, BLOCK.wood, BLOCK.terracotta, BLOCK.iron];
describe('softer buildings', () => {
  it('slopes a roof evenly', () => {
    const roof = built(5, (put) => { for (let i = 0; i < 6; i++) for (let z = 2; z < 14; z++) for (let y = 5; y <= 5 + i; y++) put(4 + i, y, z, BLOCK.terracotta); });
    const shape = chunkShapes(roof, 0, 0, undefined, true).solid;
    const middle = triangles(shape).filter((one) => { const at = one.getMidpoint(new Vector3()); return at.x > 6 && at.x < 8 && at.z > 6 && at.z < 9 && at.y > 6; });
    expect(middle.length).toBeGreaterThan(0);
    for (const one of middle) {
      const faces = one.getNormal(new Vector3());
      expect(faces.angleTo(new Vector3(-1, 1, 0))).toBeLessThan(0.3);
    }
  });
  it('leaves flat walls and floors as they are, with no more to draw', () => {
    const wall = built(5, (put) => { for (let x = -2; x < CHUNK + 2; x++) for (let y = 5; y < 15; y++) put(x, y, 8, BLOCK.stone); });
    const rows = triangles(chunkShapes(wall, 0, 0, undefined, true).solid).filter((one) => { const { y } = one.getMidpoint(new Vector3()); return y > 7 && y < 13; });
    // Two for each side of each block.
    expect(rows.length).toBe(6 * CHUNK * 2 * 2);
  });
  it('has no holes, whatever is built', () => {
    for (let go = 0; go < 20; go++) {
      const world = built(0, (put) => { for (let x = 4; x < 10; x++) for (let y = 4; y < 10; y++) for (let z = 4; z < 10; z++) if (random() < 0.55) put(x, y, z, pick(MATERIALS), anyForm()); });
      expect(holes(triangles(chunkShapes(world, 0, 0, undefined, true).solid), 300, new Vector3(7, 7, 7), 7), `arrangement ${go}`).toBe(0);
    }
  });
  it('carries on across the edge of a chunk', () => {
    const world = built(0, (put) => { for (let x = 12; x < 20; x++) for (let y = 5; y < 10; y++) for (let z = 12; z < 20; z++) if (random() < 0.6) put(x, y, z, pick(MATERIALS), anyForm()); });
    const all = [0, 1].flatMap((cx) => [0, 1].flatMap((cz) => triangles(chunkShapes(world, cx, cz, undefined, true).solid).map((one) => { const by = new Vector3(cx * CHUNK, 0, cz * CHUNK); one.a.add(by); one.b.add(by); one.c.add(by); return one; })));
    expect(holes(all, 800, new Vector3(16, 7, 16), 8)).toBe(0);
  });
  it('meets the ground, trees and fine things squarely', () => {
    const world = built(5, (put) => { for (let y = 5; y < 9; y++) { put(5, y, 5, BLOCK.stone); put(6, y, 5, BLOCK.oakLog); put(5, y, 6, BLOCK.wood, formOf(SHAPE.fence)); } });
    const shape = chunkShapes(world, 0, 0, undefined, true).solid!;
    const [position, soft] = [shape.getAttribute('position'), shape.getAttribute('soft')];
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      if (x >= 5 && x <= 6 && z >= 5 && z <= 6 && (y === 5 || x === 6 || z === 6) && y <= 9) expect([soft.getX(i), soft.getY(i), soft.getZ(i)].map(Math.abs)).toEqual([0, 0, 0]);
    }
  });
  it('lays cracks exactly on what they crack', () => {
    const world = built(5, (put) => { put(5, 5, 5, BLOCK.stone); put(6, 5, 5, BLOCK.stone, formOf(SHAPE.stairs, 1)); put(5, 6, 5, BLOCK.terracotta, formOf(SHAPE.slab)); });
    const key = ({ a, b, c }: Triangle) => [a, b, c].map((p) => p.toArray().map((v) => v.toFixed(4)).join()).join(' ');
    const ground = new Set(triangles(chunkShapes(world, 0, 0, undefined, true).solid).map(key));
    const cracks = triangles(roundSides(world, [{ x: 5, y: 5, z: 5 }, { x: 6, y: 5, z: 5 }, { x: 5, y: 6, z: 5 }]));
    expect(cracks.length).toBeGreaterThan(10);
    for (const one of cracks) expect(ground.has(key(one))).toBe(true);
  });
});
