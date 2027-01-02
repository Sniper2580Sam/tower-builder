// The page for looking round the base designs, made for a phone. Everything it shows is in its address, so a link to
// one base can be shared. Add `bare` to hide the controls, for taking pictures.
import { PIECES, pieceNames } from './catalogue';
import { BASES } from './examples';
import { grow } from '../../src/world/kit/grow';
import { Build, type Shot } from '../../src/world/kit/grid';
import { createStage, type Mood} from './kit/stage';
import { landmark, landmarkNames, LANDMARKS } from '../../src/world/kit/landmarks';
import { type Region, REGIONS, styleFor, type Tier, TIER_NAMES } from '../../src/world/kit/style';
import { steady } from '../../src/world/kit/stands';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const asked = new URLSearchParams(location.search);
const number = (name: string, other: number) => (asked.has(name) && Number.isFinite(Number(asked.get(name))) ? Number(asked.get(name)) : other);
const oneOf = <T extends string>(name: string, list: readonly T[], other: T) => (list.includes(asked.get(name) as T) ? (asked.get(name) as T) : other);

const VIEWS = { random: 'Bases', example: 'Hand-made', piece: 'Buildings', landmark: 'Landmarks' } as const;
type View = keyof typeof VIEWS;
const regions = Object.keys(REGIONS) as Region[];
const choice = {
  view: oneOf<View>('view', ['random', 'example', 'piece', 'landmark'], asked.has('landmark') ? 'landmark' : asked.has('piece') ? 'piece' : asked.has('example') ? 'example' : 'random'),
  seed: Math.max(0, Math.floor(number('seed', 1))),
  tier: Math.min(4, Math.max(1, Math.floor(number('tier', 3)))) as Tier,
  region: oneOf<Region>('region', regions, 'heartlands'),
  example: oneOf('example', Object.keys(BASES), 'village'),
  piece: oneOf('piece', Object.keys(PIECES), 'house'),
  landmark: oneOf('landmark', Object.keys(LANDMARKS), 'campsite'),
  mood: oneOf<Mood>('mood', ['day', 'evening', 'plain', 'inside'], 'day'),
  /** Everything more than this far above the ground is left off. */
  above: number('above', Infinity),
  /** Everything in front of this line is left off. Only used for pictures. */
  front: number('front', Infinity),
};
const bare = asked.has('bare');
document.body.classList.toggle('bare', bare);

const canvas = document.querySelector('canvas')!;
const small = Math.min(screen.width, screen.height) < 700;
const stage = createStage(canvas, { shadows: bare || !small ? 4096 : 2048 });

// 1. What's on show.
let whole = new Build();
let shot: Shot = { at: [0, 5, 0], turn: 30, up: 25, far: 100 };
let words = { title: '', about: '' };
let tallest = 1;

const sentence = (text: string) => text[0]!.toUpperCase() + text.slice(1);
function make(): void {
  const { view, region, tier } = choice;
  const where = REGIONS[region].name;
  if (view === 'random') {
    const { build, size, facts } = grow(choice.seed, tier, region);
    steady(build);
    whole = build;
    shot = { at: [0, tier >= 3 ? 9 : 5, 0], turn: 30, up: 25, far: Math.max(...size) * 3.1 + 40 };
    words = { title: `${TIER_NAMES[tier]} in the ${where}`, about: `${sentence(facts.join(', '))}. Seed ${choice.seed}.` };
  } else if (view === 'example') {
    const base = BASES[choice.example]!;
    whole = base.build(region);
    steady(whole);
    shot = base.shot;
    words = { title: `${base.name} in the ${where}`, about: `${base.about} ${base.size} blocks.` };
  } else if (view === 'landmark') {
    const made = landmark(choice.landmark, choice.seed, region);
    choice.region = LANDMARKS[choice.landmark]!.home ?? region;
    steady(made.build);
    whole = made.build;
    shot = made.shot;
    words = { title: `${made.name} in the ${REGIONS[choice.region].name}`, about: `${made.about} Seed ${choice.seed}.` };
  } else {
    const s = styleFor(region, tier);
    const piece = PIECES[choice.piece]!(s);
    const { low, high } = piece.bounds();
    whole = new Build();
    for (let x = low[0] - 4; x <= high[0] + 4; x++) for (let z = low[2] - 4; z <= high[2] + 4; z++) for (let y = -3; y < 0; y++) whole.put(x, y, z, y === -1 ? s.grass : s.soil);
    whole.join(piece, 0, 0, 0);
    steady(whole);
    // Foundations below the slab of ground aren't worth seeing.
    for (const key of [...whole.cells.keys()]) if (Build.place(key)[1] < -3) whole.cells.delete(key);
    shot = { at: [0, high[1] * number('aim', 0.42), 0], turn: 28, up: 16, far: Math.max(high[1], high[0] - low[0], high[2] - low[2]) * 1.9 + 8 };
    words = { title: pieceNames[choice.piece]!, about: `${TIER_NAMES[tier]} tier, ${where} materials. ${piece.cells.size.toLocaleString('en')} blocks.` };
  }
  tallest = whole.bounds().high[1];
}

