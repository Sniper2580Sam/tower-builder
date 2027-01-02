import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, type Scene } from 'three';
import { kitFor, kitKey, READY_NAMES, type Spot } from '../players/ready';
import type { FallingBlock } from '../world/collapse';
import { READY, type Ready } from '../world/kit/ready';
import { BLOCK } from '../world/blocks';
import { SOLID } from '../world/materials';
import { type Box, boxesAt, type Formed, SIDE } from '../world/shapes';
import { blockPictures, snowsOver, wornFaces } from './blocks';

// Ready-made buildings on the screen: a see-through copy of the chosen one where it would go, and its little picture for the
// hotbar. Both are drawn in each block's average colour.

const averages = new Map<number, readonly [side: Color, top: Color]>();
function averageOf(block: number): readonly [Color, Color] {
  const found = averages.get(block);
  if (found) return found;
  const { side, top } = blockPictures(block);
  const mean = (picture: HTMLCanvasElement) => {
    const { data } = picture.getContext('2d')!.getImageData(0, 0, picture.width, picture.height);
    let [r, g, b, all] = [0, 0, 0, 1e-6];
    for (let i = 0; i < data.length; i += 4) { const seen = data[i + 3]!; r += data[i]! * seen; g += data[i + 1]! * seen; b += data[i + 2]! * seen; all += seen; }
    return new Color().setRGB(r / all / 255, g / all / 255, b / all / 255, 'srgb');
  };
  const both = [mean(side), mean(top)] as const;
  averages.set(block, both);
  return both;
}

/** How far up it's put in a world of its own, to work out its shape. */
const UP = 8;
const place = (x: number, y: number, z: number) => `${x},${y},${z}`;
/** Every box in a building, and which of its sides can be seen: nothing full is right up against them. */
function partsOf(cells: readonly FallingBlock[]): { cell: FallingBlock; box: Box; shows: (side: number) => boolean }[] {
  const at = new Map(cells.map((cell) => [place(cell.x, cell.y, cell.z), cell]));
  const alone: Formed = { form: (x, y, z) => at.get(place(x, y, z))?.form ?? 0, joinable: (x, y, z) => SOLID[at.get(place(x, y, z))?.block ?? 0] === 1 };
  return cells.flatMap((cell) => boxesAt(alone, cell.x, cell.y, cell.z, cell.form).map((box) => ({
    cell, box,
    shows: (side: number) => {
      const [dx, dy, dz] = SIDE[side]!;
      if (box[(side >> 1) + (side % 2 ? 0 : 3)] !== (side % 2 ? 0 : 16)) return true;
      const next = at.get(place(cell.x + dx, cell.y + dy, cell.z + dz));
      return !next || next.form !== 0;
    },
  })));
}

