import { Build } from './kit/grid';
import { createStage, type Mood } from './kit/stage';
import { type Region, styleFor, type Tier } from './kit/style';
import { PIECES } from './catalogue';
import { BASES } from './bases';
import { steady } from './stands';
import { grow } from './grow';

const asked = new URLSearchParams(location.search);
const ask = (name: string, other: string) => asked.get(name) ?? other;
const canvas = document.querySelector('canvas')!;
const stage = createStage(canvas);
const s = styleFor(ask('region', 'heartlands') as Region, Number(ask('tier', '3')) as Tier);
const grown = asked.has('seed') ? grow(Number(ask('seed', '1')), s.tier, s.region) : null;
if (grown) steady(grown.build);
const base = grown ? { region: s.region, build: () => grown.build, shot: { at: [0, s.tier >= 3 ? 9 : 5, 0] as [number, number, number], turn: 30, up: 25, far: Math.max(...grown.size) * 3.1 + 40 } } : BASES[ask('base', '')];
const scene = base ? base.build(ask('region', base.region) as Region) : new Build();
const piece = base ? scene : PIECES[ask('show', 'house')]!(s);
const { low, high } = piece.bounds();
if (!base) {
  const reach = Number(ask('ground', '4'));
  for (let x = low[0] - reach; x <= high[0] + reach; x++) for (let z = low[2] - reach; z <= high[2] + reach; z++) for (let y = -3; y < 0; y++) scene.put(x, y, z, y === -1 ? s.grass : s.soil);
  scene.join(piece, 0, 0, 0);
  // Foundations below the slab of ground aren't worth seeing.
  for (const key of [...scene.cells.keys()]) if (Build.place(key)[1] < -3) scene.cells.delete(key);
}
// Cut a building open to see inside: hide everything in front of one place, or above one height.
if (asked.has('front') || asked.has('above')) {
  const [front, above] = [Number(ask('front', '999')), Number(ask('above', '999'))];
  for (const key of [...scene.cells.keys()]) { const [, y, z] = Build.place(key); if (y >= 0 && (z > front || y > above)) scene.cells.delete(key); }
}
const t = performance.now();
const triangles = stage.show(scene, ask('mood', 'day') as Mood);
stage.size(Number(ask('w', '1200')), Number(ask('h', '900')));
const tall = high[1];
if (base) stage.look({ ...base.shot, ...Object.fromEntries(['turn', 'up', 'far', 'wide'].filter((k) => asked.has(k)).map((k) => [k, Number(asked.get(k))])), ...(asked.has('at') ? { at: asked.get('at')!.split(',').map(Number) as [number, number, number] } : {}) });
else stage.look({ wide: Number(ask('wide', '38')), at: asked.has('at') ? (asked.get('at')!.split(',').map(Number) as [number, number, number]) : [0, tall * Number(ask('aim', '0.42')), 0], turn: Number(ask('turn', '28')), up: Number(ask('up', '16')), far: Number(ask('far', String(Math.max(tall, high[0] - low[0], high[2] - low[2]) * 1.9 + 8))) });
stage.render();
Object.assign(window, { ready: `${piece.cells.size} blocks, ${triangles} triangles, ${Math.round(performance.now() - t)} ms${grown ? `; ${grown.facts.join(', ')}` : ''}` });
