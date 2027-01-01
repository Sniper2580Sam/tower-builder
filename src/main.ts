import { createInput } from './core/input';
import { startLoop } from './core/loop';
import { whyNot } from './core/support';
import tuning from './data/tuning.json';
import { createPlayer, movePlayer } from './players/player';
import { createView } from './render/view';
import { generate, startPoint } from './world/generate';
import { solidIn } from './world/world';

function play(canvas: HTMLCanvasElement): void {
  const world = generate(tuning.worldSeed, tuning.terrain);
  const isSolid = solidIn(world);
  const view = createView(canvas, world);
  const input = createInput(document.body, tuning.mouseSensitivity, (playing) => {
    document.body.classList.toggle('playing', playing);
  });

  let player = createPlayer(startPoint(tuning.terrain));
  let before = player;

  startLoop(
    (dt) => {
      before = player;
      if (input.playing()) player = movePlayer(player, input.moves(), isSolid, tuning, dt);
    },
    (blend) => {
      const between = (from: number, to: number) => from + (to - from) * blend;
      const { yaw, pitch } = input.look();
      const y = between(before.y, player.y) + tuning.eyeHeight;
      view.draw({ x: between(before.x, player.x), y, z: between(before.z, player.z) }, yaw, pitch);
    },
  );

  // Lets playtest scripts see where the player is. Read only.
  Object.assign(window, { towerBuilder: { state: () => ({ ...player, ...input.look(), playing: input.playing() }) } });
}

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const start = document.querySelector('.start');
if (!canvas || !start) throw new Error('index.html is missing #game or .start');

const problem = whyNot();
if (problem) {
  start.textContent = problem;
  document.body.classList.add('unsupported');
} else {
  play(canvas);
}
