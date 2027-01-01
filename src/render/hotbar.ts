import { PLACEABLE, shapesFor } from '../players/build';
import { BLOCK } from '../world/blocks';
import { type Box, boxesAlone, formOf, SHAPE, type ShapeName } from '../world/shapes';
import { blockPictures } from './blocks';

const NAMES: Record<(typeof PLACEABLE)[number], string> = {
  wood: 'Oak', stone: 'Stone', pineWood: 'Pine', oliveWood: 'Olive', spruceWood: 'Spruce', acaciaWood: 'Acacia', hardwood: 'Hardwood', tnt: 'TNT', glass: 'Glass', lamp: 'Lamp', iron: 'Iron',
};
const SHAPE_NAMES: Record<ShapeName, string> = { full: '', slab: ' slab', stairs: ' stairs', half: ' half wall', post: ' post', beam: ' beam', fence: ' fence', wall: ' low wall', pane: ' pane', bars: ' bars' };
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

/** The row of blocks to choose from, at the bottom of the screen. */
export function createHotbar(box: HTMLElement) {
  const slots = PLACEABLE.map((kind, i) => {
    const slot = document.createElement('div');
    const number = document.createElement('b');
    // The tenth is on the 0 key, and any more than that can only be scrolled to.
    number.textContent = i < 10 ? `${(i + 1) % 10}` : '';
    const name = document.createElement('span');
    const icon = document.createElement('canvas');
    icon.width = icon.height = SIZE;
    slot.append(number, icon, name);
    return { slot, icon, name, draw(shape: ShapeName) {
      // Stairs and half walls are turned so that their shape shows.
      drawIcon(icon, BLOCK[kind], boxesAlone(formOf(SHAPE[shape], shape === 'beam' ? 1 : 0)));
      const more = shapesFor(i).length > 1;
      name.textContent = `${NAMES[kind]}${SHAPE_NAMES[shape]}${more ? ', R to change shape' : ''}`;
    } };
  });
  for (const { draw } of slots) draw('full');
  box.replaceChildren(...slots.map(({ slot }) => slot));
  let [shown, shownShape] = [-1, 'full'];
  return {
    /** Marks the chosen block, and shows its name and shape. */
    choose(slot: number, shape: ShapeName): void {
      if (slot === shown && shape === shownShape) return;
      slots[shown]?.slot.classList.remove('chosen');
      slots[slot]?.slot.classList.add('chosen');
      slots[slot]?.draw(shape);
      [shown, shownShape] = [slot, shape];
    },
  };
}
