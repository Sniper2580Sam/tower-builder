import { PLACEABLE, shapesFor, TOOLS, WEAPONS } from '../players/build';
import { BLOCK } from '../world/blocks';
import { type Box, boxesAlone, formOf, SHAPE, type ShapeName } from '../world/shapes';
import { READY, type Ready } from '../world/kit/ready';
import { blockPictures } from './blocks';
import { readyIcons } from './ready';

const NAMES: Record<(typeof PLACEABLE)[number], string> = {
  wood: 'Oak', stone: 'Stone', pineWood: 'Pine', oliveWood: 'Olive', spruceWood: 'Spruce', acaciaWood: 'Acacia', hardwood: 'Hardwood', tnt: 'TNT', glass: 'Glass', lamp: 'Lamp', iron: 'Iron', fortified: 'Fortified stone', ballista: 'Ballista',
};
/** Only the ones players can build. */
const SHAPE_NAMES: Partial<Record<ShapeName, string>> = { full: '', slab: ' slab', stairs: ' stairs', half: ' half wall', post: ' post', beam: ' beam', fence: ' fence', wall: ' low wall', pane: ' pane', bars: ' bars' };
/** Twice the size it's shown at, so it stays sharp on fine screens. */
const SIZE = 96;

/** A little block seen from above one corner, drawn from the same pictures as the world. */
function drawIcon(icon: HTMLCanvasElement, block: number, boxes: readonly Box[]): void {
  const { side, top } = blockPictures(block);
  const ctx = icon.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, SIZE, SIZE);
  const [half, slope, tall] = [40, 20, 44];
  /** Where a point in the block goes on the picture. Its near corner is x 1, z 1. */
  const spot = (x: number, y: number, z: number) => [SIZE / 2 + (x - z) * half, 6 + (x + z) * slope + (1 - y) * tall] as const;
  // Furthest first, so nearer parts cover them.
  for (const box of [...boxes].sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2])) {
    const [x0, y0, z0, x1, y1, z1] = box.map((v) => Math.min(16, Math.max(0, v)) / 16) as [number, number, number, number, number, number];
    // Each side: its picture, its top left corner, the ones to the right of it and below it, which part of the picture it shows, and how shaded it is.
    const sides = [
      { picture: top, at: [spot(x0, y1, z0), spot(x1, y1, z0), spot(x0, y1, z1)], part: [x0, z0, x1 - x0, z1 - z0], shade: 0 },
      { picture: side, at: [spot(x0, y1, z1), spot(x1, y1, z1), spot(x0, y0, z1)], part: [x0, 1 - y1, x1 - x0, y1 - y0], shade: 0.16 },
      { picture: side, at: [spot(x1, y1, z1), spot(x1, y1, z0), spot(x1, y0, z1)], part: [1 - z1, 1 - y1, z1 - z0, y1 - y0], shade: 0.36 },
    ] as const;
    for (const { picture, at: [from, right, below], part, shade } of sides) {
      ctx.setTransform(right[0] - from[0], right[1] - from[1], below[0] - from[0], below[1] - from[1], from[0], from[1]);
      const [u, v, wide, high] = part.map((p) => p * picture.width) as [number, number, number, number];
      // A hair bigger than it should be, so no gaps show between the sides.
      ctx.drawImage(picture, u, v, wide, high, 0, 0, 1.01, 1.01);
      ctx.fillStyle = `rgb(20 16 30 / ${shade})`;
      ctx.fillRect(0, 0, 1.01, 1.01);
    }
  }
}

/** A ballista from above one corner: the bow across a long stock, with a bolt on it. */
function drawBallista(icon: HTMLCanvasElement): void {
  const ctx = icon.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.lineCap = ctx.lineJoin = 'round';
  const line = (colour: string, wide: number, ...points: [number, number][]) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = wide;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
  };
  line('#4f3220', 9, [46, 58], [46, 84]);
  line('#5f3d24', 8, [26, 86], [46, 72], [68, 86]);
  line('#7d5230', 13, [18, 72], [72, 26]);
  line('#a87347', 5, [18, 69], [70, 25]);
  line('#e9e2d2', 2, [34, 14], [32, 60], [84, 56]);
  line('#5b3a22', 8, [34, 14], [56, 24], [70, 32], [76, 42], [84, 56]);
  line('#dfe5ea', 4, [34, 57], [80, 18]);
  line('#8f989f', 8, [78, 20], [84, 14]);
}

