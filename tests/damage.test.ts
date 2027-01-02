import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { type Damage, harm, type Wears } from '../src/players/damage';
import { type Blows, createFight, DAMAGE, type Foe, MAUL_LANDS } from '../src/players/fight';
import { healthy } from '../src/players/health';
import { isStonework, smash } from '../src/players/smash';
import { BLOCK } from '../src/world/blocks';
import { createCollapses } from '../src/world/falling';
import { CHUNK, HEIGHT } from '../src/world/generate';
import { formOf, SHAPE } from '../src/world/shapes';
import type { IsSolid } from '../src/world/solid';
import { World } from '../src/world/world';

const DT = 1 / 60;
const eye = { x: 0.5, y: 1.6, z: 0.5, yaw: 0, pitch: 0 };
const ground: IsSolid = (_x, y) => y < 0;
const click = { clicked: true, held: false };
const foe = (away: number, wears?: Wears): Foe => ({ x: 0.5, y: 0, z: 0.5 - away, wide: 0.6, tall: 1.8, health: healthy(1000), ...(wears ? { wears } : {}) });

describe('what someone wears', () => {
  const [usual, right, wrong] = [1, tuning.rightWeapon, tuning.wrongWeapon];
  // Straight from the table under "Weapons" in DESIGN.md.
  const table: [Damage, Record<Wears, number>][] = [
    ['cutting', { cloth: right, leather: right, padding: usual, mail: wrong, plate: wrong }],
    ['piercing', { cloth: usual, leather: usual, padding: usual, mail: right, plate: wrong }],
    ['blunt', { cloth: usual, leather: usual, padding: wrong, mail: right, plate: right }],
  ];
  it.each(table)('decides how much %s hurts', (damage, by) => {
    for (const [wears, share] of Object.entries(by)) expect(harm(10, damage, wears as Wears, tuning), wears).toBe(10 * share);
    expect(harm(10, damage, undefined, tuning)).toBe(10);
  });
  it('is a nudge, not a wall', () => {
    expect(right).toBeLessThanOrEqual(1.5);
    expect(wrong).toBeGreaterThanOrEqual(0.75);
  });
  it('changes how many hits it takes: the sword for leather, and the spear for mail', () => {
    const hits = (by: number, damage: Damage, wears: Wears) => Math.ceil(tuning.raiderHealth / harm(by, damage, wears, tuning));
    const [sword, spear] = (['leather', 'padding', 'mail'] as const).reduce<[number[], number[]]>(([a, b], wears) => [[...a, hits(tuning.swordHurt, DAMAGE.sword, wears)], [...b, hits(tuning.spearHurt, DAMAGE.spear, wears)]], [[], []]);
    expect(sword).toEqual([2, 3, 4]);
    expect(spear).toEqual([3, 3, 2]);
  });
  it('counts for the sword, the spear and arrows', () => {
    for (const [weapon, by] of [['sword', tuning.swordHurt], ['spear', tuning.spearHurt]] as const) {
      const [plain, mail] = [foe(2), foe(2, 'mail')];
      for (const one of [plain, mail]) createFight(ground, [one], tuning).step(eye, weapon, click, DT);
      expect(1000 - plain.health.now).toBeCloseTo(by);
      expect(1000 - mail.health.now).toBeCloseTo(harm(by, DAMAGE[weapon], 'mail', tuning));
    }
    const mail = foe(6, 'mail');
    const fight = createFight(ground, [mail], tuning);
    for (let t = 0; t < tuning.bowDraw; t += DT) fight.step(eye, 'bow', { clicked: false, held: true }, DT);
    for (let t = 0; t < 1; t += DT) fight.step(eye, 'bow', { clicked: false, held: false }, DT);
    expect(1000 - mail.health.now).toBeCloseTo(tuning.arrowHurt * tuning.rightWeapon);
  });
});

