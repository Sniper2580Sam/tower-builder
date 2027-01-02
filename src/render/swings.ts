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
export const REST = pose([0.57, -0.47, -1.0], [-0.3, 0.88, -0.3], [-0.6, -0.1, -0.8]);

/**
 * A cut from right to left, a backhand from left to right, a steep chop down to the left, and a flatter backhand. In each,
 * the arm swings the hand right across, and the blade trails behind and whips through. They always take turns, so that
 * each starts where the last one ended. Two in a row from the same side would bring the arm back through the view in
 * between, and over snow that flickers like a strobe light.
 */
export const SWORD: readonly Swing[] = [
  {
    cut: [
      [0.05, pose([0.64, -0.26, -0.94], [0.46, 0.88, 0], [-0.8, 0.2, -0.55])],
      [0.1, pose([0.46, -0.18, -1.02], [0.24, 0.92, -0.3], [-0.95, 0.1, -0.3])],
      [0.14, pose([0.1, -0.22, -1.1], [-0.5, 0.78, -0.36], [-0.85, -0.5, 0.1])],
      [0.18, pose([-0.28, -0.42, -0.98], [-0.95, 0.1, -0.3], [-0.2, -0.95, 0.2])],
      [0.29, pose([-0.5, -0.7, -0.74], [-0.95, -0.3, 0.1], [0.2, -0.9, 0.35])],
    ],
    stay: 0.78, back: [pose([0, -1.9, -0.8], [0.1, 0.9, -0.4], [-0.5, 0, -0.8]), pose([0.5, -1.5, -0.9], [0, 0.95, -0.3], [-0.7, 0, -0.7])], backIn: 0.45, lean: 0.03,
  },
  {
    cut: [
      [0.05, pose([-0.4, -0.38, -0.84], [-0.92, 0.38, 0], [0.4, 0.9, -0.2])],
      [0.1, pose([-0.08, -0.24, -1.02], [-0.7, 0.68, -0.24], [0.7, 0.7, -0.1])],
      [0.14, pose([0.32, -0.18, -1.08], [0.02, 0.95, -0.3], [1, 0, 0])],
      [0.185, pose([0.6, -0.26, -1.0], [0.72, 0.66, -0.2], [0.65, -0.72, 0.2])],
      [0.29, pose([0.66, -0.36, -0.95], [0.86, 0.5, 0], [0.4, -0.8, 0.3])],
    ],
    stay: 0.78, back: [pose([0.8, -0.85, -0.8], [0.45, 0.85, -0.2], [-0.5, 0.2, -0.8])], backIn: 0.35, lean: -0.03,
  },
  {
    cut: [
      [0.05, pose([0.56, -0.22, -0.94], [0.3, 0.94, 0.12], [-0.4, 0.2, -0.9])],
      [0.1, pose([0.42, -0.12, -1.02], [0.14, 0.95, -0.28], [-0.5, -0.1, -0.85])],
      [0.14, pose([0.12, -0.24, -1.12], [-0.34, 0.84, -0.42], [-0.6, -0.5, -0.55])],
      [0.18, pose([-0.14, -0.5, -1.04], [-0.88, 0.16, -0.44], [-0.2, -0.95, 0.1])],
      [0.29, pose([-0.3, -0.8, -0.84], [-0.88, -0.35, -0.3], [0, -0.9, 0.4])],
    ],
    stay: 0.78, back: [pose([0, -1.9, -0.8], [0.1, 0.9, -0.4], [-0.5, 0, -0.8]), pose([0.5, -1.5, -0.9], [0, 0.95, -0.3], [-0.7, 0, -0.7])], backIn: 0.45, lean: 0.022,
  },
  {
    cut: [
      [0.05, pose([-0.34, -0.44, -0.88], [-0.96, 0.16, -0.1], [0.2, 0.95, -0.3])],
      [0.1, pose([-0.04, -0.34, -1.04], [-0.82, 0.42, -0.38], [0.5, 0.8, -0.3])],
      [0.14, pose([0.34, -0.28, -1.08], [-0.1, 0.78, -0.6], [1, 0.1, 0])],
      [0.185, pose([0.6, -0.27, -1.0], [0.78, 0.5, -0.35], [0.55, -0.8, 0.2])],
      [0.29, pose([0.66, -0.36, -0.95], [0.9, 0.42, 0], [0.35, -0.8, 0.4])],
    ],
    stay: 0.78, back: [pose([0.8, -0.85, -0.8], [0.45, 0.85, -0.2], [-0.5, 0.2, -0.8])], backIn: 0.35, lean: -0.026,
  },
];

