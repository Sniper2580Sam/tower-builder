import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { type Damage, harm, type Wears } from '../src/players/damage';
import { createFight, DAMAGE, type Foe } from '../src/players/fight';
import { healthy } from '../src/players/health';
import { BLOCK } from '../src/world/blocks';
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
