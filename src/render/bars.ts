import { Group, MathUtils, type PerspectiveCamera, type Scene, Sprite, SpriteMaterial, Vector3 } from 'three';
import { findTarget } from '../players/aim';
import type { Foe } from '../players/fight';
import type { World } from '../world/world';

/** Seconds a bar stays after the last hit, and how long it takes to fade after that. */
const STAYS = 4;
const FADES = 0.8;
/** A beaten foe's bar empties and goes sooner. */
const BEATEN = 0.4;
/** In blocks. */
const [WIDE, HIGH, EDGE, ABOVE] = [0.8, 0.075, 0.025, 0.42];
/** Further away than this, bars stop shrinking, so that an archer can read them. They fade out between FAR and GONE. */
const [NEAR, FAR, GONE] = [9, 48, 60];
/** Closer than this, they stop growing. */
const CLOSE = 3;
/** They're drawn this far in front of their foe, so a helmet never hides one. */
const FRONT = 0.55;
/** The top of the screen is for the Heartstone's health, in pixels. In a sword fight, a raider's head is right up there. */
const PANELS = 136;

/**
 * How high on the screen to draw a bar, from -1 at the bottom to 1 at the top, if its place is at `high`. It stays below
 * the panels, unless its foe is so far above the view that none of them can be seen.
 */
export const keepBelow = (high: number, tall: number): number => (high > 3 ? high : Math.min(high, Math.max(0.2, 1 - (PANELS * 2) / tall)));

/**
 * Brings a bar down below the panels, as far from the eyes as it was, so it's still the same size. `spot` is in the view:
 * to the right, up, and behind the eyes. `slope` is how wide the view is. Returns how solid the bar is now, from 0 to 1:
 * it fades as its foe goes out of view.
 *
 * A bar is only hidden by walls where it's drawn, so only bring one down if its real place can be seen: call `seen`.
 */
export function bringDown(spot: Vector3, slope: number, tall: number, seen: () => boolean): number {
  if (spot.z >= 0) return 1;
  const high = spot.y / (-spot.z * slope);
  const lower = keepBelow(high, tall);
  if (lower === high || !seen()) return 1;
  const far = spot.length();
  spot.y = lower * -spot.z * slope;
  spot.setLength(far);
  return Math.min(1, (3 - high) * 2);
}

/** `share` is how much health is left, and `shown` is how solid the bar is. Both run from 0 to 1, and change smoothly. */
export interface Bar { share: number; shown: number; left: number; last: number }

export const freshBar = (foe: Foe): Bar => ({ share: foe.health.now / foe.health.most, shown: 0, left: 0, last: foe.health.now });

/** One step of a bar. It appears when its foe is hurt, and fades a while after the last hit. */
export function stepBar(bar: Bar, { now, most }: Foe['health'], dt: number): void {
  bar.left = now < bar.last ? STAYS : Math.max(0, bar.left - dt);
  if (now <= 0) bar.left = Math.min(bar.left, BEATEN);
  // A dummy that has stood up again is whole, so its old bar mustn't fill back up in view.
  if (now > 0 && bar.last <= 0) Object.assign(bar, { left: 0, shown: 0, share: now / most });
  bar.last = now;
  bar.share += (now / most - bar.share) * (1 - Math.exp(-14 * dt));
  bar.shown = bar.left > 0 ? Math.min(1, bar.shown + dt / 0.12) : Math.max(0, bar.shown - dt / FADES);
}

/** Small health bars over the heads of anyone who has been hurt. Walls hide them, so they never give away who's behind one. */
export function createBars(scene: Scene, choice: { readonly foes: boolean }, boxes: World['boxes']) {
  const paint = (colour: string, order: number) => {
    const sprite = new Sprite(new SpriteMaterial({ color: colour, transparent: true, depthWrite: false, fog: false }));
    sprite.renderOrder = order;
    return sprite;
  };
  interface Shown { bar: Bar; all: Group; back: Sprite; fill: Sprite; was: number[]; now: number[] }
  const bars = new Map<Foe, Shown>();
  const spot = new Vector3();
  const way = new Vector3();
  const over = ({ x, y, z, tall }: Foe) => [x, y + tall + ABOVE, z];

  return {
    /** Call every step, after everyone has moved, with everyone who can be fought. */
    step(dt: number, foes: readonly Foe[]): void {
      for (const [foe, { all, back, fill }] of bars) {
        if (foes.includes(foe)) continue;
        scene.remove(all);
        back.material.dispose();
        fill.material.dispose();
        bars.delete(foe);
      }
      for (const foe of foes) {
        let shown = bars.get(foe);
        if (!shown) {
          const [all, back, fill] = [new Group(), paint('#12181f', 20), paint('#e0664a', 21)];
          all.add(back, fill);
          all.visible = false;
          scene.add(all);
          bars.set(foe, (shown = { bar: freshBar(foe), all, back, fill, was: over(foe), now: over(foe) }));
        }
        shown.was = shown.now;
        shown.now = over(foe);
        stepBar(shown.bar, foe.health, dt);
      }
    },
    /** `between` runs from 0 to 1, from the last step to the next. `tall` is how high the window is, in pixels. */
    draw(between: number, camera: PerspectiveCamera, tall: number): void {
      camera.updateMatrixWorld();
      const slope = Math.tan(MathUtils.degToRad(camera.fov) / 2);
      for (const { bar, all, back, fill, was, now } of bars.values()) {
        const mix = (i: number) => was[i]! + (now[i]! - was[i]!) * between;
        all.position.set(mix(0), mix(1), mix(2));
        const far = all.position.distanceTo(camera.position);
        let solid = bar.shown * Math.min(1, Math.max(0, (GONE - far) / (GONE - FAR)));
        all.visible = choice.foes && solid > 0;
        if (!all.visible) continue;
        spot.copy(all.position).applyMatrix4(camera.matrixWorldInverse);
        const nearer = Math.max(0.3, 1 - FRONT / far);
        solid *= bringDown(spot, slope, tall, () => !findTarget(camera.position, way.subVectors(all.position, camera.position).divideScalar(far), far, boxes));
        all.position.copy(spot.multiplyScalar(nearer)).applyMatrix4(camera.matrixWorld);
        const size = Math.max(1, far / NEAR) * Math.min(1, far / CLOSE) * nearer;
        back.scale.set((WIDE + EDGE * 2) * size, (HIGH + EDGE * 2) * size, 1);
        back.material.opacity = solid * 0.72;
        // It empties from the right, so its left end stays where it is.
        const share = Math.max(0.001, bar.share);
        fill.scale.set(WIDE * share * size, HIGH * size, 1);
        fill.center.set(0.5 / share, 0.5);
        fill.material.opacity = solid;
      }
    },
  };
}
