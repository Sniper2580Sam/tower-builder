import { BoxGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, TubeGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FEATHER, IRON, LEATHER, part, ROPE, STEEL, WOOD } from './pieces';

// The crossbow points along -z, with the groove for the bolt along its top. Both hands hold it by grips underneath, so they're never in the
// string's way. To load it, the right hand turns a crank on the side, which winds the string back, and then lays a new bolt in the groove.

/** Where each hand's grip is, and which way both grips run. */
export const [TRIGGER_GRIP, FORE_GRIP, GRIP_WAY] = [new Vector3(0, -0.165, 0.16), new Vector3(0, -0.165, -0.36), new Vector3(0, 0.97, -0.24)];
/** How far along the string is when it's loose, and when it's wound back. */
const [LOOSE, WOUND] = [-0.46, -0.04];
/** How high the string and the bolt are. */
const GROOVE_HIGH = 0.06;
/** The end of one limb while the string is loose, and how far both bend back. */
const [TIP, BEND] = [new Vector3(0.5, 0.03, 0.19), 0.2];
const PROD = -0.65;
/** How long a bolt is, from its tip to the string. */
export const BOLT = 0.6;
/** The middle of the crank, behind where the string ever goes, how long its arm is, and how far out the hand holds it. */
const [AXLE, ARM, OUT] = [new Vector3(0.045, -0.02, 0.07), 0.1, 0.215];
/** The hand lays the bolt down from this far above it. */
const ABOVE = new Vector3(0, 0.11, 0.47);

/**
 * When each part of loading is over, as shares of the whole: reaching for the crank, winding, reaching for a bolt, laying it in, and
 * taking hold again.
 */
const [REACHED, WINDED, FETCHED, LAID] = [0.11, 0.56, 0.69, 0.87];
const TURNS = 2;
/** The crank ticks this many times as it winds. */
const TICKS = 14;

const ease = (v: number) => v * v * (3 - 2 * v);
const share = (v: number, from: number, to: number) => ease(Math.min(1, Math.max(0, (v - from) / (to - from))));
/** How many times the crank has ticked by now. `loading` is how far the crossbow is loaded, from 0 to 1. */
export const ticksAt = (loading: number): number => Math.floor(share(loading, REACHED, WINDED) * TICKS);
/** When the bolt drops into its groove. */
export const DROPS = LAID;

/** Where the right hand is while loading. `bolt` is true while it's carrying one, and `away` is how far it has gone to fetch it, from 0 to 1. */
export interface Loading { hand: Vector3; way: Vector3; away: number; carries: boolean; laid: boolean; tip: number }