/** Draws it, leaving off whatever has been cut away. */
function paint(): string {
  const { above, front } = choice;
  let shown = whole;
  if (above < tallest || front < Infinity) {
    shown = new Build();
    for (const [key, kind] of whole.cells) {
      const [x, y, z] = Build.place(key);
      const up = y - (whole.land?.(x, z) ?? 0);
      if (up < 0 || (up <= above && z <= front)) shown.cells.set(key, kind);
    }
  }
  return `${whole.cells.size} blocks, ${stage.show(shown, choice.mood)} triangles`;
}

// 2. Looking round. It's only drawn again when something moves, to save the battery.
let waiting = false;
function look(): void {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; stage.look(shot); stage.render(); });
}
function fit(): void {
  const { width, height } = find('view').getBoundingClientRect();
  stage.size(Math.max(1, width), Math.max(1, height), bare ? 1 : Math.min(devicePixelRatio, 2));
  // On a tall, narrow screen, widen the view so the sides still fit.
  const narrow = Math.min(1, width / height / 1.25);
  shot = { ...shot, wide: number('wide', (Math.atan(Math.tan((19 * Math.PI) / 180) / narrow) * 360) / Math.PI) };
  look();
}
const fingers = new Map<number, [number, number]>();
const spread = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
const zoom = (by: number) => { shot = { ...shot, far: Math.min(420, Math.max(8, shot.far * by)) }; look(); };
function slide(dx: number, dy: number): void {
  const [a, step] = [(shot.turn * Math.PI) / 180, shot.far / 700];
  const [x, y, z] = shot.at;
  const clamp = (v: number) => Math.min(90, Math.max(-90, v));
  shot = { ...shot, at: [clamp(x - (Math.cos(a) * dx + Math.sin(a) * dy) * step), y, clamp(z + (Math.sin(a) * dx - Math.cos(a) * dy) * step)] };
  look();
}
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); });
for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, (e) => fingers.delete(e.pointerId));
canvas.addEventListener('pointermove', (e) => {
  const from = fingers.get(e.pointerId);
  if (!from) return;
  const [dx, dy] = [e.clientX - from[0], e.clientY - from[1]];
  const before = spread();
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size >= 2) { const after = spread(); if (before && after) zoom(before / after); slide(dx / 2, dy / 2); } else if (e.shiftKey || e.buttons === 2) slide(dx, dy);
  else { shot = { ...shot, turn: shot.turn - dx * 0.35, up: Math.min(88, Math.max(3, shot.up + dy * 0.3)) }; look(); }
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
new ResizeObserver(fit).observe(find('view'));

// 3. The controls.
function buttons(id: string, list: (readonly [string, string])[], now: () => string, pick: (value: string) => void): () => void {
  const row = find(id);
  row.replaceChildren(...list.map(([value, name]) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.dataset.value = value;
    button.onclick = () => { if (value !== now()) pick(value); };
    return button;
  }));
  return () => { for (const button of row.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.value === now())); row.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); };
}
const marks = [
  buttons('what', Object.entries(VIEWS), () => choice.view, (v) => { choice.view = v as View; choice.above = Infinity; refresh(true); }),
  buttons('tiers', ([1, 2, 3, 4] as const).map((t) => [String(t), TIER_NAMES[t]] as const), () => String(choice.tier), (v) => { choice.tier = Number(v) as Tier; choice.above = Infinity; refresh(true); }),
  buttons('regions', regions.map((r) => [r, REGIONS[r].name] as const), () => choice.region, (v) => { choice.region = v as Region; refresh(true, true); }),
];
let markWhich = () => {};
const slider = find('cut').querySelector('input')!;

