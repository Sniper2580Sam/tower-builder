import { BLOCK, type BlockName } from '../blocks';
import { formOf, SHAPE, type ShapeName } from '../shapes';
import type { Kind, Shape } from './grid';

// Turns the kit's plans into the game's own blocks. The kit has over 200 materials and 50 shapes, and the game has fewer, so
// some share. Things the game can't do yet, such as doors, beds and torches, become scenery that only looks the part: each
// gets swapped for the real thing when its item in TASKS.md is built.

/** One block as the game stores it. */
export interface Stored { block: number; form: number }

/** Materials with another name in the game, or that share one. Anything else keeps its name. */
const MATERIALS: Record<string, BlockName> = {
  oakPlank: 'wood', pinePlank: 'pineWood', olivePlank: 'oliveWood', sprucePlank: 'spruceWood', acaciaPlank: 'acaciaWood', hardwoodPlank: 'hardwood',
  limeRock: 'limestone', graniteRock: 'rock', paleRock: 'paleStone', basaltRock: 'basalt', redRock: 'redStone', sandRock: 'sandstone', ochreRock: 'ochre', mossRock: 'mossStone',
  iceBlock: 'ice', snowTop: 'snowCover', ironStuds: 'iron', window: 'glass', windowDark: 'glass',
  red: 'redCloth', blue: 'blueCloth', green: 'greenCloth', gold: 'goldCloth', black: 'blackCloth', cream: 'creamCloth', rugRed: 'redCloth', rope: 'hide',
  target: 'hay', arrowTarget: 'hay', cabbage: 'crop', flame: 'lantern', glow: 'lantern', books: 'crate', map: 'hide',
};
const nameOf = (material: string): BlockName => {
  // Two materials in one block, such as plaster and timber: the first is the wall.
  let name = material.split('+')[0]!;
  if (MATERIALS[name]) return MATERIALS[name]!;
  const banner = /^banner(Red|Blue|Green|Gold|Black)/.exec(name);
  if (banner) return `${banner[1]!.toLowerCase()}Cloth` as BlockName;
  name = name.replace(/Old$/, '').replace(/Rings$/, 'Log').replace(/Board$/, 'PlankDark').replace(/(BrickMoss|BrickCracked|DarkSmooth|Dark)$/, (end) => (end === 'DarkSmooth' ? 'Smooth' : 'Brick')).replace(/Carved$/, 'Smooth');
  // "oakPlankDark" ends in Dark too.
  if (/PlankBrick$/.test(name)) name = name.replace(/Brick$/, 'Dark');
  name = MATERIALS[name] ?? name;
  // Only three kinds of stone come with moss on.
  if (!(name in BLOCK)) name = name.replace(/Moss$/, '');
  if (!(name in BLOCK)) throw new Error(`The game has no block for ${material}`);
  return name as BlockName;
};

const SHAPES: Record<Shape, ShapeName | null> = {
  cube: 'full', path: 'full', stake: 'full', slab: 'slab', slabTop: 'slab', stairs: 'stairs', stairsTop: 'stairs', lying: 'lying', layer: 'layer', rug: 'layer',
  fence: 'fence', wall: 'wall', pane: 'pane', post: 'post', tip: 'tip', pyramid: 'tip', pole: 'pole', finial: 'pole', rod: 'rod', beam: 'beam', brace: 'bracket',
  // Doors stand open until they can be opened.
  panel: 'panel', door: 'panel', cloth: 'panel', ladder: 'ladder', flag: 'sheet', sail: 'sheet', plant: 'full',
  half: 'half', shutter: 'half', braceLeft: 'braceLeft', braceRight: 'braceRight', cross: 'cross', stud: 'stud',
  lamp: 'lantern', hanging: 'lantern', torch: 'lantern', candle: 'lantern', branch: 'lantern', sconce: 'lantern',
  table: 'table', desk: 'table', chair: 'seat', throne: 'seat', bench: 'seat', stool: 'seat', shelf: 'shelf', arms: 'shelf', bedHead: 'bed', bedFoot: 'bed',
  chest: 'chest', small: 'chest', keg: 'chest', armour: 'chest', pot: 'chest', cauldron: 'chest', box: 'chest',
  // Too small to matter.
  sill: null,
};
const LIGHTS = new Set<ShapeName>(['lantern']);
/** These face across their way in the game. */
const ACROSS = new Set<Shape>(['flag', 'door']);
const UPSIDE_DOWN = new Set<Shape>(['slabTop', 'stairsTop', 'hanging']);
/** Whole blocks of these are only ever used as a shape in the kit, so they'd look odd as one. */
const THIN = new Set<BlockName>(['lantern']);

const known = new Map<string, Stored | null>();
/** What the game stores for one block of a plan, turned by `turned` quarter turns, or null to leave it out. */
export function stored(kind: Kind, turned = 0): Stored | null {
  const key = `${kind.block}/${kind.shape}/${(kind.way + turned) & 3}${kind.braced ? 'b' : ''}`;
  let found = known.get(key);
  if (found === undefined) known.set(key, (found = convert(kind, (kind.way + turned) & 3)));
  return found;
}
function convert({ block: material, shape, braced }: Kind, way: number): Stored | null {
  const into = SHAPES[shape];
  if (into === null) return null;
  let name = LIGHTS.has(into) ? 'lantern' : nameOf(material);
  if (braced && name !== 'iron') name = /Rough|Brick|Smooth|Small/.test(name) ? 'strappedStone' : 'strappedTimber';
  // Logs hold together in one piece, so a long thin spar stays up as long as one end is fixed.
  if ((into === 'rod' || into === 'pole') && name.endsWith('Timber')) name = name.replace('Timber', 'Log') as BlockName;
  const thin = THIN.has(name) && into === 'full';
  const form = thin ? formOf(SHAPE.lantern) : formOf(SHAPE[into], ACROSS.has(shape) ? (way + 1) & 3 : way, UPSIDE_DOWN.has(shape));
  return { block: BLOCK[name], form: into === 'full' && !thin ? 0 : form };
}
