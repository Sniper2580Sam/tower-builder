import { type Group, Line3, Mesh, type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MAUL_LANDS, type Weapon } from '../src/players/fight';
import { AXE_EDGE, AXE_TOP, BLADE, createHands, handDepth, MAUL_LEFT, MAUL_TOP, SPEAR_BUTT, SPEAR_TIP } from '../src/render/hands';
import { AXE, AXE_REST, CHAIN, createSwings, REST, SWORD } from '../src/render/swings';
import tuning from '../src/data/tuning.json';

const STEP = 1 / 60;
const at = (of: Object3D, x: number, y: number, z: number) => of.localToWorld(new Vector3(x, y, z));
const line = (of: Object3D, a: readonly number[], b: readonly number[]) => new Line3(at(of, a[0]!, a[1]!, a[2]!), at(of, b[0]!, b[1]!, b[2]!));

/** Points along a line, close enough together that nothing fits between them. */
const dots = (one: Line3, count = 60) => Array.from({ length: count + 1 }, (_, i) => one.at(i / count, new Vector3()));
const gap = (spots: readonly Vector3[], to: Line3) => Math.min(...spots.map((spot) => spot.distanceTo(to.closestPointToPoint(spot, true, new Vector3()))));
/** The least room between a line and a forearm, which gets thicker towards the elbow. Below zero, it's inside. */
function room(one: Line3, fore: Group): number {
  const arm = line(fore, [0, 0, 0], [0, 0, 0.6]);
  return Math.min(...dots(one).map((spot) => {
    const along = arm.closestPointToPointParameter(spot, true);
    return spot.distanceTo(arm.at(along, new Vector3())) - (along < 0.5 ? 0.056 + along * 0.05 : 0.112);
  }));
}
function spotsOf(group: Object3D): Vector3[] {
  const spots: Vector3[] = [];
  group.traverse((one) => {
    if (!(one instanceof Mesh)) return;
    const where = one.geometry.getAttribute('position');
    for (let i = 0; i < where.count; i++) spots.push(one.localToWorld(new Vector3().fromBufferAttribute(where, i)));
  });
  return spots;
}

/** Plays something and looks at the hands after every step. */
function play(weapon: Weapon, seconds: number, did: (time: number, step: number) => { swung?: boolean; landed?: number; drawn?: number; shot?: boolean; loading?: number }, look: (hands: ReturnType<typeof createHands>, time: number) => void) {
  const hands = createHands();
  for (let step = 0; step < seconds / STEP; step++) {
    const time = step * STEP;
    const now = { swung: false, landed: 0, drawn: 0, shot: false, loading: 1, ...did(time, step) };
    hands.step(STEP, weapon, now);
    hands.draw(time, now, 0);
    hands.all.updateMatrixWorld(true);
    look(hands, time);
  }
}

