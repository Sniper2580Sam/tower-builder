import {
  AdditiveBlending, BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, Group, Mesh,
  MeshLambertMaterial, type Scene, Sprite, SpriteMaterial, type Vector3,
} from 'three';
import { isPlant } from '../world/materials';
import { type Heartstone, landAt } from '../world/heartstone';
import type { World } from '../world/world';
import type { Effects } from './effects';
import { fadeIntoSky } from './sky';
import { createSteady } from './steady';

/** The colours of the heart on the title screen. */
const FACETS = ['#f3a27c', '#d9694f', '#e07d5d', '#a9443a', '#c9573f'].map((code) => new Color(code));
/** The copy that shows where it would go has plain facets, so it can be tinted. */
const PLAIN = ['#ffffff', '#b4b4b4', '#cbcbcb', '#7f7f7f', '#a0a0a0'].map((code) => new Color(code));
/** Seconds between one beat of its glow and the next. It brightens and fades gently, never like a flash. */
const BEAT = 4;
/** The see-through copy stays put for at least this many seconds, so sweeping across the edge of a block can't make it strobe. */
const STAYS = 0.2;

/** Where the see-through copy is, if it shows at all, and whether it could go there. */
interface Copy { at: { x: number; y: number; z: number } | null; allowed: boolean }
const alike = (a: Copy, b: Copy) => a.allowed === b.allowed && a.at?.x === b.at?.x && a.at?.y === b.at?.y && a.at?.z === b.at?.z;

/** Gives each flat side its own shade, so it looks cut instead of moulded. */
function facet(shape: BufferGeometry, seed: number, facets: Color[]): BufferGeometry {
  const flat = shape.toNonIndexed();
  const count = flat.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) facets[(Math.floor(i / 3) * 7 + seed) % facets.length]!.toArray(colours, i * 3);
  flat.setAttribute('color', new BufferAttribute(colours, 3));
  return flat;
}

/** A six-sided crystal, pointed at both ends. Its foot is at 0. */
function crystal(material: MeshLambertMaterial, facets: Color[], wide: number, tall: number, seed: number): Group {
  const [top, middle, foot] = [tall * 0.3, tall * 0.5, tall * 0.2];
  const all = new Group();
  const part = (shape: BufferGeometry, y: number, n: number) => {
    const mesh = new Mesh(facet(shape, seed + n, facets), material);
    mesh.position.y = y;
    mesh.castShadow = true;
    all.add(mesh);
  };
  part(new ConeGeometry(wide, top, 6), foot + middle + top / 2, 0);
  part(new CylinderGeometry(wide, wide * 0.72, middle, 6, 1, true), foot + middle / 2, 2);
  part(new ConeGeometry(wide * 0.72, foot, 6).rotateX(Math.PI), foot / 2, 4);
  return all;
}