/** How light each side is, in the same order as SIDE. */
const LIGHT = [0.72, 0.58, 1, 0.45, 0.88, 0.5];
/** Each side's corners, anticlockwise, as which end of the box each number comes from. */
const CORNERS = [[1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1], [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0], [0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0], [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], [1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0]];
/** The same for anything that leans. */
const lightFor = (faces: readonly number[]) => faces.reduce((sum, n, axis) => sum + n * n * LIGHT[axis * 2 + Number(n < 0)]!, 0);
function shapeOf(cells: readonly FallingBlock[]): BufferGeometry {
  const [spots, colours, order]: [number[], number[], number[]] = [[], [], []];
  // Neighbouring blocks differ a little, so it looks built and not poured.
  const varied = ({ x, y, z }: FallingBlock) => 0.88 + 0.24 * (((x * 7 + y * 13 + z * 29) % 8 + 8) % 8) / 7;
  const add = (x: number, y: number, z: number, { r, g, b }: Color, light: number) => { spots.push(x, y, z); colours.push(r * light, g * light, b * light); };
  // Kept off the bottom of the world, which is always solid.
  const all = new Map(cells.map((cell) => [place(cell.x, cell.y + UP, cell.z), cell]));
  const world = { get: (x: number, y: number, z: number) => all.get(place(x, y, z))?.block ?? (y < UP ? BLOCK.rock : BLOCK.air), form: (x: number, y: number, z: number) => all.get(place(x, y, z))?.form ?? 0, joinable: (x: number, y: number, z: number) => SOLID[all.get(place(x, y, z))?.block ?? 0] === 1 };
  const done = new Set<FallingBlock>();
  for (const cell of cells) {
    const [x, y, z] = [cell.x, cell.y + UP, cell.z];
    if (snowsOver(world, x, y, z)) { done.add(cell); continue; }
    const worn = wornFaces(world, x, y, z);
    if (!worn) continue;
    done.add(cell);
    const top = averageOf(snowsOver(world, x, y + 1, z) ? BLOCK.snowCover : cell.block)[1];
    for (const { side, points, fill } of worn) {
      const from = spots.length / 3;
      for (const { at, move, faces } of points) add(cell.x + at[0]! + move[0]!, cell.y + at[1]! + move[1]!, cell.z + at[2]! + move[2]!, side === 2 ? top : averageOf(cell.block)[0], lightFor(faces) * varied(cell));
      for (const one of fill) order.push(from + one);
    }
  }
  for (const { cell, box, shows } of partsOf(cells)) for (let side = 0; side < 6; side++) {
    if (done.has(cell) || !shows(side)) continue;
    const from = spots.length / 3;
    const corners = CORNERS[side]!;
    for (let i = 0; i < 12; i += 3) add(cell.x + box[corners[i]! * 3]! / 16, cell.y + box[corners[i + 1]! * 3 + 1]! / 16, cell.z + box[corners[i + 2]! * 3 + 2]! / 16, averageOf(cell.block)[side === 2 ? 1 : 0], LIGHT[side]! * varied(cell));
    order.push(from, from + 1, from + 2, from, from + 2, from + 3);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  shape.setIndex(order);
  return shape;
}

const [GOOD, BAD] = [new Color(0.95, 1, 1.12), new Color(1.9, 0.55, 0.45)];
/** How solid it looks when it can go there, and when it can't. */
const [SEEN, FAINT] = [0.78, 0.34];
/** How long the colour takes to change, in seconds. It covers a lot of the screen, so it must never flash. */
const CHANGE = 0.35;
/** How long it takes to appear, and to go away again, in seconds. So a key pressed over and over can't make it flash. */
const APPEARS = 0.5;
/** How quickly it catches up with where it's going. */
const GLIDE = 0.06;

/** A see-through copy of a building where it would go: its own colours if it can go there, and red if it can't. */
export function createReadyView(scene: Scene) {
  const group = new Group();
  group.visible = false;
  // Drawn twice. The first time only says how near everything is, so its own insides never show through. Both are pulled a
  // little nearer, or it would shimmer where it overlaps something already built.
  const near = new MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const fill = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: SEEN, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const [back, front] = [new Mesh(undefined, near), new Mesh(undefined, fill)];
  back.renderOrder = 20;
  front.renderOrder = 21;
  group.add(back, front);
  scene.add(group);
  const shapes = new Map<string, BufferGeometry>();
  let [shown, bad, last, here] = ['', 0, 0, 0];
  return {
    show(spot: Spot | null, time: number): void {
      const since = Math.min(0.1, Math.max(0, time - last));
      last = time;
      const fresh = spot !== null && here === 0;
      here = Math.min(1, Math.max(0, here + (spot ? since : -since) / APPEARS));
      group.visible = here > 0;
      // It fades out where it last was.
      if (!spot) { fill.opacity = (SEEN + (FAINT - SEEN) * bad) * here; return; }
      const { kind, biome, way, size, x, y, z, why } = spot;
      const key = kitKey(kind, biome, way, size);
      if (key !== shown) {
        const shape = shapes.get(key) ?? shapeOf(kitFor(kind, biome, way, size).cells);
        shapes.set(key, shape);
        back.geometry = front.geometry = shape;
        shown = key;
      }
      const towards = why ? 1 : 0;
      bad = fresh ? towards : towards > bad ? Math.min(towards, bad + since / CHANGE) : Math.max(towards, bad - since / CHANGE);
      fill.color.lerpColors(GOOD, BAD, bad);
      fill.opacity = (SEEN + (FAINT - SEEN) * bad) * here;
      const far = Math.hypot(x - group.position.x, y - group.position.y, z - group.position.z);
      // A hair up, so its floor doesn't shimmer against the ground.
      if (fresh || far > 30 || far < 0.02) group.position.set(x, y + 0.01, z);
      else group.position.lerp({ x, y: y + 0.01, z }, 1 - Math.exp(-since / GLIDE));
    },
  };
}

const ICON = 96;
/** A little picture of a building, seen from above one corner. */
function drawReady(icon: HTMLCanvasElement, kind: Ready): void {
  const { cells } = kitFor(kind, 'heartlands', 0);
  const ctx = icon.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  const spot = (x: number, y: number, z: number) => [(x - z) * 0.87, (x + z) * 0.5 - y] as const;
  const ends = cells.flatMap(({ x, y, z }) => [spot(x, y, z + 1), spot(x + 1, y, z), spot(x, y + 1, z), spot(x + 1, y, z + 1)]);
  const [left, right, top, bottom] = [Math.min(...ends.map(([a]) => a)), Math.max(...ends.map(([a]) => a)), Math.min(...ends.map(([, b]) => b)), Math.max(...ends.map(([, b]) => b))];
  const size = (ICON - 8) / Math.max(right - left, bottom - top);
  ctx.setTransform(size, 0, 0, size, ICON / 2 - (left + right) / 2 * size, ICON / 2 - (top + bottom) / 2 * size);
  // Furthest first, so nearer parts cover them.
  const parts = partsOf(cells).sort((a, b) => (a.cell.x + a.cell.y + a.cell.z) - (b.cell.x + b.cell.y + b.cell.z));
  for (const { cell, box, shows } of parts) for (const side of [2, 0, 4]) {
    if (!shows(side)) continue;
    const corners = CORNERS[side]!;
    ctx.beginPath();
    for (let i = 0; i < 12; i += 3) ctx.lineTo(...spot(cell.x + box[corners[i]! * 3]! / 16, cell.y + box[corners[i + 1]! * 3 + 1]! / 16, cell.z + box[corners[i + 2]! * 3 + 2]! / 16));
    ctx.closePath();
    const colour = averageOf(cell.block)[side === 2 ? 1 : 0].clone().multiplyScalar(side === 2 ? 1.15 : side === 0 ? 0.55 : 0.85);
    ctx.fillStyle = ctx.strokeStyle = `#${colour.getHexString()}`;
    ctx.lineWidth = 0.06;
    ctx.fill();
    ctx.stroke();
  }
}

/** The hotbar's other row: the ready-made buildings, on keys 1 to 5. */
export const readyIcons = () => READY.map((kind) => {
  const icon = document.createElement('canvas');
  icon.width = icon.height = ICON;
  drawReady(icon, kind);
  return { icon, name: READY_NAMES[kind] };
});
