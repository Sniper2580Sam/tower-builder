/**
 * The number stored for each kind of block, 0 to 255. What each one does is in src/data/materials.json.
 * Never change a number once a world might be saved with it. Add new ones at the end.
 */
export const BLOCK = {
  air: 0,
  // Heartlands ground, and the first two things players could build with. `wood` is oak.
  grass: 1, dirt: 2, rock: 3, wood: 4, stone: 5,
  water: 6, ice: 7, sand: 8,
  // Ground in the other biomes.
  limestone: 9, alpineGrass: 10, paleStone: 11, dryGrass: 12, snow: 13, basalt: 14,
  redStone: 15, sandstone: 16, ochre: 17, forestGrass: 18, moss: 19, mossStone: 20,
  // One kind of tree wood for each biome.
  oakLog: 21, pineLog: 22, oliveLog: 23, spruceLog: 24, acaciaLog: 25, hardwoodLog: 26,
  oakLeaves: 27, pineLeaves: 28, oliveLeaves: 29, cypressLeaves: 30, spruceLeaves: 31, acaciaLeaves: 32, palmLeaves: 33, hardwoodLeaves: 34,
  // Planks from those trees.
  pineWood: 35, oliveWood: 36, spruceWood: 37, acaciaWood: 38, hardwood: 39,
  // Plants. Players walk straight through them.
  tallGrass: 40, flowers: 41, blueFlowers: 42, reeds: 43, dryTuft: 44, scrub: 45, winterGrass: 46, fern: 47, mushrooms: 48,
  // Placed by players, like the planks and stone.
  tnt: 49,
  glass: 50, lamp: 51,
  // The Heartstone fills three of these, one above the other.
  heartstone: 52,
  iron: 53,
  // Stone with iron clamps: a harder wall, but it reaches no further.
  fortified: 54,
  // Under water. All but the coral rock are plants, with water round them.
  seaGrass: 55, kelp: 56, kelpTop: 57, redWeed: 58, pinkCoral: 59, purpleCoral: 60, yellowCoral: 61, shells: 62, coralRock: 63,
  // Everything from here on is only in places the world makes, for now.
  // Cut stone for each biome: packed field stones, courses, dressed blocks and small courses.
  limestoneRough: 64, limestoneBrick: 65, limestoneSmooth: 66, limestoneSmall: 67, graniteRough: 68, graniteBrick: 69, graniteSmooth: 70,
  graniteSmall: 71, paleRough: 72, paleBrick: 73, paleSmooth: 74, paleSmall: 75, basaltRough: 76, basaltBrick: 77, basaltSmooth: 78, basaltSmall: 79,
  sandstoneRough: 80, sandstoneBrick: 81, sandstoneSmooth: 82, sandstoneSmall: 83, mossRough: 84, mossBrick: 85, mossSmooth: 86, mossSmall: 87,
  limestoneRoughMoss: 88, graniteRoughMoss: 89, mossRoughMoss: 90,
  // Squared beams and dark planks from each tree.
  oakTimber: 91, oakPlankDark: 92, pineTimber: 93, pinePlankDark: 94, oliveTimber: 95, olivePlankDark: 96, spruceTimber: 97, sprucePlankDark: 98,
  acaciaTimber: 99, acaciaPlankDark: 100, hardwoodTimber: 101, hardwoodPlankDark: 102,
  // Plaster, and everything a roof can be covered in.
  plasterCream: 103, plasterWhite: 104, plasterOchre: 105, plasterRose: 106, thatch: 107, slate: 108, terracotta: 109, shakes: 110, clay: 111,
  barkRoof: 112, hideRoof: 113,
  // Cloth and hide.
  redCloth: 114, blueCloth: 115, greenCloth: 116, goldCloth: 117, blackCloth: 118, creamCloth: 119, hide: 120,
  // Paths and yards. These count as land.
  lane: 121, lanePale: 122, laneSnow: 123, gravel: 124, mud: 125,
  // Odds and ends. `lantern` stands in for every kind of small light until 3.13.
  hay: 126, brass: 127, coal: 128, embers: 129, crate: 130, barrel: 131, snowCover: 132, lantern: 133,
  // Beams and stone with iron straps, which reach as far as iron does.
  strappedTimber: 134, strappedStone: 135,
  // Plants in fields and gardens.
  crop: 136, redFlowers: 137,
  // One block, with a great bow on top: see players/ballista.ts. Numbers up to here are left for what the world is made of.
  ballista: 180,
} as const;

export type BlockName = keyof typeof BLOCK;
