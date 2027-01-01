import { createInput } from './core/input';
import { startLoop, STEP } from './core/loop';
import { whyNot } from './core/support';
import tuning from './data/tuning.json';
import { aim, createBuilder, type Hands, PLACEABLE } from './players/build';
import { createPlayer, movePlayer } from './players/player';
import { createTnt, throwPlayer } from './players/tnt';
import { createEffects, type Effects } from './render/effects';
import { createHotbar } from './render/hotbar';
import { createSound } from './render/sound';
import { createTitle, type Title } from './render/title';
import { createView } from './render/view';
import { BIOME_NAMES } from './world/biomes';
import { createCollapses } from './world/falling';
import { wildLand } from './world/land';
import { createLight } from './world/light';
import { World } from './world/world';

function play(canvas: HTMLCanvasElement, effects: Effects, title: Title): void {
  const land = wildLand(tuning.worldSeed);
  const world = new World(land);
  // For playtesting: add ?start=badlands to the address to begin in another biome.
  const start = land.start(BIOME_NAMES.find((name) => name === new URLSearchParams(location.search).get('start')));
  const collapses = createCollapses(world, tuning);
  const tnt = createTnt(world, collapses, tuning);
  const light = createLight(world);
  const view = createView(canvas, world, light, collapses, tnt, effects, start);
  const sound = createSound();
  const input = createInput(document.body, tuning.mouseSensitivity, (playing) => {
    document.body.classList.toggle('playing', playing);
    if (playing) sound.wake();
    else title.say('Click to carry on');
  });

  let player = createPlayer(start);
  let before = player;
  const builder = createBuilder(world, tuning);
  let hands: Hands = input.hands();
  const target = () => aim(player, input.look().yaw, input.look().pitch, world, tuning);
  const hint = document.querySelector('#hint');
  const hotbar = createHotbar(document.querySelector<HTMLElement>('#blocks')!);

  startLoop(
    (dt) => {
      before = player;
      if (input.playing()) {
        player = movePlayer(player, input.moves(), world.isSolid, tuning, dt, world.isWater);
        hands = input.hands();
        const aimed = target();
        if (hands.lighting && aimed) tnt.light(aimed.block);
        const changed = builder.step(player, aimed, hands, dt);
        if (changed) {
          view.changed(changed);
          collapses.changed([changed]);
        }
        const happened = collapses.step(dt);
        const blasts = tnt.step(dt, happened);
        for (const blast of blasts) player = throwPlayer(player, blast, tuning);
        view.step(dt, happened, blasts);
        const different = [...(changed ? [changed] : []), ...happened.fell, ...happened.broken, ...blasts.flatMap(({ gone }) => gone)];
        if (different.length) view.relit(light.changed(different));
        sound.hear({ x: player.x, y: player.y + tuning.eyeHeight, z: player.z, yaw: input.look().yaw });
        sound.play(happened);
        sound.blast(dt, tnt.fuses, blasts);
      }
      world.forgetFarFrom(player.x, player.z, tuning.viewDistance + 4);
      light.forgetFarFrom(player.x, player.z, tuning.viewDistance + 4);
    },
    (blend) => {
      const between = (from: number, to: number) => from + (to - from) * blend;
      const { yaw, pitch } = input.look();
      const y = between(before.y, player.y) + tuning.eyeHeight;
      const aimed = target()?.block ?? null;
      hint?.classList.toggle('shown', tnt.canLight(aimed));
      view.draw({ x: between(before.x, player.x), y, z: between(before.z, player.z) }, yaw, pitch, aimed, input.playing() ? blend * STEP : 0);
      hotbar.choose(hands.slot);
    },
  );

  // Lets playtest scripts see where the player is. Read only.
  Object.assign(window, { towerBuilder: { state: () => ({ ...player, ...input.look(), playing: input.playing(), target: target(), holding: PLACEABLE[hands.slot], warnings: collapses.warnings.length, falling: collapses.pieces.length, lit: tnt.fuses.length }) } });
}

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const menu = document.querySelector<HTMLElement>('#menu');
const reduce = document.querySelector<HTMLInputElement>('#reduce');
if (!canvas || !menu || !reduce) throw new Error('index.html is missing #game, #menu or #reduce');

const title = createTitle(menu);
const problem = whyNot();
if (problem) {
  title.say(problem);
  document.body.classList.add('unsupported');
} else {
  play(canvas, createEffects(reduce), title);
}
