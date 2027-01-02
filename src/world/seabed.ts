import { type Biome, BIOMES } from './biomes';
import { BLOCK } from './blocks';
import { hash, noise, ramp } from './noise';

// What lies and grows at the bottom of lakes, rivers and the sea. It all comes from the seed, one column at a time.
// - Warm water, in the Southern Coast and the Badlands, has coral reefs, meadows of sea grass and plenty of shells.
// - Cooler water has forests of kelp, sea grass and boulders.
// - The Frostlands are bare and rocky, with a little red weed and short kelp under the ice.

/** Plants need at least this much water over the bed, so none of them stick out of it. */
const ROOM = 2;
const chanceAt = (seed: number, x: number, z: number) => hash(seed, x, z) / 4294967296;
const isWarm = (biome: Biome) => biome === BIOMES.coast || biome === BIOMES.badlands;
const isCold = (biome: Biome) => biome === BIOMES.frostlands;

/** The stone boulders are made of, and the bare bed in deep water. */
const stoneOf = (biome: Biome): number => (biome === BIOMES.heartlands ? BLOCK.rock : biome.cliff);

/** The top block of the bed: sand and mud near the shore, and patches of sand among bare stone further down. */
export function bedOf(seed: number, biome: Biome, x: number, z: number, depth: number): number {
  // Kelp holds on to rock. Against pale sand it would also make the whole view flicker when you turn: see "No strobing" in DESIGN.md.
  if (!isWarm(biome) && depth > 3 && forestAt(seed, x, z) > -0.02) return stoneOf(biome);
  const muddy = biome === BIOMES.forest || biome === BIOMES.heartlands;
  if (depth < 3) return muddy ? BLOCK.dirt : BLOCK.sand;
  const patch = noise(seed + 307, x, z, 19) + noise(seed + 311, x, z, 6) * 0.3;
  // Deeper water has less sand.
  if (patch > (isWarm(biome) ? -0.28 : 0.02) + ramp(7, 15, depth) * 0.16) return BLOCK.sand;
  return muddy && patch > -0.16 ? BLOCK.dirt : stoneOf(biome);
}

/** How much of a kelp forest this is: kelp starts above about 0. */
const forestAt = (seed: number, x: number, z: number) => noise(seed + 359, x, z, 28);

/** How high a boulder stands here, or 0. Each 9 by 9 patch might have one, and it can lean into the next patch. */
function boulderAt(seed: number, x: number, z: number, share: number): number {
  const patch = 9;
  let high = 0;
  for (let px = Math.floor(x / patch) - 1; px <= Math.floor(x / patch) + 1; px++) for (let pz = Math.floor(z / patch) - 1; pz <= Math.floor(z / patch) + 1; pz++) {
    const roll = hash(seed + 313, px, pz);
    if ((roll & 255) >= share * 256) continue;
    const size = 1 + ((roll >>> 8) % 64) / 32;
    const [dx, dz] = [x - px * patch - ((roll >>> 16) % patch), z - pz * patch - ((roll >>> 24) % patch)];
    high = Math.max(high, Math.round(Math.sqrt(Math.max(0, size * size - dx * dx - dz * dz))));
  }
  return high;
}

const CORALS = [BLOCK.pinkCoral, BLOCK.purpleCoral, BLOCK.yellowCoral] as const;

/** Everything standing on the bed in this column, from the bottom up. `bed` is what's under it, from bedOf. */
export function growOn(seed: number, biome: Biome, x: number, z: number, depth: number, bed: number): number[] {
  if (depth < ROOM) return [];
  const roll = chanceAt(seed + 317, x, z);
  /** Most that can stand here and still leave a clear block of water on top. */
  const most = depth - 1;

  if (isWarm(biome) && depth > 2) {
    // Reefs: mounds of old coral, with live coral all over them and scattered around.
    const reef = noise(seed + 331, x, z, 24) + noise(seed + 337, x, z, 7) * 0.35;
    const from = biome === BIOMES.coast ? 0.12 : 0.3;
    if (reef > from) {
      const mound = Math.min(most - 1, Math.floor((reef - from) * 7 + chanceAt(seed + 347, x, z) * 1.3));
      const stack = new Array<number>(Math.max(0, mound)).fill(BLOCK.coralRock);
      // Each kind grows in its own patches, with the odd one from elsewhere.
      const kind = Math.floor((noise(seed + 349, x, z, 9) + 1) * 2.4 + chanceAt(seed + 353, x, z) * 1.2) % CORALS.length;
      if (roll < 0.36) stack.push(CORALS[kind]!);
      else if (roll < 0.42) stack.push(BLOCK.seaGrass);
      return stack;
    }
    if (reef > from - 0.12 && roll < 0.1) return [CORALS[Math.floor(roll * 30) % CORALS.length]!];
  }

  const boulder = Math.min(most - 1, boulderAt(seed, x, z, isCold(biome) ? 0.34 : 0.2));
  if (boulder > 0) {
    const stack = new Array<number>(boulder).fill(stoneOf(biome));
    if (roll < (isWarm(biome) ? 0 : 0.22)) stack.push(BLOCK.redWeed);
    return stack;
  }

  if (!isWarm(biome) && depth > 3) {
    const forest = forestAt(seed, x, z);
    const thick = isCold(biome) ? ramp(0.1, 0.4, forest) * 0.1 : ramp(0, 0.3, forest) * 0.27;
    if (roll < thick) {
      const long = 2 + Math.floor(chanceAt(seed + 367, x, z) * (isCold(biome) ? 2 : most - 1));
      return [...new Array<number>(Math.min(most, long) - 1).fill(BLOCK.kelp), BLOCK.kelpTop];
    }
    if (roll > 1 - (isCold(biome) ? 0.05 : 0.025)) return [BLOCK.redWeed];
  }

  const meadow = isCold(biome) ? 0 : ramp(-0.1, 0.3, noise(seed + 373, x, z, 17));
  if (roll < 0.02 + meadow * 0.21 && !isCold(biome)) return bed === stoneOf(biome) ? [] : [BLOCK.seaGrass];
  if (bed === BLOCK.sand && roll > 1 - (isWarm(biome) ? 0.05 : 0.03)) return [BLOCK.shells];
  return [];
}
