import { createInput } from './core/input';
import { createAhead } from './core/ahead';
import { startLoop, STEP } from './core/loop';
import { seedFrom } from './core/save';
import { createGuest } from './core/online/guest';
import { type Joined, joinShared } from './core/online/join';
import { createSaver, restoreInto } from './core/saver';
import { createSiege, nearestTo } from './core/siege';
import { askToKeep } from './core/store';
import { whyNot } from './core/support';
import { createWorldMenu, type Opened, openWorld, WRONG } from './core/worlds';
import tuning from './data/tuning.json';
import { facing } from './players/aim';
import { createBallistas } from './players/ballista';
import { createBreath, isUnder } from './players/breath';
import { aim, createBuilder, fits, type Hands, hitsFor, PLACEABLE, planFor, toolIn, touchesPlayer, weaponIn } from './players/build';
import { createDummies } from './players/dummies';
import { createFight, type Foe } from './players/fight';
import { createHammer, isPlaced } from './players/hammer';
import { comeBack, createDangers, createFalls, createLife, hurt } from './players/health';
import { nameOf } from './players/keys';
import { createNudge } from './players/nudge';
import { createPlayer, eyeOf, hitsBlock, movePlayer, STILL, tallOf } from './players/player';
import { createReadyMade, whyWords } from './players/ready';
import { smash } from './players/smash';
import { createTnt, throwPlayer } from './players/tnt';
import { TIME_NAMES, timeOf } from './render/day';
import { createBreathView } from './render/breath';
import { createCompass } from './render/compass';
import { createSiegeView } from './render/siege';
import { createDownView, LYING } from './render/down';
import { createEffects, type Effects } from './render/effects';
import { createHealthView } from './render/health';
import { createHotbar, type Hotbar } from './render/hotbar';
import { createSettings, type Settings } from './render/settings';
import { createSmokeView } from './render/smother';
import { createSound } from './render/sound';
import { createSteady } from './render/steady';
import { createWeather, openSky } from './render/storms';
import { createTitle, type Title } from './render/title';
import { createView } from './render/view';
import { BIOME_NAMES, BIOMES } from './world/biomes';
import { BLOCK } from './world/blocks';
import { createCollapses } from './world/falling';
import { CHUNK, HEIGHT } from './world/generate';
import { beside, createHeartstone, LONG_AGO } from './world/heartstone';
import { wildLand } from './world/land';
import { createLight } from './world/light';
import { postOf } from './world/places';
import { createRaiders } from './world/raiders';
import { World } from './world/world';

/** A button nobody is touching. */
const IDLE = { clicked: false, held: false };

const asked = new URLSearchParams(location.search);

/** For a world that won't open. Everything on the menu still works, so nobody is locked out of their other worlds. */
function refuse(opened: Opened, why: string, title: Title): void {
  title.say("This world won't open");
  createWorldMenu(opened, { now: async () => true, leave() {}, step() {}, snapshot: () => opened.save, trouble: why });
}