describe('the bow and the hands', () => {
  // Waits, draws fully, holds it, lets go, and then does a quick one.
  const draw = (time: number) => {
    const from = time < 2.6 ? 0.6 : 3;
    const until = from === 3 ? 3.4 : 2.2;
    return { drawn: time >= from && time < until ? Math.min(1, (time - from + STEP) / tuning.bowDraw) : 0, shot: Math.abs(time - until) < STEP / 2 };
  };
  const least: Record<string, number> = {};
  const note = (what: string, much: number) => { least[what] = Math.min(least[what] ?? Infinity, much); };
  play('bow', 4.5, draw, ({ parts: { bow, arrow, strings, left, right } }) => {
    const limbs = ([[0.1, 0, 0.46, 0.085], [0.46, 0.085, 0.72, 0.24], [-0.27, 0.02, -0.46, 0.085], [-0.46, 0.085, -0.72, 0.24]] as const).map(([y1, z1, y2, z2]) => line(bow, [0, y1, z1], [0, y2, z2]));
    const string = strings.map((one) => line(one, [0, -0.5, 0], [0, 0.5, 0]));
    const handle = line(bow, [0, -0.28, 0], [0, 0.12, 0]);
    const shaft = line(arrow, [0, 0, 0], [0, 0, 0.69]);
    const feathers = line(arrow, [0, 0, 0.495], [0, 0, 0.625]);
    const hands = [left, ...(right.all.visible ? [right] : [])];
    for (const hand of hands) {
      const who = hand === left ? 'left' : 'right';
      const fist = spotsOf(hand.fist);
      for (const one of string) {
        note(`string and ${who} arm`, room(one, hand.fore));
        note(`string and ${who} hand`, gap(fist, one) - 0.005);
      }
      for (const one of limbs) note(`bow and ${who} arm`, room(one, hand.fore) - 0.02);
      if (arrow.visible) {
        note(`arrow and ${who} arm`, room(shaft, hand.fore) - 0.011);
        note(`arrow and ${who} hand`, Math.min(gap(fist, shaft) - 0.011, gap(fist, feathers) - 0.035));
      }
    }
    if (right.all.visible) {
      const [one, other] = [spotsOf(right.fist), spotsOf(left.fist)];
      const wrist = line(left.fore, [0, 0, 0], [0, 0, 0.6]);
      note('right hand and left arm', Math.min(...one.map((spot) => {
        const along = wrist.closestPointToPointParameter(spot, true);
        return spot.distanceTo(wrist.at(along, new Vector3())) - (0.056 + Math.min(along, 0.5) * 0.05 + (along < 0.5 ? 0 : 0.03));
      })));
      note('one hand and the other', Math.min(...one.map((spot) => Math.min(...other.map((to) => spot.distanceTo(to))))));
    }
    for (const one of string) note('string and bow', gap(dots(one), handle) - 0.035);
    if (arrow.visible) {
      for (const one of limbs) note('arrow and bow', gap(dots(shaft), one) - 0.04);
      note('arrow and handle', Math.min(gap(dots(shaft), handle) - 0.045, gap(dots(feathers), handle) - 0.065));
    }
  });
  it('never lets anything go through anything else', () => {
    expect(Object.keys(least).length).toBe(15);
    for (const [what, much] of Object.entries(least)) expect(much, what).toBeGreaterThan(0);
  });
});

describe('in a narrower or wider view', () => {
  it('looks the same size as usual when narrower, and never bigger', () => {
    const size = (sees: number) => 1 / (handDepth(sees) * Math.tan((sees * Math.PI) / 360));
    for (let sees = 60; sees <= 75; sees++) expect(size(sees)).toBeCloseTo(size(75));
    for (let sees = 76; sees <= 95; sees++) expect(size(sees)).toBeLessThan(size(75));
  });
});