describe('the spear', () => {
  const thrust = (foes: Foe[], solid: IsSolid = ground) => createFight(solid, foes, tuning).step(eye, 'spear', click, DT).hits;
  it('reaches further than the sword', () => {
    const away = tuning.swordReach + 0.8;
    expect(createFight(ground, [foe(away)], tuning).step(eye, 'sword', click, DT).hits).toHaveLength(0);
    expect(thrust([foe(away)])).toHaveLength(1);
    expect(thrust([foe(tuning.spearReach + 0.4)])).toHaveLength(0);
  });
  it('is slower than the sword, and keeps going while the button is held', () => {
    const one = foe(2);
    const fight = createFight(ground, [one], tuning);
    let hits = 0;
    for (let i = 0; i < Math.round((tuning.spearRepeat * 3) / DT) - 1; i++) hits += fight.step(eye, 'spear', { clicked: false, held: true }, DT).hits.length;
    expect(hits).toBe(3);
    expect(tuning.spearRepeat).toBeGreaterThan(tuning.swordRepeat);
  });
  it('never goes through a wall', () => {
    const wall: IsSolid = (x, y, z) => ground(x, y, z) || z === -1;
    expect(thrust([foe(2.5)], wall)).toHaveLength(0);
  });
  it('only finds what the player points at, unless something is in the way', () => {
    // Just to the side of the line, in the open.
    expect(thrust([{ ...foe(2), x: 0.5 + 0.3 + tuning.spearSlides / 2 }])).toHaveLength(0);
  });

  /** Flat ground at y 30, with a row of something across it, two high. The player stands two blocks back, and a raider just behind it. */
  const TOP = 30;
  function behind(block: number, form: number) {
    const cells = () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK * TOP);
    const world = new World({ chunk: cells, start: () => ({ x: 0, y: TOP, z: 0 }) });
    for (let x = -4; x <= 4; x++) for (let y = 0; y < 2; y++) world.set(x, TOP + y, 0, block, form);
    /** How many of a spread of thrusts land, out of all that would in the open. */
    return (slides: number) => {
      let [landed, all] = [0, 0];
      for (let yaw = -0.14; yaw <= 0.14; yaw += 0.02) for (let pitch = -0.3; pitch <= 0; pitch += 0.03) {
        const one: Foe = { x: 0.5, y: TOP, z: -0.6, wide: 0.6, tall: 1.8, health: healthy(1000) };
        const fight = createFight(world.isSolid, [one], { ...tuning, spearSlides: slides }, world.boxes);
        const from = { x: 0.5, y: TOP + 1.62, z: 2, yaw, pitch };
        landed += fight.step(from, 'spear', click, DT).hits.length;
        all += createFight((_x, y) => y < TOP, [{ ...one, health: healthy(1000) }], tuning).step(from, 'spear', click, DT).hits.length;
      }
      return landed / all;
    };
  }
  it('goes through fences and bars, sliding past whatever is in the way', () => {
    for (const [block, shape] of [[BLOCK.wood, SHAPE.fence], [BLOCK.iron, SHAPE.bars]] as const) {
      const share = behind(block, formOf(shape));
      expect(share(tuning.spearSlides)).toBeGreaterThan(0.85);
    }
    // Without sliding, most would hit a rail or a post.
    expect(behind(BLOCK.wood, formOf(SHAPE.fence))(0)).toBeLessThan(0.5);
  });
  it('does not go through glass or stone', () => {
    expect(behind(BLOCK.glass, formOf(SHAPE.pane))(tuning.spearSlides)).toBe(0);
    expect(behind(BLOCK.stone, 0)(tuning.spearSlides)).toBe(0);
  });
});

describe('the battle axe', () => {
  const chops = (one: Foe, weapon: 'axe' | 'sword', seconds: number) => {
    const fight = createFight(ground, [one], tuning);
    let hits = 0;
    for (let i = 0; i < Math.round(seconds / DT) - 1; i++) hits += fight.step(eye, weapon, { clicked: false, held: true }, DT).hits.length;
    return { hits, by: 1000 - one.health.now };
  };
  it('is slower than the sword, and hits harder each time', () => {
    const [axe, sword] = [chops(foe(2), 'axe', tuning.axeRepeat * 3), chops(foe(2), 'sword', tuning.axeRepeat * 3)];
    expect(axe.hits).toBe(3);
    expect(sword.hits).toBeGreaterThan(axe.hits);
    expect(tuning.axeHurt).toBeGreaterThan(tuning.swordHurt * 1.4);
  });
  it('cuts, so it does more to leather and less to mail', () => {
    const on = (wears: Foe['wears']) => { const one = { ...foe(2), wears }; createFight(ground, [one], tuning).step(eye, 'axe', click, DT); return 1000 - one.health.now; };
    expect(on('leather')).toBeCloseTo(tuning.axeHurt * tuning.rightWeapon);
    expect(on('mail')).toBeCloseTo(tuning.axeHurt * tuning.wrongWeapon);
  });
});

