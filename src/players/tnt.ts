import { BLOCK } from '../world/blocks';
import type { Cell, Changed, EditableBlocks } from '../world/collapse';
import type { Collapses } from '../world/falling';
import { MATERIAL, SOLID } from '../world/materials';
import { hash, lumps } from '../world/noise';
import { shareOf, SIDE } from '../world/shapes';
import { allFull, type BoxesAt, type IsSolid } from '../world/solid';
import { canBreak } from './build';
import { reachBox } from './fight';
import { createPlayer, movePlayer, type Player, STILL, tallOf, type Tuning } from './player';

/**
 * Lit TNT. It isn't a block any more but a loose thing that falls and gets thrown. x, y and z are its lowest corner, and
 * `was` is where that was a step ago. `left` is the seconds until it goes off, and `lit` how long it has been lit.
 * `theirs` is true if a raider left it, because raiders keep clear of their own.
 */
export interface Fuse { readonly x: number; readonly y: number; readonly z: number; readonly was: Cell; left: number; lit: number; readonly theirs?: boolean }

export interface Blast {
  /** The block that went off. */
  at: Cell;
  /** What it destroyed, itself included. These need redrawing. */
  gone: (Cell & { block: number })[];
}

export interface Tnt {
  /** Lights the TNT here, which comes loose. Returns false if there isn't any. */
  light(cell: Cell): boolean;
  /** Leaves TNT here that a raider has already lit. */
  plant(cell: Cell): void;
  /** True if this is TNT that can be lit. */
  canLight(cell: Cell | null): boolean;
  /** Puts out the first lit TNT along this line, up to `reach` away. Returns where it was hit, or null if there isn't any. */
  douse(eye: Cell, way: Cell, reach: number): Cell | null;
  /** Puts out this lit TNT, or returns false if it has already gone. */
  snuff(fuse: Fuse): boolean;
  /** Call every step, after the collapses. Blasts change the world and can start collapses. */
  step(dt: number): Blast[];
  readonly fuses: readonly Fuse[];
  /** The blocks that have come loose since this was last called. These need redrawing. */
  loosened(): Cell[];
  /** What's burning, for saving: the block it's in, and how long it has left. How fast it was moving is forgotten. */
  unsettled(): { lit: (Cell & { left: number; theirs?: boolean })[]; dropped: Cell[] };
  /** Carries on with what was burning when the world was saved. */
  resume(from: ReturnType<Tnt['unsettled']>): void;
}

/**
 * How hard a blast hits something built, `far` blocks away: `blastBreaks` at the edge of its `blastRadius`, and harder
 * the closer it is. `blastFades` is how quickly that drops off. It never hits harder than `blastMost`, so the toughest blocks always take more than one.
 */
export const blastForce = (far: number, t: Tuning): number => (far > t.blastRadius ? 0 : Math.min(t.blastMost, t.blastBreaks * (t.blastRadius / Math.max(far, 0.1)) ** t.blastFades));

/**
 * How far away one blast destroys a block that isn't damaged yet, or 0 if it can't. Thin shapes are weaker than full
 * blocks. Soil, sand, snow and ice are dug out further than rock, which is heavier. The edge of a blast is ragged, so this is only about right:
 * see `raggedness`.
 */