/** How the battle axe is held: upright on the right, with its edge ahead. */
export const AXE_REST = pose([0.58, -0.6, -1.0], [-0.24, 0.9, -0.32], [-0.5, -0.15, -0.85]);

/**
 * Two heavy chops that take turns: one across from high on the right, and one almost straight down. The axe goes up a
 * little first, over in a moment, and right through. Then it comes back to the right below the view.
 */
export const AXE: readonly Swing[] = [
  {
    cut: [
      [0.06, pose([0.62, -0.18, -0.86], [0.42, 0.88, 0.2], [-0.6, 0.3, -0.75])],
      [0.105, pose([0.5, -0.1, -0.98], [0.22, 0.94, -0.24], [-0.8, 0.05, -0.6])],
      [0.13, pose([0.34, -0.22, -1.1], [-0.04, 0.86, -0.5], [-0.75, -0.55, -0.35])],
      [0.155, pose([0.22, -0.4, -1.1], [-0.36, 0.48, -0.8], [-0.6, -0.75, -0.25])],
      [0.19, pose([-0.2, -0.56, -1.0], [-0.92, 0.05, -0.38], [-0.1, -0.98, 0.1])],
      [0.32, pose([-0.38, -0.98, -0.78], [-0.9, -0.35, -0.2], [0.1, -0.9, 0.4])],
    ],
    stay: 0.42, back: [pose([0, -1.95, -0.8], [0.1, 0.9, -0.4], [-0.5, 0, -0.8]), pose([0.52, -1.5, -0.95], [-0.05, 0.95, -0.3], [-0.6, 0, -0.8])], backIn: 0.36, lean: 0.034,
  },
  {
    cut: [
      [0.06, pose([0.56, -0.16, -0.84], [0.12, 0.93, 0.34], [-0.2, 0.35, -0.9])],
      [0.105, pose([0.48, -0.06, -0.96], [0.0, 0.98, -0.18], [-0.2, -0.15, -0.95])],
      [0.13, pose([0.3, -0.2, -1.14], [-0.1, 0.8, -0.58], [-0.2, -0.7, -0.68])],
      [0.155, pose([0.2, -0.38, -1.16], [-0.34, 0.44, -0.83], [-0.1, -0.85, -0.35])],
      [0.19, pose([0.26, -0.56, -1.12], [-0.3, 0.12, -0.94], [-0.1, -0.98, -0.1])],
      [0.32, pose([0.22, -0.98, -0.92], [-0.3, -0.3, -0.9], [0, -0.94, 0.3])],
    ],
    stay: 0.42, back: [pose([0.46, -1.5, -0.95], [-0.1, 0.8, -0.58], [-0.3, -0.4, -0.85])], backIn: 0.34, lean: 0.012,
  },
];
/** When the axe reaches what it hits. That's later than with the sword, because it's lifted first. */
export const AXE_MEETS = 0.145;

/** How the war hammer is held: in both hands, upright on the right, with its flat face ahead. */
export const MAUL_REST = pose([0.56, -0.48, -1.04], [0.06, 0.91, -0.4], [-0.2, -0.3, -0.93]);

/** One great smash: up over the right shoulder, and straight down on whatever's ahead. It's the same every time. */
export const MAUL: readonly Swing[] = [{
  cut: [
    [0.1, pose([0.45, -0.17, -1.08], [0.26, 1.14, 0.51], [-0.1, 0.4, -0.9])],
    [0.17, pose([0.31, 0, -1.15], [0.17, 1.02, 0.46], [-0.1, 0.2, -0.97])],
    [0.22, pose([0.41, -0.44, -1.33], [-0.03, 0.65, -0.35], [-0.1, -0.56, -0.82])],
    [0.25, pose([0.3, -0.45, -1.13], [-0.18, 0.14, -0.89], [-0.1, -0.9, -0.4])],
    [0.29, pose([0.31, -0.31, -1.03], [-0.29, 0.21, -1.12], [-0.05, -1, -0.04])],
    [0.46, pose([0.13, -0.71, -1], [-0.03, -0.09, -0.98], [-0.05, -0.97, 0.2])],
  ],
  stay: 0.6, back: [pose([0.56, -1.01, -1.14], [-0.31, 0.24, -0.89], [-0.1, -0.9, -0.3]), pose([0.36, -0.72, -1.04], [-0.3, 0.55, -0.48], [-0.15, -0.6, -0.78])], backIn: 0.48, lean: 0.008,
}];

