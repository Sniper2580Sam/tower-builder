import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { landNews } from '../src/core/worlds';
import { createPlayer, movePlayer, STILL } from '../src/players/player';
import { BIOME_NAMES, type BiomeName, BIOMES, SEA } from '../src/world/biomes';
import { BLOCK } from '../src/world/blocks';
import { blockIndex, CHUNK, HEIGHT } from '../src/world/generate';
import { landAt, whyNot } from '../src/world/heartstone';
import { LAND_CHANGES, LAND_VERSION, wildLand } from '../src/world/land';
import { createLight } from '../src/world/light';
import { isPlant, SOLID, WET } from '../src/world/materials';
import { findWays } from '../src/world/ways';
import { World } from '../src/world/world';

const { air, water, ice, grass, rock, sand, kelp, kelpTop, seaGrass, redWeed, pinkCoral, purpleCoral, yellowCoral, coralRock, shells } = BLOCK;
const CORAL = [pinkCoral, purpleCoral, yellowCoral, coralRock] as number[];

/** Chunks with deep water in the middle, in one biome. */
function wetChunks(seed: number, name: BiomeName, many: number) {
  const land = wildLand(seed);
  const found: Uint8Array[] = [];
  for (let i = 0; i < 40_000 && found.length < many; i++) {
    const [cx, cz] = [((i * 37) % 300) - 150, ((i * 101) % 300) - 150];
    const { height, biome } = land.column(cx * CHUNK + 8, cz * CHUNK + 8);
    if (height <= SEA - 4 && biome === BIOMES[name]) found.push(land.chunk(cx, cz));
  }
  return found;
}
const kindsIn = (chunks: Uint8Array[]) => new Set(chunks.flatMap((cells) => [...new Set(cells)]));

describe('what grows under water', () => {
  it.each(BIOME_NAMES)('leaves no air, and keeps the surface clear, in the %s', (name) => {
    const chunks = wetChunks(5, name, 12);
    expect(chunks).toHaveLength(12);
    for (const cells of chunks) for (let x = 0; x < CHUNK; x++) for (let z = 0; z < CHUNK; z++) {
      const at = (y: number) => cells[blockIndex(x, y, z)]!;
      if (!WET[at(SEA - 1)] && at(SEA - 1) !== ice) continue;
      expect([water, ice]).toContain(at(SEA - 1));
      for (let y = SEA - 1; !SOLID[at(y)] || at(y) === ice; y--) {
        expect(at(y)).not.toBe(air);
        // Everything stands on the bed, or on more of the same kelp.
        if (isPlant(at(y))) expect(SOLID[at(y - 1)] === 1 || at(y - 1) === kelp).toBe(true);
      }
    }
  });
  it('is different in warm, cool and cold water', () => {
    const [warm, cool, cold] = [kindsIn(wetChunks(5, 'coast', 40)), kindsIn(wetChunks(5, 'forest', 40)), kindsIn(wetChunks(5, 'frostlands', 40))];
    for (const block of [...CORAL, seaGrass, shells]) expect(warm).toContain(block);
    for (const block of [kelp, kelpTop, redWeed]) expect(warm).not.toContain(block);
    for (const block of [kelp, kelpTop, seaGrass, redWeed, shells, sand]) expect(cool).toContain(block);
    expect(cold).toContain(redWeed);
    expect(cold).not.toContain(seaGrass);
    for (const kinds of [cool, cold]) for (const block of CORAL) expect(kinds).not.toContain(block);
  });
});

describe('plants with water round them', () => {
  /** Ten blocks of water, from y 20 to 29, over flat rock. */
  const pool = () => {
    const world = new World({
      chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, CHUNK * CHUNK * 19).fill(grass, CHUNK * CHUNK * 19, CHUNK * CHUNK * 20).fill(water, CHUNK * CHUNK * 20, CHUNK * CHUNK * 30),
      start: () => ({ x: 0, y: 30, z: 0 }),
    });
    for (let y = 20; y < 25; y++) world.set(4, y, 4, y === 24 ? kelpTop : kelp);
    return world;
  };
  const strand = (world: World) => Array.from({ length: 6 }, (_, i) => world.get(4, 20 + i, 4));
  it('leave water behind when they go, and take whatever grew on them', () => {
    const cut = pool();
    cut.set(4, 22, 4, air);
    expect(strand(cut)).toEqual([kelp, kelp, water, water, water, water]);
    const dug = pool();
    dug.set(4, 19, 4, air);
    expect(strand(dug)).toEqual([water, water, water, water, water, water]);
    // Water itself can still be cleared.
    dug.set(4, 20, 4, air);
    expect(dug.get(4, 20, 4)).toBe(air);
  });
  it('can be swum through like plain water', () => {
    const swim = (x: number) => {
      const world = pool();
      let player = createPlayer({ x, y: 21, z: 4.5 });
      for (let i = 0; i < 90; i++) player = movePlayer(player, { ...STILL, jump: i > 30 }, world.isSolid, tuning, 1 / 60, world.isWater, world.boxes);
      return player.y;
    };
    expect(swim(4.5)).toBe(swim(9.5));
  });
  it('are swum through by raiders just like water', () => {
    const away = (plants: boolean) => {
      const world = new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(rock, 0, CHUNK * CHUNK * 20), start: () => ({ x: 0, y: 20, z: 0 }) });
      for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) for (let y = 14; y < 20; y++) if (Math.max(Math.abs(x), Math.abs(z)) >= 5 && Math.max(Math.abs(x), Math.abs(z)) <= 9) world.set(x, y, z, plants && y < 19 ? kelp : water);
      const ways = findWays(world, { x: 0, y: 20, z: 0 }, 16, tuning, () => 0);
      while (!ways.work(1000));
      return ways.next(12, 20, 0)?.left;
    };
    expect(away(true)).toBe(away(false));
    expect(away(true)).toBeGreaterThan(0);
  });
  it('dim the light as much as water does', () => {
    const light = createLight(pool());
    const cells = light.chunk(0, 0);
    for (let y = 20; y < 25; y++) expect(cells[blockIndex(4, y, 4)]).toBe(cells[blockIndex(10, y, 10)]);
  });
  it("count as water for the Heartstone, so it can't go among them", () => {
    const world = pool();
    expect(landAt(world, 4, 4)).toBeNull();
    expect(whyNot(world, { x: 4, y: 20, z: 4 }, tuning.heartRoom, tuning.heartGround)).toBe('water');
  });
});

describe('telling people what an update changed', () => {
  it('only worries them if something they built could have moved', () => {
    expect(landNews(LAND_VERSION)).toBeNull();
    expect(landNews(1, 2)).toContain(LAND_CHANGES[2]);
    expect(landNews(1, 2)).toContain("hasn't moved");
    expect(landNews(4, 5)).toContain("hasn't moved");
    // Landmarks came in version 3 and the ruined tower in 4, and they shape the land.
    for (const unknown of [0, 1, 2, 3, LAND_VERSION + 1]) expect(landNews(unknown)).toContain('buried or floating');
  });
});