export function makeCrossbow() {
  const crossbow = new Group();
  const limb = (side: number) => {
    const spots = [[0, 0, 0], [0.16, 0, 0.005], [0.34, 0, 0.07], [TIP.x, 0, TIP.z]].map(([x, y, z]) => new Vector3(x! * side, y, z));
    const shape = new TubeGeometry(new CatmullRomCurve3(spots), 12, 0.03, 6);
    // Tall at the middle, and thin at the tips.
    const where = shape.getAttribute('position');
    for (let i = 0; i < where.count; i++) where.setY(i, where.getY(i) * (1.25 - (0.75 * Math.abs(where.getX(i))) / TIP.x));
    shape.computeVertexNormals();
    const all = new Group().add(part(shape, STEEL), part(new CylinderGeometry(0.02, 0.02, 0.05, 6), IRON, TIP.x * side, 0, TIP.z));
    all.position.set(0, TIP.y, PROD);
    return all;
  };
  const limbs = [limb(1), limb(-1)];
  const grip = (at: Vector3) => {
    const one = part(new CylinderGeometry(0.03, 0.034, 0.25, 8), LEATHER);
    one.position.copy(at);
    one.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), GRIP_WAY.clone().normalize());
    return one;
  };
  crossbow.add(
    ...limbs,
    // The stock, with a groove's two rails along the top, and a wider butt.
    part(new RoundedBoxGeometry(0.075, 0.08, 1.02, 2, 0.015), WOOD, 0, 0, -0.17),
    part(new BoxGeometry(0.016, 0.014, 0.6), WOOD, 0.027, 0.045, -0.36), part(new BoxGeometry(0.016, 0.014, 0.6), WOOD, -0.027, 0.045, -0.36),
    part(new RoundedBoxGeometry(0.085, 0.15, 0.16, 2, 0.025), WOOD, 0, -0.025, 0.38),
    // What holds the steel bow on, and the nut that holds the string.
    part(new BoxGeometry(0.1, 0.05, 0.085), IRON, 0, -0.02, PROD), part(new CylinderGeometry(0.026, 0.026, 0.05, 8).rotateZ(Math.PI / 2), IRON, 0, 0.03, WOUND + 0.02),
    part(new CylinderGeometry(0.046, 0.046, 0.05, 8).rotateX(Math.PI / 2), ROPE, 0, 0, -0.52),
    grip(TRIGGER_GRIP), grip(FORE_GRIP),
  );
  const crank = new Group();
  crank.position.copy(AXLE);
  crank.add(
    part(new CylinderGeometry(0.05, 0.05, 0.03, 10).rotateZ(Math.PI / 2), IRON, 0.01), part(new BoxGeometry(0.018, ARM + 0.03, 0.03), STEEL, 0.032, -ARM / 2),
    part(new CylinderGeometry(0.02, 0.02, 0.27, 7).rotateZ(Math.PI / 2), WOOD, 0.16, -ARM),
  );
  const strings = [1, -1].map(() => part(new CylinderGeometry(0.007, 0.007, 1, 4).rotateX(Math.PI / 2), FEATHER));
  const bolt = new Group().add(
    part(new CylinderGeometry(0.014, 0.014, BOLT - 0.1, 6).rotateX(Math.PI / 2), WOOD, 0, 0, BOLT / 2 + 0.05), part(new ConeGeometry(0.028, 0.11, 4).rotateX(-Math.PI / 2), IRON, 0, 0, 0.055),
    part(new BoxGeometry(0.07, 0.006, 0.12), FEATHER, 0, 0.004, BOLT - 0.09), part(new BoxGeometry(0.006, 0.035, 0.12), FEATHER, 0, 0.018, BOLT - 0.09),
  );
  crossbow.add(crank, ...strings, bolt);
  const [end, nock, from] = [new Vector3(), new Vector3(), new Vector3()];
  const now: Loading = { hand: new Vector3(), way: new Vector3(), away: 0, carries: false, laid: false, tip: 0 };

  return {
    crossbow, bolt, strings, crank,
    /**
     * Shows it this far loaded, and says where the right hand goes. `hum` is how far the string shakes after a shot. The hand is given in the
     * crossbow's own terms.
     */
    load(loading: number, hum: number): Loading {
      const wound = share(loading, REACHED, WINDED);
      limbs.forEach((one, i) => { one.rotation.y = (i ? 1 : -1) * BEND * wound; });
      nock.set(0, GROOVE_HIGH, LOOSE + (WOUND - LOOSE) * wound + hum);
      strings.forEach((string, i) => {
        const side = i ? -1 : 1;
        end.set(TIP.x * side, 0, TIP.z).applyAxisAngle(from.set(0, 1, 0), (i ? 1 : -1) * BEND * wound).add(from.set(0, TIP.y, PROD));
        string.position.addVectors(end, nock).multiplyScalar(0.5);
        string.scale.z = end.distanceTo(nock);
        string.quaternion.setFromUnitVectors(from.set(0, 0, 1), end.sub(nock).normalize());
      });
      crank.rotation.x = Math.PI * (0.5 + 2 * TURNS * wound);

      now.carries = loading >= FETCHED;
      now.laid = loading >= LAID;
      // Tips up and towards the middle, so that the player can see it being loaded.
      now.tip = share(loading, 0, REACHED * 1.5) * (1 - share(loading, LAID, 1));
      now.away = loading < FETCHED ? share(loading, WINDED, FETCHED) : 1 - share(loading, FETCHED, LAID);
      const held = from.set(OUT, -ARM, 0).applyAxisAngle(end.set(1, 0, 0), crank.rotation.x).add(AXLE);
      const reaching = loading < FETCHED ? share(loading, 0, REACHED) : 1 - share(loading, LAID, 1);
      if (loading >= FETCHED) held.set(0, GROOVE_HIGH, WOUND - BOLT).add(ABOVE);
      now.hand.copy(TRIGGER_GRIP).lerp(held, reaching);
      // Out to the side on the way, clear of the stock.
      now.hand.x += Math.sin(Math.PI * reaching) * 0.2;
      // Back from the string and over it too, once the bolt's in.
      if (now.laid) now.hand.addScaledVector(end.set(0, 0.12, 0.16), Math.sin(Math.PI * reaching));
      now.way.copy(GRIP_WAY).lerp(end.set(-1, 0, 0), reaching).normalize();
      bolt.visible = loading >= FETCHED;
      bolt.position.set(0, GROOVE_HIGH, WOUND - BOLT);
      return now;
    },
  };
}
