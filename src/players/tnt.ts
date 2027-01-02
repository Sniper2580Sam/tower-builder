import { BLOCK } from '../world/blocks';
import type { Cell, EditableBlocks } from '../world/collapse';
import type { Collapses, Happenings } from '../world/falling';
import { MATERIAL, SOLID } from '../world/materials';
import { hash, lumps } from '../world/noise';
import { shareOf, SIDE } from '../world/shapes';
import { canBreak } from './build';
import { type Player, tallOf, type Tuning } from './player';

/** Lit TNT, the seconds it has left, and how long it has been lit. */
export interface Fuse extends Cell { left: number; lit: number }

export interface Blast {
  /** The block that went off. */
  at: Cell;
  /** What it destroyed, itself included. These need redrawing. */
  gone: (Cell & { block: number })[];
}

export interface Tnt {
  /** Lights the TNT here. Returns false if there isn't any, or it's already lit. */
  light(cell: Cell): boolean;
  /** True if this is TNT that isn't lit yet. */
  canLight(cell: Cell | null): boolean;
  /** Call every step, after the collapses, with what just fell. Blasts change the world and can start collapses. */
  step(dt: number, happened: Happenings): Blast[];
  readonly fuses: readonly Fuse[];
  /** What's burning, for saving: lit TNT, and where any that's falling fell from. */
  unsettled(): { lit: (Cell & { left: number })[]; dropped: Cell[] };
  /** Carries on with what was burning when the world was saved. */
  resume(from: ReturnType<Tnt['unsettled']>): void;
}

/**
 * How far away a blast destroys a block. Anything up to `blastBreaks` tough, such as wood, goes at the full
 * `blastRadius`. Something four times as tough has to be twice as close. Thin shapes are weaker than full blocks. Soil,
 * sand and snow are dug out further than rock. The edge of a blast is ragged, so this is only about right: see `raggedness`.
 */
export function blastReach(block: number, form: number, t: Tuning): number {
  const material = MATERIAL[block];
  if (material?.kind === 'terrain') return (material.hits ?? 1) > 2 ? t.blastDigsRock : t.blastDigs;
  const tough = (material?.toughness ?? 0) * shareOf(form);
  return tough > t.blastBreaks ? t.blastRadius * Math.sqrt(t.blastBreaks / tough) : t.blastRadius;
}

/** How much smaller a blast's lumps are than a block is, when everything is one block from the middle. */
const LUMPS = 1.5;
/** How much of the raggedness differs from one block to the next, instead of bulging a whole side out or in. */
const LOOSE = 0.35;
/** What players build breaks less raggedly than land does, so that they can still tell how much TNT a wall needs. */
const BUILT = 0.5;

/**
 * How much further or less far than usual a blast here reaches towards each block, as a share: 1 is usual. It bulges on
 * some sides and falls short on others, and no two are alike. It comes from the place and the world's seed, so everyone
 * sees the same hole.
 */
export function raggedness(seed: number, at: Cell, t: Tuning): (x: number, y: number, z: number) => number {
  const own = hash(hash(seed, at.x, at.z), at.y, 37);
  return (x, y, z) => {
    const [dx, dy, dz] = [x - at.x, y - at.y, z - at.z];
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const bulge = lumps(own, (dx / far) * LUMPS, (dy / far) * LUMPS, (dz / far) * LUMPS) * 1.6;
    const loose = hash(hash(own, x, z), y, 41) / 2147483648 - 1;
    return 1 + t.blastRagged * Math.max(-1, Math.min(1, bulge * (1 - LOOSE) + loose * LOOSE));
  };
}

const keyOf = ({ x, y, z }: Cell) => `${x},${y},${z}`;

/**
 * Lit TNT goes off when its fuse runs out. Breaking it first puts it out. If it loses its support while lit, it goes
 * off where it lands. A blast destroys what was built within `blastRadius`, or closer for tougher blocks, digs a smaller hole in the
 * ground, and sets off other TNT a moment later. Unlit TNT is an ordinary block, and just shatters if it falls. `keeps` says which
 * blocks nothing can destroy: see heartstone.ts. `seed` is the world's.
 */
