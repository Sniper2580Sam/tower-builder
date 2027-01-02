import { describe, expect, it } from 'vitest';
import { createGuest, type Guest } from '../src/core/online/guest';
import type { Line } from '../src/core/online/line';
import { type Act, helloFrom, MOST_PLAYERS, type News, type Said, type Welcome } from '../src/core/online/messages';
import { createHost } from '../src/core/online/host';
import { createRoom, type Room } from '../src/core/online/room';
import { restoreInto } from '../src/core/saver';
import { newWorld } from '../src/core/save';
import tuning from '../src/data/tuning.json';
import { createBuilder, type Hands, hitsFor, PLACEABLE } from '../src/players/build';
import { createPlayer, type Player } from '../src/players/player';
import { putDown, type Spot, spotFor } from '../src/players/ready';
import { BLOCK } from '../src/world/blocks';
import { blockIndex, CHUNK, HEIGHT, type Land } from '../src/world/generate';
import { randomFrom } from '../src/world/noise';
import { SIDE } from '../src/world/shapes';
import { World } from '../src/world/world';

const { air, rock, wood, stone, tnt, glass } = BLOCK;
const DT = 1 / 60;
const TOP = 10;

/** Rock up to y 9, everywhere. */
const flat: Land = {
  chunk() { return new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, blockIndex(0, TOP, 0)); },
  start: () => ({ x: 0.5, y: TOP, z: 0.5 }),
};
const makeRoom = () => createRoom({ land: flat, seed: 1 }, tuning);

/** Someone playing, at the end of a connection that takes `delay()` seconds each way. Messages never overtake each other. */
function join(room: Room, name: string, delay: () => number = () => 0) {
  let now = 0;
  const queue = (give: (text: string) => void) => {
    const waiting: { at: number; text: string }[] = [];
    return { add: (text: string) => waiting.push({ at: Math.max(now + delay(), waiting[waiting.length - 1]?.at ?? 0), text }), step() { const later = waiting.findIndex(({ at }) => at > now); for (const { text } of waiting.splice(0, later < 0 ? waiting.length : later)) give(text); } };
  };
  let hear: (text: string) => void = () => {};
  const down = queue((text) => hear(text));
  let welcome: Welcome | null = null;
  const member = room.join(name, (text) => { if (welcome) down.add(text); else welcome = JSON.parse(text) as Welcome; })!;
  const up = queue((text) => member.hear(JSON.parse(text) as Said));
  const line: Line = { say: up.add, next: () => Promise.reject(new Error()), hear(text) { hear = text; }, close() {} };
  const world = new World(flat);
  restoreInto(world, { ...newWorld(1), chunks: new Map(Object.entries(welcome!.chunks)) });
  const guest = createGuest(welcome!, line, world, tuning);
  const builder = createBuilder(world, tuning);
  const player: Player = { ...createPlayer(flat.start()), onGround: true };
  const totals = { fell: 0, blasts: 0, landed: 0 };
  let turn: (() => void) | null = null;
  const me = {
    who: member.who, world, guest, player, totals, member,
    /** What to do in the next step, where the player's turn goes. */
    next(what: () => void) { turn = what; },
    place(x: number, y: number, z: number, block: number, form = 0) {
      const ok = world.set(x, y, z, block, form);
      if (ok) guest.did({ built: { x, y, z }, struck: null, took: null, put: null });
      return ok;
    },
    take(x: number, y: number, z: number) {
      const [block, form] = [world.get(x, y, z), world.form(x, y, z)];
      world.set(x, y, z, air);
      guest.did({ built: null, struck: null, took: { cell: { x, y, z }, block, form, done: 1, at: { x, y, z } }, put: null });
    },
    /** One blow with bare hands, a second after the last. */
    hit(x: number, y: number, z: number) {
      const hands: Hands = { breaking: { clicked: true, held: true }, placing: { clicked: false, held: false }, slot: 0, shape: 'full', lighting: false, heart: { clicked: false, held: false }, raid: false };
      const built = builder.step(player, { block: { x, y, z }, front: { x, y: y + 1, z }, side: 2, at: { x: x + 0.5, y: y + 1, z: z + 0.5 } }, hands, 1);
      guest.did({ built, struck: builder.struck, took: null, put: null });
    },
    step() {
      now += DT;
      up.step();
      down.step();
      guest.step(DT);
      turn?.();
      turn = null;
      totals.fell += guest.collapses.step(DT).fell.length;
      totals.blasts += guest.tnt.step(DT).length;
      guest.tnt.loosened();
      guest.tell(player, { yaw: 0, pitch: 0 }, false);
    },
  };
  return me;
}
type Player1 = ReturnType<typeof join>;