function label(): void {
  const { view } = choice;
  find('which').hidden = view === 'random';
  find('tiers').hidden = view === 'example' || view === 'landmark';
  find('again').hidden = view !== 'random' && view !== 'landmark';
  // Some landmarks only belong in one biome.
  find('regions').hidden = view === 'landmark' && LANDMARKS[choice.landmark]!.home !== null;
  if (view === 'example') markWhich = buttons('which', Object.entries(BASES).map(([key, b]) => [key, b.name] as const), () => choice.example, (v) => { choice.example = v; choice.region = BASES[v]!.region; choice.above = Infinity; refresh(true); });
  if (view === 'piece') markWhich = buttons('which', Object.entries(pieceNames), () => choice.piece, (v) => { choice.piece = v; choice.above = Infinity; refresh(true); });
  if (view === 'landmark') markWhich = buttons('which', Object.entries(landmarkNames), () => choice.landmark, (v) => { choice.landmark = v; choice.above = Infinity; refresh(true); });
  for (const mark of marks) mark();
  markWhich();
  const cut = choice.above < tallest;
  find('inside').setAttribute('aria-pressed', String(cut));
  find('evening').setAttribute('aria-pressed', String(choice.mood === 'evening'));
  find('cut').hidden = !cut;
  slider.max = String(tallest - 1);
  if (cut) slider.value = String(choice.above);
  find('title').textContent = words.title;
  find('about').textContent = words.about;
  const address = new URLSearchParams({ view, region: choice.region });
  if (view === 'random' || view === 'landmark') address.set('seed', String(choice.seed));
  if (view !== 'example' && view !== 'landmark') address.set('tier', String(choice.tier));
  if (view !== 'random') address.set(view, choice[view]);
  if (choice.mood === 'evening') address.set('mood', 'evening');
  if (cut) address.set('above', String(choice.above));
  if (!bare) history.replaceState(null, '', `?${address}`);
}

let turnNumber = 0;
let drawn = false;
/** Shows the current choice. `keep` leaves the camera where it is. */
function refresh(rebuild: boolean, keep = false): void {
  const mine = ++turnNumber;
  find('wait').hidden = false;
  // Wait for the message to appear, because building can take a few seconds on a phone.
  requestAnimationFrame(() => setTimeout(() => {
    if (mine !== turnNumber) return;
    try {
      const before = shot;
      if (rebuild) make();
      if (keep) shot = before;
      // The address can ask for an exact view, for pictures.
      if (!drawn) {
        shot = { ...shot, turn: number('turn', shot.turn), up: number('up', shot.up), far: number('far', shot.far) };
        if (asked.has('at')) shot = { ...shot, at: asked.get('at')!.split(',').map(Number) as [number, number, number] };
        drawn = true;
      }
      const told = paint();
      label();
      fit();
      find('wait').hidden = true;
      Object.assign(window, { ready: `${told}; ${words.about}` });
    } catch (error) {
      find('wait').firstElementChild!.textContent = "That one couldn't be shown. Try another.";
      console.error(error);
    }
  }));
}
find('again').onclick = () => { choice.seed = Math.floor(Math.random() * 100000); choice.above = Infinity; refresh(true); };
find('evening').onclick = () => { choice.mood = choice.mood === 'evening' ? 'day' : 'evening'; refresh(false, true); };
find('inside').onclick = () => {
  const cut = choice.above < tallest;
  choice.above = cut ? Infinity : 3;
  if (!cut) shot = { ...shot, up: Math.max(shot.up, 48) };
  refresh(false, true);
};
slider.onchange = () => { choice.above = Number(slider.value); refresh(false, true); };

refresh(true);