describe('the sword', () => {
  /** Where the tip and the hand are on the screen, from -1 to 1 up and down, or null if they're behind the eyes. */
  const seen = ({ x, y, z }: Vector3, sees = 75) => (z > -0.05 ? null : { x: x / -z / Math.tan((sees * Math.PI) / 360), y: y / -z / Math.tan((sees * Math.PI) / 360) });
  const rate = Math.round(tuning.swordRepeat / STEP);
  const swinging = (_: number, step: number) => ({ swung: step >= 30 && (step - 30) % rate === 0, landed: step === 30 + rate ? tuning.hitPause : 0 });

  it('never goes through the arm', () => {
    let least = Infinity;
    play('sword', 5, swinging, ({ parts: { sword, right } }) => {
      for (const one of [line(sword, [0, 0.16, 0], [0, BLADE, 0]), line(sword, [0, -0.1, 0], [0, -0.17, 0])]) least = Math.min(least, room(one, right.fore) - 0.03);
    });
    expect(least).toBeGreaterThan(0);
  });

  it('never bends the wrist further than a real one goes', () => {
    // Ben saw it bent nearly sideways. The hand carries straight on from the forearm when this is 0.
    const straight = new Vector3(0.056, 0, 0.126).normalize();
    let most = 0;
    play('sword', 5, swinging, ({ parts: { right } }) => {
      const arm = new Vector3(0, 0, 1).applyQuaternion(right.fore.quaternion).applyQuaternion(right.fist.quaternion.clone().invert());
      most = Math.max(most, arm.angleTo(straight));
    });
    expect((most * 180) / Math.PI).toBeLessThan(50);
  });
  it('swings from the shoulder: the hand itself goes right across', () => {
    const hand: number[] = [];
    play('sword', 1, (_, step) => ({ swung: step === 30 }), ({ parts: { sword } }, time) => { if (time > 0.5 && time < 0.85) hand.push(sword.position.x); });
    expect(Math.max(...hand) - Math.min(...hand)).toBeGreaterThan(1);
  });

  it('crosses the middle of the view at most twice a second, so it never flickers', () => {
    const crossed: number[] = [];
    let was: number | null = null;
    play('sword', 7, swinging, ({ parts: { sword } }, time) => {
      const [tip, hilt] = [seen(at(sword, 0, BLADE, 0)), seen(at(sword, 0, 0.13, 0))];
      // Only if some of it is on screen.
      if (!tip || !hilt || Math.max(tip.y, hilt.y) < -1) return;
      // A chop straight down the middle doesn't cross it.
      const across = tip.x + hilt.x;
      if (Math.abs(across) < 0.6) return;
      const side = Math.sign(across);
      if (was !== null && side !== was) crossed.push(time);
      was = side;
    });
    expect(crossed.length).toBeGreaterThan(5);
    for (const time of crossed) expect(crossed.filter((one) => one >= time && one < time + 1 - STEP / 2).length).toBeLessThanOrEqual(2);
  });

  it("doesn't hide what you're pointing at while it's held still", () => {
    for (const sees of [60, 75, 95]) {
      play('sword', 1, () => ({}), ({ parts: { sword, right } }, time) => {
        if (time < 0.5) return;
        for (const spot of [...spotsOf(sword), ...spotsOf(right.fist)]) {
          const place = seen(spot, sees);
          if (place) expect(Math.hypot(place.x, place.y)).toBeGreaterThan(0.1);
        }
      });
    }
  });
});

describe('the battle axe', () => {
  const rate = Math.round(tuning.axeRepeat / STEP);
  const chopping = (_: number, step: number) => ({ swung: step >= 30 && (step - 30) % rate === 0, landed: step === 30 + rate ? tuning.hitPause * 1.5 : 0 });
  const straight = new Vector3(0.056, 0, 0.126).normalize();
  let [least, most] = [Infinity, 0];
  const heads: { time: number; x: number; y: number; z: number }[] = [];
  play('axe', 6, chopping, ({ parts: { axe, right } }, time) => {
    for (const one of [line(axe, [0, 0.16, 0], [0, AXE_TOP, 0]), line(axe, [0, 0.6, -AXE_EDGE], [0, 0.98, -AXE_EDGE]), line(axe, [0, -0.13, 0], [0, -0.24, 0])]) least = Math.min(least, room(one, right.fore) - 0.03);
    const arm = new Vector3(0, 0, 1).applyQuaternion(right.fore.quaternion).applyQuaternion(right.fist.quaternion.clone().invert());
    most = Math.max(most, (arm.angleTo(straight) * 180) / Math.PI);
    const { x, y, z } = at(axe, 0, 0.8, -0.2);
    heads.push({ time, x, y, z });
  });
  it('never goes through the arm, or bends the wrist further than a real one goes', () => {
    expect(least).toBeGreaterThan(0);
    expect(most).toBeLessThan(50);
  });
  it('comes down a long way, quickly', () => {
    const chop = heads.filter(({ time }) => time >= 0.5 && time < 0.9);
    expect(Math.max(...chop.map(({ y }) => y)) - Math.min(...chop.map(({ y }) => y))).toBeGreaterThan(1.2);
    expect(chop.reduce((a, b) => (b.z < a.z ? b : a)).time - 0.5).toBeLessThan(0.25);
  });
  it('crosses the middle of the view at most twice a second, so it never flickers', () => {
    const crossed: number[] = [];
    let was = 0;
    for (const { time, x, y, z } of heads) {
      if (z > -0.05 || y / -z < -Math.tan((75 * Math.PI) / 360) || Math.abs(x / -z) < 0.1) continue;
      if (was && Math.sign(x) !== was) crossed.push(time);
      was = Math.sign(x);
    }
    expect(crossed.length).toBeGreaterThan(2);
    for (const time of crossed) expect(crossed.filter((one) => one >= time && one < time + 1 - STEP / 2).length).toBeLessThanOrEqual(2);
  });
});

