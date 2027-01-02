// The ruined tower beside the place where players start, item 1.25. One post holds up its floor, and everything on it.
// Knock the post out and it all comes down, so players see how building works before they need it.
import { chance } from './grid';
import type { Plan } from './landmarks';
import { hills } from './site';

/** Half the width of the tower, and how high its floor is. */
const A = 5;
const FLOOR = 4;
/** Where the post stands, from its foot up, counted from the middle of the tower. */
export const POST = [[0, 0, 0], [0, 1, 0], [0, 2, 0]] as const;

export const ruin: Plan = {
  name: 'Ruined tower', home: null, tier: 2, about: 'Two walls of an old tower, and a floor that only one post still holds up.',
  reach: [-17, -17, 17, 17], land: () => () => 0, paths: [[[9, 9], [4, 4], [1, 1]]], shot: { up: 4, far: 34 }, trees: null,
  make({ site, s, random, rooms }) {
    const { b } = site;
    const y = site.ground(0, 0);
    // The walls are tallest in the back corner, and crumble away towards the front.
    const tall = (x: number, z: number): number => {
      const along = Math.min(x === -A ? z + A : Infinity, z === -A ? x + A : Infinity, x === A ? A * 2 + z + A : Infinity, z === A ? A * 2 + x + A : Infinity);
      return Math.max(0, Math.round(12 - along * 0.74 + (chance(x, 0, z, 41) - 0.5) * 2.2));
    };
    for (let x = -A; x <= A; x++) for (let z = -A; z <= A; z++) {
      const wall = Math.max(Math.abs(x), Math.abs(z)) === A;
      for (let h = -5; h < 0; h++) b.put(x, y + h, z, h === -1 && !wall ? (hills(x, z, 5, 9) > 0.1 ? 'mud' : s.lane) : s.rough);
      if (!wall) continue;
      const high = tall(x, z);
      for (let h = 0; h < high; h++) b.put(x, y + h, z, s.wall(x, y + h, z, h, 11));
      // Broken edges, instead of a clean top.
      if (high > 0 && chance(x, 1, z, 42) < 0.45) b.put(x, y + high, z, s.rough, 'slab');
    }
    // Windows in the two walls that still stand.
    for (const h of [5, 6]) { b.clear(-1, y + h, -A); b.clear(-A, y + h, -1); }
    for (const h of [0, 1]) b.clear(1, y + h, -A);

    // The floor: crossed beams on one post. It has rotted away from the walls, and stubs of its beams are still in them.
    for (const [x, h, z] of POST) b.put(x, y + h, z, s.timber, 'post');
    for (let i = -2; i <= 2; i++) b.put(i, y + FLOOR - 1, 0, s.timber, 'lying', 1);
    for (const i of [-2, -1, 1, 2]) b.put(0, y + FLOOR - 1, i, s.timber, 'lying', 0);
    // As far as planks reach from the post.
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.abs(x) + Math.abs(z) <= 4 && !(x === 3 && z === 1) && !(x === 1 && z === 3)) b.put(x, y + FLOOR, z, chance(x, 2, z, 43) < 0.3 ? s.plankDark : s.plank);
    for (const at of [-3, 3]) b.put(-A + 1, y + FLOOR - 1, at, s.timber, 'lying', 1).put(at, y + FLOOR - 1, -A + 1, s.timber, 'lying', 0);

    // What it carries: a second post with the last of the roof, and whatever was left behind.
    const up = y + FLOOR + 1;
    // Light enough that someone caught under it at full health is badly hurt, but gets to walk away.
    for (let h = 0; h < 4; h++) b.put(0, up + h, 0, s.timber, 'post');
    for (let i = -3; i <= 2; i++) b.put(i, up + 4, 0, s.timber, 'beam', 1);
    for (let x = -3; x <= 2; x++) for (let z = -2; z <= 1; z++) if (Math.abs(x) + Math.abs(z) < 4 && (chance(x, 3, z, 44) > 0.2 || !z)) b.put(x, up + (z ? 4 : 5), z, 'thatch', Math.abs(z) === 2 ? 'slab' : 'cube');
    b.put(-1, up, -3, 'barrel').put(-2, up, -2, 'crate').put(-2, up + 1, -2, 'crate', 'small').put(-1, up, -2, 'crate').put(3, up, 0, s.rough, 'slab').put(3, up, -1, s.rough, 'slab').put(-3, up, 1, s.plank, 'chest', 1);
    // A light beside the post, so the eye finds it at night too.
    b.put(1, y + FLOOR - 2, 0, 'iron', 'hanging');

    // The stones that fell, mostly where the walls are lowest.
    for (let i = 0; i < 34; i++) {
      const [turn, far] = [random() * Math.PI * 1.15 - 0.3, A + 1.6 + random() * 4.5];
      const [x, z] = [Math.round(Math.cos(turn) * far), Math.round(Math.sin(turn) * far)];
      // The way in stays clear.
      if (Math.abs(x - z) < 3 || b.has(x, site.ground(x, z), z)) continue;
      const g = site.ground(x, z);
      if (random() < 0.4) b.put(x, g, z, s.wall(x, g, z, 1, 8)); else b.put(x, g, z, s.rough, random() < 0.7 ? 'slab' : 'stairs', Math.floor(random() * 4));
    }
    rooms.push({ name: 'tower', at: [1, y, 1] });
  },
};
