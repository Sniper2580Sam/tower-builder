import { beforeAll, describe, expect, it } from 'vitest';
import { restoreInto } from '../src/core/saver';
import { fromFile, newWorld, packChunk, toFile } from '../src/core/save';
import tuning from '../src/data/tuning.json';
import { createDummies } from '../src/players/dummies';
import { createDangers, createLife } from '../src/players/health';
import { createPlayer, hitsBlock } from '../src/players/player';
import { BIOMES, type Biome, SEA } from '../src/world/biomes';
import { BLOCK } from '../src/world/blocks';
import { findFalling } from '../src/world/collapse';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HALF, HEIGHT } from '../src/world/generate';
import { stored } from '../src/world/kit/convert';
import { landmark, LANDMARKS } from '../src/world/kit/landmarks';
import { POST } from '../src/world/kit/ruin';
import { type WildLand, wildLand } from '../src/world/land';
import { makePlace, type Place } from '../src/world/places';
import { formOf, SHAPE } from '../src/world/shapes';
import { World } from '../src/world/world';

const turned = (x: number, z: number, way: number): [number, number] => (way === 1 ? [z, -x] : way === 2 ? [-x, -z] : way === 3 ? [-z, x] : [x, z]);
const KINDS = Object.keys(LANDMARKS);
let land: WildLand;
let all: Place[];
/** The first place of each kind. */
let one: Place[];
beforeAll(() => {
  land = wildLand(1);
  all = land.places.near(0, 0, HALF).filter(({ kind }) => kind !== 'ruin');
  one = KINDS.map((kind) => all.find((place) => place.kind === kind)!);
});

describe('where landmarks stand', () => {
  it('has every kind, well spread over the world', () => {
    const counts = KINDS.map((kind) => all.filter((place) => place.kind === kind).length);
    expect(Math.min(...counts), KINDS.join()).toBeGreaterThan(2);
    expect(all.length).toBeGreaterThan(200);
    expect(new Set(all.map(({ x, z }) => `${Math.floor(x / 256)},${Math.floor(z / 256)}`)).size).toBe(all.length);
  });
  it('keeps clear of each other, the edge of the world and where players start', () => {
    const { x: sx, z: sz } = land.start();
    for (const { kind, x, z, reach } of all) {
      expect(Math.hypot(x - sx, z - sz), kind).toBeGreaterThanOrEqual(90);
      expect(Math.max(...reach.map(Math.abs))).toBeLessThan(HALF);
      const [square, other] = [[reach[0], reach[1]], [reach[2], reach[3]]].map(([a, b]) => `${Math.floor(a! / 256)},${Math.floor(b! / 256)}`);
      expect(square).toBe(other);
    }
  });
  it('puts the ones that belong to a biome in it, on dry land, and lighthouses on the shore', () => {
    for (const { kind, x, z, biome } of all) {
      const { home } = LANDMARKS[kind]!;
      if (home) expect(biome, kind).toBe(home);
      const real: Biome = land.wild(x, z).biome;
      expect(BIOMES[biome]).toBe(real);
      if (kind !== 'lighthouse') expect(land.wild(x, z).height, kind).toBeGreaterThan(SEA);
    }
  });
  it('makes the same world from the same seed, in any order, and another from another', () => {
    const again = wildLand(1);
    const place = one[3]!;
    const [cx, cz] = [place.x >> 4, place.z >> 4];
    const chunks = [[cx, cz], [cx + 1, cz], [cx, cz - 1], [cx - 2, cz + 1]] as const;
    const first = chunks.map(([x, z]) => [land.chunk(x, z), land.forms?.(x, z)]);
    const second = [...chunks].reverse().map(([x, z]) => [again.chunk(x, z), again.forms?.(x, z)]).reverse();
    expect(second).toEqual(first);
    expect(wildLand(2).places.near(0, 0, 600)).not.toEqual(land.places.near(0, 0, 600));
  });
  it('comes out the same when it was made in the background', () => {
    const place = one[1]!;
    const sent = structuredClone(makePlace(structuredClone(place), wildLand(1).wild));
    expect(sent).toEqual(land.places.made(place));
  });
});