function play(canvas: HTMLCanvasElement, effects: Effects, opened: Opened, title: Title, hotbar: Hotbar, settings: Settings, joined: Joined | null = null): void {
  const { save } = opened;
  const land = wildLand(save.seed);
  const ahead = createAhead(save.seed, land.places);
  const world = new World(land);
  const left = restoreInto(world, save);
  // For playtesting: add ?start=badlands to the address to begin in another biome, and ?time=night for another time of day.
  const biome = BIOME_NAMES.find((name) => name === asked.get('start'));
  /** Where a new world begins, and where players come back to. It isn't where a saved world left off. */
  const home = land.start(biome);
  const moving = left && !biome ? save.motion : null;
  const start = left && !biome ? left : { ...home, yaw: biome ? 0 : land.places.first(home), pitch: 0, slot: left?.slot ?? 0 };
  const hour = TIME_NAMES.find((name) => name === asked.get('time'));
  /** Seconds since the first sunrise. */
  let time = hour ? timeOf(hour, tuning) : save.time ?? timeOf('morning', tuning);
  /** In a shared world, the server decides what falls and blows up, and these stand in for the rules here. */
  const shared = joined && createGuest(joined.welcome, joined.line, world, tuning);
  const collapses = shared?.collapses ?? createCollapses(world, tuning);
  const heart = createHeartstone(world, tuning, save.heartstone, save.heart);
  const tnt = shared?.tnt ?? createTnt(world, collapses, tuning, heart.keeps, save.seed);
  collapses.resume(save.unsettled);
  tnt.resume(save.unsettled);
  const life = createLife(tuning, save.condition);
  const breath = createBreath(tuning, tuning.air, save.condition?.air);
  const dummies = createDummies(world, home, tuning, land.places.byRuin);
  const raid = createRaiders({ world, toughness: collapses.toughnessAt, strike: collapses.strike, hitHeart: heart.hit, sapping: { left: collapses.leftAt, keeps: heart.keeps, tnt } }, tuning);
  raid.resume(save.raid);
  const siege = createSiege(raid, tuning, save.siege);
  /** Everyone the sword and the bow can hit. */
  const foes: Foe[] = [];
  const ballistas = createBallistas(world, tuning, world.placed(BLOCK.ballista));
  const fight = createFight(world.isSolid, foes, tuning, world.boxes);
  const post = land.places.ruin && postOf(land.places.ruin, land.places.made(land.places.ruin));
  const nudge = post && createNudge(post, () => world.get(post.x, post.y, post.z) === post.block, tuning);
  const dangers = createDangers(tuning);
  const falls = createFalls(tuning, moving?.top);
  const light = createLight(world);
  // For playtesting: add ?storm=now to the address to start a storm straight away.
  const weather = createWeather(save.seed, (x, z) => land.column(x, z).biome, tuning, asked.get('storm') === 'now');
  // So a world that's opened in a storm shows it from the start.
  weather.step(0, time, start.x, start.z);
  const view = createView(canvas, world, light, collapses, tnt, heart, fight, ballistas, dummies.foes, raid.raiders, weather, effects, settings, start, shared?.friends);
  const sound = createSound();
  const input = createInput(document.body, tuning.mouseSensitivity, settings, (playing) => {
    document.body.classList.toggle('playing', playing);
    fight.ease();
    builder.ease();
    if (playing) {
      sound.wake();
      menu.forget();
    } else {
      // Or it would rain on for as long as they're away.
      sound.weather({ rain: 0, wind: 0, open: 0 }, time);
      title.say('Click to carry on');
      void saver.now();
      if (opened.store) askToKeep();
    }
  }, start, save.shapes);

  let player = createPlayer(start);
  if (moving) Object.assign(player, { vx: moving.vx, vy: moving.vy, vz: moving.vz, crouched: moving.crouched, low: moving.crouched ? 1 : 0 });
  // The land can change in an update. Never leave anyone stuck inside it.
  for (let up = 0; up < HEIGHT && hitsBlock(player, world.isSolid, tuning, world.boxes); up++) player.y++;
  let before = player;
  /** How close something else has brought a block to breaking, from 0 to 1. */
  const crackedAt = ({ x, y, z }: { x: number; y: number; z: number }) => collapses.damaged().find((one) => one.x === x && one.y === y && one.z === z)?.hurt ?? 0;
  const builder = createBuilder(world, tuning, heart.keeps, crackedAt);
  const ready = createReadyMade(world, tuning, heart.keeps, (x, z) => BIOME_NAMES.find((name) => BIOMES[name] === land.column(x, z).biome)!);
  const hammer = createHammer({ world, keeps: heart.keeps, mend: collapses.mend }, tuning);
  let hands: Hands = input.hands();
  const target = () => aim(player, input.look().yaw, input.look().pitch, world, tuning);
  const hint = document.querySelector('#hint');
  const heartWords = document.querySelector('#heart')!;
  /** Waggling the mouse could change the words many times a second, and they're big in a small window. */
  const steadyWords = createSteady<string>(0.25, (a, b) => a === b);
  const healthView = createHealthView(document, effects);
  const smokeView = createSmokeView(document);
  const downView = createDownView(document, canvas, effects);
  const breathView = createBreathView(document);
  const compass = createCompass(document, settings.shows);
  const siegeView = createSiegeView(document);

  const warning = document.querySelector('#warning')!;
  const saver = createSaver(save, {
    player: () => ({ x: player.x, y: player.y, z: player.z, ...input.look(), slot: hands.slot }),
    heartstone: () => heart.at,
    time: () => time,
    rest: () => ({
      unsettled: { ...collapses.unsettled(), ...tnt.unsettled() },
      heart: heart.wounds,
      condition: life.health.now < tuning.health || life.health.safe || breath.share < 1 ? { health: life.health.now, calm: Math.min(life.health.calm, LONG_AGO), down: life.down, air: breath.share, safe: life.health.safe ?? 0 } : null,
      motion: player.onGround && !player.crouched ? null : { vx: player.vx, vy: player.vy, vz: player.vz, top: falls.from ?? player.y, crouched: player.crouched },
      raid: raid.saved(),
      siege: siege.saved(),
      shapes: input.shapes(),
    }),
    edits: () => world.takeEdits(),
  }, opened.store, opened.trouble, (trouble) => { warning.textContent = trouble; menu.show(trouble); });
  warning.textContent = opened.trouble;
  const menu = createWorldMenu(opened, saver);
  for (const type of ['pagehide', 'visibilitychange'] as const) addEventListener(type, () => { if (type === 'pagehide' || document.hidden) saver.leave(); });

  startLoop(
    (dt) => {
      before = player;
      // A shared world carries on while they're looking at the menu.
      if (input.playing() || shared) {
        shared?.step(dt);
        time = shared ? shared.time : time + dt;
        const around = shared?.seen();
        around?.news.forEach((words) => heart.tell(words, 4));
        if (shared?.lost) warning.textContent = shared.lost;
        if (life.step(dt)) {
          // Beside the Heartstone, once there is one.
          before = player = comeBack(heart.at ? beside(world, heart.at) : home, world.isSolid);
          falls.forget();
          breath.refill();
        }
        const up = life.down === 0;
        const moves = input.moves();
        hands = input.hands();
        if (shared && (hands.raid || hands.heart.clicked)) heart.tell("The Heartstone and raids aren't in shared worlds yet");
        if (shared) hands = { ...hands, raid: false, heart: IDLE };
        // While they're placing a whole building, or have the hammer out, the mouse buttons are only for that, unless they're on a ballista.
        ballistas.hold(player, hands.placing.clicked && !hands.ready && !toolIn(hands.slot) ? target()?.block ?? null : null, hands.placing, moves, up);
        const gunning = ballistas.manned !== null;
        if (gunning) input.keepWithin(ballistas.tilt);
        player = movePlayer(player, up && !gunning ? moves : STILL, world.isSolid, tuning, dt, world.isWater, world.boxes);
        const building = up && !gunning && !ballistas.busy ? hands.ready ?? null : null;
        const pointing = up && !gunning && !building ? target() : null;
        // Lit TNT isn't a block, so the builder can't see it. It's nearer than whatever is behind it.
        const doused = up && !gunning && !building && hands.breaking.clicked && !weaponIn(hands.slot) ? tnt.douse({ x: player.x, y: player.y + eyeOf(player, tuning), z: player.z }, facing(input.look().yaw, input.look().pitch), pointing ? Math.hypot(pointing.at.x - player.x, pointing.at.y - player.y - eyeOf(player, tuning), pointing.at.z - player.z) : tuning.reach) : null;
        const aimed = doused ? null : pointing;
        if (hands.lighting && aimed) tnt.light(aimed.block);
        // The buttons and keys belong to the ballista until it's let go.
        const moved = heart.step({ key: ballistas.busy ? IDLE : hands.heart, placing: ballistas.busy || building ? IDLE : hands.placing, slot: hands.slot, target: aimed, eye: { x: player.x, y: player.y + eyeOf(player, tuning), z: player.z, ...input.look() }, touches: (cell) => touchesPlayer(cell, player, tuning), digging: !building && !weaponIn(hands.slot) && (hands.breaking.clicked || hands.breaking.held), raid: siege.on || raid.about }, dt);
        if (moved.length && heart.at) sound.heart(heart.at);
        if (heart.lost) raid.leave();
        if (hands.raid && !heart.at) heart.tell('Place the Heartstone first. That is what raiders come for');
        else if (hands.raid && !siege.call()) heart.tell('This wave is already here');
        const built = builder.step(player, heart.busy || ballistas.busy || moved.length ? null : aimed, hands, dt, input.look().yaw);
        const weapon = up && !gunning && !building ? weaponIn(hands.slot) : null;
        const tool = up && !gunning && !building ? toolIn(hands.slot) : null;
        const hammered = hammer.step(tool === 'hammer' && !heart.busy, aimed, hands.breaking, hands.placing, dt, doused !== null);
        if (builder.struck && hitsFor(builder.struck.block) === Infinity) heart.tell(`Bare hands can't break iron. Use ${isPlaced({ world }, builder.struck.cell) ? "the builder's hammer or TNT" : 'TNT'}`, 2);
        if (hammered.refused && aimed && !heart.keeps(aimed.block)) heart.tell('The hammer only takes down what players built', 1.5);
        foes.splice(0, foes.length, ...dummies.foes, ...raid.raiders);
        const body = { x: player.x, y: player.y, z: player.z, wide: tuning.playerWidth, tall: tallOf(player, tuning), health: life.health };
        const { put, changed: whole } = ready.step(building, hands.placing.clicked, { eye: { x: player.x, y: player.y + eyeOf(player, tuning), z: player.z, ...input.look() }, player: body, people: foes }, dt);
        shared?.did({ built, struck: builder.struck, took: hammered.took, put });
        const changed = [...moved, ...whole, ...(built ? [built] : []), ...(hammered.took ? [hammered.took.cell] : [])];
        // Nobody can be hit by the ballista they're on.
        const friends = up ? [body] : [];
        const fire = hands.breaking.clicked || hands.breaking.held;
        const volley = ballistas.step(raid.raiders, friends, foes, { ...input.look(), fire }, dt);
        volley.shots.forEach(fight.loose);
        const blows = fight.step({ x: player.x, y: player.y + eyeOf(player, tuning), z: player.z, ...input.look() }, weapon, hands.breaking, dt, gunning ? [] : friends);
        for (const { foe, push } of blows.hits) if (push) raid.knocked(foe, push);
        // In a shared world, the server doesn't know about cracks made this way yet, so the war hammer only fights there.
        const smashed = smash({ world, keeps: shared ? () => true : heart.keeps, collapses }, blows.smashed, tuning.maulBreaks, { x: player.x, y: player.y + eyeOf(player, tuning), z: player.z });
        if (blows.swung || blows.shot !== null || (gunning && fire)) life.attacked();
        changed.forEach(view.changed);
        collapses.changed(changed);
        const raided = raid.step(dt, heart.at, friends);
        const happened = collapses.step(dt);
        const blasts = tnt.step(dt);
        const { x, y, z } = player;
        const landed = falls.step(player, world.isWater(Math.floor(x), Math.floor(y), Math.floor(z)));
        // Nobody breathes while they're down, so getting back up is the only thing that fills it.
        const choked = up ? breath.step(dt, isUnder(x, y + eyeOf(player, tuning), z, world.isWater)) : 0;
        const struck = raided.blows.reduce((sum, { on, by }) => sum + (on === 'player' ? by : 0), 0) + blows.hits.reduce((sum, { foe, by }) => sum + (foe === body ? by : 0), 0);
        const lost = struck + hurt(life.health, landed, 'fall') + hurt(life.health, choked, 'drown') + dangers(body, collapses.pieces, blasts, dt);
        for (const foe of foes) dangers(foe, collapses.pieces, blasts, dt);
        raid.thrown(blasts);
        for (const blast of blasts) player = throwPlayer(player, blast, tuning);
        dummies.step(dt);
        const struckBlock = doused ? { cell: { x: Math.floor(doused.x), y: Math.floor(doused.y), z: Math.floor(doused.z) }, block: BLOCK.tnt, form: 0, done: 1, at: doused } : hammered.took ?? builder.struck ?? smashed;
        view.dug(struckBlock, builder.dug);
        if (struckBlock) sound.dig(struckBlock);
        if (built) sound.build(built, world.get(built.x, built.y, built.z), world.form(built.x, built.y, built.z));
        if (put) sound.readyMade(put);
        if (hammered.mended) sound.mend(hammered.mended);
        for (const { did, ...one } of around?.deeds ?? []) {
          if (did === 'place') sound.build(one.cell, one.block, one.form);
          else if (did === 'ready') sound.readyMade(one.cell);
          else if (did === 'mend') sound.mend({ cell: one.cell, block: one.block, left: one.done });
          else { view.dug(one, builder.dug); sound.dig(one); }
        }
        weather.step(dt, time, player.x, player.z);
        view.step(dt, happened, blasts);
        if (post && settings.shows.hints && nudge?.step(dt, player, builder.struck !== null || raid.raiders.length > 0)) {
          view.hint(post);
          sound.creak(post);
        }
        const loosened = tnt.loosened();
        loosened.forEach(view.changed);
        const different = [...changed, ...loosened, ...happened.fell, ...happened.broken, ...blasts.flatMap(({ gone }) => gone)];
        const news = siege.step(dt, raided, [...happened.fell, ...happened.broken, ...blasts.flatMap(({ gone }) => gone)], heart.lost);
        if (news?.what === 'horn') { siegeView.horn(news.wave); sound.horn(heart.at ?? player); }
        if (news?.what === 'over') { siegeView.over(news.outcome); sound.raidOver(raid.goal ?? player, news.outcome.won); }
        if (news?.what === 'nobody') heart.tell('No raiders can get here from anywhere nearby', 6);
        siegeView.step(dt, life.down > 0);
        ballistas.changed(different, input.look().yaw);
        if (different.length) { view.relit(light.changed(different)); raid.changed(different); }
        view.running(dt, up && !player.crouched && Math.hypot(player.vx, player.vz) > (tuning.walkSpeed + tuning.sprintSpeed) / 2);
        view.fought(dt, weapon ?? tool, hammered.swung ? { ...blows, swung: true } : blows, lost);
        healthView.step(dt, lost, life.health);
        smokeView.step(dt, blasts, { x: player.x, y: player.y + eyeOf(player, tuning), z: player.z });
        sound.hear({ x: player.x, y: player.y + eyeOf(player, tuning), z: player.z, yaw: input.look().yaw });
        sound.down(dt, life.down > 0);
        sound.breathe(breath.share);
        sound.play(happened);
        sound.fight(blows, fight.drawn, lost, weapon === 'axe' || weapon === 'maul');
        sound.ballistas(volley);
        sound.raid(raided);
        sound.blast(dt, tnt.fuses, blasts);
        // Water dulls it as much as a closed room.
        const open = isUnder(player.x, player.y + 1.5, player.z, world.isWater) ? 0 : openSky(light, { x: player.x, y: player.y + 1.5, z: player.z });
        if (input.playing()) sound.weather({ ...weather.noise, open }, time);
        if (weather.thunder) sound.thunder(weather.thunder.far, open);
        saver.step(dt);
        shared?.tell(player, input.look(), life.down > 0);
      }
      ahead.look(Math.floor(player.x), Math.floor(player.z), settings.view.far * CHUNK);
      world.forgetFarFrom(player.x, player.z, settings.view.far + 4);
      light.forgetFarFrom(player.x, player.z, settings.view.far + 4);
    },
    (blend) => {
      const between = (from: number, to: number) => from + (to - from) * blend;
      const { yaw, pitch } = input.look();
      const look = downView.look(life.since, life.down, life.back);
      const eyes = between(eyeOf(before, tuning), eyeOf(player, tuning));
      const y = between(before.y - before.lag, player.y - player.lag) + eyes + (LYING - eyes) * look.sink;
      const { manned } = ballistas;
      const pointed = life.down || manned ? null : target();
      const held = hands.ready || weaponIn(hands.slot) ? null : pointed;
      const aimed = held?.block ?? null;
      const plan = held && !heart.held && input.playing() ? planFor(world, held, hands.slot, hands.shape, yaw) : null;
      hint?.classList.toggle('shown', tnt.canLight(aimed));
      const spot = life.down || manned ? null : ready.spot;
      const offered = spot ? (spot.why ? whyWords(spot.why) : spot.joined ? 'Joins the end of the wall' : '') : ready.resting ? '' : 'Point at the ground';
      heartWords.textContent = steadyWords(life.down ? '' : manned ? (ballistas.since < 5 ? 'Left click to shoot, right click to step away' : '') : hands.ready ? heart.news || offered : aimed && toolIn(hands.slot) && isPlaced({ world }, aimed) && crackedAt(aimed) ? 'Right click to mend it' : aimed && !toolIn(hands.slot) && world.get(aimed.x, aimed.y, aimed.z) === BLOCK.ballista ? 'Right click to use the ballista' : shared ? heart.news : heart.words(pointed?.block ?? null, nameOf(settings.keys.heart)), time);
      view.offer(input.playing() ? spot : null, time);
      view.draw(manned ? ballistas.eye(manned, yaw, pitch) : { x: between(before.x, player.x), y, z: between(before.z, player.z) }, yaw, manned ? ballistas.tilt(pitch) : pitch, aimed, plan?.form && fits(world, plan, player, tuning) ? plan : null, input.playing() ? blend * STEP : 0, life.down === 0 && !manned, time, look.tip);
      healthView.draw(life.health, heart, siege.on || raid.about);
      smokeView.draw(time);
      breathView.draw(breath.share);
      compass.draw(player, yaw, heart.at, siege.on ? raid.muster ?? nearestTo(player, raid.raiders) : null);
      siegeView.draw(siege.state, nameOf(settings.keys.raid), life.down > 0);
      downView.draw(look, life.since, life.down, life.health.from);
      hotbar.build(hands.ready?.kind ?? null, nameOf(settings.keys.shape), nameOf(settings.keys.ready));
      hotbar.choose(hands.slot, hands.shape, nameOf(settings.keys.shape));
    },
  );

  // Lets playtest scripts see where the player is. Read only.
  Object.assign(window, { towerBuilder: { state: () => ({ ...player, ...input.look(), playing: input.playing(), target: target(), holding: PLACEABLE[hands.slot] ?? weaponIn(hands.slot), shape: hands.shape, ready: ready.spot, health: life.health.now, down: life.down, friends: shared?.friends.map(({ name, x, y, z, yaw, crouched }) => ({ name, x, y, z, yaw, crouched })), arrows: fight.arrows.length, ballistas: ballistas.all.map(({ x, y, z, yaw, wound }) => ({ x, y, z, yaw, wound })), manned: ballistas.manned !== null, dummies: dummies.foes.map(({ x, y, z, health }) => ({ x, y, z, health: health.now })), warnings: collapses.warnings.length, falling: collapses.pieces.length, lit: tnt.fuses.length, heart: heart.at && heart.strength, raiders: raid.raiders.map(({ x, y, z, health, swing, climbing, tnt, planting }) => ({ x, y, z, health: health.now, swing, climbing, tnt, planting })), siege: siege.state, seed: save.seed, trouble: saver.trouble }) } });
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
  // For playtesting: add ?seed=1 to the address to look round a world that isn't saved. ?start=, ?time= and ?storm= do
  // the same, or they would move you far from home, or change the time of day or the weather, in your own world.
  const seed = asked.get('seed') ?? (asked.has('start') || asked.has('time') || asked.has('storm') ? '1' : null);
  // The settings fill in the keys shown on the hotbar, so the hotbar comes first.
  const hotbar = createHotbar(document.querySelector<HTMLElement>('#blocks')!);
  const settings = createSettings(menu);
  // For trying out playing together: see src/core/online/join.ts. Nothing else in the game leads there yet.
  const shared = asked.get('shared');
  title.say(shared === null ? 'Opening your world…' : 'Joining the shared world…');
  const opening = shared === null ? openWorld(seed === null ? null : seedFrom(seed)).then((opened) => ({ opened, joined: null })) : joinShared(shared, asked.get('name') ?? '', seed === null ? undefined : seedFrom(seed));
  void opening.then(({ opened, joined }) => {
    if (opened.broken) { refuse(opened, opened.broken, title); return; }
    title.say('Click to play');
    try { play(canvas, effects, opened, title, hotbar, settings, joined); } catch (error) {
      console.error(error);
      refuse(opened, WRONG, title);
    }
  });
}
