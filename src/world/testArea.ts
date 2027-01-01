import type { IsSolid } from './solid';

/** A stand-in place to walk around until the generated world (TASKS.md item 1.2) replaces it. */
export const SIZE = 24;

export interface Block { x: number; y: number; z: number; material: 'stone' | 'wood' }

export const spawn = { x: 0.5, y: 0, z: 8.5 };

const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

function build(): Map<string, Block> {
  const blocks = new Map<string, Block>();
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, material: Block['material']) => {
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) blocks.set(key(x, y, z), { x, y, z, material });
      }
    }
  };
  // Edge walls, too high to jump.
  const far = SIZE - 1;
  box(-SIZE, 0, -SIZE, far, 2, -SIZE, 'stone');
  box(-SIZE, 0, far, far, 2, far, 'stone');
  box(-SIZE, 0, -SIZE, -SIZE, 2, far, 'stone');
  box(far, 0, -SIZE, far, 2, far, 'stone');
  // Steps up to a platform, for jumping.
  for (let i = 0; i < 4; i++) box(4 + i, 0, -2, 4 + i, i, 1, 'wood');
  box(8, 3, -2, 12, 3, 1, 'wood');
  box(12, 0, -2, 12, 2, -2, 'wood');
  box(12, 0, 1, 12, 2, 1, 'wood');
  // A wall with a doorway one block wide and two high.
  box(-10, 0, -4, -4, 3, -4, 'stone');
  blocks.delete(key(-7, 0, -4));
  blocks.delete(key(-7, 1, -4));
  // A tunnel with a low roof.
  box(-16, 0, 2, -12, 2, 6, 'stone');
  for (let x = -16; x <= -12; x++) for (let y = 0; y < 2; y++) for (let z = 3; z <= 5; z++) blocks.delete(key(x, y, z));
  return blocks;
}

const filled = build();
export const blocks = [...filled.values()];
export const isSolid: IsSolid = (x, y, z) => y < 0 || filled.has(key(x, y, z));