/** A soft round glow. */
function glowPicture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, strength] of [[0, 1], [0.25, 0.55], [0.55, 0.16], [1, 0]] as const) fade.addColorStop(at, `rgb(255 255 255 / ${strength})`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

interface Model { all: Group; turning: Group; markers: Group[]; material: MeshLambertMaterial; rock: MeshLambertMaterial }

/** The Heartstone, and the small crystals that mark the edge of the ground it keeps. Also shows where it would go, while it's held. */
export function createHeartView(scene: Scene, world: World, ground: number, haze: { near: number; far: number }, effects: Effects) {
  const create = (ghost: boolean): Model => {
    const facets = ghost ? PLAIN : FACETS;
    const seeThrough = ghost ? { transparent: true, opacity: 0.6, depthWrite: false } : {};
    const material = fadeIntoSky(new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#c4492f', ...seeThrough }));
    const rock = fadeIntoSky(new MeshLambertMaterial({ color: '#6f6a66', flatShading: true, ...seeThrough }));
    const all = new Group();
    const turning = crystal(material, facets, 0.4, 2.5, 0);
    all.add(turning);
    // A ring of rough stones holds it, with smaller crystals growing between them.
    for (let i = 0; i < 6; i++) {
      const around = (i / 6) * Math.PI * 2;
      const stone = new Mesh(new BoxGeometry(0.34, 0.3 + (i % 3) * 0.08, 0.26), rock);
      stone.position.set(Math.cos(around) * 0.46, 0.12, Math.sin(around) * 0.46);
      stone.rotation.set(0.1 * Math.sin(i * 5), -around + 0.3 * Math.sin(i * 3), 0.12 * Math.cos(i * 7));
      stone.castShadow = stone.receiveShadow = true;
      const shard = crystal(material, facets, 0.09, 0.5 + (i % 2) * 0.24, i);
      const between = around + Math.PI / 6;
      shard.position.set(Math.cos(between) * 0.4, 0, Math.sin(between) * 0.4);
      shard.rotation.set(Math.sin(between) * 0.4, 0, -Math.cos(between) * 0.4);
      all.add(stone, shard);
    }
    const markers = Array.from({ length: 8 }, (_, i) => {
      const marker = new Group();
      const big = crystal(material, facets, 0.1, 0.55, i);
      const small = crystal(material, facets, 0.06, 0.32, i + 1);
      big.rotation.z = 0.14;
      small.position.set(0.15, 0, 0.06);
      small.rotation.z = -0.3;
      marker.add(big, small);
      marker.rotation.y = i * 2.1;
      return marker;
    });
    // It isn't there yet, so it has no shadow.
    if (ghost) for (const part of [all, ...markers]) part.traverse((mesh) => { mesh.castShadow = false; });
    const model = { all, turning, markers, material, rock };
    for (const part of [all, ...markers]) part.visible = false;
    scene.add(all, ...markers);
    return model;
  };
  const [real, ghost] = [create(false), create(true)];
  const glow = new Sprite(new SpriteMaterial({ map: glowPicture(), color: '#ff8a5c', blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  glow.scale.setScalar(4.2);
  scene.add(glow);
  // The copy is blue where it can go, because its own red looks like a no. Where it can't, it's a plain pale grey that
  // shows up in the shade too.
  const [good, bad] = [new Color('#4fa6ff'), new Color('#4a4b50')];
  const [blue, grey] = [new Color('#1f6fe0'), new Color('#a3a7ad')];
  let look = 0;
  const steady = createSteady(STAYS, alike);

  function put({ all, markers }: Model, at: { x: number; y: number; z: number } | null, again: boolean): void {
    all.visible = at !== null;
    if (!at) { for (const marker of markers) marker.visible = false; return; }
    all.position.set(at.x + 0.5, at.y, at.z + 0.5);
    if (!again) return;
    markers.forEach((marker, i) => {
      const side = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]][i]!;
      const [x, z] = [at.x + side[0]! * ground, at.z + side[1]! * ground];
      const y = landAt(world, x, z);
      // Not where something's been built on top, or it would poke through the floor.
      const here = y === null ? 1 : world.get(x, y, z);
      marker.visible = y !== null && (here === 0 || isPlant(here));
      if (y !== null) marker.position.set(x + 0.5, y, z + 0.5);
    });
  }

  return {
    /** `time` is in seconds. */
    draw(heart: Heartstone, eye: Vector3, time: number): void {
      // Something may have been built or dug where the little crystals are, so check now and then.
      // Not from far off, where nobody can see them and the land may not be in memory.
      const near = heart.at !== null && Math.hypot(heart.at.x - eye.x, heart.at.z - eye.z) < haze.far;
      const again = near && (time > look || time < look - 1 || !real.all.visible);
      if (again) look = time + 0.4;
      put(real, heart.at, again);
      const copy = steady({ at: heart.held ? heart.spot : null, allowed: heart.refusal === null }, time);
      // Gone at once when it's placed or put away, or there would be two of them.
      put(ghost, heart.held ? copy.at : null, true);
      const calm = effects.reduced ? 0 : 1;
      // Two soft swells close together, like a heartbeat, and then a rest.
      const beat = (time % BEAT) / BEAT;
      const swell = calm * (Math.exp(-(((beat - 0.2) / 0.07) ** 2)) + 0.6 * Math.exp(-(((beat - 0.4) / 0.08) ** 2)));
      for (const { turning } of [real, ghost]) {
        turning.rotation.y = time * 0.25;
        turning.position.y = 0.3 + Math.sin(time * 0.9) * 0.05 * calm;
      }
      // Sinks into itself while it's being packed up.
      real.all.scale.setScalar(1 - 0.55 * Math.min(1, heart.packing));
      // As it's damaged it comes apart and goes dull, so it's plain from across the base how it's doing.
      const hurt = 1 - heart.strength;
      real.turning.children.forEach((part, i) => {
        const way = [1, -1, 0.6][i]!;
        part.position.x = way * hurt * 0.1;
        part.position.z = -way * hurt * 0.07;
        part.rotation.z = way * hurt * 0.3;
      });
      real.material.color.setScalar(1 - hurt * 0.5);
      real.material.emissiveIntensity = (0.55 + swell * 0.12) * (1 - hurt * 0.8);
      const { allowed } = copy;
      for (const material of [ghost.material, ghost.rock]) { material.color.copy(allowed ? good : bad); material.opacity = allowed ? 0.62 : 0.5; }
      ghost.rock.color.multiplyScalar(0.45);
      ghost.material.emissive.copy(allowed ? blue : grey);
      ghost.material.emissiveIntensity = allowed ? 0.5 : 0.6;
      glow.visible = heart.at !== null;
      if (heart.at) {
        glow.position.set(heart.at.x + 0.5, heart.at.y + 1.5, heart.at.z + 0.5);
        const far = glow.position.distanceTo(eye);
        glow.material.opacity = (0.34 + swell * 0.06) * (1 - hurt * 0.85) * (1 - Math.min(1, Math.max(0, (far - haze.near) / (haze.far - haze.near)))) * Math.min(1, far / 3);
      }
    },
  };
}
