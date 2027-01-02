import { BIOMES, type Biome, type BiomeName, gentleness, SEA, stripe } from './biomes';
import { BLOCK } from './blocks';
import { blockIndex, CHUNK, HALF, HEIGHT, type Land } from './generate';
import { MATERIAL, SOLID } from './materials';
import { hash, noise, ramp, randomFrom, rough } from './noise';
import { createPlaces, inChunk, type Places } from './places';
import { bedOf, growOn } from './seabed';
import { CAN_BE_SLIM, growTree, TREE_HEIGHT, TREE_REACH, type Tree, WOOD_REACH } from './trees';

/**
 * Add one whenever the same seed would give different land, trees included. A saved world only keeps what players
 * changed, so if the land moves underneath it, parts of a base can end up buried or floating. Saves remember this
 * number, so the game can warn about it. tests/save.test.ts fails if the land changes and this doesn't.
 */
export const LAND_VERSION = 5;
/** What each version changed, if it couldn't bury or strand anything players have built. People opening an older world are told. */
export const LAND_CHANGES: Readonly<Record<number, string>> = { 2: 'Plants, coral and rocks now grow under water.', 5: 'The sails of windmills now turn.' };

const [FROST, HIGH, HEART, WOOD, BAD, COAST] = ['frostlands', 'highlands', 'heartlands', 'forest', 'badlands', 'coast'] as const;
/**
 * The map is 10 by 10 regions, each about 500 blocks across. Each row lists its biomes, which are then shuffled along
 * it. North (-z) is cold. A bigger world should get more regions, not larger ones, so the land keeps changing.
 */
const ROWS: BiomeName[][] = [
  [FROST, FROST, FROST, FROST, FROST, FROST, FROST, FROST, HIGH, HIGH],
  [FROST, FROST, FROST, FROST, FROST, FROST, HIGH, HIGH, HIGH, WOOD],
  [FROST, FROST, HIGH, HIGH, HIGH, HIGH, WOOD, WOOD, HEART, HEART],
  [HIGH, HIGH, WOOD, WOOD, WOOD, HEART, HEART, HEART, HEART, HEART],
  [HIGH, WOOD, WOOD, WOOD, HEART, HEART, HEART, HEART, HEART, BAD],
  [HIGH, WOOD, WOOD, HEART, HEART, HEART, HEART, HEART, BAD, BAD],
  [WOOD, HEART, HEART, HEART, HEART, BAD, BAD, BAD, BAD, COAST],
  [HEART, HEART, BAD, BAD, BAD, BAD, BAD, COAST, COAST, COAST],
  [HEART, BAD, BAD, BAD, COAST, COAST, COAST, COAST, COAST, COAST],
  [BAD, COAST, COAST, COAST, COAST, COAST, COAST, COAST, COAST, COAST],
];
/** More of these mixes the biomes up more, and makes each world less of a surprise. */
const SHUFFLES = 12;
const REGIONS = ROWS.length;
const REGION = (HALF * 2) / REGIONS;
/** Players start here, just south of the middle of the map. Two Heartlands regions side by side. */
const START = { row: 5, columns: [4, 5] };
/** How far either side of a border the heights of two biomes blend. */
const BLEND = 90;
const PATCH = 5;
/** How many columns past its edges a chunk needs to know about. */
const EXTRA = 3;
/** Trees need room above them. Bare peaks can go higher. */
const TREE_LINE = HEIGHT - TREE_HEIGHT - 2;
const HIGHEST = HEIGHT - 6;

export interface Region { name: BiomeName; x: number; z: number }
export interface Column { height: number; biome: Biome }
export interface Place { x: number; y: number; z: number }

export interface WildLand extends Land {
  /** The middle of each of the 100 biome regions. */
  regions: Region[];
  column(x: number, z: number): Column;
  /** A level, open spot to start from, in this biome or near this place. */
  start(biome?: BiomeName): Place;
  /** The land as it would be with no places on it. */
  wild(x: number, z: number): Column;
  /** The landmarks. */
  places: Places;
}