function run(room: Room, players: Player1[], seconds: number, each: (step: number) => void = () => {}): void {
  for (let i = 0; i < seconds / DT; i++) {
    each(i);
    for (const one of players) one.step();
    room.step(DT);
  }
}

/** Every block that's different from how the land was made, wherever it is. */
function blocksOf(world: World, around = 24): string[] {
  const found: string[] = [];
  for (let x = -around; x < around; x++) for (let z = -around; z < around; z++) for (let y = 0; y < 60; y++) {
    const value = world.get(x, y, z) | (world.form(x, y, z) << 8);
    if (value !== (y < TOP ? rock : air)) found.push(`${x},${y},${z}=${value}`);
  }
  return found;
}
function expectSame(room: Room, players: { world: World; guest: Guest }[]): void {
  const real = blocksOf(room.world);
  for (const { world, guest } of players) {
    expect(blocksOf(world)).toEqual(real);
    expect(guest.collapses.pieces).toHaveLength(0);
    expect(guest.collapses.warnings).toHaveLength(0);
    expect(guest.tnt.fuses).toHaveLength(0);
  }
}
/** A table of wood on one post, out of reach of nothing. */
function table(one: Player1, x = 2, z = 2): void {
  for (let y = TOP; y < TOP + 3; y++) one.place(x, y, z, wood);
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) one.place(x + dx, TOP + 3, z + dz, wood);
}
const slow = (seed: number, least = 0.05, most = 0.35) => { const next = randomFrom(seed); return () => least + next() * (most - least); };

