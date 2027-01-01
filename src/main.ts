import { createInput } from './core/input';
import { startLoop, STEP } from './core/loop';
import { whyNot } from './core/support';
import tuning from './data/tuning.json';
import { aim, createBuilder, fits, type Hands, PLACEABLE, planFor, touchesPlayer, weaponIn } from './players/build';
import { createDummies } from './players/dummies';
import { createFight } from './players/fight';
import { comeBack, createDangers, createFalls, createLife, hurt } from './players/health';
import { nameOf } from './players/keys';
import { createPlayer, eyeOf, movePlayer, STILL, tallOf } from './players/player';
import { createTnt, throwPlayer } from './players/tnt';
import { TIME_NAMES, timeOf } from './render/day';
import { createEffects, type Effects } from './render/effects';
import { createHealthView } from './render/health';
import { createHotbar } from './render/hotbar';
import { createSettings } from './render/settings';
import { createSound } from './render/sound';
import { createTitle, type Title } from './render/title';
import { createView } from './render/view';
import { BIOME_NAMES } from './world/biomes';
import { createCollapses } from './world/falling';
import { beside, createHeartstone } from './world/heartstone';
import { wildLand } from './world/land';
import { createLight } from './world/light';
import { World } from './world/world';

function play(canvas: HTMLCanvasElement, effects: Effects, title: Title, menu: HTMLElement): void {
  const land = wildLand(tuning.worldSeed);
  const world = new World(land);
  // For playtesting: add ?start=badlands to the address to begin in another biome, and ?time=night for another time of day.
  const asked = new URLSearchParams(location.search);
  const start = land.start(BIOME_NAMES.find((name) => name === asked.get('start')));
  /** Seconds since the first sunrise. */
  let time = timeOf(TIME_NAMES.find((name) => name === asked.get('time')) ?? 'morning', tuning);
  const collapses = createCollapses(world, tuning);
  const heart = createHeartstone(world, tuning, null);
  const tnt = createTnt(world, collapses, tuning, heart.keeps);
  const life = createLife(tuning);
  const dummies = createDummies(world, start, tuning);
  const fight = createFight(world.isSolid, dummies.foes, tuning, world.boxes);
  const dangers = createDangers(tuning);
  const falls = createFalls(tuning);
  const light = createLight(world);
  const view = createView(canvas, world, light, collapses, tnt, heart, fight, dummies.foes, effects, start);
  const sound = createSound();
  const hotbar = createHotbar(document.querySelector<HTMLElement>('#blocks')!);
  const settings = createSettings(menu);
  const input = createInput(document.body, tuning.mouseSensitivity, settings, (playing) => {
    document.body.classList.toggle('playing', playing);
    fight.ease();
    if (playing) sound.wake();
    else title.say('Click to carry on');
  });

  let player = createPlayer(start);
  let before = player;
  const builder = createBuilder(world, tuning, heart.keeps);
  let hands: Hands = input.hands();
  const target = () => aim(player, input.look().yaw, input.look().pitch, world, tuning);
  const hint = document.querySelector('#hint');
  const heartWords = document.querySelector('#heart')!;
  const healthView = createHealthView(document, effects);

  startLoop(
    (dt) => {
      before = player;
      if (input.playing()) {
        time += dt;
        if (life.step(dt)) {
          // Beside the Heartstone, once there is one.
          before = player = comeBack(heart.at ? beside(world, heart.at) : start, world.isSolid);
          falls.forget();
        }
        const up = life.down === 0;
        player = movePlayer(player, up ? input.moves() : STILL, world.isSolid, tuning, dt, world.isWater, world.boxes);
        hands = input.hands();
        const aimed = up ? target() : null;
        if (hands.lighting && aimed) tnt.light(aimed.block);
        const moved = heart.step({ key: hands.heart, placing: hands.placing, slot: hands.slot, target: aimed, touches: (cell) => touchesPlayer(cell, player, tuning), digging: !weaponIn(hands.slot) && (hands.breaking.clicked || hands.breaking.held) }, dt);
        if (moved.length && heart.at) sound.heart(heart.at);
        const built = builder.step(player, heart.busy || moved.length ? null : aimed, hands, dt, input.look().yaw);
        const changed = built ? [...moved, built] : moved;
        const weapon = up ? weaponIn(hands.slot) : null;
        const blows = fight.step({ x: player.x, y: player.y + eyeOf(player, tuning), z: player.z, ...input.look() }, weapon, hands.breaking, dt);
        changed.forEach(view.changed);
        collapses.changed(changed);
        const happened = collapses.step(dt);
        const blasts = tnt.step(dt, happened);
        const { x, y, z } = player;
        const landed = falls.step(player, world.isWater(Math.floor(x), Math.floor(y), Math.floor(z)));
        const lost = hurt(life.health, landed) + dangers({ x, y, z, wide: tuning.playerWidth, tall: tallOf(player, tuning), health: life.health }, collapses.pieces, blasts, dt);
        for (const foe of dummies.foes) dangers(foe, collapses.pieces, blasts, dt);
        for (const blast of blasts) player = throwPlayer(player, blast, tuning);
        dummies.step(dt);
        view.step(dt, happened, blasts);
        const different = [...changed, ...happened.fell, ...happened.broken, ...blasts.flatMap(({ gone }) => gone)];
        if (different.length) view.relit(light.changed(different));
        view.running(dt, up && !player.crouched && Math.hypot(player.vx, player.vz) > (tuning.walkSpeed + tuning.sprintSpeed) / 2);
        view.fought(dt, weapon, blows, lost);
        healthView.step(dt, lost, life.health);
        sound.hear({ x: player.x, y: player.y + eyeOf(player, tuning), z: player.z, yaw: input.look().yaw });
        sound.play(happened);
        sound.fight(blows, fight.drawn, lost);
        sound.blast(dt, tnt.fuses, blasts);
      }
      world.forgetFarFrom(player.x, player.z, tuning.viewDistance + 4);
      light.forgetFarFrom(player.x, player.z, tuning.viewDistance + 4);
    },
    (blend) => {
      const between = (from: number, to: number) => from + (to - from) * blend;
      const { yaw, pitch } = input.look();
      const y = between(before.y - before.lag, player.y - player.lag) + (life.down ? 0.5 : between(eyeOf(before, tuning), eyeOf(player, tuning)));
      const pointed = life.down ? null : target();
      const held = weaponIn(hands.slot) ? null : pointed;
      const aimed = held?.block ?? null;
      const plan = held && !heart.held && input.playing() ? planFor(world, held, hands.slot, hands.shape, yaw) : null;
      hint?.classList.toggle('shown', tnt.canLight(aimed));
      heartWords.textContent = life.down ? '' : heart.words(pointed?.block ?? null, nameOf(settings.keys.heart));
      view.draw({ x: between(before.x, player.x), y, z: between(before.z, player.z) }, yaw, pitch, aimed, plan?.form && fits(world, plan, player, tuning) ? plan : null, input.playing() ? blend * STEP : 0, life.down === 0, time);
      healthView.draw(life.health, life.down);
      hotbar.choose(hands.slot, hands.shape, nameOf(settings.keys.shape));
    },
  );

  // Lets playtest scripts see where the player is. Read only.
  Object.assign(window, { towerBuilder: { state: () => ({ ...player, ...input.look(), playing: input.playing(), target: target(), holding: PLACEABLE[hands.slot] ?? weaponIn(hands.slot), shape: hands.shape, health: life.health.now, down: life.down, arrows: fight.arrows.length, dummies: dummies.foes.map(({ x, y, z, health }) => ({ x, y, z, health: health.now })), warnings: collapses.warnings.length, falling: collapses.pieces.length, lit: tnt.fuses.length }) } });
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
  play(canvas, createEffects(reduce), title, menu);
}
