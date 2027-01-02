import { BLOCK } from '../world/blocks';
import { HALF } from '../world/generate';
import { isPlant, MATERIAL, SOLID } from '../world/materials';
import { type Box, boxesAt, DOWN, formOf, isFlipped, SHAPE, type ShapeName, shapeOf, shareOf, SIDE, UP, WAYS } from '../world/shapes';
import { type Ready } from '../world/kit/ready';
import { allFull } from '../world/solid';
import type { World } from '../world/world';
import { facing, findTarget, type Target } from './aim';
import { eyeOf, GAP, type Player, tallOf, type Tuning } from './player';

/** What players can place, in the order of the number keys. There are only ten keys, so the rest are reached by scrolling. */
export const PLACEABLE = ['wood', 'stone', 'pineWood', 'oliveWood', 'spruceWood', 'acaciaWood', 'hardwood', 'tnt', 'glass', 'lamp', 'iron', 'fortified', 'ballista'] as const;
const WOODEN: readonly ShapeName[] = ['full', 'slab', 'stairs', 'half', 'post', 'beam', 'fence'];
const STONY: readonly ShapeName[] = ['full', 'slab', 'stairs', 'half', 'post', 'beam', 'wall'];
/** The shapes each can be made in, in the order the shape key goes through them. Anything not listed is always a full block. */
const SHAPES: Partial<Record<(typeof PLACEABLE)[number], readonly ShapeName[]>> = {
  wood: WOODEN, pineWood: WOODEN, oliveWood: WOODEN, spruceWood: WOODEN, acaciaWood: WOODEN, hardwood: WOODEN,
  stone: STONY, fortified: STONY, glass: ['full', 'pane'], iron: ['full', 'bars', 'post', 'beam'],
};
/** The shapes the block in this slot can be made in. */
export const shapesFor = (slot: number): readonly ShapeName[] => SHAPES[PLACEABLE[slot]!] ?? ['full'];

/** What comes after the blocks on the hotbar, each with its own key. */
export const WEAPONS = ['sword', 'bow', 'spear', 'axe', 'maul', 'crossbow'] as const;
/** The weapon in this slot, or null if it's a block. */
export const weaponIn = (slot: number): (typeof WEAPONS)[number] | null => WEAPONS[slot - PLACEABLE.length] ?? null;
/** Tools come last, so the numbers of everything else stay the same in saved worlds. */
export const TOOLS = ['hammer'] as const;
/** The tool in this slot, or null if it's anything else. */
export const toolIn = (slot: number): (typeof TOOLS)[number] | null => TOOLS[slot - PLACEABLE.length - WEAPONS.length] ?? null;

/** One mouse button: pressed since the last step, and still down. */
export interface Button { clicked: boolean; held: boolean }

/**
 * `slot` picks from PLACEABLE, then from WEAPONS, and then from TOOLS. `shape` is the shape to make a block in. `lighting` is true on the
 * step the key is pressed. `heart` is the key for the Heartstone. `ready` is the ready-made building they've chosen and how
 * many times they've turned it, or null if they aren't placing one: see ready.ts.
 */
export interface Hands { breaking: Button; placing: Button; slot: number; shape: ShapeName; lighting: boolean; heart: Button; raid: boolean; ready?: { kind: Ready; turns: number } | null }

export function aim(player: Player, yaw: number, pitch: number, world: World, t: Tuning): Target | null {
  const eye = { x: player.x, y: player.y + eyeOf(player, t), z: player.z };
  const plants = allFull((x, y, z) => isPlant(world.get(x, y, z)));
  // Nothing outside the world can be pointed at.
  return findTarget(eye, facing(yaw, pitch), t.reach, (x, y, z) => (SOLID[world.get(x, y, z)] ? world.boxes(x, y, z) : plants(x, y, z)));
}

/** The bottom layer and the outermost blocks stay, so nobody can open a hole into nothing. */
export function canBreak({ x, y, z }: Target['block']): boolean {
  return y > 0 && x > -HALF && x < HALF - 1 && z > -HALF && z < HALF - 1;
}