describe('two players in one world', () => {
  it('shows each what the other builds and breaks', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam'), join(room, 'Ben')];
    sam.next(() => sam.place(1, TOP, 1, stone));
    run(room, [sam, ben], 0.3);
    expect(ben.world.get(1, TOP, 1)).toBe(stone);
    ben.next(() => ben.take(1, TOP, 1));
    run(room, [sam, ben], 0.3);
    expect(sam.world.get(1, TOP, 1)).toBe(air);
    expectSame(room, [sam, ben]);
  });
  it('shows a player their own block straight away, however slow the connection', () => {
    const room = makeRoom();
    const sam = join(room, 'Sam', () => 1);
    sam.next(() => sam.place(1, TOP, 1, stone));
    sam.step();
    expect(sam.world.get(1, TOP, 1)).toBe(stone);
    expect(room.world.get(1, TOP, 1)).toBe(air);
    run(room, [sam], 3);
    expect(room.world.get(1, TOP, 1)).toBe(stone);
    expectSame(room, [sam]);
  });
  it('lets whoever was first win when both build in the same space', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam', () => 0.1), join(room, 'Ben', () => 0.3)];
    sam.next(() => sam.place(1, TOP, 1, stone));
    ben.next(() => ben.place(1, TOP, 1, wood));
    run(room, [sam, ben], 0.1);
    expect([sam.world.get(1, TOP, 1), ben.world.get(1, TOP, 1)]).toEqual([stone, wood]);
    run(room, [sam, ben], 2);
    expect(ben.world.get(1, TOP, 1)).toBe(stone);
    expectSame(room, [sam, ben]);
  });
  it('brings down the same things for both', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam', slow(1)), join(room, 'Ben', slow(2))];
    sam.next(() => table(sam));
    run(room, [sam, ben], 1);
    expect(ben.world.get(3, TOP + 3, 2)).toBe(wood);
    ben.next(() => ben.take(2, TOP, 2));
    run(room, [sam, ben], 6);
    // Everything but the post's own foot fell, and both saw it.
    expect(sam.totals.fell).toBe(7);
    expect(ben.totals.fell).toBe(7);
    expectSame(room, [sam, ben]);
  });
  it('lets one prop up what the other has knocked loose', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam'), join(room, 'Ben')];
    sam.next(() => table(sam));
    run(room, [sam, ben], 0.5);
    ben.next(() => ben.take(2, TOP, 2));
    run(room, [sam, ben], 0.2);
    expect(sam.guest.collapses.warnings.length).toBeGreaterThan(0);
    sam.next(() => sam.place(2, TOP, 2, stone));
    run(room, [sam, ben], 3);
    expect(room.world.get(2, TOP + 3, 2)).toBe(wood);
    expect(sam.totals.fell + ben.totals.fell).toBe(0);
    expectSame(room, [sam, ben]);
  });
  it('blows the same hole for both', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam', slow(3)), join(room, 'Ben', slow(4))];
    sam.next(() => { table(sam); sam.place(1, TOP, 2, tnt); });
    run(room, [sam, ben], 1);
    ben.next(() => expect(ben.guest.tnt.light({ x: 1, y: TOP, z: 2 })).toBe(true));
    run(room, [sam, ben], 1);
    expect(sam.guest.tnt.fuses).toHaveLength(1);
    run(room, [sam, ben], 8);
    expect([sam.totals.blasts, ben.totals.blasts]).toEqual([1, 1]);
    expect(room.world.get(1, TOP - 1, 2)).toBe(air);
    expectSame(room, [sam, ben]);
  });
  it('lets one put out TNT the other has lit', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam', () => 0.1), join(room, 'Ben', () => 0.1)];
    sam.next(() => sam.place(1, TOP, 2, tnt));
    run(room, [sam, ben], 0.5);
    sam.next(() => sam.guest.tnt.light({ x: 1, y: TOP, z: 2 }));
    run(room, [sam, ben], 1);
    ben.next(() => expect(ben.guest.tnt.douse({ x: 1.5, y: TOP + 3, z: 2.5 }, { x: 0, y: -1, z: 0 }, 5)).not.toBeNull());
    run(room, [sam, ben], 0.1);
    // It doesn't come back while the server hasn't heard yet.
    expect(ben.guest.tnt.fuses).toHaveLength(0);
    run(room, [sam, ben], 5);
    expect([sam.totals.blasts, ben.totals.blasts]).toEqual([0, 0]);
    expectSame(room, [sam, ben]);
  });
  it('puts a whole ready-made building down for both, or not at all', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam', slow(5)), join(room, 'Ben', slow(6))];
    const house: Spot = { kind: 'house', biome: 'heartlands', way: 0, size: [12, 12], x: 10, y: TOP, z: 10, joined: null, closes: false, why: null, over: null };
    const build = (one: Player1, spot: Spot) => one.next(() => { putDown(one.world, spot); one.guest.did({ built: null, struck: null, took: null, put: spot }); });
    build(sam, house);
    // Ben does the same a moment later, before he can see that Sam has.
    run(room, [sam, ben], 0.05);
    build(ben, { ...house, x: 12 });
    run(room, [sam, ben], 3);
    expect(blocksOf(room.world).length).toBeGreaterThan(100);
    expectSame(room, [sam, ben]);
    for (const one of [sam, ben]) expect(one.world.isChanged(10, TOP - 1, 10)).toBe(room.world.isChanged(10, TOP - 1, 10));
  });
  it('puts the same short walls and corners down for both, even where a corner takes over the ends of two walls', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam', slow(5)), join(room, 'Ben', slow(6))];
    const build = (spot: Spot) => { sam.next(() => { putDown(sam.world, spot); sam.guest.did({ built: null, struck: null, took: null, put: spot }); }); run(room, [sam, ben], 1.5); };
    const wall: Spot = { kind: 'wall', biome: 'heartlands', way: 0, size: [7, 12], x: 10 - 2, y: TOP, z: 10 + 5, joined: null, closes: false, why: null, over: null };
    build(wall);
    const one = blocksOf(room.world).length;
    expect(one).toBeGreaterThan(50);
    build({ ...wall, way: 1, size: [12, 12], x: 10 + 5, z: 10 - 3 - 1 });
    const two = blocksOf(room.world).length;
    expect(two).toBeGreaterThan(one);
    // The first wall ends 2 short of where the corner's outside line is, and the other 3.
    const corner = spotFor(sam.world, 'corner', 0, { eye: { x: 9.5, y: TOP + 7, z: 17.5, yaw: 0, pitch: -Math.atan2(6.6, 2) }, player: { x: 9.5, y: TOP + 5, z: 17.5, wide: 0.6, tall: 1.8 }, people: [], keeps: () => false, biomeAt: () => 'heartlands' }, tuning)!;
    expect(corner).toMatchObject({ kind: 'corner', closes: true, why: null });
    expect(Math.min(...corner.over!)).toBeLessThan(4);
    build(corner);
    expect(blocksOf(room.world).length).toBeGreaterThan(two);
    expectSame(room, [sam, ben]);
  });
  it('shows damage to both, and lets one mend what the other can see is cracked', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam'), join(room, 'Ben')];
    sam.next(() => { for (let y = TOP; y < TOP + 2; y++) sam.place(2, y, 2, stone); for (let i = 0; i < 6; i++) sam.place(3, TOP + i, 3, glass); });
    run(room, [sam, ben], 0.5);
    sam.next(() => sam.place(1, TOP, 2, tnt));
    run(room, [sam, ben], 0.5);
    sam.next(() => sam.guest.tnt.light({ x: 1, y: TOP, z: 2 }));
    run(room, [sam, ben], 6);
    const cracks = (one: Player1) => one.guest.collapses.damaged().map(({ x, y, z, hurt }) => ({ x, y, z, hurt }));
    expect(cracks(sam)).toEqual(cracks(ben));
    const [cracked] = cracks(ben).filter(({ x, y, z }) => ben.world.get(x, y, z) === stone);
    if (cracked) {
      ben.next(() => ben.guest.collapses.mend(cracked, tuning.hammerMends));
      run(room, [sam, ben], 0.5);
      expect(cracks(sam).find(({ x, y, z }) => x === cracked.x && y === cracked.y && z === cracked.z)?.hurt ?? 0).toBeLessThan(cracked.hurt);
    }
    expectSame(room, [sam, ben]);
  });
});