export function createTnt(world: EditableBlocks, collapses: Collapses, t: Tuning, keeps: (cell: Cell) => boolean = () => false, seed = 0): Tnt {
  const fuses = new Map<string, Fuse>();
  /** Lit TNT in the air, by where it fell from. */
  const dropped = new Map<string, Cell>();

  function light(cell: Cell, left = t.tntFuse): boolean {
    if (world.get(cell.x, cell.y, cell.z) !== BLOCK.tnt) return false;
    const key = keyOf(cell);
    const old = fuses.get(key);
    if (old && old.left <= left) return false;
    fuses.set(key, { x: cell.x, y: cell.y, z: cell.z, left, lit: old?.lit ?? 0 });
    return true;
  }

  function goOff(at: Cell): Blast {
    const gone: Blast['gone'] = [];
    const remove = (x: number, y: number, z: number) => {
      gone.push({ x, y, z, block: world.get(x, y, z) });
      world.set(x, y, z, BLOCK.air);
    };
    fuses.delete(keyOf(at));
    if (world.get(at.x, at.y, at.z) === BLOCK.tnt) remove(at.x, at.y, at.z);
    const wide = Math.ceil(t.blastRadius * (1 + t.blastRagged));
    const ragged = raggedness(seed, at, t);
    for (let y = at.y - wide; y <= at.y + wide; y++) {
      for (let z = at.z - wide; z <= at.z + wide; z++) {
        for (let x = at.x - wide; x <= at.x + wide; x++) {
          const block = world.get(x, y, z);
          if (block === BLOCK.air || block === BLOCK.water) continue;
          const far = Math.hypot(x - at.x, y - at.y, z - at.z);
          const reach = blastReach(block, world.form?.(x, y, z) ?? 0, t);
          // TNT always sets off TNT, and always breaks what it touches if it can, so that players can count on it.
          const rough = block === BLOCK.tnt || far <= 1 ? 0 : MATERIAL[block]?.kind === 'terrain' ? 1 : BUILT;
          if (far > reach * (1 + rough * (ragged(x, y, z) - 1))) continue;
          // The further away, the later, so that a row of TNT goes off in a wave.
          if (block === BLOCK.tnt) light({ x, y, z }, 0.06 + far * 0.05);
          else if (canBreak({ x, y, z }) && !keeps({ x, y, z })) remove(x, y, z);
        }
      }
    }
    // Specks of land left hanging in the hole go too. Land never falls, so they would stay there for good.
    for (const { x, y, z } of [...gone]) {
      for (const [dx, dy, dz] of SIDE) {
        const speck = { x: x + dx, y: y + dy, z: z + dz };
        if (MATERIAL[world.get(speck.x, speck.y, speck.z)]?.kind !== 'terrain' || !canBreak(speck) || keeps(speck)) continue;
        if (SIDE.every(([a, b, c]) => !SOLID[world.get(speck.x + a, speck.y + b, speck.z + c)])) remove(speck.x, speck.y, speck.z);
      }
    }
    // No warning: whatever was standing on this comes down at once.
    collapses.changed(gone, 0);
    return { at, gone };
  }

  return {
    light: (cell) => light(cell),
    canLight: (cell) => cell !== null && world.get(cell.x, cell.y, cell.z) === BLOCK.tnt && !fuses.has(keyOf(cell)),
    step(dt, { fell, landed, broken }) {
      const blasts: Blast[] = [];
      for (const cell of fell) if (fuses.delete(keyOf(cell))) dropped.set(keyOf(cell), { x: cell.x, y: cell.y, z: cell.z });
      for (const { x, y, z, block, from } of landed) {
        if (block === BLOCK.tnt && dropped.delete(keyOf({ x, y: from, z }))) blasts.push(goOff({ x, y, z }));
      }
      // Something heavy landed on lit TNT.
      for (const { x, y, z } of broken) if (fuses.has(keyOf({ x, y, z }))) blasts.push(goOff({ x, y, z }));
      for (const [key, fuse] of [...fuses]) {
        fuse.lit += dt;
        if (world.get(fuse.x, fuse.y, fuse.z) !== BLOCK.tnt) fuses.delete(key);
        else if ((fuse.left -= dt) <= 0) blasts.push(goOff({ x: fuse.x, y: fuse.y, z: fuse.z }));
      }
      return blasts;
    },
    get fuses() { return [...fuses.values()]; },
    unsettled: () => ({ lit: [...fuses.values()].map(({ x, y, z, left }) => ({ x, y, z, left })), dropped: [...dropped.values()] }),
    resume(from) {
      for (const { left, ...cell } of from.lit) light(cell, Math.min(Math.max(left, 0.1), t.tntFuse));
      for (const cell of from.dropped) dropped.set(keyOf(cell), cell);
    },
  };
}

/** Throws a player away from a blast. Returns a new player, or the same one if they were too far off to feel it. */
export function throwPlayer(player: Player, { at }: Blast, t: Tuning): Player {
  const [dx, dy, dz] = [player.x - at.x - 0.5, player.y + tallOf(player, t) / 2 - at.y - 0.5, player.z - at.z - 0.5];
  const far = Math.hypot(dx, dy, dz);
  const push = t.blastPush * (1 - far / (t.blastRadius * 2));
  if (push <= 0) return player;
  const by = push / Math.max(far, 0.5);
  return { ...player, vx: player.vx + dx * by, vy: Math.max(player.vy, 0) + Math.max(dy * by, push * 0.5), vz: player.vz + dz * by, onGround: false };
}
