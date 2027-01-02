import { describe, expect, it } from 'vitest';
import { chunkShapes } from '../src/render/blocks';
import { SWAYS } from '../src/render/wind';
import { BLOCK } from '../src/world/blocks';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { createLight } from '../src/world/light';
import { World } from '../src/world/world';

const HIGH = 40;

/** How much each corner of one kind of shape sways, by its place. Blocks are put high in the air above the middle of a chunk. */
function corners(blocks: readonly (readonly [number, number, number, number])[], kind: 'solid' | 'plants', cx = 0, light = false): Map<string, number[]> {
  const world = new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT), start: () => ({ x: 0, y: 1, z: 0 }) });
  for (const [x, y, z, block] of blocks) world.set(x, HIGH + y, z, block);
  const shape = chunkShapes(world, cx, 0, light ? createLight(world) : undefined)[kind]!;
  const [position, lit] = [shape.getAttribute('position'), shape.getAttribute('lit')];
  const found = new Map<string, number[]>();
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < HIGH) continue;
    const key = [position.getX(i) + cx * 16, position.getY(i) - HIGH, position.getZ(i)].join();
    found.set(key, [...(found.get(key) ?? []), lit.getZ(i)]);
  }
  return found;
}

describe('things that sway in the wind', () => {
  it('sways leaves, but never where they touch anything else, so no gaps open up', () => {
    const leaves = corners([[5, 1, 5, BLOCK.oakLeaves], [5, 0, 5, BLOCK.oakLog], [6, 1, 5, BLOCK.pineLeaves]], 'solid');
    expect(new Set(leaves.get('5,2,5'))).toEqual(new Set([Math.fround(-SWAYS.leaves)]));
    expect(new Set(leaves.get('7,1,5'))).toEqual(new Set([Math.fround(-SWAYS.leaves)]));
    for (const corner of ['5,0,5', '5,1,5', '6,1,6']) expect(new Set(leaves.get(corner)), corner).toEqual(new Set([0]));
  });
  it('gives every block that meets at a corner the same sway, across the edge of a chunk too', () => {
    const tree = [[14, 0, 5, BLOCK.oakLog], [15, 0, 5, BLOCK.oakLeaves], [16, 0, 5, BLOCK.oakLeaves], [16, 1, 5, BLOCK.oakLeaves], [17, 1, 6, BLOCK.stone], [15, 1, 6, BLOCK.oakLeaves]] as const;
    const [here, next] = [corners(tree, 'solid', 0), corners(tree, 'solid', 1)];
    let shared = 0;
    for (const [place, sways] of [...here, ...next]) expect(new Set(sways).size, place).toBe(1);
    for (const [place, [sway]] of here) if (next.has(place)) { shared++; expect(next.get(place)![0], place).toBe(sway); }
    expect(shared).toBeGreaterThan(3);
  });
  it('bends the top of grass and not the bottom, and leaves mushrooms alone', () => {
    const grass = corners([[5, 0, 5, BLOCK.tallGrass]], 'plants');
    for (const [place, sways] of grass) expect(new Set(sways), place).toEqual(new Set([place.split(',')[1] === '1' ? SWAYS.plant : 0]));
    for (const sways of corners([[5, 0, 5, BLOCK.mushrooms]], 'plants').values()) expect(new Set(sways)).toEqual(new Set([0]));
  });
  it('has no wind in a closed room', () => {
    const box = [];
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) box.push([4 + x, y, 4 + z, x === 1 && y === 1 && z === 1 ? BLOCK.tallGrass : BLOCK.stone] as const);
    for (const sways of corners(box, 'plants', 0, true).values()) expect(new Set(sways)).toEqual(new Set([0]));
  });
});