describe('breaking by hand', () => {
  it('takes as many hits as it does alone, and the other player sees each one', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam'), join(room, 'Ben')];
    sam.next(() => sam.place(1, TOP, 1, stone));
    run(room, [sam, ben], 0.5);
    ben.guest.seen();
    let hits = 0;
    while (room.world.get(1, TOP, 1) === stone && hits < 50) {
      hits++;
      sam.next(() => sam.hit(1, TOP, 1));
      run(room, [sam, ben], 0.25);
    }
    const deeds = ben.guest.seen().deeds;
    expect(deeds.map(({ did }) => did)).toEqual([...Array<string>(hits - 1).fill('hit'), 'break']);
    expect(hits).toBe(hitsFor(stone));
    expect(deeds[0]!.done).toBeCloseTo(1 / hits, 2);
    expect(ben.guest.friends[0]!.swing).not.toBeNull();
    expectSame(room, [sam, ben]);
  });
});

describe('joining later', () => {
  it('finds the world as it is, damage and all', () => {
    const room = makeRoom();
    const sam = join(room, 'Sam');
    sam.next(() => { table(sam); sam.place(0, TOP, 3, stone, 1); sam.place(1, TOP, 2, tnt); });
    run(room, [sam], 0.5);
    sam.next(() => sam.guest.tnt.light({ x: 1, y: TOP, z: 2 }));
    run(room, [sam], 8);
    const ben = join(room, 'Ben');
    expectSame(room, [sam, ben]);
    expect(ben.guest.collapses.damaged()).toEqual(sam.guest.collapses.damaged());
    expect(ben.guest.time).toBeCloseTo(sam.guest.time, 1);
  });
  it('joins in the middle of a collapse and a burning fuse', () => {
    for (const after of [0.1, 0.5, 0.65, 0.7, 0.8, 1]) {
      const room = makeRoom();
      const sam = join(room, 'Sam', () => 0.1);
      sam.next(() => { table(sam); sam.place(-2, TOP, 2, tnt); });
      run(room, [sam], 0.5);
      sam.next(() => { sam.guest.tnt.light({ x: -2, y: TOP, z: 2 }); sam.take(2, TOP, 2); });
      run(room, [sam], 0.1 + after);
      const ben = join(room, 'Ben', () => 0.2);
      expect(ben.guest.tnt.fuses).toHaveLength(1);
      run(room, [sam, ben], 8);
      expect(ben.totals.blasts).toBe(1);
      expectSame(room, [sam, ben]);
    }
  });
});