export function blastReach(block: number, form: number, t: Tuning): number {
  const material = MATERIAL[block];
  if (material?.kind === 'terrain') return material.weight > 2 ? t.blastDigsRock : t.blastDigs;
  const tough = (material?.toughness ?? 0) * shareOf(form);
  if (tough > t.blastMost) return 0;
  return tough > t.blastBreaks ? t.blastRadius * (t.blastBreaks / tough) ** (1 / t.blastFades) : t.blastRadius;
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

/** The first lit TNT along this line, and how far away it is, or null if there isn't any within `reach`. */
export function fuseAlong(fuses: readonly Fuse[], eye: Cell, way: Cell, reach: number): { fuse: Fuse; far: number } | null {
  let first: { fuse: Fuse; far: number } | null = null;
  for (const fuse of fuses) {
    const { x, y, z } = fuse;
    const far = reachBox(eye, way, { x, y, z }, { x: x + 1, y: y + 1, z: z + 1 });
    if (far < (first?.far ?? reach)) first = { fuse, far };
  }
  return first;
}

/** How wide and tall lit TNT is for bumping into things, in blocks. A little less than a block, so it never jams in a gap. */
const SIZE = 0.9;
/** How much of its speed it keeps when it bounces, and the slowest it bounces at, in blocks a second. */
const [BOUNCE, SETTLES] = [0.35, 2.5];

interface World extends EditableBlocks { boxes?: BoxesAt; isWater?: IsSolid }

/**
 * Lit TNT comes loose from whatever it was part of. It falls, bounces a little, stops against walls, and goes off when its
 * fuse runs out, wherever that is. Hitting it puts it out. A blast damages what was built within `blastRadius`, more the
 * closer it is, and destroys whatever has had all it can take. It digs a smaller hole in the ground, and lights and throws other TNT. Unlit TNT is an ordinary block,
 * and just shatters if it falls. `keeps` says which blocks nothing can destroy: see heartstone.ts. `seed` is the world's.
 */
export function createTnt(world: World, collapses: Collapses, t: Tuning, keeps: (cell: Cell) => boolean = () => false, seed = 0): Tnt {
  /** It moves by the same rules as a player who isn't trying to go anywhere. */
  const sized = { ...t, playerWidth: SIZE, playerHeight: SIZE, crouchHeight: SIZE };
  const isSolid: IsSolid = (x, y, z) => y < 0 || SOLID[world.get(x, y, z)] === 1;
  const boxes = world.boxes ?? allFull(isSolid);
  const cornerOf = ({ x, y, z }: Cell): Cell => ({ x: x - 0.5, y, z: z - 0.5 });
  interface Charge extends Fuse { body: Player; was: Cell }
  let charges: Charge[] = [];
  let loose: Cell[] = [];

  function start({ x, y, z }: Cell, left: number, theirs = false): void {
    charges.push({ theirs, body: createPlayer({ x: x + 0.5, y, z: z + 0.5 }), was: { x, y, z }, left, lit: 0, get x() { return this.body.x - 0.5; }, get y() { return this.body.y; }, get z() { return this.body.z - 0.5; } });
  }
  /** Turns TNT into a loose charge. Whatever it was holding up still has to be told. */
  function loosen(cell: Cell, left: number): (Cell & { block: number }) | null {
    const { x, y, z } = cell;
    if (world.get(x, y, z) !== BLOCK.tnt) return null;
    world.set(x, y, z, BLOCK.air);
    loose.push({ x, y, z });
    start(cell, left);
    return { x, y, z, block: BLOCK.tnt };
  }
  function move(charge: Charge, dt: number): void {
    const before = charge.body;
    charge.was = cornerOf(before);
    const after = movePlayer(before, STILL, isSolid, sized, dt, world.isWater, boxes);
    if (after.onGround && before.vy < -SETTLES) Object.assign(after, { vy: -before.vy * BOUNCE, onGround: false });
    for (const way of ['vx', 'vz'] as const) if (after[way] === 0 && Math.abs(before[way]) > 1) after[way] = -before[way] * BOUNCE;
    charge.body = after;
  }
  /** Something has come down hard enough on this to set it off. Whatever was resting on it isn't enough. */
  const crushed = ({ body }: Charge) => collapses.pieces.some(({ x, y, z, block, from }) => Math.abs(x + 0.5 - body.x) < (1 + SIZE) / 2 && Math.abs(z + 0.5 - body.z) < (1 + SIZE) / 2
    && y < body.y + SIZE && y + 1 > body.y && (MATERIAL[block]?.weight ?? 1) * (from - body.y - SIZE) >= (MATERIAL[BLOCK.tnt]?.toughness ?? 0));

  function goOff(at: Cell): Blast {
    const gone: Blast['gone'] = [];
    const remove = (x: number, y: number, z: number) => {
      gone.push({ x, y, z, block: world.get(x, y, z) });
      world.set(x, y, z, BLOCK.air);
    };
    const freed: Changed[] = [];
    const wide = Math.ceil(t.blastRadius * (1 + t.blastRagged));
    const ragged = raggedness(seed, at, t);
    for (let y = at.y - wide; y <= at.y + wide; y++) {
      for (let z = at.z - wide; z <= at.z + wide; z++) {
        for (let x = at.x - wide; x <= at.x + wide; x++) {
          const block = world.get(x, y, z);
          if (block === BLOCK.air || block === BLOCK.water) continue;
          const far = Math.hypot(x - at.x, y - at.y, z - at.z);
          const material = MATERIAL[block];
          // TNT always sets off TNT, and always hits what it touches as hard as it can, so that players can count on it.
          const rough = block === BLOCK.tnt || far <= 1 ? 0 : material?.kind === 'terrain' ? 1 : BUILT;
          const feels = far / (1 + rough * (ragged(x, y, z) - 1));
          if (feels > (material?.kind === 'terrain' ? blastReach(block, 0, t) : t.blastRadius)) continue;
          if (block === BLOCK.tnt) {
            // Long enough to be thrown somewhere else first, and a little different for each.
            const [soonest, latest] = t.tntCatches as [number, number];
            const caught = loosen({ x, y, z }, soonest + (latest - soonest) * (hash(hash(seed, x, z), y, 53) / 4294967296));
            if (caught) freed.push(caught);
          } else if (!canBreak({ x, y, z }) || keeps({ x, y, z })) continue;
          else if (!material?.toughness) remove(x, y, z);
          else if (collapses.batter({ x, y, z }, blastForce(feels, t))) gone.push({ x, y, z, block });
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
    collapses.changed([...gone, ...freed], 0);
    // Its own pieces fly too.
    gone.push({ ...at, block: BLOCK.tnt });
    for (const charge of charges) charge.body = throwPlayer(charge.body, { at }, sized);
    return { at, gone };
  }

  return {
    light(cell) {
      const freed = loosen(cell, t.tntFuse);
      if (freed) collapses.changed([freed]);
      return freed !== null;
    },
    plant: (cell) => start(cell, t.tntFuse, true),
    canLight: (cell) => cell !== null && world.get(cell.x, cell.y, cell.z) === BLOCK.tnt,
    douse(eye, way, reach) {
      const hit = fuseAlong(charges, eye, way, reach);
      if (!hit) return null;
      charges = charges.filter((one) => one !== hit.fuse);
      return { x: eye.x + way.x * hit.far, y: eye.y + way.y * hit.far, z: eye.z + way.z * hit.far };
    },
    snuff(fuse) {
      const before = charges.length;
      charges = charges.filter((one) => one !== fuse);
      return charges.length < before;
    },
    step(dt) {
      const due: Charge[] = [];
      for (const charge of charges) {
        charge.lit += dt;
        charge.left -= dt;
        move(charge, dt);
        if (charge.left <= 0 || crushed(charge)) due.push(charge);
      }
      charges = charges.filter((charge) => !due.includes(charge));
      return due.map(({ body }) => goOff({ x: Math.floor(body.x), y: Math.floor(body.y + SIZE / 2), z: Math.floor(body.z) }));
    },
    get fuses() { return charges; },
    loosened() {
      const cells = loose;
      loose = [];
      return cells;
    },
    unsettled: () => ({ lit: charges.map(({ body, left, theirs }) => ({ x: Math.floor(body.x), y: Math.floor(body.y + SIZE / 2), z: Math.floor(body.z), left, ...(theirs && { theirs }) })), dropped: [] }),
    resume(from) {
      // In saves from before lit TNT came loose, it's still a block.
      const freed = from.lit.flatMap(({ left, theirs, ...cell }) => {
        const burns = Math.min(Math.max(left, 0.1), t.tntFuse);
        const was = loosen(cell, burns);
        if (!was) start(cell, burns, theirs);
        return was ?? [];
      });
      collapses.changed(freed);
    },
  };
}

/** Throws a player away from a blast. Returns a new player, or the same one if they were too far off to feel it. */
export function throwPlayer(player: Player, { at }: Pick<Blast, 'at'>, t: Tuning): Player {
  const [dx, dy, dz] = [player.x - at.x - 0.5, player.y + tallOf(player, t) / 2 - at.y - 0.5, player.z - at.z - 0.5];
  const far = Math.hypot(dx, dy, dz);
  const push = t.blastPush * (1 - far / (t.blastRadius * 2));
  if (push <= 0) return player;
  const by = push / Math.max(far, 0.5);
  return { ...player, vx: player.vx + dx * by, vy: Math.max(player.vy, 0) + Math.max(dy * by, push * 0.5), vz: player.vz + dz * by, onGround: false };
}
