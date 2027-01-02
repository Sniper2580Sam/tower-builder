import { Box3, type BufferGeometry, Ray, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { chunkShapes, roundSides } from '../src/render/blocks';
import { bendFor, bitFor, CUTS, fillFor, MOST } from '../src/render/soften';
import { BLOCK } from '../src/world/blocks';
import { blockIndex, CHUNK, HEIGHT, type Land } from '../src/world/generate';
import { World } from '../src/world/world';

/** The land around a side, drawn from how high it is: 0 is level with the side's own layer, and -1 is lower. */
const from = (height: (u: number, v: number) => number) => {
  let land = 0;
  for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) for (const deep of [0, 1]) if (height(u, v) >= deep) land |= bitFor(u, v, deep);
  return land;
};
const many = CUTS.length;
const moveAt = (land: number, row: number, column: number) => [...bendFor(land, 1).moves.slice((row * many + column) * 3, (row * many + column) * 3 + 3)];

describe('softer land', () => {
  it('leaves flat ground alone', () => {
    const { edges, moves, rough } = bendFor(from(() => 0), 1);
    expect(edges).toBe(0);
    expect([...moves].every((by) => by === 0)).toBe(true);
    expect([...rough].every((one) => one === 0)).toBe(true);
  });
  it('sinks the lip of a step, fills in the foot of one, and turns neither edge that carries on flat', () => {
    const lip = from((u) => (u > 0 ? -1 : 0));
    const foot = from((u) => (u > 0 ? 1 : 0));
    expect(moveAt(lip, 2, many - 1)[2]).toBeLessThan(-0.1);
    expect(moveAt(foot, 2, many - 1)[2]).toBeGreaterThan(0.1);
    // The left edge is further from the step than the box reaches, but the top and bottom run into it.
    expect(bendFor(lip, 1).edges).toBe(1 | 2 | 4);
  });
  it('never moves an edge that carries on flat, or anything too far, in any arrangement', () => {
    for (let heights = 0; heights < 3 ** 8; heights += 7) {
      const around = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (Math.floor(heights / 3 ** i) % 3) - 1);
      const land = from((u, v) => (u || v ? around[((v + 1) * 3 + u + 1) - Number(v * 3 + u > 0)]! : 0));
      const { edges, moves } = bendFor(land, 1);
      expect(Math.max(...moves.map(Math.abs))).toBeLessThanOrEqual(MOST + 1e-5);
      for (let i = 0; i < many; i++) for (const [edge, row, column] of [[0, 0, i], [1, i, many - 1], [2, many - 1, i], [3, i, 0]] as const) if (!(edges & (1 << edge))) expect(moveAt(land, row, column).every((by) => by === 0)).toBe(true);
    }
  });
  it('covers a whole side whichever edges bend, and leaves the others whole', () => {
    const place = (i: number) => [CUTS[i % many]!, CUTS[Math.floor(i / many)]!] as const;
    for (let edges = 0; edges < 16; edges++) {
      const fill = fillFor(edges);
      let area = 0;
      const used = new Set(fill);
      for (let i = 0; i < fill.length; i += 3) {
        const [[ax, ay], [bx, by], [cx, cy]] = [place(fill[i]!), place(fill[i + 1]!), place(fill[i + 2]!)];
        const twice = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        // Anticlockwise, so every one can be seen from outside.
        expect(twice).toBeGreaterThanOrEqual(0);
        area += twice / 2;
      }
      expect(area).toBeCloseTo(1, 9);
      for (let i = 1; i < many - 1; i++) for (const [edge, at] of [[0, i], [1, i * many + many - 1], [2, (many - 1) * many + i], [3, i * many]] as const) expect(used.has(at)).toBe((edges & (1 << edge)) !== 0);
    }
  });
});