/** True if a block here would be inside the player. */
export function touchesPlayer({ x, y, z }: Target['front'], p: Player, t: Tuning, boxes: readonly Box[] = [[0, 0, 0, 16, 16, 16]]): boolean {
  const half = t.playerWidth / 2 - GAP;
  return boxes.some(([x0, y0, z0, x1, y1, z1]) => p.x + half > x + x0 / 16 && p.x - half < x + x1 / 16 && p.z + half > z + z0 / 16 && p.z - half < z + z1 / 16
    && p.y + tallOf(p, t) - GAP > y + y0 / 16 && p.y + GAP < y + y1 / 16);
}

/** True if a ballista could stand here. */
export const standsBallista = (world: World, { x, y, z }: Target['block']): boolean => world.boxes(x, y - 1, z).some((box) => box[4] === 16) && !SOLID[world.get(x, y + 1, z)];

/** What would be placed, and where. */
export interface Plan { cell: Target['block']; block: number; form: number }

/**
 * Works out what placing would do, or null if nothing can go there.
 * - Stairs face the player, and half walls lie flat against the side they're put on.
 * - Slabs and stairs go in the top half of their space, or upside down, if the player points at the top half of a wall or
 *   at a ceiling.
 * - Beams run away from the side they're put on.
 * - A second slab on the open side of one makes a full block.
 */
export function planFor(world: World, target: Target, slot: number, shape: ShapeName, yaw: number): Plan | null {
  const kind = PLACEABLE[slot];
  if (!kind) return null;
  const block = BLOCK[kind];
  const aimed = world.get(target.block.x, target.block.y, target.block.z);
  const there = world.form(target.block.x, target.block.y, target.block.z);
  const { side } = target;
  if (shape === 'slab' && aimed === block && shapeOf(there) === SHAPE.slab && side === (isFlipped(there) ? DOWN : UP)) return { cell: target.block, block, form: 0 };
  // Building on a plant replaces it.
  const cell = isPlant(aimed) ? target.block : target.front;
  if (SOLID[world.get(cell.x, cell.y, cell.z)]) return null;
  // A ballista stands on something, and its bow needs the space above.
  if (kind === 'ballista') return standsBallista(world, cell) ? { cell, block, form: 0 } : null;
  const upright = side !== UP && side !== DOWN;
  // Which way the front faces: back towards the player.
  const back = facing(yaw, 0);
  const towards = WAYS.reduce((best, [x, z], way) => (-(back.x * x + back.z * z) > -(back.x * WAYS[best]![0] + back.z * WAYS[best]![1]) ? way : best), 0);
  const outwards = upright ? WAYS.findIndex(([x, z]) => x === SIDE[side]![0] && z === SIDE[side]![2]) : towards;
  const high = !isPlant(aimed) && (side === DOWN || (upright && target.at.y - target.block.y > 0.5));
  const way = shape === 'stairs' ? towards : shape === 'half' ? outwards : shape === 'beam' ? outwards % 2 : 0;
  return { cell, block, form: formOf(SHAPE[shape], way, high && (shape === 'slab' || shape === 'stairs')) };
}

/** True if there's room for it, with nobody standing there. */
export const fits = (world: World, { cell, form }: Plan, player: Player, t: Tuning) => !touchesPlayer(cell, player, t, boxesAt(world, cell.x, cell.y, cell.z, form));

/** A block the player has just hit. `done` is how close it is to breaking, up to 1, and `at` is just in front of the spot that was hit. */
export interface Struck { cell: Target['block']; block: number; form: number; done: number; at: Target['at'] }

/** How many hits it takes to break something by hand. Thin shapes take fewer, and nothing takes less than one. Some things never break. */
export const hitsFor = (block: number, form = 0): number => (MATERIAL[block]?.hits === 0 ? Infinity : Math.max(1, Math.ceil((MATERIAL[block]?.hits ?? 1) * shareOf(form))));

/**
 * Breaks and places blocks for one player. Tougher blocks take more hits, and a block that's left alone for a while heals.
 * Every click counts, and holding a button repeats. But anything that takes more than one hit can only be hit so often,
 * however fast somebody clicks.
 * step() changes the world and returns the block that changed, if any. `keeps` says which blocks nobody can break: see
 * heartstone.ts. `cracked` is how close something else has already brought a block to breaking, from 0 to 1.
 *
 * After breaking a block, there's a short wait before one can go back in the same space, or before a lamp can go
 * anywhere. Otherwise breaking and placing a lamp, or the block in the only window, over and over would make a dark room
 * flash like a strobe light. A click during the wait isn't lost: the same block goes in the
 * same place at the end of it, whatever the player has moved on to.
 */
