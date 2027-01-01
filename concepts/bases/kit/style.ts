import { chance, patchy } from './grid';

export type Region = 'heartlands' | 'highlands' | 'coast' | 'frostlands' | 'badlands' | 'forest';
/** From docs/art: 1 Frontier, 2 Stronghold, 3 Citadel, 4 Dominion. */
export type Tier = 1 | 2 | 3 | 4;
export const TIER_NAMES = ['', 'Frontier', 'Stronghold', 'Citadel', 'Dominion'] as const;

interface Local {
  name: string; stone: string; wood: string; plaster: string; roof: string; poorRoof: string; cloth: 'Red' | 'Blue' | 'Green' | 'Gold' | 'Black';
  grass: string; soil: string; rock: string; lane: string; plants: readonly (readonly [string, number])[]; snow?: boolean; /** No moss here. */ clean?: boolean;
}
export const REGIONS: Record<Region, Local> = {
  heartlands: { name: 'Heartlands', stone: 'limestone', wood: 'oak', plaster: 'plasterCream', roof: 'terracotta', poorRoof: 'thatch', cloth: 'Red', grass: 'grass', soil: 'dirt', rock: 'limeRock', lane: 'lane', plants: [['tallGrass', 0.1], ['flowers', 0.016], ['blueFlowers', 0.01]] },
  highlands: { name: 'Highlands', stone: 'granite', wood: 'pine', plaster: 'plasterWhite', roof: 'slate', poorRoof: 'shakes', cloth: 'Blue', grass: 'alpineGrass', soil: 'dirt', rock: 'graniteRock', lane: 'lane', plants: [['tallGrass', 0.06], ['blueFlowers', 0.012]] },
  coast: { name: 'Southern Coast', stone: 'pale', wood: 'olive', plaster: 'plasterOchre', roof: 'clay', poorRoof: 'thatch', cloth: 'Blue', grass: 'dryGrass', soil: 'dirt', rock: 'paleRock', lane: 'lanePale', plants: [['dryTuft', 0.09], ['redFlowers', 0.008]], clean: true },
  frostlands: { name: 'Frostlands', stone: 'basalt', wood: 'spruce', plaster: 'plasterCream', roof: 'shakes', poorRoof: 'shakes', cloth: 'Blue', grass: 'snow', soil: 'dirt', rock: 'basaltRock', lane: 'laneSnow', plants: [['winterGrass', 0.02]], snow: true, clean: true },
  badlands: { name: 'Badlands', stone: 'sandstone', wood: 'acacia', plaster: 'plasterRose', roof: 'clay', poorRoof: 'thatch', cloth: 'Gold', grass: 'redRock', soil: 'sandRock', rock: 'redRock', lane: 'lanePale', plants: [['dryTuft', 0.03]], clean: true },
  forest: { name: 'Ancient Forest', stone: 'moss', wood: 'hardwood', plaster: 'plasterCream', roof: 'barkRoof', poorRoof: 'thatch', cloth: 'Green', grass: 'forestGrass', soil: 'dirt', rock: 'mossRock', lane: 'lane', plants: [['fern', 0.12], ['tallGrass', 0.05]] },
};

export interface Style extends Local {
  region: Region; tier: Tier;
  rough: string; brick: string; smooth: string; carved: string; dark: string;
  log: string; timber: string; plank: string; plankDark: string; board: string;
  /** What fills the gaps between timbers. */
  fill: string;
  /** Roof covering, and the darker edge along its eaves and gables. */
  cover: string; edge: string;
  /** The roof covering at one place: mostly new, with weathered patches. */
  tiles(x: number, z: number): string;
  banner: string; flag: string;
  /** Stone for a wall this high, `up` blocks from its foot: rough and mossy low down, clean at the top, in patches. */
  wall(x: number, y: number, z: number, up: number, tall: number): string;
}

/** What one clan does differently: its colours, its roofs and the plaster on its walls. */
export type Taste = Partial<Pick<Local, 'cloth' | 'roof' | 'plaster' | 'poorRoof'>>;
export function styleFor(region: Region, tier: Tier, taste: Taste = {}): Style {
  const local = { ...REGIONS[region], ...taste };
  const { stone, wood } = local;
  const flags = { Red: 'red', Blue: 'blue', Green: 'green', Gold: 'gold', Black: 'black' } as const;
  return {
    ...local, region, tier,
    rough: `${stone}Rough`, brick: `${stone}Brick`, smooth: `${stone}Smooth`, carved: `${stone}Carved`, dark: `${stone}Dark`,
    log: `${wood}Log`, timber: `${wood}Timber`, plank: `${wood}Plank`, plankDark: `${wood}PlankDark`, board: `${wood}Board`,
    fill: tier === 1 ? `${wood}Board` : local.plaster,
    cover: tier === 1 ? local.poorRoof : local.roof, edge: `${wood}PlankDark`,
    tiles(x, z) { const name = tier === 1 ? local.poorRoof : local.roof; return patchy(x, 0, z, 3.1, 15) + (chance(x, 0, z, 16) - 0.5) * 0.35 > 0.6 ? `${name}Old` : name; },
    banner: `banner${local.cloth}`, flag: flags[local.cloth],
    wall(x, y, z, up, tall) {
      const wear = patchy(x, y, z, 4.2, 11) - 0.5 + (patchy(x, y, z, 2.1, 12) - 0.5) * 0.45;
      const t = up / Math.max(6, tall) + wear * 0.55;
      const moss = local.clean ? 0 : patchy(x, y * 1.4, z, 4, 13) * 0.75 + patchy(x, y, z, 1.8, 17) * 0.25 + (up < 3 ? 0.1 : 0) - up * 0.012;
      if (tier <= 2) {
        if (moss > 0.66) return `${stone}RoughMoss`;
        return t > 0.62 ? `${stone}Small` : `${stone}Rough`;
      }
      if (t < (tier === 3 ? 0.15 : 0.08)) return moss > 0.58 ? `${stone}RoughMoss` : `${stone}Rough`;
      if (t < (tier === 3 ? 0.27 : 0.16)) return `${stone}Small`;
      if (moss > 0.74) return `${stone}BrickMoss`;
      if (wear > 0.3) return `${stone}Small`;
      if (wear < -0.3 && chance(x, y, z, 14) < 0.5) return `${stone}BrickCracked`;
      return `${stone}Brick`;
    },
  };
}