describe('whatever two players do, with slow and uneven connections', () => {
  it.each([1, 2, 3, 4, 5, 6])('ends up the same everywhere (%i)', (seed) => {
    const next = randomFrom(seed * 977);
    const pick = (most: number) => Math.floor(next() * most);
    const room = makeRoom();
    const everyone = [join(room, 'Sam', slow(seed, 0.02, 0.5)), join(room, 'Ben', slow(seed + 50, 0.02, 0.2))];
    const blocks = PLACEABLE.filter((name) => name !== 'ballista').map((name) => BLOCK[name]);
    const busy = (one: Player1) => one.next(() => {
      const [x, z] = [pick(7) - 3, pick(7) - 3];
      let y = TOP + 6;
      while (y > TOP - 2 && one.world.get(x, y, z) === air) y--;
      const what = next();
      if (what < 0.5) {
        const [dx, dy, dz] = SIDE[[0, 1, 2, 2, 4, 5][pick(6)]!]!;
        if (y + dy < TOP + 6 && one.world.get(x + dx, y + dy, z + dz) === air) one.place(x + dx, y + dy, z + dz, blocks[pick(blocks.length)]!, 0);
      } else if (what < 0.75) { for (let down = pick(4); down > 0 && one.world.get(x, y - 1, z) !== air; down--) y--; if (y >= TOP) one.take(x, y, z); } else if (what < 0.85) one.hit(x, y, z);
      else for (let up = TOP; up < TOP + 6; up++) if (one.guest.tnt.light({ x, y: up, z })) break;
    });
    for (let round = 0; round < 260; round++) {
      // Someone else turns up halfway, whatever is going on.
      if (round === 130) everyone.push(join(room, 'Late', slow(seed + 90, 0.05, 0.4)));
      if (round === 200) { everyone.shift()!.member.leave(); }
      for (const one of everyone) if (next() < 0.7) busy(one);
      run(room, everyone, 0.08);
    }
    run(room, everyone, 12);
    expect(blocksOf(room.world).length).toBeGreaterThan(20);
    expect(everyone[0]!.totals.fell).toBeGreaterThan(5);
    expect(everyone[0]!.totals.blasts).toBeGreaterThan(0);
    expectSame(room, everyone);
  });
});

describe('a page that has been out of sight', () => {
  it('catches up at once, without showing everything it missed', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam'), join(room, 'Ben')];
    sam.next(() => { table(sam); sam.place(-2, TOP, 2, tnt); });
    run(room, [sam, ben], 0.5);
    sam.next(() => { sam.guest.tnt.light({ x: -2, y: TOP, z: 2 }); sam.take(2, TOP, 2); });
    // Ben's page stands still for two hours' worth of messages while Sam walks up and down.
    for (let i = 0; i < 60_000; i++) {
      sam.player.x = 0.5 + Math.sin(i / 60) * 3;
      if (i < 2000) sam.step();
      else sam.member.hear({ me: [sam.player.x, TOP, 0.5, 0, 0, 0] });
      room.step(DT);
      if (i >= 2000) { room.step(DT); room.step(DT); }
    }
    const before = performance.now();
    ben.step();
    expect(performance.now() - before).toBeLessThan(1500);
    expect(ben.totals).toMatchObject({ fell: 0, blasts: 0 });
    run(room, [ben], 0.5);
    expect(ben.guest.friends[0]!.x).toBeCloseTo(sam.player.x, 2);
    expectSame(room, [ben]);
  });
});