describe('the ruined tower at the start', () => {
  it('is there even when the start is surrounded by water, and never far above or below it', () => {
    // 1171, 1175, 1444 and 1499 start beside a lot of water, and 19, 1075 and 1138 on steep hills.
    for (const seed of [1171, 1175, 1444, 1499, 19, 1075, 1138]) {
      const own = wildLand(seed);
      const [start, ruin] = [own.start(), own.places.ruin!];
      expect(ruin, `seed ${seed}`).toBeTruthy();
      expect(ruin.base, `seed ${seed}`).toBeGreaterThan(SEA);
      expect(Math.abs(ruin.base - start.y), `seed ${seed}`).toBeLessThan(10);
    }
  });
  it('keeps practice dummies out', () => {
    for (const seed of [32, 1028, 1114, 1229, 1360]) {
      const own = wildLand(seed);
      const { foes } = createDummies(new World(own), own.start(), tuning, own.places.byRuin);
      expect(foes.length).toBeGreaterThan(1);
      for (const { x, z } of foes) expect(own.places.byRuin(Math.floor(x), Math.floor(z)), `seed ${seed}`).toBe(false);
    }
  });
  const seeds = [1, 2, 3, 4, 5, 6, 7, 42, 99, 1234];
  it('is in every world, close to where players start, without changing the ground they start on', () => {
    for (const seed of seeds) {
      const own = wildLand(seed);
      const [start, ruin] = [own.start(), own.places.ruin!];
      expect(ruin, `seed ${seed}`).toBeTruthy();
      expect(Math.hypot(ruin.x - start.x, ruin.z - start.z)).toBeLessThan(36);
      const [x, z] = [Math.floor(start.x), Math.floor(start.z)];
      expect(own.places.at(x, z)).toBeNull();
      expect(own.column(x, z).height).toBe(start.y);
      expect(own.start()).toEqual(start);
      // Players start with it in view.
      const turn = Math.atan2(start.x - ruin.x - 0.5, start.z - ruin.z - 0.5) - own.places.first(start);
      expect(Math.abs(turn), `seed ${seed}`).toBeLessThan(0.35);
      for (const other of own.places.near(ruin.x, ruin.z, 60)) if (other !== ruin) expect(other.reach[0] > ruin.reach[2] || other.reach[2] < ruin.reach[0] || other.reach[1] > ruin.reach[3] || other.reach[3] < ruin.reach[1]).toBe(true);
    }
  });
  it('has a floor that stands on its post and nothing else', () => {
    for (const seed of seeds.slice(0, 5)) {
      const own = wildLand(seed);
      const ruin = own.places.ruin!;
      for (const [, up] of POST) {
        const world = new World(own);
        const spot = [ruin.x, ruin.base + up, ruin.z] as const;
        expect(world.get(...spot)).not.toBe(BLOCK.air);
        expect(findFalling(world, [{ x: spot[0], y: spot[1], z: spot[2] }])).toEqual([]);
        world.set(...spot, BLOCK.air);
        const fell = findFalling(world, [{ x: spot[0], y: spot[1], z: spot[2] }]);
        const floor = fell.filter(({ y }) => y === ruin.base + 4);
        expect(floor.length, `seed ${seed}`).toBeGreaterThan(30);
        // The walls stay.
        expect(Math.max(...fell.map(({ x, z }) => Math.max(Math.abs(x - ruin.x), Math.abs(z - ruin.z))))).toBeLessThan(4);
      }
    }
  });
});

it('never kills someone at full health when its floor comes down on them', () => {
  const ruin = land.places.ruin!;
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    // That's where the post is.
    if (!dx && !dz) continue;
    const world = new World(land);
    const collapses = createCollapses(world, tuning);
    const dangers = createDangers(tuning);
    const body = { x: ruin.x + dx + 0.5, y: ruin.base, z: ruin.z + dz + 0.5, wide: tuning.playerWidth, tall: tuning.playerHeight, health: createLife(tuning).health };
    world.set(ruin.x, ruin.base + 1, ruin.z, BLOCK.air);
    collapses.changed([{ x: ruin.x, y: ruin.base + 1, z: ruin.z }]);
    for (let i = 0; i < 150; i++) { collapses.step(1 / 60); dangers(body, collapses.pieces, [], 1 / 60); }
    expect(body.health.now, `${dx}, ${dz}`).toBeGreaterThan(0);
  }
});