/** Everything that isn't a block: weapons, then tools. */
const OTHERS = [...WEAPONS, ...TOOLS] as const;
const OTHER_NAMES: Record<(typeof OTHERS)[number], string> = { sword: 'Sword', bow: 'Bow', spear: 'Spear', axe: 'Battle axe', maul: 'War hammer', crossbow: 'Crossbow', hammer: "Builder's hammer: left click takes down what you built, right click mends" };
/** One of them, drawn corner to corner. */
function iconOf(weapon: (typeof OTHERS)[number]): HTMLCanvasElement {
  const icon = document.createElement('canvas');
  icon.width = icon.height = SIZE;
  const ctx = icon.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  const shape = (fill: string, ...points: [number, number][]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
  };
  const line = (colour: string, wide: number, draw: () => void) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = wide;
    ctx.beginPath();
    draw();
    ctx.stroke();
  };
  // Drawn upright around the middle, then leaned over.
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate(Math.PI / 4);
  ctx.lineCap = 'round';
  if (weapon === 'sword') {
    shape('#dfe5ea', [-6, 18], [-5, -40], [0, -50], [0, 18]);
    shape('#a9b2ba', [0, 18], [0, -50], [5, -40], [6, 18]);
    line('#5b3a22', 8, () => { ctx.moveTo(0, 22); ctx.lineTo(0, 38); });
    line('#6d6a6b', 8, () => { ctx.moveTo(-15, 19); ctx.lineTo(15, 19); });
    shape('#6d6a6b', [-6, 42], [0, 36], [6, 42], [0, 48]);
  } else if (weapon === 'spear') {
    line('#8a5a33', 6, () => { ctx.moveTo(0, 48); ctx.lineTo(0, -18); });
    line('#6d6a6b', 9, () => { ctx.moveTo(0, -14); ctx.lineTo(0, -20); });
    shape('#dfe5ea', [0, -20], [-9, -32], [0, -56]);
    shape('#a9b2ba', [0, -20], [0, -56], [9, -32]);
  } else if (weapon === 'axe') {
    line('#8a5a33', 7, () => { ctx.moveTo(0, 48); ctx.lineTo(0, -46); });
    ctx.fillStyle = '#a9b2ba';
    ctx.beginPath();
    ctx.moveTo(4, -40);
    ctx.quadraticCurveTo(-16, -38, -30, -54);
    ctx.quadraticCurveTo(-42, -28, -28, -2);
    ctx.quadraticCurveTo(-16, -18, 4, -18);
    ctx.fill();
    line('#eef2f5', 4, () => { ctx.moveTo(-30, -51); ctx.quadraticCurveTo(-41, -28, -28, -5); });
    shape('#6d6a6b', [-4, -42], [12, -38], [12, -20], [-4, -16]);
  } else if (weapon === 'maul') {
    line('#8a5a33', 8, () => { ctx.moveTo(0, 50); ctx.lineTo(0, -40); });
    shape('#6d6a6b', [-8, -56], [8, -56], [10, -46], [34, -36], [34, -32], [10, -20], [-8, -20]);
    shape('#a9b2ba', [-34, -58], [-20, -58], [-20, -18], [-34, -18]);
    shape('#55535a', [-20, -52], [-8, -52], [-8, -24], [-20, -24]);
  } else if (weapon === 'crossbow') {
    line('#e9e2d2', 2, () => { ctx.moveTo(-44, -18); ctx.lineTo(0, 8); ctx.lineTo(44, -18); });
    line('#8a5a33', 11, () => { ctx.moveTo(0, 46); ctx.lineTo(0, -36); });
    line('#a9b2ba', 8, () => { ctx.moveTo(-44, -18); ctx.quadraticCurveTo(-26, -38, 0, -38); ctx.quadraticCurveTo(26, -38, 44, -18); });
    line('#dfe5ea', 3, () => { ctx.moveTo(0, 6); ctx.lineTo(0, -40); });
    shape('#6d6a6b', [-6, -42], [0, -56], [6, -42]);
  } else if (weapon === 'hammer') {
    line('#8a5a33', 8, () => { ctx.moveTo(0, 46); ctx.lineTo(0, -30); });
    shape('#6d6a6b', [-20, -44], [14, -44], [30, -33], [30, -29], [14, -18], [-20, -18]);
    shape('#dfe5ea', [-30, -47], [-20, -47], [-20, -15], [-30, -15]);
    shape('#8f989f', [-20, -44], [14, -44], [26, -36], [-20, -36]);
  } else {
    line('#e9e2d2', 2, () => { ctx.moveTo(14, -42); ctx.lineTo(14, 42); });
    line('#8a5a33', 7, () => { ctx.moveTo(14, -42); ctx.bezierCurveTo(-26, -26, -26, 26, 14, 42); });
    line('#5b3a22', 10, () => { ctx.moveTo(-15, -7); ctx.lineTo(-15, 7); });
  }
  return icon;
}