describe('seeing each other', () => {
  it('moves the other player smoothly to where they are, even when messages bunch up', () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam', slow(7, 0.05, 0.12)), join(room, 'Ben')];
    let last = 0.5;
    let furthest = 0;
    run(room, [sam, ben], 3, (i) => {
      sam.player.x = 0.5 + Math.min(i, 120) * DT * tuning.walkSpeed;
      const [friend] = ben.guest.friends;
      if (!friend) return;
      furthest = Math.max(furthest, Math.abs(friend.x - last));
      last = friend.x;
    });
    expect(ben.guest.friends).toHaveLength(1);
    expect(ben.guest.friends[0]!.x).toBeCloseTo(sam.player.x, 2);
    expect(ben.guest.friends[0]!.speed).toBeLessThan(0.1);
    // Never more than a few steps' worth at once.
    expect(furthest).toBeLessThan(tuning.walkSpeed * DT * 6);
  });
  it('says who comes and goes', () => {
    const room = makeRoom();
    const sam = join(room, 'Sam');
    run(room, [sam], 0.1);
    const ben = join(room, 'Ben');
    run(room, [sam, ben], 0.1);
    expect(sam.guest.seen().news).toEqual(['Ben is here']);
    expect(ben.guest.seen().news).toEqual([]);
    expect(ben.guest.friends.map(({ name }) => name)).toEqual(['Sam']);
    ben.member.leave();
    run(room, [sam], 0.1);
    expect(sam.guest.seen().news).toEqual(['Ben has left']);
    expect(sam.guest.friends).toHaveLength(0);
  });
});

describe("the server doesn't take a player's word for it", () => {
  const tell = (room: Room, acts: Omit<Act, 'n'>[]) => {
    const news: News[] = [];
    const member = room.join('Rogue', (text) => news.push(JSON.parse(text) as News))!;
    member.hear({ me: [0.5, TOP, 0.5, 0, 0, 0], acts: acts.map((one, i) => ({ ...one, n: i + 1 }) as Act) });
    for (let i = 0; i < 6; i++) room.step(DT);
    return { member, news };
  };
  it('refuses what the rules refuse', () => {
    const room = makeRoom();
    const before = blocksOf(room.world);
    tell(room, [
      { do: 'place', at: [20, TOP, 0], now: stone } as never, // Too far.
      { do: 'place', at: [1, TOP - 1, 1], now: stone } as never, // Full already.
      { do: 'place', at: [1, TOP, 1], now: BLOCK.heartstone } as never, // Not something players can place.
      { do: 'place', at: [1, TOP, 1], now: BLOCK.tnt | (1 << 8) } as never, // Not a shape it comes in.
      { do: 'place', at: [1, TOP, 1], now: 9999 } as never,
      { do: 'place', at: [1.5, TOP, 1], now: stone } as never,
      { do: 'break', at: [1, TOP - 1, 1], was: stone } as never, // Not what's there.
      { do: 'break', at: [1, TOP - 1, 1], was: rock } as never, // Rock takes more than one hit.
      { do: 'take', at: [1, TOP - 1, 1], was: rock } as never, // The hammer is only for what players built.
      { do: 'ready', at: [5, TOP + 9, 5], kind: 'castle', biome: 'heartlands', way: 0, size: [12, 12], over: null } as never,
      { do: 'ready', at: [5, TOP, 5], kind: 'wall', biome: 'heartlands', way: 0, size: [500, 12], over: null } as never,
      { do: 'ready', at: [5, TOP, 5], kind: 'wall', biome: 'heartlands', way: 0 } as never,
      { do: 'ready', at: [5, TOP, 5], kind: 'house', biome: 'heartlands', way: 0, size: [4, 4], over: null } as never,
      { do: 'ready', at: [5, TOP, 5], kind: 'corner', biome: 'heartlands', way: 0, size: [12, 12], over: [1, 1] } as never,
      { do: 'dance' } as never, null as never, 7 as never,
    ]);
    expect(blocksOf(room.world)).toEqual(before);
  });
  it("won't put a block where someone else is standing", () => {
    const room = makeRoom();
    const sam = join(room, 'Sam');
    sam.player.x = 3.5;
    run(room, [sam], 0.2);
    tell(room, [{ do: 'place', at: [3, TOP + 1, 0], now: stone } as never]);
    expect(room.world.get(3, TOP + 1, 0)).toBe(air);
  });
  it("doesn't let anyone jump around the map, or hit faster than they could", () => {
    const room = makeRoom();
    const { member } = tell(room, [
      { do: 'place', at: [1, TOP, 1], now: BLOCK.fortified } as never,
      ...Array.from({ length: 40 }, () => ({ do: 'hit', at: [1, TOP, 1], was: BLOCK.fortified }) as never),
      { do: 'break', at: [1, TOP, 1], was: BLOCK.fortified } as never,
    ]);
    expect(room.world.get(1, TOP, 1)).toBe(BLOCK.fortified);
    for (let i = 1; i <= 20; i++) member.hear({ me: [i * 100, TOP, 0.5, 0, 0, 0], acts: [{ n: 100 + i, do: 'place', at: [i * 100 + 1, TOP, 0], now: stone }] });
    expect(Array.from({ length: 20 }, (_, i) => room.world.get(i * 100 + 101, TOP, 0)).filter((block) => block === stone)).toHaveLength(1);
    // But they always come back to the start once they've lost all their health.
    member.hear({ me: [0.5, TOP, 0.5, 0, 0, 0], acts: [{ n: 200, do: 'place', at: [2, TOP, 2], now: stone }] });
    expect(room.world.get(2, TOP, 2)).toBe(stone);
  });
  it("shows TNT again if it was too far away to be put out", () => {
    const room = makeRoom();
    const [sam, ben] = [join(room, 'Sam'), join(room, 'Ben', () => 0.1)];
    sam.next(() => sam.place(1, TOP, 2, tnt));
    run(room, [sam, ben], 0.5);
    sam.next(() => sam.guest.tnt.light({ x: 1, y: TOP, z: 2 }));
    ben.player.x = 20;
    run(room, [sam, ben], 1);
    ben.next(() => ben.guest.tnt.douse({ x: 1.5, y: TOP + 3, z: 2.5 }, { x: 0, y: -1, z: 0 }, 5));
    run(room, [sam, ben], 0.1);
    expect(ben.guest.tnt.fuses).toHaveLength(0);
    run(room, [sam, ben], 0.3);
    expect(ben.guest.tnt.fuses).toHaveLength(1);
  });
  it('only lets so much through at once', () => {
    const room = makeRoom();
    const { member } = tell(room, Array.from({ length: 2000 }, (_, i) => ({ do: 'place', at: [(i % 5) - 2, TOP + Math.floor(i / 25), (Math.floor(i / 5) % 5) - 2], now: stone }) as never));
    expect(blocksOf(room.world).length).toBeLessThan(130);
    member.hear({ me: [NaN, 0, 0, 0, 0, 0] as never });
    member.hear({ me: 'here' as never, acts: 'all' as never });
  });
  it('only has room for so many', () => {
    const room = makeRoom();
    for (let i = 0; i < MOST_PLAYERS; i++) expect(room.join(`${i}`, () => {})).not.toBeNull();
    expect(room.join('one more', () => {})).toBeNull();
  });
});