describe('landmarks in the world', () => {
  it('stands by the game\'s own rule, every kind, until someone digs it away', () => {
    for (const place of one) {
      const world = new World(land);
      const made = land.places.made(place);
      const cells: { x: number; y: number; z: number }[] = [];
      for (const [key, { at, block }] of made.chunks) {
        const [cx, cz] = [Math.floor(key / 8192) - 4096, (key % 8192) - 4096];
        at.forEach((index, i) => { if (block[i]) cells.push({ x: cx * 16 + (index & 15), y: index >> 8, z: cz * 16 + ((index >> 4) & 15) }); });
      }
      expect(cells.length, place.kind).toBeGreaterThan(200);
      expect(findFalling(world, cells).length, place.kind).toBe(0);
    }
  });
  it('can be walked into, apart from what\'s up a ladder', () => {
    const shut: string[] = [];
    for (const { kind, seed, biome, x: px, z: pz, base, way } of one) {
      const world = new World(land);
      const { road, rooms } = landmark(kind, seed, biome, (x, z) => { const [dx, dz] = turned(x, z, way); return land.wild(px + dx, pz + dz).height - base; });
      const body = createPlayer({ x: 0, y: 0, z: 0 });
      const hit = (x: number, y: number, z: number) => hitsBlock({ ...body, x: x + 0.5, y, z: z + 0.5 }, world.isSolid, tuning, world.boxes);
      const fits = (x: number, y: number, z: number) => !hit(x, y + 0.001, z) && hit(x, y - 0.3, z);
      const [rx, rz] = turned(road[0], road[2], way);
      let y = base + road[1];
      while (!fits(px + rx, y, pz + rz) && y < base + road[1] + 5) y += 0.5;
      const queue: [number, number, number][] = [[px + rx, y, pz + rz]];
      const seen = new Set([queue[0]!.join()]);
      for (const [x, at, z] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (let up = 1; up >= -3; up -= 0.5) {
        const next: [number, number, number] = [x + dx, at + up, z + dz];
        if (seen.has(next.join()) || Math.abs(next[0] - px) > 40 || Math.abs(next[2] - pz) > 40 || !fits(...next) || (up > 0 && hit(x, at + up, z))) continue;
        seen.add(next.join());
        queue.push(next);
      }
      // Furniture can be in the way of the exact spot, so close by will do.
      const near = ([x, up, z]: readonly [number, number, number]) => {
        const [dx, dz] = turned(x, z, way);
        for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) for (let h = -1; h <= 1.5; h += 0.5) if (seen.has(`${px + dx + i},${base + up + h},${pz + dz + k}`)) return true;
        return false;
      };
      shut.push(...rooms.filter(({ at }) => !near(at)).map(({ name }) => `${kind}: ${name}`));
    }
    expect(shut.filter((room) => !['lodge: loft', 'treehouse: treehouse', 'treehouse: lookout'].includes(room))).toEqual([]);
  });
  it('keeps its shapes when it\'s changed, saved and opened again', () => {
    const place = one.find(({ kind }) => kind === 'church')!;
    const world = new World(wildLand(1));
    const made = land.places.made(place);
    const [key, { at, form }] = [...made.chunks].find(([, own]) => own.form.some(Boolean))!;
    const [cx, cz] = [Math.floor(key / 8192) - 4096, (key % 8192) - 4096];
    const shaped = form.findIndex(Boolean);
    const spot = (index: number) => [cx * 16 + (index & 15), index >> 8, cz * 16 + ((index >> 4) & 15)] as const;
    const [gone, kept] = [spot(at[shaped]!), spot(at[form.findIndex((f, i) => f > 0 && i > shaped)]!)];
    world.set(...gone, BLOCK.air);
    const save = { ...newWorld(1), chunks: new Map(world.takeEdits().map(({ cx, cz, changes }) => [`${cx},${cz}`, packChunk(changes)])) };
    const back = new World(wildLand(1));
    restoreInto(back, fromFile(toFile(save)));
    expect([back.get(...gone), back.form(...gone)]).toEqual([BLOCK.air, 0]);
    expect([back.get(...kept), back.form(...kept)]).toEqual([world.get(...kept), world.form(...kept)]);
    expect(back.form(...kept)).toBeGreaterThan(0);
  });
  it('has a game block for everything in the designs', () => {
    for (const place of one) {
      const { build } = landmark(place.kind, place.seed, place.biome);
      for (const kind of build.cells.values()) if (kind.block !== 'air') expect(() => stored(kind, 0), `${kind.block} ${kind.shape}`).not.toThrow();
    }
  });
});

describe('fittings', () => {
  const { air, rock, stone } = BLOCK;
  const flat = () => new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, CHUNK * CHUNK * 10), start: () => ({ x: 0, y: 10, z: 0 }) });
  const lantern = formOf(SHAPE.lantern);
  it('hang from a roof, and fall when it goes', () => {
    const world = flat();
    for (let y = 10; y < 14; y++) world.set(0, y, 0, stone);
    world.set(1, 13, 0, stone);
    world.set(1, 12, 0, BLOCK.lantern, formOf(SHAPE.lantern, 0, true));
    expect(findFalling(world, [{ x: 1, y: 12, z: 0 }, { x: 1, y: 13, z: 0 }])).toEqual([]);
    world.set(1, 13, 0, air);
    world.set(0, 12, 0, air);
    world.set(0, 13, 0, air);
    expect(findFalling(world, [{ x: 1, y: 13, z: 0 }]).map(({ y }) => y)).toEqual([12]);
  });
  it('can\'t hold up anything but each other', () => {
    const world = flat();
    world.set(0, 10, 0, BLOCK.lantern, lantern);
    world.set(0, 11, 0, BLOCK.lantern, lantern);
    world.set(0, 12, 0, stone);
    expect(findFalling(world, [{ x: 0, y: 10, z: 0 }, { x: 0, y: 11, z: 0 }, { x: 0, y: 12, z: 0 }]).map(({ y }) => y)).toEqual([12]);
  });
});