describe('the war hammer', () => {
  const rate = Math.round(tuning.maulRepeat / STEP);
  const lands = Math.round(MAUL_LANDS / STEP);
  const smashing = (_: number, step: number) => ({ swung: step >= 30 && (step - 30) % rate === 0, landed: step === 30 + rate + lands ? tuning.hitPause * 2 : 0 });
  const bent = (arm: { fist: Object3D; fore: Object3D }, side: number) => {
    const way = new Vector3(0, 0, 1).applyQuaternion(arm.fore.quaternion).applyQuaternion(arm.fist.quaternion.clone().invert());
    return (way.angleTo(new Vector3(0.056 * side, 0, 0.126).normalize()) * 180) / Math.PI;
  };
  const most = { right: 0, left: 0 };
  let [least, apart] = [Infinity, Infinity];
  const heads: { time: number; x: number; y: number; z: number }[] = [];
  play('maul', 6, smashing, ({ parts: { maul, right, left } }, time) => {
    // Once it's out. On its way up from below the view it can't be seen.
    if (time < 0.45) return;
    most.right = Math.max(most.right, bent(right, 1));
    most.left = Math.max(most.left, bent(left, -1));
    const shaft = line(maul, [0, 0.16, 0], [0, MAUL_TOP, 0]);
    least = Math.min(least, room(shaft, right.fore) - 0.03, room(shaft, left.fore) - 0.03, room(line(maul, [0, -MAUL_LEFT - 0.12, 0], [0, -MAUL_LEFT - 0.17, 0]), left.fore) - 0.03);
    apart = Math.min(apart, right.fist.position.distanceTo(left.fist.position));
    heads.push({ time, ...at(maul, 0, 0.7, -0.24) });
  });
  it('is held in both hands, and never goes through an arm', () => {
    expect(least).toBeGreaterThan(0);
    expect(apart).toBeGreaterThan(0.25);
  });
  it('never bends a wrist further than a real one goes', () => {
    expect(most.right).toBeLessThan(50);
    expect(most.left).toBeLessThan(50);
  });
  it('comes down from above the view, just as it lands', () => {
    const blow = heads.filter(({ time }) => time >= 0.5 && time < 0.5 + MAUL_LANDS + 0.1);
    expect(Math.max(...blow.map(({ y }) => y)) - Math.min(...blow.map(({ y }) => y))).toBeGreaterThan(1.2);
    const landed = heads.find(({ time }) => time >= 0.5 + MAUL_LANDS - STEP / 2)!;
    // In the middle of the view from side to side.
    expect(Math.abs(landed.x / landed.z)).toBeLessThan(0.16);
    expect(Math.abs(landed.y / landed.z)).toBeLessThan(0.6);
  });
});