/** The row of things to hold, at the bottom of the screen: blocks, then weapons, then tools. */
export function createHotbar(box: HTMLElement) {
  /** The key for a slot. Keys for weapons and tools can be changed, so the settings fill those in. */
  const corner = (words: string, action = '') => {
    const key = document.createElement('b');
    key.textContent = words;
    if (action) key.dataset.keys = action;
    return key;
  };
  const make = (key: HTMLElement, icon: HTMLCanvasElement, title: string) => {
    const slot = document.createElement('div');
    slot.append(key, icon);
    return { slot, name: title };
  };
  const blocks = PLACEABLE.map((kind, i) => {
    const icon = document.createElement('canvas');
    icon.width = icon.height = SIZE;
    // The tenth is on the 0 key, and any more than that can only be scrolled to.
    const made = make(corner(i < 10 ? `${(i + 1) % 10}` : ''), icon, NAMES[kind]);
    return Object.assign(made, { draw(shape: ShapeName, key: string) {
      // Beams are turned so that their length shows.
      if (kind === 'ballista') drawBallista(icon);
      else drawIcon(icon, BLOCK[kind], boxesAlone(formOf(SHAPE[shape], shape === 'beam' ? 1 : 0)));
      made.name = `${NAMES[kind]}${(SHAPE_NAMES[shape] ?? '')}${shapesFor(i).length > 1 ? `, ${key} to change shape` : ''}`;
    } });
  });
  for (const { draw } of blocks) draw('full', '');
  const slots = [...blocks, ...OTHERS.map((one) => make(corner('', one), iconOf(one), OTHER_NAMES[one]))];
  // In the middle, so a long name is never cut off at the edge of the window.
  const label = document.createElement('span');
  box.style.setProperty('--slots', String(slots.length));
  box.replaceChildren(...slots.map(({ slot }) => slot), label);
  let [shown, shownShape, shownKey] = [-1, 'full', ''];
  /** The other row, for ready-made buildings. */
  let others: { slot: HTMLElement; name: string }[] | null = null;
  const drawOthers = () => (others ??= readyIcons().map(({ icon, name }, i) => make(corner(`${i + 1}`), icon, name)));
  // It takes a moment, so it's done behind the title and not the first time it's wanted.
  setTimeout(drawOthers, 300);
  let building = '';
  return {
    /** Shows the ready-made buildings, with this one chosen, or goes back to the blocks. `turn` and `away` are the names of the keys that turn it and put it away. */
    build(kind: Ready | null, turn: string, away: string): void {
      const now = kind ? `${kind} ${turn} ${away}` : '';
      if (now === building) return;
      const others = drawOthers();
      if (!now !== !building) box.replaceChildren(...(kind ? others : slots).map(({ slot }) => slot), label);
      building = now;
      others.forEach(({ slot }, i) => slot.classList.toggle('chosen', READY[i] === kind));
      label.textContent = kind ? `${others[READY.indexOf(kind)]!.name}. Right click to place, ${turn} to turn, ${away} to put away` : slots[shown]?.name ?? '';
    },
    /** Marks the chosen one, and shows its name and shape. `key` is the name of the key that changes the shape. */
    choose(slot: number, shape: ShapeName, key: string): void {
      if (building || (slot === shown && shape === shownShape && key === shownKey)) return;
      slots[shown]?.slot.classList.remove('chosen');
      slots[slot]?.slot.classList.add('chosen');
      blocks[slot]?.draw(shape, key);
      label.textContent = slots[slot]?.name ?? '';
      [shown, shownShape, shownKey] = [slot, shape, key];
    },
  };
}
export type Hotbar = ReturnType<typeof createHotbar>;
