import { describe, expect, it } from 'vitest';
import { BLOCK, type BlockName } from '../src/world/blocks';
import { CLINK, lengthOf, type Ring, ringOf, RINGS, STRAW, SWISH, THWACK } from '../src/render/ring';

describe('what blocks sound like', () => {
  it('goes by what each is made of', () => {
    const sounds: Partial<Record<BlockName, string>> = {
      glass: 'glass', lamp: 'glass', iron: 'iron', stone: 'stone', fortified: 'stone', limestoneBrick: 'stone', redStone: 'stone', wood: 'wood', hardwood: 'wood', pineWood: 'wood', oakLog: 'wood', oakTimber: 'wood', oakPlankDark: 'wood',
      tnt: 'wood', ballista: 'wood', grass: 'earth', dirt: 'earth', sand: 'sand', sandstone: 'stone', snow: 'snow', ice: 'ice', oakLeaves: 'leaves', redCloth: 'cloth', terracotta: 'tile', plasterRose: 'plaster', fern: 'leaves', strappedStone: 'stone', strappedTimber: 'wood',
    };
    for (const [name, sound] of Object.entries(sounds)) expect(ringOf(BLOCK[name as BlockName]), name).toBe(sound);
  });
  it('rings on for metal, and stops short for earth and stone', () => {
    const longest = Object.entries(RINGS).sort((a, b) => lengthOf(b[1]) - lengthOf(a[1])).map(([name]) => name);
    expect(longest[0]).toBe('iron');
    for (const dead of ['stone', 'earth', 'plaster'] as const) expect(lengthOf(RINGS[dead])).toBeLessThan(0.15);
  });
  it.each(Object.entries<Ring>({ ...RINGS, SWISH, THWACK, CLINK, STRAW }))('%s can be played: everything is positive, and swells up before it fades', (_, { notes, rushes }) => {
    expect(notes.length + rushes.length).toBeGreaterThan(0);
    for (const [pitch, length, loudness] of notes) { expect(Math.min(pitch, loudness)).toBeGreaterThan(0); expect(length).toBeGreaterThan(0.02); }
    for (const { pitch, length, loudness, soft = 0.002, late = 0 } of rushes) { expect(Math.min(pitch, loudness)).toBeGreaterThan(0); expect(soft).toBeLessThan(length); expect(late).toBeGreaterThanOrEqual(0); }
  });
});