/** The real world: six biomes with rivers and lakes, in the middle of a sea. The seed decides everything. */
export function wildLand(seed: number): WildLand {
  const regions = layOut(seed);

  /** The land before any places are put on it. */
  function wild(x: number, z: number): Column {
    // Wobble the borders, so regions don't have straight edges.
    const wx = x + noise(seed + 101, x, z, 330) * 210 + noise(seed + 103, x, z, 90) * 45;
    const wz = z + noise(seed + 107, x, z, 330) * 210 + noise(seed + 109, x, z, 90) * 45;
    const gx = Math.floor((wx + HALF) / REGION);
    const gz = Math.floor((wz + HALF) / REGION);

    let nearest = Infinity;
    const close: { biome: Biome; far: number; i: number }[] = [];
    for (let j = gz - 1; j <= gz + 1; j++) {
      for (let i = gx - 1; i <= gx + 1; i++) {
        if (i < 0 || j < 0 || i >= REGIONS || j >= REGIONS) continue;
        const region = regions[j * REGIONS + i]!;
        const far = Math.sqrt((region.x - wx) * (region.x - wx) + (region.z - wz) * (region.z - wz));
        nearest = Math.min(nearest, far);
        close.push({ biome: BIOMES[region.name], far, i: j * REGIONS + i });
      }
    }

    // Blend the heights, so a forest doesn't meet a mountain at a wall. What grows changes in patches instead, so
    // one biome thins out into the next.
    let total = 0;
    let weights = 0;
    let biome: Biome = BIOMES.coast;
    let best = Infinity;
    for (const { biome: here, far, i } of close) {
      if (far - nearest > BLEND) continue;
      const weight = (1 - (far - nearest) / BLEND) * (1 - (far - nearest) / BLEND);
      total += here.height(seed, x, z) * weight;
      weights += weight;
      const pull = far + noise(seed + 113 + i, x, z, 21) * 42 + noise(seed + 163 + i, x, z, 7) * 14;
      if (pull < best) [best, biome] = [pull, here];
    }
    let height = weights > 0 ? total / weights : SEA - 14;

    // Lakes, and rivers in wide valleys.
    const gentle = gentleness(seed, x, z);
    const lake = rough(seed + 127, x, z, 260, 2);
    height += (Math.min(height, 49.5) - height) * ramp(-0.27, -0.33, lake);
    height += (Math.min(height, 42) - height) * ramp(-0.34, -0.4, lake);
    const river = Math.abs(rough(seed + 131, x, z, 760, 2));
    height += (Math.min(height, 49 + (height - 49) * 0.3) - height) * ramp(0.1, 0.035, river);
    height += (Math.min(height, 44) - height) * ramp(0.024 + 0.008 * gentle, 0.014, river);

    // The coast: cliffs in some places, and long beaches in others. Islands lie off the south.
    // These are in blocks from the edge of the world, so they stay the same size however big it is.
    const toEdge = HALF - Math.max(Math.abs(x), Math.abs(z));
    const inland = toEdge - rough(seed + 137, x, z, 260) * 166;
    const shore = ramp(134, 122 - 109 * gentle, inland);
    const island = ramp(435, 333, HALF - z) * ramp(0.12, 0.14 + 0.14 * gentle, rough(seed + 139, x, z, 130, 2)) * 20;
    height += (34 + island - height) * shore;
    height += (32 - height) * ramp(45, 19, toEdge);

    return { height: Math.round(Math.min(HIGHEST, Math.max(8, height))), biome };
  }

  /** None until the start is known, because they keep clear of it. */
  let places: Places | null = null;
  function column(x: number, z: number): Column {
    const place = places?.at(x, z);
    if (!place) return wild(x, z);
    const { ground, reach: [x0, z0, x1] } = places!.made(place);
    return { height: ground[(z - z0) * (x1 - x0 + 1) + x - x0]!, biome: wild(x, z).biome };
  }
  /** What places say about a spot: 0 for nothing, 1 to keep trees off, and 2 to keep everything off. */
  function bareness(x: number, z: number): number {
    const place = places?.at(x, z);
    if (!place) return 0;
    const { bare, reach: [x0, z0, x1] } = places!.made(place);
    return bare[(z - z0) * (x1 - x0 + 1) + x - x0]!;
  }
  

  /** How much higher or lower the land is this far away, in the steepest direction. */
  const steepness = (x: number, z: number, height: number, away: number) => Math.max(
    Math.abs(column(x + away, z).height - height), Math.abs(column(x - away, z).height - height),
    Math.abs(column(x, z + away).height - height), Math.abs(column(x, z - away).height - height),
  );

  /** The top block. `steep` is for the next column, and `steep2` for the one after. */
  function topOf(biome: Biome, x: number, z: number, height: number, steep: number, steep2: number): number {
    if (height < SEA) return bedOf(seed, biome, x, z, SEA - height);
    if (biome === BIOMES.badlands) {
      // Green beside the water, and dry grass in hollows.
      if (height <= SEA + 2) return BLOCK.grass;
      return steep < 2 && noise(seed + 173, x, z, 26) > 0.24 ? BLOCK.dryGrass : stripe(seed, x, height - 1, z);
    }
    if (biome === BIOMES.coast && height <= SEA + 2 && steep < 2) return BLOCK.sand;
    if (steep >= 3) return biome.cliff;
    if (biome === BIOMES.highlands) {
      // Narrow ledges on a cliff stay bare, so a rock face isn't speckled with grass.
      if (steep2 >= 5) return BLOCK.rock;
      const cold = height + noise(seed + 179, x, z, 34) * 9;
      if (cold > 92) return BLOCK.snow;
      if (cold > 82 && steep >= 1) return BLOCK.rock;
    }
    if (biome === BIOMES.heartlands && noise(seed + 181, x, z, 15) > 0.5) return BLOCK.limestone;
    if (biome === BIOMES.forest && noise(seed + 191, x, z, 19) > 0.16) return BLOCK.moss;
    return biome.top;
  }

  /** Woods and clearings, in patches about 60 blocks across. */
  const isWooded = (biome: Biome, x: number, z: number) => noise(seed + 193, x, z, 62) < (biome.wooded - 0.5) * 1.1;

  interface Seedling extends Place { tree: Tree; seed: number }
  interface Planted extends Seedling { slim: boolean }
  const remembered = <T>(make: (px: number, pz: number) => T) => {
    const known = new Map<number, T>();
    const find = (px: number, pz: number): T => {
      const at = (px + 4096) * 8192 + pz + 4096;
      let found = known.get(at);
      if (found === undefined) {
        if (known.size > 20000) known.clear();
        known.set(at, (found = make(px, pz)));
      }
      return found;
    };
    return Object.assign(find, { forget: () => known.clear() });
  };
  const seedlingIn = remembered(seedling);
  /** The tree growing in a 5 by 5 patch of ground, if there is one. */
  const treeIn = remembered(plant);

  /** What would grow in a patch if it had all the room it wanted. */
  function seedling(px: number, pz: number): Seedling | null {
    const roll = hash(seed + 197, px, pz);
    const luck = (roll >>> 8) / 16777216;
    if (luck > 0.5) return null;
    const x = px * PATCH + 1 + (roll % 3);
    const z = pz * PATCH + 1 + ((roll >>> 4) % 3);
    const { height, biome } = column(x, z);
    if (height < SEA || height > TREE_LINE || bareness(x, z)) return null;
    const oasis = biome === BIOMES.badlands && height <= SEA + 2;
    const grove = oasis ? { tree: 'palm' as const, chance: 0.22 } : isWooded(biome, x, z) ? biome.woods : biome.open;
    if (luck >= grove.chance) return null;
    const steep = steepness(x, z, height, 1);
    const top = topOf(biome, x, z, height, steep, steepness(x, z, height, 2));
    if (steep > 2 || top === BLOCK.sand || top === BLOCK.rock || (top === biome.cliff && biome !== BIOMES.badlands)) return null;
    return { x, y: height, z, tree: grove.tree, seed: hash(seed + 199, px, pz) };
  }

  /** Trees compete for room, and the one with the lower number wins. The loser grows slim, or not at all. */
  function plant(px: number, pz: number): Planted | null {
    const me = seedlingIn(px, pz);
    if (!me) return null;
    let slim = false;
    const look = 4;
    for (let i = -look; i <= look; i++) {
      for (let j = -look; j <= look; j++) {
        const other = i || j ? seedlingIn(px + i, pz + j) : null;
        if (!other || other.seed > me.seed) continue;
        const apart = Math.abs(other.x - me.x) + Math.abs(other.z - me.z);
        if (apart < WOOD_REACH[other.tree] + 2) return null;
        if (apart < WOOD_REACH[other.tree] + WOOD_REACH[me.tree] + 2) slim = true;
      }
    }
    slim ||= meetsHillside(me);
    return slim && !CAN_BE_SLIM.has(me.tree) ? null : { ...me, slim };
  }

  /** True if the land rises enough nearby for a branch to grow into it, which would hold the tree up when it's cut. */
  function meetsHillside({ x, y, z, tree }: Seedling): boolean {
    const reach = WOOD_REACH[tree];
    for (let dx = -reach; dx <= reach; dx++) {
      const rest = reach + 1 - Math.abs(dx);
      for (let dz = -rest; dz <= rest; dz++) if (reach && column(x + dx, z + dz).height > y + 1) return true;
    }
    return false;
  }

  function chunk(cx: number, cz: number): Uint8Array {
    const cells = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    const left = cx * CHUNK;
    const back = cz * CHUNK;
    // Extra columns on each side, to know how steep the ground is, and what's on top next door.
    const wide = CHUNK + EXTRA * 2;
    const columns: Column[] = [];
    for (let z = -EXTRA; z < CHUNK + EXTRA; z++) for (let x = -EXTRA; x < CHUNK + EXTRA; x++) columns.push(column(left + x, back + z));
    const beside = (i: number, away: number) => [i - away, i + away, i - away * wide, i + away * wide];
    const steepest = (i: number, away: number) => Math.max(...beside(i, away).map((at) => Math.abs(columns[at]!.height - columns[i]!.height)));
    const topAt = (i: number) => {
      const { height, biome } = columns[i]!;
      const [x, z] = [(i % wide) - EXTRA, Math.floor(i / wide) - EXTRA];
      return topOf(biome, left + x, back + z, height, steepest(i, 1), steepest(i, 2));
    };

    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const i = (z + EXTRA) * wide + x + EXTRA;
        const { height, biome } = columns[i]!;
        let top = topAt(i);
        // A speck of grass or snow with rock nearly all round it is rock too, so mountainsides aren't spotty.
        if (biome === BIOMES.highlands && top !== BLOCK.rock && beside(i, 1).filter((at) => topAt(at) === BLOCK.rock).length >= 3) top = BLOCK.rock;
        fill(cells, x, z, left + x, back + z, height, biome, top);
        if (height < SEA) {
          for (let y = height; y < SEA; y++) cells[blockIndex(x, y, z)] = BLOCK.water;
          if (bareness(left + x, back + z) < 2) growOn(seed, biome, left + x, back + z, SEA - height, top).forEach((block, up) => { cells[blockIndex(x, height + up, z)] = block; });
          if (biome === BIOMES.frostlands) cells[blockIndex(x, SEA - 1, z)] = BLOCK.ice;
        } else {
          const plant = bareness(left + x, back + z) < 2 && plantOn(top, biome, left + x, back + z, height, beside(i, 1).map((at) => columns[at]!.height));
          if (plant) cells[blockIndex(x, height, z)] = plant;
        }
      }
    }

    // Trees next door can lean in, so look a little past the edges. It's always in the same order, so two chunks
    // that share a tree agree about it.
    const first = (edge: number) => Math.floor((edge - TREE_REACH) / PATCH);
    const last = (edge: number) => Math.floor((edge + CHUNK - 1 + TREE_REACH) / PATCH);
    for (let pz = first(back); pz <= last(back); pz++) {
      for (let px = first(left); px <= last(left); px++) {
        const tree = treeIn(px, pz);
        if (!tree) continue;
        for (const b of growTree(tree.tree, randomFrom(tree.seed), tree.slim)) {
          const x = tree.x + b.x - left;
          const z = tree.z + b.z - back;
          if (x < 0 || x >= CHUNK || z < 0 || z >= CHUNK) continue;
          const at = blockIndex(x, tree.y + b.y, z);
          const there = MATERIAL[cells[at]!]?.kind;
          // Wood pushes leaves aside. Leaves only fill gaps.
          const room = there === undefined || there === 'plant' || there === 'water';
          const isLog = MATERIAL[b.block]!.kind === 'log';
          if (room || (there === 'leaves' && isLog)) cells[at] = b.block;
          // A wide trunk on a slope reaches down to the ground all the way round.
          for (let y = tree.y - 1; isLog && b.y === 0 && y >= 0 && !SOLID[cells[blockIndex(x, y, z)]!]; y--) cells[blockIndex(x, y, z)] = b.block;
        }
      }
    }
    // Places go over the top of everything natural.
    for (const place of places?.inChunk(cx, cz) ?? []) {
      const own = inChunk(places!.made(place), cx, cz);
      own?.at.forEach((at, i) => { cells[at] = own.block[i]!; });
    }
    return cells;
  }

  /** The shapes of the blocks in a chunk. Only places have any. */
  function forms(cx: number, cz: number): Uint8Array | undefined {
    let found: Uint8Array | undefined;
    for (const place of places?.inChunk(cx, cz) ?? []) {
      const own = inChunk(places!.made(place), cx, cz);
      if (!own?.form.some(Boolean)) continue;
      const all = (found ??= new Uint8Array(CHUNK * CHUNK * HEIGHT));
      own.at.forEach((at, i) => { all[at] = own.form[i]!; });
    }
    return found;
  }

  /** One column of ground, from the bottom of the world up to the top block. */
  function fill(cells: Uint8Array, x: number, z: number, wx: number, wz: number, height: number, biome: Biome, top: number): void {
    let y = height - 1;
    cells[blockIndex(x, y--, z)] = top;
    if (biome === BIOMES.badlands) {
      for (; y >= 0; y--) cells[blockIndex(x, y, z)] = y > height - 30 ? stripe(seed, wx, y, wz) : BLOCK.rock;
      return;
    }
    // Bare rock on top has no soil under it.
    const bare = top === biome.cliff;
    for (const [block, thick] of biome.layers) {
      if (bare && block === BLOCK.dirt) continue;
      for (let i = 0; i < thick && y >= 0; i++) cells[blockIndex(x, y--, z)] = block;
    }
  }

  function plantOn(top: number, biome: Biome, x: number, z: number, height: number, around: readonly number[]): number {
    let roll = hash(seed + 223, x, z) / 4294967296;
    if (height === SEA && around.some((h) => h < SEA) && biome !== BIOMES.frostlands && biome !== BIOMES.coast) {
      return roll < 0.4 ? BLOCK.reeds : 0;
    }
    const soil = top === biome.top || top === BLOCK.moss || top === BLOCK.dryGrass || (top === BLOCK.grass && biome === BIOMES.badlands);
    if (!soil) return 0;
    // Plants come in drifts, with bare ground between them.
    roll /= 0.35 + ramp(-0.25, 0.3, noise(seed + 227, x, z, 24)) * 1.5;
    for (const [plant, chance] of biome.plants) {
      if (roll < chance) return plant;
      roll -= chance;
    }
    return 0;
  }

  /** Level ground with no trees, and a clear strip to the north to take the first steps on. */
  function isOpen(x: number, z: number, y: number): boolean {
    if (places?.at(x, z)) return false;
    for (let dz = -10; dz <= 3; dz++) for (let dx = -2; dx <= 2; dx++) if (column(x + dx, z + dz).height !== y) return false;
    const near = TREE_REACH + 1;
    for (let px = Math.floor((x - near) / PATCH); px <= Math.floor((x + near) / PATCH); px++) {
      for (let pz = Math.floor((z - 10 - near) / PATCH); pz <= Math.floor((z + near) / PATCH); pz++) if (treeIn(px, pz)) return false;
    }
    return true;
  }

  function start(name: BiomeName = 'heartlands'): Place {
    const own = regions.filter((r) => r.name === name);
    const from = name === 'heartlands'
      ? [START.columns.map((i) => regions[START.row * REGIONS + i]!).reduce((a, b) => ({ name, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }))]
      : own.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    let spare: Place | null = null;
    for (const { x: cx, z: cz } of from) {
      // Search outwards in a widening square. Somewhere with a view of water is best.
      for (let ring = 0; ring <= 34; ring++) {
        for (let i = 0; i < Math.max(1, ring * 8); i++) {
          const side = Math.floor(i / Math.max(1, ring * 2));
          const along = i - side * ring * 2 - ring;
          const [dx, dz] = ([[along, -ring], [ring, along], [-along, ring], [-ring, -along]] as const)[side]!;
          const x = Math.round(cx) + dx * 4;
          const z = Math.round(cz) + dz * 4;
          const { height: y, biome } = column(x, z);
          if (y <= SEA || y > TREE_LINE || biome !== BIOMES[name] || !isOpen(x, z, y)) continue;
          const place = { x: x + 0.5, y, z: z + 0.5 };
          spare ??= place;
          const water = [[0, -30], [-22, -24], [22, -24], [0, -44]].some(([ox, oz]) => column(x + ox!, z + oz!).height < SEA);
          if (water) return place;
        }
      }
    }
    return spare ?? { x: 0.5, y: Math.max(SEA, column(0, 0).height), z: 0.5 };
  }

  const home = start();
  // Trees were worked out as if there were no places.
  seedlingIn.forget();
  treeIn.forget();
  places = createPlaces(seed, wild, home);
  return { regions, column, wild, chunk, forms, start: (name) => (name ? start(name) : { ...home }), places };
}