describe('the war hammer', () => {
  /** Holds the button down, or clicks once, and says what landed when. */
  const swing = (one: Foe | null, { seconds = 1, held = false, isSolid = ground, from = eye, putAway = Infinity } = {}) => {
    const fight = createFight(isSolid, one ? [one] : [], tuning);
    const landed: { time: number; blows: Blows }[] = [];
    let swings = 0;
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const blows = fight.step(from, i * DT >= putAway ? 'sword' : 'maul', { clicked: i === 0, held }, DT);
      swings += Number(blows.swung);
      if (blows.hits.length || blows.smashed) landed.push({ time: i * DT, blows });
    }
    return { swings, landed };
  };
  it('comes down a moment after the click, harder and less often than anything else', () => {
    const one = foe(2);
    const { swings, landed } = swing(one);
    expect(swings).toBe(1);
    expect(landed).toHaveLength(1);
    expect(landed[0]!.time).toBeCloseTo(MAUL_LANDS, 1);
    expect(1000 - one.health.now).toBe(tuning.maulHurt);
    for (const other of [tuning.swordHurt, tuning.spearHurt, tuning.axeHurt]) expect(tuning.maulHurt).toBeGreaterThan(other);
    expect(swing(foe(2), { seconds: tuning.maulRepeat * 3 - 0.1, held: true }).landed).toHaveLength(3);
  });
  it('is made for mail and plate, and padding takes the sting out of it', () => {
    const on = (wears: Wears) => { const one = foe(2, wears); swing(one); return 1000 - one.health.now; };
    expect(on('mail')).toBeCloseTo(tuning.maulHurt * tuning.rightWeapon);
    expect(on('plate')).toBeCloseTo(tuning.maulHurt * tuning.rightWeapon);
    expect(on('padding')).toBeCloseTo(tuning.maulHurt * tuning.wrongWeapon);
  });
  it('pushes people the way the player is facing, and up a little, however steeply it comes down', () => {
    for (const pitch of [0, -0.6]) {
      const { push } = swing(foe(1.5), { from: { ...eye, pitch } }).landed[0]!.blows.hits[0]!;
      expect(push!.x).toBeCloseTo(0);
      expect(push!.z).toBeCloseTo(-tuning.maulPush);
      expect(push!.y).toBe(tuning.maulLift);
    }
  });
  it('does nothing if it is put away before it lands', () => {
    const one = foe(2);
    expect(swing(one, { putAway: 0.1 }).landed).toEqual([]);
    expect(one.health.now).toBe(1000);
  });
  it('hits whatever is in front, so a wall saves the person behind it', () => {
    const one = foe(2.5);
    const { landed } = swing(one, { isSolid: (_x, y, z) => y < 0 || z === -2 });
    expect(one.health.now).toBe(1000);
    expect(landed[0]!.blows.smashed!.cell).toEqual({ x: 0, y: 1, z: -2 });
  });

  const wall = (block: number) => {
    const world = new World({ chunk: () => new Uint8Array(CHUNK * CHUNK * HEIGHT).fill(BLOCK.rock, 0, CHUNK * CHUNK), start: () => ({ x: 0, y: 1, z: 0 }) });
    world.set(0, 1, -2, block);
    const collapses = createCollapses(world, tuning);
    const blow = { cell: { x: 0, y: 1, z: -2 }, at: { x: 0.5, y: 1.6, z: -1 } };
    return { world, hit: (keeps = false) => { const done = smash({ world, collapses, keeps: () => keeps }, blow, tuning.maulBreaks, eye); collapses.step(DT); return done; } };
  };
  it('cracks stone a bit more each time until it breaks, and fortified stone for longer', () => {
    for (const [block, many] of [[BLOCK.stone, 4], [BLOCK.fortified, 8]] as const) {
      const { world, hit } = wall(block);
      const done: number[] = [];
      for (let i = 1; i < many; i++) done.push(hit()!.done);
      expect(done).toEqual(done.map((_, i) => expect.closeTo((i + 1) / many)));
      expect(world.get(0, 1, -2)).toBe(block);
      hit();
      expect(world.get(0, 1, -2)).toBe(BLOCK.air);
    }
  });
  it('only ever shakes wood, iron, glass and land, and ground the Heartstone protects', () => {
    for (const block of [BLOCK.wood, BLOCK.iron, BLOCK.glass, BLOCK.rock, BLOCK.dirt, BLOCK.tnt, BLOCK.heartstone, BLOCK.ballista]) {
      const { world, hit } = wall(block);
      for (let i = 0; i < 20; i++) expect(hit()!.done).toBe(0);
      expect(world.get(0, 1, -2)).toBe(block);
      expect(isStonework(block)).toBe(false);
    }
    const { world, hit } = wall(BLOCK.stone);
    for (let i = 0; i < 20; i++) hit(true);
    expect(world.get(0, 1, -2)).toBe(BLOCK.stone);
  });
});
