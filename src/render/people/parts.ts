import {
  BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, type Group, Mesh,
  MeshStandardMaterial, RepeatWrapping, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';

/** Small patterns drawn by our own code, tinted by each part's colour. */
export type Pattern = 'plain' | 'mail' | 'cloth' | 'wood' | 'fur' | 'quilt';
const patterns = new Map<Pattern, CanvasTexture>();
function pattern(name: Pattern): CanvasTexture {
  const had = patterns.get(name);
  if (had) return had;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 128, 128);
  let state = 77;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  if (name === 'mail') {
    ctx.fillStyle = '#9a9a9a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.lineWidth = 2.6;
    for (let row = 0; row < 17; row++) for (let i = -1; i < 17; i++) {
      ctx.strokeStyle = (row + i) % 2 ? '#fff' : '#d8d8d8';
      ctx.beginPath();
      ctx.arc(i * 8 + (row % 2) * 4, row * 8, 4.4, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }
  } else if (name === 'quilt') {
    ctx.strokeStyle = '#b5b5b5';
    ctx.lineWidth = 4;
    for (let i = -128; i < 256; i += 32) for (const way of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(i, way > 0 ? 0 : 128);
      ctx.lineTo(i + 128, way > 0 ? 128 : 0);
      ctx.stroke();
    }
  } else if (name !== 'plain') {
    const [count, long, thick] = { cloth: [500, 10, 2], wood: [170, 70, 3], fur: [1100, 15, 3] }[name] as [number, number, number];
    for (let i = 0; i < count; i++) {
      const light = Math.round((name === 'fur' ? 150 : 205) + random() * (name === 'fur' ? 105 : 50));
      ctx.fillStyle = `rgb(${light},${light},${light})`;
      ctx.fillRect(random() * 128, random() * 128 - long / 2, thick, long);
    }
  }
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  result.wrapS = result.wrapT = RepeatWrapping;
  patterns.set(name, result);
  return result;
}

export type Paint = readonly [colour: string, pattern?: Pattern, metal?: number];
const materials = new Map<string, MeshStandardMaterial>();
const material = ([colour, kind = 'plain', metal = 0]: Paint, flat: boolean): MeshStandardMaterial => {
  const key = `${colour}${kind}${metal}${flat}`;
  let found = materials.get(key);
  if (!found) {
    found = new MeshStandardMaterial({ color: new Color(colour), map: pattern(kind), roughness: metal ? 0.42 : 0.9, metalness: metal, flatShading: flat, side: DoubleSide });
    materials.set(key, found);
  }
  return found;
};

/** How a style shapes people. Lengths are in blocks. */
export interface Style {
  head: number; neck: number; torso: number; leg: number; arm: number; shoulders: number;
  /** Thickness of the limbs, hands and boots. */
  bulk: number;
  /** Cut in flat facets instead of smooth curves. */
  faceted: boolean;
  /** How finely the curves are made, from 1 down. People in the game are made of fewer pieces than the pictures of them. */
  detail?: number;
}
export const STYLES = {
  stout: { head: 0.4375, neck: 0.04, torso: 0.57, leg: 0.74, arm: 0.54, shoulders: 0.6, bulk: 1.2, faceted: false },
  heroic: { head: 0.315, neck: 0.055, torso: 0.58, leg: 0.88, arm: 0.57, shoulders: 0.56, bulk: 1.06, faceted: false },
  faceted: { head: 0.315, neck: 0.06, torso: 0.58, leg: 0.84, arm: 0.57, shoulders: 0.57, bulk: 1.08, faceted: true },
} satisfies Record<string, Style>;

type At = readonly [number, number, number];
/** One slice of a body: its height, width, depth, and how far forward it sits. */
export type Slice = readonly [y: number, wide: number, deep: number, forward?: number];

/** A rounded shape described by slices from bottom to top, like a body or a head. */
export class Body {
  constructor(readonly slices: readonly Slice[], readonly square = 2.3, readonly folds = 0, readonly foldSize = 0) {}
  private slice(v: number): [number, number, number, number] {
    const last = this.slices.length - 1;
    const place = Math.min(Math.max(v, 0), 1) * last;
    const i = Math.min(Math.floor(place), last - 1);
    const t = place - i;
    const pick = (k: number, n: number) => this.slices[Math.min(Math.max(k, 0), last)]![n] ?? 0;
    return [0, 1, 2, 3].map((n) => {
      const [a, b, c, d] = [pick(i - 1, n), pick(i, n), pick(i + 1, n), pick(i + 2, n)];
      return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    }) as [number, number, number, number];
  }
  /** A point on the surface. Angle 0 is the front, and v runs from the bottom to the top. */
  at(v: number, angle: number, out = 0): [number, number, number] {
    const [y, w, d, f] = this.slice(v);
    const bend = (n: number) => Math.sign(n) * Math.abs(n) ** (2 / this.square);
    const fold = 1 + this.foldSize * (1 - v) * Math.cos(this.folds * angle);
    return [bend(Math.sin(angle)) * (Math.max(w, 0.002) / 2 * fold + out), y, bend(Math.cos(angle)) * (Math.max(d, 0.002) / 2 * fold + out) + f];
  }
}

export interface Cut { from?: number; to?: number; low?: number; high?: number; out?: number; round?: number; lean?: number }

export class Maker {
  private readonly fine: (pieces: number, least: number) => number;
  constructor(readonly style: Style) {
    this.fine = (pieces, least) => Math.max(least, Math.round(pieces * (style.detail ?? 1)));
  }
  add(to: Group, shape: BufferGeometry, paint: Paint, [x, y, z]: At = [0, 0, 0]): Mesh {
    const mesh = new Mesh(shape, material(paint, this.style.faceted));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  }
  /** A whole rounded shape, or with a cut just part of its surface: a belt, a strap, a hood. */
  body(to: Group, body: Body, paint: Paint, at: At = [0, 0, 0], cut: Cut = {}): Mesh {
    const { from = -Math.PI, to: end = Math.PI, low = 0, high = 1, out = 0, round = 0, lean = 0 } = cut;
    const whole = end - from > 6.28;
    const around = Math.max(3, Math.round(((end - from) / (Math.PI * 2)) * (this.style.faceted ? 11 : this.fine(Math.max(36, body.folds * 7), 8))));
    const up = Math.max(2, Math.round((high - low) * (body.slices.length - 1) * (this.style.faceted ? 1 : this.fine(5, 1))));
    const points: number[] = [], uvs: number[] = [], faces: number[] = [];
    for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) {
      const v = low + ((high - low) * j) / up;
      // A rounded edge, for things like belts.
      const edge = Math.sin((Math.PI * j) / up) ** 0.5 * (whole ? 1 : Math.sin((Math.PI * i) / around) ** 0.5);
      const p = body.at(v, from + (lean * j) / up + ((end - from) * i) / around, out + round * edge);
      points.push(...p);
      uvs.push(((from + ((end - from) * i) / around) * 0.16) / 0.28, p[1] / 0.28);
      if (i < around && j < up) {
        const k = j * (around + 1) + i;
        faces.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
      }
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    shape.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    shape.setIndex(faces);
    shape.computeVertexNormals();
    if (whole) {
      // Smooth the join at the back.
      const n = shape.getAttribute('normal');
      for (let j = 0; j <= up; j++) {
        const [a, b] = [j * (around + 1), j * (around + 1) + around];
        const sum = [n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)] as const;
        const long = Math.hypot(...sum) || 1;
        for (const k of [a, b]) n.setXYZ(k, sum[0] / long, sum[1] / long, sum[2] / long);
      }
    }
    return this.add(to, shape, paint, at);
  }
  ball(to: Group, r: number, paint: Paint, at: At, squash: At = [1, 1, 1]): Mesh {
    const mesh = this.add(to, new SphereGeometry(r, this.style.faceted ? 8 : this.fine(20, 6), this.style.faceted ? 6 : this.fine(14, 4)), paint, at);
    mesh.scale.set(...squash);
    return mesh;
  }
  pill(to: Group, r: number, long: number, paint: Paint, at: At): Mesh {
    return this.add(to, new CapsuleGeometry(r, long, this.style.faceted ? 1 : this.fine(5, 1), this.style.faceted ? 6 : this.fine(12, 5)), paint, at);
  }
  rod(to: Group, r: number, long: number, paint: Paint, at: At, end = r): Mesh {
    return this.add(to, new CylinderGeometry(end, r, long, this.style.faceted ? 7 : this.fine(18, 6)), paint, at);
  }
  cone(to: Group, r: number, tall: number, paint: Paint, at: At, sides = this.style.faceted ? 6 : 16): Mesh {
    return this.add(to, new ConeGeometry(r, tall, sides), paint, at);
  }
  ring(to: Group, r: number, thick: number, paint: Paint, at: At, turn = Math.PI * 2): Mesh {
    return this.add(to, new TorusGeometry(r, thick, this.fine(8, 4), this.fine(36, 8), turn), paint, at);
  }
  /** A flat shape with soft edges, for blades, shields and badges. Each point is x and y. */
  cut(to: Group, points: readonly (readonly [number, number])[], thick: number, paint: Paint, at: At, curved = false, edge = 0.006): Mesh {
    const shape = new Shape();
    points.forEach(([x, y], i) => {
      if (i === 0) shape.moveTo(x, y);
      else if (!curved) shape.lineTo(x, y);
    });
    if (curved) shape.splineThru(points.slice(1).map(([x, y]) => ({ x, y })) as never);
    const solid = new ExtrudeGeometry(shape, { depth: thick, bevelSize: edge, bevelThickness: edge, bevelSegments: this.style.faceted ? 1 : this.fine(3, 1), curveSegments: this.fine(10, 4) });
    solid.translate(0, 0, -thick / 2);
    const uv = solid.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
    return this.add(to, solid, paint, at);
  }
}
