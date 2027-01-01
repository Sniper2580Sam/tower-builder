import { PLACEABLE } from '../players/build';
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

/** The row of blocks to choose from, at the bottom of the screen. */
export function createHotbar(box: HTMLElement) {
  const slots = PLACEABLE.map((kind, i) => {
    const slot = document.createElement('div');
    const number = document.createElement('b');
    // The tenth is on the 0 key.
    number.textContent = `${(i + 1) % 10}`;
    const name = document.createElement('span');
    name.textContent = NAMES[kind];
    slot.append(number, blockIcon(BLOCK[kind]), name);
    return slot;
  });
  box.replaceChildren(...slots);
  let shown = -1;
  return {
    /** Marks the chosen block and shows its name. */
    choose(slot: number): void {
      if (slot === shown) return;
      slots[shown]?.classList.remove('chosen');
      slots[slot]?.classList.add('chosen');
      shown = slot;
    },
  };
}
