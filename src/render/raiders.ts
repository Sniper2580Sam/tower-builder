import { Color, DoubleSide, Group, Mesh, MeshLambertMaterial, type Scene } from 'three';
import tuning from '../data/tuning.json';
import { DRESSED, type Raider } from '../world/raiders';
import { bake, type Limb, type Part } from './people/bake';
import type { Friend } from '../core/online/guest';
import { PEOPLE, type Person, person, RAIDERS } from './people/figures';
import { STYLES } from './people/parts';
import { fadeIntoSky } from './sky';

/** Fine enough to look like the designs in concepts/people/, and light enough for a crowd. */
const DETAIL = 0.34;
const ease = (v: number) => v * v * (3 - 2 * v);

/** What a figure needs to know about whoever it stands for. */
type Someone = Pick<Raider, 'x' | 'y' | 'z' | 'yaw' | 'speed' | 'climbing' | 'swing' | 'planting' | 'beaten'> & { readonly health: { readonly now: number }; readonly crouched?: boolean };
interface Figure { look: string; all: Group; limbs: Record<Limb, Group>; parts: readonly Part[]; light(bright: number): void; was: { x: number; y: number; z: number; yaw: number }; now: { x: number; y: number; z: number; yaw: number }; stride: number; rock: number; health: number; glow: number }

/** Which figure a raider has. A sapper's crate goes once it's out of TNT, so players can tell. */
const lookOf = ({ tnt, wears = 'mail' }: Raider): string => (tnt === null ? wears : tnt > 0 ? 'sapper' : 'spent');

const LOOKS: Record<string, Person> = { ...RAIDERS, sapper: PEOPLE.sapper, spent: { ...PEOPLE.sapper, back: undefined } } satisfies Record<(typeof DRESSED)[number] | 'sapper' | 'spent', Person>;
/** Other players in a shared world take turns with these, so that friends look different. */
const FRIENDS: Record<string, Person> = { player: PEOPLE.player, archer: PEOPLE.archer, guard: PEOPLE.guard, mason: PEOPLE.mason };

/** Draws raiders as Ben designed them. It only shows what the rules in src/world/raiders.ts decide. */
export const createRaidersView = (scene: Scene, raiders: readonly Raider[], brightAt: (x: number, y: number, z: number) => number) => createPeopleView(scene, raiders, brightAt, LOOKS, lookOf);
/** Draws the other players in a shared world. */
export const createFriendsView = (scene: Scene, friends: readonly Friend[], brightAt: (x: number, y: number, z: number) => number) => createPeopleView(scene, friends, brightAt, FRIENDS, ({ who }) => Object.keys(FRIENDS)[(who - 1) % 4]!);

