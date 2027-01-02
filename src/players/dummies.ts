import { MATERIAL } from '../world/materials';
import type { World } from '../world/world';
import type { Foe } from './fight';
import { healthy } from './health';
import { createPlayer, movePlayer, type Player, STILL, type Tuning } from './player';

/** Seconds until a beaten dummy stands up again. */
const AWAY = 4;
/** How far ahead of the start they stand, and how far to the right. One is close enough for the sword, the others are for the bow. */
const SPOTS = [[6, 2], [15, -3], [26, 4]] as const;

/** Ground they leave alone, such as the ruined tower. */
type KeepOut = (x: number, z: number) => boolean;
/** How far from its usual spot a dummy may stand. */
const STRAY = 4;
/** And when its usual spot is somewhere it must keep out of. */
const STRAY_OUT = 14;

/** The nearest flat, open spot to this column, close to this height. Null if there's nowhere. */
function findSpot(world: World, x: number, y: number, z: number, keepOut: KeepOut): { x: number; y: number; z: number } | null {
  for (let ring = 0; ring <= (keepOut(x, z) ? STRAY_OUT : STRAY); ring++) {
    for (let dx = -ring; dx <= ring; dx++) for (let dz = -ring; dz <= ring; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring || keepOut(x + dx, z + dz)) continue;
      for (let up = 6; up >= -6; up--) {
        const at = { x: x + dx, y: y + up, z: z + dz };
        if (MATERIAL[world.get(at.x, at.y - 1, at.z)]?.kind !== 'terrain') continue;
        const open = [0, 1, 2].every((i) => !world.isSolid(at.x, at.y + i, at.z) && !world.isWater(at.x, at.y + i, at.z));
        if (open) return at;
      }
    }
  }
  return null;
}

/** Straw dummies to practise on, until there are raiders. They don't hit back, and they get up again after a while. */
export function createDummies(world: World, start: { x: number; y: number; z: number }, t: Tuning, keepOut: KeepOut = () => false) {
  const bodies: { foe: Foe; fall: Player; away: number }[] = [];
  for (const [ahead, right] of SPOTS) {
    const spot = findSpot(world, Math.floor(start.x) + right, Math.floor(start.y), Math.floor(start.z) - ahead, keepOut);
    if (!spot) continue;
    const at = { x: spot.x + 0.5, y: spot.y, z: spot.z + 0.5 };
    bodies.push({ foe: { ...at, wide: 0.7, tall: 1.9, health: healthy(t.health), wears: 'padding' }, fall: createPlayer(at), away: 0 });
  }
  return {
    foes: bodies.map(({ foe }) => foe) as readonly Foe[],
    step(dt: number): void {
      for (const body of bodies) {
        // They drop if the ground is dug away, and make room for a block put where they stand, but never walk.
        body.fall = movePlayer(body.fall, STILL, world.isSolid, t, dt);
        [body.foe.x, body.foe.y, body.foe.z] = [body.fall.x, body.fall.y, body.fall.z];
        if (body.foe.health.now > 0) continue;
        body.away += dt;
        if (body.away < AWAY) continue;
        body.foe.health = healthy(t.health);
        body.away = 0;
      }
    },
  };
}
