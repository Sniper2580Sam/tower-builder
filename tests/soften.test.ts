import { describe, expect, it } from 'vitest';
import { bendFor, bitFor, CUTS, fillFor, MOST } from '../src/render/soften';

/** The land around a side, drawn from how high it is: 0 is level with the side's own layer, and -1 is lower. */
const from = (height: (u: number, v: number) => number) => {
  let land = 0;
  for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) for (const deep of [0, 1]) if (height(u, v) >= deep) land |= bitFor(u, v, deep);
  return land;
};
const many = CUTS.length;
const moveAt = (land: number, row: number, column: number) => [...bendFor(land).moves.slice((row * many + column) * 3, (row * many + column) * 3 + 3)];

describe('softer land', () => {
  it('leaves flat ground alone', () => {
    const { edges, moves, rough } = bendFor(from(() => 0));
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
    expect(bendFor(lip).edges).toBe(1 | 2 | 4);
  });
  it('never moves an edge that carries on flat, or anything too far, in any arrangement', () => {
    for (let heights = 0; heights < 3 ** 8; heights += 7) {
      const around = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (Math.floor(heights / 3 ** i) % 3) - 1);
      const land = from((u, v) => (u || v ? around[((v + 1) * 3 + u + 1) - Number(v * 3 + u > 0)]! : 0));
      const { edges, moves } = bendFor(land);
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
