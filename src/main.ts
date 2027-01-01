import { createInput } from './core/input';
import { startLoop } from './core/loop';
import firstRoom from './data/levels/first-room.json';
import tuning from './data/tuning.json';
import { movePlayer, type Player } from './players/player';
import { draw } from './render/draw';
import type { Level } from './world/level';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('No #game canvas');

const level: Level = firstRoom;
const input = createInput(canvas, tuning.touchDeadZone);
const colours = ['#ffb347', '#5cc8ff'];

let players: Player[] = level.spawns.slice(0, 2).map((spawn, i) => ({
  ...spawn, size: tuning.playerSize, colour: colours[i] ?? '#fff',
}));

startLoop(
  (dt) => {
    players = players.map((p, i) => movePlayer(p, input.direction(i === 0 ? 0 : 1), tuning.playerSpeed, dt, level));
  },
  () => draw(canvas, level, players),
);
