// Takes the pictures in this folder, with no browser or graphics card: node concepts/clans/pictures.mjs [unit numbers]
// With numbers it only draws those units, rough and into a folder it names, to check them while working.
// Needs Python with Pillow, for the words and for saving as jpg. The drawing itself is done by concepts/doors/render.ts.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const server = await createServer({ root: fileURLToPath(new URL('../..', import.meta.url)), server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(path);
const { smallCanvas } = await load('/concepts/clans/canvas.ts');
globalThis.document ??= { createElement: smallCanvas };
const [{ CLANS }, { Soup, render, shrink }, { person, PEOPLE }, { STYLES }, { Box3, Matrix3, Vector3, Group }] = await Promise.all(['/concepts/clans/units.ts', '/concepts/doors/render.ts', '/src/render/people/figures.ts', '/src/render/people/parts.ts', 'three'].map(load));

const wanted = process.argv.slice(2).map(Number);
const folder = mkdtempSync(join(tmpdir(), 'clans-'));
const SIZE = 128;

// The patterns people are painted with, one layer each.
const layers = new Map();
const layerOf = (material) => {
  const dots = material.map?.image?.dots;
  if (!dots) return -1;
  if (!layers.has(dots)) layers.set(dots, layers.size);
  return layers.get(dots);
};
const levels = () => {
  const data = new Uint8Array(layers.size * SIZE * SIZE * 4);
  for (const [dots, i] of layers) for (let y = 0; y < SIZE; y++) data.set(dots.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4), (i * SIZE + y) * SIZE * 4);
  return shrink({ data, size: SIZE, layers: layers.size });
};

/** Adds a figure with its patterns, or as a plain black shape. */
function add(soup, group, black = false) {
  group.updateMatrixWorld(true);
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const shape = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const [place, normal, uv] = ['position', 'normal', 'uv'].map((name) => shape.getAttribute(name));
    const turned = new Matrix3().getNormalMatrix(mesh.matrixWorld);
    const layer = black ? -1 : layerOf(mesh.material);
    const c = mesh.material.color;
    const tint = black ? [0, 0, 0] : [c.r, c.g, c.b];
    const [p, n] = [new Vector3(), new Vector3()];
    const corner = (i) => { p.fromBufferAttribute(place, i).applyMatrix4(mesh.matrixWorld); n.fromBufferAttribute(normal, i).applyMatrix3(turned).normalize(); return [p.x, p.y, p.z, n.x, n.y, n.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, 1, 0]; };
    for (let i = 0; i < place.count; i += 3) soup.triangle(corner(i), corner(i + 1), corner(i + 2), layer, 0, tint);
  });
}
const grass = [...person(STYLES.stout, PEOPLE.raider).children].length && (() => { let found; person(STYLES.stout, PEOPLE.raider).traverse((m) => { if (m.isMesh && m.material.color.getHexString() === '983a29') found ??= m.material; }); return found; })();
function ground(soup) {
  const layer = layerOf(grass);
  const up = (x, z) => [x, 0, z, 0, 1, 0, x * 0.3, z * 0.3, 1, 0];
  const random = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5; return n - Math.floor(n); };
  for (let x = -40; x < 40; x++) for (let z = -90; z < 30; z++) {
    const shade = 0.92 + random(x, z) * 0.16;
    const tint = [0.2 * shade, 0.36 * shade, 0.1 * shade];
    soup.triangle(up(x, z), up(x, z + 1), up(x + 1, z + 1), layer, 0, tint);
    soup.triangle(up(x, z), up(x + 1, z + 1), up(x + 1, z), layer, 0, tint);
  }
}

/** One scale for a whole row, so that its three can be compared, with each in the middle of its picture. */
function shots(figures, width, height) {
  const boxes = figures.map((f) => new Box3().setFromObject(f));
  const tall = Math.max(...boxes.map(({ min, max }) => Math.max((max.y + 0.05) / 0.86, (((max.x - min.x) / width) * height) / 0.9)));
  return boxes.map(({ min, max }) => ({ at: [(min.x + max.x) / 2, tall * 0.42, (min.z + max.z) / 2], turn: 0, up: 6, far: tall / 2 / Math.tan((8 * Math.PI) / 180), wide: 16 }));
}
function picture(path, soup, where, width, height, fine) {
  writeFileSync(path, Buffer.concat([Buffer.from(`P6 ${width} ${height} 255\n`), render(soup, levels(), where, width, height, undefined, fine)]));
  return path;
}
const turned = (unit) => { const all = new Group(); const made = unit.make(); made.rotation.y = ((unit.turn ?? 0) * Math.PI) / 180; all.add(made); return all; };

const [wide, high] = [430, 520];
const plan = { folder, clans: [] };
let number = 0;
for (const { clan, name, rows } of CLANS) {
  const about = { clan, name, rows: [] };
  for (const { role, units } of rows) {
    const cells = [];
    const figures = units.map(turned);
    // One of our own stands beside the big beasts, to show their size.
    const big = clan === 'forest' && role === 'Siege';
    const scenes = figures.map((f) => { if (!big) return f; const all = new Group(); const us = person(STYLES.stout, PEOPLE.player); const { min, max } = new Box3().setFromObject(f); us.position.set(max.y > 4.5 && max.x - min.x > 5 ? -1.6 : min.x - 0.35, 0, max.x - min.x > 5 ? 2.8 : 0.9); us.rotation.y = 0.3; all.add(f, us); return all; });
    const where = shots(scenes, wide, high);
    for (const [k, unit] of units.entries()) {
      number++;
      if (wanted.length && !wanted.includes(number)) continue;
      const soup = new Soup();
      ground(soup);
      add(soup, scenes[k]);
      const colour = picture(join(folder, `${number}.ppm`), soup, where[k], wide, high, wanted.length ? 1 : 2);
      const dark = new Soup();
      add(dark, figures[k], true);
      // Outlines are all drawn to one scale: 60 dots to a block.
      const outline = picture(join(folder, `${number}-outline.ppm`), dark, { at: [0, 3.25, 0], turn: 0, up: 2, far: 7 / 2 / Math.tan((6 * Math.PI) / 180), wide: 12 }, 420, 420, 1);
      cells.push({ number, name: unit.name, colour, outline });
    }
    about.rows.push({ role, cells });
  }
  plan.clans.push(about);
}
await server.close();
if (wanted.length) console.log(folder);
else {
  writeFileSync(join(folder, 'plan.json'), JSON.stringify(plan));
  const done = spawnSync('python3', [fileURLToPath(new URL('sheets.py', import.meta.url)), join(folder, 'plan.json'), fileURLToPath(new URL('.', import.meta.url))], { encoding: 'utf8' });
  console.log(done.stdout || done.stderr);
  if (!process.env.KEEP) rmSync(folder, { recursive: true });
  else console.log(folder);
}