function createPeopleView<T extends Someone>(scene: Scene, raiders: readonly T[], brightAt: (x: number, y: number, z: number) => number, looks: Record<string, Person>, lookOf: (one: T) => string) {
  // Made while the game loads, because it takes a moment, and nobody wants a hitch as a raid arrives.
  const baked = (who: Person) => bake(person({ ...STYLES.stout, detail: DETAIL }, who));
  const dressed = new Map<string, Part[]>(Object.entries(looks).map(([name, who]) => [name, baked(who)]));
  const figures = new Map<T, Figure>();

  function create(raider: T): Figure {
    const all = new Group();
    const materials: MeshLambertMaterial[] = [];
    const limbs = {} as Record<Limb, Group>;
    const look = lookOf(raider);
    const parts = dressed.get(look) ?? [...dressed.values()][0]!;
    for (const { limb, at, shapes } of parts) {
      const group = new Group();
      group.position.copy(at);
      for (const { shape, pattern } of shapes) {
        const material = fadeIntoSky(new MeshLambertMaterial({ vertexColors: true, map: pattern, side: DoubleSide }));
        materials.push(material);
        const mesh = new Mesh(shape, material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
      limbs[limb] = group;
      all.add(group);
    }
    scene.add(all);
    const shade = new Color();
    const spot = { x: raider.x, y: raider.y, z: raider.z, yaw: raider.yaw };
    return { look, all, limbs, parts, light(bright) { shade.setScalar(bright); for (const material of materials) material.color.copy(shade); }, was: { ...spot }, now: { ...spot }, stride: 0, rock: 0, health: raider.health.now, glow: 1 };
  }
  function remove({ all, light }: Figure): void {
    scene.remove(all);
    light(1);
    all.traverse((one) => { if (one instanceof Mesh) (one.material as MeshLambertMaterial).dispose(); });
  }

  return {
    /** Call every step, after the raiders have moved. */
    step(dt: number): void {
      for (const [raider, figure] of figures) {
        if (raiders.includes(raider)) continue;
        remove(figure);
        figures.delete(raider);
      }
      for (const raider of raiders) {
        let figure = figures.get(raider);
        if (!figure) figures.set(raider, (figure = create(raider)));
        if (figure.look !== lookOf(raider)) {
          remove(figure);
          const { look, all, limbs, parts, light } = create(raider);
          Object.assign(figure, { look, all, limbs, parts, light });
        }
        figure.was = figure.now;
        // Turns smoothly, the short way round.
        const turn = Math.atan2(Math.sin(raider.yaw - figure.was.yaw), Math.cos(raider.yaw - figure.was.yaw));
        figure.now = { x: raider.x, y: raider.y, z: raider.z, yaw: figure.was.yaw + turn * (1 - Math.exp(-12 * dt)) };
        figure.stride += (raider.climbing ? 1.2 : raider.speed) * dt * 2.6;
        if (raider.health.now < figure.health) figure.rock = 1;
        figure.health = raider.health.now;
        figure.rock *= Math.exp(-7 * dt);
        figure.glow += (brightAt(Math.floor(raider.x), Math.floor(raider.y + 1), Math.floor(raider.z)) - figure.glow) * (1 - Math.exp(-8 * dt));
      }
    },
    /** `between` runs from 0 to 1, from the last step to the next. Nobody is drawn who'd be right in front of `eye`. */
    draw(between: number, eye?: { x: number; z: number }): void {
      for (const [raider, { all, limbs, parts, light, was, now, stride, rock, glow }] of figures) {
        const mix = (a: number, b: number) => a + (b - a) * between;
        light(glow);
        all.position.set(mix(was.x, now.x), mix(was.y, now.y), mix(was.z, now.z));
        all.visible = !eye || Math.hypot(all.position.x - eye.x, all.position.z - eye.z) > 0.45;
        // Shorter while they're crouching.
        all.scale.y = raider.crouched ? tuning.crouchHeight / tuning.playerHeight : 1;
        // The figures face +z, and a yaw of 0 faces -z.
        all.rotation.set(0, mix(was.yaw, now.yaw) + Math.PI, 0, 'YXZ');
        const going = raider.climbing ? 1 : Math.min(1, raider.speed / tuning.raiderSpeed);
        const step = Math.sin(stride) * going;
        limbs['right leg'].rotation.x = step * 0.75;
        limbs['left leg'].rotation.x = -step * 0.75;
        limbs['left arm'].rotation.x = step * 0.3;
        limbs['right arm'].rotation.x = -step * 0.3;
        limbs.body.rotation.x = going * 0.06 - rock * 0.3;
        if (raider.climbing) {
          // Hand over hand.
          limbs['right arm'].rotation.x = -2.2 - step * 0.45;
          limbs['left arm'].rotation.x = -1.9 + step * 0.45;
        } else if (raider.swing !== null) {
          // Pulls the axe back over the shoulder slowly enough to see coming, chops down and forward fast, and recovers.
          const back = ease(Math.min(1, raider.swing / (tuning.raiderSwing * 0.8)));
          const chop = ease(Math.min(1, Math.max(0, (raider.swing - tuning.raiderSwing * 0.85) / (tuning.raiderSwing * 0.25))));
          const rest = ease(Math.min(1, Math.max(0, (raider.swing - tuning.raiderSwing * 1.3) / (tuning.raiderRest * 0.8))));
          limbs['right arm'].rotation.x = (-2 * back + 2.35 * chop) * (1 - rest);
          limbs.body.rotation.x = (-0.18 * back + 0.4 * chop) * (1 - rest) - rock * 0.3;
        } else if (raider.planting !== null) {
          // Goes down on one knee and reaches forward.
          const down = ease(Math.min(1, raider.planting / (tuning.sapperPlants * 0.35)));
          limbs['right leg'].rotation.x = down * 1.15;
          limbs['left leg'].rotation.x = -down * 1.05;
          limbs['right arm'].rotation.x = limbs['left arm'].rotation.x = -down * (1.1 + Math.sin(raider.planting * 9) * 0.12);
          limbs.body.rotation.x = down * 0.5 - rock * 0.3;
          all.position.y -= down * 0.34;
        }
        // The body leans from the feet, so the shoulders go with it.
        for (const { limb, at } of parts) if (limb.endsWith('arm')) limbs[limb].position.copy(at).applyEuler(limbs.body.rotation);
        if (raider.beaten !== null) {
          const down = ease(Math.min(1, raider.beaten / 0.45));
          all.rotation.x = -down * 1.5;
          all.position.y += down * 0.18;
          // Sinks away at the end, rather than blinking out.
          all.position.y -= Math.max(0, raider.beaten - 2.2) * 0.8;
        }
      }
    },
  };
}
