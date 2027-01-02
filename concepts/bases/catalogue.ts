import { Build } from '../../src/world/kit/grid';
import { curtain, gatehouse, greatHall, house, keep, squareTower, towerHouse } from '../../src/world/kit/buildings';
import { roundTower } from '../../src/world/kit/parts';
import type { Style } from '../../src/world/kit/style';
import * as yard from '../../src/world/kit/yard';

const from = (make: (b: Build) => void) => { const b = new Build(); make(b); return b; };
export const PIECES: Record<string, (s: Style) => Build> = {
  cottage: (s) => house(s, { a: 4, c: 4, chimneys: [[-3, -3]], boxes: true }),
  house: (s) => house(s, { a: 4, c: 6, chimneys: [[2, -5]], dormers: [0], pitch: 1.5 }),
  barracks: (s) => house(s, { a: 10, c: 4, ridge: 'x', floors: 1, dormers: [-6, 6], pitch: 1.5, chimneys: [[-1, -2]], use: ['barracks', 'barracks'] }),
  tavern: (s) => house(s, { a: 8, c: 4, ridge: 'x', dormers: [-4, 4], pitch: 1.5, chimneys: [[-1, -2]], boxes: true, use: ['tavern', 'bedroom'] }),
  storehouse: (s) => house(s, { a: 4, c: 8, pitch: 1.5, use: ['store', 'store'] }), towerHouse: (s) => towerHouse(s),
  tower: (s) => from((b) => { roundTower(b, [0, 0, 0], 4.3, 20, s, { top: 'cone', banner: 0 }); }),
  openTower: (s) => from((b) => { roundTower(b, [0, 0, 0], 4.3, 16, s, { top: 'open', banner: 0 }); }),
  squareTower: (s) => from((b) => squareTower(b, 0, 0, 3, 14, s)),
  wall: (s) => from((b) => curtain(b, [-12, 0], [12, 0], 0, 9, 0, s, { hoarding: s.tier === 2 })),
  gatehouse, keep, greatHall: (s) => greatHall(s),
  tent: (s) => yard.tent(s), grandTent: (s) => yard.tent(s, { a: 4, c: 5, grand: true }), campfire: (s) => yard.campfire(s), watchtower: (s) => yard.watchtower(s), logGate: yard.logGate,
  forge: yard.forge, stable: (s) => yard.stable(s), windmill: yard.windmill, bellTower: yard.bellTower, ballista: yard.ballista, well: yard.well,
  stall: (s) => yard.stall(s, ['cabbage', 'hay', 'gold']), noticeBoard: yard.noticeBoard, cart: yard.cart, cage: yard.cage, field: (s) => yard.field(s),
};
/** What to call each one. */
export const pieceNames: Record<string, string> = {
  tent: 'Tent', grandTent: "Chief's tent", campfire: 'Campfire', watchtower: 'Watchtower', logGate: 'Log gate', cottage: 'Cottage', house: 'House', tavern: 'Tavern', barracks: 'Barracks', storehouse: 'Storehouse', forge: 'Forge',
  stable: 'Stable', windmill: 'Windmill', bellTower: 'Bell tower', wall: 'Wall', tower: 'Round tower', openTower: 'Open tower', squareTower: 'Square tower', gatehouse: 'Gatehouse', towerHouse: 'Tower house', greatHall: 'Great hall', keep: 'Keep',
  ballista: 'Ballista', well: 'Well', stall: 'Market stall', noticeBoard: 'Notice board', cart: 'Cart', cage: 'Cage', field: 'Field',
};