export function createBuilder(world: World, t: Tuning, keeps: (cell: Target['block']) => boolean = () => false, cracked: (cell: Target['block']) => number = () => 0) {
  /** Blocks that have been hit but haven't broken, by their place. */
  const dug = new Map<string, Struck & { hits: number; ago: number }>();
  let struck: Struck | null = null;
  let wait = 0;
  /** Until something tough can be hit again, and which block was clicked on meanwhile. */
  let rest = 0;
  let again = '';
  let broke: { at: Target['block']; ago: number } | null = null;
  /** What was asked for during the wait. */
  let late: Plan | null = null;
  const place = (plan: Plan, player: Player) => {
    wait = t.buildRepeat;
    return fits(world, plan, player, t) && world.set(plan.cell.x, plan.cell.y, plan.cell.z, plan.block, plan.form) ? plan.cell : null;
  };
  return {
    /** What was hit in the last step, or null. */
    get struck(): Struck | null { return struck; },
    /** Everything that's cracked from being hit. */
    get dug(): readonly Struck[] { return [...dug.values()]; },
    /** Forgets a click that was waiting its turn. Call it when the player stops playing, or it would count when they come back. */
    ease(): void { again = ''; },
    step(player: Player, target: Target | null, hands: Hands, dt: number, yaw = 0): Target['block'] | null {
      wait = Math.max(0, wait - dt);
      rest = Math.max(0, rest - dt);
      struck = null;
      for (const [key, one] of dug) {
        const { x, y, z } = one.cell;
        if ((one.ago += dt) > t.cracksHeal || world.get(x, y, z) !== one.block || world.form(x, y, z) !== one.form) dug.delete(key);
      }
      if (broke && (broke.ago += dt) >= t.putBack) broke = null;
      const wants = (b: Button) => b.clicked || (b.held && wait === 0);
      const aimed = target ? `${target.block.x},${target.block.y},${target.block.z}` : '';
      const kind = PLACEABLE[hands.slot];
      if (again !== aimed || !kind) again = '';
      // A click that did something else, like putting out TNT, doesn't go on to hit what was behind it.
      if (!target && hands.breaking.clicked) wait = t.buildRepeat;
      const breaking = wants(hands.breaking) || (again !== '' && rest === 0);
      if (breaking) late = null;
      if (late && !broke) {
        const plan = late;
        late = null;
        if (!SOLID[world.get(plan.cell.x, plan.cell.y, plan.cell.z)]) return place(plan, player);
      }
      // With a weapon out, the buttons are for fighting. The hammer has rules of its own: see hammer.ts.
      if (!target || !kind || (!breaking && !wants(hands.placing))) return null;
      if (breaking) {
        const { block: cell, front, at: spot } = target;
        const [block, form, key] = [world.get(cell.x, cell.y, cell.z), world.form(cell.x, cell.y, cell.z), aimed];
        const needs = hitsFor(block, form);
        if (needs > 1 && rest > 0) { if (hands.breaking.clicked) again = key; return null; }
        again = '';
        wait = needs > 1 ? t.digRepeat : t.buildRepeat;
        if (!canBreak(cell) || keeps(cell)) return null;
        if (needs > 1) rest = t.digRepeat;
        const hits = (dug.get(key)?.hits ?? 0) + 1;
        const done = needs === Infinity ? 0 : Math.min(1, hits / needs + cracked(cell));
        const out = (way: 'x' | 'y' | 'z') => spot[way] + (front[way] - cell[way]) * 0.15;
        struck = { cell, block, form, done, at: { x: out('x'), y: out('y'), z: out('z') } };
        if (done < 1 - 1e-9) {
          if (done) dug.set(key, { ...struck, hits, ago: 0 });
          return null;
        }
        dug.delete(key);
        if (!world.set(cell.x, cell.y, cell.z, BLOCK.air)) return null;
        broke = { at: cell, ago: 0 };
        return cell;
      }
      const plan = planFor(world, target, hands.slot, hands.shape, yaw);
      if (broke && (kind === 'lamp' || (plan && plan.cell.x === broke.at.x && plan.cell.y === broke.at.y && plan.cell.z === broke.at.z))) { late = plan; return null; }
      wait = t.buildRepeat;
      return plan && place(plan, player);
    },
  };
}