describe('the softened land', () => {
  const chance = (x: number, z: number, salt: number) => { const v = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453; return v - Math.floor(v); };
  /** Ground that goes up and down by a few blocks everywhere, with holes in its sides, and things built on it. */
  const bumpy: Land = {
    chunk: (cx, cz) => {
      const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT);
      for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
        const [wx, wz] = [cx * CHUNK + x, cz * CHUNK + z];
        const top = 5 + Math.floor(chance(Math.floor(wx / 3), Math.floor(wz / 3), 1) * 4) + Math.floor(chance(wx, wz, 2) * 1.6);
        for (let y = 0; y <= top; y++) cells[blockIndex(x, y, z)] = y > 1 && chance(wx * 3 + y, wz * 5 - y, 3) < 0.06 ? BLOCK.air : y === top ? BLOCK.grass : BLOCK.dirt;
        const what = chance(wx, wz, 4);
        if (what < 0.12) for (let y = 1; y < 3; y++) cells[blockIndex(x, top + y, z)] = what < 0.05 ? BLOCK.stone : what < 0.09 ? BLOCK.oakLog : BLOCK.oakLeaves;
        else if (what < 0.15) cells[blockIndex(x, top, z)] = BLOCK.stone;
      }
      return cells;
    },
    start: () => ({ x: 0.5, y: 20, z: 0.5 }),
  };
  it('has no gaps anywhere, even between chunks or beside things that are built', () => {
    const world = new World(bumpy);
    const open = new Map<string, number>();
    let moved = 0;
    for (let cx = -1; cx < 2; cx++) for (let cz = -1; cz < 2; cz++) {
      const shape = chunkShapes(world, cx, cz, undefined, true).solid!;
      const [position, soft, index] = [shape.getAttribute('position'), shape.getAttribute('soft').array, shape.getIndex()!.array];
      const place = (i: number) => {
        moved += Number(soft[i * 4 + 3] !== 0);
        const at = [0, 1, 2].map((axis) => (position.array[i * 3 + axis]! + [cx * CHUNK, 0, cz * CHUNK][axis]!) + soft[i * 4 + axis]! / 127 * MOST);
        return at.map((v) => v.toFixed(4)).join();
      };
      for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
        const [a, b] = [place(index[i + k]!), place(index[i + (k + 1) % 3]!)];
        if (a === b) continue;
        // Two triangles that meet go along their shared edge opposite ways, so they cancel out.
        const [key, way] = a < b ? [`${a} ${b}`, 1] : [`${b} ${a}`, -1];
        open.set(key, (open.get(key) ?? 0) + way);
      }
    }
    expect(moved).toBeGreaterThan(50000);
    // The outside of the nine chunks is open, because the next ones aren't drawn.
    const inside = (key: string) => key.split(' ').every((at) => { const [x, , z] = at.split(',').map(Number); return x! > -CHUNK + 1 && x! < CHUNK * 2 - 1 && z! > -CHUNK + 1 && z! < CHUNK * 2 - 1; });
    expect([...open].filter(([key, left]) => left !== 0 && inside(key)).map(([key]) => key).slice(0, 5)).toEqual([]);
  });

  it('puts cracks exactly on the rounded land', () => {
    const world = new World(bumpy);
    const places = (shape: BufferGeometry, x0: number) => {
      const [at, soft] = [shape.getAttribute('position').array, shape.getAttribute('soft').array];
      return Array.from({ length: at.length / 3 }, (_, i) => [0, 1, 2].map((axis) => (at[i * 3 + axis]! - (axis === 0 ? x0 : 0) + soft[i * 4 + axis]! / 127 * MOST).toFixed(3)).join());
    };
    const land = new Set(places(chunkShapes(world, 1, 0, undefined, true).solid!, 0));
    const cells = Array.from({ length: 60 }, (_, i) => { const [x, z] = [CHUNK + 1 + (i % 14), 1 + Math.floor(i / 5)]; let y = HEIGHT - 1; while (world.get(x, y, z) !== BLOCK.grass && y > 0) y--; return { x, y, z }; });
    const sides = roundSides(world, cells)!;
    const cracks = places(sides, CHUNK);
    expect(cracks.length).toBeGreaterThan(500);
    expect(cracks.filter((at) => !land.has(at))).toEqual([]);
    expect(sides.getAttribute('uv').count).toBe(cracks.length);
  });
  it('never comes near anyone\'s eyes, however tightly they dig', () => {
    // A lump of rock, full of small holes, tunnels and shafts.
    const holes: Land = {
      chunk: (cx, cz) => {
        const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT);
        for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) for (let y = 0; y < 24; y++) {
          const [wx, wz] = [cx * CHUNK + x, cz * CHUNK + z];
          const open = y > 1 && (chance(wx, wz, Math.floor(y / 2)) < 0.3 || chance(wx, wz * 3, y + 40) < 0.12 || chance(Math.floor(wx / 3), Math.floor(wz / 3), Math.floor(y / 3) + 90) < 0.15);
          cells[blockIndex(x, y, z)] = open ? BLOCK.air : BLOCK.rock;
        }
        return cells;
      },
      start: () => ({ x: 0.5, y: 30, z: 0.5 }),
    };
    const world = new World(holes);
    const shape = chunkShapes(world, 0, 0, undefined, true).solid!;
    const [position, soft, index] = [shape.getAttribute('position').array, shape.getAttribute('soft').array, shape.getIndex()!.array];
    const near = new Map<string, Triangle[]>();
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3(...[0, 1, 2].map((axis) => position[index[i + k]! * 3 + axis]! + soft[index[i + k]! * 4 + axis]! / 127 * MOST) as [number, number, number]));
      const box = new Box3().setFromPoints([a!, b!, c!]).expandByScalar(0.6);
      for (let x = Math.floor(box.min.x); x <= box.max.x; x++) for (let y = Math.floor(box.min.y); y <= box.max.y; y++) for (let z = Math.floor(box.min.z); z <= box.max.z; z++) {
        const key = `${x},${y},${z}`;
        if (!near.has(key)) near.set(key, []);
        near.get(key)!.push(new Triangle(a, b, c));
      }
    }
    const clear = (x: number, y: number, z: number, under: number) => {
      for (const dx of [-0.299, 0.299]) for (const dz of [-0.299, 0.299]) for (let h = -under + 0.001; ; h += 0.9) {
        const up = Math.min(h, 0.179);
        if (world.get(Math.floor(x + dx), Math.floor(y + up), Math.floor(z + dz))) return false;
        if (up === 0.179) break;
      }
      return true;
    };
    let [looked, least, where] = [0, 1, ''];
    const spot = new Vector3();
    for (let x = 1; x < CHUNK - 1; x++) for (let z = 1; z < CHUNK - 1; z++) for (let y = 2; y < 24; y++) {
      if (world.get(x, y, z)) continue;
      for (const fx of [0.3, 0.5, 0.7]) for (const fz of [0.3, 0.5, 0.7]) for (const [eye, under] of [[0.62, 1.62], [0.82, 1.8], [0.2, 1.2], [0.45, 0.45]] as const) {
        const at = new Vector3(x + fx, y + eye, z + fz);
        if (!clear(at.x, at.y, at.z, under)) continue;
        looked++;
        const middle = new Vector3(x + 0.5, y + 0.5, z + 0.5);
        const way = at.clone().sub(middle);
        const ray = new Ray(middle, way.clone().normalize());
        for (const side of near.get(`${x},${y},${z}`) ?? []) {
          const far = side.closestPointToPoint(at, spot).distanceTo(at);
          // Past the surface is as bad as on it.
          const through = way.length() > 0 && (ray.intersectTriangle(side.a, side.b, side.c, false, spot)?.distanceTo(middle) ?? 9) < way.length();
          if ((through ? 0 : far) < least) [least, where] = [through ? 0 : far, `${x},${y},${z} ${fx} ${eye} ${fz}`];
        }
      }
    }
    expect(looked).toBeGreaterThan(3000);
    expect(least, where).toBeGreaterThan(0.1);
  });
});