describe('the crossbow', () => {
  const load = Math.round(tuning.crossbowReload / STEP);
  // Out, a shot, a full load, and then ready again.
  const shooting = (_: number, step: number) => ({ shot: step === 40, loading: step < 40 ? 1 : Math.min(1, (step - 40) / load) });
  const bent = (arm: { fist: Object3D; fore: Object3D }, side: number) => {
    const way = new Vector3(0, 0, 1).applyQuaternion(arm.fore.quaternion).applyQuaternion(arm.fist.quaternion.clone().invert());
    return (way.angleTo(new Vector3(0.056 * side, 0, 0.126).normalize()) * 180) / Math.PI;
  };
  const most: Record<string, [number, number]> = { right: [0, 0], left: [0, 0] };
  const least: Record<string, [number, number]> = {};
  const note = (what: string, much: number, time: number) => { if (much < (least[what]?.[0] ?? Infinity)) least[what] = [much, time]; };
  const bolts: { time: number; tip: Vector3; drawn: number }[] = [];
  play('crossbow', 3.5, shooting, ({ parts: { crossbow, bolt, cords, right, left } }, time) => {
    if (time < 0.45) return;
    for (const [who, arm, side] of [['right', right, 1], ['left', left, -1]] as const) {
      const much = bent(arm, side);
      // While it's fetching a bolt, the right hand is out of view.
      const seen = arm.fist.position.y > arm.fist.position.z * 0.77 - 0.1;
      if (seen && much > most[who]![0]) most[who] = [much, time];
      const fist = spotsOf(arm.fist);
      const stock = line(crossbow, [0, 0, 0.45], [0, 0, -0.66]);
      note(`stock and ${who} arm`, room(stock, arm.fore) - 0.045, time);
      for (const cord of cords) {
        const one = line(cord, [0, 0, -0.5], [0, 0, 0.5]);
        note(`string and ${who} arm`, room(one, arm.fore), time);
        note(`string and ${who} hand`, gap(fist, one) - 0.007, time);
      }
      if (bolt.visible) {
        const shaft = line(bolt, [0, 0, 0], [0, 0, 0.6]);
        note(`bolt and ${who} arm`, room(shaft, arm.fore) - 0.014, time);
        note(`bolt and ${who} hand`, gap(fist, shaft) - 0.004, time);
      }
      // The groove along the top, where the bolt and the string run.
      note(`groove and ${who} hand`, gap(fist, line(crossbow, [0, 0.03, -0.05], [0, 0.03, -0.62])) - 0.02, time);
    }
    note('one hand and the other', Math.min(...spotsOf(right.fist).map((spot) => spot.distanceTo(left.fist.position))) - 0.1, time);
    bolts.push({ time, tip: at(bolt, 0, 0, 0), drawn: bolt.visible ? 1 : 0 });
  });
  it('never lets anything go through anything else', () => {
    expect(Object.keys(least).length).toBe(13);
    for (const [what, [much, time]] of Object.entries(least)) expect(much, `${what} at ${time.toFixed(2)}`).toBeGreaterThan(0);
  });
  it('never bends a wrist further than a real one goes', () => {
    for (const [who, [much, time]] of Object.entries(most)) expect(much, `${who} at ${time.toFixed(2)}`).toBeLessThan(55);
  });
  it('has no bolt on it until a new one is laid in, and the bolt never jumps', () => {
    const shot = 40 * STEP;
    expect(bolts.filter(({ time }) => time < shot - STEP / 2).every(({ drawn }) => drawn)).toBe(true);
    expect(bolts.filter(({ time }) => time > shot && time < shot + tuning.crossbowReload * 0.6).some(({ drawn }) => drawn)).toBe(false);
    for (let i = 1; i < bolts.length; i++) if (bolts[i]!.drawn && bolts[i - 1]!.drawn && bolts[i]!.time > shot) expect(bolts[i]!.tip.distanceTo(bolts[i - 1]!.tip), `at ${bolts[i]!.time.toFixed(2)}`).toBeLessThan(0.14);
  });
});

