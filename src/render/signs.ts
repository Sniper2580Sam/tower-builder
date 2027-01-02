import { BLOCK } from '../world/blocks';
import { CHUNK } from '../world/generate';
import { SHAPE, shapeOf, wayOf } from '../world/shapes';
import type { World } from '../world/world';

// What gives a place away from far off: smoke from fires, a windmill's sails, and the lamps of beacons and lighthouses. It's all worked
// out from the blocks, so the smoke stops when someone breaks the fire, and anyone's own fireplace smokes too.

interface Place { x: number; y: number; z: number }
/** Where smoke starts. `big` is a signal beacon's. */
export interface Fire extends Place { big: boolean }
/** The middle of four sails. `along` is true if their axle runs along x, so they turn in the plane of z and y. */
export interface Mill extends Place { along: boolean }
export interface Lamp extends Place { kind: 'beacon' | 'lighthouse' }
export interface Signs { fires: readonly Fire[]; mills: readonly Mill[]; lamps: readonly Lamp[] }

const NONE: Signs = { fires: [], mills: [], lamps: [] };
/** Every place in a chunk with this block. */
function* placesOf(cells: Uint8Array, block: number, cx: number, cz: number): Generator<Place> {
  for (let i = cells.indexOf(block); i >= 0; i = cells.indexOf(block, i + 1)) yield { x: cx * CHUNK + (i & 15), y: i >> 8, z: cz * CHUNK + ((i >> 4) & 15) };
}

/** Everything in one chunk that can be seen from far off. */
export function signsIn(world: Pick<World, 'chunk' | 'get' | 'form' | 'isSolid'>, cx: number, cz: number): Signs {
  const cells = world.chunk(cx, cz);
  if (!cells.includes(BLOCK.embers) && !cells.includes(BLOCK.brass)) return NONE;
  const fires: Fire[] = [];
  const mills: Mill[] = [];
  const lamps: Lamp[] = [];
  for (const { x, y, z } of placesOf(cells, BLOCK.embers, cx, cz)) {
    // Two layers of embers is a signal fire. Its smoke comes from the top one.
    if (world.get(x, y + 1, z) === BLOCK.embers) continue;
    const big = world.get(x, y - 1, z) === BLOCK.embers;
    // Straight up the chimney, if there is one. Thin things over a campfire, such as a cooking pot, don't count.
    let top = y;
    let walled = false;
    for (let up = y + 1; up < y + 48; up++) if (world.isSolid(x, up, z)) { top = up; walled ||= !world.form(x, up, z); }
    const from = { x: x + 0.5, y: (walled ? top : y) + 1, z: z + 0.5, big };
    // Wide fires and chimneys give one line of smoke, not several.
    if (!fires.some((one) => Math.hypot(one.x - from.x, one.z - from.z) < 4)) fires.push(from);
    if (big) lamps.push({ x: x + 0.5, y: y + 1.3, z: z + 0.5, kind: 'beacon' });
  }
  for (const { x, y, z } of placesOf(cells, BLOCK.brass, cx, cz)) {
    const form = world.form(x, y, z);
    if (shapeOf(form) === SHAPE.rod) mills.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, along: (wayOf(form) & 1) === 1 });
    else if (!form && world.get(x, y + 1, z) === BLOCK.lantern && world.get(x, y + 2, z) === BLOCK.lantern) lamps.push({ x: x + 0.5, y: y + 2, z: z + 0.5, kind: 'lighthouse' });
  }
  return { fires, mills, lamps };
}
