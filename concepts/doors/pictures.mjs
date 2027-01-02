// Takes the pictures in this folder, with no browser or graphics card: node concepts/doors/pictures.mjs [numbers]
// Needs Python with Pillow, for the labels and for saving as jpg. Add --quick for small rough ones.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// People are painted on a canvas, which isn't here. Only their colours are used.
const blank = () => new Proxy(function () {}, { get: (_, key) => (key === 'data' ? new Uint8ClampedArray(128 * 128 * 4) : key === Symbol.toPrimitive ? () => 0 : blank()), apply: () => blank(), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: blank, addEventListener() {} }) };

const quick = process.argv.includes('--quick');
const wanted = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const server = await createServer({ root: fileURLToPath(new URL('../..', import.meta.url)), server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(path);
const [{ CONCEPTS }, { render, shrink }, { EXTRA, paintExtra, startExtra }, { pictureStack }] = await Promise.all(['/concepts/doors/scenes.ts', '/concepts/doors/render.ts', '/concepts/doors/pieces.ts', '/src/render/kit-pictures.ts'].map(load));

const { data, width: size, depth } = pictureStack().image;
startExtra(depth);
const all = new Uint8Array(data.length + EXTRA.length * size * size * 4);
all.set(data);
EXTRA.forEach((name, i) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) all.set([...paintExtra(name, x, y).map((v) => Math.min(255, Math.round(v))), 255], data.length + ((i * size + size - 1 - y) * size + x) * 4); });
const levels = shrink({ data: all, size, layers: depth + EXTRA.length });

const folder = mkdtempSync(join(tmpdir(), 'doors-'));
const whole = quick ? 750 : 1300;
for (const [i, { name, rows }] of CONCEPTS.entries()) {
  const number = i + 1;
  if (wanted.length && !wanted.includes(number)) continue;
  const parts = rows.flatMap((panels, row) => {
    const width = Math.floor((whole - 8 * (panels.length - 1)) / panels.length);
    const height = Math.round(whole * (panels.length > 1 ? 0.62 : 0.52));
    return panels.map(({ label, shot, make }, k) => {
      const path = join(folder, `${number}-${row}-${k}.ppm`);
      writeFileSync(path, Buffer.concat([Buffer.from(`P6 ${width} ${height} 255\n`), render(make(), levels, shot, width, height, undefined, quick ? 1 : 2)]));
      return `${row}=${path}=${label}`;
    });
  });
  const to = fileURLToPath(new URL(`${String(number).padStart(2, '0')}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}.jpg`, import.meta.url));
  const done = spawnSync('python3', [fileURLToPath(new URL('label.py', import.meta.url)), to, `${number}. ${name}`, ...parts], { encoding: 'utf8' });
  console.log(done.status === 0 ? to.split('/').at(-1) : done.stderr);
}
rmSync(folder, { recursive: true });
await server.close();