describe('the spear', () => {
  const rate = Math.round(tuning.spearRepeat / STEP);
  const thrusting = (_: number, step: number) => ({ swung: step >= 30 && (step - 30) % rate === 0, landed: step === 30 + rate ? tuning.hitPause : 0 });
  const bent = (arm: { fist: Object3D; fore: Object3D }, side: number) => {
    const way = new Vector3(0, 0, 1).applyQuaternion(arm.fore.quaternion).applyQuaternion(arm.fist.quaternion.clone().invert());
    return (way.angleTo(new Vector3(0.056 * side, 0, 0.126).normalize()) * 180) / Math.PI;
  };
  const most = { right: 0, left: 0 };
  let [least, apart] = [Infinity, Infinity];
  const tips: { time: number; z: number; off: number }[] = [];
  play('spear', 4, thrusting, ({ parts: { spear, right, left } }, time) => {
    // Once it's out. On its way up from below the view it can't be seen.
    if (time < 0.5) return;
    most.right = Math.max(most.right, bent(right, 1));
    most.left = Math.max(most.left, bent(left, -1));
    const [butt, tip] = [line(spear, [0, -SPEAR_BUTT, 0], [0, -0.14, 0]), at(spear, 0, SPEAR_TIP, 0)];
    least = Math.min(least, room(butt, right.fore) - 0.025, room(butt, left.fore) - 0.025);
    apart = Math.min(apart, right.fist.position.distanceTo(left.fist.position));
    tips.push({ time, z: -tip.z, off: Math.hypot(tip.x, tip.y) / -tip.z });
  });
  it('is held by both hands, and never goes through an arm', () => {
    expect(least).toBeGreaterThan(0);
    expect(apart).toBeGreaterThan(0.3);
  });
  it('never bends a wrist further than a real one goes', () => {
    expect(most.right).toBeLessThan(50);
    expect(most.left).toBeLessThan(50);
  });
  it('drives its point a long way out, at what the player points at, and comes back', () => {
    const during = tips.filter(({ time }) => time < 0.5 + rate * STEP - STEP);
    const furthest = during.reduce((a, b) => (b.z > a.z ? b : a));
    expect(furthest.z - during[0]!.z).toBeGreaterThan(1.2);
    expect(furthest.off).toBeLessThan(0.1);
    expect(furthest.time - 0.5).toBeLessThan(0.25);
    expect(during.at(-1)!.z).toBeLessThan(during[0]!.z + 0.3);
  });
});

describe('a chain of swings', () => {
  const run = (swings: ReturnType<typeof createSwings>, seconds: number, landed = 0) => { for (let t = 0; t < seconds; t += STEP) swings.step(STEP, false, t === 0 ? landed : 0); };
  it('goes one way and back the other way, in four different cuts', () => {
    const swings = createSwings(SWORD, REST, tuning.swordRepeat);
    const order = [];
    for (let i = 0; i < 5; i++) {
      swings.step(STEP, true, 0);
      order.push(swings.which);
      run(swings, tuning.swordRepeat);
    }
    expect(order).toEqual([0, 1, 2, 3, 0]);
  });
  it('takes turns for people who click about once a second, as well as for those who hold the button', () => {
    for (const between of [tuning.axeRepeat, 0.9, 1, 1.2]) {
      const swings = createSwings(AXE, AXE_REST, tuning.axeRepeat);
      const order = [];
      for (let i = 0; i < 4; i++) {
        swings.step(STEP, true, 0);
        order.push(swings.which);
        run(swings, between - STEP);
      }
      expect(order, `every ${between} seconds`).toEqual([0, 1, 0, 1]);
    }
  });
  it('starts again after a pause', () => {
    const swings = createSwings(SWORD, REST, tuning.swordRepeat);
    swings.step(STEP, true, 0);
    run(swings, tuning.swordRepeat + CHAIN + 0.1);
    swings.step(STEP, true, 0);
    expect(swings.which).toBe(0);
  });
  it('carries on from where the blade already is, without a jump', () => {
    const swings = createSwings(SWORD, REST, tuning.swordRepeat);
    for (let i = 0; i < 4; i++) {
      const before = swings.now().grip.clone();
      swings.step(0, true, 0);
      expect(swings.now().grip.distanceTo(before)).toBeLessThan(1e-6);
      run(swings, tuning.swordRepeat);
    }
  });
  it('moves at once when clicked', () => {
    const swings = createSwings(SWORD, REST, tuning.swordRepeat);
    swings.step(STEP * 2, true, 0);
    expect(swings.now().grip.distanceTo(REST.grip)).toBeGreaterThan(0.1);
  });
  it('sticks for a moment in what it hits, and always comes back to rest', () => {
    const [free, hit] = [createSwings(SWORD, REST, tuning.swordRepeat), createSwings(SWORD, REST, tuning.swordRepeat)];
    free.step(STEP, true, 0);
    hit.step(STEP, true, tuning.hitPause);
    run(free, 0.17);
    run(hit, 0.17);
    expect(free.now().grip.x).toBeLessThan(hit.now().grip.x - 0.1);
    run(hit, 2);
    expect(hit.now().grip.distanceTo(REST.grip)).toBeLessThan(1e-6);
    expect(hit.lean).toBe(0);
  });
});
