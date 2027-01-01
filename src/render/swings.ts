import { Vector3 } from 'three';

/**
 * How a held weapon moves, whatever it looks like, so that other weapons can have swings of their own. Everything is
 * seen from the eyes: x is right, y is up and -z is ahead.
 */
export interface Pose {
  /** Where the hand is. */
  grip: Vector3;
  /** Which way the blade points, from the hand to its tip. */
  blade: Vector3;
  /** Which way the sharp edge faces. */
  edge: Vector3;
}

type Three = readonly [number, number, number];
const pose = (grip: Three, blade: Three, edge: Three): Pose => ({ grip: new Vector3(...grip), blade: new Vector3(...blade).normalize(), edge: new Vector3(...edge).normalize() });

/** One cut. The first move starts from wherever the weapon already is, so there's no wind-up and each cut flows into the next. */
export interface Swing {
  /** The places it passes through, each with how many seconds into the cut it gets there. */
  cut: readonly (readonly [number, Pose])[];
  /** Seconds from the start until it heads back. It waits that long for the next cut. */
  stay: number;
  /** Places on the way back, below the view. */
  back: readonly Pose[];
  /** Seconds to get back. */
  backIn: number;
  /** How far the view leans, in radians: positive is to the left. */
  lean: number;
}

/** How the sword is held when nothing is happening. */
export const REST = pose([0.6, -0.43, -0.98], [-0.2, 0.9, -0.38], [-0.72, -0.1, -0.6]);

/**
 * Right to left, back from left to right, then an overhead chop. Each crosses the view once and comes back below it:
 * crossing both ways at every swing would flicker like a strobe light.
 */
export const SWORD: readonly Swing[] = [
  {
    cut: [
      [0.04, pose([0.5, -0.2, -0.95], [-0.12, 0.85, -0.5], [-0.95, -0.25, -0.1])],
      [0.09, pose([0.16, -0.16, -1.05], [-0.48, 0.42, -0.77], [-0.8, -0.5, 0.2])],
      [0.14, pose([-0.26, -0.34, -0.95], [-0.95, 0.02, -0.34], [-0.3, -0.4, 0.85])],
      [0.26, pose([-0.42, -0.56, -0.8], [-0.93, -0.12, 0.05], [0.05, -0.4, 0.9])],
    ],
    stay: 0.78, back: [pose([0, -1.9, -0.8], [0.1, 0.9, -0.4], [-0.5, 0, -0.8]), pose([0.5, -1.5, -0.9], [0, 0.95, -0.3], [-0.7, 0, -0.7])], backIn: 0.45, lean: 0.03,
  },
  {
    cut: [
      [0.045, pose([-0.24, -0.36, -0.95], [-0.72, 0.34, -0.6], [0.65, 0.05, -0.75])],
      [0.095, pose([0.14, -0.2, -1.05], [0.02, 0.42, -0.9], [1, 0.1, 0.05])],
      [0.145, pose([0.56, -0.2, -0.95], [0.78, 0.42, -0.45], [0.5, 0, 0.87])],
      [0.26, pose([0.74, -0.3, -0.84], [0.8, 0.6, 0.02], [0, 0, 1])],
    ],
    stay: 0.78, back: [pose([0.74, -0.8, -0.86], [0.45, 0.85, -0.2], [-0.5, 0.2, -0.8])], backIn: 0.35, lean: -0.03,
  },
  {
    cut: [
      [0.06, pose([0.44, -0.04, -0.85], [0.08, 0.98, 0.1], [-0.1, 0.1, -1])],
      [0.12, pose([0.24, -0.08, -1.02], [-0.06, 0.62, -0.78], [-0.05, -0.78, -0.62])],
      [0.17, pose([0.12, -0.42, -1.0], [-0.08, -0.2, -0.97], [0, -0.97, 0.2])],
      [0.27, pose([0.13, -0.72, -0.85], [-0.1, -0.45, -0.88], [0, -0.88, 0.45])],
    ],
    stay: 0.3, back: [pose([0.45, -1.6, -0.85], [0.1, 0.9, -0.4], [-0.4, -0.3, -0.85])], backIn: 0.3, lean: 0.012,
  },
];