describe('the front door', () => {
  const visit = (host: ReturnType<typeof createHost>) => {
    const heard: Record<string, unknown>[] = [];
    let closed = false;
    const visitor = host.visit((text) => heard.push(JSON.parse(text) as Record<string, unknown>), () => { closed = true; });
    return { visitor, heard, get closed() { return closed; } };
  };
  it('turns away other versions and anything that makes no sense, and lets the rest in', () => {
    const host = createHost(tuning, 1);
    const old = visit(host);
    old.visitor.heard(JSON.stringify({ ...helloFrom('Ben'), land: 1 }));
    expect(old.heard[0]!.no).toMatch(/different version/);
    expect(old.closed).toBe(true);
    for (const rubbish of ['', 'hello', 'null', '7', '[]', `"${'x'.repeat(20_000)}"`]) {
      const one = visit(host);
      one.visitor.heard(rubbish);
      expect(one.closed).toBe(true);
    }
    const sam = visit(host);
    sam.visitor.heard(JSON.stringify(helloFrom('  Sam\n ')));
    expect(sam.heard[0]).toMatchObject({ seed: 1, people: [] });
    expect(host.names).toEqual(['Sam']);
    sam.visitor.gone();
    sam.visitor.gone();
    expect(host.names).toEqual([]);
    host.stop();
  });
});
