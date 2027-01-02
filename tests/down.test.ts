import { describe, expect, it } from 'vitest';
import tuning from '../src/data/tuning.json';
import { createDangers, createLife, healthy, hurt } from '../src/players/health';
import { type DownLook, downLook, downWords, keepFading } from '../src/render/down';
import { BLOCK } from '../src/world/blocks';
import type { Piece } from '../src/world/falling';

const DT = 1 / 60;
/** Goes down after a second, and lies there until it's over. Gives how every frame looks. */
function goDown(reduced = false): DownLook[] {
  const life = createLife(tuning);
  const looks: DownLook[] = [];
  for (let i = 0; i < (tuning.downFor + 5) / DT; i++) {
    if (i === 60) hurt(life.health, 99, 'fall');
    life.step(DT);
    looks.push(downLook(life.since, life.down, life.back, reduced));
  }
  return looks;
}

describe('how going down looks', () => {
  it('shows nothing before, or a few seconds after getting up', () => {
    const looks = goDown();
    const nothing = { tip: 0, sink: 0, drain: 0, black: 0 };
    expect(looks[59]).toEqual(nothing);
    expect(looks.at(-1)).toEqual(nothing);
  });
  it('tips right over, loses its colour and goes black before they get up', () => {
    const looks = goDown();
    const settled = looks[60 + 2.5 * 60]!;
    expect(settled).toEqual({ tip: 1, sink: 1, drain: 1, black: 0 });
    expect(Math.max(...looks.map((look) => look.black))).toBeGreaterThan(0.99);
  });
  it('fades gently, and only once each way, so it never flashes', () => {
    const looks = goDown();
    for (const part of ['drain', 'black'] as const) {
      let turns = 0;
      let way = 1;
      for (let i = 1; i < looks.length; i++) {
        const change = looks[i]![part] - looks[i - 1]![part];
        expect(Math.abs(change)).toBeLessThan(0.03);
        if (change && Math.sign(change) !== way) { turns++; way = Math.sign(change); }
      }
      expect(turns).toBe(1);
    }
  });
  it('only springs upright while the screen is black', () => {
    const looks = goDown();
    for (let i = 1; i < looks.length; i++) if (looks[i]!.tip < looks[i - 1]!.tip) expect(looks[i]!.black).toBeGreaterThan(0.99);
  });
  it('never jumps, even going down again while still waking up', () => {
    for (const back of [0.1, 0.5, 1]) {
      const last = downLook(0, 0, back, false);
      let before = last;
      for (let since = 0; since < 2.6; since += DT) {
        const now = keepFading(downLook(since, tuning.downFor - since, 0, false), last, since);
        for (const part of ['drain', 'black'] as const) expect(Math.abs(now[part] - before[part])).toBeLessThan(0.03);
        before = now;
      }
      expect(before.black).toBe(0);
    }
  });
  it('keeps the view still with effects reduced', () => {
    for (const { tip, sink } of goDown(true)) expect([tip, sink]).toEqual([0, 0]);
  });
});

describe('what got the player', () => {
  const body = () => ({ x: 0.5, y: 0, z: 0.5, wide: 0.6, tall: 1.8, health: healthy(20) });
  const piece = (from: number): Piece => ({ x: 0, y: 1, z: 0, block: BLOCK.stone, speed: 10, from });
  const near = { at: { x: 1, y: 0, z: 0 }, gone: [] };
  const far = { at: { x: 99, y: 0, z: 0 }, gone: [] };
  it('is whatever took the last of their health', () => {
    const by = (pieces: Piece[], blasts: typeof near[]) => { const who = body(); createDangers(tuning)(who, pieces, blasts, DT); return who.health.from; };
    expect(by([piece(5)], [])).toBe('crush');
    expect(by([], [near])).toBe('blast');
    expect(by([piece(5)], [far])).toBe('crush');
    // Already down when the blast reached them.
    expect(by([piece(50)], [near])).toBe('crush');
    expect(by([], [far])).toBeNull();
  });
  it('is forgotten once they are back up', () => {
    const life = createLife(tuning);
    hurt(life.health, 99, 'fall');
    expect(life.health.from).toBe('fall');
    while (!life.step(DT));
    expect(life.health.from).toBeNull();
  });
  it('always has words', () => {
    for (const from of ['fall', 'blast', 'crush', 'raider', null] as const) expect(downWords(from).length).toBeGreaterThan(5);
  });
});