/** A click this long after the last one starts again from the first cut. */
export const CHAIN = 0.85;

const between = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number, ends: readonly [number, number, number, number], out: Vector3) => {
  // A smooth curve through b and c, allowing for how long each part takes.
  const [ta, tb, tc, td] = ends;
  const long = tc - tb;
  const u = (t - tb) / long;
  const into = (axis: 'x' | 'y' | 'z') => {
    const [from, to] = [((c[axis] - a[axis]) / (tc - ta)) * long, ((d[axis] - b[axis]) / (td - tb)) * long];
    return (2 * u ** 3 - 3 * u ** 2 + 1) * b[axis] + (u ** 3 - 2 * u ** 2 + u) * from + (3 * u ** 2 - 2 * u ** 3) * c[axis] + (u ** 3 - u ** 2) * to;
  };
  return out.set(into('x'), into('y'), into('z'));
};

/** Where it is this far along a list of places. */
function along(path: readonly (readonly [number, Pose])[], t: number, out: Pose): void {
  const last = path.length - 1;
  if (t >= path[last]![0]) return copy(path[last]![1], out);
  let i = 0;
  while (path[i + 1]![0] <= t) i++;
  const four = [path[Math.max(0, i - 1)]!, path[i]!, path[i + 1]!, path[Math.min(last, i + 2)]!] as const;
  const times = four.map(([when]) => when) as [number, number, number, number];
  // At either end it has nothing to curve from, so it starts and stops gently.
  if (i === 0) times[0] -= 1e-3;
  if (i + 1 === last) times[3] += 1e-3;
  for (const key of ['grip', 'blade', 'edge'] as const) between(four[0][1][key], four[1][1][key], four[2][1][key], four[3][1][key], t, times, out[key]);
  out.blade.normalize();
  out.edge.normalize();
}
function copy(from: Pose, to: Pose): void {
  for (const key of ['grip', 'blade', 'edge'] as const) to[key].copy(from[key]);
}
const blank = (): Pose => pose([0, 0, 0], [0, 1, 0], [0, 0, -1]);

/** One weapon's swings. */
export function createSwings(swings: readonly Swing[], rest: Pose) {
  let which = -1;
  /** Seconds since the last swing began, not counting time stuck in something. */
  let since = Infinity;
  /** How much longer the blade is stuck. */
  let stuck = 0;
  let wait = Infinity;
  let path: (readonly [number, Pose])[] = [];
  const now = blank();

  const at = (time: number, out: Pose): void => {
    if (which < 0 || time >= path[path.length - 1]![0]) return copy(rest, out);
    along(path, time, out);
  };
  return {
    /** Call every step. `landed` is how long to stick in whatever was just hit. */
    step(dt: number, swung: boolean, landed: number): void {
      wait += dt;
      if (swung) {
        const from = blank();
        at(since, from);
        which = wait <= CHAIN ? (which + 1) % swings.length : 0;
        const { cut, stay, back, backIn } = swings[which]!;
        const home = [...back, rest].map((one, i, all) => [stay + (backIn * (i + 1)) / all.length, one] as const);
        path = [[0, from], ...cut, [stay, cut[cut.length - 1]![1]], ...home];
        since = wait = 0;
      }
      if (landed) stuck = landed;
      // Halfway through the cut, where it meets what it hit.
      if (stuck > 0 && since >= 0.09) stuck -= dt;
      else since += dt;
    },
    /** Puts it away, ready to start from the first cut. */
    reset(): void {
      which = -1;
      since = wait = Infinity;
      stuck = 0;
    },
    /** Where the weapon is, `later` seconds after the last step. */
    now(later = 0): Pose {
      at(since + (stuck > 0 ? 0 : later), now);
      return now;
    },
    /** How far the view should be leaning, in radians. */
    get lean(): number { return which >= 0 && since < 0.24 ? swings[which]!.lean * Math.sin((Math.PI * since) / 0.24) : 0; },
    get which(): number { return which; },
  };
}
