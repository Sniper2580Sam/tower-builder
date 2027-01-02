import { beforeAll, describe, expect, it } from 'vitest';
import { lampsAt, turnSails } from '../src/render/landmarks';
import { type Signs, signsIn } from '../src/render/signs';
import { BLOCK } from '../src/world/blocks';
import { findFalling } from '../src/world/collapse';
import { CHUNK, HALF } from '../src/world/generate';
import { type WildLand, wildLand } from '../src/world/land';
import type { Place } from '../src/world/places';
import { World } from '../src/world/world';

let land: WildLand;
let world: World;
let all: Place[];
beforeAll(() => {
  land = wildLand(1);
  world = new World(land);
  all = land.places.near(0, 0, HALF);
});
const some = (kind: string, count = 3) => all.filter((place) => place.kind === kind).slice(0, count);
/** Everything in the chunks a place covers. */
function signsOf({ reach: [x0, z0, x1, z1] }: Place, from = world): Signs {
  const found = { fires: [], mills: [], lamps: [] } as { [K in keyof Signs]: Signs[K][number][] };
  for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) {
    const signs = signsIn(from, cx, cz);
    found.fires.push(...signs.fires as never[]);
    found.mills.push(...signs.mills as never[]);
    found.lamps.push(...signs.lamps as never[]);
  }
  return found;
}

describe('what can be seen from far off', () => {
  it('has smoke over every camp fire, starting just above the flames', () => {
    for (const camp of some('campsite')) {
      const { fires } = signsOf(camp);
      expect(fires.length).toBeGreaterThan(0);
      for (const { x, y, z } of fires) expect(world.get(Math.floor(x), y - 1, Math.floor(z))).toBe(BLOCK.embers);
    }
  });
  it("has smoke from the top of a house's chimney, out in the open, and not from its roof", () => {
    for (const mill of some('windmill')) {
      const { fires } = signsOf(mill);
      expect(fires).toHaveLength(1);
      const [x, y, z] = [Math.floor(fires[0]!.x), fires[0]!.y, Math.floor(fires[0]!.z)];
      for (let up = y; up < y + 20; up++) expect(world.isSolid(x, up, z)).toBe(false);
      // Three blocks away, everything is lower than the chimney.
      for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) expect(world.isSolid(x + dx, y - 1, z + dz)).toBe(false);
    }
  });
  it('finds one set of sails for each windmill, with nothing in their way', () => {
    for (const place of some('windmill')) {
      const { mills } = signsOf(place);
      expect(mills).toHaveLength(1);
      const { x, y, z, along } = mills[0]!;
      for (let a = -9; a <= 9; a++) for (let b = -9; b <= 9; b++) {
        if (Math.hypot(a, b) > 9.4 || (!a && !b)) continue;
        const [bx, by, bz] = [Math.floor(x) + (along ? 0 : a), Math.floor(y) + b, Math.floor(z) + (along ? a : 0)];
        expect(world.isSolid(bx, by, bz), `${place.x} ${place.z}: ${a} across, ${b} up`).toBe(false);
      }
    }
  });
  it('leaves a windmill standing without its sails as blocks', () => {
    for (const { reach: [x0, z0, x1, z1] } of some('windmill', 2)) {
      const cells = [];
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = 1; y < 127; y++) if (world.isSolid(x, y, z)) cells.push({ x, y, z });
      expect(findFalling(world, cells)).toEqual([]);
    }
  });
  it('finds the lamp of every lighthouse and signal beacon, and no others', () => {
    for (const kind of ['lighthouse', 'beacon'] as const) for (const place of some(kind)) {
      const { lamps } = signsOf(place);
      expect(lamps.map((lamp) => lamp.kind), `${kind} at ${place.x} ${place.z}`).toEqual([kind]);
      if (kind === 'beacon') expect(signsOf(place).fires.filter(({ big }) => big)).toHaveLength(1);
    }
    for (const kind of ['campsite', 'graveyard', 'church', 'tradingPost', 'windmill', 'lodge', 'archway', 'treehouse', 'ruin']) for (const place of some(kind, 2)) expect(signsOf(place).lamps, kind).toEqual([]);
  });
  it('stops when someone breaks the fire, the axle or the lamp', () => {
    const own = new World(land);
    for (const [kind, blocks] of [['campsite', [BLOCK.embers]], ['windmill', [BLOCK.embers, BLOCK.brass]], ['lighthouse', [BLOCK.embers, BLOCK.brass]]] as const) {
      const [place] = some(kind, 1);
      const [x0, z0, x1, z1] = place!.reach;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = 1; y < 127; y++) if (blocks.some((block) => own.get(x, y, z) === block)) own.set(x, y, z, BLOCK.air);
      expect(signsOf(place!, own)).toEqual({ fires: [], mills: [], lamps: [] });
    }
  });
  it('has nothing in most of the land, quickly', () => {
    const [cx, cz] = [Math.floor(land.start().x / CHUNK), Math.floor(land.start().z / CHUNK)];
    expect(signsIn(world, cx, cz).lamps).toEqual([]);
  });
});

describe('slow enough not to flicker', () => {
  it('passes a sail across the sun less than twice a second, even in a storm', () => {
    let turned = 0;
    let passes = 0;
    for (let i = 0; i < 600; i++) { const next = turnSails(turned, 1 / 60, 5); if (Math.floor(next / (Math.PI / 2)) !== Math.floor(turned / (Math.PI / 2))) passes++; turned = next; }
    expect(passes / 10).toBeLessThan(0.5);
    expect(passes).toBeGreaterThan(0);
  });
  it('lights the lamps at night and not by day', () => {
    expect(lampsAt(1)).toBe(0);
    expect(lampsAt(0.33)).toBe(1);
  });
});
