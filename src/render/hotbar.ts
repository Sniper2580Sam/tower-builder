import { PLACEABLE, WEAPONS } from '../players/build';
import { BLOCK } from '../world/blocks';
import { blockPictures } from './blocks';

const NAMES: Record<(typeof PLACEABLE)[number], string> = {
  wood: 'Oak', stone: 'Stone', pineWood: 'Pine', oliveWood: 'Olive', spruceWood: 'Spruce', acaciaWood: 'Acacia', hardwood: 'Hardwood', tnt: 'TNT', glass: 'Glass', lamp: 'Lamp',
};
/** Twice the size it's shown at, so it stays sharp on fine screens. */
const SIZE = 96;

/** A little block seen from above one corner, drawn from the same pictures as the world. */
function blockIcon(block: number): HTMLCanvasElement {
  const { side, top } = blockPictures(block);
  const icon = document.createElement('canvas');
  icon.width = icon.height = SIZE;
  const ctx = icon.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw textures');
  const [half, slope, tall] = [40, 20, 44];
  const [middle, edge] = [SIZE / 2, 6 + slope];
  // Each side starts at its top left corner, with the way its picture runs across and down, and how shaded it is.
  const sides = [
    { picture: top, from: [middle - half, edge], across: [half, -slope], down: [half, slope], shade: 0 },
    { picture: side, from: [middle - half, edge], across: [half, slope], down: [0, tall], shade: 0.16 },
    { picture: side, from: [middle, edge + slope], across: [half, -slope], down: [0, tall], shade: 0.36 },
  ] as const;
  for (const { picture, from, across, down, shade } of sides) {
    ctx.setTransform(across[0], across[1], down[0], down[1], from[0], from[1]);
    // A hair bigger than it should be, so no gaps show between the sides.
    ctx.drawImage(picture, 0, 0, 1.01, 1.01);
    ctx.fillStyle = `rgb(20 16 30 / ${shade})`;
    ctx.fillRect(0, 0, 1.01, 1.01);
  }
  return icon;
}

/** A sword or a bow, drawn corner to corner. */
function weaponIcon(weapon: (typeof WEAPONS)[number]): HTMLCanvasElement {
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
  } else {
    line('#e9e2d2', 2, () => { ctx.moveTo(14, -42); ctx.lineTo(14, 42); });
    line('#8a5a33', 7, () => { ctx.moveTo(14, -42); ctx.bezierCurveTo(-26, -26, -26, 26, 14, 42); });
    line('#5b3a22', 10, () => { ctx.moveTo(-15, -7); ctx.lineTo(-15, 7); });
  }
  return icon;
}

/** The row of things to hold, at the bottom of the screen: blocks, then weapons. */
export function createHotbar(box: HTMLElement) {
  /** The key for a slot. Weapon keys can be changed, so the settings fill those in. */
  const corner = (words: string, action = '') => {
    const key = document.createElement('b');
    key.textContent = words;
    if (action) key.dataset.keys = action;
    return key;
  };
  const make = (key: HTMLElement, icon: HTMLCanvasElement, title: string) => {
    const slot = document.createElement('div');
    const name = document.createElement('span');
    name.textContent = title;
    slot.append(key, icon, name);
    return slot;
  };
  const slots = [
    // The tenth is on the 0 key.
    ...PLACEABLE.map((kind, i) => make(corner(`${(i + 1) % 10}`), blockIcon(BLOCK[kind]), NAMES[kind])),
    ...WEAPONS.map((weapon) => make(corner('', weapon), weaponIcon(weapon), weapon === 'sword' ? 'Sword' : 'Bow')),
  ];
  box.replaceChildren(...slots);
  let shown = -1;
  return {
    /** Marks the chosen one and shows its name. */
    choose(slot: number): void {
      if (slot === shown) return;
      slots[shown]?.classList.remove('chosen');
      slots[slot]?.classList.add('chosen');
      shown = slot;
    },
  };
}
export type Hotbar = ReturnType<typeof createHotbar>;