function layOut(seed: number): Region[] {
  const random = randomFrom(seed + 229);
  const shuffled = (row: BiomeName[]) => {
    const out = [...row];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  const names: BiomeName[] = [];
  for (const row of ROWS) {
    // The best of a few shuffles: the one that puts the fewest regions next to their own kind.
    const above = names.slice(-REGIONS);
    const clumps = (out: BiomeName[]) => out.filter((name, i) => name === out[i - 1]).length + out.filter((name, i) => name === above[i]).length;
    names.push(...Array.from({ length: SHUFFLES }, () => shuffled(row)).reduce((best, next) => (clumps(next) < clumps(best) ? next : best)));
  }
  // Move two Heartlands into the starting regions.
  const first = START.row * REGIONS;
  for (const column of START.columns) {
    if (names[first + column] === 'heartlands') continue;
    for (let i = 0; i < REGIONS; i++) {
      if (START.columns.includes(i) || names[first + i] !== 'heartlands') continue;
      [names[first + i], names[first + column]] = [names[first + column]!, 'heartlands'];
      break;
    }
  }
  return names.map((name, i) => ({
    name,
    x: -HALF + ((i % REGIONS) + 0.5 + (random() - 0.5) * 0.44) * REGION,
    z: -HALF + (Math.floor(i / REGIONS) + 0.5 + (random() - 0.5) * 0.44) * REGION,
  }));
}
