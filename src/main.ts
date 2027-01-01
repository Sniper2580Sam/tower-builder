import { createInput } from './core/input';
import { startLoop, STEP } from './core/loop';
import { BadSave, type Place, seedFrom } from './core/save';
import { createSaver, restoreInto } from './core/saver';
import { whyNot } from './core/support';
import { createWorldMenu, type Opened, openWorld } from './core/worlds';
import tuning from './data/tuning.json';
import { aim, createBuilder, type Hands, PLACEABLE, planFor, touchesPlayer } from './players/build';
import { createPlayer, hitsBlock, movePlayer } from './players/player';
import { createTnt, throwPlayer } from './players/tnt';
import { createEffects, type Effects } from './render/effects';
import { createHotbar } from './render/hotbar';
import { createSound } from './render/sound';
import { createTitle, type Title } from './render/title';
import { createView } from './render/view';
import { BIOME_NAMES } from './world/biomes';
import { createCollapses } from './world/falling';
import { HEIGHT } from './world/generate';
import { createHeartstone } from './world/heartstone';
import { wildLand } from './world/land';
import { createLight } from './world/light';
import { World } from './world/world';

const asked = new URLSearchParams(location.search);

/** For a world that won't open. Everything on the menu still works, so nobody is locked out of their other worlds. */
function refuse(opened: Opened, why: string, title: Title): void {
  title.say("This world won't open");
  createWorldMenu(opened, { now: async () => true, leave() {}, step() {}, snapshot: () => opened.save, trouble: why });
}

function play(canvas: HTMLCanvasElement, effects: Effects, opened: Opened, title: Title): void {
  const { save } = opened;
  const land = wildLand(save.seed);
  const world = new World(land);
  let left: Place | null;
  try { left = restoreInto(world, save); } catch (error) {
    if (!(error instanceof BadSave)) throw error;
    refuse(opened, error.message, title);
    return;
  }
  // For playtesting: add ?start=badlands to the address to begin in another biome.
  const biome = BIOME_NAMES.find((name) => name === asked.get('start'));
  const start = left && !biome ? left : { ...land.start(biome), yaw: 0, pitch: 0, slot: left?.slot ?? 0 };
  const collapses = createCollapses(world, tuning);
  const heart = createHeartstone(world, tuning, save.heartstone);
  const tnt = createTnt(world, collapses, tuning, heart.keeps);
  collapses.resume(save.unsettled);
  tnt.resume(save.unsettled);
  const light = createLight(world);
  const view = createView(canvas, world, light, collapses, tnt, heart, effects, start);
  const sound = createSound();
  const input = createInput(document.body, tuning.mouseSensitivity, (playing) => {
    document.body.classList.toggle('playing', playing);
    if (playing) sound.wake();
    else {
      title.say('Click to carry on');
      void saver.now();
    }
  }, start);

  let player = createPlayer(start);
  // The land can change in an update. Never leave anyone stuck inside it.
  for (let up = 0; up < HEIGHT && hitsBlock(player, world.isSolid, tuning, world.boxes); up++) player.y++;
  let before = player;
  const builder = createBuilder(world, tuning, heart.keeps);
  let hands: Hands = input.hands();
  const target = () => aim(player, input.look().yaw, input.look().pitch, world, tuning);
  const hint = document.querySelector('#hint');
  const heartWords = document.querySelector('#heart')!;
  const hotbar = createHotbar(document.querySelector<HTMLElement>('#blocks')!);

  const warning = document.querySelector('#warning')!;
  const saver = createSaver(save, {
    player: () => ({ x: player.x, y: player.y, z: player.z, ...input.look(), slot: hands.slot }),
    unsettled: () => ({ ...collapses.unsettled(), ...tnt.unsettled() }),
    heartstone: () => heart.at,
    edits: () => world.takeEdits(),
  }, opened.store, opened.trouble, (trouble) => { warning.textContent = trouble; menu.show(trouble); });
  warning.textContent = opened.trouble;
  const menu = createWorldMenu(opened, saver);
  for (const type of ['pagehide', 'visibilitychange'] as const) addEventListener(type, () => { if (type === 'pagehide' || document.hidden) saver.leave(); });

  startLoop(
    (dt) => {
      before = player;
      if (input.playing()) {
        player = movePlayer(player, input.moves(), world.isSolid, tuning, dt, world.isWater, world.boxes);
        hands = input.hands();
        const aimed = target();
        if (hands.lighting && aimed) tnt.light(aimed.block);
        const moved = heart.step({ key: hands.heart, placing: hands.placing, slot: hands.slot, target: aimed, touches: (cell) => touchesPlayer(cell, player, tuning) }, dt);
        if (moved.length && heart.at) sound.heart(heart.at);
        // The click that places the Heartstone doesn't place a block too.
        const built = heart.held || moved.length ? null : builder.step(player, aimed, hands, dt, input.look().yaw);
        const changed = built ? [...moved, built] : moved;
        changed.forEach(view.changed);
        collapses.changed(changed);
        const happened = collapses.step(dt);
        const blasts = tnt.step(dt, happened);
        for (const blast of blasts) player = throwPlayer(player, blast, tuning);
        view.step(dt, happened, blasts);
        const different = [...changed, ...happened.fell, ...happened.broken, ...blasts.flatMap(({ gone }) => gone)];
        if (different.length) view.relit(light.changed(different));
        sound.hear({ x: player.x, y: player.y + tuning.eyeHeight, z: player.z, yaw: input.look().yaw });
        sound.play(happened);
        sound.blast(dt, tnt.fuses, blasts);
        saver.step(dt);
      }
      world.forgetFarFrom(player.x, player.z, tuning.viewDistance + 4);
      light.forgetFarFrom(player.x, player.z, tuning.viewDistance + 4);
    },
    (blend) => {
      const between = (from: number, to: number) => from + (to - from) * blend;
      const { yaw, pitch } = input.look();
      const y = between(before.y - before.lag, player.y - player.lag) + tuning.eyeHeight;
      const pointed = target();
      const aimed = pointed?.block ?? null;
      const plan = pointed && !heart.held && input.playing() ? planFor(world, pointed, hands.slot, hands.shape, yaw) : null;
      hint?.classList.toggle('shown', tnt.canLight(aimed));
      heartWords.textContent = heart.words(aimed);
      view.draw({ x: between(before.x, player.x), y, z: between(before.z, player.z) }, yaw, pitch, aimed, plan?.form ? plan : null, input.playing() ? blend * STEP : 0);
      hotbar.choose(hands.slot, hands.shape);
    },
  );

  // Lets playtest scripts see where the player is. Read only.
  Object.assign(window, { towerBuilder: { state: () => ({ ...player, ...input.look(), playing: input.playing(), target: target(), holding: PLACEABLE[hands.slot], shape: hands.shape, warnings: collapses.warnings.length, falling: collapses.pieces.length, lit: tnt.fuses.length, seed: save.seed, trouble: saver.trouble }) } });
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
  const effects = createEffects(reduce);
  // For playtesting: add ?seed=1 to the address to look round a world that isn't saved. ?start= does the same, or it
  // would move you far from home in your own world.
  const seed = asked.get('seed') ?? (asked.has('start') ? '1' : null);
  title.say('Opening your world…');
  void openWorld(seed === null ? null : seedFrom(seed)).then((opened) => {
    title.say('Click to play');
    play(canvas, effects, opened, title);
  });
}
