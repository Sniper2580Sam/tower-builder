import { fileURLToPath } from "node:url";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { pipeline } from "node:stream";
import { extname, join, normalize, sep } from "node:path";
import { createHash } from "node:crypto";
// src/world/blocks.ts
/**
* The number stored for each kind of block, 0 to 255. What each one does is in src/data/materials.json.
* Never change a number once a world might be saved with it. Add new ones at the end.
*/
var BLOCK = {
	air: 0,
	grass: 1,
	dirt: 2,
	rock: 3,
	wood: 4,
	stone: 5,
	water: 6,
	ice: 7,
	sand: 8,
	limestone: 9,
	alpineGrass: 10,
	paleStone: 11,
	dryGrass: 12,
	snow: 13,
	basalt: 14,
	redStone: 15,
	sandstone: 16,
	ochre: 17,
	forestGrass: 18,
	moss: 19,
	mossStone: 20,
	oakLog: 21,
	pineLog: 22,
	oliveLog: 23,
	spruceLog: 24,
	acaciaLog: 25,
	hardwoodLog: 26,
	oakLeaves: 27,
	pineLeaves: 28,
	oliveLeaves: 29,
	cypressLeaves: 30,
	spruceLeaves: 31,
	acaciaLeaves: 32,
	palmLeaves: 33,
	hardwoodLeaves: 34,
	pineWood: 35,
	oliveWood: 36,
	spruceWood: 37,
	acaciaWood: 38,
	hardwood: 39,
	tallGrass: 40,
	flowers: 41,
	blueFlowers: 42,
	reeds: 43,
	dryTuft: 44,
	scrub: 45,
	winterGrass: 46,
	fern: 47,
	mushrooms: 48,
	tnt: 49,
	glass: 50,
	lamp: 51,
	heartstone: 52,
	iron: 53,
	fortified: 54,
	seaGrass: 55,
	kelp: 56,
	kelpTop: 57,
	redWeed: 58,
	pinkCoral: 59,
	purpleCoral: 60,
	yellowCoral: 61,
	shells: 62,
	coralRock: 63,
	limestoneRough: 64,
	limestoneBrick: 65,
	limestoneSmooth: 66,
	limestoneSmall: 67,
	graniteRough: 68,
	graniteBrick: 69,
	graniteSmooth: 70,
	graniteSmall: 71,
	paleRough: 72,
	paleBrick: 73,
	paleSmooth: 74,
	paleSmall: 75,
	basaltRough: 76,
	basaltBrick: 77,
	basaltSmooth: 78,
	basaltSmall: 79,
	sandstoneRough: 80,
	sandstoneBrick: 81,
	sandstoneSmooth: 82,
	sandstoneSmall: 83,
	mossRough: 84,
	mossBrick: 85,
	mossSmooth: 86,
	mossSmall: 87,
	limestoneRoughMoss: 88,
	graniteRoughMoss: 89,
	mossRoughMoss: 90,
	oakTimber: 91,
	oakPlankDark: 92,
	pineTimber: 93,
	pinePlankDark: 94,
	oliveTimber: 95,
	olivePlankDark: 96,
	spruceTimber: 97,
	sprucePlankDark: 98,
	acaciaTimber: 99,
	acaciaPlankDark: 100,
	hardwoodTimber: 101,
	hardwoodPlankDark: 102,
	plasterCream: 103,
	plasterWhite: 104,
	plasterOchre: 105,
	plasterRose: 106,
	thatch: 107,
	slate: 108,
	terracotta: 109,
	shakes: 110,
	clay: 111,
	barkRoof: 112,
	hideRoof: 113,
	redCloth: 114,
	blueCloth: 115,
	greenCloth: 116,
	goldCloth: 117,
	blackCloth: 118,
	creamCloth: 119,
	hide: 120,
	lane: 121,
	lanePale: 122,
	laneSnow: 123,
	gravel: 124,
	mud: 125,
	hay: 126,
	brass: 127,
	coal: 128,
	embers: 129,
	crate: 130,
	barrel: 131,
	snowCover: 132,
	lantern: 133,
	strappedTimber: 134,
	strappedStone: 135,
	crop: 136,
	redFlowers: 137,
	ballista: 180
};
// src/world/noise.ts
/** A repeatable random whole number for a place. */
function hash(seed, x, z) {
	let h = seed ^ Math.imul(x, 668265261) ^ Math.imul(z, 374761393);
	h = Math.imul(h ^ h >>> 15, 0x85ebca6b);
	h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
	return (h ^ h >>> 16) >>> 0;
}
/** Repeatable random numbers from 0 up to 1. */
function randomFrom(seed) {
	let n = 0;
	return () => hash(seed, n++, 7) / 4294967296;
}
var slope = (h, x, z) => {
	switch (h & 7) {
		case 0: return x + z;
		case 1: return x - z;
		case 2: return z - x;
		case 3: return -x - z;
		case 4: return 1.414 * x;
		case 5: return -1.414 * x;
		case 6: return 1.414 * z;
		default: return -1.414 * z;
	}
};
var fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** Smooth hills and hollows, roughly from -1 to 1. Bigger size means wider hills. */
function noise(seed, x, z, size) {
	const px = x / size;
	const pz = z / size;
	const ix = Math.floor(px);
	const iz = Math.floor(pz);
	const fx = px - ix;
	const fz = pz - iz;
	const u = fade(fx);
	const top = slope(hash(seed, ix, iz), fx, fz) * (1 - u) + slope(hash(seed, ix + 1, iz), fx - 1, fz) * u;
	const low = slope(hash(seed, ix, iz + 1), fx, fz - 1) * (1 - u) + slope(hash(seed, ix + 1, iz + 1), fx - 1, fz - 1) * u;
	const v = fade(fz);
	return top * (1 - v) + low * v;
}
/** Smooth lumps in all three directions, from -1 to 1, one block apart. */
function lumps(seed, x, y, z) {
	const [ix, iy, iz] = [
		Math.floor(x),
		Math.floor(y),
		Math.floor(z)
	];
	const [u, v, w] = [
		fade(x - ix),
		fade(y - iy),
		fade(z - iz)
	];
	let total = 0;
	for (let corner = 0; corner < 8; corner++) {
		const [dx, dy, dz] = [
			corner & 1,
			corner >> 1 & 1,
			corner >> 2
		];
		const value = hash(hash(seed, ix + dx, iy + dy), iz + dz, 7) / 0x80000000 - 1;
		total += value * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
	}
	return total;
}
/** Noise with smaller detail added on top. */
function rough(seed, x, z, size, layers = 3) {
	let total = 0;
	let strength = 1;
	let most = 0;
	for (let i = 0; i < layers; i++) {
		total += noise(seed + i * 101, x, z, size / (1 << i)) * strength;
		most += strength;
		strength /= 2;
	}
	return total / most;
}
/** 0 below `from`, 1 above `to`, and smooth between. Works backwards too. */
function ramp(from, to, value) {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
	return t * t * (3 - 2 * t);
}
// src/world/biomes.ts
/** Thicker than the world is high. */
var ALL_THE_WAY = 999;
/**
* Turns smooth hills into big steps. `gentle` from 0 to 1 is how much of each step is a walkable slope instead of
* a cliff. It changes from place to place, so there's always a way up somewhere along every cliff.
*/
function steps$1(height, size, gentle) {
	const base = Math.floor(height / size) * size;
	return base + size * ramp(1 - (.03 + .97 * gentle), 1, (height - base) / size);
}
/** 1 where steps in the land are walkable slopes, and 0 where they're cliffs. */
var gentleness = (seed, x, z) => ramp(-.08, .2, noise(seed + 211, x, z, 64));
/** A raised shelf with a cliff for an edge, and wide ramps up it in places. */
var shelf = (level, from, gentle) => ramp(from, from + .015 + .16 * gentle, level);
var BIOMES = {
	heartlands: {
		name: "Heartlands",
		height(s, x, z) {
			const gentle = gentleness(s, x, z);
			return steps$1(54 + rough(s, x, z, 200) * 15 + shelf(rough(s + 3, x, z, 290, 2), .14, gentle) * 11, 3, gentle);
		},
		top: BLOCK.grass,
		layers: [
			[BLOCK.dirt, 3],
			[BLOCK.limestone, 3],
			[BLOCK.rock, ALL_THE_WAY]
		],
		cliff: BLOCK.limestone,
		woods: {
			tree: "oak",
			chance: .46
		},
		open: {
			tree: "oak",
			chance: .012
		},
		wooded: .34,
		plants: [
			[BLOCK.tallGrass, .1],
			[BLOCK.flowers, .014],
			[BLOCK.blueFlowers, .01]
		]
	},
	highlands: {
		name: "Highlands",
		height(s, x, z) {
			const gentle = gentleness(s, x, z);
			const ridge = Math.max(0, 1 - Math.abs(rough(s + 23, x, z, 300)) * 2.7);
			return steps$1(60 + ridge * ridge * 52 + rough(s + 29, x, z, 70) * 9, 5, gentle);
		},
		top: BLOCK.alpineGrass,
		layers: [[BLOCK.dirt, 2], [BLOCK.rock, ALL_THE_WAY]],
		cliff: BLOCK.rock,
		woods: {
			tree: "pine",
			chance: .42
		},
		open: {
			tree: "pine",
			chance: .03
		},
		wooded: .5,
		plants: [[BLOCK.tallGrass, .05], [BLOCK.blueFlowers, .012]]
	},
	coast: {
		name: "Southern Coast",
		height(s, x, z) {
			const gentle = gentleness(s, x, z);
			return steps$1(50.5 + shelf(rough(s + 31, x, z, 210, 2), -.1, gentle) * 9 + Math.max(0, rough(s + 37, x, z, 150)) * 26, 4, gentle);
		},
		top: BLOCK.dryGrass,
		layers: [
			[BLOCK.dirt, 1],
			[BLOCK.paleStone, 5],
			[BLOCK.sandstone, 1],
			[BLOCK.paleStone, ALL_THE_WAY]
		],
		cliff: BLOCK.paleStone,
		woods: {
			tree: "olive",
			chance: .2
		},
		open: {
			tree: "cypress",
			chance: .02
		},
		wooded: .4,
		plants: [
			[BLOCK.dryTuft, .1],
			[BLOCK.scrub, .025],
			[BLOCK.flowers, .006]
		]
	},
	frostlands: {
		name: "Frostlands",
		height(s, x, z) {
			const gentle = gentleness(s, x, z);
			const ridge = 1 - Math.abs(rough(s + 41, x, z, 230)) * 2;
			return steps$1(53 + Math.max(0, ridge) * 17 + rough(s + 43, x, z, 90) * 7, 4, gentle);
		},
		top: BLOCK.snow,
		layers: [[BLOCK.dirt, 2], [BLOCK.basalt, ALL_THE_WAY]],
		cliff: BLOCK.basalt,
		woods: {
			tree: "spruce",
			chance: .3
		},
		open: {
			tree: "spruce",
			chance: .015
		},
		wooded: .36,
		plants: [[BLOCK.winterGrass, .02]]
	},
	badlands: {
		name: "Badlands",
		height(s, x, z) {
			const gentle = gentleness(s, x, z);
			const level = rough(s + 53, x, z, 230, 2);
			const mesas = shelf(level, -.12, gentle) * 9 + shelf(level, .1, gentle) * 11 + shelf(level, .27, gentle) * 10;
			const canyon = ramp(.085, .03, Math.abs(rough(s + 59, x, z, 330, 2)));
			const land = 54 + mesas + noise(s + 61, x, z, 45) * 1.6;
			return steps$1(land + (Math.min(land, 50) - land) * canyon, 3, gentle);
		},
		top: BLOCK.redStone,
		layers: [[BLOCK.redStone, ALL_THE_WAY]],
		cliff: BLOCK.redStone,
		woods: {
			tree: "acacia",
			chance: .06
		},
		open: {
			tree: "acacia",
			chance: .012
		},
		wooded: .4,
		plants: [[BLOCK.dryTuft, .035], [BLOCK.scrub, .018]]
	},
	forest: {
		name: "Ancient Forest",
		height(s, x, z) {
			const gentle = gentleness(s, x, z);
			return steps$1(57 + rough(s + 71, x, z, 160) * 20, 3, .25 + .75 * gentle);
		},
		top: BLOCK.forestGrass,
		layers: [
			[BLOCK.dirt, 5],
			[BLOCK.mossStone, 4],
			[BLOCK.rock, ALL_THE_WAY]
		],
		cliff: BLOCK.mossStone,
		woods: {
			tree: "hardwood",
			chance: .4
		},
		open: {
			tree: "hardwood",
			chance: 0
		},
		wooded: .72,
		plants: [
			[BLOCK.fern, .13],
			[BLOCK.tallGrass, .04],
			[BLOCK.mushrooms, .008]
		]
	}
};
var BIOME_NAMES = Object.keys(BIOMES);
/** The Badlands' level stripes of red, orange and ochre, which run right through every mesa. */
function stripe(seed, x, y, z) {
	const at = ((y + Math.round(noise(seed + 67, x, z, 180) * 3)) % 13 + 13) % 13;
	if (at < 5) return BLOCK.redStone;
	if (at < 7) return BLOCK.sandstone;
	if (at < 11) return BLOCK.redStone;
	return at === 11 ? BLOCK.ochre : BLOCK.sandstone;
}
// src/world/generate.ts
/** The world runs from -HALF up to HALF in x and z: 5120 by 5120 blocks. */
var HALF = 2560;
/** Where a block sits inside its chunk. x and z are 0 to 15 within the chunk. */
var blockIndex = (x, y, z) => y << 8 | z << 4 | x;
var materials_default = {
	water: {
		"kind": "water",
		"weight": 0
	},
	ice: {
		"kind": "terrain",
		"weight": 1,
		"hits": 4
	},
	sand: {
		"kind": "terrain",
		"weight": 2
	},
	grass: {
		"kind": "terrain",
		"weight": 2
	},
	dirt: {
		"kind": "terrain",
		"weight": 2
	},
	rock: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	limestone: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	alpineGrass: {
		"kind": "terrain",
		"weight": 2
	},
	paleStone: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	dryGrass: {
		"kind": "terrain",
		"weight": 2
	},
	snow: {
		"kind": "terrain",
		"weight": 2
	},
	basalt: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	redStone: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	sandstone: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	ochre: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	forestGrass: {
		"kind": "terrain",
		"weight": 2
	},
	moss: {
		"kind": "terrain",
		"weight": 2
	},
	mossStone: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	coralRock: {
		"kind": "terrain",
		"weight": 3,
		"hits": 13
	},
	oakLog: {
		"kind": "log",
		"weight": 1,
		"hits": 7
	},
	pineLog: {
		"kind": "log",
		"weight": 1,
		"hits": 7
	},
	oliveLog: {
		"kind": "log",
		"weight": 1,
		"hits": 7
	},
	spruceLog: {
		"kind": "log",
		"weight": 1,
		"hits": 7
	},
	acaciaLog: {
		"kind": "log",
		"weight": 1,
		"hits": 7
	},
	hardwoodLog: {
		"kind": "log",
		"weight": 1,
		"hits": 7
	},
	oakLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	pineLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	oliveLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	cypressLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	spruceLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	acaciaLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	palmLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	hardwoodLeaves: {
		"kind": "leaves",
		"weight": .2,
		"span": 6
	},
	wood: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	pineWood: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	oliveWood: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	spruceWood: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	acaciaWood: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	hardwood: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	stone: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	tnt: {
		"kind": "built",
		"weight": 1,
		"span": 1,
		"toughness": 3
	},
	glass: {
		"kind": "built",
		"weight": 1,
		"span": 2,
		"toughness": 2,
		"clear": true
	},
	lamp: {
		"kind": "built",
		"weight": 1,
		"span": 2,
		"toughness": 3,
		"shines": 14
	},
	fortified: {
		"kind": "built",
		"weight": 3.5,
		"span": 2,
		"toughness": 36,
		"hits": 24
	},
	iron: {
		"kind": "built",
		"weight": 6,
		"span": 8,
		"toughness": 60,
		"hits": 0
	},
	ballista: {
		"kind": "built",
		"weight": 2,
		"span": 1,
		"toughness": 6,
		"hits": 7,
		"clear": true
	},
	heartstone: {
		"kind": "terrain",
		"weight": 8,
		"clear": true,
		"shines": 15
	},
	tallGrass: {
		"kind": "plant",
		"weight": 0
	},
	flowers: {
		"kind": "plant",
		"weight": 0
	},
	blueFlowers: {
		"kind": "plant",
		"weight": 0
	},
	reeds: {
		"kind": "plant",
		"weight": 0
	},
	dryTuft: {
		"kind": "plant",
		"weight": 0
	},
	scrub: {
		"kind": "plant",
		"weight": 0
	},
	winterGrass: {
		"kind": "plant",
		"weight": 0
	},
	fern: {
		"kind": "plant",
		"weight": 0
	},
	mushrooms: {
		"kind": "plant",
		"weight": 0
	},
	seaGrass: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	kelp: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	kelpTop: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	redWeed: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	pinkCoral: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	purpleCoral: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	yellowCoral: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	shells: {
		"kind": "plant",
		"weight": 0,
		"wet": true
	},
	limestoneRough: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	limestoneBrick: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	limestoneSmooth: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	limestoneSmall: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	graniteRough: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	graniteBrick: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	graniteSmooth: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	graniteSmall: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	paleRough: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	paleBrick: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	paleSmooth: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	paleSmall: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	basaltRough: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	basaltBrick: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	basaltSmooth: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	basaltSmall: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	sandstoneRough: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	sandstoneBrick: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	sandstoneSmooth: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	sandstoneSmall: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	mossRough: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	mossBrick: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	mossSmooth: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	mossSmall: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	limestoneRoughMoss: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	graniteRoughMoss: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	mossRoughMoss: {
		"kind": "built",
		"weight": 3,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	oakTimber: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	oakPlankDark: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	pineTimber: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	pinePlankDark: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	oliveTimber: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	olivePlankDark: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	spruceTimber: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	sprucePlankDark: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	acaciaTimber: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	acaciaPlankDark: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	hardwoodTimber: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	hardwoodPlankDark: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 6,
		"hits": 7
	},
	plasterCream: {
		"kind": "built",
		"weight": 1.5,
		"span": 4,
		"toughness": 5,
		"hits": 4
	},
	plasterWhite: {
		"kind": "built",
		"weight": 1.5,
		"span": 4,
		"toughness": 5,
		"hits": 4
	},
	plasterOchre: {
		"kind": "built",
		"weight": 1.5,
		"span": 4,
		"toughness": 5,
		"hits": 4
	},
	plasterRose: {
		"kind": "built",
		"weight": 1.5,
		"span": 4,
		"toughness": 5,
		"hits": 4
	},
	thatch: {
		"kind": "built",
		"weight": .5,
		"span": 4,
		"toughness": 4,
		"hits": 4
	},
	slate: {
		"kind": "built",
		"weight": 1.5,
		"span": 4,
		"toughness": 5,
		"hits": 4
	},
	terracotta: {
		"kind": "built",
		"weight": 1.5,
		"span": 4,
		"toughness": 5,
		"hits": 4
	},
	shakes: {
		"kind": "built",
		"weight": .5,
		"span": 4,
		"toughness": 4,
		"hits": 4
	},
	clay: {
		"kind": "built",
		"weight": 1.5,
		"span": 4,
		"toughness": 5,
		"hits": 4
	},
	barkRoof: {
		"kind": "built",
		"weight": .5,
		"span": 4,
		"toughness": 4,
		"hits": 4
	},
	hideRoof: {
		"kind": "built",
		"weight": .5,
		"span": 4,
		"toughness": 4,
		"hits": 4
	},
	redCloth: {
		"kind": "built",
		"weight": .2,
		"span": 4,
		"toughness": 1
	},
	blueCloth: {
		"kind": "built",
		"weight": .2,
		"span": 4,
		"toughness": 1
	},
	greenCloth: {
		"kind": "built",
		"weight": .2,
		"span": 4,
		"toughness": 1
	},
	goldCloth: {
		"kind": "built",
		"weight": .2,
		"span": 4,
		"toughness": 1
	},
	blackCloth: {
		"kind": "built",
		"weight": .2,
		"span": 4,
		"toughness": 1
	},
	creamCloth: {
		"kind": "built",
		"weight": .2,
		"span": 4,
		"toughness": 1
	},
	hide: {
		"kind": "built",
		"weight": .2,
		"span": 4,
		"toughness": 1
	},
	lane: {
		"kind": "terrain",
		"weight": 2
	},
	lanePale: {
		"kind": "terrain",
		"weight": 2
	},
	laneSnow: {
		"kind": "terrain",
		"weight": 2
	},
	gravel: {
		"kind": "terrain",
		"weight": 2
	},
	mud: {
		"kind": "terrain",
		"weight": 2
	},
	hay: {
		"kind": "built",
		"weight": .5,
		"span": 4,
		"toughness": 2
	},
	brass: {
		"kind": "built",
		"weight": 4,
		"span": 2,
		"toughness": 18,
		"hits": 13
	},
	coal: {
		"kind": "built",
		"weight": 1.5,
		"span": 2,
		"toughness": 6,
		"hits": 4
	},
	embers: {
		"kind": "built",
		"weight": 1.5,
		"span": 2,
		"toughness": 6,
		"hits": 4,
		"shines": 10
	},
	crate: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 4,
		"hits": 4
	},
	barrel: {
		"kind": "built",
		"weight": 1,
		"span": 4,
		"toughness": 4,
		"hits": 4
	},
	snowCover: {
		"kind": "built",
		"weight": .3,
		"span": 4,
		"toughness": 1
	},
	lantern: {
		"kind": "built",
		"weight": .3,
		"span": 4,
		"toughness": 1,
		"clear": true,
		"shines": 12
	},
	strappedTimber: {
		"kind": "built",
		"weight": 2,
		"span": 8,
		"toughness": 20,
		"hits": 13
	},
	strappedStone: {
		"kind": "built",
		"weight": 4,
		"span": 8,
		"toughness": 40,
		"hits": 24
	},
	crop: {
		"kind": "plant",
		"weight": 0
	},
	redFlowers: {
		"kind": "plant",
		"weight": 0
	}
};
// src/world/materials.ts
/** What each block is made of, by block number. Air has no entry. */
var MATERIAL = [];
for (const [name, number] of Object.entries(BLOCK)) {
	const found = materials_default[name];
	if (found) MATERIAL[number] = found;
	else if (name !== "air") throw new Error(`${name} is missing from materials.json`);
}
/** 1 for blocks that fill their space, by block number. Air, water and plants don't. */
var SOLID = /* @__PURE__ */ new Uint8Array(256);
MATERIAL.forEach((m, block) => {
	SOLID[block] = m && m.kind !== "water" && m.kind !== "plant" ? 1 : 0;
});
/** 1 for water, and for anything that has water round it. */
var WET = /* @__PURE__ */ new Uint8Array(256);
MATERIAL.forEach((m, block) => {
	WET[block] = m?.kind === "water" || m?.wet ? 1 : 0;
});
var isPlant = (block) => MATERIAL[block]?.kind === "plant";
// src/world/shapes.ts
/** Never change a number once a world might be saved with it. Add new ones at the end. */
var SHAPE = {
	full: 0,
	slab: 1,
	stairs: 2,
	half: 3,
	post: 4,
	beam: 5,
	fence: 6,
	wall: 7,
	pane: 8,
	bars: 9,
	lying: 10,
	layer: 11,
	panel: 12,
	tip: 13,
	pole: 14,
	ladder: 15,
	sheet: 16,
	braceLeft: 17,
	braceRight: 18,
	cross: 19,
	stud: 20,
	table: 21,
	seat: 22,
	shelf: 23,
	chest: 24,
	bed: 25,
	lantern: 26,
	bracket: 27,
	rod: 28
};
var SHAPES$2 = Object.keys(SHAPE);
/** The ways a block can face, as steps in x and z. Each is a quarter turn to the left of the one before, seen from above. */
var WAYS$1 = [
	[0, 1],
	[1, 0],
	[0, -1],
	[-1, 0]
];
/** The six sides of a block, as steps. The opposite of side n is n ^ 1. */
var SIDE = [
	[
		1,
		0,
		0
	],
	[
		-1,
		0,
		0
	],
	[
		0,
		1,
		0
	],
	[
		0,
		-1,
		0
	],
	[
		0,
		0,
		1
	],
	[
		0,
		0,
		-1
	]
];
/** Which of SIDE each of WAYS is. */
var SIDE_OF_WAY = [
	4,
	0,
	5,
	1
];
var formOf = (shape, way = 0, flipped = false) => shape | way << 5 | (flipped ? 128 : 0);
var shapeOf = (form) => form & 31;
var wayOf = (form) => form >> 5 & 3;
var isFlipped = (form) => form > 127;
/** False for anything this version doesn't know. */
var isForm = (form) => Number.isInteger(form) && form >= 0 && form < 256 && shapeOf(form) < SHAPES$2.length;
var FULL$3 = [[
	0,
	0,
	0,
	16,
	16,
	16
]];
/** A diagonal timber across the front of a half-depth wall, in small steps. */
var slant$1 = (way) => Array.from({ length: 8 }, (_, i) => {
	const x = way > 0 ? i * 2 : 14 - i * 2;
	return [
		Math.max(0, x - 2),
		i * 2,
		9,
		Math.min(16, x + 4),
		i * 2 + 2,
		12.5
	];
});
/** Each shape facing the first way, with nothing around it. */
var BASE = {
	full: FULL$3,
	slab: [[
		0,
		0,
		0,
		16,
		8,
		16
	]],
	stairs: [[
		0,
		0,
		0,
		16,
		8,
		16
	], [
		0,
		8,
		0,
		16,
		16,
		8
	]],
	half: [[
		0,
		0,
		0,
		16,
		16,
		8
	]],
	post: [[
		3,
		0,
		3,
		13,
		16,
		13
	]],
	beam: [[
		4,
		0,
		0,
		12,
		16,
		16
	]],
	fence: [[
		6,
		0,
		6,
		10,
		16,
		10
	]],
	wall: [[
		4,
		0,
		4,
		12,
		16,
		12
	]],
	pane: [[
		7,
		0,
		7,
		9,
		16,
		9
	]],
	bars: [[
		7,
		0,
		7,
		9,
		16,
		9
	]],
	lying: FULL$3,
	layer: [[
		0,
		0,
		0,
		16,
		3,
		16
	]],
	panel: [[
		0,
		0,
		0,
		16,
		16,
		3
	]],
	tip: [
		[
			1,
			0,
			1,
			15,
			4,
			15
		],
		[
			3,
			4,
			3,
			13,
			8,
			13
		],
		[
			5,
			8,
			5,
			11,
			12,
			11
		],
		[
			7,
			12,
			7,
			9,
			16,
			9
		]
	],
	pole: [[
		6.5,
		0,
		6.5,
		9.5,
		16,
		9.5
	]],
	ladder: [
		[
			2,
			0,
			0,
			4,
			16,
			2
		],
		[
			12,
			0,
			0,
			14,
			16,
			2
		],
		[
			4,
			2,
			0,
			12,
			4,
			1.5
		],
		[
			4,
			6,
			0,
			12,
			8,
			1.5
		],
		[
			4,
			10,
			0,
			12,
			12,
			1.5
		],
		[
			4,
			14,
			0,
			12,
			16,
			1.5
		]
	],
	sheet: [[
		0,
		0,
		7.4,
		16,
		16,
		8.6
	]],
	braceLeft: [[
		0,
		0,
		0,
		16,
		16,
		9
	], ...slant$1(1)],
	braceRight: [[
		0,
		0,
		0,
		16,
		16,
		9
	], ...slant$1(-1)],
	cross: [
		[
			0,
			0,
			0,
			16,
			16,
			9
		],
		...slant$1(1),
		...slant$1(-1)
	],
	stud: [[
		0,
		0,
		0,
		16,
		16,
		9
	], [
		5,
		0,
		9,
		11,
		16,
		12.5
	]],
	table: [
		[
			0,
			13,
			0,
			16,
			16,
			16
		],
		[
			1,
			0,
			1,
			4,
			13,
			4
		],
		[
			12,
			0,
			1,
			15,
			13,
			4
		],
		[
			1,
			0,
			12,
			4,
			13,
			15
		],
		[
			12,
			0,
			12,
			15,
			13,
			15
		]
	],
	seat: [
		[
			3,
			7,
			3,
			13,
			9,
			13
		],
		[
			3,
			0,
			3,
			5,
			7,
			5
		],
		[
			11,
			0,
			3,
			13,
			7,
			5
		],
		[
			3,
			0,
			11,
			5,
			7,
			13
		],
		[
			11,
			0,
			11,
			13,
			7,
			13
		],
		[
			3,
			9,
			3,
			13,
			16,
			5
		]
	],
	shelf: [
		[
			0,
			0,
			0,
			16,
			16,
			1
		],
		[
			0,
			0,
			0,
			1,
			16,
			7
		],
		[
			15,
			0,
			0,
			16,
			16,
			7
		],
		[
			0,
			0,
			0,
			16,
			1,
			7
		],
		[
			0,
			7.5,
			0,
			16,
			8.5,
			7
		],
		[
			0,
			15,
			0,
			16,
			16,
			7
		],
		[
			1,
			1,
			1,
			15,
			6,
			5
		],
		[
			1,
			8.5,
			1,
			15,
			14,
			5
		]
	],
	chest: [
		[
			1,
			0,
			3,
			15,
			10,
			13
		],
		[
			.8,
			6.2,
			2.6,
			15.2,
			7,
			13.4
		],
		[
			7,
			4,
			12.5,
			9,
			7.5,
			14
		]
	],
	bed: [[
		0,
		2,
		0,
		16,
		5,
		16
	], [
		.5,
		5,
		0,
		15.5,
		8.5,
		16
	]],
	lantern: [
		[
			5,
			0,
			5,
			11,
			7,
			11
		],
		[
			4,
			7,
			4,
			12,
			8.5,
			12
		],
		[
			6,
			8.5,
			6,
			10,
			10,
			10
		]
	],
	rod: [[
		6,
		6,
		0,
		10,
		10,
		16
	]],
	bracket: [
		[
			4,
			12,
			0,
			12,
			16,
			16
		],
		[
			4,
			8,
			0,
			12,
			12,
			12
		],
		[
			4,
			4,
			0,
			12,
			8,
			8
		],
		[
			4,
			0,
			0,
			12,
			4,
			4
		]
	]
};
/** The part that reaches out to one neighbour, for shapes that join up with what's beside them. Facing the first way. */
var ARMS = {
	fence: [[
		7,
		6,
		10,
		9,
		9,
		16
	], [
		7,
		12,
		10,
		9,
		15,
		16
	]],
	wall: [[
		5,
		0,
		12,
		11,
		13,
		16
	]],
	pane: [[
		7,
		0,
		9,
		9,
		16,
		16
	]],
	bars: [
		[
			7.4,
			1,
			9,
			8.6,
			2.5,
			16
		],
		[
			7.4,
			13.5,
			9,
			8.6,
			15,
			16
		],
		[
			7.2,
			0,
			11,
			8.8,
			16,
			12.6
		],
		[
			7.2,
			0,
			14.3,
			8.8,
			16,
			15.9
		]
	]
};
/** How much of a full block each is, for its weight, how hard it is to smash, and later what it costs. */
var SHARE$1 = {
	full: 1,
	slab: .5,
	stairs: .75,
	half: .5,
	post: .4,
	beam: .5,
	fence: .2,
	wall: .4,
	pane: .15,
	bars: .15,
	lying: 1,
	layer: .1,
	panel: .2,
	tip: .3,
	pole: .1,
	ladder: .1,
	sheet: .05,
	braceLeft: .5,
	braceRight: .5,
	cross: .5,
	stud: .5,
	table: .2,
	seat: .2,
	shelf: .3,
	chest: .3,
	bed: .3,
	lantern: .1,
	bracket: .4,
	rod: .1
};
var shareOf = (form) => SHARE$1[SHAPES$2[shapeOf(form)]];
var SLANTED = [
	"braceLeft",
	"braceRight",
	"cross"
];
/** Things that hang on to whatever is beside, above or below them, and carry nothing but each other. */
var HOLDS_ON = [
	"layer",
	"panel",
	"tip",
	"pole",
	"ladder",
	"sheet",
	"table",
	"seat",
	"shelf",
	"chest",
	"bed",
	"lantern",
	"rod"
];
/** The ones fixed to what's behind them. The rest stand on what's below, or hang from what's above if they're upside down. */
var HUNG = [
	"panel",
	"ladder",
	"shelf",
	"rod"
];
/** 1 for each form that only holds on. */
var FITTING = Uint8Array.from({ length: 256 }, (_, form) => Number(isForm(form) && HOLDS_ON.includes(SHAPES$2[shapeOf(form)])));
/** Turns a box a quarter to the left, `way` times. */
var spin = (box, way) => {
	let [x0, y0, z0, x1, y1, z1] = box;
	for (let i = 0; i < way; i++) [x0, z0, x1, z1] = [
		z0,
		16 - x1,
		z1,
		16 - x0
	];
	return [
		x0,
		y0,
		z0,
		x1,
		y1,
		z1
	];
};
var flip = ([x0, y0, z0, x1, y1, z1]) => [
	x0,
	16 - y1,
	z0,
	x1,
	16 - y0,
	z1
];
var place = (boxes, form) => boxes.map((box) => spin(isFlipped(form) ? flip(box) : box, wayOf(form)));
/** Cut into a 4 by 4 grid, the squares of a side that these boxes line up with, as bits. */
function squares(boxes, side) {
	const axis = side >> 1;
	const [u, v] = [
		0,
		1,
		2
	].filter((a) => a !== axis);
	let bits = 0;
	for (const box of boxes) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (box[u] < i * 4 + 4 && box[u + 3] > i * 4 && box[v] < j * 4 + 4 && box[v + 3] > j * 4) bits |= 1 << i * 4 + j;
	return bits;
}
var GRIPS = Array.from({ length: 256 }, (_, form) => {
	if (!isForm(form)) return [];
	const name = SHAPES$2[shapeOf(form)];
	const boxes = place(SLANTED.includes(name) ? BASE[name].slice(0, 1) : BASE[name], form);
	if (FITTING[form]) return SIDE.map(() => ({
		inset: 0,
		reaches: true,
		touches: 65535
	}));
	return SIDE.map((_step, side) => {
		const axis = side >> 1;
		const back = (box) => side & 1 ? box[axis] : 16 - box[axis + 3];
		const arms = ARMS[name];
		if (arms && axis !== 1) return {
			inset: 0,
			reaches: true,
			touches: squares(arms.map((box) => spin(box, SIDE_OF_WAY.indexOf(side))), side)
		};
		const inset = Math.min(...boxes.map(back));
		return {
			inset,
			reaches: name === "post" && axis === 1 || name === "beam" && inset === 0 && axis !== 1,
			touches: squares(boxes.filter((box) => back(box) === inset), side)
		};
	});
});
/** True if these two blocks touch, or one reaches out to the other. `side` is the side of `a` that `b` is on. Only then can one hold up the other. */
function joins(a, b, side) {
	if (a === 0 && b === 0) return true;
	const [mine, theirs] = [GRIPS[a][side], GRIPS[b][side ^ 1]];
	return (mine.touches & theirs.touches) !== 0 && (mine.inset + theirs.inset === 0 || mine.reaches || theirs.reaches);
}
var known$3 = /* @__PURE__ */ new Map();
var remember = (key, make) => {
	let boxes = known$3.get(key);
	if (!boxes) known$3.set(key, boxes = make());
	return boxes;
};
/**
* The boxes a block is made of. Posts and beams stretch to meet their neighbours, fences, walls and glass join up with
* what's beside them, and stairs turn corners.
*/
function boxesAt(world, x, y, z, form = world.form(x, y, z)) {
	if (form === 0) return FULL$3;
	const name = SHAPES$2[shapeOf(form)] ?? "full";
	if (name === "stairs") return stairsAt(world, x, y, z, form);
	/** How far to stretch on each side: nothing unless there's something to reach. -1 where there's nothing at all. */
	const gaps = GRIPS[form].map((grip, side) => {
		if (!grip.reaches) return -1;
		const [dx, dy, dz] = SIDE[side];
		if (!world.joinable(x + dx, y + dy, z + dz)) return -1;
		const next = world.form(x + dx, y + dy, z + dz);
		return joins(form, next, side) ? GRIPS[next][side ^ 1].inset : -1;
	});
	if (FITTING[form]) {
		const side = HUNG.includes(name) ? SIDE_OF_WAY[wayOf(form) + 2 & 3] : isFlipped(form) ? 2 : 3;
		const by = Math.max(0, gaps[side]) * (side & 1 ? -1 : 1);
		return remember(`${form},${side},${by}`, () => place(BASE[name], form).map((box) => box.map((v, i) => i % 3 === side >> 1 ? v + by : v)));
	}
	const arms = ARMS[name];
	if (!arms) return remember(`${form},${gaps}`, () => place(BASE[name], form).map((box) => {
		const long = [...box];
		gaps.forEach((gap, side) => {
			if (gap > 0) long[(side >> 1) + (side & 1 ? 0 : 3)] += side & 1 ? -gap : gap;
		});
		return long;
	}));
	const above = name === "wall" && world.joinable(x, y + 1, z);
	return remember(`${name},${gaps},${above}`, () => {
		const joined = SIDE_OF_WAY.map((side) => gaps[side] >= 0);
		const straight = joined.filter(Boolean).length === 2 && joined[0] === joined[2];
		const middle = BASE[name][0];
		const post = name === "fence" || !straight || above;
		const boxes = post ? [middle] : [];
		joined.forEach((yes, way) => {
			if (!yes) return;
			const gap = Math.max(0, gaps[SIDE_OF_WAY[way]]);
			for (const [x0, y0, z0, x1, y1, z1] of arms) boxes.push(spin([
				x0,
				y0,
				post || z0 > middle[5] ? z0 : 8,
				x1,
				above ? 16 : y1,
				z1 === 16 ? 16 + gap : z1
			], way));
		});
		return boxes;
	});
}
var LOW = [
	0,
	0,
	0,
	16,
	8,
	16
];
var turned$2 = (way) => way + 4 & 3;
function stairsAt(world, x, y, z, form) {
	const way = wayOf(form);
	/** The stairs on one side of here, if they're the same way up. Otherwise -1. */
	const beside = (to) => {
		const [dx, dz] = WAYS$1[turned$2(to)];
		const next = world.form(x + dx, y, z + dz);
		return shapeOf(next) === SHAPE.stairs && isFlipped(next) === isFlipped(form) ? wayOf(next) : -1;
	};
	let corner = "";
	const [back, front] = [beside(way + 2), beside(way)];
	const across = (other) => other >= 0 && (other - way) % 2 !== 0;
	if (across(back) && beside(back) !== way) corner = turned$2(back - way) === 1 ? "out east" : "out west";
	else if (across(front) && beside(front + 2) !== way) corner = turned$2(front - way) === 1 ? "in west" : "in east";
	return remember(`stairs ${form} ${corner}`, () => {
		return place([LOW, ...corner === "out east" ? [[
			0,
			8,
			0,
			8,
			16,
			8
		]] : corner === "out west" ? [[
			8,
			8,
			0,
			16,
			16,
			8
		]] : corner === "in west" ? [[
			0,
			8,
			0,
			16,
			16,
			8
		], [
			0,
			8,
			8,
			8,
			16,
			16
		]] : corner === "in east" ? [[
			0,
			8,
			0,
			16,
			16,
			8
		], [
			8,
			8,
			8,
			16,
			16,
			16
		]] : [[
			0,
			8,
			0,
			16,
			16,
			8
		]]], form);
	});
}
// src/world/kit/convert.ts
/** Materials with another name in the game, or that share one. Anything else keeps its name. */
var MATERIALS = {
	oakPlank: "wood",
	pinePlank: "pineWood",
	olivePlank: "oliveWood",
	sprucePlank: "spruceWood",
	acaciaPlank: "acaciaWood",
	hardwoodPlank: "hardwood",
	limeRock: "limestone",
	graniteRock: "rock",
	paleRock: "paleStone",
	basaltRock: "basalt",
	redRock: "redStone",
	sandRock: "sandstone",
	ochreRock: "ochre",
	mossRock: "mossStone",
	iceBlock: "ice",
	snowTop: "snowCover",
	ironStuds: "iron",
	window: "glass",
	windowDark: "glass",
	red: "redCloth",
	blue: "blueCloth",
	green: "greenCloth",
	gold: "goldCloth",
	black: "blackCloth",
	cream: "creamCloth",
	rugRed: "redCloth",
	rope: "hide",
	target: "hay",
	arrowTarget: "hay",
	cabbage: "crop",
	flame: "lantern",
	glow: "lantern",
	books: "crate",
	map: "hide"
};
var nameOf = (material) => {
	let name = material.split("+")[0];
	if (MATERIALS[name]) return MATERIALS[name];
	const banner = /^banner(Red|Blue|Green|Gold|Black)/.exec(name);
	if (banner) return `${banner[1].toLowerCase()}Cloth`;
	name = name.replace(/Old$/, "").replace(/Rings$/, "Log").replace(/Board$/, "PlankDark").replace(/(BrickMoss|BrickCracked|DarkSmooth|Dark)$/, (end) => end === "DarkSmooth" ? "Smooth" : "Brick").replace(/Carved$/, "Smooth");
	if (/PlankBrick$/.test(name)) name = name.replace(/Brick$/, "Dark");
	name = MATERIALS[name] ?? name;
	if (!(name in BLOCK)) name = name.replace(/Moss$/, "");
	if (!(name in BLOCK)) throw new Error(`The game has no block for ${material}`);
	return name;
};
var SHAPES$1 = {
	cube: "full",
	path: "full",
	stake: "full",
	slab: "slab",
	slabTop: "slab",
	stairs: "stairs",
	stairsTop: "stairs",
	lying: "lying",
	layer: "layer",
	rug: "layer",
	fence: "fence",
	wall: "wall",
	pane: "pane",
	post: "post",
	tip: "tip",
	pyramid: "tip",
	pole: "pole",
	finial: "pole",
	rod: "rod",
	beam: "beam",
	brace: "bracket",
	panel: "panel",
	door: "panel",
	cloth: "panel",
	ladder: "ladder",
	flag: "sheet",
	sail: "sheet",
	plant: "full",
	half: "half",
	shutter: "half",
	braceLeft: "braceLeft",
	braceRight: "braceRight",
	cross: "cross",
	stud: "stud",
	lamp: "lantern",
	hanging: "lantern",
	torch: "lantern",
	candle: "lantern",
	branch: "lantern",
	sconce: "lantern",
	table: "table",
	desk: "table",
	chair: "seat",
	throne: "seat",
	bench: "seat",
	stool: "seat",
	shelf: "shelf",
	arms: "shelf",
	bedHead: "bed",
	bedFoot: "bed",
	chest: "chest",
	small: "chest",
	keg: "chest",
	armour: "chest",
	pot: "chest",
	cauldron: "chest",
	box: "chest",
	sill: null
};
var LIGHTS = /* @__PURE__ */ new Set(["lantern"]);
/** These face across their way in the game. */
var ACROSS = /* @__PURE__ */ new Set(["flag", "door"]);
var UPSIDE_DOWN = /* @__PURE__ */ new Set([
	"slabTop",
	"stairsTop",
	"hanging"
]);
/** Whole blocks of these are only ever used as a shape in the kit, so they'd look odd as one. */
var THIN = /* @__PURE__ */ new Set(["lantern"]);
var known$2 = /* @__PURE__ */ new Map();
/** What the game stores for one block of a plan, turned by `turned` quarter turns, or null to leave it out. */
function stored(kind, turned = 0) {
	const key = `${kind.block}/${kind.shape}/${kind.way + turned & 3}${kind.braced ? "b" : ""}`;
	let found = known$2.get(key);
	if (found === void 0) known$2.set(key, found = convert(kind, kind.way + turned & 3));
	return found;
}
function convert({ block: material, shape, braced }, way) {
	const into = SHAPES$1[shape];
	if (into === null) return null;
	let name = LIGHTS.has(into) ? "lantern" : nameOf(material);
	if (braced && name !== "iron") name = /Rough|Brick|Smooth|Small/.test(name) ? "strappedStone" : "strappedTimber";
	if ((into === "rod" || into === "pole") && name.endsWith("Timber")) name = name.replace("Timber", "Log");
	const thin = THIN.has(name) && into === "full";
	const form = thin ? formOf(SHAPE.lantern) : formOf(SHAPE[into], ACROSS.has(shape) ? way + 1 & 3 : way, UPSIDE_DOWN.has(shape));
	return {
		block: BLOCK[name],
		form: into === "full" && !thin ? 0 : form
	};
}
// src/world/kit/grid.ts
var WAYS = [
	[0, 1],
	[1, 0],
	[0, -1],
	[-1, 0]
];
var turn = (way, by) => ((way + by) % 4 + 4) % 4;
/** A build: blocks at whole-number places. y 0 is the first layer above the ground. */
var Build = class Build {
	cells = /* @__PURE__ */ new Map();
	/** The height of natural ground at each place, if this stands on real land. Everything below it is solid. */
	land;
	/** Places that were cleared on purpose, such as a cellar, if anyone needs to know. */
	cut;
	static key(x, y, z) {
		return ((x + 512) * 1024 + (z + 512)) * 256 + (y + 64);
	}
	static place(key) {
		const y = key % 256 - 64;
		const flat = Math.floor(key / 256);
		return [
			Math.floor(flat / 1024) - 512,
			y,
			flat % 1024 - 512
		];
	}
	get(x, y, z) {
		return this.cells.get(Build.key(x, y, z));
	}
	has(x, y, z) {
		return this.cells.has(Build.key(x, y, z));
	}
	put(x, y, z, block, shape = "cube", way = 0) {
		const key = Build.key(Math.round(x), Math.round(y), Math.round(z));
		this.cells.set(key, {
			block,
			shape,
			way: turn(way, 0)
		});
		this.cut?.delete(key);
		return this;
	}
	/** Only where there's nothing yet. */
	add(x, y, z, block, shape = "cube", way = 0) {
		return this.has(x, y, z) ? this : this.put(x, y, z, block, shape, way);
	}
	/** Puts iron straps on a block, if there is one, so it reaches as far as iron. */
	strap(x, y, z) {
		const key = Build.key(x, y, z);
		const kind = this.cells.get(key);
		if (kind) this.cells.set(key, {
			...kind,
			braced: true
		});
		return this;
	}
	clear(x, y, z) {
		const key = Build.key(x, y, z);
		this.cells.delete(key);
		this.cut?.add(key);
		return this;
	}
	box([x0, y0, z0], [x1, y1, z1], block) {
		for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
			const what = typeof block === "string" ? block : block(x, y, z);
			if (what) this.put(x, y, z, what);
		}
		return this;
	}
	hollow([x0, y0, z0], [x1, y1, z1]) {
		for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.clear(x, y, z);
		return this;
	}
	/** Copies another build in, turned by quarter turns about its own middle line. `over` false keeps what's here. */
	join(other, x, y, z, by = 0, over = true) {
		for (const [key, kind] of other.cells) {
			let [ox, oy, oz] = Build.place(key);
			for (let i = 0; i < turn(by, 0); i++) [ox, oz] = [oz, -ox];
			if (kind.block === "air") {
				if (over) this.clear(x + ox, y + oy, z + oz);
				continue;
			}
			if ((!over || kind.shape === "sill") && this.has(x + ox, y + oy, z + oz)) continue;
			this.put(x + ox, y + oy, z + oz, kind.block, kind.shape, kind.way + by);
			if (kind.braced) this.strap(x + ox, y + oy, z + oz);
		}
		return this;
	}
	bounds() {
		const low = [
			1e400,
			1e400,
			1e400
		];
		const high = [
			-1e400,
			-1e400,
			-1e400
		];
		for (const key of this.cells.keys()) Build.place(key).forEach((v, i) => {
			low[i] = Math.min(low[i], v);
			high[i] = Math.max(high[i], v);
		});
		return {
			low,
			high
		};
	}
};
/** The same place always gives the same number from 0 to 1. */
function chance(x, y, z, salt = 0) {
	let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274, 0x7fffffef) ^ Math.imul(z + 9187, 374761393) ^ Math.imul(salt + 77, 0x41c64e6d);
	h = Math.imul(h ^ h >>> 13, 0x4bf19f61);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967296;
}
/** Smooth random patches about `size` blocks across, from 0 to 1. */
function patchy(x, y, z, size, salt = 0) {
	const [fx, fy, fz] = [
		x / size,
		y / size,
		z / size
	];
	const [ix, iy, iz] = [
		Math.floor(fx),
		Math.floor(fy),
		Math.floor(fz)
	];
	const ease = (t) => t * t * (3 - 2 * t);
	const [tx, ty, tz] = [
		ease(fx - ix),
		ease(fy - iy),
		ease(fz - iz)
	];
	let sum = 0;
	for (let i = 0; i < 8; i++) {
		const [a, b, c] = [
			i & 1,
			i >> 1 & 1,
			i >> 2
		];
		sum += chance(ix + a, iy + b, iz + c, salt) * (a ? tx : 1 - tx) * (b ? ty : 1 - ty) * (c ? tz : 1 - tz);
	}
	return sum;
}
// src/world/kit/parts.ts
/** The way that points most nearly in this direction. */
var facing = (dx, dz) => Math.abs(dx) > Math.abs(dz) ? dx > 0 ? 1 : 3 : dz > 0 ? 0 : 2;
/** All the places in a disc, with how far out they are. */
function disc(r) {
	const out = [];
	const n = Math.ceil(r);
	for (let x = -n; x <= n; x++) for (let z = -n; z <= n; z++) {
		const d = Math.hypot(x, z);
		if (d <= r + .3) out.push({
			x,
			z,
			d
		});
	}
	return out;
}
/** Only the rim of a disc, in order round it. */
var rim = (r) => disc(r).filter(({ x, z }) => WAYS.some(([dx, dz]) => Math.hypot(x + dx, z + dz) > r + .3)).sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));
/**
* Lays a roof over a smooth shape. `height` gives the surface at any place, or null where there's no roof. Every step
* down becomes a stair, and the layer is always thick enough to hold together.
*/
function roof(b, [x0, z0], [x1, z1], height, cover, { snow = false, over = false, open = false } = {}) {
	const at = (x, z) => {
		const h = height(x, z);
		return h === null ? null : Math.round(h * 2) / 2;
	};
	const edges = [];
	for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
		const h = at(x, z);
		if (h === null) continue;
		const block = typeof cover === "string" ? cover : cover(x, z);
		let [low, way] = [1e400, 0];
		WAYS.forEach(([dx, dz], w) => {
			const n = at(x + dx, z + dz);
			if (n !== null && n < low) [low, way] = [n, w];
		});
		WAYS.forEach(([dx, dz], w) => {
			if (at(x + dx, z + dz) === null && h - 1 < low) [low, way] = [h - 1, w];
		});
		const top = Math.ceil(h) - 1;
		const put = over ? b.put.bind(b) : b.add.bind(b);
		const drop = h - low;
		const shape = h % 1 ? "slab" : drop >= 1 ? "stairs" : "cube";
		put(x, top, z, block, shape, way);
		let under = block;
		if (snow && block !== "snowTop" && !(typeof cover === "function" && !/^(shakes|slate|thatch|bark|terr|clay)/.test(block)) && chance(x >> 1, 9, z >> 1) > .1) {
			if (shape === "cube") b.add(x, top + 1, z, "snowTop", "layer");
			else b.put(x, top, z, "snowTop", shape, way);
			under = "snowTop";
		}
		const [ex, ez] = WAYS[way];
		if (at(x + ex, z + ez) === null && WAYS.some(([dx, dz]) => {
			const n = at(x + dx, z + dz);
			return n !== null && Math.ceil(n) - 1 === top && n >= h;
		})) continue;
		for (let y = top - 1; y >= Math.min(top - 1, open && drop > 3.5 ? top - 1 : Math.ceil(low) - 1); y--) put(x, y, z, y > low - .6 && drop > 1 ? under : block);
		if (WAYS.some(([dx, dz]) => at(x + dx, z + dz) === null)) edges.push([
			x,
			top - 1,
			z
		]);
	}
	for (const [x, y, z] of edges) if (!b.has(x, y - 1, z) && !WAYS.some(([dx, dz]) => b.has(x + dx, y, z + dz))) b.clear(x, y, z);
}
/** Timber posts under a roof, every few blocks, from `from` up to the covering. They carry it, and make an attic look real. */
function props(b, [x0, z0], [x1, z1], from, height, every, [mx, mz], block, allowed = () => true) {
	for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
		if ((x - mx) % every || (z - mz) % every || !allowed(x, z)) continue;
		const h = height(x, z);
		if (h === null) continue;
		for (let y = from; y < Math.ceil(h) - 1; y++) b.add(x, y, z, block);
	}
}
/** Iron-strapped tie beams across a floor, every few blocks each way. They let a room go without posts. */
function joists(b, [x0, z0], [x1, z1], y, [mx, mz], every, block, ways = "both") {
	for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
		const [alongX, alongZ] = [(z - mz) % every === 0 && ways !== "z", (x - mx) % every === 0 && ways !== "x"];
		if (alongX || alongZ) b.put(x, y, z, block, "lying", alongX ? 1 : 0).strap(x, y, z);
	}
}
/** A flag streaming from a pole, two blocks deep and three long. */
function pennant(b, x, y, z, s) {
	for (const [i, h] of [
		[1, 0],
		[1, 1],
		[2, 0],
		[2, 1],
		[3, 1]
	]) b.put(x + i, y + h, z, s.flag, "flag", 1);
}
/** A banner `out` blocks from x, z, on the side that faces `way`. */
function hang(b, x, y, z, out, way, s) {
	const [dx, dz] = WAYS[turn(way, 0)];
	b.put(x + dx * out, y, z + dz * out, s.banner, "cloth", way).put(x + dx * out, y - 1, z + dz * out, `${s.banner}Tail`, "cloth", way);
}
/** Walks along a straight line, giving each step and the place `side` blocks to its outer side. */
function along([ax, az], [bx, bz], out, each) {
	const n = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
	const [ox, oz] = WAYS[turn(out, 0)];
	for (let i = 0; i <= n; i++) {
		const [x, z] = [Math.round(ax + (bx - ax) * i / Math.max(1, n)), Math.round(az + (bz - az) * i / Math.max(1, n))];
		each((side) => [x + ox * side, z + oz * side], i, n);
	}
}
/** A stone curtain wall, three thick, from one place to another. `out` is the way the enemy comes from. */
function curtain(b, from, to, y, tall, out, s, { deep = 6, hoarding = false, lamps = true } = {}) {
	const stone = s.tier >= 3 ? s.smooth : s.rough;
	along(from, to, out, (place, i, last) => {
		const pier = i % 7 === 3;
		for (let side = -2; side <= 0; side++) {
			const [x, z] = place(side);
			for (let h = -deep; h < tall; h++) b.put(x, y + h, z, h === tall - 1 && s.tier >= 3 ? s.smooth : s.wall(x, y + h, z, h, tall));
			for (let h = tall; h < tall + 4; h++) b.clear(x, y + h, z);
		}
		const [x, z] = place(1);
		for (let h = -deep; h <= 1; h++) b.put(x, y + h, z, s.wall(x, y + h, z, h, tall));
		b.put(x, y + 2, z, stone, "stairs", out);
		if (pier) {
			for (let h = 2; h < tall - 3; h++) b.put(x, y + h, z, s.wall(x, y + h, z, h, tall));
			b.put(x, y + tall - 3, z, stone, "stairs", out);
		} else if (i % 7 === 6 || i % 7 === 0) {
			if (s.tier >= 3 && i % 7 === 6) {
				const [sx, sz] = place(0);
				b.clear(sx, y + tall - 5, sz).clear(sx, y + tall - 4, sz);
				b.put(x, y + tall - 6, z, s.smooth, "sill", out);
			}
		}
		b.put(x, y + tall - 1, z, s.tier >= 3 ? s.smooth : s.timber, i % 2 && s.tier < 4 ? "brace" : "stairsTop", out);
		const merlon = i % 4 < 2;
		if (!hoarding) {
			b.put(x, y + tall, z, s.tier >= 3 ? s.brick : s.rough);
			b.put(x, y + tall + 1, z, s.tier >= 3 ? s.brick : s.rough, merlon ? "cube" : "slab");
			if (merlon) b.put(x, y + tall + 2, z, stone, "slab");
		} else {
			b.put(x, y + tall, z, s.board).put(x, y + tall + 1, z, s.board, i % 4 === 1 ? "slab" : "cube");
			if (i % 4 === 3 || i === 0 || i === last) for (const side of [1, -2]) {
				const [px, pz] = place(side);
				for (let h = 0; h < 4; h++) b.put(px, y + tall + h, pz, s.timber, h && side < 0 ? "post" : "cube");
			}
			const slope = [
				[
					2,
					3,
					s.edge
				],
				[
					1,
					4,
					s.cover
				],
				[
					0,
					5,
					s.cover
				],
				[
					-1,
					5,
					s.cover
				],
				[
					-2,
					4,
					s.cover
				],
				[
					-3,
					3,
					s.edge
				]
			];
			for (const [side, h, block] of slope) {
				const [px, pz] = place(side);
				b.put(px, y + tall + h, pz, s.snow && block === s.cover ? "snowTop" : block, "stairs", side >= 0 ? out : turn(out, 2));
				if (side !== 2 && side !== -3) b.add(px, y + tall + h - 1, pz, block);
			}
		}
		const [rx, rz] = place(-2);
		if (!hoarding) b.put(rx, y + tall, rz, s.tier >= 3 ? s.smooth : s.timber, s.tier >= 3 ? "wall" : "fence");
		if (lamps && !hoarding && i % 14 === 7) b.put(rx, y + tall, rz, s.tier >= 3 ? s.smooth : s.timber, "cube").put(rx, y + tall + 1, rz, "iron", "lamp");
		if (i % 7 === 3) {
			const [px, pz] = place(-3);
			for (let h = -2; h < tall - 2; h++) b.put(px, y + h, pz, s.wall(px, y + h, pz, h, tall));
			b.put(px, y + tall - 2, pz, stone, "stairs", turn(out, 2));
		}
	});
}
/** Every block along a path of straight lines, joined side to side. */
function line(path) {
	const out = [];
	const seen = /* @__PURE__ */ new Set();
	const add = (x, z) => {
		const k = `${x},${z}`;
		if (!seen.has(k)) {
			seen.add(k);
			out.push([x, z]);
		}
	};
	for (let i = 0; i + 1 < path.length; i++) {
		let [x, z] = path[i];
		const [tx, tz] = path[i + 1];
		const [dx, dz] = [Math.abs(tx - x), Math.abs(tz - z)];
		const [sx, sz] = [Math.sign(tx - x), Math.sign(tz - z)];
		let e = dx - dz;
		add(x, z);
		while (x !== tx || z !== tz) {
			if (e * 2 > -dz && x !== tx && (e >= 0 || z === tz)) {
				e -= dz;
				x += sx;
			} else {
				e += dx;
				z += sz;
			}
			add(x, z);
		}
	}
	return out;
}
/** A window with a sill and shutters in a wall that faces `way`. x, y, z is the bottom of the glass. */
function window(b, [x, y, z], way, s, { tall = 2, wide = 1, lit = true, shutters = true, box = false } = {}) {
	const [fx, fz] = WAYS[turn(way, 0)];
	const [sx, sz] = WAYS[turn(way, 1)];
	for (let i = 0; i < wide; i++) {
		const [px, pz] = [x + sx * i, z + sz * i];
		for (let h = 0; h < tall; h++) b.put(px, y + h, pz, lit ? "window" : "windowDark", "pane");
		b.add(px + fx, y - 1, pz + fz, box ? s.plankDark : s.timber, box ? "box" : "sill", way);
		if (box) b.add(px + fx, y, pz + fz, "redFlowers", "plant");
	}
	if (shutters) for (const i of [-1, wide]) for (let h = 0; h < tall; h++) {
		const [px, pz] = [x + sx * i, z + sz * i];
		const wall = b.get(px, y + h, pz);
		if (wall?.shape === "half") b.put(px, y + h, pz, `${wall.block}+${s.board}`, "shutter", way);
		else b.add(px + fx, y + h, pz + fz, s.board, "panel", way);
	}
}
/** A lantern hanging from a bracket on a wall that faces `way`. */
function bracket(b, [x, y, z], way) {
	const [fx, fz] = WAYS[turn(way, 0)];
	b.put(x + fx, y + 1, z + fz, "iron", "rod", way).put(x + fx, y, z + fz, "iron", "hanging", way);
}
// src/world/kit/rooms.ts
function furnish(b, room, use, s, salt = 1) {
	const { x0, z0, x1, z1, y, high = 4, door, through } = room;
	if (x1 - x0 < 2 || z1 - z0 < 2) return;
	const blanket = `${s.plankDark}+${s.flag}`;
	const [midX, midZ] = [Math.round((x0 + x1) / 2), Math.round((z0 + z1) / 2)];
	let roll = 0;
	const random = () => chance(x0 * 31 + roll++, y, z0 * 17 + z1, salt);
	const ways = [door, through].filter((way) => !!way);
	const free = (x, z, h = 0) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && !b.has(x, y + h, z) && !ways.some((way) => Math.abs(x - way[0]) <= 1 && Math.abs(z - way[1]) <= 2) && !WAYS.some(([dx, dz]) => b.get(x + dx, y, z + dz)?.block === "embers");
	const put = (x, h, z, block, shape = "cube", way = 0) => b.put(x, y + h, z, block, shape, way);
	/** Every place along the walls, with the way that faces into the room, in a shuffled order. */
	const walls = [];
	for (let x = x0; x <= x1; x++) walls.push({
		x,
		z: z0,
		way: 0
	}, {
		x,
		z: z1,
		way: 2
	});
	for (let z = z0 + 1; z < z1; z++) walls.push({
		x: x0,
		z,
		way: 1
	}, {
		x: x1,
		z,
		way: 3
	});
	walls.sort((p, q) => chance(p.x, 1, p.z, salt) - chance(q.x, 1, q.z, salt));
	/** Puts something against a wall, if there's room. `wide` is along the wall and `deep` is out from it. */
	const against = (wide, deep, place, tall = 1, hung = false) => {
		for (const { x, z, way } of walls) {
			const [fx, fz] = WAYS[way];
			const [sx, sz] = WAYS[turn(way, 1)];
			const at = (along, out) => [x + sx * along + fx * out, z + sz * along + fz * out];
			let room = true;
			for (let i = 0; i < wide && room; i++) for (let k = 0; k < deep && room; k++) for (let h = 0; h < tall; h++) if (!free(...at(i, k), h) || hung && !k && !b.has(x + sx * i - fx, y + h, z + sz * i - fz)) room = false;
			if (!room) continue;
			place(at, way);
			return true;
		}
		return false;
	};
	const bed = () => against(1, 2, (at, way) => {
		const [[hx, hz], [fx, fz]] = [at(0, 0), at(0, 1)];
		put(hx, 0, hz, blanket, "bedHead", way);
		put(fx, 0, fz, blanket, "bedFoot", way);
	});
	const bunk = () => against(1, 2, (at, way) => {
		for (const h of [0, 1]) {
			const [[hx, hz], [fx, fz]] = [at(0, 0), at(0, 1)];
			put(hx, h, hz, blanket, "bedHead", way);
			put(fx, h, fz, blanket, "bedFoot", way);
		}
	}, 2);
	const chest = () => against(1, 1, (at, way) => {
		const [x, z] = at(0, 0);
		put(x, 0, z, s.plank, "chest", way);
	});
	const shelves = (wide = 2) => against(wide, 1, (at, way) => {
		for (let i = 0; i < wide; i++) for (let h = 0; h < Math.min(2, high - 1); h++) {
			const [x, z] = at(i, 0);
			put(x, h, z, s.plankDark, "shelf", way);
		}
	}, 2, true);
	const armour = () => against(1, 1, (at, way) => {
		const [x, z] = at(0, 0);
		put(x, 0, z, s.timber, "armour", way);
	}, 2);
	const arms = () => against(1, 1, (at, way) => {
		const [x, z] = at(0, 0);
		put(x, 0, z, s.plankDark, "chest", way);
		put(x, 1, z, s.board, "arms", way);
	}, 2, true);
	const barrels = () => against(1, 1, (at) => {
		const [x, z] = at(0, 0);
		put(x, 0, z, random() < .5 ? "barrel" : "crate");
		if (random() < .4 && !b.has(x, y + 1, z)) put(x, 1, z, "crate", "small");
	});
	const keg = () => against(1, 1, (at, way) => {
		const [x, z] = at(0, 0);
		put(x, 0, z, "barrel", "keg", way);
	});
	const desk = (wide = 1) => against(wide, 2, (at, way) => {
		for (let i = 0; i < wide; i++) {
			const [x, z] = at(i, 0);
			put(x, 0, z, s.plank, "desk", way);
		}
		const [cx, cz] = at(0, 1);
		put(cx, 0, cz, s.plankDark, "chair", turn(way, 2));
		const [lx, lz] = at(wide - 1, 0);
		put(lx, 1, lz, "cream", "candle");
	}, 2);
	/** A stone fireplace with a hood, and a pot on the fire. */
	const hasFire = () => {
		for (let x = x0 - 1; x <= x1 + 1; x++) for (let z = z0 - 1; z <= z1 + 1; z++) if (b.get(x, y, z)?.block === "embers") return true;
		return false;
	};
	const hearth = () => !hasFire() && against(3, 1, (at, way) => {
		for (let i = 0; i < 3; i++) {
			const [x, z] = at(i, 0);
			put(x, 0, z, i === 1 ? "embers" : s.rough, i === 1 ? "slab" : "cube");
			if (i !== 1) put(x, 1, z, s.rough);
			else put(x, 1, z, "iron", "cauldron");
			for (let h = 2; h < high; h++) put(x, h, z, h === 2 ? s.smooth : s.rough, h === 2 ? "stairsTop" : "cube", way);
		}
	}, 2);
	const rug = (w = 1, d = 1) => {
		for (let i = -w; i <= w; i++) for (let k = -d; k <= d; k++) if (free(midX + i, midZ + k)) put(midX + i, 0, midZ + k, "rugRed", "rug");
	};
	/** A table with seats down both sides. */
	const table = (x, z, long, along, seat) => {
		const cells = Array.from({ length: long }, (_, i) => along === "x" ? [x + i, z] : [x, z + i]);
		if (!cells.every(([cx, cz]) => free(cx, cz) || b.get(cx, y, cz)?.shape === "rug")) return false;
		cells.forEach(([cx, cz], i) => {
			put(cx, 0, cz, s.plank, "table");
			if (i % 3 === 1 || long === 1) put(cx, 1, cz, "cream", "candle");
			else if (chance(cx, 2, cz, salt) < .35) put(cx, 1, cz, "brass", "pot");
			for (const e of [-1, 1]) {
				const [px, pz] = along === "x" ? [cx, cz + e] : [cx + e, cz];
				if (free(px, pz) || b.get(px, y, pz)?.shape === "rug") put(px, 0, pz, s.plankDark, seat, along === "x" ? e > 0 ? 2 : 0 : e > 0 ? 3 : 1);
			}
		});
		return true;
	};
	const chandelier = (x, z) => {
		let top = y + 3;
		while (top < y + 14 && !b.has(x, top, z)) top++;
		if (high < 4 || top === y + 14 || [1, 2].some((h) => b.has(x, top - h, z))) return;
		const at = Math.max(y + 2, Math.min(top - 1, y + 4));
		for (let h = at; h < top; h++) b.put(x, h, z, "iron", "pole");
		WAYS.forEach(([dx, dz], way) => {
			if (!b.has(x + dx, at, z + dz)) b.put(x + dx, at, z + dz, "iron", "branch", way);
		});
	};
	const wallLamp = () => {
		for (const { x, z, way } of walls) if (free(x, z, 2) && !b.has(x, y + 1, z) && b.has(x - WAYS[way][0], y + 2, z - WAYS[way][1])) {
			b.put(x, y + 2, z, "iron", "sconce", way);
			return;
		}
	};
	const size = (x1 - x0 + 1) * (z1 - z0 + 1);
	const many = (n, make) => {
		for (let i = 0; i < n; i++) make();
	};
	const longways = x1 - x0 > z1 - z0 ? "x" : "z";
	switch (use) {
		case "home":
			hearth();
			rug(1, 1);
			table(midX - (longways === "x" ? 1 : 0), midZ - (longways === "z" ? 1 : 0), 2, longways, "chair");
			shelves(2);
			chest();
			barrels();
			if (size > 40) {
				desk();
				shelves(2);
			}
			wallLamp();
			break;
		case "bedroom":
			many(size > 60 ? 3 : 2, () => {
				bed();
				chest();
			});
			rug(1, 1);
			desk();
			shelves(2);
			wallLamp();
			break;
		case "barracks":
			many(Math.min(9, Math.floor(size / 11)), bunk);
			many(3, chest);
			arms();
			arms();
			armour();
			armour();
			table(midX, midZ - 1, 3, "z", "bench");
			wallLamp();
			wallLamp();
			break;
		case "tavern":
			hearth();
			many(3, keg);
			many(2, barrels);
			for (let i = x0 + 2; i <= x1 - 3; i += 5) for (const k of z1 - z0 > 6 ? [midZ - 2, midZ + 2] : [midZ]) table(i, k, 3, "x", "bench");
			shelves(2);
			chandelier(midX, midZ);
			wallLamp();
			wallLamp();
			break;
		case "hall":
			for (const e of longways === "z" ? [midX - 2, midX + 2] : [midX]) table(e, z0 + 5, Math.max(3, z1 - z0 - 8), "z", "bench");
			for (let z = z0 + 3; z <= z1 - 1; z++) if (free(midX, z)) put(midX, 0, z, s.flag, "rug");
			put(midX, 0, z0 + 1, "brass", "throne", 0);
			for (const e of [-2, 2]) {
				if (free(midX + e, z0 + 1)) put(midX + e, 0, z0 + 1, s.timber, "armour", 0);
				b.add(midX + e, y + 3, z0, s.banner, "cloth", 0);
				b.add(midX + e, y + 2, z0, `${s.banner}Tail`, "cloth", 0);
			}
			for (let z = z0 + 4; z < z1; z += 6) chandelier(midX, z);
			many(4, arms);
			hearth();
			break;
		case "throne":
			put(midX, 0, z0 + 1, "brass", "throne", 0);
			for (let z = z0 + 2; z <= z1; z++) if (free(midX, z)) put(midX, 0, z, s.flag, "rug");
			for (const e of [-2, 2]) {
				for (let z = z0 + 3; z < z1 - 1; z += 3) if (free(midX + e, z)) put(midX + e, 0, z, s.timber, "armour", e > 0 ? 3 : 1);
				b.add(midX + e, y + 4, z0, s.banner, "cloth", 0);
				b.add(midX + e, y + 3, z0, `${s.banner}Tail`, "cloth", 0);
			}
			chandelier(midX, midZ);
			many(3, arms);
			hearth();
			wallLamp();
			wallLamp();
			break;
		case "maps":
			for (let i = -1; i <= 1; i++) for (let k = 0; k <= 1; k++) if (free(midX + i, midZ + k)) put(midX + i, 0, midZ + k, s.plank, "desk");
			b.add(midX + 1, y + 1, midZ, "cream", "candle");
			for (const [i, k, w] of [
				[
					-2,
					0,
					1
				],
				[
					2,
					1,
					3
				],
				[
					0,
					-1,
					0
				],
				[
					0,
					2,
					2
				]
			]) if (free(midX + i, midZ + k)) put(midX + i, 0, midZ + k, s.plankDark, "chair", w);
			many(4, () => shelves(2));
			chest();
			chandelier(midX, midZ);
			wallLamp();
			break;
		case "treasury":
			many(6, chest);
			many(3, () => against(1, 1, (at) => {
				const [x, z] = at(0, 0);
				put(x, 0, z, "brass", random() < .5 ? "small" : "slab");
			}));
			many(3, arms);
			many(2, armour);
			rug(1, 1);
			if (free(midX, midZ) || b.get(midX, y, midZ)?.shape === "rug") put(midX, 0, midZ, "brass", "pyramid");
			wallLamp();
			break;
		case "store":
			many(Math.floor(size / 5), barrels);
			many(3, chest);
			shelves(3);
			many(2, keg);
			wallLamp();
			break;
		case "kitchen":
			hearth();
			table(midX, midZ, 2, "x", "bench");
			many(3, barrels);
			keg();
			shelves(3);
			wallLamp();
			break;
		case "lookout":
			chest();
			barrels();
			against(1, 1, (at) => {
				const [x, z] = at(0, 0);
				put(x, 0, z, s.plank, "stool");
			});
			arms();
			break;
		case "chief":
			rug(1, 2);
			bed();
			bed();
			chest();
			chest();
			armour();
			arms();
			table(midX, midZ, 1, "x", "chair");
	}
}
/** A ladder up through the floors, against a post or wall. Opens a hole in each floor it passes. */
function climb(b, x, z, from, to, way, s) {
	for (let y = from; y <= to; y++) b.put(x, y, z, s.timber, "ladder", way);
}
// src/world/kit/buildings.ts
/**
* Timber-framed floors with a steep roof, standing on whatever is below `y`. Posts and beams stand a block proud of the
* walls between them. a and c are how far it reaches each way from the middle. Returns the height of the ridge.
*/
function framed(b, x, y, z, a, c, s, { floors = 1, ridge = "z", pitch = 1, over = 2, dormers = [], attic = true, lit = .7, boxes = false } = {}) {
	const post = (i, n) => (i + n) % 4 === 0 || Math.abs(i) === n;
	const sides = [
		[
			0,
			a,
			c
		],
		[
			2,
			a,
			c
		],
		[
			1,
			c,
			a
		],
		[
			3,
			c,
			a
		]
	];
	const STOREY = 5;
	for (let f = 0; f < floors; f++) {
		const base = y + f * STOREY;
		for (let i = -a + 1; i < a; i++) for (let k = -c + 1; k < c; k++) {
			b.put(x + i, base, z + k, s.plank);
			for (let h = 1; h < STOREY; h++) b.clear(x + i, base + h, z + k);
		}
		for (const [way, n, reach] of sides) {
			const [fx, fz] = WAYS[way];
			const [sx, sz] = WAYS[turn(way, 1)];
			const at = (i) => [x + sx * i + fx * reach, z + sz * i + fz * reach];
			for (let i = -n; i <= n; i++) {
				const [px, pz] = at(i);
				b.put(px, base, pz, s.timber, "lying", turn(way, 1));
				for (let h = 1; h < STOREY; h++) if (post(i, n)) b.put(px, base + h, pz, s.timber);
				else b.put(px, base + h, pz, s.fill, "half", way);
			}
			for (let i = -n; i < n; i += 4) {
				const [px, pz] = at(i + 2);
				const brace = `${s.fill}+${s.timber}`;
				if ((i / 4 + way % 2 + f) % 2 === 0 || n <= 4) {
					window(b, [
						px,
						base + 2,
						pz
					], way, s, {
						lit: chance(px, base, pz, 21) < lit,
						box: boxes && f === 0 && chance(px, 7, pz) < .6
					});
					for (const k of [
						1,
						2,
						3
					]) {
						const [qx, qz] = at(i + k);
						b.put(qx, base + 1, qz, brace, k === 2 ? "stud" : k === 1 ? "braceLeft" : "braceRight", way);
					}
				} else {
					for (const k of [1, 3]) {
						const [qx, qz] = at(i + k);
						for (const h of [
							1,
							2,
							3,
							4
						]) b.put(qx, base + h, qz, brace, k === 1 === (h % 2 === 1) ? "braceLeft" : "braceRight", way);
					}
					for (const h of [
						1,
						2,
						3,
						4
					]) b.put(px, base + h, pz, brace, "stud", way);
				}
			}
		}
	}
	const eaves = y + floors * STOREY;
	for (const [way, n, reach] of sides) {
		const [fx, fz] = WAYS[way];
		const [sx, sz] = WAYS[turn(way, 1)];
		for (let i = -n; i <= n; i++) b.put(x + sx * i + fx * reach, eaves, z + sz * i + fz * reach, s.timber, "lying", turn(way, 1));
	}
	for (let i = -a + 1; i < a; i++) for (let k = -c + 1; k < c; k++) b.put(x + i, eaves, z + k, s.plank);
	const [half, long] = ridge === "z" ? [a, c] : [c, a];
	const wide = half + over;
	const end = long + (over > 1 ? 2 : 1);
	const climb = (t) => t < 2 ? t * .5 : .5 + (t - 1) * pitch;
	const main = (u, v) => Math.abs(u) > wide || Math.abs(v) > end ? null : eaves + .5 + climb(wide - Math.abs(u));
	const top = eaves + .5 + climb(wide);
	const peakOf = Math.min(top, eaves + 7.5);
	const front = half - 1;
	const dorm = (u, v) => {
		if (Math.abs(u) > front + 1) return null;
		let best = null;
		for (const d of dormers) if (Math.abs(v - d) <= 3) best = Math.max(best ?? -1e400, peakOf - Math.abs(v - d));
		return best;
	};
	const height = (px, pz) => {
		const [u, v] = ridge === "z" ? [px - x, pz - z] : [pz - z, px - x];
		return main(u, v);
	};
	const dormers2 = (px, pz) => {
		const [u, v] = ridge === "z" ? [px - x, pz - z] : [pz - z, px - x];
		const [m, d] = [main(u, v), dorm(u, v)];
		return m !== null && d !== null && d > m + .4 ? d : null;
	};
	const reach = Math.max(wide, end) + 1;
	const spot = (u, h, v) => ridge === "z" ? [
		x + u,
		h,
		z + v
	] : [
		x + v,
		h,
		z + u
	];
	const put = (u, h, v, block, shape = "cube", way = 0) => ridge === "z" ? b.put(x + u, h, z + v, block, shape, way) : b.put(x + v, h, z + u, block, shape, turn(way, 1));
	const facingEnd = (e) => (e > 0 ? 0 : 2) + (ridge === "z" ? 0 : 1);
	for (const e of [-1, 1]) for (let u = -half; u <= half; u++) {
		const under = Math.floor(main(u, 0)) - 1;
		for (let h = eaves + 1; h < under; h++) {
			const beam = (h - eaves) % 5 === 0;
			if (beam) put(u, h, e * long, s.timber, "lying", 1);
			else if (u % 4 === 0 || h === under - 1) put(u, h, e * long, s.timber);
			else put(u, h, e * long, `${s.fill}+${s.timber}`, Math.abs(u) % 4 === 2 ? "half" : (u % 4 + 4) % 4 === 1 ? "braceLeft" : "braceRight", ridge === "z" ? facingEnd(e) : facingEnd(e) - 1);
			if (!beam && Math.abs(u) % 4 === 2 && h < under - 1) put(u, h, e * long, s.fill, "half", ridge === "z" ? facingEnd(e) : facingEnd(e) - 1);
		}
	}
	if (attic && half >= 4) for (const e of [-1, 1]) for (let h = eaves + 2; h < eaves + 4; h++) put(0, h, e * long, "window", "pane");
	for (const d of dormers) for (const e of [-1, 1]) for (let v = -2; v <= 2; v++) {
		const from = Math.floor(main(front, 0)) - 2;
		for (let h = from; h < Math.floor(peakOf) - Math.abs(v) - 1; h++) {
			const glass = v === 0 && h > from + 1 && h < Math.floor(peakOf) - 2;
			put(e * front, h, d + v, glass ? "window" : Math.abs(v) === 1 ? s.fill : s.timber, glass ? "pane" : "cube");
		}
	}
	const uv = (px, pz) => ridge === "z" ? [px - x, pz - z] : [pz - z, px - x];
	roof(b, [x - reach, z - reach], [x + reach, z + reach], height, (px, pz) => {
		const [u, v] = uv(px, pz);
		return Math.abs(v) >= end || Math.abs(u) >= wide ? s.edge : s.tiles(px, pz);
	}, {
		snow: s.snow,
		over: true
	});
	if (dormers.length) {
		roof(b, [x - reach, z - reach], [x + reach, z + reach], dormers2, (px, pz) => Math.abs(uv(px, pz)[0]) === front + 1 ? s.edge : s.tiles(px, pz), {
			snow: s.snow,
			over: true,
			open: true
		});
		for (const d of dormers) for (const e of [-1, 1]) for (const v of [-2, 2]) for (let u = front - 1; u > 0; u--) for (let h = Math.ceil(main(u, 0)); h < Math.floor(peakOf) - 3; h++) put(e * u, h, d + v, s.fill);
	}
	const comb = Math.ceil(Math.round(top * 2) / 2) - 1;
	for (let v = -end; v <= end; v++) put(0, comb, v, s.edge).put(ridge === "z" ? x : x + v, comb + 1, ridge === "z" ? z + v : z, s.edge, "slab");
	for (const e of [-1, 1]) put(0, comb + 1, e * end, s.tier >= 3 ? "brass" : s.timber, "finial");
	const across = ridge === "z" ? "x" : "z";
	const offset = [x - a, z - c];
	for (let f = 0; f <= floors; f++) joists(b, [x - a + 1, z - c + 1], [x + a - 1, z + c - 1], y + f * STOREY, offset, 4, s.timber, across);
	for (let v = -long; v <= long; v += 4) {
		for (let h = eaves + 1; h < comb; h++) b.add(...spot(0, h, v), s.timber, Math.abs(v) === long ? "cube" : "post");
		if (half > 4 && Math.abs(v) < long) for (const u of [-4, 4]) {
			for (let h = y + 1; h < eaves; h++) if ((h - y) % STOREY) put(u, h, v, s.timber, "post");
			for (let h = eaves + 1; h < Math.floor(main(u, 0)) - 1; h++) b.add(...spot(u, h, v), s.timber, "post");
		}
	}
	for (let v = -end; v <= end; v++) b.strap(ridge === "z" ? x : x + v, comb, ridge === "z" ? z + v : z);
	return comb + 1;
}
/** A chimney with a wide hearth against an outside wall, or standing straight up through the roof. */
function chimney(b, x, z, from, to, s, smoke = false) {
	for (let y = from; y <= to; y++) for (const [dx, dz] of [
		[0, 0],
		[1, 0],
		[0, 1],
		[1, 1]
	]) b.put(x + dx, y, z + dz, s.tier >= 3 ? y > to - 2 ? s.smooth : s.wall(x + dx, y, z + dz, y - from + 4, 14) : s.wall(x + dx, y, z + dz, y - from, 20));
	for (const [dx, dz] of [
		[0, 0],
		[1, 0],
		[0, 1],
		[1, 1]
	]) b.put(x + dx, to - 1, z + dz, s.smooth).put(x + dx, to, z + dz, s.dark, (dx + dz) % 2 ? "slab" : "wall");
	if (smoke) b.put(x, to + 1, z, "embers", "slab");
	if (from === 0) {
		const side = z < 0 ? 1 : 0;
		const way = z < 0 ? 0 : 2;
		for (const dx of [0, 1]) b.put(x + dx, 0, z + side, "embers", "slab").clear(x + dx, 1, z + side).put(x + dx, 2, z + side, s.smooth, "stairsTop", way);
		b.put(x, 1, z + side, "iron", "pot");
	}
}
/** A house, tavern, barracks or manor, depending on how big it is and what's added. */
function house$1(s, { a = 4, c = 6, chimneys = [], porch = true, door = 0, use = ["home", "bedroom"], ...rest } = {}) {
	const b = new Build();
	const stone = s.tier >= 2;
	for (let x = -a; x <= a; x++) for (let z = -c; z <= c; z++) for (let y = -5; y < 0; y++) b.put(x, y, z, s.wall(x, y, z, 0, 8));
	for (let x = -a + 1; x < a; x++) for (let z = -c + 1; z < c; z++) {
		b.put(x, -1, z, s.plank);
		if (Math.abs(x) === a - 1 || Math.abs(z) === c - 1) for (let y = 0; y < 4; y++) b.put(x, y, z, stone ? s.wall(x, y, z, y + 1, 6) : s.board);
		else if (Math.min(a, c) > 4 && Math.abs(x) === 4 && (z + c) % 4 === 0) for (let y = 0; y < 4; y++) b.put(x, y, z, s.timber, "post");
	}
	for (const [way, n, reach] of [
		[
			0,
			a,
			c
		],
		[
			2,
			a,
			c
		],
		[
			1,
			c,
			a
		],
		[
			3,
			c,
			a
		]
	]) {
		const [fx, fz] = WAYS[way];
		const [sx, sz] = WAYS[turn(way, 1)];
		for (let i = -n; i <= n; i++) {
			const [x, z] = [sx * i + fx * reach, sz * i + fz * reach];
			if ((i + n) % 4 === 0 || Math.abs(i) === n) {
				for (let y = 0; y < 3; y++) b.put(x, y, z, stone ? Math.abs(i) === n && s.tier >= 3 ? s.smooth : s.wall(x, y, z, y + 1, 6) : s.log);
				b.put(x, 3, z, stone && s.tier >= 3 ? s.smooth : s.timber, Math.abs(i) === n ? "cube" : "stairsTop", way);
			} else {
				b.put(x, 0, z, stone ? s.smooth : s.timber, stone ? "stairs" : "slab", way);
				if ((i + n) % 4 === 2 && !(way === 0 && Math.abs(i - door) < 2)) window(b, [
					x - fx,
					1,
					z - fz
				], way, s, {
					lit: chance(x, 1, z, 22) < .75,
					shutters: s.tier >= 2
				});
			}
		}
	}
	for (const dx of [
		-1,
		0,
		1
	]) for (let y = 0; y < 4; y++) b.clear(door + dx, y, c);
	for (let y = 0; y < 3; y++) {
		b.put(door, y, c - 1, s.plankDark, "door", 0);
		if (y === 2) b.put(door, y, c - 1, s.timber, "slabTop");
		b.put(door - 1, y, c - 1, s.timber).put(door + 1, y, c - 1, s.timber);
	}
	b.put(door, 0, c, s.smooth, "slab").put(door, -1, c + 1, s.smooth, "slab").put(door, -1, c, s.smooth);
	bracket(b, [
		door - 2,
		2,
		c - (Math.abs(door - 2 + a) % 4 === 0 ? 0 : 1)
	], 0);
	bracket(b, [
		door + 2,
		2,
		c - (Math.abs(door + 2 + a) % 4 === 0 ? 0 : 1)
	], 0);
	const along = rest.ridge === "x" ? 0 : 1;
	const dormers = (rest.dormers ?? []).filter((d) => !chimneys.some((spot) => [0, 1].some((i) => Math.abs(spot[along] + i - d) <= 2)));
	const top = framed(b, 0, 4, 0, a, c, s, {
		floors: 1,
		...rest,
		dormers
	});
	if (porch) {
		for (const dx of [-2, 2]) {
			b.put(door + dx, -1, c + 2, s.rough);
			for (let y = 0; y < 3; y++) b.put(door + dx, y, c + 2, s.timber, "post");
		}
		roof(b, [door - 3, c + 1], [door + 3, c + 3], (x) => 6.5 - Math.abs(x - door), (x, z) => Math.abs(x - door) === 3 || z === c + 3 ? s.edge : s.tiles(x, z), {
			snow: s.snow,
			over: true
		});
		for (let dx = -2; dx <= 2; dx++) b.add(door + dx, 3, c + 2, s.timber, "lying", 1);
	}
	for (const [x, z] of chimneys) chimney(b, x, z, 0, top + 3, s);
	const corners = [1, -1].flatMap((ez) => [1, -1].map((ex) => ({
		lx: ex * ((a - 2) % 4 === 0 && (c - 2) % 4 === 0 ? a - 3 : a - 2),
		lz: -ez * (c - 2),
		ex
	})));
	const { lx, lz, ex } = corners.find((p) => !chimneys.some(([x, z]) => p.lx >= x - 1 && p.lx <= x + 2 && p.lz >= z - 1 && p.lz <= z + 2)) ?? corners[0];
	const up = ex > 0 ? 3 : 1;
	climb(b, lx, lz, 0, 4, up, s);
	furnish(b, {
		x0: -a + 2,
		z0: -c + 2,
		x1: a - 2,
		z1: c - 2,
		y: 0,
		door: [door, c - 2]
	}, use[0], s, a * 7 + c);
	for (let f = 0; f < (rest.floors ?? 1); f++) {
		if (f) climb(b, lx, lz, 4 + f * 5 - 4, 4 + f * 5, up, s);
		furnish(b, {
			x0: -a + 1,
			z0: -c + 1,
			x1: a - 1,
			z1: c - 1,
			y: 5 + f * 5,
			door: [lx, lz]
		}, use[1], s, a * 5 + c + f);
	}
	return b;
}
/** A steep roof that slopes up from all four sides, flared at the eaves. a and c include the overhang. */
function hip(b, x, y, z, a, c, s, pitch = 1.2, finial = true, posts = y + 1) {
	const climb = (t) => t < 2 ? t * .5 : .5 + (t - 1) * pitch;
	const height = (px, pz) => {
		const t = Math.min(a - Math.abs(px - x), c - Math.abs(pz - z));
		return t < 0 ? null : y + .5 + climb(t);
	};
	roof(b, [x - a, z - c], [x + a, z + c], height, (px, pz) => Math.min(a - Math.abs(px - x), c - Math.abs(pz - z)) === 0 ? s.edge : s.tiles(px, pz), { snow: s.snow });
	const peak = Math.round((y + .5 + climb(Math.min(a, c))) * 2) / 2;
	const top = Math.ceil(peak);
	props(b, [x - a + 2, z - c + 2], [x + a - 2, z + c - 2], posts, height, 4, [x, z], s.timber);
	const long = Math.abs(a - c);
	for (let i = -long; i <= long; i++) b.put(x + (a > c ? i : 0), top - 1, z + (c > a ? i : 0), s.edge).put(x + (a > c ? i : 0), top, z + (c > a ? i : 0), s.edge, "slab");
	if (finial) for (const e of long ? [-1, 1] : [0]) {
		const [px, pz] = [x + (a > c ? e * long : 0), z + (c > a ? e * long : 0)];
		b.put(px, top, pz, s.tier >= 3 ? "brass" : s.timber, "finial");
		if (s.tier >= 2 && (!long || e > 0)) {
			for (let h = 1; h < 5; h++) b.put(px, top + h, pz, "iron", "pole");
			pennant(b, px, top + 3, pz, s);
		}
	}
	return top;
}
/** Leaves grow at most this many blocks from a log, which is as far as they can hold on. See materials.json. */
var LEAF_REACH = 6;
var PARTS = {
	oak: {
		log: BLOCK.oakLog,
		leaves: BLOCK.oakLeaves
	},
	pine: {
		log: BLOCK.pineLog,
		leaves: BLOCK.pineLeaves
	},
	olive: {
		log: BLOCK.oliveLog,
		leaves: BLOCK.oliveLeaves
	},
	cypress: {
		log: BLOCK.oliveLog,
		leaves: BLOCK.cypressLeaves
	},
	spruce: {
		log: BLOCK.spruceLog,
		leaves: BLOCK.spruceLeaves
	},
	acacia: {
		log: BLOCK.acaciaLog,
		leaves: BLOCK.acaciaLeaves
	},
	palm: {
		log: BLOCK.acaciaLog,
		leaves: BLOCK.palmLeaves
	},
	hardwood: {
		log: BLOCK.hardwoodLog,
		leaves: BLOCK.hardwoodLeaves
	}
};
/**
* How far each tree's wood reaches from its trunk, counting along the grid. Trees whose wood touched would hold each
* other up when cut, so they're planted further apart than this. A slim tree is only a trunk.
*/
var WOOD_REACH = {
	oak: 3,
	pine: 0,
	olive: 2,
	cypress: 0,
	spruce: 0,
	acacia: 4,
	palm: 1,
	hardwood: 7
};
/** Trees that can also grow slim, for where there's no room for branches. */
var CAN_BE_SLIM = /* @__PURE__ */ new Set(["oak", "hardwood"]);
var SIDES$1 = [
	[1, 0],
	[0, 1],
	[-1, 0],
	[0, -1]
];
var NEXT = [
	[
		1,
		0,
		0
	],
	[
		-1,
		0,
		0
	],
	[
		0,
		0,
		1
	],
	[
		0,
		0,
		-1
	],
	[
		0,
		1,
		0
	],
	[
		0,
		-1,
		0
	]
];
var key = (x, y, z) => ((x + 16) * 64 + z + 16) * 64 + y;
/** Grows one tree. Blocks are relative to the trunk, with y 0 just above the ground. */
function growTree(tree, random, slim = false) {
	const { log, leaves } = PARTS[tree];
	const parts = /* @__PURE__ */ new Map();
	const between = (low, high) => low + Math.floor(random() * (high - low + 1));
	const put = (x, y, z, block) => {
		if (Math.abs(x) > 8 || Math.abs(z) > 8 || y < 0 || y >= 24) return;
		const at = key(x, y, z);
		if (block === log || !parts.has(at)) parts.set(at, {
			x,
			y,
			z,
			block
		});
	};
	const trunk = (height) => {
		for (let y = 0; y < height; y++) put(0, y, 0, log);
	};
	/** A chunky, slightly ragged clump of leaves. */
	const clump = (cx, cy, cz, wide, tall) => {
		for (let x = -wide; x <= wide; x++) for (let y = -tall; y <= tall; y++) for (let z = -wide; z <= wide; z++) if ((x * x + z * z) / ((wide + .45) * (wide + .45)) + y * y / ((tall + .45) * (tall + .45)) < .78 + random() * .24) put(cx + x, cy + y, cz + z, leaves);
	};
	/** A branch that climbs as it goes out. Each step overlaps the last, so it stays in one piece. Returns its tip. */
	const branch = (x, y, z, dx, dz, out, climb) => {
		let height = y;
		for (let i = 1; i <= out; i++) {
			x += dx;
			put(x, height, z, log);
			if (dz) {
				z += dz;
				put(x, height, z, log);
			}
			const target = y + Math.round(i * climb);
			while (height < target) put(x, ++height, z, log);
		}
		return {
			x,
			y: height,
			z
		};
	};
	switch (tree) {
		case "oak": {
			const height = between(6, 9);
			trunk(height);
			clump(0, height, 0, 3, 2);
			if (slim) break;
			const turn = between(0, 3);
			for (let i = 0, count = between(2, 3); i < count; i++) {
				const [dx, dz] = SIDES$1[(turn + i) % 4];
				const tip = branch(0, height - between(2, 4), 0, dx, dz, 3, .7);
				clump(tip.x, tip.y + 1, tip.z, 2, between(1, 2));
			}
			break;
		}
		case "pine":
		case "spruce": {
			const height = tree === "pine" ? between(11, 17) : between(8, 13);
			const widest = tree === "pine" ? 3 : 4;
			trunk(height);
			for (let y = tree === "pine" ? 4 : 2; y <= height; y++) {
				const down = height - y;
				clump(0, y, 0, Math.min(widest, Math.floor(down / 3) + (down % 3 === 0 ? 0 : 1)), 0);
			}
			put(0, height, 0, leaves);
			put(0, height + 1, 0, leaves);
			break;
		}
		case "olive": {
			const height = between(2, 3);
			trunk(height);
			const [dx, dz] = SIDES$1[between(0, 3)];
			for (const way of [1, -1]) {
				const tip = branch(0, height - 1, 0, dx * way, dz * way, 2, 1);
				clump(tip.x, tip.y + 1, tip.z, 2, 1);
			}
			clump(0, height + 2, 0, 2, 1);
			break;
		}
		case "cypress": {
			const height = between(8, 12);
			trunk(height);
			for (let y = 1; y <= height + 1; y++) clump(0, y, 0, y < height ? 1 : 0, 0);
			break;
		}
		case "acacia": {
			const height = between(3, 5);
			trunk(height);
			const turn = between(0, 3);
			for (let i = 0, count = between(1, 3); i < count; i++) {
				const [dx, dz] = SIDES$1[(turn + i) % 4];
				const tip = branch(0, height - 1, 0, dx, dz, between(2, 4), .8);
				clump(tip.x, tip.y + 1, tip.z, 3, 0);
				clump(tip.x, tip.y + 2, tip.z, 1, 0);
			}
			break;
		}
		case "palm": {
			const [dx, dz] = SIDES$1[between(0, 3)];
			trunk(4);
			const tip = branch(0, 3, 0, dx, dz, 1, between(3, 4));
			const top = tip.y + 1;
			put(tip.x, top, tip.z, leaves);
			for (const [ax, az] of SIDES$1) {
				for (let i = 1; i <= 3; i++) put(tip.x + ax * i, top - (i === 3 ? 1 : 0), tip.z + az * i, leaves);
				put(tip.x + ax * 2, top - 1, tip.z + az * 2, leaves);
				put(tip.x + ax - az, top, tip.z + az + ax, leaves);
				put(tip.x + ax - az, top - 1, tip.z + az + ax, leaves);
				put(tip.x + (ax - az) * 2, top - 1, tip.z + (az + ax) * 2, leaves);
				put(tip.x + ax * 2 - az, top - 1, tip.z + az * 2 + ax, leaves);
			}
			break;
		}
		case "hardwood": {
			if (slim || random() < .35) {
				const height = between(6, 9);
				trunk(height);
				clump(0, height, 0, 3, 2);
				break;
			}
			const height = between(12, 16);
			for (let y = 0; y < height; y++) {
				put(0, y, 0, log);
				if (y < height - 2) for (const [dx, dz] of SIDES$1) put(dx, y, dz, log);
			}
			for (const [dx, dz] of SIDES$1) {
				put(dx * 2, 0, dz * 2, log);
				put(dx * 2, 1, dz * 2, log);
				if (random() < .7) put(dx * 3, 0, dz * 3, log);
				if (random() < .5) put(dx - dz, 0, dz + dx, log);
			}
			clump(0, height + 1, 0, 4, 2);
			const turn = between(0, 1);
			for (let i = 0; i < 4; i++) {
				const [dx, dz] = SIDES$1[i];
				const corner = (i + turn) % 2 === 1;
				const tip = branch(dx, height - between(3, 6), dz, corner ? dx - dz : dx, corner ? dz + dx : dz, corner ? 3 : 4, .6);
				clump(tip.x, tip.y + 1, tip.z, 3, 2);
			}
			break;
		}
	}
	return holdingOn(parts, log);
}
/** Keeps the logs joined to the trunk, and the leaves near enough to one. Anything else would be floating. */
function holdingOn(parts, log) {
	const root = parts.get(key(0, 0, 0));
	const far = /* @__PURE__ */ new Map([[root, 0]]);
	const spread = (from, wanted, most) => {
		for (const b of from) {
			const steps = far.get(b) + 1;
			if (steps > most) continue;
			for (const [dx, dy, dz] of NEXT) {
				const next = parts.get(key(b.x + dx, b.y + dy, b.z + dz));
				if (!next || far.has(next) || !wanted(next)) continue;
				far.set(next, most === 1e400 ? 0 : steps);
				from.push(next);
			}
		}
		return from;
	};
	return spread([...spread([root], (b) => b.block === log, 1e400)], () => true, LEAF_REACH);
}
// src/world/kit/site.ts
var NAMES = new Map(Object.entries(BLOCK).map(([name, number]) => [number, name]));
/** A rolling height, from -1 to 1, in hills about `size` across. */
var hills = (x, z, size, salt) => (patchy(x, 0, z, size, salt) * .65 + patchy(x, 0, z, size / 2.3, salt + 1) * .35) * 2 - 1;
var ease = (from, to, at) => {
	const t = Math.max(0, Math.min(1, (at - from) / (to - from)));
	return t * t * (3 - 2 * t);
};
/** Turns a slope into ledges with cliffs between them. */
var ledges = (h, size, sharp = .7) => {
	const base = Math.floor(h / size);
	return (base + ease(sharp, 1, h / size - base)) * size;
};
var Site = class {
	s;
	reach;
	shape;
	sea;
	wet;
	real;
	b = new Build();
	heights = /* @__PURE__ */ new Map();
	lanes = /* @__PURE__ */ new Map();
	/**
	* `height` gives the layer a building would stand on: 0 is the middle of the base. Water fills up to `sea`.
	*
	* `real` is the height of the game's own land, measured from the same place. With it, the land eases into the real land
	* at the edges, and nothing natural is laid, because the game does that: only the buildings and paths are in `b`.
	*/
	constructor(s, reach, shape, sea = -99, wet = () => true, real) {
		this.s = s;
		this.reach = reach;
		this.shape = shape;
		this.sea = sea;
		this.wet = wet;
		this.real = real;
		this.b.land = (x, z) => this.ground(x, z);
		if (!real) return;
		this.b.cut = /* @__PURE__ */ new Set();
		const [x0, z0, x1, z1] = reach;
		const own = shape;
		this.shape = (x, z) => {
			const inside = ease(0, 11, Math.min(x - x0, x1 - x, z - z0, z1 - z));
			return inside === 1 ? own(x, z) : own(x, z) * inside + real(x, z) * (1 - inside);
		};
	}
	ground(x, z) {
		const key = `${x},${z}`;
		let h = this.heights.get(key);
		if (h === void 0) this.heights.set(key, h = Math.round(this.shape(x, z)));
		return h;
	}
	/** A path between places, a few blocks wide, which climbs by steps. */
	lane(path, wide = 1.5) {
		for (const [x, z] of line(path)) for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) if (Math.hypot(i, k) <= wide + (chance(x + i, 0, z + k, 31) - .5) * .9) this.lanes.set(`${x + i},${z + k}`, 1);
		return this;
	}
	isLane(x, z) {
		return this.lanes.has(`${x},${z}`);
	}
	/** Lays the land itself. Call it first. */
	lay(depth = 9) {
		const { s, b } = this;
		const [x0, z0, x1, z1] = this.reach;
		if (this.real) return this.pave();
		let lowest = 1e400;
		for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) lowest = Math.min(lowest, this.ground(x, z));
		const bottom = Math.max(lowest - 3, -depth - 14);
		for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
			const h = this.ground(x, z);
			const around = [
				this.ground(x + 1, z),
				this.ground(x - 1, z),
				this.ground(x, z + 1),
				this.ground(x, z - 1)
			];
			const drop = h - Math.min(...around);
			const from = x === x0 || x === x1 || z === z0 || z === z1 ? bottom : Math.min(h - 1, ...around.map((n) => n - 1));
			const lane = this.isLane(x, z);
			const slope = Math.hypot(this.shape(x + 1.5, z) - this.shape(x - 1.5, z), this.shape(x, z + 1.5) - this.shape(x, z - 1.5)) / 3;
			const cliff = drop >= 1 && slope > 1.3;
			for (let y = h - 1; y >= from; y--) {
				const down = h - 1 - y;
				let block = down < 2 + Math.round(patchy(x, 0, z, 6, 32) * 2) ? s.soil : s.rock;
				if (s.region === "badlands") block = [
					"redRock",
					"redRock",
					"sandRock",
					"redRock",
					"ochreRock",
					"redRock",
					"sandRock"
				][(y % 7 + 7) % 7];
				if (down === 0) block = h < this.sea && this.wet(x, z) ? s.region === "coast" ? "sand" : "gravel" : cliff && s.region !== "badlands" ? s.rock : lane ? s.lane : s.grass;
				if (cliff && down && down < 3) block = s.rock;
				b.add(x, y, z, block);
			}
			if (this.wet(x, z)) for (let y = h; y < this.sea; y++) b.add(x, y, z, s.region === "frostlands" && y === this.sea - 1 ? "iceBlock" : "water");
			if (lane) {
				if ([
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1]
				].some(([i, k]) => this.ground(x + i, z + k) === h + 1 && this.isLane(x + i, z + k))) b.add(x, h, z, s.tier >= 2 ? s.smooth : s.plank, "slab");
			}
		}
		return this;
	}
	/** Just the paths, over land that's already there. */
	pave() {
		const { s, b } = this;
		for (const key of this.lanes.keys()) {
			const [x, z] = key.split(",").map(Number);
			const [x0, z0, x1, z1] = this.reach;
			if (x < x0 || z < z0 || x > x1 || z > z1) continue;
			const h = this.ground(x, z);
			if (h < this.sea && this.wet(x, z)) continue;
			b.add(x, h - 1, z, s.lane);
			if (WAYS.some(([i, k]) => this.ground(x + i, z + k) === h + 1 && this.isLane(x + i, z + k))) b.add(x, h, z, s.tier >= 2 ? s.smooth : s.plank, "slab");
		}
		return this;
	}
	/** Sets a building down with its middle at x, z. `up` lifts it from the ground there. */
	set(piece, x, z, way = 0, y = this.ground(x, z)) {
		this.b.join(piece, x, y, z, way);
		const feet = /* @__PURE__ */ new Map();
		for (const [key, kind] of piece.cells) {
			let [px, py, pz] = Build.place(key);
			if (py >= 0 || kind.block === "air") continue;
			for (let i = 0; i < (way % 4 + 4) % 4; i++) [px, pz] = [pz, -px];
			const old = feet.get(`${px},${pz}`);
			if (!old || py < old[1]) feet.set(`${px},${pz}`, [
				px,
				py,
				pz,
				kind.block
			]);
		}
		for (const [px, py, pz, block] of feet.values()) for (let h = y + py - 1; h >= this.ground(x + px, z + pz); h--) this.b.add(x + px, h, z + pz, block);
		return this;
	}
	/** Trees from the game itself, kept clear of everything else. */
	trees(list, kind) {
		if (this.real) return this;
		const wood = this.s.wood === "hardwood" ? "hardwood" : this.s.wood;
		for (const [x, z] of list) {
			const y = this.ground(x, z);
			if (this.b.has(x, y, z)) continue;
			const tree = kind ?? (this.s.region === "coast" && chance(x, 5, z) < .45 ? "cypress" : wood);
			for (const c of growTree(tree, randomFrom(x * 7919 + z * 104729 + 5))) {
				const [px, py, pz] = [
					x + c.x,
					y + c.y,
					z + c.z
				];
				const [x0, z0, x1, z1] = this.reach;
				if (px < x0 || pz < z0 || px > x1 || pz > z1) continue;
				this.b.add(px, py, pz, NAMES.get(c.block));
				if (this.s.snow && NAMES.get(c.block).endsWith("Leaves") && chance(px, py, pz, 33) < .75) this.b.add(px, py + 1, pz, "snowTop", "layer");
			}
		}
		return this;
	}
	/** Scatters trees outside the base, wherever `allowed` says. */
	woods(many, apart, allowed, salt = 1, kind) {
		const [x0, z0, x1, z1] = this.reach;
		const placed = [];
		for (let i = 0; i < many * 25 && placed.length < many; i++) {
			const [x, z] = [Math.round(x0 + 3 + chance(i, 1, salt) * (x1 - x0 - 6)), Math.round(z0 + 3 + chance(i, 2, salt) * (z1 - z0 - 6))];
			if (!allowed(x, z) || this.isLane(x, z) || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < apart)) continue;
			const near = [
				[2, 0],
				[-2, 0],
				[0, 2],
				[0, -2]
			].map(([a, c]) => this.ground(x + a, z + c));
			if (Math.max(...near) - Math.min(...near) > 3) continue;
			placed.push([x, z]);
		}
		return this.trees(placed, kind);
	}
	/** Grass and flowers wherever there's bare ground. Call it last. */
	plants(thick = 1) {
		if (this.real) return this;
		const [x0, z0, x1, z1] = this.reach;
		for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
			const y = this.ground(x, z);
			if (this.isLane(x, z) || this.b.has(x, y, z) || this.b.get(x, y - 1, z)?.block !== this.s.grass) continue;
			let roll = chance(x, 8, z) / (.35 + patchy(x, 0, z, 7, 34) * 1.4) / thick;
			for (const [plant, share] of this.s.plants) {
				if (roll < share) {
					this.b.put(x, y, z, plant, "plant");
					break;
				}
				roll -= share;
			}
		}
		return this;
	}
};
// src/world/kit/ruin.ts
/** Half the width of the tower, and how high its floor is. */
var A = 5;
var FLOOR = 4;
/** Where the post stands, from its foot up, counted from the middle of the tower. */
var POST = [
	[
		0,
		0,
		0
	],
	[
		0,
		1,
		0
	],
	[
		0,
		2,
		0
	]
];
var ruin = {
	name: "Ruined tower",
	home: null,
	tier: 2,
	about: "Two walls of an old tower, and a floor that only one post still holds up.",
	reach: [
		-17,
		-17,
		17,
		17
	],
	land: () => () => 0,
	paths: [[
		[9, 9],
		[4, 4],
		[1, 1]
	]],
	shot: {
		up: 4,
		far: 34
	},
	trees: null,
	make({ site, s, random, rooms }) {
		const { b } = site;
		const y = site.ground(0, 0);
		const tall = (x, z) => {
			const along = Math.min(x === -5 ? z + A : 1e400, z === -5 ? x + A : 1e400, x === A ? 10 + z + A : 1e400, z === A ? 10 + x + A : 1e400);
			return Math.max(0, Math.round(12 - along * .74 + (chance(x, 0, z, 41) - .5) * 2.2));
		};
		for (let x = -5; x <= A; x++) for (let z = -5; z <= A; z++) {
			const wall = Math.max(Math.abs(x), Math.abs(z)) === A;
			for (let h = -5; h < 0; h++) b.put(x, y + h, z, h === -1 && !wall ? hills(x, z, 5, 9) > .1 ? "mud" : s.lane : s.rough);
			if (!wall) continue;
			const high = tall(x, z);
			for (let h = 0; h < high; h++) b.put(x, y + h, z, s.wall(x, y + h, z, h, 11));
			if (high > 0 && chance(x, 1, z, 42) < .45) b.put(x, y + high, z, s.rough, "slab");
		}
		for (const h of [5, 6]) {
			b.clear(-1, y + h, -5);
			b.clear(-5, y + h, -1);
		}
		for (const h of [0, 1]) b.clear(1, y + h, -5);
		for (const [x, h, z] of POST) b.put(x, y + h, z, s.timber, "post");
		for (let i = -2; i <= 2; i++) b.put(i, y + FLOOR - 1, 0, s.timber, "lying", 1);
		for (const i of [
			-2,
			-1,
			1,
			2
		]) b.put(0, y + FLOOR - 1, i, s.timber, "lying", 0);
		for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.abs(x) + Math.abs(z) <= 4 && !(x === 3 && z === 1) && !(x === 1 && z === 3)) b.put(x, y + FLOOR, z, chance(x, 2, z, 43) < .3 ? s.plankDark : s.plank);
		for (const at of [-3, 3]) b.put(-4, y + FLOOR - 1, at, s.timber, "lying", 1).put(at, y + FLOOR - 1, -4, s.timber, "lying", 0);
		const up = y + FLOOR + 1;
		for (let h = 0; h < 4; h++) b.put(0, up + h, 0, s.timber, "post");
		for (let i = -3; i <= 2; i++) b.put(i, up + 4, 0, s.timber, "beam", 1);
		for (let x = -3; x <= 2; x++) for (let z = -2; z <= 1; z++) if (Math.abs(x) + Math.abs(z) < 4 && (chance(x, 3, z, 44) > .2 || !z)) b.put(x, up + (z ? 4 : 5), z, "thatch", Math.abs(z) === 2 ? "slab" : "cube");
		b.put(-1, up, -3, "barrel").put(-2, up, -2, "crate").put(-2, up + 1, -2, "crate", "small").put(-1, up, -2, "crate").put(3, up, 0, s.rough, "slab").put(3, up, -1, s.rough, "slab").put(-3, up, 1, s.plank, "chest", 1);
		b.put(1, y + FLOOR - 2, 0, "iron", "hanging");
		for (let i = 0; i < 34; i++) {
			const [turn, far] = [random() * Math.PI * 1.15 - .3, 6.6 + random() * 4.5];
			const [x, z] = [Math.round(Math.cos(turn) * far), Math.round(Math.sin(turn) * far)];
			if (Math.abs(x - z) < 3 || b.has(x, site.ground(x, z), z)) continue;
			const g = site.ground(x, z);
			if (random() < .4) b.put(x, g, z, s.wall(x, g, z, 1, 8));
			else b.put(x, g, z, s.rough, random() < .7 ? "slab" : "stairs", Math.floor(random() * 4));
		}
		rooms.push({
			name: "tower",
			at: [
				1,
				y,
				1
			]
		});
	}
};
// src/world/kit/style.ts
var REGIONS$1 = {
	heartlands: {
		name: "Heartlands",
		stone: "limestone",
		wood: "oak",
		plaster: "plasterCream",
		roof: "terracotta",
		poorRoof: "thatch",
		cloth: "Red",
		grass: "grass",
		soil: "dirt",
		rock: "limeRock",
		lane: "lane",
		plants: [
			["tallGrass", .1],
			["flowers", .016],
			["blueFlowers", .01]
		]
	},
	highlands: {
		name: "Highlands",
		stone: "granite",
		wood: "pine",
		plaster: "plasterWhite",
		roof: "slate",
		poorRoof: "shakes",
		cloth: "Blue",
		grass: "alpineGrass",
		soil: "dirt",
		rock: "graniteRock",
		lane: "lane",
		plants: [["tallGrass", .06], ["blueFlowers", .012]]
	},
	coast: {
		name: "Southern Coast",
		stone: "pale",
		wood: "olive",
		plaster: "plasterOchre",
		roof: "clay",
		poorRoof: "thatch",
		cloth: "Blue",
		grass: "dryGrass",
		soil: "dirt",
		rock: "paleRock",
		lane: "lanePale",
		plants: [["dryTuft", .09], ["redFlowers", .008]],
		clean: true
	},
	frostlands: {
		name: "Frostlands",
		stone: "basalt",
		wood: "spruce",
		plaster: "plasterCream",
		roof: "shakes",
		poorRoof: "shakes",
		cloth: "Blue",
		grass: "snow",
		soil: "dirt",
		rock: "basaltRock",
		lane: "laneSnow",
		plants: [["winterGrass", .02]],
		snow: true,
		clean: true
	},
	badlands: {
		name: "Badlands",
		stone: "sandstone",
		wood: "acacia",
		plaster: "plasterRose",
		roof: "clay",
		poorRoof: "thatch",
		cloth: "Gold",
		grass: "redRock",
		soil: "sandRock",
		rock: "redRock",
		lane: "lanePale",
		plants: [["dryTuft", .03]],
		clean: true
	},
	forest: {
		name: "Ancient Forest",
		stone: "moss",
		wood: "hardwood",
		plaster: "plasterCream",
		roof: "barkRoof",
		poorRoof: "thatch",
		cloth: "Green",
		grass: "forestGrass",
		soil: "dirt",
		rock: "mossRock",
		lane: "lane",
		plants: [["fern", .12], ["tallGrass", .05]]
	}
};
function styleFor(region, tier, taste = {}) {
	const local = {
		...REGIONS$1[region],
		...taste
	};
	const { stone, wood } = local;
	const flags = {
		Red: "red",
		Blue: "blue",
		Green: "green",
		Gold: "gold",
		Black: "black"
	};
	return {
		...local,
		region,
		tier,
		rough: `${stone}Rough`,
		brick: `${stone}Brick`,
		smooth: `${stone}Smooth`,
		carved: `${stone}Carved`,
		dark: `${stone}Dark`,
		log: `${wood}Log`,
		timber: `${wood}Timber`,
		plank: `${wood}Plank`,
		plankDark: `${wood}PlankDark`,
		board: `${wood}Board`,
		fill: tier === 1 ? `${wood}Board` : local.plaster,
		cover: tier === 1 ? local.poorRoof : local.roof,
		edge: `${wood}PlankDark`,
		tiles(x, z) {
			const name = tier === 1 ? local.poorRoof : local.roof;
			return patchy(x, 0, z, 3.1, 15) + (chance(x, 0, z, 16) - .5) * .35 > .6 ? `${name}Old` : name;
		},
		banner: `banner${local.cloth}`,
		flag: flags[local.cloth],
		wall(x, y, z, up, tall) {
			const wear = patchy(x, y, z, 4.2, 11) - .5 + (patchy(x, y, z, 2.1, 12) - .5) * .45;
			const t = up / Math.max(6, tall) + wear * .55;
			const moss = local.clean ? 0 : patchy(x, y * 1.4, z, 4, 13) * .75 + patchy(x, y, z, 1.8, 17) * .25 + (up < 3 ? .1 : 0) - up * .012;
			if (tier <= 2) {
				if (moss > .66) return `${stone}RoughMoss`;
				return t > .62 ? `${stone}Small` : `${stone}Rough`;
			}
			if (t < (tier === 3 ? .15 : .08)) return moss > .58 ? `${stone}RoughMoss` : `${stone}Rough`;
			if (t < (tier === 3 ? .27 : .16)) return `${stone}Small`;
			if (moss > .74) return `${stone}BrickMoss`;
			if (wear > .3) return `${stone}Small`;
			if (wear < -.3 && chance(x, y, z, 14) < .5) return `${stone}BrickCracked`;
			return `${stone}Brick`;
		}
	};
}
// src/world/kit/yard.ts
var make = (fill) => {
	const b = new Build();
	fill(b);
	return b;
};
/** A ridge tent on poles, with the front tied open. */
var tent = (s, { a = 2, c = 3, grand = false } = {}) => make((b) => {
	const cloth = grand ? s.flag : "hide";
	const high = a + 1.5;
	for (const e of [-c, c]) for (let y = 0; y < high; y++) b.put(0, y, e, s.timber, "post");
	for (let x = -a; x <= a; x++) for (let z = -c; z <= c; z++) b.put(x, -1, z, grand ? "red" : "hay");
	roof(b, [-a - 1, -c], [a + 1, c], (x) => .5 + (a + 1 - Math.abs(x)) * 1.5, (_x, z) => grand && (z + c) % 4 < 2 ? "cream" : !grand && Math.abs(z) === c ? "hideRoof" : cloth);
	for (let x = -a; x <= a; x++) for (let y = 0; y < (a + .4 - Math.abs(x)) * 1.5; y++) {
		b.put(x, y, -c, grand ? "cream" : "hide");
		if (Math.abs(x) > 1) b.put(x, y, c, grand ? "cream" : "hide");
	}
	for (const x of [-1, 1]) for (const z of [c, c - 1]) b.clear(x, 1, z);
	const top = Math.ceil(.5 + (a + 1) * 1.5);
	for (const e of [-c, c]) b.put(0, top, e, s.timber, "pole");
	furnish(b, {
		x0: -a + 1,
		z0: -c + 1,
		x1: a - 1,
		z1: c - 1,
		y: 0,
		door: [0, c - 1]
	}, "chief", s, a + c);
	if (grand) {
		b.put(0, top + 1, c, s.timber, "pole").put(0, top + 2, c, s.timber, "pole");
		pennant(b, 0, top + 1, c, s);
		b.put(0, 3, c - 1, "iron", "hanging");
		for (let y = 4; y < top && !b.has(0, y, c - 1); y++) b.put(0, y, c - 1, "iron", "pole");
		for (const x of [-a - 1, a + 1]) {
			for (let y = 0; y < 4; y++) b.put(x, y, c + 1, s.timber, "pole");
			hang(b, x, 3, c, 2, 0, s);
		}
	}
});
var campfire = (s, seats = true) => make((b) => {
	for (const { x, z, d } of disc(2)) {
		b.put(x, -1, z, "mud");
		if (d > 1.1 && d < 2) b.put(x, 0, z, s.rough, "slab");
	}
	for (const [x, z] of [
		[0, 0],
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1]
	]) b.put(x, 0, z, x || z ? "coal" : "embers", x || z ? "slab" : "cube");
	b.put(0, 1, 0, "flame", "pyramid");
	for (const x of [-2, 2]) for (let y = 0; y < 4; y++) b.put(x, y, 0, s.timber, "post");
	for (let x = -2; x <= 2; x++) b.put(x, 4, 0, s.timber, "beam", 1);
	b.put(0, 3, 0, "iron", "pole").put(0, 2, 0, "iron", "cauldron");
	if (seats) for (const [x, z, w] of [
		[
			-4,
			0,
			0
		],
		[
			0,
			4,
			1
		],
		[
			4,
			0,
			0
		],
		[
			0,
			-4,
			1
		]
	]) for (let i = -1; i <= 1; i++) b.put(x + (w ? i : 0), 0, z + (w ? 0 : i), s.log, "lying", w);
});
var crates = (salt = 1, n = 8) => make((b) => {
	for (let i = 0; i < n; i++) {
		const [x, z] = [Math.floor(chance(i, 1, salt) * 3), Math.floor(chance(i, 2, salt) * 3)];
		let y = 0;
		while (b.has(x, y, z)) y++;
		if (y < 3) b.put(x, y, z, chance(i, 3, salt) < .55 ? "crate" : "barrel");
	}
});
var logPile = (s) => make((b) => {
	for (let z = -1; z <= 2; z++) {
		for (const x of [
			-1,
			0,
			1
		]) b.put(x, 0, z, s.log, "lying", 0);
		b.put(0, 1, z, s.log, "lying", 0);
		if (z < 1) b.put(1, 1, z, s.log, "lying", 0);
	}
});
var hayPile = () => make((b) => {
	b.put(0, 0, 0, "hay").put(1, 0, 0, "hay", "lying", 1).put(0, 0, 1, "hay", "lying", 0).put(0, 1, 0, "hay", "slab");
});
var rack = (s) => make((b) => {
	for (const x of [-1, 2]) b.put(x, 0, 0, s.timber, "post").put(x, 1, 0, s.timber, "post");
	for (const x of [0, 1]) b.put(x, 1, 0, s.timber, "fence").put(x, 0, 0, "iron", "pole").put(x, 2, 0, "iron", "finial");
});
var cart = (s) => make((b) => {
	for (let x = -1; x <= 1; x++) for (let z = -2; z <= 1; z++) b.put(x, 1, z, s.plank, Math.abs(x) === 1 ? "half" : "slab", x > 0 ? 3 : 1);
	for (const x of [
		-1,
		0,
		1
	]) b.put(x, 0, -1, s.timber, "lying", 1);
	for (const x of [-2, 2]) b.put(x, 0, -1, `${s.wood}Rings`, "panel", x > 0 ? 1 : 3).put(x, 1, -1, `${s.wood}Rings`, "panel", x > 0 ? 1 : 3);
	for (const z of [2, 3]) b.put(-1, 1, z, s.timber, "beam", 0).put(1, 1, z, s.timber, "beam", 0);
	b.put(0, 1, -2, "hay").put(0, 1, -1, "hay").put(0, 2, -1, "hay", "slab").put(0, 1, 0, "hay", "slab").put(0, 0, 1, s.timber, "post");
});
var lampPost = (s, tall = 3) => make((b) => {
	b.put(0, 0, 0, s.tier >= 3 ? s.smooth : s.timber, s.tier >= 3 ? "wall" : "post");
	for (let y = 1; y <= tall; y++) b.put(0, y, 0, s.timber, "post");
	b.put(0, tall + 1, 0, "iron", "lamp");
});
var well = (s) => make((b) => {
	for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
		for (let y = -4; y < 0; y++) if (x || z) b.put(x, y, z, s.rough);
		if (x || z) b.put(x, 0, z, s.tier >= 3 ? s.smooth : s.rough, x && z ? "cube" : "slab").put(x, 0, z, s.tier >= 3 ? s.smooth : s.rough);
	}
	b.put(0, 0, 0, "water").put(0, -1, 0, "water");
	for (const x of [-1, 1]) for (let y = 1; y < 4; y++) b.put(x, y, 0, s.timber, "post");
	b.put(0, 3, 0, s.timber, "beam", 1).put(0, 2, 0, "rope", "pole").put(0, 1, 0, "barrel", "cube");
	roof(b, [-2, -2], [2, 2], (_x, z) => 4.5 + (2 - Math.abs(z)) * .5, (x, z) => Math.abs(z) === 2 || Math.abs(x) === 2 ? s.edge : s.tiles(x, z), { snow: s.snow });
});
var stall = (s, goods, cloth = s.flag) => make((b) => {
	for (const [x, z] of [
		[-2, -1],
		[2, -1],
		[-2, 1],
		[2, 1]
	]) for (let y = 0; y < (z > 0 ? 3 : 4); y++) b.put(x, y, z, s.timber, "post");
	for (let x = -2; x <= 2; x++) {
		if (Math.abs(x) < 2) b.put(x, 0, 1, x ? "crate" : "barrel").put(x, 1, 1, goods[(x + 1) % goods.length], "slab").put(x, 0, -1, "crate", "slab");
		for (let z = -2; z <= 2; z++) b.put(x, z > 0 ? 3 : 4, z, (x + 2) % 2 ? "cream" : cloth, "slab");
	}
});
var noticeBoard = (s) => make((b) => {
	for (const x of [-2, 2]) for (let y = 0; y < 4; y++) b.put(x, y, 0, s.timber);
	for (let x = -1; x <= 1; x++) for (const y of [1, 2]) b.put(x, y, 0, chance(x, y, 3) < .6 ? `${s.plank}+cream` : s.plank, chance(x, y, 3) < .6 ? "shutter" : "half");
	roof(b, [-3, -1], [3, 1], (_x, z) => 4.5 + (1 - Math.abs(z)) * .5, s.edge, { snow: s.snow });
	b.put(3, 3, 0, "iron", "hanging");
});
/** An open-fronted stable with stalls, hay and a loft. */
var stable = (s, a = 6) => make((b) => {
	for (let x = -a; x <= a; x++) for (let z = -3; z <= 3; z++) for (let y = -4; y < 0; y++) b.put(x, y, z, y === -1 ? "hay" : s.rough);
	for (let x = -a; x <= a; x++) for (let y = 0; y < 4; y++) {
		b.put(x, y, -3, y === 0 && s.tier >= 2 ? s.rough : s.board);
		if (x === -a || x === a) for (let z = -3; z <= 3; z++) b.put(x, y, z, Math.abs(z) === 3 ? s.timber : y === 0 && s.tier >= 2 ? s.rough : s.board);
	}
	for (let x = -a; x <= a; x += 4) {
		for (let y = 0; y < 4; y++) b.put(x, y, 3, s.timber);
		for (let z = -2; z <= 2; z++) b.put(x, 0, z, s.timber, "fence").put(x, 1, z, s.timber, "fence");
		if (x < a) {
			b.put(x + 1, 3, 3, s.timber, "stairsTop", 1).put(x + 3, 3, 3, s.timber, "stairsTop", 3);
			for (const k of [1, 3]) b.put(x + k, 0, 3, s.timber, "fence");
			b.put(x + 2, 0, -2, "hay").put(x + 1, 0, -2, "barrel", "small");
		}
	}
	for (let x = -a; x <= a; x++) for (let z = -3; z <= 3; z++) b.put(x, 4, z, Math.abs(z) === 3 ? s.timber : s.plank, Math.abs(z) === 3 ? "lying" : "cube", 1);
	for (let x = -a; x <= a; x += 4) for (let y = 5; y < 7; y++) b.put(x, y, 0, s.timber);
	for (const e of [-a, a]) for (let z = -2; z <= 2; z++) for (let y = 5; y < 7 - Math.abs(z); y++) b.put(e, y, z, s.fill);
	roof(b, [-a - 1, -5], [a + 1, 5], (_x, z) => 4.5 + (5 - Math.abs(z) < 2 ? (5 - Math.abs(z)) * .5 : .5 + (4 - Math.abs(z))), (x, z) => Math.abs(x) === a + 1 || Math.abs(z) === 5 ? s.edge : s.tiles(x, z), { snow: s.snow });
	for (let x = -a - 1; x <= a + 1; x++) b.put(x, 9, 0, s.edge, "slab").put(x, 8, 0, s.edge);
	b.put(2, 3, 1, "iron", "hanging");
});
var target = (s) => make((b) => {
	b.put(0, 1, 0, "target").put(0, 0, 0, s.timber, "post").put(1, 0, -1, s.timber, "post");
});
/** A stone windmill with a turning timber cap. */
var windmill$1 = (s) => make((b) => {
	const tall = 15;
	for (let y = -4; y < tall; y++) {
		const r = 4.4 - Math.max(0, y) * .1;
		const edge = new Set(rim(r).map((c) => `${c.x},${c.z}`));
		for (const c of disc(r)) if (y < 0 || edge.has(`${c.x},${c.z}`)) b.put(c.x, y, c.z, y < 4 ? s.wall(c.x, y, c.z, y, 10) : s.fill);
		else if (y % 5 === 0) b.put(c.x, y, c.z, s.plank);
		else if (!c.x && !c.z) b.put(0, y, 0, s.timber);
	}
	for (const c of rim(5)) b.put(c.x, 4, c.z, s.timber, "stairsTop", facing(c.x, c.z)).put(c.x, 5, c.z, s.plank).put(c.x, 6, c.z, s.timber, "fence");
	for (const c of rim(4)) b.put(c.x, 5, c.z, s.plank);
	for (let w = 0; w < 4; w++) {
		const [dx, dz] = WAYS[w];
		for (const [y, n] of [[8, 4], [12, 3]]) if (w || y < 10) b.put(dx * n, y, dz * n, "window", "pane").put(dx * n, y + 1, dz * n, "window", "pane");
	}
	for (let y = 0; y < 3; y++) b.put(0, y, 4, s.plankDark, "door", 0);
	for (const c of disc(4)) b.put(c.x, tall, c.z, c.d > 3.1 ? s.timber : s.plank);
	roof(b, [-5, -5], [5, 5], (x, z) => {
		const d = Math.hypot(x, z);
		return d > 4.5 ? null : 16 + (1 - d / 4.6) ** .75 * 6.5;
	}, (x, z) => Math.hypot(x, z) > 3.9 ? s.edge : s.tiles(x, z), { snow: s.snow });
	for (let z = 1; z <= 6; z++) b.put(0, 14, z, s.timber, "lying", 0);
	b.put(0, 14, 7, "iron", "rod", 0);
	for (let z = 1; z <= 6; z++) b.put(0, 14, z, "iron", "lying", 0);
	for (let y = 15; y < 22; y++) b.add(0, y, 0, s.timber);
	for (let w = 0; w < 4; w++) for (let i = 1; i <= 9; i++) {
		const [u, v] = [
			[0, 1],
			[1, 0],
			[0, -1],
			[-1, 0]
		][w];
		b.put(u * i, 14 + v * i, 6, s.timber, v ? "pole" : "rod", 1);
		if (i > 2) for (const k of [1, 2]) b.put(u * i + v * k, 14 + v * i - u * k, 6, "cream", "sail", 0);
	}
});
/** A bell tower with an open belfry, for a village square. */
var bellTower = (s) => make((b) => {
	for (let y = -4; y < 15; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
		const edge = Math.abs(x) === 2 || Math.abs(z) === 2;
		const corner = Math.abs(x) === 2 && Math.abs(z) === 2;
		if (edge || y < 0) b.put(x, y, z, corner && y >= 0 ? s.smooth : y < 9 ? s.wall(x, y, z, y, 12) : s.fill);
	}
	for (let w = 0; w < 4; w++) {
		const [dx, dz] = WAYS[w];
		for (const y of [
			5,
			6,
			11,
			12
		]) b.put(dx * 2, y, dz * 2, "window", "pane");
	}
	for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
		const out = Math.max(Math.abs(x), Math.abs(z));
		if (out === 3) b.put(x, 8, z, s.smooth, "slabTop").put(x, 14, z, s.timber, "stairsTop", facing(x, z)).put(x, 15, z, s.timber, "lying", turn(facing(x, z), 1));
		else b.put(x, 15, z, s.plank);
		if (out === 3 && (Math.abs(x) === Math.abs(z) || !x || !z)) for (let y = 16; y < 20; y++) b.put(x, y, z, s.timber, "post");
		else if (out === 3) b.put(x, 16, z, s.timber, "fence");
		if (out === 3) b.put(x, 20, z, s.timber, "lying", turn(facing(x, z), 1));
	}
	for (let y = 18; y < 20; y++) b.put(0, y, 0, s.timber, "pole");
	b.put(0, 17, 0, "brass", "pyramid").put(0, 16, 0, "brass", "slabTop");
	for (let x = -2; x <= 2; x++) b.put(x, 20, 0, "iron", "lying", 1).put(0, 20, x, "iron", "lying", 0);
	hip(b, 0, 20, 0, 4, 4, s, 2.1, true, 21);
	for (const [x, z] of [
		[2, 0],
		[-2, 0],
		[0, 2],
		[0, -2],
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1]
	]) b.add(x, 21, z, s.timber).add(x, 22, z, s.timber);
	for (let y = 0; y < 3; y++) b.put(0, y, 2, s.plankDark, "door", 0);
	bracket(b, [
		2,
		3,
		2
	], 0);
});
var field = (s, w = 7, d = 9, crop = "crop") => make((b) => {
	for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
		const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
		b.put(x, -1, z, edge ? s.grass : x === w >> 1 ? s.region === "frostlands" ? "iceBlock" : "water" : "mud");
		if (edge) {
			if (!(z === d - 1 && x === 2)) b.put(x, 0, z, s.timber, "fence");
		} else if (x !== w >> 1) b.put(x, 0, z, crop, crop === "crop" ? "plant" : "small");
	}
});
// src/world/kit/landmarks.ts
var between = (random, low, high) => low + Math.floor(random() * (high - low + 1));
var pick = (random, list) => list[Math.floor(random() * list.length)];
var gentle = (size, high, flat) => (seed) => (x, z) => hills(x, z, size, seed % 997) * high * ease(flat, flat + 14, Math.hypot(x, z));
/** Sets a small thing down on the nearest level patch that's clear, `r` blocks each way, or leaves it out if there isn't one. */
function rest(site, piece, x, z, way = 0, r = 2) {
	const level = (px, pz) => {
		const y = site.ground(px, pz);
		for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) if (site.ground(px + i, pz + k) !== y || site.b.has(px + i, y, pz + k)) return false;
		return y > site.sea;
	};
	for (let ring = 0; ring <= 4; ring++) for (let i = -ring; i <= ring; i++) for (let k = -ring; k <= ring; k++) {
		if (Math.max(Math.abs(i), Math.abs(k)) !== ring || !level(x + i, z + k)) continue;
		site.set(piece, x + i, z + k, way);
		return [x + i, z + k];
	}
	return null;
}
/** A line of blocks in which every one touches the next by a whole side, so that it holds together. */
function limb(b, [x0, y0, z0], [x1, y1, z1], block, over = false) {
	const at = [
		x0,
		y0,
		z0
	];
	const to = [
		x1,
		y1,
		z1
	];
	const long = Math.abs(x1 - x0) + Math.abs(y1 - y0) + Math.abs(z1 - z0);
	for (let i = 0; i <= long; i++) {
		if (over) b.put(...at, block);
		else b.add(...at, block);
		const left = at.map((v, axis) => Math.abs(to[axis] - v) / Math.max(1, Math.abs(to[axis] - [
			x0,
			y0,
			z0
		][axis])));
		const axis = left.indexOf(Math.max(...left));
		at[axis] += Math.sign(to[axis] - at[axis]);
	}
}
/** A big bare tree. */
function deadTree(b, x, y, z, tall, log, random) {
	const lean = (h) => Math.round(Math.sin(h / tall * 2.4) * 1.4);
	for (let h = -3; h < tall; h++) {
		b.put(x + lean(h), y + h, z, log);
		if (h && lean(h) !== lean(h - 1)) b.put(x + lean(h - 1), y + h, z, log);
	}
	for (const [dx, dz] of WAYS) for (let h = -2; h < 1 + Math.floor(random() * 3); h++) b.put(x + dx, y + h, z + dz, log);
	const many = between(random, 6, 8);
	for (let i = 0; i < many; i++) {
		const h = Math.round(tall * (.38 + .58 * (i / (many - 1))));
		const a = i * 2.4 + random();
		const out = (tall - h) * .45 + 2 + random() * 2;
		const from = [
			x + lean(h),
			y + h,
			z
		];
		const tip = [
			Math.round(from[0] + Math.cos(a) * out),
			y + h + between(random, 1, 4),
			Math.round(z + Math.sin(a) * out)
		];
		limb(b, from, tip, log);
		const half = [
			Math.round((from[0] + tip[0]) / 2),
			Math.round((from[1] + tip[1]) / 2),
			Math.round((from[2] + tip[2]) / 2)
		];
		if (b.has(...half)) limb(b, half, [
			half[0] + between(random, -2, 2),
			half[1] + between(random, 2, 4),
			half[2] + between(random, -2, 2)
		], log);
	}
}
/** A tall pole made from a trimmed tree, with a flag. */
function mast(b, x, y, z, tall, s) {
	for (let h = -3; h < tall; h++) b.put(x, y + h, z, h < tall * .6 ? s.log : s.timber, h < tall * .6 ? "cube" : "post");
	for (const [dx, dz] of WAYS) b.put(x + dx, y, z + dz, s.rough, "stairs", facing(dx, dz)).put(x + dx, y - 1, z + dz, s.rough);
	b.put(x, y + tall, z, s.timber, "finial");
	pennant(b, x, y + tall - 2, z, s);
}
/** About how many blocks tall the trees in each biome get. */
var TREES_REACH = {
	badlands: 11,
	coast: 14,
	heartlands: 14,
	frostlands: 17,
	highlands: 20,
	forest: 21
};
var LANDMARKS = {
	campsite: {
		name: "Campsite",
		home: null,
		tier: 1,
		about: "A few tents round a fire, under a lookout lashed to a tall trimmed tree.",
		reach: [
			-24,
			-22,
			24,
			24
		],
		land: gentle(17, 2, 9),
		paths: [[
			[2, 24],
			[0, 12],
			[0, 6]
		]],
		shot: {
			up: 5,
			far: 74
		},
		trees: (x, z) => Math.hypot(x, z) > 16 && z < 4,
		make({ site, s, random, flip, rooms }) {
			site.set(campfire(s), 0, 0, between(random, 0, 1));
			const ways = [
				2,
				1,
				3
			].sort(() => random() - .5).slice(0, between(random, 2, 3));
			for (const way of ways) {
				const [fx, fz] = WAYS[way];
				const grand = way === 2;
				const [x, z] = [fx * (grand ? 10 : 9) + (fz ? between(random, -2, 2) : 0), fz * (grand ? 10 : 9) + (fx ? between(random, -2, 2) : 0)];
				site.set(tent(s, {
					a: grand ? 3 : 2,
					c: grand ? 4 : 3,
					grand: grand && random() < .6
				}), x, z, way + 2);
				rooms.push({
					name: "tent",
					at: [
						x,
						site.ground(x, z),
						z
					]
				});
			}
			const [x, z, y] = [
				8 * flip,
				9,
				site.ground(8 * flip, 9)
			];
			const tall = between(random, 15, 19) + TREES_REACH[s.region] - 11;
			mast(site.b, x, y, z, tall, s);
			const nest = tall - 6;
			for (let h = nest - 2; h < nest + 2; h++) site.b.put(x, y + h, z, s.log);
			for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
				if (!i && !k) continue;
				if (Math.abs(i) === 2 && Math.abs(k) === 2) continue;
				site.b.put(x + i, y + nest, z + k, s.plank);
				if (Math.abs(i) === 2 || Math.abs(k) === 2) site.b.put(x + i, y + nest + 1, z + k, s.timber, "fence");
			}
			for (const [dx, dz] of WAYS) site.b.put(x + dx, y + nest - 1, z + dz, s.timber, "stairsTop", facing(dx, dz));
			climb(site.b, x, z + 1, y, y + nest, 0, s);
			site.b.put(x, y + nest - 1, z + 1, s.timber, "ladder", 0).put(x - flip, y + nest + 1, z, "iron", "lamp");
			rest(site, logPile(s), -9 * flip, 8, 1, 2);
			rest(site, crates(between(random, 1, 99), 6), 12 * flip, 3, 0, 2);
			rest(site, rack(s), -5 * flip, 8, 0, 2);
			rest(site, cart(s), -12 * flip, 13, between(random, 0, 3), 2);
		}
	},
	graveyard: {
		name: "Graveyard",
		home: null,
		tier: 2,
		about: "Leaning stones behind a broken wall, a family tomb, and a great dead tree.",
		reach: [
			-24,
			-24,
			24,
			26
		],
		land: (seed) => (x, z) => 1.5 - ease(11, 24, Math.hypot(x, z)) * 4 + hills(x, z, 15, seed % 997) * 1.6 * ease(11, 18, Math.hypot(x, z)),
		paths: [[
			[1, 26],
			[0, 15],
			[0, -6]
		]],
		shot: {
			up: 6,
			far: 76
		},
		trees: (x, z) => Math.hypot(x, z) > 20 && z < -2,
		make({ site, s, random, flip, rooms }) {
			const { b } = site;
			const [a, c] = [between(random, 9, 11), between(random, 10, 12)];
			const y = site.ground(0, 0);
			const edge = [];
			for (let x = -a; x <= a; x++) edge.push([
				x,
				-c,
				2
			], [
				x,
				c,
				0
			]);
			for (let z = -c + 1; z < c; z++) edge.push([
				-a,
				z,
				3
			], [
				a,
				z,
				1
			]);
			for (const [x, z, way] of edge) {
				if (z === c && Math.abs(x) <= 2) continue;
				const along = way % 2 ? z + c : x + a;
				const corner = Math.abs(x) === a && Math.abs(z) === c;
				const pier = corner || along % 4 === 0 || z === c && Math.abs(x) === 3;
				const fallen = !pier && hills(x, z, 6, a * 31 + c) > .28;
				for (let h = -4; h < (pier ? 2 : 1); h++) b.put(x, y + h, z, s.wall(x, y + h, z, h + 1, 6));
				if (pier) b.put(x, y + 2, z, s.smooth, corner ? "pyramid" : "slab");
				else if (fallen) b.put(x, y, z, s.rough, "slab");
				else b.put(x, y + 1, z, "iron", "pane");
			}
			for (const e of [-3, 3]) {
				for (let h = -4; h < 4; h++) b.put(e, y + h, c, h === 3 ? s.smooth : s.brick);
				b.put(e, y + 4, c, s.smooth, "pyramid");
				for (let h = 0; h < 2; h++) b.put(e - Math.sign(e), y + h, c - 1, "iron", "pane").put(e - Math.sign(e), y + h, c - 2, "iron", "pane").put(e - Math.sign(e), y + h, c, "iron", "pane");
			}
			for (let x = -2; x <= 2; x++) b.put(x, y + 3, c, "iron", "rod", 1);
			b.put(0, y + 2, c, "iron", "hanging");
			const back = -c + 4;
			for (let x = -3; x <= 3; x++) for (let z = back - 2; z <= back + 2; z++) {
				for (let h = -4; h < 0; h++) b.put(x, y + h, z, h === -1 ? s.smooth : s.rough);
				if (Math.abs(x) === 3 || z === back - 2) for (let h = 0; h < 4; h++) b.put(x, y + h, z, h === 3 ? s.carved : s.wall(x, y + h, z, h + 2, 8));
			}
			for (const x of [
				-3,
				-1,
				1,
				3
			]) for (let h = 0; h < 4; h++) b.put(x, y + h, back + 2, Math.abs(x) === 3 ? s.brick : s.smooth, Math.abs(x) === 3 ? "cube" : "post");
			for (let x = -3; x <= 3; x++) for (let z = back - 2; z <= back + 2; z++) b.put(x, y + 4, z, s.smooth).strap(x, y + 4, z);
			roof(b, [-4, back - 3], [4, back + 3], (x) => y + 5 + (4 - Math.abs(x)) * .5, (_x, z) => Math.abs(z - back) === 3 ? s.smooth : s.dark, { snow: s.snow });
			for (const x of [
				-1,
				0,
				1
			]) b.put(x, y + 5, back + 2, s.carved);
			b.put(0, y, back, s.smooth, "slab").put(0, y, back - 1, s.smooth, "slab").put(0, y + 2, back - 1, "iron", "branch", 0).put(-2, y, back + 1, "cream", "candle").put(2, y, back - 1, "cream", "candle");
			for (let x = -1; x <= 1; x++) b.put(x, y, back + 3, s.smooth, "slab");
			rooms.push({
				name: "tomb",
				at: [
					0,
					y,
					back + 1
				]
			});
			for (let z = back + 6; z < c - 2; z += 3) for (let x = -a + 2; x <= a - 2; x += 2) {
				if (Math.abs(x) < 3 || random() < .24 || x * flip > a - 5 && z < 3 && z > -6) continue;
				const kind = random();
				const [sx, sz] = [x, z - 1];
				const stone = random() < .5 ? s.rough : s.smooth;
				const y = Math.min(site.ground(x, z), site.ground(sx, sz));
				if (site.ground(x, z) !== site.ground(sx, sz)) continue;
				b.put(x, y - 1, z, "mud").put(x, y, z, random() < .7 ? "mud" : s.grass, "layer");
				if (kind < .35) b.put(sx, y, sz, stone, "half", 2);
				else if (kind < .55) b.put(sx, y, sz, stone, "half", 2).put(sx, y + 1, sz, stone, "slab");
				else if (kind < .75) b.put(sx, y, sz, stone, "wall").put(sx, y + 1, sz, stone, "pyramid");
				else if (kind < .9) b.put(sx, y, sz, s.timber, "post").put(sx, y + 1, sz, s.timber, "post");
				else b.put(sx, y, sz, stone).put(sx, y + 1, sz, stone, "post").put(sx, y + 2, sz, stone, "pyramid");
				if (random() < .2 && s.plants[1]) b.put(x, y, z, s.plants[1][0], "plant");
			}
			deadTree(b, (a - 3) * flip, y, -3, between(random, 17, 21), s.log, random);
			site.set(lampPost(s), -2 * flip - (flip > 0 ? 1 : -1), 5).set(lampPost(s), 5, c + 3);
		}
	},
	church: {
		name: "Little church",
		home: null,
		tier: 3,
		about: "A stone chapel with tall windows, and a spire over the door that shows from far off.",
		reach: [
			-24,
			-26,
			24,
			28
		],
		land: (seed) => (x, z) => 2 - ease(13, 27, Math.hypot(x, z)) * 4 + hills(x, z, 18, seed % 997) * 1.6 * ease(13, 22, Math.hypot(x, z)),
		paths: [[
			[3, 28],
			[0, 20],
			[0, 12]
		]],
		shot: {
			up: 11,
			far: 92
		},
		trees: (x, z) => Math.hypot(x, z) > 18 && z < 2,
		make({ site, s, random, flip, rooms }) {
			const b = new Build();
			const [a, long, high] = [
				4,
				between(random, 9, 12),
				between(random, 6, 7)
			];
			const [z0, z1] = [-long + 2, 4];
			for (let x = -a; x <= a; x++) for (let z = z0; z <= z1; z++) {
				for (let y = -5; y < 0; y++) b.put(x, y, z, y === -1 && Math.abs(x) < a && z > z0 ? Math.abs(x) === 0 ? s.smooth : s.lane : s.rough);
				if (Math.abs(x) === a || z === z0) for (let y = 0; y < high; y++) b.put(x, y, z, y === high - 1 ? s.smooth : s.wall(x, y, z, y, high + 2));
			}
			for (const e of [-1, 1]) for (let z = z0; z <= z1; z += 4) {
				for (let y = -5; y < high - 2; y++) b.put(e * (a + 1), y, z, s.wall(e * (a + 1), y, z, y, high));
				b.put(e * (a + 1), high - 2, z, s.smooth, "stairs", e > 0 ? 1 : 3);
				if (z + 2 < z1) {
					for (let y = 2; y < high - 1; y++) b.put(e * a, y, z + 2, "window", "pane");
					b.put(e * (a + 1), 1, z + 2, s.smooth, "sill", e > 0 ? 1 : 3);
				}
			}
			for (const x of [-2, 2]) for (let y = 2; y < high - 1; y++) b.put(x, y, z0, "window", "pane");
			const pitch = pick(random, [1.5, 2]);
			const slope = (x) => high + .5 + (a + 1 - Math.abs(x)) * pitch;
			for (let z = z0; z <= z1; z++) for (let x = -a; x <= a; x++) if ((z - z0) % 4 === 0) b.put(x, high, z, s.timber, "lying", 1).strap(x, high, z);
			else if (Math.abs(x) === a) b.put(x, high, z, s.timber, "lying", 0);
			roof(b, [-a - 1, z0 - 1], [a + 1, z1], slope, (x, z) => Math.abs(x) === a + 1 || z === z0 - 1 ? s.edge : s.tiles(x, z), { snow: s.snow });
			props(b, [-a, z0], [a, z1], high + 1, slope, 4, [0, z0], s.timber);
			for (let x = -a + 1; x < a; x++) for (let y = high; y < slope(x) - 1; y++) b.put(x, y, z0, s.wall(x, y, z0, y, high + 2));
			for (let z = z0 - 1; z <= z1; z++) b.put(0, Math.ceil(slope(0)) - 1, z, s.edge).strap(0, Math.ceil(slope(0)) - 1, z).put(0, Math.ceil(slope(0)), z, s.edge, "slab");
			for (const [x, y] of [
				[0, 0],
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			]) b.put(x, high + 1 + y, z0, "window", "pane");
			b.join(bellTower(s), 0, 0, z1 + 3, 0);
			for (let y = 0; y < 3; y++) {
				b.clear(0, y, z1 + 1).clear(0, y, z1 + 2).clear(0, y, z1 + 3).clear(0, y, z1 + 4);
				if (y < 2) for (const x of [-1, 1]) b.clear(x, y, z1 + 3);
			}
			b.put(0, 3, z1 + 1, s.smooth).put(0, -1, z1 + 1, s.smooth);
			for (const x of [
				-1,
				0,
				1
			]) b.put(x, -1, z1 + 6, s.smooth, "slab");
			for (let z = z0 + 5; z < z1 - 1; z += 2) for (const x of [
				-3,
				-2,
				2,
				3
			]) b.add(x, 0, z, s.plank, "bench", 2);
			for (let z = z0 + 3; z <= z1; z++) b.add(0, 0, z, "rugRed", "rug");
			for (let x = -1; x <= 1; x++) b.put(x, 0, z0 + 2, s.smooth).put(x, 1, z0 + 2, "cream", x ? "candle" : "layer");
			for (let z = z0 + 4; z < z1; z += 4) b.put(0, high - 1, z, "iron", "hanging");
			site.set(b, 0, 0, 0);
			const y = site.ground(0, 0);
			rooms.push({
				name: "church",
				at: [
					0,
					y,
					0
				]
			});
			for (let i = 0; i < 4; i++) {
				const [x, z] = [flip * (9 + i % 2 * 3), -6 + (i >> 1) * 4];
				site.b.put(x, site.ground(x, z), z, s.smooth, i % 3 ? "half" : "wall", 0);
				if (i % 3 === 0) site.b.put(x, site.ground(x, z) + 1, z, s.smooth, "pyramid");
			}
			site.set(lampPost(s), -4, 13).set(lampPost(s), 4, 13).set(well(s), -12 * flip, 3);
		}
	},
	tradingPost: {
		name: "Trading post",
		home: null,
		tier: 2,
		about: "A merchant's house with stalls, a stable and a flag that can be seen for miles.",
		reach: [
			-28,
			-22,
			28,
			26
		],
		land: gentle(19, 1.8, 15),
		paths: [[
			[-28, 13],
			[-10, 12],
			[10, 12],
			[28, 14]
		], [[0, 12], [0, 1]]],
		shot: {
			up: 7,
			far: 92
		},
		trees: (x, z) => z < -13 || Math.abs(x) > 23 && z < 6,
		make({ site, s, random, flip, rooms }) {
			site.set(house$1(s, {
				a: 8,
				c: 4,
				ridge: "x",
				dormers: [-4, 4],
				pitch: 1.5,
				chimneys: [[pick(random, [-6, 5]), -2]],
				boxes: true,
				use: ["tavern", "store"]
			}), 0, -6, 0);
			rooms.push({
				name: "merchant's house",
				at: [
					0,
					site.ground(0, -6),
					-4
				]
			});
			const goods = [
				[
					"cabbage",
					"hay",
					"gold"
				],
				[
					"hide",
					"red",
					"hay"
				],
				[
					"gold",
					"blue",
					"cabbage"
				],
				[
					"green",
					"hide",
					"cream"
				]
			].sort(() => random() - .5);
			rest(site, stall(s, goods[0], pick(random, [
				"red",
				"gold",
				"green"
			])), -8 * flip, 5, 0, 2);
			rest(site, stall(s, goods[1], "blue"), -14 * flip, 6, 0, 2);
			if (random() < .6) rest(site, stall(s, goods[2], "green"), 7 * flip, 19, 2, 2);
			site.set(stable(s, 4), 17 * flip, -3, flip > 0 ? 3 : 1).set(noticeBoard(s), 5 * flip, 7, 0);
			const [x, z] = [9 * flip, 6];
			mast(site.b, x, site.ground(x, z), z, between(random, 17, 21), s);
			site.b.put(x, site.ground(x, z) + 9, z + 1, "iron", "branch", 0);
			hang(site.b, x, site.ground(x, z) + 7, z, 1, 0, s);
			site.set(lampPost(s), -4, 9).set(lampPost(s), 20 * flip, 16);
			rest(site, cart(s), -3 * flip, 16, 1, 2);
			rest(site, cart(s), 14 * flip, 9, 3, 2);
			rest(site, crates(between(random, 1, 99), 9), -12 * flip, -3, 0, 2);
			rest(site, crates(between(random, 1, 99), 6), 11 * flip, -1, 0, 2);
			rest(site, hayPile(), 12 * flip, 2, 0, 1);
			for (let i = 0; i < 5; i++) site.b.put((3 + i) * -flip, site.ground((3 + i) * -flip, 1), 1, s.timber, "fence");
		}
	},
	windmill: {
		name: "Windmill",
		home: "heartlands",
		tier: 3,
		about: "Turning sails above a wheat field. The easiest landmark to spot in the Heartlands.",
		reach: [
			-28,
			-24,
			28,
			28
		],
		land: (seed) => (x, z) => 3 - ease(9, 26, Math.hypot(x, z + 2)) * 4.4 + hills(x, z, 19, seed % 997) * 1.4 * ease(9, 16, Math.hypot(x, z)),
		pad: [
			13,
			9,
			8
		],
		paths: (flip, side) => [[
			[4, 28],
			[1, 16],
			...side ? [
				[6 * flip, 6],
				[7 * flip, -4],
				[5 * flip, -4]
			] : [[0, 5]]
		], [[1, 14], [8 * flip, 9]]],
		shot: {
			up: 10,
			far: 96
		},
		trees: (x, z) => Math.hypot(x, z) > 23 && z < 18,
		make({ site, s, random, flip, side, rooms }) {
			const way = side ? flip : 0;
			site.set(windmill$1(s), 0, -4, turn(way, 0));
			const [dx, dz] = WAYS[turn(way, 0)];
			rooms.push({
				name: "mill",
				at: [
					dx * 2,
					site.ground(0, -4),
					-4 + dz * 2
				]
			});
			site.set(field(s, 9, 11), flip > 0 ? 9 : -18, -13).set(field(s, 7, 9, pick(random, ["crop", "cabbage"])), flip > 0 ? -18 : 11, -12);
			site.set(house$1(s, {
				a: 4,
				c: 4,
				chimneys: [[-3, -3]],
				pitch: 1.5,
				boxes: true,
				use: ["store", "bedroom"]
			}), 13 * flip, 9, flip > 0 ? 3 : 1);
			rooms.push({
				name: "miller's house",
				at: [
					13 * flip,
					site.ground(13 * flip, 9),
					9
				]
			});
			site.set(lampPost(s), -2, 15);
			rest(site, cart(s), -5 * flip, 9, between(random, 0, 3), 2);
			rest(site, hayPile(), (side ? -6 : 6) * flip, 3, 0, 1);
			rest(site, hayPile(), -8 * flip, 4, 0, 1);
			rest(site, crates(between(random, 1, 99), 6), 7 * flip, 14, 0, 2);
		}
	},
	beacon: {
		name: "Signal beacon",
		home: "highlands",
		tier: 2,
		about: "A fire basket on a ridge-top tower, ready to warn the next valley.",
		reach: [
			-28,
			-28,
			28,
			30
		],
		land: (seed) => (x, z) => {
			const d = Math.hypot(x * .72, z);
			return -ledges(ease(8, 27, d) * 15, 4, .5) * (1 - .72 * (1 - ease(2, 7, Math.abs(x + Math.sin(z / 6) * 2))) * ease(0, 8, z)) + hills(x, z, 11, seed % 997) * 1.2 * ease(9, 16, d);
		},
		pad: [
			-13,
			1,
			7
		],
		paths: [[
			[0, 30],
			[-1, 18],
			[1, 9],
			[0, 4]
		]],
		shot: {
			up: 4,
			far: 96
		},
		trees: (x, z) => Math.hypot(x, z) > 20 && Math.abs(x) > 8,
		make({ site, s, random, flip, rooms }) {
			const b = new Build();
			const stone = between(random, 8, 11);
			const top = stone + 7;
			for (let y = -5; y < stone; y++) {
				const r = y < 2 ? 4 : y < stone - 3 ? 3 : 3;
				for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
					const out = Math.max(Math.abs(x), Math.abs(z));
					if (Math.abs(x) === r && Math.abs(z) === r && r === 4) continue;
					if (out === r || y < 0) b.put(x, y, z, s.wall(x, y, z, y, stone));
				}
			}
			for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (Math.max(Math.abs(x), Math.abs(z)) === 4 && !(Math.abs(x) === 4 && Math.abs(z) === 4)) b.put(x, 2, z, s.rough, "stairs", facing(x, z));
			for (let y = 0; y < 3; y++) b.clear(0, y, 3).clear(0, y, 4).put(0, y, 3, s.plankDark, "door", 0);
			b.clear(0, 2, 4).put(0, 3, 4, s.smooth, "sill", 0);
			for (let w = 1; w < 4; w++) {
				const [dx, dz] = WAYS[w];
				for (const y of [5, 6]) b.put(dx * 3, y, dz * 3, "coal", "pane");
			}
			for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
				const out = Math.max(Math.abs(x), Math.abs(z));
				b.put(x, stone, z, s.plank);
				if (out === 4) b.put(x, stone - 1, z, s.timber, (x + z) % 2 ? "brace" : "stairsTop", facing(x, z)).put(x, stone + 1, z, s.timber, "fence");
			}
			for (const x of [-2, 2]) for (const z of [-2, 2]) for (let y = stone + 1; y < top; y++) b.put(x, y, z, s.timber);
			for (let w = 0; w < 4; w++) {
				const [fx, fz] = WAYS[w];
				const [sx, sz] = WAYS[turn(w, 1)];
				for (let i = -1; i <= 1; i++) b.put(sx * i + fx * 2, top - 1, sz * i + fz * 2, s.timber, "lying", turn(w, 1));
				for (const e of [-1, 1]) b.put(sx * e + fx * 2, top - 2, sz * e + fz * 2, s.timber, "stairsTop", turn(w, e > 0 ? 3 : 1));
			}
			for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
				const out = Math.max(Math.abs(x), Math.abs(z));
				b.put(x, top, z, out === 3 ? "iron" : s.rough, out === 3 ? "slab" : "cube").strap(x, top, z);
			}
			for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
				const out = Math.max(Math.abs(x), Math.abs(z));
				if (Math.abs(x) === 2 && Math.abs(z) === 2) {
					for (let y = 1; y < 4; y++) b.put(x, top + y, z, "iron", "pole");
					continue;
				}
				if (out === 2) b.put(x, top + 1, z, "iron", "pane");
				else b.put(x, top + 1, z, x || z ? s.log : "embers", x || z ? "lying" : "cube", x ? 0 : 1).put(x, top + 2, z, x || z ? "flame" : "embers", x || z ? "pyramid" : "cube");
			}
			b.put(0, top + 3, 0, "flame", "pyramid");
			climb(b, 1, -2, 0, stone, 0, s);
			furnish(b, {
				x0: -2,
				z0: -2,
				x1: 2,
				z1: 2,
				y: 0,
				door: [0, 2]
			}, "store", s, stone);
			hang(b, 0, stone - 2, 0, 4, 0, s);
			site.set(b, 0, -1, 0);
			rooms.push({
				name: "beacon tower",
				at: [
					0,
					site.ground(0, -1),
					0
				]
			});
			site.set(house$1(s, {
				a: 4,
				c: 4,
				chimneys: [[2, -3]],
				porch: false
			}), -13 * flip, 1, flip > 0 ? 1 : 3);
			rooms.push({
				name: "keeper's hut",
				at: [
					-13 * flip,
					site.ground(-13 * flip, 1),
					1
				]
			});
			site.set(lampPost(s), 3 * flip, 7);
			rest(site, logPile(s), 7 * flip, 2, 0, 2);
			rest(site, logPile(s), 7 * flip, -3, 0, 2);
			rest(site, logPile(s), 10 * flip, 0, 1, 2);
		}
	},
	lighthouse: {
		name: "Lighthouse",
		home: "coast",
		tier: 3,
		about: "A striped tower on a headland, with its lamp lit and a jetty below.",
		reach: [
			-30,
			-24,
			30,
			36
		],
		sea: -5,
		pad: [
			-14,
			-2,
			8
		],
		paths: [[
			[-4, -24],
			[-2, -10],
			[0, 2]
		], [
			[0, 4],
			[9, 9],
			[10, 14]
		]],
		shot: {
			up: 12,
			far: 118
		},
		land: (seed) => (x, z) => {
			const shore = 15 + Math.sin(x / 7 + seed) * 2.4 - Math.abs(x) * .24;
			const land = 2 * ease(-22, -6, z) + hills(x, z, 14, seed % 997) * 1.3 * ease(8, 15, Math.hypot(x, z));
			return land + (-11 - land) * ease(shore - 1, shore + (Math.abs(x - 10) < 4 ? 9 : 4), z);
		},
		trees: (x, z) => z < -8 && Math.hypot(x, z) > 15 && Math.abs(x + 3) > 4,
		make({ site, s, random, flip, rooms }) {
			const b = new Build();
			const tall = between(random, 23, 27);
			const stripe = pick(random, [
				"terracotta",
				"clay",
				"red"
			]);
			const wide = (y) => 4.6 - Math.max(0, y) * (1.7 / tall);
			for (let y = -6; y < tall; y++) {
				const r = wide(y);
				const shell = new Set(rim(r).map((c) => `${c.x},${c.z}`));
				const inside = new Set(rim(r - 1).map((c) => `${c.x},${c.z}`));
				for (const c of disc(r)) if (shell.has(`${c.x},${c.z}`) || y > 0 && wide(y - 1) !== r && inside.has(`${c.x},${c.z}`) && c.d > r - 1.6 || y < 0) b.put(c.x, y, c.z, y < 4 ? s.wall(c.x, y, c.z, y, 8) : Math.floor((y - 4) / 5) % 2 ? stripe : "plasterWhite");
				else if (!c.x && !c.z) b.put(0, y, 0, s.timber);
				else if (y % 6 === 0) b.put(c.x, y, c.z, s.plank);
			}
			for (let y = 0; y < 3; y++) {
				for (let z = 3; z <= 5; z++) b.clear(0, y, z);
				b.put(0, y, 4, s.plankDark, "door", 0);
			}
			for (const e of [-1, 1]) for (let y = 0; y < 4; y++) b.put(e, y, 5, s.smooth);
			for (const x of [
				-1,
				0,
				1
			]) b.put(x, 3, 5, s.smooth).put(x, -1, 6, s.smooth, "slab");
			b.put(0, 4, 5, s.smooth, "slab");
			for (let y = 8; y < tall - 3; y += 6) {
				const [dx, dz] = WAYS[y / 2 % 4];
				const n = Math.floor(wide(y) + .3);
				for (const h of [0, 1]) for (let k = n - 1; k <= n; k++) b.clear(dx * k, y + h, dz * k).put(dx * n, y + h, dz * n, "window", "pane");
			}
			for (let y = 0; y <= tall; y++) b.put(0, y, -1, s.timber, "ladder", 2);
			for (const c of disc(4.4)) {
				b.put(c.x, tall, c.z, c.d > 2.6 ? s.smooth : s.plank);
				if (c.d > 3.6) b.put(c.x, tall + 1, c.z, "iron", "fence");
			}
			for (const c of rim(3.6)) b.put(c.x, tall - 1, c.z, s.smooth, "stairsTop", facing(c.x, c.z));
			b.put(0, tall, -1, s.timber, "ladder", 2);
			for (const c of rim(2)) for (let y = 1; y < 5; y++) {
				const post = c.x === 2 * Math.sign(c.z) && Math.abs(c.z) === 1 || c.z === -2 * Math.sign(c.x) && Math.abs(c.x) === 1;
				b.put(c.x, tall + y, c.z, post ? "iron" : "window", post ? "post" : "pane");
			}
			for (let y = 1; y < 3; y++) b.clear(0, tall + y, 2);
			b.put(0, tall + 1, 0, "brass").put(0, tall + 2, 0, "glow").put(0, tall + 3, 0, "glow").put(0, tall + 4, 0, "iron", "pole");
			for (const c of disc(2)) b.put(c.x, tall + 5, c.z, s.smooth);
			const peak = (x, z) => {
				const d = Math.hypot(x, z);
				return d > 3.4 ? null : tall + 6 + (1 - d / 3.5) ** .8 * 4;
			};
			roof(b, [-4, -4], [4, 4], peak, (x, z) => Math.hypot(x, z) > 2.6 ? s.edge : stripe === "red" ? s.tiles(x, z) : stripe, {});
			for (let y = tall + 6; y < tall + 9; y++) b.add(0, y, 0, s.timber);
			b.put(0, tall + 10, 0, "brass", "finial").put(0, tall + 11, 0, "iron", "pole");
			site.set(b, 0, 0, 0);
			rooms.push({
				name: "lighthouse",
				at: [
					0,
					site.ground(0, 0),
					3
				]
			});
			site.set(house$1(s, {
				a: 4,
				c: 6,
				pitch: 1.5,
				chimneys: [[2, -5]],
				dormers: [0],
				boxes: true
			}), -14 * flip, -2, flip > 0 ? 1 : 3);
			rooms.push({
				name: "keeper's cottage",
				at: [
					-14 * flip,
					site.ground(-14 * flip, -2),
					-2
				]
			});
			for (let x = -12; x <= 12; x++) {
				const z = 9;
				if (x > 5 && x < 12) continue;
				if (site.ground(x, z) > -2 && random() > .1) site.b.put(x, site.ground(x, z), z, s.rough, "wall");
			}
			for (let z = 13; z <= 30; z++) for (let x = 9; x <= 11; x++) {
				const y = Math.max(-4, Math.min(-4, site.ground(x, z)));
				if (site.ground(x, z) > y + 1) continue;
				site.b.put(x, y, z, s.plank);
				if (x !== 10 && z % 4 === 2) {
					for (let h = y - 1; h >= site.ground(x, z); h--) site.b.put(x, h, z, s.timber);
					for (let h = 1; h < 3; h++) site.b.put(x, y + h, z, s.timber, "post");
					if (z > 24) site.b.put(x, y + 3, z, "iron", "lamp");
				}
			}
			for (let z = -2; z <= 2; z++) {
				const end = Math.abs(z) === 2;
				for (let x = -1; x <= 1; x++) {
					const [px, pz] = [7 + x, 25 + z];
					if (end && x) continue;
					site.b.put(px, -6, pz, s.plank, "slabTop").put(px, -5, pz, s.plankDark, x || end ? "half" : "layer", end ? z > 0 ? 0 : 2 : x > 0 ? 1 : 3);
					if (!x && !end) site.b.put(px, -5, pz, s.plank, "layer");
				}
			}
			site.set(lampPost(s), -5, 6);
			rest(site, crates(between(random, 1, 99), 6), 5 * flip, -5, 0, 2);
		}
	},
	lodge: {
		name: "Hunting lodge",
		home: "frostlands",
		tier: 2,
		about: "A steep timber lodge, half buried in snow, with a stone chimney taller than the trees.",
		reach: [
			-28,
			-26,
			28,
			28
		],
		land: (seed) => (x, z) => hills(x, z, 16, seed % 997) * 2.2 * ease(13, 22, Math.hypot(x, z)) + ease(-12, -26, z) * 4,
		paths: [[
			[2, 28],
			[-1, 18],
			[0, 9]
		]],
		shot: {
			up: 8,
			far: 88
		},
		trees: (x, z) => Math.hypot(x, z) > 17 && z < 6,
		make({ site, s, random, flip, rooms }) {
			const b = new Build();
			const [a, c] = [between(random, 7, 8), between(random, 7, 9)];
			const slope = (x) => .5 + (a + 1 - Math.abs(x)) * 2;
			const ridge = Math.ceil(slope(0));
			for (let x = -a; x <= a; x++) for (let z = -c; z <= c; z++) for (let y = -5; y < 0; y++) b.put(x, y, z, y === -1 && Math.abs(x) < a && Math.abs(z) < c ? s.plank : s.rough);
			for (const e of [-1, 1]) for (let x = -a; x <= a; x++) for (let y = 0; y < slope(x) - 1; y++) {
				const z = e * c;
				const beam = x === 0 || y === 5 || y === 10 || Math.abs(x) === 4;
				b.put(x, y, z, beam ? s.timber : y < 5 ? s.log : s.board, y < 5 && !beam ? "lying" : "cube", 1);
			}
			for (const e of [-1, 1]) {
				for (const x of [
					-2,
					-1,
					1,
					2
				]) for (let y = 7; y < 10; y++) b.put(x, y, e * c, "window", "pane");
				for (const x of [-6, 6]) if (Math.abs(x) < a - 1) b.put(x, 1, e * c, "window", "pane");
			}
			roof(b, [-a - 1, -c - 2], [a + 1, c + 2], slope, (x, z) => Math.abs(z) === c + 2 ? s.edge : s.tiles(x, z), { snow: true });
			for (let z = -c + 2; z < c; z += 4) for (let x = -a + 1; x < a; x++) {
				for (let y = Math.ceil(slope(Math.abs(x) + 1)) - 3; y <= Math.ceil(slope(x)) - 3; y++) if (y >= 0) b.add(x, y, z, s.timber).strap(x, y, z);
				if (Math.abs(x) <= 2) b.put(x, 10, z, s.timber, "lying", 1).strap(x, 10, z);
			}
			for (const e of [-1, 1]) for (let z = -c + 1; z < c; z++) for (let y = 0; y < 4; y++) b.add(e * (a - 1), y, z, y === 3 ? s.timber : s.board);
			for (let y = 5; y < ridge - 2; y++) b.put(0, y, 0, s.timber);
			for (let z = -c; z <= c; z++) b.put(0, ridge - 3, z, s.timber, "lying", 0).strap(0, ridge - 3, z);
			for (let z = -c - 2; z <= c + 2; z++) b.put(0, ridge - 1, z, s.edge).strap(0, ridge - 1, z).put(0, ridge, z, "snowTop", "layer");
			for (const e of [-1, 1]) for (const k of [-1, 1]) b.put(0, ridge, e * (c + 2), s.timber).put(k, ridge + 1, e * (c + 2), s.timber, "stairsTop", k > 0 ? 1 : 3).put(0, ridge + 1, e * (c + 2), s.timber);
			for (let x = -a + 3; x <= a - 3; x++) for (let z = -c + 1; z <= -1; z++) b.put(x, 5, z, z === -1 ? s.timber : s.plank, z === -1 ? "lying" : "cube", 1).strap(x, 5, z);
			for (let x = -a + 4; x <= a - 4; x++) b.put(x, 6, -1, s.timber, "fence");
			const up = c === 8 ? -3 : -2;
			climb(b, a - 4, up, 0, 5, 0, s);
			b.clear(a - 4, 6, -1);
			for (let x = -a + 2; x <= a - 2; x++) for (let y = 0; y < 5; y++) if (!(x === -a + 3 && y < 3)) b.put(x, y, 0, x % 4 === 0 || y === 4 ? s.timber : s.board, y === 4 ? "lying" : "cube", 1);
			furnish(b, {
				x0: -a + 2,
				z0: -c + 4,
				x1: a - 2,
				z1: -1,
				y: 0,
				door: [-a + 3, -1],
				through: [a - 4, up]
			}, "store", s, a * 3 + c);
			for (let y = 0; y < 3; y++) {
				b.put(0, y, c, s.plankDark, "door", 0);
				for (const x of [-1, 1]) b.put(x, y, c, s.timber);
			}
			for (const x of [
				-1,
				0,
				1
			]) b.put(x, 3, c, s.timber, "lying", 1).put(x, -1, c + 1, s.plank).put(x, -1, c + 2, s.plank, "stairs", 0);
			for (const e of [-1, 1]) b.put(e, 4, c + 1, "cream", "beam", 1).put(e * 2, 4, c + 1, "cream", "post").put(e * 2, 5, c + 1, "cream", "post").put(e * 3, 5, c + 1, "cream", "beam", 1).put(e * 3, 6, c + 1, "cream", "post");
			b.put(0, 4, c + 1, s.timber);
			for (const e of [-1, 1]) b.put(e * 2, 2, c + 1, "iron", "sconce", 0);
			chimney(b, flip * (a - 3) - (flip > 0 ? 0 : 1), -c + 1, 0, ridge + 4, s);
			furnish(b, {
				x0: -a + 2,
				z0: 1,
				x1: a - 2,
				z1: c - 1,
				y: 0,
				door: [0, c - 1],
				through: [-a + 3, 1]
			}, "hall", s, a + c);
			furnish(b, {
				x0: -a + 4,
				z0: -c + 1,
				x1: a - 4,
				z1: -2,
				y: 6,
				door: [a - 4, up]
			}, "bedroom", s, a * c);
			site.set(b, 0, 0, 0);
			const floor = site.ground(0, 0);
			rooms.push({
				name: "lodge",
				at: [
					0,
					floor,
					c - 2
				]
			}, {
				name: "store",
				at: [
					0,
					floor,
					-3
				]
			}, {
				name: "loft",
				at: [
					0,
					floor + 6,
					-4
				]
			});
			for (const [x, z] of [[-12 * flip, 8], [-12 * flip, 13]]) {
				const y = site.ground(x, z);
				for (const e of [-2, 2]) for (let h = site.ground(x + e, z); h < y + 4; h++) site.b.put(x + e, h, z, s.timber, "post");
				for (let i = -2; i <= 2; i++) site.b.put(x + i, y + 4, z, s.timber, "rod", 1);
				for (const i of [
					-1,
					0,
					1
				]) for (const h of i ? [3] : [2, 3]) site.b.put(x + i, y + h, z, "hide", "sail", 0);
			}
			site.set(lampPost(s), 3 * flip, 15).set(campfire(s, false), -4 * flip, 20);
			rest(site, logPile(s), 12 * flip, 2, 0, 2);
			rest(site, logPile(s), 12 * flip, 6, 0, 2);
			rest(site, rack(s), 6 * flip, 12, 0, 2);
			rest(site, target(s), 15 * flip, 13, 2, 1);
			const sled = new Build();
			for (let i = -2; i <= 1; i++) for (const e of [
				-1,
				0,
				1
			]) sled.put(e, 0, i, e || i === -2 ? s.plank : "hide", "slab");
			for (const e of [-1, 1]) sled.put(e, 0, 2, s.timber, "stairs", 2);
			sled.put(0, 0, 3, "rope", "rod", 0).put(0, 0, 2, s.timber, "beam", 1);
			rest(site, sled, 9 * flip, 17, between(random, 0, 3));
		}
	},
	archway: {
		name: "Natural stone arch",
		home: "badlands",
		tier: 1,
		about: "Wind and water wore this through solid rock. Someone keeps a lantern under it.",
		reach: [
			-30,
			-22,
			30,
			24
		],
		land: (seed) => (x, z) => ledges(hills(x, z, 21, seed % 997) * 3 * ease(12, 24, Math.hypot(x, z * 1.3)) + .4, 2, .5),
		paths: [[
			[4, 24],
			[0, 10],
			[0, -10],
			[-5, -22]
		]],
		shot: {
			up: 9,
			far: 100
		},
		trees: (x, z) => Math.hypot(x * .7, z) > 16 && Math.abs(x) > 8 && z < 2,
		make({ site, random, s, flip }) {
			const { b } = site;
			const seed = between(random, 1, 9999);
			const [wide, tall, deep] = [
				between(random, 12, 15),
				between(random, 16, 21),
				between(random, 3, 4)
			];
			const bands = [
				"redRock",
				"redRock",
				"sandRock",
				"redRock",
				"ochreRock",
				"redRock",
				"sandRock"
			];
			/** How far inside the rock a place is. Less than 0 is open air. */
			const rock = (x, y, z) => {
				const r = Math.hypot(x / wide, y / tall);
				const thick = 3.1 + 2.6 * (1 - ease(0, tall * .7, y)) + hills(x + y, z, 7, seed) * 1.1 + (Math.sign(x) === flip ? .9 : 0);
				const across = deep + 1.6 * (1 - ease(0, tall * .55, y)) + hills(x, y, 6, seed + 3) * 1.2;
				const drift = Math.sin(x / 9 + seed) * 1.6;
				const worn = y % 7 === 4 ? -.5 : y % 7 === 2 ? .35 : 0;
				return Math.min(thick - Math.abs(r - 1) * (wide + tall) * .5, across - Math.abs(z - drift)) + worn;
			};
			const solid = /* @__PURE__ */ new Set();
			const reach = wide + 9;
			const base = Math.min(...[-wide, wide].map((x) => site.ground(x, 0)));
			for (let x = -reach; x <= reach; x++) for (let z = -9; z <= 9; z++) for (let y = 0; y < tall + 9; y++) if (rock(x, y, z) > 0) solid.add(`${x},${y},${z}`);
			const [sx, sz, high] = [
				flip * (wide + 11),
				-6,
				between(random, 6, 9)
			];
			for (const c of disc(4)) for (let y = 0; y < high; y++) if (c.d < 4.2 - y * .28 + hills(c.x + y, c.z, 4, seed) * .9) solid.add(`${sx + c.x},${y},${sz + c.z}`);
			const kept = new Set([...solid].filter((key) => key.split(",")[1] === "0"));
			for (const key of kept) {
				const [x, y, z] = key.split(",").map(Number);
				for (const [dx, dy, dz] of [
					[
						1,
						0,
						0
					],
					[
						-1,
						0,
						0
					],
					[
						0,
						1,
						0
					],
					[
						0,
						-1,
						0
					],
					[
						0,
						0,
						1
					],
					[
						0,
						0,
						-1
					]
				]) {
					const next = `${x + dx},${y + dy},${z + dz}`;
					if (solid.has(next)) kept.add(next);
				}
			}
			for (const key of kept) {
				const [x, y, z] = key.split(",").map(Number);
				b.put(x, base + y, z, bands[((base + y) % 7 + 7) % 7]);
				if (y === 0) for (let h = base - 1; h >= site.ground(x, z); h--) b.add(x, h, z, bands[(h % 7 + 7) % 7]);
			}
			for (const key of kept) {
				const [x, y, z] = key.split(",").map(Number);
				if (!kept.has(`${x},${y + 1},${z}`) && random() < .05) b.add(x, base + y + 1, z, "dryTuft", "plant");
			}
			const y = site.ground(0, 2);
			site.set(campfire(s, false), -4 * flip, 2, 1);
			rest(site, crates(between(random, 1, 99), 4), 3 * flip, 1, 0, 2);
			b.put(4 * flip, y, 5, s.timber, "post").put(4 * flip, y + 1, 5, s.timber, "post").put(4 * flip, y + 2, 5, s.timber, "post").put(4 * flip, y + 3, 5, "iron", "lamp");
		}
	},
	treehouse: {
		name: "Treehouse",
		home: "forest",
		tier: 2,
		about: "A hermit's home round the trunk of a giant tree, with a rope bridge to a lookout.",
		reach: [
			-30,
			-26,
			32,
			28
		],
		land: (seed) => (x, z) => hills(x, z, 18, seed % 997) * 2 * ease(8, 18, Math.hypot(x, z)),
		paths: [[
			[-3, 28],
			[0, 16],
			[0, 7]
		]],
		shot: {
			up: 15,
			far: 118
		},
		trees: (x, z) => Math.hypot(x, z) > 24 && z < 12 && x < 24,
		make({ site, s, random, flip, rooms }) {
			const { b } = site;
			const ground = site.ground(0, 0);
			const [floor, tall] = [ground + between(random, 9, 11), ground + between(random, 30, 35)];
			const log = s.log;
			const leaf = `${s.wood}Leaves`;
			/** A tree with a thick trunk, spreading roots and a wide crown. `bare` is where its branches start. */
			const grow = (x, z, top, thick, bare) => {
				const from = site.ground(x, z);
				const radius = (y) => thick * (1 - .45 * ((y - from) / (top - from)));
				for (let y = from - 4; y <= top; y++) for (const c of disc(Math.max(0, radius(y)))) b.put(x + c.x, y, z + c.z, log);
				for (let i = 0; i < 7; i++) {
					const a = i * .9 + random() * .4;
					const out = thick + 1.6 + random() * 2;
					limb(b, [
						x,
						from + 2,
						z
					], [
						Math.round(x + Math.cos(a) * out),
						from - 1,
						Math.round(z + Math.sin(a) * out)
					], log, true);
				}
				const tips = [[
					x,
					top,
					z
				]];
				const many = Math.round(thick * 5) + 4;
				for (let i = 0; i < many; i++) {
					const y = Math.round(bare + (top - bare) * i / many);
					const a = i * 2.4 + random() * .5;
					const out = (5 + thick * 2) * (1 - .55 * ((y - bare) / (top - bare))) * (.8 + random() * .4);
					const tip = [
						Math.round(x + Math.cos(a) * out),
						y + between(random, 1, 3),
						Math.round(z + Math.sin(a) * out)
					];
					limb(b, [
						x,
						y,
						z
					], tip, log);
					tips.push(tip);
					if (out > 5) tips.push([
						Math.round(x + Math.cos(a) * out * .55),
						y + 2,
						Math.round(z + Math.sin(a) * out * .55)
					]);
					for (const e of [-1, 1]) if (out > 5) {
						const fork = [
							Math.round(tip[0] + Math.cos(a + e) * 3),
							tip[1] + 1,
							Math.round(tip[2] + Math.sin(a + e) * 3)
						];
						limb(b, tip, fork, log);
						tips.push(fork);
					}
				}
				for (const [tx, ty, tz] of tips) for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) for (let k = -3; k <= 3; k++) if (Math.hypot(i, j * 1.35, k) < 3.3 - random() * .7 && Math.abs(i) + Math.abs(j) + Math.abs(k) <= 4) b.add(tx + i, ty + j, tz + k, leaf);
			};
			const [lx, lz] = [18 * flip, -7];
			grow(0, 0, tall, 2.7, floor + 9);
			grow(lx, lz, floor + 15, 1.6, floor + 7);
			/** A round deck on a trunk, held up by struts from lower down. */
			const deck = (x, z, y, r, trunk) => {
				for (const c of disc(r)) if (c.d > trunk) b.put(x + c.x, y, z + c.z, c.d > r - .7 ? s.timber : s.plank);
				for (const c of rim(r)) b.put(x + c.x, y + 1, z + c.z, s.timber, "fence");
				for (let i = 0; i < 8; i++) {
					const a = i / 8 * Math.PI * 2 + .2;
					limb(b, [
						Math.round(x + Math.cos(a) * trunk),
						y - 4,
						Math.round(z + Math.sin(a) * trunk)
					], [
						Math.round(x + Math.cos(a) * (r - 1)),
						y - 1,
						Math.round(z + Math.sin(a) * (r - 1))
					], s.timber);
				}
			};
			deck(0, 0, floor, 7, 2);
			deck(lx, lz, floor + 1, 3.4, 1);
			const trunk = [...b.cells].filter(([key]) => {
				const [x, y, z] = Build.place(key);
				return Math.hypot(x, z) <= 2.6 && y > floor && y < floor + 18;
			});
			const a = 4;
			for (let x = -4; x <= a; x++) for (let z = -4; z <= a; z++) for (let y = 1; y < 5; y++) {
				const [ex, ez] = [Math.abs(x) === a, Math.abs(z) === a];
				if (!ex && !ez) {
					b.clear(x, floor + y, z);
					continue;
				}
				if (ex && ez) b.put(x, floor + y, z, log);
				else if (y === 4) b.put(x, floor + y, z, s.timber, "lying", ez ? 1 : 0);
				else b.put(x, floor + y, z, y === 1 ? s.board : s.fill, "half", ez ? z > 0 ? 0 : 2 : x > 0 ? 1 : 3);
			}
			for (const [x, z] of [
				[a, 1],
				[a, -1],
				[-4, 1],
				[-4, -1],
				[2, -4],
				[-2, -4],
				[3, a],
				[-3, a]
			]) for (const y of [2, 3]) b.put(x, floor + y, z, "window", "pane");
			for (let y = 1; y < 4; y++) b.put(0, floor + y, a, y < 4 ? s.plankDark : s.timber, "door", 0).put(-1, floor + y, a, s.timber).put(1, floor + y, a, s.timber);
			hip(b, 0, floor + 5, 0, 6, 6, s, 1.5, false, floor + 5);
			for (let x = -4; x <= a; x++) for (let z = -4; z <= a; z++) b.add(x, floor + 5, z, s.plank);
			for (const [key, kind] of trunk) {
				const [x, y, z] = Build.place(key);
				b.put(x, y, z, kind.block);
			}
			for (const [x, z] of [[3, 3], [-3, -3]]) b.put(x, floor + 4, z, "iron", "hanging");
			b.put(-3, floor + 1, 2, `${s.plankDark}+${s.flag}`, "bedFoot", 0).put(-3, floor + 1, 1, `${s.plankDark}+${s.flag}`, "bedHead", 0).put(3, floor + 1, -2, s.plank, "table").put(3, floor + 2, -2, "cream", "candle").put(2, floor + 1, -3, s.plank, "stool").put(-2, floor + 1, -3, s.plank, "chest", 0).put(3, floor + 1, 2, "barrel");
			rooms.push({
				name: "treehouse",
				at: [
					3,
					floor + 1,
					3
				]
			});
			const [fromX, toX] = [6 * flip, lx - 3 * flip];
			const steps = Math.abs(toX - fromX);
			for (let i = 0; i <= steps; i++) {
				const t = i / steps;
				const x = fromX + flip * i;
				const z = Math.round(-1 + (lz + 1) * t);
				const y = Math.round(floor + t - Math.sin(t * Math.PI) * 1.6);
				for (const k of [
					-1,
					0,
					1
				]) {
					b.clear(x, y + 1, z + k);
					b.put(x, y, z + k, s.plank).strap(x, y, z + k);
					for (let h = 2; h < 4; h++) if (!k && b.get(x, y + h, z)?.block === leaf) b.clear(x, y + h, z);
				}
				for (const k of [-2, 2]) b.put(x, y, z + k, s.timber, "lying", 1).strap(x, y, z + k).put(x, y + 1, z + k, "rope", "fence");
			}
			for (const t of [.34, .72]) {
				const i = Math.round(steps * t);
				const [px, pz] = [fromX + flip * i, Math.round(-1 + (lz + 1) * (i / steps))];
				for (let y = site.ground(px, pz) - 3; y < Math.round(floor + i / steps - Math.sin(i / steps * Math.PI) * 1.6); y++) b.put(px, y, pz, log);
			}
			rooms.push({
				name: "lookout",
				at: [
					lx + 2 * flip,
					floor + 2,
					lz
				]
			});
			for (let y = ground; y <= floor; y++) {
				let z = 7;
				while (z > 1 && !b.has(0, y, z - 1)) z--;
				if (y < floor) b.add(0, y, 6, s.timber, "ladder", 0).add(0, y, 5, log);
			}
			b.put(0, floor, 6, s.timber, "ladder", 0);
			b.clear(0, floor + 1, 7).clear(0, floor + 1, 6);
			for (let i = 0; i < 4; i++) {
				const [x, z] = [
					[5, 4],
					[-5, 4],
					[5, -4],
					[-5, -4]
				][i];
				let y = floor - 1;
				while (b.has(x, y, z)) y--;
				b.add(x, y, z, "iron", "hanging");
			}
			site.set(campfire(s, false), -7 * flip, 14).set(lampPost(s), 3, 17);
			rest(site, logPile(s), -9 * flip, 6, 1, 2);
			rest(site, crates(between(random, 1, 99), 5), 8 * flip, 7, 0, 2);
		}
	}
};
Object.fromEntries(Object.entries(LANDMARKS).map(([key, { name }]) => [key, name]));
/** Makes one. The same seed always gives the same one. Landmarks that belong to a biome are always made from its materials. */
/** `real` is the height of the game's own land, measured from where this stands: see Site. */
function landmark(kind, seed, region, real) {
	const plan = kind === "ruin" ? ruin : LANDMARKS[kind];
	const where = plan.home ?? region;
	const random = randomFrom(seed * 7919 + kind.length * 104729 + kind.charCodeAt(0));
	const { cloth } = REGIONS$1[where];
	const s = styleFor(where, plan.tier, { cloth: pick(random, [
		cloth,
		"Red",
		"Blue",
		"Green",
		"Gold"
	]) });
	const flip = random() < .5 ? 1 : -1;
	const natural = plan.land(seed);
	const [padX, padZ, r] = plan.pad ?? [
		0,
		0,
		-99
	];
	const level = (x, z) => {
		const near = 1 - ease(r, r + 5, Math.hypot(x - padX * flip, z - padZ));
		return near ? natural(x, z) * (1 - near) + natural(padX * flip, padZ) * near : natural(x, z);
	};
	const site = new Site(s, plan.reach, level, plan.sea ?? -99, void 0, real);
	const side = (seed & 2) > 0;
	const paths = typeof plan.paths === "function" ? plan.paths(flip, side) : plan.paths;
	for (const path of paths) site.lane(path, 1.3);
	site.lay();
	const rooms = [];
	plan.make({
		site,
		s,
		random,
		flip,
		side,
		rooms
	});
	const [, , x1, z1] = plan.reach;
	if (plan.trees) site.woods(Math.round(x1 * z1 / 45), 6, plan.trees, seed + 3);
	const { b } = site.plants();
	const [rx, rz] = paths[0][0];
	const start = [Math.max(plan.reach[0] + 2, Math.min(x1 - 2, rx)), Math.max(plan.reach[1] + 2, Math.min(z1 - 2, rz))];
	return {
		build: b,
		name: plan.name,
		about: plan.about,
		shot: {
			at: [
				0,
				plan.shot.up,
				0
			],
			turn: 28,
			up: 17,
			far: plan.shot.far
		},
		road: [
			start[0],
			site.ground(...start),
			start[1]
		],
		rooms,
		site,
		open: (x, z) => !!plan.trees?.(x, z)
	};
}
// src/world/collapse.ts
var SIDES = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];
/** The same four, numbered as they are in shapes.ts. */
var SIDE_NUMBER = [
	0,
	1,
	4,
	5
];
var UNSUPPORTED = 65535;
var spans = MATERIAL.flatMap((m) => m?.span ? [m.span] : []);
/** Most things reach no further than this. Only look further if something nearby does, such as leaves or iron, because it's up to four times the work. */
var USUAL_SPAN = 4;
var divisor = (a, b) => b === 0 ? a : divisor(b, a % b);
/** A full reach in whole-number parts, so that a quarter and a half are both exact. */
var REACH = spans.reduce((a, b) => a * b / divisor(a, b), 1);
/** How much reach one step sideways uses, by block number. 0 for anything that isn't built. */
var STEP$1 = /* @__PURE__ */ new Uint16Array(256);
MATERIAL.forEach((m, block) => {
	if (m?.span) STEP$1[block] = REACH / m.span;
});
/** 1 for each kind, by block number. These are asked about so often that looking up the material each time is slow. */
var [TERRAIN, LOG, LEAVES] = [
	["terrain", "log"],
	["log"],
	["leaves"]
].map((kinds) => Uint8Array.from({ length: 256 }, (_, block) => Number(kinds.includes(MATERIAL[block]?.kind ?? ""))));
var isTerrain = (block) => TERRAIN[block] === 1;
var isLog = (block) => LOG[block] === 1;
var isLeaves = (block) => LEAVES[block] === 1;
/** Fittings weigh so little that they reach as far as iron, whatever they're made of. */
var FITTING_STEP = REACH / 8;
/**
* Returns every block that should fall after the blocks at `changed` were broken, placed or blown up, lowest first.
* Make the changes first. Nothing is changed here.
*
* It only looks near the changes, so the size of the whole castle doesn't matter. That's safe because a block's
* support is never further away sideways than the longest span of anything about. It also means every changed block has to be passed in:
* a change that's missed can leave blocks floating. Only loose terrain is searched whole, which is slow if it's huge.
*/
function findFalling(world, changed) {
	const columns = /* @__PURE__ */ new Map();
	const inReach = [];
	const lumps = /* @__PURE__ */ new Map();
	const keyOf = (x, z) => (x + 32768) * 65536 + z + 32768;
	const cellKey = (column, y) => keyOf(column.x, column.z) * 128 + y;
	function columnAt(x, z) {
		const key = keyOf(x, z);
		let column = columns.get(key);
		if (!column) {
			const blocks = /* @__PURE__ */ new Uint8Array(128);
			const cells = Math.max(x, -x - 1, z, -z - 1) < 2560 ? world.chunk?.(x >> 4, z >> 4) : void 0;
			if (cells) for (let y = 0, at = blockIndex(x & 15, 0, z & 15); y < 128; y++, at += 256) blocks[y] = cells[at];
			else for (let y = 0; y < 128; y++) blocks[y] = world.get(x, y, z);
			let groundTop = 0;
			while (groundTop < 128 && TERRAIN[blocks[groundTop]]) groundTop++;
			let top = 128;
			while (top > groundTop && blocks[top - 1] === BLOCK.air) top--;
			const all = world.forms?.(x >> 4, z >> 4);
			const forms = all ? /* @__PURE__ */ new Uint8Array(128) : null;
			if (forms) for (let y = 0; y < 128; y++) forms[y] = all[blockIndex(x & 15, y, z & 15)];
			column = {
				x,
				z,
				blocks,
				forms,
				used: (/* @__PURE__ */ new Uint16Array(128)).fill(UNSUPPORTED),
				groundTop,
				top,
				far: 1e400,
				sides: []
			};
			columns.set(key, column);
		}
		return column;
	}
	const beside = (column, side) => column.sides[side] ??= columnAt(column.x + SIDES[side][0], column.z + SIDES[side][1]);
	/** True if these two neighbours touch, so that one could hold up the other. `side` is as in shapes.ts, going from a to b. */
	const touching = (a, ay, b, by, side) => !a.forms && !b.forms || joins(a.forms?.[ay] ?? 0, b.forms?.[by] ?? 0, side);
	const isFitting = (column, y) => column.forms !== null && FITTING[column.forms[y]] === 1;
	const stepAt = (column, y) => {
		const step = STEP$1[column.blocks[y]];
		return step && isFitting(column, y) ? Math.min(step, FITTING_STEP) : step;
	};
	const isFixed = (column, y) => y < column.groundTop || column.blocks[y] === BLOCK.ice && WET[column.blocks[y - 1]] === 1;
	/** The loose lump this terrain block belongs to, or null if it's joined to the ground. */
	function lumpAt(column, y) {
		if (isFixed(column, y)) return null;
		const known = lumps.get(cellKey(column, y));
		if (known !== void 0) return known;
		const lump = {
			cells: [{
				column,
				y
			}],
			held: false
		};
		const seen = /* @__PURE__ */ new Set([cellKey(column, y)]);
		let grounded = false;
		const visit = (next, ny) => {
			if (ny < 0 || ny >= 128 || !isTerrain(next.blocks[ny])) return;
			const key = cellKey(next, ny);
			if (isFixed(next, ny) || lumps.get(key) === null) grounded = true;
			else if (!seen.has(key)) {
				seen.add(key);
				lump.cells.push({
					column: next,
					y: ny
				});
			}
		};
		for (let i = 0; i < lump.cells.length && !grounded; i++) {
			const cell = lump.cells[i];
			visit(cell.column, cell.y - 1);
			for (let side = 0; side < 4; side++) visit(beside(cell.column, side), cell.y);
			visit(cell.column, cell.y + 1);
		}
		const result = grounded ? null : lump;
		for (const key of seen) lumps.set(key, result);
		return result;
	}
	const found = /* @__PURE__ */ new Set();
	const noteLump = (column, y) => {
		const lump = y >= 0 && y < 128 && isTerrain(column.blocks[y]) ? lumpAt(column, y) : null;
		if (!lump || found.has(lump)) return;
		found.add(lump);
		for (const cell of lump.cells) spread(cell.column);
	};
	const queue = [];
	function spread(column) {
		if (column.far === 0) return;
		if (column.far === 1e400) inReach.push(column);
		column.far = 0;
		queue.push(column);
	}
	/** Parts of trees that were destroyed, and what they were. */
	const destroyed = /* @__PURE__ */ new Map();
	const blownLogs = [];
	for (const { x, y, z, block } of changed) {
		const column = columnAt(x, z);
		spread(column);
		if (block && (isLog(block) || isLeaves(block)) && column.blocks[y] === BLOCK.air) {
			destroyed.set(cellKey(column, y), block);
			if (isLog(block)) blownLogs.push({
				x,
				y,
				z
			});
		}
		for (const ny of [
			y - 1,
			y,
			y + 1
		]) noteLump(column, ny);
		for (let side = 0; side < 4; side++) noteLump(beside(column, side), y);
	}
	let span = USUAL_SPAN;
	/** Columns at the edge of the search, to carry on from if it has to go further. */
	let edge = [];
	for (let i = 0; i < queue.length; i++) {
		const column = queue[i];
		for (let y = column.groundTop; y < column.top; y++) {
			const step = stepAt(column, y);
			if (!step) continue;
			if (step * span < REACH) {
				span = Math.ceil(REACH / step);
				queue.push(...edge);
				edge = [];
			}
			noteLump(column, y - 1);
			noteLump(column, y + 1);
			for (let side = 0; side < 4; side++) noteLump(beside(column, side), y);
		}
		if (column.far === span * 2) {
			edge.push(column);
			continue;
		}
		for (let side = 0; side < 4; side++) {
			const next = beside(column, side);
			if (next.far <= column.far + 1) continue;
			if (next.far === 1e400) inReach.push(next);
			next.far = column.far + 1;
			queue.push(next);
		}
	}
	const waiting = Array.from({ length: REACH + 1 }, () => []);
	const support = (column, y, used) => {
		if (used > REACH || used >= column.used[y] || column.far === 1e400) return;
		column.used[y] = used;
		waiting[used].push({
			column,
			y
		});
	};
	const canHang = (column, y) => isLeaves(column.blocks[y]) || isFitting(column, y);
	/** Passes support on from a block that stands: free to the block above, one step to each side. */
	const pass = (column, y, used) => {
		const leaves = isLeaves(column.blocks[y]);
		const fitting = isFitting(column, y);
		if (y + 1 < 128 && (!fitting || isFitting(column, y + 1)) && touching(column, y, column, y + 1, 2)) reach(column, y + 1, used, false, leaves);
		for (let side = 0; side < 4; side++) {
			const next = beside(column, side);
			if ((!fitting || isFitting(next, y)) && touching(column, y, next, y, SIDE_NUMBER[side])) reach(next, y, used, true, leaves);
		}
		if (y > 0 && canHang(column, y - 1)) reach(column, y - 1, used, true, leaves);
	};
	const reach = (column, y, used, takesStep, fromLeaves) => {
		const block = column.blocks[y];
		if (STEP$1[block]) support(column, y, used + (takesStep ? stepAt(column, y) : 0));
		else if (isTerrain(block) && !fromLeaves) {
			const lump = lumpAt(column, y);
			if (!lump || lump.held) return;
			lump.held = true;
			for (const cell of lump.cells) pass(cell.column, cell.y, used);
		}
	};
	const isGround = (column, y) => isTerrain(column.blocks[y]) && !lumpAt(column, y);
	function spreadSupport() {
		for (const column of inReach) for (let y = column.groundTop; y < column.top; y++) {
			const step = stepAt(column, y);
			if (!step) continue;
			if (y === 0 || isGround(column, y - 1) && touching(column, y - 1, column, y, 2)) support(column, y, 0);
			else {
				for (let side = 0; side < 4; side++) if (isGround(beside(column, side), y) && touching(column, y, beside(column, side), y, SIDE_NUMBER[side])) support(column, y, step);
				if (y + 1 < 128 && canHang(column, y) && isGround(column, y + 1)) support(column, y, step);
			}
		}
		for (let used = 0; used <= REACH; used++) {
			for (const { column, y } of waiting[used]) if (column.used[y] === used) pass(column, y, used);
			waiting[used] = [];
		}
	}
	spreadSupport();
	const crowns = /* @__PURE__ */ new Map();
	const nearLogs = Array.from({ length: REACH + 1 }, () => []);
	const follow = (column, y, used, takesStep) => {
		if (y < 0 || y >= 128) return;
		const block = column.blocks[y] || destroyed.get(cellKey(column, y)) || BLOCK.air;
		if (!isLeaves(block)) return;
		const far = used + (takesStep ? STEP$1[block] : 0);
		if (far > REACH || far > column.used[y]) return;
		nearLogs[far].push({
			column,
			y
		});
	};
	const followAround = (column, y, used) => {
		follow(column, y + 1, used, false);
		for (let side = 0; side < 4; side++) follow(beside(column, side), y, used, true);
		follow(column, y - 1, used, true);
	};
	for (const lump of found) if (!lump.held) {
		for (const { column, y } of lump.cells) if (isLog(column.blocks[y])) followAround(column, y, 0);
	}
	for (const { x, y, z } of blownLogs) followAround(columnAt(x, z), y, 0);
	for (let used = 0; used <= REACH; used++) for (const spot of nearLogs[used]) {
		const key = cellKey(spot.column, spot.y);
		if (crowns.has(key)) continue;
		crowns.set(key, spot);
		followAround(spot.column, spot.y, used);
	}
	const isBuilt = (column, y) => STEP$1[column.blocks[y]] > 0 && !isLeaves(column.blocks[y]);
	const carriesSomething = ({ column, y }) => isBuilt(column, y + 1) || SIDES.some((_, side) => isBuilt(beside(column, side), y));
	if ([...crowns.values()].some(carriesSomething)) {
		const leaves = [...crowns.values()].map((spot) => ({
			...spot,
			block: spot.column.blocks[spot.y]
		}));
		for (const { column, y } of leaves) column.blocks[y] = BLOCK.air;
		for (const column of inReach) column.used.fill(UNSUPPORTED);
		for (const lump of lumps.values()) if (lump) lump.held = false;
		spreadSupport();
		for (const { column, y, block } of leaves) column.blocks[y] = block;
	}
	for (const { column, y } of crowns.values()) column.used[y] = UNSUPPORTED;
	const falling = [];
	const fall = (column, y) => falling.push({
		x: column.x,
		y,
		z: column.z,
		block: column.blocks[y],
		form: column.forms?.[y] || void 0
	});
	for (const column of inReach) {
		if (column.far > span) continue;
		for (let y = column.groundTop; y < column.top; y++) if (STEP$1[column.blocks[y]] && column.used[y] === UNSUPPORTED) fall(column, y);
	}
	for (const lump of found) if (!lump.held) for (const cell of lump.cells) fall(cell.column, cell.y);
	return falling.sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
}
// src/world/kit/settle.ts
var ROUNDS = 8;
var keyOf$3 = (x, y, z) => ((x + 4096) * 8192 + z + 4096) * 256 + y;
var isBuilt = (block) => MATERIAL[block]?.kind === "built";
var STRAPPED = {
	wood: BLOCK.strappedTimber,
	stone: BLOCK.strappedStone
};
/**
* Makes sure everything stands by the game's own rule. Thin posts and beams that something leans on become whole blocks,
* and anything reaching too far gets iron straps. Whatever still can't stand is left out. `ground` is the height of the land.
*/
function settle(cells, ground) {
	const all = new Map(cells.map((cell) => [keyOf$3(cell.x, cell.y, cell.z), cell]));
	const shaped = {
		get: (x, y, z) => all.get(keyOf$3(x, y, z))?.block ?? (y < ground(x, z) ? BLOCK.rock : BLOCK.air),
		form: (x, y, z) => all.get(keyOf$3(x, y, z))?.form ?? 0,
		forms: (cx, cz) => chunks.get(`${cx},${cz}`)
	};
	let chunks = /* @__PURE__ */ new Map();
	const shapes = () => {
		chunks = /* @__PURE__ */ new Map();
		for (const { x, y, z, form } of all.values()) {
			if (!form) continue;
			const key = `${x >> 4},${z >> 4}`;
			let forms = chunks.get(key);
			if (!forms) chunks.set(key, forms = /* @__PURE__ */ new Uint8Array(32768));
			forms[y << 8 | (z & 15) << 4 | x & 15] = form;
		}
	};
	for (let round = 0; round < ROUNDS; round++) {
		shapes();
		const falls = findFalling(shaped, all.values());
		if (!falls.length) break;
		const down = new Set(falls.map(({ x, y, z }) => keyOf$3(x, y, z)));
		let changed = false;
		for (const { x, y, z } of falls) {
			const cell = all.get(keyOf$3(x, y, z));
			if (!cell || !isBuilt(cell.block) || round === 7) continue;
			for (const side of [
				3,
				0,
				1,
				4,
				5
			]) {
				const [dx, dy, dz] = SIDE[side];
				const key = keyOf$3(x + dx, y + dy, z + dz);
				const next = all.get(key);
				if (!next || down.has(key) || !isBuilt(next.block) || FITTING[next.form]) continue;
				if (joins(cell.form, next.form, side)) {
					if (MATERIAL[cell.block].span >= 8 || FITTING[cell.form]) continue;
					cell.block = MATERIAL[cell.block].weight > 2 ? STRAPPED.stone : STRAPPED.wood;
				} else if (joins(cell.form, 0, side)) next.form = 0;
				else if (joins(0, next.form, side)) cell.form = 0;
				else cell.form = next.form = 0;
				changed = true;
				break;
			}
		}
		if (changed && round < 6) continue;
		for (const key of down) all.delete(key);
	}
	return [...all.values()];
}
// src/world/kit/shapes.ts
/** A diagonal timber across the front of a half-depth wall, in small steps. */
var slant = (way) => Array.from({ length: 8 }, (_, i) => {
	const x = way > 0 ? i * 2 : 14 - i * 2;
	return [
		Math.max(0, x - 2),
		i * 2,
		9,
		Math.min(16, x + 4),
		i * 2 + 2,
		12.5
	];
});
[...slant(1)], [...slant(-1)], [...slant(1), ...slant(-1)];
// src/world/kit/stands.ts
/** Lamps, flags, banners, glass and so on hang on to what they're fixed to, and carry nothing. */
var FIXTURES = /* @__PURE__ */ new Set([
	"plant",
	"cloth",
	"flag",
	"lamp",
	"hanging",
	"torch",
	"pane",
	"panel",
	"door",
	"sill",
	"layer",
	"pole",
	"finial",
	"ladder",
	"small",
	"tip",
	"pyramid",
	"rod",
	"bedHead",
	"bedFoot",
	"chair",
	"throne",
	"bench",
	"shelf",
	"chest",
	"rug",
	"candle",
	"desk",
	"keg",
	"armour",
	"arms",
	"stool",
	"pot",
	"table",
	"branch",
	"sconce",
	"box",
	"cauldron",
	"sail"
]);
var GROUND = /(Rock|Side|Top)$|^(grass|forestGrass|alpineGrass|snow|dryGrass|dirt|rock|sand|gravel|mud|lane|laneSnow|lanePale|iceBlock|water)$/;
var STONE = /^(limestone|granite|pale|basalt|sandstone|moss)[A-Z]|^brass|^embers|^coal/;
function numberOf(kind) {
	const { block, shape } = kind;
	if (GROUND.test(block) && block !== "snowTop") return BLOCK.rock;
	if (/Leaves$/.test(block)) return BLOCK.oakLeaves;
	if (/Log$/.test(block) && shape === "cube") return BLOCK.oakLog;
	if (block === "iron" || kind.braced) return BLOCK.iron;
	return STONE.test(block) ? BLOCK.stone : BLOCK.wood;
}
var FULL$1 = 8;
var BESIDE = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];
var braceable = (kind) => !kind.braced && kind.block !== "iron" && !GROUND.test(kind.block) && !/Leaves$|Log$/.test(kind.block);
/** What each block costs to reach across, and which ones rest on the ground (0) or beside it. */
function weigh(build) {
	const step = /* @__PURE__ */ new Map();
	const ground = /* @__PURE__ */ new Set();
	const low = /* @__PURE__ */ new Map();
	for (const [key, kind] of build.cells) {
		const [x, y, z] = Build.place(key);
		if (FIXTURES.has(kind.shape)) continue;
		const column = Build.key(x, 0, z);
		low.set(column, Math.min(low.get(column) ?? 1e400, y));
		const number = numberOf(kind);
		if (number === BLOCK.rock) ground.add(key);
		else step.set(key, number === BLOCK.iron ? 1 : number === BLOCK.stone ? 4 : 2);
	}
	const buried = (x, y, z) => ground.has(Build.key(x, y, z)) || !!build.land && !build.has(x, y, z) && y < build.land(x, z);
	const rooted = [...step.keys()].filter((key) => {
		const kind = build.cells.get(key);
		const [x, y, z] = Build.place(key);
		return /Log$/.test(kind.block) && kind.shape === "cube" && (buried(x, y - 1, z) || y < 0 && low.get(Build.key(x, 0, z)) === y);
	});
	for (const key of rooted) ground.add(key);
	for (const key of rooted) {
		step.delete(key);
		const [x, y, z] = Build.place(key);
		for (const [i, j, k] of [
			[
				1,
				0,
				0
			],
			[
				-1,
				0,
				0
			],
			[
				0,
				1,
				0
			],
			[
				0,
				-1,
				0
			],
			[
				0,
				0,
				1
			],
			[
				0,
				0,
				-1
			]
		]) {
			const next = Build.key(x + i, y + j, z + k);
			const kind = build.cells.get(next);
			if (kind && !ground.has(next) && /Log$/.test(kind.block) && kind.shape === "cube") {
				ground.add(next);
				rooted.push(next);
			}
		}
	}
	const rests = [];
	const leans = [];
	for (const key of step.keys()) {
		const [x, y, z] = Build.place(key);
		if (buried(x, y - 1, z) || y < 0 && low.get(Build.key(x, 0, z)) === y) rests.push(key);
		else if (BESIDE.some(([i, k]) => buried(x + i, y, z + k))) leans.push(key);
	}
	return {
		step,
		rests,
		leans
	};
}
/**
* The same rule worked out simply, as a check on the game's own. It ignores shapes, so it doesn't notice gaps. Returns
* the blocks that would fall.
*/
function falling(build) {
	const { step, rests, leans } = weigh(build);
	const used = /* @__PURE__ */ new Map();
	const waiting = Array.from({ length: 9 }, () => []);
	const support = (key, at) => {
		if (at <= FULL$1 && at < (used.get(key) ?? 1e400)) {
			used.set(key, at);
			waiting[at].push(key);
		}
	};
	for (const key of rests) support(key, 0);
	for (const key of leans) support(key, step.get(key));
	for (let at = 0; at <= FULL$1; at++) for (const key of waiting[at]) {
		if (used.get(key) !== at) continue;
		const [x, y, z] = Build.place(key);
		const up = Build.key(x, y + 1, z);
		if (step.has(up)) support(up, at);
		for (const [i, k] of BESIDE) {
			const side = Build.key(x + i, y, z + k);
			const cost = step.get(side);
			if (cost) support(side, at + cost);
		}
	}
	return [...step.keys()].filter((key) => !used.has(key)).map((key) => {
		const [x, y, z] = Build.place(key);
		const kind = build.cells.get(key);
		return {
			x,
			y,
			z,
			block: `${kind.block}/${kind.shape}`
		};
	});
}
/**
* Hides iron braces where something reaches out too far, along the route back to the ground that needs the fewest.
* Any loose trim that no amount of iron can hold is taken off. Trees are left alone.
*/
function steady(build) {
	const notTrees = () => falling(build).filter(({ block }) => !/Log\/cube|Leaves/.test(block));
	let falls = notTrees();
	let [braces, trimmed] = [0, 0];
	if (falls.length) {
		const { step, rests, leans } = weigh(build);
		const size = 9;
		const fewest = /* @__PURE__ */ new Map();
		const from = /* @__PURE__ */ new Map();
		let now = [];
		let later = [];
		let count = 0;
		const reach = (key, at, braced, state) => {
			if (at > FULL$1) return;
			const next = key * size + at;
			const cost = count + (braced ? 1 : 0);
			if (cost >= (fewest.get(next) ?? 1e400)) return;
			fewest.set(next, cost);
			from.set(next, {
				state,
				braced
			});
			(braced ? later : now).push(next);
		};
		const across = (key, at, state) => {
			const cost = step.get(key);
			if (!cost) return;
			reach(key, at + cost, false, state);
			if (cost > 1 && braceable(build.cells.get(key))) reach(key, at + 1, true, state);
		};
		for (const key of rests) reach(key, 0, false, -1);
		for (const key of leans) across(key, 0, -1);
		while (now.length) {
			for (let state = now.pop(); state !== void 0; state = now.pop()) {
				if (fewest.get(state) < count) continue;
				const at = (state % size + size) % size;
				const key = (state - at) / size;
				const [x, y, z] = Build.place(key);
				const up = Build.key(x, y + 1, z);
				if (step.has(up)) reach(up, at, false, state);
				for (const [i, k] of BESIDE) across(Build.key(x + i, y, z + k), at, state);
			}
			[now, later] = [later, now];
			count++;
		}
		for (const { x, y, z } of falls) {
			const key = Build.key(x, y, z);
			let best = -1;
			for (let at = 0; at <= FULL$1; at++) {
				const state = key * size + at;
				if (fewest.has(state) && (best < 0 || fewest.get(state) < fewest.get(best))) best = state;
			}
			for (let state = best; state !== -1;) {
				const { state: before, braced } = from.get(state);
				const at = (state % size + size) % size;
				const here = (state - at) / size;
				const kind = build.cells.get(here);
				if (braced && !kind.braced) {
					build.cells.set(here, {
						...kind,
						braced: true
					});
					braces++;
				}
				state = before;
			}
		}
		falls = notTrees();
	}
	for (let i = 0; i < 4 && falls.length && falls.length < 40; i++) {
		for (const { x, y, z } of falls) {
			build.clear(x, y, z);
			trimmed++;
		}
		falls = notTrees();
	}
	return {
		braces,
		trimmed,
		falls: falls.length,
		left: falls
	};
}
// src/world/places.ts
/** One landmark or none in each square of this many blocks, and how many squares in four get one. */
var SQUARE = 256;
var SHARE = 3;
/** No place reaches further than this from its middle, so none can cross into the next square. */
var MOST$1 = 38;
/** How far they keep from where players start, and from the edge of the world. */
var FROM_START = 90;
/** The ruined tower players start beside: how far away it is, and which way from where they're looking, in turn until the land suits it. */
var RUIN_FAR = [
	21,
	24,
	28,
	33
];
var RUIN_WAYS = [
	.5,
	-.5,
	.75,
	-.75,
	.3,
	-.3,
	1,
	-1,
	1.4,
	-1.4,
	2,
	-2,
	2.6,
	-2.6,
	3.1
];
var RUIN_REACH = 17;
/** How far from its middle to keep clear of anything that isn't part of it. */
var RUIN_CLEAR = 8;
var RUIN_HIDDEN = 4;
/** The roughest spot that's taken without looking any further. */
var RUIN_GOOD = 4;
/** How high a player's eyes are. */
var EYES = 1.6;
/** How many spots to try in a square before leaving it wild. */
var TRIES = 48;
/** The most the land can rise and fall across a place, unless it suits rougher ground. */
var LEVEL = 7;
var ROUGHER = {
	beacon: 16,
	archway: 11,
	lodge: 9,
	treehouse: 9
};
/** How much more often a biome's own landmark turns up than each of the others. */
var OWN = 3;
var chunkKey = (cx, cz) => (cx + 4096) * 8192 + cz + 4096;
var BIOME_NAME = new Map(Object.entries(BIOMES).map(([name, biome]) => [biome, name]));
/** Turns a place on a plan by quarter turns, as Build.join does. */
var turned$1 = (x, z, way) => way === 1 ? [z, -x] : way === 2 ? [-x, -z] : way === 3 ? [-z, x] : [x, z];
var covers = ({ reach }, x, z) => x >= reach[0] && z >= reach[1] && x <= reach[2] && z <= reach[3];
var middleOf = (list) => list.sort((a, b) => a - b)[list.length >> 1];
/** Makes a place. The same one always comes out the same. `wild` is the land as it would be without it. */
function makePlace({ kind, seed, x: px, z: pz, base, way, biome, reach }, wild) {
	const { build, site, open } = landmark(kind, seed, biome, (x, z) => {
		const [wx, wz] = turned$1(x, z, way);
		return wild(px + wx, pz + wz).height - base;
	});
	steady(build);
	const [x0, z0, x1, z1] = reach;
	const wide = x1 - x0 + 1;
	const size = wide * (z1 - z0 + 1);
	const made = {
		reach,
		ground: new Int16Array(size),
		water: new Int16Array(size),
		bare: new Uint8Array(size),
		chunks: /* @__PURE__ */ new Map()
	};
	for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
		const [lx, lz] = turned$1(x - px, z - pz, 4 - way & 3);
		const at = (z - z0) * wide + x - x0;
		const ground = site.ground(lx, lz);
		made.ground[at] = base + ground;
		if (ground < site.sea && site.wet(lx, lz)) made.water[at] = base + site.sea;
		made.bare[at] = open(lx, lz) ? 0 : 1;
	}
	const list = [];
	const put = (key, block, form) => {
		const [lx, ly, lz] = Build.place(key);
		const [dx, dz] = turned$1(lx, lz, way);
		const [x, y, z] = [
			px + dx,
			base + ly,
			pz + dz
		];
		if (x < x0 || z < z0 || x > x1 || z > z1 || y < 1 || y >= 128) return;
		const at = (z - z0) * wide + x - x0;
		const up = y - made.ground[at];
		if (!block && up >= 0) return;
		if (up >= -1 && up < 3) made.bare[at] = 2;
		list.push({
			x,
			y,
			z,
			block,
			form
		});
	};
	for (const key of build.cut ?? []) if (!build.cells.has(key)) put(key, BLOCK.air, 0);
	for (const [key, kindOf] of build.cells) {
		const found = kindOf.block === "air" ? null : stored(kindOf, way);
		if (found) put(key, found.block, found.form);
	}
	const byChunk = /* @__PURE__ */ new Map();
	for (const cell of settle(list, (x, z) => x < x0 || z < z0 || x > x1 || z > z1 ? 0 : made.ground[(z - z0) * wide + x - x0])) {
		const chunk = chunkKey(cell.x >> 4, cell.z >> 4);
		const some = byChunk.get(chunk);
		if (some) some.push(cell);
		else byChunk.set(chunk, [cell]);
	}
	for (const [chunk, some] of byChunk) made.chunks.set(chunk, {
		at: Uint16Array.from(some, ({ x, y, z }) => blockIndex(x & 15, y, z & 15)),
		block: Uint8Array.from(some, ({ block }) => block),
		form: Uint8Array.from(some, ({ form }) => form)
	});
	return made;
}
/** The world's places. `start` is where players begin. */
function createPlaces(seed, wild, start) {
	const squares = /* @__PURE__ */ new Map();
	const finished = /* @__PURE__ */ new Map();
	/** Where a place of this kind would stand here, or null if the land doesn't suit it. */
	function fit(kind, x, z, own) {
		const plan = LANDMARKS[kind];
		const middle = wild(x, z);
		if (plan.home && BIOMES[plan.home] !== middle.biome) return null;
		const land = plan.land(own);
		const [x0, z0, x1, z1] = plan.reach;
		/** The real height at a place on the plan. */
		const real = (lx, lz, way) => {
			const [dx, dz] = turned$1(lx, lz, way);
			return wild(x + dx, z + dz);
		};
		let way = hash(seed + 433, x, z) & 3;
		let base;
		if (plan.sea !== void 0) {
			base = 48 - plan.sea;
			const shore = [
				0,
				1,
				2,
				3
			].map((i) => way + i & 3).find((w) => [
				-18,
				0,
				18
			].every((lx) => real(lx, z1, w).height < 46 && real(lx, z0, w).height > 48) && Math.abs(real(0, -8, w).height - base) < LEVEL);
			if (shore === void 0) return null;
			way = shore;
		} else {
			const [edgeReal, edgeOwn] = [[], []];
			let [low, high] = [1e400, -1e400];
			for (let lx = x0; lx <= x1; lx += 6) for (let lz = z0; lz <= z1; lz += 6) {
				const { height } = real(lx, lz, way);
				[low, high] = [Math.min(low, height), Math.max(high, height)];
				if (height <= 48 || high - low > (ROUGHER[kind] ?? LEVEL)) return null;
				if (lx === x0 || lz === z0 || lx + 6 > x1 || lz + 6 > z1) {
					edgeReal.push(height);
					edgeOwn.push(land(lx, lz));
				}
			}
			base = middleOf(edgeReal) - Math.round(middleOf(edgeOwn));
			if (base + land(0, 0) < 49) return null;
		}
		if (base > 86) return null;
		const corners = [turned$1(x0, z0, way), turned$1(x1, z1, way)];
		const reach = [
			x + Math.min(corners[0][0], corners[1][0]),
			z + Math.min(corners[0][1], corners[1][1]),
			x + Math.max(corners[0][0], corners[1][0]),
			z + Math.max(corners[0][1], corners[1][1])
		];
		return {
			kind,
			name: plan.name,
			seed: own,
			x,
			z,
			base,
			way,
			biome: BIOME_NAME.get(middle.biome),
			reach
		};
	}
	function choose(sx, sz) {
		if ((hash(seed + 421, sx, sz) & 3) >= SHARE) return null;
		for (let i = 0; i < TRIES; i++) {
			const roll = hash(seed + 431 + i * 17, sx, sz);
			const room = 180;
			const [x, z] = [sx * SQUARE + MOST$1 + (roll >>> 4) % room, sz * SQUARE + MOST$1 + (roll >>> 17) % room];
			if (Math.max(Math.abs(x), Math.abs(z)) > 2500 || Math.hypot(x - start.x, z - start.z) < FROM_START) continue;
			const { biome } = wild(x, z);
			const kinds = Object.entries(LANDMARKS).flatMap(([kind, { home }]) => !home ? [kind] : BIOMES[home] === biome ? new Array(OWN).fill(kind) : []);
			const place = fit(kinds[(roll & 65535) % kinds.length], x, z, hash(seed + 439, sx, sz) % 1e5 + 1);
			if (place) return place;
		}
		return null;
	}
	/** The ruined tower everyone starts beside. It goes on the most level ground that can be seen from there, and never goes without. */
	function ruined() {
		const [sx, sz] = [Math.floor(start.x), Math.floor(start.z)];
		let best = null;
		/** How many blocks of land rise above a straight look from the start to the middle of its post. */
		const hidden = (x, z, up, far) => {
			let most = 0;
			for (let d = 2; d < far - 6; d += 2) {
				const at = d / far;
				most = Math.max(most, wild(Math.round(sx + (x - sx) * at), Math.round(sz + (z - sz) * at)).height - (start.y + EYES + (up - start.y - EYES) * at));
			}
			return most;
		};
		for (const far of RUIN_FAR) for (const by of RUIN_WAYS) {
			const [x, z] = [sx + Math.round(Math.sin(by) * far), sz - Math.round(Math.cos(by) * far)];
			if (Math.max(Math.abs(x - sx), Math.abs(z - sz)) <= RUIN_REACH) continue;
			const heights = [];
			for (let i = -12; i <= 12; i += 4) for (let k = -12; k <= 12; k += 4) heights.push(wild(x + i, z + k).height);
			const low = Math.min(...heights);
			const base = Math.max(49, middleOf(heights));
			const cost = Math.max(...heights) - low + Math.abs(base - start.y) / 2 + hidden(x, z, base + 1.5, far) * RUIN_HIDDEN + (low <= 48 ? 148 - low : 0);
			if (best && cost >= best.cost) continue;
			const away = (way) => {
				const [dx, dz] = turned$1(1, 1, way);
				return Math.hypot(x + dx * 5 - sx, z + dz * 5 - sz);
			};
			best = {
				cost,
				place: {
					kind: "ruin",
					name: "Ruined tower",
					seed: 1,
					x,
					z,
					base,
					way: [
						0,
						1,
						2,
						3
					].reduce((a, b) => away(b) < away(a) ? b : a),
					biome: BIOME_NAME.get(wild(x, z).biome),
					reach: [
						x - RUIN_REACH,
						z - RUIN_REACH,
						x + RUIN_REACH,
						z + RUIN_REACH
					]
				}
			};
			if (cost <= RUIN_GOOD) return best.place;
		}
		return best?.place ?? null;
	}
	const ruin = ruined();
	function inSquare(sx, sz) {
		const key = chunkKey(sx, sz);
		let place = squares.get(key);
		if (place === void 0) squares.set(key, place = choose(sx, sz));
		return place;
	}
	return {
		/** The place whose ground covers this spot, if there is one. */
		at(x, z) {
			if (ruin && covers(ruin, x, z)) return ruin;
			const place = inSquare(Math.floor(x / SQUARE), Math.floor(z / SQUARE));
			return place && covers(place, x, z) ? place : null;
		},
		/** The ruined tower beside where players start. */
		ruin,
		/** Whether this spot is in the ruined tower, or right beside it. */
		byRuin: (x, z) => !!ruin && Math.max(Math.abs(x - ruin.x), Math.abs(z - ruin.z)) <= RUIN_CLEAR,
		/** Which way to look at first, so that the ruined tower is in view, a little off to one side. */
		first({ x, z }) {
			if (!ruin) return 0;
			const at = Math.atan2(x - ruin.x - .5, z - ruin.z - .5);
			return Math.abs(at) < .3 ? 0 : at - Math.sign(at) * .3;
		},
		/** Every place that could have blocks in this chunk. */
		inChunk: (cx, cz) => [inSquare(Math.floor(cx * 16 / SQUARE), Math.floor(cz * 16 / SQUARE)), ruin].filter((place) => !!place && place.reach[0] < (cx + 1) * 16 && place.reach[2] >= cx * 16 && place.reach[1] < (cz + 1) * 16 && place.reach[3] >= cz * 16),
		/** Every place within about this far of a spot. */
		near(x, z, far) {
			const found = ruin && Math.max(Math.abs(ruin.x - x), Math.abs(ruin.z - z)) <= far + MOST$1 ? [ruin] : [];
			for (let sx = Math.floor((x - far) / SQUARE); sx <= Math.floor((x + far) / SQUARE); sx++) for (let sz = Math.floor((z - far) / SQUARE); sz <= Math.floor((z + far) / SQUARE); sz++) {
				const place = inSquare(sx, sz);
				if (place && Math.max(Math.abs(place.x - x), Math.abs(place.z - z)) <= far + MOST$1) found.push(place);
			}
			return found;
		},
		/** A finished place. Making one takes a moment, so it's kept. */
		made(place) {
			let made = finished.get(place);
			if (!made) finished.set(place, made = makePlace(place, wild));
			return made;
		},
		/** True if it's been made already. */
		isMade: (place) => finished.has(place),
		/** Hands over a place that was made in the background. */
		take(place, made) {
			if (!finished.has(place)) finished.set(place, made);
		}
	};
}
/** The blocks of a place in one chunk, if there are any. */
var inChunk = (made, cx, cz) => made.chunks.get(chunkKey(cx, cz));
// src/world/seabed.ts
/** Plants need at least this much water over the bed, so none of them stick out of it. */
var ROOM = 2;
var chanceAt = (seed, x, z) => hash(seed, x, z) / 4294967296;
var isWarm = (biome) => biome === BIOMES.coast || biome === BIOMES.badlands;
var isCold = (biome) => biome === BIOMES.frostlands;
/** The stone boulders are made of, and the bare bed in deep water. */
var stoneOf = (biome) => biome === BIOMES.heartlands ? BLOCK.rock : biome.cliff;
/** The top block of the bed: sand and mud near the shore, and patches of sand among bare stone further down. */
function bedOf(seed, biome, x, z, depth) {
	if (!isWarm(biome) && depth > 3 && forestAt(seed, x, z) > -.02) return stoneOf(biome);
	const muddy = biome === BIOMES.forest || biome === BIOMES.heartlands;
	if (depth < 3) return muddy ? BLOCK.dirt : BLOCK.sand;
	const patch = noise(seed + 307, x, z, 19) + noise(seed + 311, x, z, 6) * .3;
	if (patch > (isWarm(biome) ? -.28 : .02) + ramp(7, 15, depth) * .16) return BLOCK.sand;
	return muddy && patch > -.16 ? BLOCK.dirt : stoneOf(biome);
}
/** How much of a kelp forest this is: kelp starts above about 0. */
var forestAt = (seed, x, z) => noise(seed + 359, x, z, 28);
/** How high a boulder stands here, or 0. Each 9 by 9 patch might have one, and it can lean into the next patch. */
function boulderAt(seed, x, z, share) {
	const patch = 9;
	let high = 0;
	for (let px = Math.floor(x / patch) - 1; px <= Math.floor(x / patch) + 1; px++) for (let pz = Math.floor(z / patch) - 1; pz <= Math.floor(z / patch) + 1; pz++) {
		const roll = hash(seed + 313, px, pz);
		if ((roll & 255) >= share * 256) continue;
		const size = 1 + (roll >>> 8) % 64 / 32;
		const [dx, dz] = [x - px * patch - (roll >>> 16) % patch, z - pz * patch - (roll >>> 24) % patch];
		high = Math.max(high, Math.round(Math.sqrt(Math.max(0, size * size - dx * dx - dz * dz))));
	}
	return high;
}
var CORALS = [
	BLOCK.pinkCoral,
	BLOCK.purpleCoral,
	BLOCK.yellowCoral
];
/** Everything standing on the bed in this column, from the bottom up. `bed` is what's under it, from bedOf. */
function growOn(seed, biome, x, z, depth, bed) {
	if (depth < ROOM) return [];
	const roll = chanceAt(seed + 317, x, z);
	/** Most that can stand here and still leave a clear block of water on top. */
	const most = depth - 1;
	if (isWarm(biome) && depth > 2) {
		const reef = noise(seed + 331, x, z, 24) + noise(seed + 337, x, z, 7) * .35;
		const from = biome === BIOMES.coast ? .12 : .3;
		if (reef > from) {
			const mound = Math.min(most - 1, Math.floor((reef - from) * 7 + chanceAt(seed + 347, x, z) * 1.3));
			const stack = new Array(Math.max(0, mound)).fill(BLOCK.coralRock);
			const kind = Math.floor((noise(seed + 349, x, z, 9) + 1) * 2.4 + chanceAt(seed + 353, x, z) * 1.2) % CORALS.length;
			if (roll < .36) stack.push(CORALS[kind]);
			else if (roll < .42) stack.push(BLOCK.seaGrass);
			return stack;
		}
		if (reef > from - .12 && roll < .1) return [CORALS[Math.floor(roll * 30) % CORALS.length]];
	}
	const boulder = Math.min(most - 1, boulderAt(seed, x, z, isCold(biome) ? .34 : .2));
	if (boulder > 0) {
		const stack = new Array(boulder).fill(stoneOf(biome));
		if (roll < (isWarm(biome) ? 0 : .22)) stack.push(BLOCK.redWeed);
		return stack;
	}
	if (!isWarm(biome) && depth > 3) {
		const forest = forestAt(seed, x, z);
		if (roll < (isCold(biome) ? ramp(.1, .4, forest) * .1 : ramp(0, .3, forest) * .27)) {
			const long = 2 + Math.floor(chanceAt(seed + 367, x, z) * (isCold(biome) ? 2 : most - 1));
			return [...new Array(Math.min(most, long) - 1).fill(BLOCK.kelp), BLOCK.kelpTop];
		}
		if (roll > 1 - (isCold(biome) ? .05 : .025)) return [BLOCK.redWeed];
	}
	if (roll < .02 + (isCold(biome) ? 0 : ramp(-.1, .3, noise(seed + 373, x, z, 17))) * .21 && !isCold(biome)) return bed === stoneOf(biome) ? [] : [BLOCK.seaGrass];
	if (bed === BLOCK.sand && roll > 1 - (isWarm(biome) ? .05 : .03)) return [BLOCK.shells];
	return [];
}
// src/world/land.ts
var [FROST, HIGH, HEART, WOOD, BAD, COAST] = [
	"frostlands",
	"highlands",
	"heartlands",
	"forest",
	"badlands",
	"coast"
];
/**
* The map is 10 by 10 regions, each about 500 blocks across. Each row lists its biomes, which are then shuffled along
* it. North (-z) is cold. A bigger world should get more regions, not larger ones, so the land keeps changing.
*/
var ROWS = [
	[
		FROST,
		FROST,
		FROST,
		FROST,
		FROST,
		FROST,
		FROST,
		FROST,
		HIGH,
		HIGH
	],
	[
		FROST,
		FROST,
		FROST,
		FROST,
		FROST,
		FROST,
		HIGH,
		HIGH,
		HIGH,
		WOOD
	],
	[
		FROST,
		FROST,
		HIGH,
		HIGH,
		HIGH,
		HIGH,
		WOOD,
		WOOD,
		HEART,
		HEART
	],
	[
		HIGH,
		HIGH,
		WOOD,
		WOOD,
		WOOD,
		HEART,
		HEART,
		HEART,
		HEART,
		HEART
	],
	[
		HIGH,
		WOOD,
		WOOD,
		WOOD,
		HEART,
		HEART,
		HEART,
		HEART,
		HEART,
		BAD
	],
	[
		HIGH,
		WOOD,
		WOOD,
		HEART,
		HEART,
		HEART,
		HEART,
		HEART,
		BAD,
		BAD
	],
	[
		WOOD,
		HEART,
		HEART,
		HEART,
		HEART,
		BAD,
		BAD,
		BAD,
		BAD,
		COAST
	],
	[
		HEART,
		HEART,
		BAD,
		BAD,
		BAD,
		BAD,
		BAD,
		COAST,
		COAST,
		COAST
	],
	[
		HEART,
		BAD,
		BAD,
		BAD,
		COAST,
		COAST,
		COAST,
		COAST,
		COAST,
		COAST
	],
	[
		BAD,
		COAST,
		COAST,
		COAST,
		COAST,
		COAST,
		COAST,
		COAST,
		COAST,
		COAST
	]
];
/** More of these mixes the biomes up more, and makes each world less of a surprise. */
var SHUFFLES = 12;
var REGIONS = ROWS.length;
var REGION = HALF * 2 / REGIONS;
/** Players start here, just south of the middle of the map. Two Heartlands regions side by side. */
var START = {
	row: 5,
	columns: [4, 5]
};
/** How far either side of a border the heights of two biomes blend. */
var BLEND = 90;
var PATCH = 5;
/** How many columns past its edges a chunk needs to know about. */
var EXTRA = 3;
/** Trees need room above them. Bare peaks can go higher. */
var TREE_LINE = 102;
var HIGHEST = 122;
/** The real world: six biomes with rivers and lakes, in the middle of a sea. The seed decides everything. */
function wildLand(seed) {
	const regions = layOut(seed);
	/** The land before any places are put on it. */
	function wild(x, z) {
		const wx = x + noise(seed + 101, x, z, 330) * 210 + noise(seed + 103, x, z, 90) * 45;
		const wz = z + noise(seed + 107, x, z, 330) * 210 + noise(seed + 109, x, z, 90) * 45;
		const gx = Math.floor((wx + HALF) / REGION);
		const gz = Math.floor((wz + HALF) / REGION);
		let nearest = 1e400;
		const close = [];
		for (let j = gz - 1; j <= gz + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
			if (i < 0 || j < 0 || i >= REGIONS || j >= REGIONS) continue;
			const region = regions[j * REGIONS + i];
			const far = Math.sqrt((region.x - wx) * (region.x - wx) + (region.z - wz) * (region.z - wz));
			nearest = Math.min(nearest, far);
			close.push({
				biome: BIOMES[region.name],
				far,
				i: j * REGIONS + i
			});
		}
		let total = 0;
		let weights = 0;
		let biome = BIOMES.coast;
		let best = 1e400;
		for (const { biome: here, far, i } of close) {
			if (far - nearest > BLEND) continue;
			const weight = (1 - (far - nearest) / BLEND) * (1 - (far - nearest) / BLEND);
			total += here.height(seed, x, z) * weight;
			weights += weight;
			const pull = far + noise(seed + 113 + i, x, z, 21) * 42 + noise(seed + 163 + i, x, z, 7) * 14;
			if (pull < best) [best, biome] = [pull, here];
		}
		let height = weights > 0 ? total / weights : 34;
		const gentle = gentleness(seed, x, z);
		const lake = rough(seed + 127, x, z, 260, 2);
		height += (Math.min(height, 49.5) - height) * ramp(-.27, -.33, lake);
		height += (Math.min(height, 42) - height) * ramp(-.34, -.4, lake);
		const river = Math.abs(rough(seed + 131, x, z, 760, 2));
		height += (Math.min(height, 49 + (height - 49) * .3) - height) * ramp(.1, .035, river);
		height += (Math.min(height, 44) - height) * ramp(.024 + .008 * gentle, .014, river);
		const toEdge = HALF - Math.max(Math.abs(x), Math.abs(z));
		const inland = toEdge - rough(seed + 137, x, z, 260) * 166;
		const shore = ramp(134, 122 - 109 * gentle, inland);
		const island = ramp(435, 333, HALF - z) * ramp(.12, .14 + .14 * gentle, rough(seed + 139, x, z, 130, 2)) * 20;
		height += (34 + island - height) * shore;
		height += (32 - height) * ramp(45, 19, toEdge);
		return {
			height: Math.round(Math.min(HIGHEST, Math.max(8, height))),
			biome
		};
	}
	/** None until the start is known, because they keep clear of it. */
	let places = null;
	function column(x, z) {
		const place = places?.at(x, z);
		if (!place) return wild(x, z);
		const { ground, reach: [x0, z0, x1] } = places.made(place);
		return {
			height: ground[(z - z0) * (x1 - x0 + 1) + x - x0],
			biome: wild(x, z).biome
		};
	}
	/** What places say about a spot: 0 for nothing, 1 to keep trees off, and 2 to keep everything off. */
	function bareness(x, z) {
		const place = places?.at(x, z);
		if (!place) return 0;
		const { bare, reach: [x0, z0, x1] } = places.made(place);
		return bare[(z - z0) * (x1 - x0 + 1) + x - x0];
	}
	/** How much higher or lower the land is this far away, in the steepest direction. */
	const steepness = (x, z, height, away) => Math.max(Math.abs(column(x + away, z).height - height), Math.abs(column(x - away, z).height - height), Math.abs(column(x, z + away).height - height), Math.abs(column(x, z - away).height - height));
	/** The top block. `steep` is for the next column, and `steep2` for the one after. */
	function topOf(biome, x, z, height, steep, steep2) {
		if (height < 48) return bedOf(seed, biome, x, z, 48 - height);
		if (biome === BIOMES.badlands) {
			if (height <= 50) return BLOCK.grass;
			return steep < 2 && noise(seed + 173, x, z, 26) > .24 ? BLOCK.dryGrass : stripe(seed, x, height - 1, z);
		}
		if (biome === BIOMES.coast && height <= 50 && steep < 2) return BLOCK.sand;
		if (steep >= 3) return biome.cliff;
		if (biome === BIOMES.highlands) {
			if (steep2 >= 5) return BLOCK.rock;
			const cold = height + noise(seed + 179, x, z, 34) * 9;
			if (cold > 92) return BLOCK.snow;
			if (cold > 82 && steep >= 1) return BLOCK.rock;
		}
		if (biome === BIOMES.heartlands && noise(seed + 181, x, z, 15) > .5) return BLOCK.limestone;
		if (biome === BIOMES.forest && noise(seed + 191, x, z, 19) > .16) return BLOCK.moss;
		return biome.top;
	}
	/** Woods and clearings, in patches about 60 blocks across. */
	const isWooded = (biome, x, z) => noise(seed + 193, x, z, 62) < (biome.wooded - .5) * 1.1;
	const remembered = (make) => {
		const known = /* @__PURE__ */ new Map();
		const find = (px, pz) => {
			const at = (px + 4096) * 8192 + pz + 4096;
			let found = known.get(at);
			if (found === void 0) {
				if (known.size > 2e4) known.clear();
				known.set(at, found = make(px, pz));
			}
			return found;
		};
		return Object.assign(find, { forget: () => known.clear() });
	};
	const seedlingIn = remembered(seedling);
	/** The tree growing in a 5 by 5 patch of ground, if there is one. */
	const treeIn = remembered(plant);
	/** What would grow in a patch if it had all the room it wanted. */
	function seedling(px, pz) {
		const roll = hash(seed + 197, px, pz);
		const luck = (roll >>> 8) / 16777216;
		if (luck > .5) return null;
		const x = px * PATCH + 1 + roll % 3;
		const z = pz * PATCH + 1 + (roll >>> 4) % 3;
		const { height, biome } = column(x, z);
		if (height < 48 || height > TREE_LINE || bareness(x, z)) return null;
		const grove = biome === BIOMES.badlands && height <= 50 ? {
			tree: "palm",
			chance: .22
		} : isWooded(biome, x, z) ? biome.woods : biome.open;
		if (luck >= grove.chance) return null;
		const steep = steepness(x, z, height, 1);
		const top = topOf(biome, x, z, height, steep, steepness(x, z, height, 2));
		if (steep > 2 || top === BLOCK.sand || top === BLOCK.rock || top === biome.cliff && biome !== BIOMES.badlands) return null;
		return {
			x,
			y: height,
			z,
			tree: grove.tree,
			seed: hash(seed + 199, px, pz)
		};
	}
	/** Trees compete for room, and the one with the lower number wins. The loser grows slim, or not at all. */
	function plant(px, pz) {
		const me = seedlingIn(px, pz);
		if (!me) return null;
		let slim = false;
		const look = 4;
		for (let i = -4; i <= look; i++) for (let j = -4; j <= look; j++) {
			const other = i || j ? seedlingIn(px + i, pz + j) : null;
			if (!other || other.seed > me.seed) continue;
			const apart = Math.abs(other.x - me.x) + Math.abs(other.z - me.z);
			if (apart < WOOD_REACH[other.tree] + 2) return null;
			if (apart < WOOD_REACH[other.tree] + WOOD_REACH[me.tree] + 2) slim = true;
		}
		slim ||= meetsHillside(me);
		return slim && !CAN_BE_SLIM.has(me.tree) ? null : {
			...me,
			slim
		};
	}
	/** True if the land rises enough nearby for a branch to grow into it, which would hold the tree up when it's cut. */
	function meetsHillside({ x, y, z, tree }) {
		const reach = WOOD_REACH[tree];
		for (let dx = -reach; dx <= reach; dx++) {
			const rest = reach + 1 - Math.abs(dx);
			for (let dz = -rest; dz <= rest; dz++) if (reach && column(x + dx, z + dz).height > y + 1) return true;
		}
		return false;
	}
	function chunk(cx, cz) {
		const cells = /* @__PURE__ */ new Uint8Array(32768);
		const left = cx * 16;
		const back = cz * 16;
		const wide = 22;
		const columns = [];
		for (let z = -3; z < 19; z++) for (let x = -3; x < 19; x++) columns.push(column(left + x, back + z));
		const beside = (i, away) => [
			i - away,
			i + away,
			i - away * wide,
			i + away * wide
		];
		const steepest = (i, away) => Math.max(...beside(i, away).map((at) => Math.abs(columns[at].height - columns[i].height)));
		const topAt = (i) => {
			const { height, biome } = columns[i];
			const [x, z] = [i % wide - EXTRA, Math.floor(i / wide) - EXTRA];
			return topOf(biome, left + x, back + z, height, steepest(i, 1), steepest(i, 2));
		};
		for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
			const i = (z + EXTRA) * wide + x + EXTRA;
			const { height, biome } = columns[i];
			let top = topAt(i);
			if (biome === BIOMES.highlands && top !== BLOCK.rock && beside(i, 1).filter((at) => topAt(at) === BLOCK.rock).length >= 3) top = BLOCK.rock;
			fill(cells, x, z, left + x, back + z, height, biome, top);
			if (height < 48) {
				for (let y = height; y < 48; y++) cells[blockIndex(x, y, z)] = BLOCK.water;
				if (bareness(left + x, back + z) < 2) growOn(seed, biome, left + x, back + z, 48 - height, top).forEach((block, up) => {
					cells[blockIndex(x, height + up, z)] = block;
				});
				if (biome === BIOMES.frostlands) cells[blockIndex(x, 47, z)] = BLOCK.ice;
			} else {
				const plant = bareness(left + x, back + z) < 2 && plantOn(top, biome, left + x, back + z, height, beside(i, 1).map((at) => columns[at].height));
				if (plant) cells[blockIndex(x, height, z)] = plant;
			}
		}
		const first = (edge) => Math.floor((edge - 8) / PATCH);
		const last = (edge) => Math.floor((edge + 16 - 1 + 8) / PATCH);
		for (let pz = first(back); pz <= last(back); pz++) for (let px = first(left); px <= last(left); px++) {
			const tree = treeIn(px, pz);
			if (!tree) continue;
			for (const b of growTree(tree.tree, randomFrom(tree.seed), tree.slim)) {
				const x = tree.x + b.x - left;
				const z = tree.z + b.z - back;
				if (x < 0 || x >= 16 || z < 0 || z >= 16) continue;
				const at = blockIndex(x, tree.y + b.y, z);
				const there = MATERIAL[cells[at]]?.kind;
				const room = there === void 0 || there === "plant" || there === "water";
				const isLog = MATERIAL[b.block].kind === "log";
				if (room || there === "leaves" && isLog) cells[at] = b.block;
				for (let y = tree.y - 1; isLog && b.y === 0 && y >= 0 && !SOLID[cells[blockIndex(x, y, z)]]; y--) cells[blockIndex(x, y, z)] = b.block;
			}
		}
		for (const place of places?.inChunk(cx, cz) ?? []) {
			const own = inChunk(places.made(place), cx, cz);
			own?.at.forEach((at, i) => {
				cells[at] = own.block[i];
			});
		}
		return cells;
	}
	/** The shapes of the blocks in a chunk. Only places have any. */
	function forms(cx, cz) {
		let found;
		for (const place of places?.inChunk(cx, cz) ?? []) {
			const own = inChunk(places.made(place), cx, cz);
			if (!own?.form.some(Boolean)) continue;
			const all = found ??= /* @__PURE__ */ new Uint8Array(32768);
			own.at.forEach((at, i) => {
				all[at] = own.form[i];
			});
		}
		return found;
	}
	/** One column of ground, from the bottom of the world up to the top block. */
	function fill(cells, x, z, wx, wz, height, biome, top) {
		let y = height - 1;
		cells[blockIndex(x, y--, z)] = top;
		if (biome === BIOMES.badlands) {
			for (; y >= 0; y--) cells[blockIndex(x, y, z)] = y > height - 30 ? stripe(seed, wx, y, wz) : BLOCK.rock;
			return;
		}
		const bare = top === biome.cliff;
		for (const [block, thick] of biome.layers) {
			if (bare && block === BLOCK.dirt) continue;
			for (let i = 0; i < thick && y >= 0; i++) cells[blockIndex(x, y--, z)] = block;
		}
	}
	function plantOn(top, biome, x, z, height, around) {
		let roll = hash(seed + 223, x, z) / 4294967296;
		if (height === 48 && around.some((h) => h < 48) && biome !== BIOMES.frostlands && biome !== BIOMES.coast) return roll < .4 ? BLOCK.reeds : 0;
		if (!(top === biome.top || top === BLOCK.moss || top === BLOCK.dryGrass || top === BLOCK.grass && biome === BIOMES.badlands)) return 0;
		roll /= .35 + ramp(-.25, .3, noise(seed + 227, x, z, 24)) * 1.5;
		for (const [plant, chance] of biome.plants) {
			if (roll < chance) return plant;
			roll -= chance;
		}
		return 0;
	}
	/** Level ground with no trees, and a clear strip to the north to take the first steps on. */
	function isOpen(x, z, y) {
		if (places?.at(x, z)) return false;
		for (let dz = -10; dz <= 3; dz++) for (let dx = -2; dx <= 2; dx++) if (column(x + dx, z + dz).height !== y) return false;
		const near = 9;
		for (let px = Math.floor((x - near) / PATCH); px <= Math.floor((x + near) / PATCH); px++) for (let pz = Math.floor((z - 10 - near) / PATCH); pz <= Math.floor((z + near) / PATCH); pz++) if (treeIn(px, pz)) return false;
		return true;
	}
	function start(name = "heartlands") {
		const own = regions.filter((r) => r.name === name);
		const from = name === "heartlands" ? [START.columns.map((i) => regions[START.row * REGIONS + i]).reduce((a, b) => ({
			name,
			x: (a.x + b.x) / 2,
			z: (a.z + b.z) / 2
		}))] : own.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
		let spare = null;
		for (const { x: cx, z: cz } of from) for (let ring = 0; ring <= 34; ring++) for (let i = 0; i < Math.max(1, ring * 8); i++) {
			const side = Math.floor(i / Math.max(1, ring * 2));
			const along = i - side * ring * 2 - ring;
			const [dx, dz] = [
				[along, -ring],
				[ring, along],
				[-along, ring],
				[-ring, -along]
			][side];
			const x = Math.round(cx) + dx * 4;
			const z = Math.round(cz) + dz * 4;
			const { height: y, biome } = column(x, z);
			if (y <= 48 || y > TREE_LINE || biome !== BIOMES[name] || !isOpen(x, z, y)) continue;
			const place = {
				x: x + .5,
				y,
				z: z + .5
			};
			spare ??= place;
			if ([
				[0, -30],
				[-22, -24],
				[22, -24],
				[0, -44]
			].some(([ox, oz]) => column(x + ox, z + oz).height < 48)) return place;
		}
		return spare ?? {
			x: .5,
			y: Math.max(48, column(0, 0).height),
			z: .5
		};
	}
	const home = start();
	seedlingIn.forget();
	treeIn.forget();
	places = createPlaces(seed, wild, home);
	return {
		regions,
		column,
		wild,
		chunk,
		forms,
		start: (name) => name ? start(name) : { ...home },
		places
	};
}
function layOut(seed) {
	const random = randomFrom(seed + 229);
	const shuffled = (row) => {
		const out = [...row];
		for (let i = out.length - 1; i > 0; i--) {
			const j = Math.floor(random() * (i + 1));
			[out[i], out[j]] = [out[j], out[i]];
		}
		return out;
	};
	const names = [];
	for (const row of ROWS) {
		const above = names.slice(-REGIONS);
		const clumps = (out) => out.filter((name, i) => name === out[i - 1]).length + out.filter((name, i) => name === above[i]).length;
		names.push(...Array.from({ length: SHUFFLES }, () => shuffled(row)).reduce((best, next) => clumps(next) < clumps(best) ? next : best));
	}
	const first = START.row * REGIONS;
	for (const column of START.columns) {
		if (names[first + column] === "heartlands") continue;
		for (let i = 0; i < REGIONS; i++) {
			if (START.columns.includes(i) || names[first + i] !== "heartlands") continue;
			[names[first + i], names[first + column]] = [names[first + column], "heartlands"];
			break;
		}
	}
	return names.map((name, i) => ({
		name,
		x: -HALF + (i % REGIONS + .5 + (random() - .5) * .44) * REGION,
		z: -HALF + (Math.floor(i / REGIONS) + .5 + (random() - .5) * .44) * REGION
	}));
}
// src/core/loop.ts
/** Seconds in one update. */
var STEP = 1 / 60;
// src/core/online/messages.ts
/** The longest message a player can send, in letters. Real ones are far shorter. */
var LONGEST = 16384;
var [CROUCHED, DOWN] = [1, 2];
/** Three decimals are plenty, and a lot shorter. */
var short = (n) => Math.round(n * 1e3) / 1e3;
var blocks = new Set(Object.values(BLOCK));
var isNumber = (n) => typeof n === "number" && Number.isFinite(n);
var isSpot = (at) => Array.isArray(at) && at.length === 3 && at.every(Number.isInteger) && at[1] >= 0 && at[1] < 128 && Math.abs(at[0]) <= 2560 && Math.abs(at[2]) <= 2560;
var isValue = (value) => isNumber(value) && Number.isInteger(value) && value >= 0 && blocks.has(value & 255) && isForm(value >> 8);
function isPose(pose) {
	if (!Array.isArray(pose) || pose.length !== 6 || !pose.every(isNumber)) return false;
	const [x, y, z, , pitch] = pose;
	return Math.abs(x) <= 2560 && Math.abs(z) <= 2560 && y >= -1 && y <= 512 && Math.abs(pitch) <= Math.PI / 2;
}
/** A name to show, or something better than nothing. */
var nameFrom = (name, otherwise) => typeof name === "string" && name.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 20).trim() || otherwise;
// src/world/solid.ts
var FULL = [[
	0,
	0,
	0,
	16,
	16,
	16
]];
var NONE = [];
/** For when every block is a full one. */
var allFull = (isSolid) => (x, y, z) => isSolid(x, y, z) ? FULL : NONE;
// src/players/player.ts
/** Asking for nothing. */
var STILL = {
	forward: 0,
	right: 0,
	jump: false,
	sprint: false,
	crouch: false,
	yaw: 0
};
var SPEED = {
	x: "vx",
	y: "vy",
	z: "vz"
};
/** Touching by less than this is only rounding, and doesn't count. */
var GAP = 1e-6;
function createPlayer(at) {
	return {
		x: at.x,
		y: at.y,
		z: at.z,
		vx: 0,
		vy: 0,
		vz: 0,
		onGround: false,
		ledge: 0,
		tapped: 0,
		held: false,
		lag: 0,
		crouched: false,
		low: 0
	};
}
var tallOf = (p, t) => p.crouched ? t.crouchHeight : t.playerHeight;
/** How high the eyes are above the feet. */
var eyeOf = (p, t) => t.eyeHeight + (t.crouchEye - t.eyeHeight) * p.low;
/** Seconds to crouch or stand up, as it looks. */
var CROUCH_TAKES = .12;
function bounds(p, axis, t) {
	return axis === "y" ? [p.y, p.y + tallOf(p, t)] : [p[axis] - t.playerWidth / 2, p[axis] + t.playerWidth / 2];
}
function hitsBlock(p, isSolid, t, boxes = allFull(isSolid)) {
	return edgeHit(p, "y", 1, t, boxes) !== null;
}
var AXES = [
	"x",
	"y",
	"z"
];
/** Every solid part the player is inside, with the block it belongs to. */
function partsInside(p, t, boxes) {
	const sides = AXES.map((axis) => bounds(p, axis, t));
	const [xs, ys, zs] = sides.map(([low, high]) => [Math.floor(low + GAP), Math.floor(high - GAP)]);
	const found = [];
	for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) for (let z = zs[0]; z <= zs[1]; z++) {
		const cell = [
			x,
			y,
			z
		];
		for (const box of boxes(x, y, z)) if (sides.every(([low, high], axis) => low + 1e-6 < cell[axis] + Math.min(16, box[axis + 3]) / 16 && high - 1e-6 > cell[axis] + Math.max(0, box[axis]) / 16)) found.push({
			cell,
			box
		});
	}
	return found;
}
/** The furthest the player is moved to get them out of a shape that has grown, and out of a whole block put where they stand. */
var NUDGE = .35;
var SHOVE = 1;
/**
* Fences, panes and low walls change shape as their neighbours do, and blocks can be put where someone stands. Anyone
* inside one is moved out the shortest way that's clear, and never through anything else. If there's no such way, they're
* left to walk out. Returns what to treat as solid until then.
*/
function getOut(p, t, boxes) {
	const inside = partsInside(p, t, boxes);
	if (!inside.length) return boxes;
	const others = (x, y, z) => boxes(x, y, z).filter((box) => !inside.some(({ cell, box: one }) => cell[0] === x && cell[1] === y && cell[2] === z && one.every((v, i) => v === box[i])));
	let best = null;
	let least = GAP + (inside.some(({ box }) => box.every((v, i) => v === (i < 3 ? 0 : 16))) ? SHOVE : NUDGE);
	for (const [which, axis] of AXES.entries()) for (const way of [1, -1]) {
		const [low, high] = bounds(p, axis, t);
		const far = Math.max(...inside.map(({ cell, box }) => way > 0 ? cell[which] + Math.min(16, box[which + 3]) / 16 - low : high - cell[which] - Math.max(0, box[which]) / 16));
		if (far >= least) continue;
		const moved = { ...p };
		if (slide(moved, axis, way * far, others, t) || partsInside(moved, t, boxes).length) continue;
		[best, least] = [moved, far];
	}
	if (!best) return others;
	Object.assign(p, {
		x: best.x,
		y: best.y,
		z: best.z
	});
	return boxes;
}
/** Where the edge of whatever the player is inside is, when moving this way along an axis, or null if they're clear of everything. */
function edgeHit(p, along, way, t, boxes) {
	const sides = AXES.map((axis) => bounds(p, axis, t));
	const [xs, ys, zs] = sides.map(([low, high]) => [Math.floor(low + GAP), Math.floor(high - GAP)]);
	const which = AXES.indexOf(along);
	let edge = null;
	for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) for (let z = zs[0]; z <= zs[1]; z++) {
		const cell = [
			x,
			y,
			z
		];
		for (const box of boxes(x, y, z)) {
			const from = (axis) => cell[axis] + Math.max(0, box[axis]) / 16;
			const to = (axis) => cell[axis] + Math.min(16, box[axis + 3]) / 16;
			if (!sides.every(([low, high], axis) => low + 1e-6 < to(axis) && high - 1e-6 > from(axis))) continue;
			const near = way > 0 ? from(which) : to(which);
			edge = edge === null ? near : way > 0 ? Math.min(edge, near) : Math.max(edge, near);
		}
	}
	return edge;
}
/** Moves along one axis. On a hit, stops flush against the block and returns true. */
function slide(p, axis, distance, boxes, t) {
	const hops = Math.max(1, Math.ceil(Math.abs(distance) / .25));
	for (let i = 0; i < hops; i++) {
		p[axis] += distance / hops;
		const edge = edgeHit(p, axis, distance, t, boxes);
		if (edge === null) continue;
		const [low, high] = bounds(p, axis, t);
		p[axis] += edge - (distance > 0 ? high : low);
		p[SPEED[axis]] = 0;
		return true;
	}
	return false;
}
/** One step of walking, jumping, falling and swimming. Returns a new player and changes nothing else. */
function movePlayer(player, moves, isSolid, t, dt, isWater = () => false, boxes = allFull(isSolid)) {
	const p = { ...player };
	boxes = getOut(p, t, boxes);
	const wet = (up) => isWater(Math.floor(p.x), Math.floor(p.y + up), Math.floor(p.z));
	const swimming = wet(.5);
	p.crouched = moves.crouch && !swimming || p.crouched && hitsBlock({
		...p,
		crouched: false
	}, isSolid, t, boxes);
	p.low = Math.max(0, Math.min(1, p.low + (p.crouched ? dt : -dt) / CROUCH_TAKES));
	const length = Math.max(1, Math.hypot(moves.forward, moves.right));
	const speed = swimming ? t.swimSpeed : p.crouched ? t.crouchSpeed : moves.sprint && moves.forward > 0 ? t.sprintSpeed : t.walkSpeed;
	const forward = moves.forward / length * speed;
	const right = moves.right / length * speed;
	const sin = Math.sin(moves.yaw);
	const cos = Math.cos(moves.yaw);
	const grip = 1 - Math.exp(-(swimming ? t.waterGrip : p.onGround ? t.groundGrip : t.airGrip) * dt);
	p.vx += (right * cos - forward * sin - p.vx) * grip;
	p.vz += (-right * sin - forward * cos - p.vz) * grip;
	p.tapped = moves.jump && !p.held && !swimming ? t.earlyJump : Math.max(0, p.tapped - dt);
	p.held = moves.jump;
	const footing = p.onGround || p.ledge > 0 && p.vy <= 0;
	p.ledge = p.onGround ? t.lateJump : Math.max(0, p.ledge - dt);
	if (footing && (moves.jump || p.tapped > 0)) {
		p.vy = Math.sqrt(2 * t.gravity * t.jumpHeight);
		p.ledge = p.tapped = 0;
	}
	const pull = (vy) => swimming ? vy + ((moves.jump ? t.swimRise : -t.sinkSpeed) - vy) * (1 - Math.exp(-t.waterGrip * dt / 2)) : Math.max(vy - t.gravity * dt / 2, -t.maxFallSpeed);
	p.vy = pull(p.vy);
	const falling = p.vy <= 0;
	const careful = p.crouched && p.onGround && falling;
	const walk = (axis) => {
		const from = p[axis];
		const hit = slide(p, axis, p[SPEED[axis]] * dt, boxes, t);
		if (careful && !hitsBlock({
			...p,
			y: p.y - t.stepUp
		}, isSolid, t, boxes)) [p[axis], p[SPEED[axis]]] = [from, 0];
		return hit;
	};
	p.lag *= Math.exp(-t.stepSmooth * dt);
	const from = { ...p };
	const bankX = walk("x");
	const bankZ = walk("z");
	if ((bankX || bankZ) && player.onGround && falling) {
		const up = {
			...from,
			vy: 0
		};
		slide(up, "y", t.stepUp, boxes, t);
		slide(up, "x", up.vx * dt, boxes, t);
		slide(up, "z", up.vz * dt, boxes, t);
		slide(up, "y", -t.stepUp, boxes, t);
		const far = (q) => Math.hypot(q.x - from.x, q.z - from.z);
		if (up.y > from.y + 1e-6 && far(up) > far(p) + 1e-6) {
			const { vy } = p;
			Object.assign(p, up, {
				vy,
				lag: p.lag + up.y - from.y
			});
		}
	}
	let hit = slide(p, "y", p.vy * dt, boxes, t);
	if (!hit && falling && player.onGround && !swimming) {
		const down = { ...p };
		if (slide(down, "y", -t.stepUp, boxes, t)) {
			hit = true;
			Object.assign(p, down, { lag: p.lag + down.y - p.y });
		}
	}
	p.onGround = hit && falling;
	if (!hit) p.vy = pull(p.vy);
	if (swimming && moves.jump && (bankX || bankZ) && !wet(1.2)) {
		const ahead = .3 / Math.max(.01, Math.hypot(forward, right));
		if (!hitsBlock({
			...p,
			x: p.x + (right * cos - forward * sin) * ahead,
			y: p.y + t.climbOut,
			z: p.z + (-right * sin - forward * cos) * ahead
		}, isSolid, t, boxes)) p.vy = Math.sqrt(2 * t.gravity * t.climbOut);
	}
	return p;
}
// src/players/build.ts
/** What players can place, in the order of the number keys. There are only ten keys, so the rest are reached by scrolling. */
var PLACEABLE = [
	"wood",
	"stone",
	"pineWood",
	"oliveWood",
	"spruceWood",
	"acaciaWood",
	"hardwood",
	"tnt",
	"glass",
	"lamp",
	"iron",
	"fortified",
	"ballista"
];
var WOODEN = [
	"full",
	"slab",
	"stairs",
	"half",
	"post",
	"beam",
	"fence"
];
var STONY = [
	"full",
	"slab",
	"stairs",
	"half",
	"post",
	"beam",
	"wall"
];
/** The shapes each can be made in, in the order the shape key goes through them. Anything not listed is always a full block. */
var SHAPES = {
	wood: WOODEN,
	pineWood: WOODEN,
	oliveWood: WOODEN,
	spruceWood: WOODEN,
	acaciaWood: WOODEN,
	hardwood: WOODEN,
	stone: STONY,
	fortified: STONY,
	glass: ["full", "pane"],
	iron: [
		"full",
		"bars",
		"post",
		"beam"
	]
};
/** The shapes the block in this slot can be made in. */
var shapesFor = (slot) => SHAPES[PLACEABLE[slot]] ?? ["full"];
/** The bottom layer and the outermost blocks stay, so nobody can open a hole into nothing. */
function canBreak({ x, y, z }) {
	return y > 0 && x > -2560 && x < 2559 && z > -2560 && z < 2559;
}
/** True if a block here would be inside the player. */
function touchesPlayer({ x, y, z }, p, t, boxes = [[
	0,
	0,
	0,
	16,
	16,
	16
]]) {
	const half = t.playerWidth / 2 - GAP;
	return boxes.some(([x0, y0, z0, x1, y1, z1]) => p.x + half > x + x0 / 16 && p.x - half < x + x1 / 16 && p.z + half > z + z0 / 16 && p.z - half < z + z1 / 16 && p.y + tallOf(p, t) - 1e-6 > y + y0 / 16 && p.y + 1e-6 < y + y1 / 16);
}
/** True if a ballista could stand here. */
var standsBallista = (world, { x, y, z }) => world.boxes(x, y - 1, z).some((box) => box[4] === 16) && !SOLID[world.get(x, y + 1, z)];
/** How many hits it takes to break something by hand. Thin shapes take fewer, and nothing takes less than one. Some things never break. */
var hitsFor = (block, form = 0) => MATERIAL[block]?.hits === 0 ? 1e400 : Math.max(1, Math.ceil((MATERIAL[block]?.hits ?? 1) * shareOf(form)));
// src/players/hammer.ts
/** True if players put this here. Land stays land, even when it's been moved. */
var isPlaced = ({ world }, { x, y, z }) => MATERIAL[world.get(x, y, z)]?.kind === "built" && world.isChanged(x, y, z);
// src/world/kit/ready.ts
var READY = [
	"wall",
	"corner",
	"gate",
	"tower",
	"house"
];
var STRAIGHT = [{
	x: -6,
	z: 0,
	way: 3,
	out: 0
}, {
	x: 5,
	z: 0,
	way: 1,
	out: 0
}];
var ENDS = {
	wall: STRAIGHT,
	gate: STRAIGHT,
	tower: STRAIGHT,
	house: [],
	corner: [{
		x: -6,
		z: 5,
		way: 3,
		out: 0
	}, {
		x: 5,
		z: -6,
		way: 2,
		out: 1
	}]
};
/** Steps two wide that climb from y 0 to the walkway, filled in underneath. The first step is at x, z, and they go `way`. */
function steps(b, x, z, way, beside, s) {
	const [dx, dz] = [
		[0, 1],
		[1, 0],
		[0, -1],
		[-1, 0]
	][turn(way, 0)];
	const [sx, sz] = [
		[0, 1],
		[1, 0],
		[0, -1],
		[-1, 0]
	][turn(beside, 0)];
	for (let i = 0; i < 7; i++) for (const k of [0, 1]) {
		const [px, pz] = [x + dx * i + sx * k, z + dz * i + sz * k];
		for (let y = 0; y < i; y++) b.put(px, y, pz, s.wall(px, y, pz, y, 7));
		b.put(px, i, pz, s.smooth, "stairs", way + 2);
		for (let y = i + 1; y < i + 4; y++) b.clear(px, y, pz);
	}
}
/** A wall with a rail along the back, but no piers there, so stairs can stand against it. */
function length(b, from, to, out, s) {
	const before = new Map(b.cells);
	curtain(b, from, to, 0, 7, out, s, {
		deep: 0,
		lamps: false
	});
	const [fx, fz] = [
		[0, 1],
		[1, 0],
		[0, -1],
		[-1, 0]
	][turn(out, 0)];
	for (let x = Math.min(from[0], to[0]); x <= Math.max(from[0], to[0]); x++) for (let z = Math.min(from[1], to[1]); z <= Math.max(from[1], to[1]); z++) for (let y = -2; y < 7; y++) {
		const key = Build.key(x - fx * 3, y, z - fz * 3);
		const old = before.get(key);
		if (old) b.cells.set(key, old);
		else b.cells.delete(key);
	}
}
function wall(b, s) {
	curtain(b, [-6, 0], [5, 0], 0, 7, 0, s, {
		deep: 0,
		lamps: false
	});
	b.put(0, 7, -2, s.smooth).put(0, 8, -2, "iron", "lamp");
}
function corner(b, s) {
	length(b, [-6, 5], [5, 5], 0, s);
	length(b, [5, -6], [5, 5], 1, s);
	for (const x of [
		3,
		4,
		5
	]) for (const z of [
		3,
		4,
		5
	]) for (let y = 0; y < 11; y++) if (y < 7) b.put(x, y, z, y === 6 ? s.smooth : s.wall(x, y, z, y, 7));
	else b.clear(x, y, z);
	for (let i = 3; i <= 6; i++) for (const [x, z] of [[i, 6], [6, i]]) {
		for (let y = 0; y < 9; y++) b.put(x, y, z, y < 6 ? s.wall(x, y, z, y, 7) : y === 6 ? s.smooth : s.brick);
		if (i !== 4) b.put(x, 9, z, s.smooth, "slab");
	}
	b.put(6, 9, 6, s.smooth).put(6, 10, 6, "iron", "lamp");
	steps(b, -5, 2, 1, 2, s);
	for (const z of [1, 2]) {
		for (let y = 0; y < 7; y++) b.put(2, y, z, y === 6 ? s.smooth : s.wall(2, y, z, y, 7));
		b.clear(3, 7, z);
	}
	for (let z = 1; z <= 2; z++) for (let y = 7; y < 11; y++) b.clear(2, y, z);
	for (const x of [1, 2]) b.clear(x, 7, 3);
}
function gate(b, s) {
	length(b, [-6, 0], [5, 0], 0, s);
	for (const [x0, x1] of [[-5, -3], [2, 4]]) for (let x = x0; x <= x1; x++) for (let z = 0; z <= 2; z++) {
		for (let y = 0; y < 11; y++) if (z > 0 || y < 7) b.put(x, y, z, y === 10 || y === 6 ? s.smooth : s.wall(x, y, z, y, 11));
		if (z > 0) b.put(x, 11, z, s.brick, "wall");
	}
	for (let x = -2; x <= 1; x++) for (let z = -2; z <= 2; z++) for (let y = 0; y < 5; y++) b.clear(x, y, z);
	for (let z = -2; z <= 2; z++) for (let x = -3; x <= 2; x++) for (const y of [5, 6]) b.put(x, y, z, y === 6 ? s.smooth : s.brick).strap(x, y, z);
	for (let z = -2; z <= 2; z++) b.put(-2, 4, z, s.smooth, "stairsTop", 1).put(1, 4, z, s.smooth, "stairsTop", 3);
	for (let x = -2; x <= 1; x++) b.put(x, 7, 2, s.brick).put(x, 8, 2, s.brick, x % 2 ? "slab" : "cube").clear(x, 7, 1).clear(x, 8, 1).clear(x, 9, 1);
	for (let x = -1; x <= 0; x++) b.put(x, 4, 0, "iron", "pane");
	for (const x of [-4, 3]) {
		hang(b, x, 8, 0, 3, 0, s);
		bracket(b, [
			x,
			3,
			2
		], 0);
	}
	steps(b, 4, -9, 0, 3, s);
	for (const x of [3, 4]) b.clear(x, 7, -2);
}
function tower(b, s) {
	length(b, [-6, 0], [5, 0], 0, s);
	const TALL = 14;
	const [x0, x1, z0, z1] = [
		-4,
		3,
		-5,
		2
	];
	for (let x = x0 - 1; x <= x1 + 1; x++) for (let z = z0 - 1; z <= z1 + 1; z++) {
		const shell = x === x0 || x === x1 || z === z0 || z === z1;
		if (x < x0 || x > x1 || z < z0 || z > z1) {
			const way = facing((x + .5) / 5, (z + 1.5) / 5);
			const corner = (x < x0 || x > x1) && (z < z0 || z > z1);
			const merlon = corner || (x < x0 || x > x1 ? z - z0 + 1 : x - x0 + 1) % 3 !== 2;
			b.put(x, 13, z, s.smooth, "stairsTop", way).put(x, TALL, z, s.brick).put(x, 15, z, s.brick, merlon ? "cube" : "slab");
			if (merlon) b.put(x, 16, z, s.smooth, corner ? "cube" : "slab");
			continue;
		}
		for (let y = 0; y < TALL; y++) if (shell) b.put(x, y, z, (x === x0 || x === x1) && (z === z0 || z === z1) ? s.smooth : s.wall(x, y, z, y, TALL));
		else if (y === 6 || y === 13) b.put(x, y, z, s.plank);
		else b.clear(x, y, z);
		for (let y = TALL; y < 17; y++) b.clear(x, y, z);
	}
	for (let y = 0; y < 3; y++) for (const x of [-1, 0]) b.clear(x, y, z0);
	for (const x of [-2, 1]) b.put(x, 3, z0, s.smooth);
	for (const x of [-1, 0]) b.put(x, 3, z0, s.smooth);
	for (const x of [x0, x1]) for (const z of [-1, 0]) for (let y = 7; y < 10; y++) b.clear(x, y, z);
	for (const x of [
		-6,
		-5,
		4,
		5
	]) for (const z of [-1, 0]) for (let y = 7; y < 11; y++) b.clear(x, y, z);
	const climb = (cells) => {
		for (const [x, y, z, way] of cells) {
			if (way === null) b.put(x, y, z, s.plank);
			else b.put(x, y, z, s.plank, "stairs", way);
			for (let up = y + 1; up < y + 4; up++) b.clear(x, up, z);
		}
	};
	climb([
		[
			-3,
			0,
			-3,
			2
		],
		[
			-3,
			1,
			-2,
			2
		],
		[
			-3,
			2,
			-1,
			2
		],
		[
			-3,
			3,
			0,
			2
		],
		[
			-3,
			3,
			1,
			null
		],
		[
			-2,
			4,
			1,
			3
		],
		[
			-1,
			5,
			1,
			3
		],
		[
			0,
			6,
			1,
			3
		]
	]);
	climb([
		[
			2,
			7,
			-4,
			0
		],
		[
			1,
			8,
			-4,
			1
		],
		[
			0,
			9,
			-4,
			1
		],
		[
			-1,
			10,
			-4,
			1
		],
		[
			-2,
			11,
			-4,
			1
		],
		[
			-3,
			11,
			-4,
			null
		],
		[
			-3,
			12,
			-3,
			2
		],
		[
			-3,
			13,
			-2,
			2
		]
	]);
	for (const [x, z, top] of [
		[
			-3,
			-2,
			1
		],
		[
			-3,
			-1,
			2
		],
		[
			-3,
			0,
			3
		],
		[
			-3,
			1,
			3
		]
	]) for (let y = 0; y < top; y++) b.put(x, y, z, s.plankDark);
	for (const y of [3, 10]) for (const x of [-1, 0]) b.clear(x, y, z1).put(x, y, z1, "window", "pane").clear(x, y + 1, z1).put(x, y + 1, z1, "window", "pane");
	b.put(1, 4, 1, "cream", "sconce", 2).put(1, 9, 1, "cream", "sconce", 2);
	hang(b, -2, 8, z1, 1, 0, s);
	hang(b, 1, 8, z1, 1, 0, s);
}
function house(b, s) {
	for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) b.put(x, 0, z, s.rough);
	framed(b, 0, 0, 0, 4, 4, s, {
		floors: 1,
		pitch: 1,
		over: 1,
		attic: true,
		lit: 1
	});
	for (let x = -4; x <= 4; x++) for (const z of [-4, 4]) b.put(x, 0, z, s.rough).put(z, 0, x, s.rough);
	for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (b.get(x, 5, z)?.shape === "cube") b.clear(x, 5, z);
	for (const x of [
		-1,
		0,
		1
	]) for (let y = 1; y < 4; y++) b.clear(x, y, 4);
	for (let y = 1; y < 4; y++) b.put(-1, y, 4, s.timber).put(1, y, 4, s.timber);
	b.put(0, 0, 5, s.smooth, "stairs", 0);
	bracket(b, [
		-1,
		3,
		4
	], 0);
	window(b, [
		-3,
		2,
		4
	], 0, s, { shutters: false });
	window(b, [
		3,
		2,
		4
	], 0, s, { shutters: false });
	furnish(b, {
		x0: -3,
		z0: -3,
		x1: 3,
		z1: 3,
		y: 1,
		door: [0, 3]
	}, "home", s, 5);
}
var MAKE = {
	wall,
	corner,
	gate,
	tower,
	house
};
/** Makes one in the style of a biome. The same one always comes out the same. */
function readyMade(kind, region) {
	const b = new Build();
	b.cut = /* @__PURE__ */ new Set();
	MAKE[kind](b, styleFor(region, 3));
	for (const key of [...b.cells.keys()]) if (Build.place(key)[1] < 0) b.cells.delete(key);
	return b;
}
// src/players/ready.ts
var turned = (x, z, way) => way === 1 ? [z, -x] : way === 2 ? [-x, -z] : way === 3 ? [-z, x] : [x, z];
var kits = /* @__PURE__ */ new Map();
/** One kind of building in a biome's own stone and timber, turned `way` quarter turns. Each is only worked out once. */
function kitFor(kind, biome, way) {
	const key = `${kind} ${biome} ${way}`;
	const found = kits.get(key);
	if (found) return found;
	const build = readyMade(kind, biome);
	build.land = () => 0;
	steady(build);
	const all = [];
	for (const [at, what] of build.cells) {
		const block = stored(what, way);
		if (!block) continue;
		const [lx, y, lz] = Build.place(at);
		const [x, z] = turned(lx, lz, way);
		all.push({
			x,
			y: y + 1,
			z,
			...block
		});
	}
	const cells = settle(all, () => 1).map((cell) => ({
		...cell,
		y: cell.y - 1
	}));
	const kit = {
		cells,
		hollow: [...build.cut ?? []].map((at) => {
			const [lx, y, lz] = Build.place(at);
			const [x, z] = turned(lx, lz, way);
			return {
				x,
				y,
				z
			};
		}).filter(({ y }) => y >= 0),
		feet: cells.filter(({ y }) => y === 0).map(({ x, z, block }) => ({
			x,
			z,
			block: MATERIAL[block].weight >= 2 ? block : BLOCK.stone
		})),
		ends: ENDS[kind].map((end) => {
			const [x, z] = turned(end.x, end.z, way);
			return {
				x,
				z,
				way: end.way + way & 3,
				out: end.out + way & 3
			};
		}),
		reach: [
			Math.min(...cells.map(({ x }) => x)),
			Math.min(...cells.map(({ z }) => z)),
			Math.max(...cells.map(({ x }) => x)),
			Math.max(...cells.map(({ z }) => z))
		]
	};
	kits.set(key, kit);
	return kit;
}
var isTree = (block) => MATERIAL[block]?.kind === "log";
/** Nothing is lost by building over these. */
var isLoose = (block) => block === BLOCK.air || MATERIAL[block]?.kind === "leaves" || isPlant(block) && !WET[block];
var isLand = (block) => MATERIAL[block]?.kind === "terrain" && block !== BLOCK.heartstone;
/**
* Pointing this near the end of a wall, or anywhere up it, carries it on. The nearest come first. Walls are taller than they
* look from the top, so it searches further down than up.
*/
var [NEAR$1, BELOW, OVER] = [
	5,
	10,
	4
];
var NEARBY = [];
for (let x = -NEAR$1; x <= NEAR$1; x++) for (let z = -NEAR$1; z <= NEAR$1; z++) for (let y = -BELOW; y <= OVER; y++) NEARBY.push({
	x,
	y,
	z
});
NEARBY.sort((a, b) => a.x ** 2 + a.z ** 2 - b.x ** 2 - b.z ** 2 || Math.abs(a.y) - Math.abs(b.y));
/** What's wrong with putting one here, or null if nothing is. */
function whyNot(world, { cells, hollow, feet, reach }, at, player, people, keeps, t) {
	if (at.x + reach[0] <= -2560 || at.z + reach[1] <= -2560 || at.x + reach[2] >= 2559 || at.z + reach[3] >= 2559) return "edge";
	const filled = (cell, { x, y, z, wide, tall }) => Math.abs(at.x + cell.x + .5 - x) < (1 + wide) / 2 && Math.abs(at.z + cell.z + .5 - z) < (1 + wide) / 2 && at.y + cell.y < y + tall && at.y + cell.y + 1 > y;
	const whoIn = (some) => some.some((cell) => filled(cell, player)) ? "you" : people.some((one) => some.some((cell) => filled(cell, one))) ? "someone" : null;
	const who = whoIn(cells);
	if (who) return who;
	const under = [];
	for (const list of [cells, hollow]) for (const cell of list) {
		const spot = {
			x: at.x + cell.x,
			y: at.y + cell.y,
			z: at.z + cell.z
		};
		if (spot.y >= 128) return "high";
		const block = world.get(spot.x, spot.y, spot.z);
		if (isLoose(block)) continue;
		if (WET[block]) return "water";
		if (isTree(block)) return "tree";
		if (block === BLOCK.heartstone) return "heart";
		if (!isLand(block)) return "built";
		if (cell.y >= t.readyDigs) return "steep";
		if (keeps(spot)) return "heart";
	}
	for (const { x, z } of feet) for (let down = 1;; down++) {
		const block = world.get(at.x + x, at.y - down, at.z + z);
		if (WET[block]) return "water";
		if (isTree(block)) return "tree";
		if (!isLoose(block)) break;
		if (down > t.readyFills || at.y - down < 1) return "steep";
		under.push({
			x,
			y: -down,
			z
		});
	}
	return whoIn(under);
}
/** Checks a place again with what's there now: what's wrong with it, or null if nothing is. It's for a server, which can't take a player's word for it. */
var stillWrong = (world, { kind, biome, way, ...at }, player, people, keeps, t) => whyNot(world, kitFor(kind, biome, way), at, player, people, keeps, t);
/** Puts it down, and returns every space that changed. Only for a spot with nothing wrong with it. */
function putDown(world, { kind, biome, way, ...at }) {
	const { cells, hollow, feet } = kitFor(kind, biome, way);
	const changed = [];
	const set = (x, y, z, block, form = 0) => {
		if (world.set(x, y, z, block, form)) changed.push({
			x,
			y,
			z
		});
	};
	for (const { x, y, z } of hollow) if (world.get(at.x + x, at.y + y, at.z + z) !== BLOCK.air) set(at.x + x, at.y + y, at.z + z, BLOCK.air);
	for (const { x, z, block } of feet) for (let y = at.y - 1; y > 0 && isLoose(world.get(at.x + x, y, at.z + z)); y--) set(at.x + x, y, at.z + z, block);
	for (const { x, y, z, block, form } of cells) set(at.x + x, at.y + y, at.z + z, block, form);
	return changed;
}
// src/players/fight.ts
/** How far along the line it is to this box, or Infinity if the line misses it. `way` doesn't need to be one long. */
function reachBox(from, way, low, high) {
	let [near, far] = [0, 1e400];
	for (const axis of [
		"x",
		"y",
		"z"
	]) {
		if (Math.abs(way[axis]) < 1e-12) {
			if (from[axis] < low[axis] || from[axis] > high[axis]) return 1e400;
			continue;
		}
		const [a, b] = [(low[axis] - from[axis]) / way[axis], (high[axis] - from[axis]) / way[axis]];
		near = Math.max(near, Math.min(a, b));
		far = Math.min(far, Math.max(a, b));
	}
	return near <= far ? near : 1e400;
}
// src/players/tnt.ts
/**
* How hard a blast hits something built, `far` blocks away: `blastBreaks` at the edge of its `blastRadius`, and harder
* the closer it is. `blastFades` is how quickly that drops off. It never hits harder than `blastMost`, so the toughest blocks always take more than one.
*/
var blastForce = (far, t) => far > t.blastRadius ? 0 : Math.min(t.blastMost, t.blastBreaks * (t.blastRadius / Math.max(far, .1)) ** t.blastFades);
/**
* How far away one blast destroys a block that isn't damaged yet, or 0 if it can't. Thin shapes are weaker than full
* blocks. Soil, sand, snow and ice are dug out further than rock, which is heavier. The edge of a blast is ragged, so this is only about right:
* see `raggedness`.
*/
function blastReach(block, form, t) {
	const material = MATERIAL[block];
	if (material?.kind === "terrain") return material.weight > 2 ? t.blastDigsRock : t.blastDigs;
	const tough = (material?.toughness ?? 0) * shareOf(form);
	if (tough > t.blastMost) return 0;
	return tough > t.blastBreaks ? t.blastRadius * (t.blastBreaks / tough) ** (1 / t.blastFades) : t.blastRadius;
}
/** How much smaller a blast's lumps are than a block is, when everything is one block from the middle. */
var LUMPS = 1.5;
/** How much of the raggedness differs from one block to the next, instead of bulging a whole side out or in. */
var LOOSE = .35;
/** What players build breaks less raggedly than land does, so that they can still tell how much TNT a wall needs. */
var BUILT = .5;
/**
* How much further or less far than usual a blast here reaches towards each block, as a share: 1 is usual. It bulges on
* some sides and falls short on others, and no two are alike. It comes from the place and the world's seed, so everyone
* sees the same hole.
*/
function raggedness(seed, at, t) {
	const own = hash(hash(seed, at.x, at.z), at.y, 37);
	return (x, y, z) => {
		const [dx, dy, dz] = [
			x - at.x,
			y - at.y,
			z - at.z
		];
		const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
		const bulge = lumps(own, dx / far * LUMPS, dy / far * LUMPS, dz / far * LUMPS) * 1.6;
		const loose = hash(hash(own, x, z), y, 41) / 0x80000000 - 1;
		return 1 + t.blastRagged * Math.max(-1, Math.min(1, bulge * .65 + loose * LOOSE));
	};
}
/** The first lit TNT along this line, and how far away it is, or null if there isn't any within `reach`. */
function fuseAlong(fuses, eye, way, reach) {
	let first = null;
	for (const fuse of fuses) {
		const { x, y, z } = fuse;
		const far = reachBox(eye, way, {
			x,
			y,
			z
		}, {
			x: x + 1,
			y: y + 1,
			z: z + 1
		});
		if (far < (first?.far ?? reach)) first = {
			fuse,
			far
		};
	}
	return first;
}
/** How wide and tall lit TNT is for bumping into things, in blocks. A little less than a block, so it never jams in a gap. */
var SIZE = .9;
/** How much of its speed it keeps when it bounces, and the slowest it bounces at, in blocks a second. */
var [BOUNCE, SETTLES] = [.35, 2.5];
/**
* Lit TNT comes loose from whatever it was part of. It falls, bounces a little, stops against walls, and goes off when its
* fuse runs out, wherever that is. Hitting it puts it out. A blast damages what was built within `blastRadius`, more the
* closer it is, and destroys whatever has had all it can take. It digs a smaller hole in the ground, and lights and throws other TNT. Unlit TNT is an ordinary block,
* and just shatters if it falls. `keeps` says which blocks nothing can destroy: see heartstone.ts. `seed` is the world's.
*/
function createTnt(world, collapses, t, keeps = () => false, seed = 0) {
	/** It moves by the same rules as a player who isn't trying to go anywhere. */
	const sized = {
		...t,
		playerWidth: SIZE,
		playerHeight: SIZE,
		crouchHeight: SIZE
	};
	const isSolid = (x, y, z) => y < 0 || SOLID[world.get(x, y, z)] === 1;
	const boxes = world.boxes ?? allFull(isSolid);
	const cornerOf = ({ x, y, z }) => ({
		x: x - .5,
		y,
		z: z - .5
	});
	let charges = [];
	let loose = [];
	function start({ x, y, z }, left, theirs = false) {
		charges.push({
			theirs,
			body: createPlayer({
				x: x + .5,
				y,
				z: z + .5
			}),
			was: {
				x,
				y,
				z
			},
			left,
			lit: 0,
			get x() {
				return this.body.x - .5;
			},
			get y() {
				return this.body.y;
			},
			get z() {
				return this.body.z - .5;
			}
		});
	}
	/** Turns TNT into a loose charge. Whatever it was holding up still has to be told. */
	function loosen(cell, left) {
		const { x, y, z } = cell;
		if (world.get(x, y, z) !== BLOCK.tnt) return null;
		world.set(x, y, z, BLOCK.air);
		loose.push({
			x,
			y,
			z
		});
		start(cell, left);
		return {
			x,
			y,
			z,
			block: BLOCK.tnt
		};
	}
	function move(charge, dt) {
		const before = charge.body;
		charge.was = cornerOf(before);
		const after = movePlayer(before, STILL, isSolid, sized, dt, world.isWater, boxes);
		if (after.onGround && before.vy < -SETTLES) Object.assign(after, {
			vy: -before.vy * BOUNCE,
			onGround: false
		});
		for (const way of ["vx", "vz"]) if (after[way] === 0 && Math.abs(before[way]) > 1) after[way] = -before[way] * BOUNCE;
		charge.body = after;
	}
	/** Something has come down hard enough on this to set it off. Whatever was resting on it isn't enough. */
	const crushed = ({ body }) => collapses.pieces.some(({ x, y, z, block, from }) => Math.abs(x + .5 - body.x) < .95 && Math.abs(z + .5 - body.z) < .95 && y < body.y + SIZE && y + 1 > body.y && (MATERIAL[block]?.weight ?? 1) * (from - body.y - SIZE) >= (MATERIAL[BLOCK.tnt]?.toughness ?? 0));
	function goOff(at) {
		const gone = [];
		const remove = (x, y, z) => {
			gone.push({
				x,
				y,
				z,
				block: world.get(x, y, z)
			});
			world.set(x, y, z, BLOCK.air);
		};
		const freed = [];
		const wide = Math.ceil(t.blastRadius * (1 + t.blastRagged));
		const ragged = raggedness(seed, at, t);
		for (let y = at.y - wide; y <= at.y + wide; y++) for (let z = at.z - wide; z <= at.z + wide; z++) for (let x = at.x - wide; x <= at.x + wide; x++) {
			const block = world.get(x, y, z);
			if (block === BLOCK.air || block === BLOCK.water) continue;
			const far = Math.hypot(x - at.x, y - at.y, z - at.z);
			const material = MATERIAL[block];
			const feels = far / (1 + (block === BLOCK.tnt || far <= 1 ? 0 : material?.kind === "terrain" ? 1 : BUILT) * (ragged(x, y, z) - 1));
			if (feels > (material?.kind === "terrain" ? blastReach(block, 0, t) : t.blastRadius)) continue;
			if (block === BLOCK.tnt) {
				const [soonest, latest] = t.tntCatches;
				const caught = loosen({
					x,
					y,
					z
				}, soonest + (latest - soonest) * (hash(hash(seed, x, z), y, 53) / 4294967296));
				if (caught) freed.push(caught);
			} else if (!canBreak({
				x,
				y,
				z
			}) || keeps({
				x,
				y,
				z
			})) continue;
			else if (!material?.toughness) remove(x, y, z);
			else if (collapses.batter({
				x,
				y,
				z
			}, blastForce(feels, t))) gone.push({
				x,
				y,
				z,
				block
			});
		}
		for (const { x, y, z } of [...gone]) for (const [dx, dy, dz] of SIDE) {
			const speck = {
				x: x + dx,
				y: y + dy,
				z: z + dz
			};
			if (MATERIAL[world.get(speck.x, speck.y, speck.z)]?.kind !== "terrain" || !canBreak(speck) || keeps(speck)) continue;
			if (SIDE.every(([a, b, c]) => !SOLID[world.get(speck.x + a, speck.y + b, speck.z + c)])) remove(speck.x, speck.y, speck.z);
		}
		collapses.changed([...gone, ...freed], 0);
		gone.push({
			...at,
			block: BLOCK.tnt
		});
		for (const charge of charges) charge.body = throwPlayer(charge.body, { at }, sized);
		return {
			at,
			gone
		};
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
			return {
				x: eye.x + way.x * hit.far,
				y: eye.y + way.y * hit.far,
				z: eye.z + way.z * hit.far
			};
		},
		snuff(fuse) {
			const before = charges.length;
			charges = charges.filter((one) => one !== fuse);
			return charges.length < before;
		},
		step(dt) {
			const due = [];
			for (const charge of charges) {
				charge.lit += dt;
				charge.left -= dt;
				move(charge, dt);
				if (charge.left <= 0 || crushed(charge)) due.push(charge);
			}
			charges = charges.filter((charge) => !due.includes(charge));
			return due.map(({ body }) => goOff({
				x: Math.floor(body.x),
				y: Math.floor(body.y + SIZE / 2),
				z: Math.floor(body.z)
			}));
		},
		get fuses() {
			return charges;
		},
		loosened() {
			const cells = loose;
			loose = [];
			return cells;
		},
		unsettled: () => ({
			lit: charges.map(({ body, left, theirs }) => ({
				x: Math.floor(body.x),
				y: Math.floor(body.y + SIZE / 2),
				z: Math.floor(body.z),
				left,
				...theirs && { theirs }
			})),
			dropped: []
		}),
		resume(from) {
			const freed = from.lit.flatMap(({ left, theirs, ...cell }) => {
				const burns = Math.min(Math.max(left, .1), t.tntFuse);
				const was = loosen(cell, burns);
				if (!was) start(cell, burns, theirs);
				return was ?? [];
			});
			collapses.changed(freed);
		}
	};
}
/** Throws a player away from a blast. Returns a new player, or the same one if they were too far off to feel it. */
function throwPlayer(player, { at }, t) {
	const [dx, dy, dz] = [
		player.x - at.x - .5,
		player.y + tallOf(player, t) / 2 - at.y - .5,
		player.z - at.z - .5
	];
	const far = Math.hypot(dx, dy, dz);
	const push = t.blastPush * (1 - far / (t.blastRadius * 2));
	if (push <= 0) return player;
	const by = push / Math.max(far, .5);
	return {
		...player,
		vx: player.vx + dx * by,
		vy: Math.max(player.vy, 0) + Math.max(dy * by, push * .5),
		vz: player.vz + dz * by,
		onGround: false
	};
}
// src/world/falling.ts
var lowestFirst = (a, b) => a.y - b.y || a.x - b.x || a.z - b.z;
var keyOf$2 = ({ x, y, z }) => `${x},${y},${z}`;
/**
* How many columns of smashed blocks to work out at once. When something huge falls on something huge, thousands can be
* smashed in a moment, and working out what that brings down all in one step would stop the game. The rest wait a few steps,
* which is far less than the warning they get.
*/
var AT_ONCE = 200;
/**
* Turns the collapse rule into something that happens over time. Blocks that lose their support crack for a moment,
* which is a chance to prop them up, then drop straight down and shatter on whatever they hit. Built blocks they
* land on are damaged, and that can start another collapse. Terrain isn't damaged.
*/
function createCollapses(world, t) {
	/** Every block that has lost its support but hasn't dropped yet. Each keeps its own time, so none is cut short. */
	let waiting = /* @__PURE__ */ new Map();
	let pieces = [];
	let warned = [];
	/** Trees destroyed or brought down while something is still waiting to fall. Their leaves could be part of it. */
	let felled = [];
	/** Blocks that have been smashed, where nobody has worked out yet what that brings down. By chunk, so each lot is close together. */
	const smashed = /* @__PURE__ */ new Map();
	const hurt = /* @__PURE__ */ new Map();
	const formAt = ({ x, y, z }) => world.form?.(x, y, z) ?? 0;
	/** How hard something is to smash. Thin shapes break more easily. */
	const toughnessOf = (block, form = 0) => (MATERIAL[block]?.toughness ?? 0) * shareOf(form);
	/** Blocks smashed by a strike, to be shown in the next step. */
	let struck = [];
	const isTree = ({ block }) => {
		const kind = MATERIAL[block ?? BLOCK.air]?.kind;
		return kind === "log" || kind === "leaves";
	};
	function changed(cells, warning = t.collapseWarning) {
		if (!cells.length) return;
		for (const cell of cells) {
			hurt.delete(keyOf$2(cell));
			waiting.delete(keyOf$2(cell));
		}
		noteFelled(cells);
		if (!(waiting.size && cells.some(isTree)) && cells.every(({ x, y, z }) => world.get(x, y, z) === BLOCK.air)) {
			for (const block of findFalling(world, cells)) warn(waiting, block, warning, warning < t.collapseWarning);
			return;
		}
		const before = waiting;
		waiting = /* @__PURE__ */ new Map();
		const hurried = new Set(warning < t.collapseWarning && before.size ? findFalling(world, cells).map(keyOf$2) : []);
		for (const block of findFalling(world, [
			...cells,
			...felled,
			...before.values(),
			...[...smashed.values()].flat()
		])) warn(before, block, warning, hurried.has(keyOf$2(block)));
		smashed.clear();
	}
	/** Adds a block to those about to fall. If it already was in `before`, it keeps the time it had left, unless it's being hurried. */
	function warn(before, block, warning, hurry) {
		const key = keyOf$2(block);
		const old = before.get(key);
		waiting.set(key, {
			...block,
			left: old ? hurry ? Math.min(old.left, warning) : old.left : warning,
			warning: old?.warning ?? warning
		});
		if (!old) warned.push(block);
	}
	/** Works out what comes down because of blocks that have been smashed, a few chunks at a time if there are a lot. */
	function settleSmashed() {
		const cells = [];
		const columns = /* @__PURE__ */ new Set();
		for (const [chunk, some] of smashed) {
			if (columns.size && columns.size + some.length > AT_ONCE) break;
			for (const cell of some) columns.add((cell.x + 32768) * 65536 + cell.z + 32768);
			cells.push(...some);
			smashed.delete(chunk);
		}
		changed(cells);
	}
	function noteFelled(cells) {
		for (const cell of cells) if (isTree(cell)) felled.push({
			x: cell.x,
			y: cell.y,
			z: cell.z,
			block: cell.block
		});
	}
	/** Hits a block. Returns it if that smashed it. */
	function hit(cell, force) {
		const block = world.get(cell.x, cell.y, cell.z);
		const form = formAt(cell);
		const toughness = toughnessOf(block, form);
		if (!toughness) return null;
		const key = keyOf$2(cell);
		const old = hurt.get(key);
		const total = (old?.block === block && old.form === form ? old.force : 0) + force;
		if (total < toughness) {
			hurt.set(key, {
				cell,
				block,
				form,
				force: total
			});
			return null;
		}
		hurt.delete(key);
		waiting.delete(key);
		world.set(cell.x, cell.y, cell.z, BLOCK.air);
		return {
			...cell,
			block,
			form: form || void 0
		};
	}
	function mend(cell, share) {
		const [key, block, form] = [
			keyOf$2(cell),
			world.get(cell.x, cell.y, cell.z),
			formAt(cell)
		];
		const old = hurt.get(key);
		if (!old || old.block !== block || old.form !== form) return null;
		const toughness = toughnessOf(block, form);
		old.force -= toughness * share;
		if (old.force > toughness * 1e-6) return old.force / toughness;
		hurt.delete(key);
		return 0;
	}
	function strike(cell, force) {
		const block = world.get(cell.x, cell.y, cell.z);
		if (MATERIAL[block]?.kind === "leaves") {
			world.set(cell.x, cell.y, cell.z, BLOCK.air);
			waiting.delete(keyOf$2(cell));
			struck.push({
				...cell,
				block
			});
			return;
		}
		const smashed = hit(cell, force);
		if (smashed) struck.push(smashed);
	}
	function step(dt) {
		const fell = [];
		for (const [key, one] of waiting) {
			one.left -= dt;
			if (one.left > 0) continue;
			for (let next = one, at = key; next; next = waiting.get(at = keyOf$2({
				x: one.x,
				y: next.y + 1,
				z: one.z
			}))) {
				const { x, y, z, block, form } = next;
				waiting.delete(at);
				hurt.delete(at);
				fell.push({
					x,
					y,
					z,
					block,
					form
				});
			}
		}
		fell.sort(lowestFirst);
		for (const { x, y, z, block, form } of fell) {
			world.set(x, y, z, BLOCK.air);
			pieces.push({
				x,
				y,
				z,
				block,
				form,
				speed: 0,
				from: y
			});
		}
		if (waiting.size) noteFelled(fell);
		else felled = [];
		const landed = [];
		const broken = struck;
		struck = [];
		const still = [];
		for (const piece of pieces) {
			piece.speed = Math.min(piece.speed + t.gravity * dt, t.maxFallSpeed);
			const to = piece.y - piece.speed * dt;
			let below = Math.ceil(piece.y) - 1;
			while (below + 1 > to && below >= 0 && !SOLID[world.get(piece.x, below, piece.z)]) below--;
			if (below + 1 <= to) {
				piece.y = to;
				still.push(piece);
				continue;
			}
			const force = (MATERIAL[piece.block]?.weight ?? 1) * shareOf(piece.form ?? 0) * (piece.from - below - 1);
			landed.push({
				x: piece.x,
				y: below + 1,
				z: piece.z,
				block: piece.block,
				form: piece.form,
				force,
				from: piece.from
			});
			const gone = hit({
				x: piece.x,
				y: below,
				z: piece.z
			}, force);
			if (gone) broken.push(gone);
		}
		pieces = still;
		for (const cell of broken) {
			const chunk = `${cell.x >> 4},${cell.z >> 4}`;
			const some = smashed.get(chunk);
			if (some) some.push(cell);
			else smashed.set(chunk, [cell]);
		}
		settleSmashed();
		const happened = {
			warned,
			fell,
			landed,
			broken
		};
		warned = [];
		return happened;
	}
	function damaged() {
		const found = [];
		for (const [key, { cell, block, form, force }] of hurt) if (world.get(cell.x, cell.y, cell.z) === block && formAt(cell) === form) found.push({
			...cell,
			form: form || void 0,
			hurt: force / toughnessOf(block, form)
		});
		else hurt.delete(key);
		return found;
	}
	function resume(from) {
		for (const piece of from.air) pieces.push({ ...piece });
		changed(from.loose);
		for (const { x, y, z, force } of from.hurt) {
			const block = world.get(x, y, z);
			if (MATERIAL[block]?.toughness) hurt.set(keyOf$2({
				x,
				y,
				z
			}), {
				cell: {
					x,
					y,
					z
				},
				block,
				form: formAt({
					x,
					y,
					z
				}),
				force
			});
		}
	}
	return {
		changed,
		step,
		damaged,
		resume,
		strike,
		mend,
		batter: hit,
		toughnessAt: (x, y, z) => toughnessOf(world.get(x, y, z), formAt({
			x,
			y,
			z
		})),
		leftAt(x, y, z) {
			const [block, form, old] = [
				world.get(x, y, z),
				formAt({
					x,
					y,
					z
				}),
				hurt.get(keyOf$2({
					x,
					y,
					z
				}))
			];
			return toughnessOf(block, form) - (old?.block === block && old.form === form ? old.force : 0);
		},
		unsettled: () => ({
			air: pieces.map((piece) => ({ ...piece })),
			loose: [...waiting.values(), ...[...smashed.values()].flat()].map(({ x, y, z }) => ({
				x,
				y,
				z
			})),
			hurt: [...hurt.values()].filter(({ cell, block }) => world.get(cell.x, cell.y, cell.z) === block).map(({ cell, force }) => ({
				x: cell.x,
				y: cell.y,
				z: cell.z,
				force
			}))
		}),
		get warnings() {
			return [...waiting.values()].sort(lowestFirst);
		},
		get pieces() {
			return pieces;
		}
	};
}
// src/world/world.ts
var keyOf$1 = (cx, cz) => (cx + 32768) * 65536 + cz + 32768;
var placeOf = (key) => ({
	cx: Math.floor(key / 65536) - 32768,
	cz: key % 65536 - 32768
});
var known$1 = new Set(Object.values(BLOCK));
var inside = (x, z) => x >= -2560 && x < 2560 && z >= -2560 && z < 2560;
/**
* All the blocks. Read any block with get() and change one with set(), using whole numbers.
*
* The full world is far too big to hold in memory, so chunks are made when first asked for and can be
* forgotten again. Only changes are kept for good: the seed and the changes are the whole saved world.
*/
var World = class {
	land;
	chunks = /* @__PURE__ */ new Map();
	/** The shape of each block in a chunk, for the few chunks where anything isn't a full block: see shapes.ts. */
	shaped = /* @__PURE__ */ new Map();
	/** What's been changed: the block, and its form times 256. */
	changes = /* @__PURE__ */ new Map();
	/** Chunks changed since takeEdits() was last called. */
	edited = /* @__PURE__ */ new Set();
	tidiedAt = NaN;
	/**
	* Told about every block set() changes, including a plant that goes because its ground did: what's there now and what
	* was there before, each with its form times 256. `edited` is true if someone had already changed that block.
	*/
	onSet = null;
	constructor(land) {
		this.land = land;
	}
	/** The blocks of one chunk. Read only: use set() to change them. */
	chunk(cx, cz) {
		const key = keyOf$1(cx, cz);
		let cells = this.chunks.get(key);
		if (!cells) {
			cells = this.land.chunk(cx, cz);
			const forms = this.land.forms?.(cx, cz);
			if (forms) this.shaped.set(key, forms);
			for (const [index, block] of this.changes.get(key) ?? []) {
				cells[index] = block & 255;
				if (block > 255 || this.shaped.has(key)) this.formsIn(key)[index] = block >> 8;
			}
			this.chunks.set(key, cells);
		}
		return cells;
	}
	/** The form of every block in one chunk, in the same order, or undefined if they're all full blocks. Read only. */
	forms(cx, cz) {
		this.chunk(cx, cz);
		return this.shaped.get(keyOf$1(cx, cz));
	}
	formsIn(key) {
		let forms = this.shaped.get(key);
		if (!forms) this.shaped.set(key, forms = /* @__PURE__ */ new Uint8Array(32768));
		return forms;
	}
	/** The form of the block here: see shapes.ts. 0 for a full block, and for no block at all. */
	form = (x, y, z) => y < 0 || y >= 128 || !inside(x, z) ? 0 : this.forms(x >> 4, z >> 4)?.[blockIndex(x & 15, y, z & 15)] ?? 0;
	/** The number of the block here, from BLOCK. Anything outside the world is air. */
	get(x, y, z) {
		if (y < 0 || y >= 128 || !inside(x, z)) return BLOCK.air;
		return this.chunk(x >> 4, z >> 4)[blockIndex(x & 15, y, z & 15)];
	}
	/** Changes one block, to a full one unless `form` says otherwise. A plant goes too if the ground under it does, and leaves its water behind. Returns false, and does nothing, outside the world, between blocks or for an unknown block or form. */
	set(x, y, z, block, form = 0) {
		if (y < 0 || y >= 128 || !inside(x, z) || ![
			x,
			y,
			z
		].every(Number.isInteger) || !known$1.has(block) || !isForm(form)) return false;
		const key = keyOf$1(x >> 4, z >> 4);
		const index = blockIndex(x & 15, y, z & 15);
		const cells = this.chunk(x >> 4, z >> 4);
		const was = cells[index] | (this.shaped.get(key)?.[index] ?? 0) << 8;
		if (block === BLOCK.air && WET[cells[index]] && isPlant(cells[index])) block = BLOCK.water;
		cells[index] = block;
		if (form || this.shaped.has(key)) this.formsIn(key)[index] = form;
		let changed = this.changes.get(key);
		if (!changed) this.changes.set(key, changed = /* @__PURE__ */ new Map());
		const edited = changed.has(index);
		changed.set(index, block | form << 8);
		this.edited.add(key);
		this.onSet?.(x, y, z, block | form << 8, was, edited);
		if ((!SOLID[block] || form) && isPlant(this.get(x, y + 1, z))) this.set(x, y + 1, z, BLOCK.air);
		return true;
	}
	/**
	* Makes one block exactly this, with its form times 256, and nothing else: no plants go with it, and nobody is told.
	* It's for a shared world, where the server has already worked all of that out. With `edited` false, the block is put
	* back as the land made it, as if nobody had touched it.
	*/
	put(x, y, z, value, edited = true) {
		if (y < 0 || y >= 128 || !inside(x, z)) return;
		const key = keyOf$1(x >> 4, z >> 4);
		const index = blockIndex(x & 15, y, z & 15);
		let changed = this.changes.get(key);
		if (!changed) this.changes.set(key, changed = /* @__PURE__ */ new Map());
		if (edited) changed.set(index, value);
		else changed.delete(index);
		this.edited.add(key);
		const cells = this.chunks.get(key);
		if (!cells) return;
		cells[index] = value & 255;
		if (value > 255 || this.shaped.has(key)) this.formsIn(key)[index] = value >> 8;
	}
	/** The boxes that make up the block here, in sixteenths. None for anything that isn't solid. */
	boxes = (x, y, z) => this.isSolid(x, y, z) ? boxesAt(this, x, y, z) : [];
	/** For movement. Past the edges and below the bottom counts as solid, so nobody can leave the world. */
	isSolid = (x, y, z) => y < 0 || !inside(x, z) || SOLID[this.get(x, y, z)] === 1;
	/** True for anything fences and walls join up with. */
	joinable = (x, y, z) => this.isSolid(x, y, z) && MATERIAL[this.get(x, y, z)]?.kind !== "leaves";
	isWater = (x, y, z) => WET[this.get(x, y, z)] === 1;
	/** Forgets chunks more than `distance` chunks from this place. Changes are kept. Cheap to call often. */
	forgetFarFrom(x, z, distance) {
		const cx = Math.floor(x / 16);
		const cz = Math.floor(z / 16);
		if (keyOf$1(cx, cz) === this.tidiedAt) return;
		this.tidiedAt = keyOf$1(cx, cz);
		for (const key of this.chunks.keys()) {
			const at = placeOf(key);
			if (Math.max(Math.abs(at.cx - cx), Math.abs(at.cz - cz)) > distance) {
				this.chunks.delete(key);
				this.shaped.delete(key);
			}
		}
	}
	/** The same, for several players at once: forgets chunks that are more than `distance` chunks from all of them. */
	keepNear(places, distance) {
		for (const key of this.chunks.keys()) {
			const at = placeOf(key);
			if (places.some(({ x, z }) => Math.max(Math.abs(at.cx - Math.floor(x / 16)), Math.abs(at.cz - Math.floor(z / 16))) <= distance)) continue;
			this.chunks.delete(key);
			this.shaped.delete(key);
		}
	}
	/** Every change so far in each chunk that has changed since this was last called, ready to be saved. */
	takeEdits() {
		const edits = [...this.edited].map((key) => ({
			...placeOf(key),
			changes: this.changes.get(key)
		}));
		this.edited.clear();
		return edits;
	}
	/** True if what's here now was put here since the world was made. */
	isChanged = (x, y, z) => inside(x, z) && ((this.changes.get(keyOf$1(x >> 4, z >> 4))?.get(blockIndex(x & 15, y, z & 15)) ?? BLOCK.air) & 255) !== BLOCK.air;
	/** Everywhere this block has been placed. It looks through every change, so it's for when a world opens. */
	placed(block) {
		return [...this.changes].flatMap(([key, changes]) => {
			const { cx, cz } = placeOf(key);
			return [...changes].filter(([, one]) => (one & 255) === block).map(([index]) => ({
				x: cx * 16 + (index & 15),
				y: index >> 8,
				z: cz * 16 + (index >> 4 & 15)
			}));
		});
	}
	/** Puts back the changes to one chunk from a saved world. Do this before anything reads the chunk. */
	restore(cx, cz, changes) {
		const key = keyOf$1(cx, cz);
		this.changes.set(key, new Map(changes));
		this.chunks.delete(key);
		this.shaped.delete(key);
	}
	get chunksInMemory() {
		return this.chunks.size;
	}
};
new Set(Object.values(BLOCK));
/** Packs changes into a short string: the gap to the next block, then the block, for each in order. */
function packChunk(changes) {
	let bytes = "";
	let last = -1;
	const add = (value) => {
		for (; value > 127; value >>= 7) bytes += String.fromCharCode(value & 127 | 128);
		bytes += String.fromCharCode(value);
	};
	for (const [index, block] of [...changes].sort((a, b) => a[0] - b[0])) {
		add(index - last - 1);
		add(block);
		last = index;
	}
	return btoa(bytes);
}
/** Turns whatever someone typed into a seed. A whole number is used as it is, and the same words always give the same seed. */
function seedFrom(typed) {
	const text = typed.trim();
	if (/^-?\d{1,15}$/.test(text)) return Number(text);
	if (!text) return crypto.getRandomValues(/* @__PURE__ */ new Uint32Array(1))[0];
	let hash = 0x811c9dc5;
	for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
	return hash >>> 0;
}
// src/core/online/room.ts
/** How much further than their reach a player can touch, in blocks, because what the server knows of where they are is a moment old. */
var SLACK = 2.5;
/** How many things a player can do in a second, and how many at once after a pause. A ready-made building counts as several. */
var [OFTEN, BURST, WHOLE] = [
	60,
	120,
	15
];
/**
* How far someone can go in a second, and how far at once after a pause, in blocks along the ground. It's far more than
* running, falling or being blown about needs. Making new land is the slowest thing the server does, so nobody can make it
* do that all over the map at once.
*/
var [FAST, LEAP] = [30, 120];
/** How many hits on tough blocks can arrive at once, if a slow connection has held them up. */
var BLOWS = 8;
/** Land more than this many chunks from everyone is forgotten, and how often to look, in seconds. It's made again if it's needed. */
var [NEAR, TIDY] = [6, 15];
var keyOf = ({ x, y, z }) => `${x},${y},${z}`;
var cellOf = ([x, y, z]) => ({
	x,
	y,
	z
});
var valueOf = ({ block, form }) => block | (form ?? 0) << 8;
/** Every value players can put down themselves. */
var PLACED = new Map(PLACEABLE.map((name, slot) => [BLOCK[name], {
	name,
	shapes: new Set(shapesFor(slot).map((shape) => SHAPE[shape]))
}]));
function createRoom({ land, seed, time = 0 }, t) {
	const world = new World(land);
	const collapses = createCollapses(world, t);
	const tnt = createTnt(world, collapses, t, () => false, seed);
	const people = /* @__PURE__ */ new Map();
	/** Changed chunks, packed for the next person to join. */
	const packed = /* @__PURE__ */ new Map();
	let count = 0;
	let steps = 0;
	let untidy = TIDY;
	let set = [];
	let warned = [];
	let fell = [];
	let landed = [];
	let broken = [];
	let blasts = [];
	let deeds = [];
	let came = [];
	let went = [];
	/** What everyone has been told about so far: blocks about to fall, damage, and whether any TNT is lit. */
	let doomed = /* @__PURE__ */ new Set();
	let damage = /* @__PURE__ */ new Map();
	let burning = false;
	const numbers = /* @__PURE__ */ new WeakMap();
	let fuses = 0;
	const numberOf = (fuse) => {
		let n = numbers.get(fuse);
		if (!n) numbers.set(fuse, n = ++fuses);
		return n;
	};
	world.onSet = (x, y, z, now) => {
		set.push(x, y, z, now);
	};
	const bodyOf = ({ pose: [x, y, z, , , how] }) => ({
		...createPlayer({
			x,
			y,
			z
		}),
		crouched: (how & CROUCHED) > 0,
		low: how & CROUCHED ? 1 : 0
	});
	const standing = (person) => {
		const body = bodyOf(person);
		return {
			x: body.x,
			y: body.y,
			z: body.z,
			wide: t.playerWidth,
			tall: tallOf(body, t)
		};
	};
	const farFrom = (person, { x, y, z }) => {
		const body = bodyOf(person);
		return Math.hypot(x + .5 - body.x, y + .5 - body.y - eyeOf(body, t), z + .5 - body.z);
	};
	const valueAt = ({ x, y, z }) => world.get(x, y, z) | world.form(x, y, z) << 8;
	const isSomething = (value) => value !== BLOCK.air && value !== BLOCK.water;
	const deed = (who, did, { x, y, z }, value = 0, done = 1) => deeds.push([
		who,
		did,
		x,
		y,
		z,
		value,
		short(done)
	]);
	/** Does one thing a player asked for, or nothing if the rules don't allow it. Their own game puts it right once it hears what really happened. */
	function act(person, act) {
		if (person.pose[5] & DOWN) return;
		if (act.do === "snuff") {
			const fuse = tnt.fuses.find((one) => numberOf(one) === act.fuse);
			if (fuse && farFrom(person, fuse) <= t.reach + SLACK) tnt.snuff(fuse);
			return;
		}
		if (!isSpot(act.at)) return;
		const cell = cellOf(act.at);
		if (act.do === "ready") {
			const kind = READY.find((one) => one === act.kind);
			const biome = BIOME_NAMES.find((one) => one === act.biome);
			if (!kind || !biome || ![
				0,
				1,
				2,
				3
			].includes(act.way) || farFrom(person, cell) > t.readyReach * 1.5) return;
			const spot = {
				...cell,
				kind,
				biome,
				way: act.way,
				joined: false,
				why: null
			};
			if (stillWrong(world, spot, standing(person), [...people.values()].filter((one) => one !== person).map(standing), () => false, t)) return;
			collapses.changed(putDown(world, spot));
			deed(person.who, "ready", cell);
			return;
		}
		if (farFrom(person, cell) > t.reach + SLACK) return;
		const here = valueAt(cell);
		switch (act.do) {
			case "hit":
			case "break": {
				if (here !== act.was || !isSomething(here) || !canBreak(cell)) return;
				const key = keyOf(cell);
				const old = person.hits.get(key);
				const hits = (old?.value === here ? old.hits : 0) + 1;
				const hurt = collapses.toughnessAt(cell.x, cell.y, cell.z) ? 1 - collapses.leftAt(cell.x, cell.y, cell.z) / collapses.toughnessAt(cell.x, cell.y, cell.z) : 0;
				const needs = hitsFor(here & 255, here >> 8);
				if (needs > 1) {
					if (person.blows < 1) return;
					person.blows--;
				}
				const done = needs === 1e400 ? 0 : Math.min(1, hits / needs + hurt);
				if (act.do === "hit" || done < .998) {
					if (person.hits.size > 500) person.hits.clear();
					person.hits.set(key, {
						value: here,
						hits
					});
					deed(person.who, "hit", cell, here, done);
					return;
				}
				person.hits.delete(key);
				world.set(cell.x, cell.y, cell.z, BLOCK.air);
				collapses.changed([cell]);
				deed(person.who, "break", cell, here);
				return;
			}
			case "take":
				if (here !== act.was || !canBreak(cell) || !isPlaced({ world }, cell)) return;
				world.set(cell.x, cell.y, cell.z, BLOCK.air);
				collapses.changed([cell]);
				deed(person.who, "take", cell, here);
				return;
			case "place": {
				if (!isValue(act.now)) return;
				const [block, form] = [act.now & 255, act.now >> 8];
				const kind = PLACED.get(block);
				if (!kind?.shapes.has(shapeOf(form))) return;
				if (SOLID[here & 255] && !((here & 255) === block && shapeOf(here >> 8) === SHAPE.slab && form === 0)) return;
				if (kind.name === "ballista" && !standsBallista(world, cell)) return;
				for (const other of people.values()) if (other !== person && !(other.pose[5] & DOWN) && touchesPlayer(cell, bodyOf(other), t, boxesAt(world, cell.x, cell.y, cell.z, form))) return;
				if (!world.set(cell.x, cell.y, cell.z, block, form)) return;
				collapses.changed([cell]);
				deed(person.who, "place", cell, act.now);
				return;
			}
			case "mend": {
				if (!isPlaced({ world }, cell)) return;
				const left = collapses.mend(cell, t.hammerMends);
				if (left !== null) deed(person.who, "mend", cell, here, left);
				return;
			}
			case "light": tnt.light(cell);
		}
	}
	const flat = (list, more) => list.flatMap((one) => [
		one.x,
		one.y,
		one.z,
		...more(one)
	]);
	const fuseRows = () => tnt.fuses.flatMap((fuse) => [
		numberOf(fuse),
		short(fuse.x),
		short(fuse.y),
		short(fuse.z),
		short(fuse.left),
		short(fuse.lit)
	]);
	/** Tells everyone what's new. */
	function tell() {
		const news = { time: short(time) };
		if (set.length) news.set = set;
		if (warned.length || doomed.size) {
			const now = new Map(collapses.warnings.map((one) => [keyOf(one), one.left]));
			const falling = new Set(fell.map(keyOf));
			const calmed = [...doomed, ...warned.map(keyOf)].filter((key) => !now.has(key) && !falling.has(key));
			if (warned.length) news.warned = flat(warned, (one) => [valueOf(one), short(now.get(keyOf(one)) ?? 0)]);
			if (calmed.length) news.calmed = calmed.flatMap((key) => key.split(",").map(Number));
			doomed = new Set(now.keys());
		}
		if (fell.length) news.fell = flat(fell, (one) => [valueOf(one)]);
		if (landed.length) news.landed = flat(landed, (one) => [
			valueOf(one),
			short(one.force),
			one.from
		]);
		if (broken.length) news.broken = flat(broken, (one) => [valueOf(one)]);
		if (blasts.length) news.blasts = blasts.map(({ at, gone }) => ({
			at: [
				at.x,
				at.y,
				at.z
			],
			gone: flat(gone, ({ block }) => [block])
		}));
		const now = new Map(collapses.damaged().map((one) => [keyOf(one), Math.ceil(one.hurt * 1e3) / 1e3]));
		const hurt = [];
		for (const [key, share] of now) if (damage.get(key) !== share) hurt.push(...key.split(",").map(Number), share);
		for (const key of damage.keys()) if (!now.has(key)) hurt.push(...key.split(",").map(Number), 0);
		damage = now;
		if (hurt.length) news.hurt = hurt;
		if (tnt.fuses.length || burning) news.fuses = fuseRows();
		burning = tnt.fuses.length > 0;
		const moved = [...people.values()].filter((one) => one.moved);
		if (moved.length) news.poses = moved.map(({ who, pose }) => [who, ...pose]);
		for (const one of moved) one.moved = false;
		if (came.length) news.came = came.map(({ who, name }) => [who, name]);
		if (went.length) news.went = went;
		if (deeds.length) news.deeds = deeds;
		[set, warned, fell, landed, broken, blasts, deeds, came, went] = [
			[],
			[],
			[],
			[],
			[],
			[],
			[],
			[],
			[]
		];
		const text = JSON.stringify(news).slice(1);
		for (const person of people.values()) person.send(`{"ack":${person.ack},${text}`);
	}
	function welcome(who) {
		for (const { cx, cz, changes } of world.takeEdits()) packed.set(`${cx},${cz}`, packChunk(changes));
		return {
			welcome: who,
			seed,
			time: short(time),
			chunks: Object.fromEntries(packed),
			warned: flat(collapses.warnings, (one) => [
				valueOf(one),
				short(one.left),
				one.warning
			]),
			pieces: flat(collapses.pieces, (one) => [
				valueOf(one),
				short(one.speed),
				one.from
			]),
			hurt: [...damage].flatMap(([key, share]) => [...key.split(",").map(Number), share]),
			fuses: fuseRows(),
			people: [...people.values()].map(({ who, name, pose }) => ({
				who,
				name,
				pose
			}))
		};
	}
	return {
		world,
		get names() {
			return [...people.values()].map(({ name }) => name);
		},
		join(name, send) {
			if (people.size >= 8) return null;
			tell();
			const who = ++count;
			const home = land.start();
			const person = {
				who,
				name,
				send,
				pose: [
					home.x,
					home.y,
					home.z,
					0,
					0,
					0
				],
				moved: true,
				ack: 0,
				spare: BURST,
				leap: LEAP,
				blows: BLOWS,
				hits: /* @__PURE__ */ new Map(),
				hear(said) {
					if (!people.has(who)) return;
					if (isPose(said.me)) {
						const [x, , z] = said.me;
						const far = Math.hypot(x - person.pose[0], z - person.pose[2]);
						const back = Math.hypot(x - home.x, z - home.z) < 2;
						if (back || far <= person.leap) {
							if (!back) person.leap -= far;
							person.pose = [...said.me];
							person.moved = true;
						}
					}
					if (!Array.isArray(said.acts)) return;
					for (const one of said.acts) {
						if (!one || typeof one !== "object" || !Number.isSafeInteger(one.n) || one.n <= person.ack) continue;
						person.ack = one.n;
						const costs = one.do === "ready" ? WHOLE : 1;
						if (person.spare < costs) continue;
						person.spare -= costs;
						act(person, one);
					}
				},
				leave() {
					if (!people.delete(who)) return;
					came = came.filter((one) => one !== person);
					went.push(who);
				}
			};
			send(JSON.stringify(welcome(who)));
			people.set(who, person);
			came.push(person);
			return person;
		},
		step(dt) {
			if (!people.size) return;
			time += dt;
			steps++;
			for (const person of people.values()) {
				person.spare = Math.min(BURST, person.spare + OFTEN * dt);
				person.leap = Math.min(LEAP, person.leap + FAST * dt);
				person.blows = Math.min(BLOWS, person.blows + dt / t.digRepeat);
			}
			const happened = collapses.step(dt);
			warned.push(...happened.warned);
			fell.push(...happened.fell);
			landed.push(...happened.landed);
			broken.push(...happened.broken);
			blasts.push(...tnt.step(dt));
			tnt.loosened();
			if (steps % 3 === 0) tell();
			if ((untidy -= dt) > 0) return;
			untidy = TIDY;
			world.keepNear([...people.values()].map(({ pose: [x, , z] }) => ({
				x,
				z
			})), NEAR);
		}
	};
}
// src/core/online/host.ts
var NEWER = "This world is on a different version of the game. Reload the page, and if that changes nothing, its server needs an update.";
/** The most the world catches up at once if the computer is busy, in steps. After that it just runs late. */
var CATCH_UP = 30;
/** `seed` picks the land. Without one, the first player's choice does. `log` is told who comes and goes. */
function createHost(t, seed, log = () => {}) {
	let room = null;
	let timer = null;
	const open = (wanted) => {
		return createRoom({
			land: wildLand(wanted),
			seed: wanted
		}, t);
	};
	if (seed !== null) room = open(seed);
	const pause = () => {
		if (timer !== null) clearInterval(timer);
		timer = null;
	};
	function run() {
		if (timer !== null) return;
		let last = performance.now();
		let owed = 0;
		timer = setInterval(() => {
			const now = performance.now();
			owed = Math.min(owed + (now - last) / 1e3 / STEP, CATCH_UP);
			last = now;
			for (; owed >= 1; owed--) room.step(STEP);
		}, STEP * 3 * 1e3);
	}
	return {
		get names() {
			return room?.names ?? [];
		},
		visit(say, close) {
			let member = null;
			let over = false;
			const refuse = (no) => {
				over = true;
				say(JSON.stringify({ no }));
				close();
			};
			return {
				heard(text) {
					if (over) return;
					let said = null;
					try {
						if (text.length <= 16384) said = JSON.parse(text);
					} catch {}
					if (!said || typeof said !== "object") {
						this.gone();
						close();
						return;
					}
					if (member) {
						try {
							member.hear(said);
						} catch (error) {
							log(`Dropped a player: ${String(error)}`);
							this.gone();
							close();
						}
						return;
					}
					const hello = said;
					if (hello.hello !== 1 || hello.land !== 4) {
						refuse(NEWER);
						return;
					}
					room ??= open(Number.isSafeInteger(hello.seed) ? hello.seed : 1);
					const name = nameFrom(hello.name, `Player ${room.names.length + 1}`);
					member = room.join(name, say);
					if (!member) {
						refuse("This world is full.");
						return;
					}
					log(`${name} came in. ${room.names.length} playing.`);
					run();
				},
				gone() {
					if (over) return;
					over = true;
					if (!member) return;
					member.leave();
					log(`Someone left. ${room.names.length} playing.`);
					if (!room.names.length) pause();
				}
			};
		},
		stop: pause
	};
}
var tuning_default = {
	walkSpeed: 4.5,
	sprintSpeed: 6.8,
	crouchSpeed: 2,
	crouchHeight: 1.4,
	crouchEye: 1.2,
	groundGrip: 14,
	airGrip: 3,
	jumpHeight: 1.35,
	lateJump: .1,
	stepUp: .55,
	stepSmooth: 14,
	earlyJump: .12,
	gravity: 26,
	maxFallSpeed: 50,
	swimSpeed: 3.2,
	swimRise: 3.6,
	sinkSpeed: 1.4,
	waterGrip: 5,
	climbOut: 1.9,
	collapseWarning: .6,
	collapseShake: 1,
	tntFuse: 3,
	tntCatches: [.5, 1],
	blastRadius: 4,
	blastBreaks: 6,
	blastMost: 25,
	blastFades: 1.25,
	blastDigs: 3,
	blastDigsRock: 2.1,
	blastRagged: .34,
	blastPush: 11,
	blastHurt: 16,
	fallFrom: 5,
	fallHurt: 2,
	health: 20,
	healAfter: 6,
	healSpeed: 1,
	downFor: 4,
	safeFor: 2,
	air: 15,
	airBack: 2,
	drownEvery: 1,
	drownHurts: 2,
	swordHurt: 7,
	swordReach: 3.2,
	swordRepeat: .5,
	axeHurt: 11,
	axeReach: 3.2,
	axeRepeat: .8,
	maulHurt: 14,
	maulReach: 3.2,
	maulRepeat: 1.2,
	maulPush: 9,
	maulLift: 5,
	maulBreaks: 4.5,
	spearHurt: 8,
	spearReach: 4.6,
	spearRepeat: .85,
	spearSlides: .14,
	rightWeapon: 1.5,
	wrongWeapon: .75,
	ballistaSees: 32,
	ballistaTurns: 1.2,
	ballistaWaits: 6,
	ballistaLoads: 1.8,
	ballistaHurt: 10,
	ballistaAimed: 20,
	ballistaSpeed: 50,
	ballistaDrop: 5,
	hitPause: .07,
	bowDraw: .8,
	arrowHurt: 10,
	arrowSpeed: 42,
	arrowDrop: 14,
	arrowStays: 20,
	playerWidth: .6,
	playerHeight: 1.8,
	eyeHeight: 1.62,
	reach: 5,
	buildRepeat: .22,
	digRepeat: .35,
	putBack: .35,
	hammerRepeat: .45,
	hammerMends: .25,
	readyReach: 40,
	readyRepeat: .5,
	readyRests: .06,
	readyDigs: 3,
	readyFills: 5,
	cracksHeal: 4,
	heartGround: 3,
	heartRoom: 32,
	heartNudge: 4,
	packUpTime: 2.5,
	heartAgain: .35,
	heartHealth: 200,
	heartHeals: 4,
	raiderHealth: 20,
	raiderSpeed: 3.2,
	raiderClimb: .9,
	raiderSwing: .5,
	raiderRest: .6,
	raiderWary: .4,
	raiderReach: 1.9,
	raiderSees: 8,
	raiderHurts: 2,
	raiderGang: 2,
	raiderBreaks: .75,
	raiderHitsHeart: 2,
	raidWarning: 60,
	raidWaves: [
		4,
		5,
		6
	],
	raidBetween: 15,
	raidStragglers: 1,
	raidPatience: 90,
	sapperEvery: 5,
	sapperTnt: 3,
	sapperPlants: 1.2,
	sapperLooks: 10,
	sapperClear: 7,
	sapperBrings: 6,
	nudgeAfter: 15,
	nudgeEvery: 14,
	mouseSensitivity: .0022,
	viewDistance: 12,
	cloudSpeed: 1.5,
	wind: 1,
	stormEvery: 16,
	stormMinutes: 3,
	stormChance: .46,
	dayMinutes: 15,
	nightMinutes: 5
};
// server/socket.mjs
var MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
var [MORE, TEXT, CLOSE, PING, PONG] = [
	0,
	1,
	8,
	9,
	10
];
/** How often to check that someone is still there, in milliseconds. */
var CHECK = 2e4;
/** Someone this many bytes behind isn't keeping up, and would fill the computer's memory. */
var BEHIND = 8e6;
/** The most pieces one message can come in. Browsers hardly ever use more than one. */
var PIECES = 64;
/** How long someone gets to hang up at their end, in milliseconds. Some never do. */
var PATIENCE = 2e3;
/** Says one last thing and hangs up, whether or not the other end does. */
function hangUp(socket, last) {
	socket.end(last);
	setTimeout(() => socket.destroy(), PATIENCE).unref();
}
/** One message, or part of one, ready to send. Servers never scramble theirs. */
function frame(kind, body = Buffer.alloc(0)) {
	const long = body.length > 65535 ? 8 : body.length > 125 ? 2 : 0;
	const head = Buffer.alloc(2 + long);
	head[0] = 128 | kind;
	head[1] = long === 8 ? 127 : long === 2 ? 126 : body.length;
	if (long === 2) head.writeUInt16BE(body.length, 2);
	if (long === 8) head.writeBigUInt64BE(BigInt(body.length), 2);
	return Buffer.concat([head, body]);
}
/**
* Takes over a connection from Node's `upgrade` event. Returns null, and hangs up, if it isn't a WebSocket. `longest` is
* the most letters a message can have. Anything that breaks the rules ends the connection.
*/
function accept(request, socket, first, { longest, onText, onEnd }) {
	const key = request.headers["sec-websocket-key"];
	if (request.method !== "GET" || !/^websocket$/i.test(request.headers.upgrade ?? "") || request.headers["sec-websocket-version"] !== "13" || !/^[A-Za-z0-9+/]{22}==$/.test(key ?? "")) {
		hangUp(socket, "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
		return null;
	}
	socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(key + MAGIC).digest("base64")}\r\n\r\n`);
	socket.setNoDelay(true);
	socket.setTimeout(0);
	let over = false;
	let heard = true;
	/** What has arrived and hasn't been read yet, and the parts so far of a message sent in several. */
	let waiting = Buffer.alloc(0);
	let parts = null;
	let size = 0;
	const end = (code) => {
		if (over) return;
		over = true;
		clearInterval(timer);
		if (code && socket.writable) {
			const body = Buffer.alloc(2);
			body.writeUInt16BE(code);
			hangUp(socket, frame(CLOSE, body));
		} else socket.destroy();
		onEnd();
	};
	/** Everything goes out through here, so nobody can make the server hold on to more than this. */
	const write = (bytes) => {
		if (over) return;
		if (socket.writableLength > BEHIND) {
			end();
			return;
		}
		socket.write(bytes);
	};
	const timer = setInterval(() => {
		if (!heard) {
			end();
			return;
		}
		heard = false;
		write(frame(PING));
	}, CHECK);
	timer.unref();
	/** Reads one frame off the front of what's waiting. Returns false if it hasn't all arrived. */
	function read() {
		if (waiting.length < 2) return false;
		const [last, kind, scrambled] = [
			(waiting[0] & 128) > 0,
			waiting[0] & 15,
			(waiting[1] & 128) > 0
		];
		let [length, at] = [waiting[1] & 127, 2];
		if (!scrambled || waiting[0] & 112 || kind >= CLOSE && (!last || length > 125)) {
			end(1002);
			return false;
		}
		if (length === 126) {
			if (waiting.length < 4) return false;
			length = waiting.readUInt16BE(2);
			at = 4;
		} else if (length === 127) {
			if (waiting.length < 10) return false;
			length = Number(waiting.readBigUInt64BE(2));
			at = 10;
		}
		if (length + size > longest * 4) {
			end(1009);
			return false;
		}
		if (waiting.length < at + 4 + length) return false;
		const mask = waiting.subarray(at, at + 4);
		const body = Buffer.from(waiting.subarray(at + 4, at + 4 + length));
		for (let i = 0; i < length; i++) body[i] ^= mask[i & 3];
		waiting = waiting.subarray(at + 4 + length);
		if (kind === CLOSE) end(1e3);
		else if (kind === PING) write(frame(PONG, body));
		else if (kind === TEXT || kind === MORE) {
			if (kind === TEXT === (parts !== null)) {
				end(1002);
				return false;
			}
			(parts ??= []).push(body);
			size += length;
			if (parts.length > PIECES) {
				end(1009);
				return false;
			}
			if (last) {
				const text = Buffer.concat(parts).toString("utf8");
				[parts, size] = [null, 0];
				onText(text);
			}
		} else if (kind !== PONG) end(1003);
		return !over;
	}
	const take = (data) => {
		if (over) return;
		heard = true;
		waiting = waiting.length ? Buffer.concat([waiting, data]) : data;
		while (read());
	};
	socket.on("data", take);
	socket.on("error", () => end());
	socket.on("close", () => end());
	socket.on("end", () => end());
	if (first.length) queueMicrotask(() => take(first));
	return {
		send: (text) => write(frame(TEXT, Buffer.from(text))),
		close: () => end(1e3)
	};
}
// server/start.mjs
var KINDS = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript",
	".css": "text/css",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".mp4": "video/mp4",
	".wasm": "application/wasm"
};
/** Connections at once, counting any that haven't said who they are yet. */
var MOST = 32;
/** How long someone has to say who they are, in milliseconds. */
var HELLO = 1e4;
/** Starts one. `game` is the folder with the built game. Resolves once it's listening. */
async function start({ port = 8787, address = "127.0.0.1", seed = 1, pages = [], game = null, log = console.log } = {}) {
	const host = createHost(tuning_default, seed, log);
	const open = /* @__PURE__ */ new Set();
	/** Every connection, whatever it's for. */
	const sockets = /* @__PURE__ */ new Set();
	const server = createServer(async (request, response) => {
		const answer = (code, words) => {
			response.writeHead(code, { "content-type": "text/plain; charset=utf-8" }).end(words);
		};
		try {
			if (request.method !== "GET" && request.method !== "HEAD") {
				answer(405, "No");
				return;
			}
			const path = decodeURIComponent(new URL(request.url, "http://here").pathname);
			if (path === "/status") {
				answer(200, `Keepfall is running. ${host.names.length} playing.`);
				return;
			}
			const file = game && join(game, normalize(path.endsWith("/") ? `${path}index.html` : path));
			if (!file || /\0|~|[\\/]\./.test(path) || !file.startsWith(game + sep) || !(await stat(file).catch(() => null))?.isFile()) {
				answer(404, "Nothing here");
				return;
			}
			response.writeHead(200, {
				"content-type": KINDS[extname(file)] ?? "application/octet-stream",
				"cache-control": path.includes("/assets/") ? "max-age=31536000, immutable" : "no-cache"
			});
			if (request.method === "HEAD") {
				response.end();
				return;
			}
			pipeline(createReadStream(file), response, () => {});
		} catch {
			answer(400, "No");
		}
	});
	server.on("connection", (socket) => {
		sockets.add(socket);
		socket.once("close", () => sockets.delete(socket));
	});
	server.on("upgrade", (request, socket, first) => {
		socket.on("error", () => {});
		const from = request.headers.origin;
		const own = from && URL.canParse(from) && new URL(from).host === request.headers.host;
		if (from && !own && !pages.includes(from) || open.size >= MOST) {
			hangUp(socket, "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
			return;
		}
		let visitor = null;
		const line = accept(request, socket, first, {
			longest: LONGEST,
			onText: (text) => {
				clearTimeout(shy);
				visitor?.heard(text);
			},
			onEnd: () => {
				clearTimeout(shy);
				open.delete(line);
				visitor?.gone();
			}
		});
		const shy = setTimeout(() => line?.close(), HELLO);
		if (!line) {
			clearTimeout(shy);
			return;
		}
		open.add(line);
		visitor = host.visit(line.send, line.close);
	});
	await new Promise((done, fail) => {
		server.once("error", fail);
		server.listen(port, address, done);
	});
	return {
		port: server.address().port,
		names: () => host.names,
		async stop() {
			for (const line of open) line.close();
			host.stop();
			const closed = new Promise((done) => server.close(done));
			await Promise.race([closed, new Promise((done) => setTimeout(done, 500))]);
			for (const socket of sockets) socket.destroy();
			await closed;
		}
	};
}
/** How often to look for a newer build, in milliseconds. */
var LOOK = 6e5;
/** Resolves once `latest` says something other than `build`, and nobody is playing. If it can't be reached, it just looks again later. */
async function outOfDate(build, latest, playing, every = LOOK) {
	for (;;) {
		await new Promise((done) => setTimeout(done, every));
		try {
			const answer = await fetch(latest, {
				cache: "no-store",
				signal: AbortSignal.timeout(2e4)
			});
			const newest = answer.ok ? (await answer.text()).trim() : "";
			if (/^[0-9a-f]{7,40}$/.test(newest) && newest !== build && playing() === 0) return newest;
		} catch {}
	}
}
/** Starts one from the settings in the environment, until it's told to stop. */
async function run(env, game, build) {
	const { port, names, stop } = await start({
		port: Number(env.PORT || 8787),
		address: env.HOST || "127.0.0.1",
		seed: seedFrom(env.SEED || "1"),
		pages: (env.PAGES ?? "").split(",").map((page) => page.trim()).filter(Boolean),
		game
	});
	console.log(`Keepfall is listening on port ${port}. Build ${build}.`);
	for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void stop().then(() => process.exit(0)));
	if (!env.LATEST) return;
	console.log(`Stopping for build ${await outOfDate(build, env.LATEST, () => names().length)}.`);
	await stop();
	process.exit(0);
}
// server/main.mjs
await run(process.env, fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, ""), "aed0295a1017095e2566c315a64d65b01899d976");
export {};