/** How the spear is carried: low on the right, with its point up and ahead, clear of the middle of the view. */
export const SPEAR_REST = pose([0.66, -0.62, -0.5], [-0.2, 0.42, -0.88], [1, 0, 0]);

/**
 * A long, straight thrust at whatever's in the middle of the view, and a higher one. The point drops into line, the
 * arms drive it out, and it comes back the same way. They take turns.
 */
export const SPEAR: readonly Swing[] = [
  {
    cut: [
      [0.05, pose([0.68, -0.61, -0.44], [-0.26, 0.28, -0.92], [1, 0, 0])],
      [0.1, pose([0.5, -0.47, -0.85], [-0.2, 0.15, -0.97], [1, 0, 0])],
      [0.145, pose([0.27, -0.36, -1.72], [-0.1, 0.1, -0.99], [1, 0, 0])],
      [0.21, pose([0.25, -0.35, -1.8], [-0.09, 0.1, -0.99], [1, 0, 0])],
    ],
    stay: 0.25, back: [pose([0.48, -0.5, -0.95], [-0.2, 0.2, -0.96], [1, 0, 0]), pose([0.66, -0.62, -0.5], [-0.2, 0.4, -0.89], [1, 0, 0])], backIn: 0.36, lean: 0.012,
  },
  {
    cut: [
      [0.05, pose([0.68, -0.6, -0.44], [-0.27, 0.24, -0.93], [1, 0, 0])],
      [0.1, pose([0.52, -0.34, -0.85], [-0.21, 0.05, -0.97], [1, 0, 0])],
      [0.145, pose([0.28, -0.25, -1.72], [-0.1, 0.04, -0.99], [1, 0, 0])],
      [0.21, pose([0.26, -0.24, -1.8], [-0.09, 0.04, -0.99], [1, 0, 0])],
    ],
    stay: 0.25, back: [pose([0.5, -0.46, -0.95], [-0.2, 0.17, -0.96], [1, 0, 0]), pose([0.66, -0.62, -0.5], [-0.2, 0.4, -0.89], [1, 0, 0])], backIn: 0.36, lean: -0.012,
  },
];

/** How the hammer is held: upright on the right, with its flat face ahead. */
export const HAMMER_REST = pose([0.56, -0.5, -0.95], [-0.16, 0.92, -0.28], [-0.25, -0.2, -0.9]);

/** One short knock, straight down onto whatever's ahead. It stays on the right, out of the way of what's being mended. */
export const HAMMER: readonly Swing[] = [{
  cut: [
    [0.06, pose([0.54, -0.36, -0.82], [0.02, 0.92, 0.38], [-0.12, 0.35, -0.93])],
    [0.1, pose([0.46, -0.38, -0.98], [-0.14, 0.95, -0.2], [-0.16, -0.2, -0.95])],
    [0.14, pose([0.33, -0.45, -1.16], [-0.3, 0.66, -0.69], [-0.2, -0.7, -0.68])],
    [0.19, pose([0.33, -0.46, -1.16], [-0.3, 0.63, -0.71], [-0.2, -0.72, -0.66])],
  ],
  stay: 0.22, back: [pose([0.46, -0.47, -1.04], [-0.22, 0.82, -0.5], [-0.24, -0.45, -0.85])], backIn: 0.22, lean: 0,
}];

/** Seconds into a cut when the blade has just gone past straight ahead, and sticks for a moment in whatever it hit. */
const MEETS = 0.145;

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
export function createSwings(swings: readonly Swing[], rest: Pose, meets = MEETS) {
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
      if (stuck > 0 && since >= meets) stuck -= dt;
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
      at(Math.max(0, since + (stuck > 0 ? Math.min(0, later) : later)), now);
      return now;
    },
    /** True while it's on its way across, and just after. */
    get cutting(): boolean { return which >= 0 && since < 0.32; },
    /** How far the view should be leaning, in radians. */
    get lean(): number { return which >= 0 && since < 0.24 ? swings[which]!.lean * Math.sin((Math.PI * since) / 0.24) : 0; },
    get which(): number { return which; },
  };
}
