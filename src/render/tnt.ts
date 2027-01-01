import { AdditiveBlending, BoxGeometry, Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, PointLight, type Scene } from 'three';
import type { Blast, Fuse } from '../players/tnt';

const MOST = { lit: 200, sparks: 400, fire: 400 };
const FLASH_LASTS = 0.3;
/**
 * The least time between full flashes, in seconds. A row of TNT goes off many times a second, and flashing faster than
 * about three times a second can trigger seizures in some people. Measure the flashing again before changing this.
 */
const CALM = 1;
/** What a ball of fire fades through as it burns out. */
const BURNS = ['#fff3c4', '#ffc14d', '#f0731f', '#7a3016', '#35302d'].map((code) => new Color(code));

interface Flame { x: number; y: number; z: number; size: number; age: number; life: number; from: number }
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }

/** Lit fuses and explosions. The rubble and dust they throw up are in collapse.ts. */
export function createTntView(scene: Scene, radius: number) {
  const matrix = new Matrix4();
  const colour = new Color();
  const random = (from: number, to: number) => from + Math.random() * (to - from);
  const instances = (shape: BoxGeometry | IcosahedronGeometry, material: MeshBasicMaterial, most: number) => {
    const mesh = new InstancedMesh(shape, material, most);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  // Drawn by adding light, so darker means fainter.
  const glow = instances(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false }), MOST.lit);
  const sparkles = instances(new BoxGeometry(0.05, 0.05, 0.05), new MeshBasicMaterial({ color: '#ffd27a', fog: false }), MOST.sparks);
  const fire = instances(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ fog: false }), MOST.fire);
  const flash = new PointLight('#ffb765', 0, radius * 8, 1.2);
  scene.add(flash);

  const sparks: Spark[] = [];
  const flames: Flame[] = [];
  let flashed = CALM;

  return {
    /** Returns false for blasts that follow another too closely, which should be kept calm. */
    show(blasts: readonly Blast[]): boolean {
      const fresh = flashed >= CALM;
      for (const { at } of blasts) {
        // One big ball in the middle, with smaller ones billowing out of it.
        for (let i = 0; i < 16; i++) {
          if (flames.length >= MOST.fire) flames.shift();
          const out = i ? radius * 0.5 : 0;
          flames.push({
            x: at.x + 0.5 + random(-out, out), y: at.y + 0.5 + random(-out * 0.3, out), z: at.z + 0.5 + random(-out, out),
            size: radius * (i ? random(0.16, 0.34) : 0.5), age: i ? -random(0, 0.08) : 0, life: random(0.3, 0.6),
            // Later blasts in a chain skip the bright start.
            from: fresh ? 0 : 2,
          });
        }
      }
      if (blasts[0] && fresh) {
        const { at } = blasts[0];
        flash.position.set(at.x + 0.5, at.y + 1.5, at.z + 0.5);
        flashed = 0;
      }
      return fresh;
    },
    step(dt: number, fuses: readonly Fuse[]): void {
      for (const { x, y, z } of fuses.slice(0, 40)) {
        if (sparks.length >= MOST.sparks || Math.random() > 0.6) continue;
        sparks.push({ x: x + 0.5, y: y + 1.05, z: z + 0.5, vx: random(-1.2, 1.2), vy: random(1, 3), vz: random(-1.2, 1.2), age: 0 });
      }
      for (const s of sparks) {
        s.age += dt;
        s.vy -= 9 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i]!.age > 0.45) sparks.splice(i, 1);
      for (const flame of flames) {
        flame.age += dt;
        flame.y += dt * 1.5;
      }
      for (let i = flames.length - 1; i >= 0; i--) if (flames[i]!.age > flames[i]!.life) flames.splice(i, 1);
      flashed += dt;
    },
    draw(fuses: readonly Fuse[]): void {
      glow.count = Math.min(MOST.lit, fuses.length);
      for (let i = 0; i < glow.count; i++) {
        const { x, y, z, left } = fuses[i]!;
        // Pulses twice a second, and swells just before it goes.
        const pulse = 0.5 + 0.5 * Math.sin(left * Math.PI * 4);
        const size = 1.01 + Math.max(0, 0.3 - left) * 0.5;
        glow.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x + 0.5, y + 0.5, z + 0.5));
        glow.setColorAt(i, colour.setScalar(0.08 + pulse * 0.3));
      }
      sparkles.count = sparks.length;
      sparks.forEach((s, i) => sparkles.setMatrixAt(i, matrix.makeTranslation(s.x, s.y, s.z)));
      fire.count = flames.length;
      flames.forEach(({ x, y, z, size, age, life, from }, i) => {
        const old = Math.max(0, age / life);
        // Out fast, then shrinking away.
        const now = Math.max(0.001, size * (old < 0.25 ? Math.sqrt(old * 4) : 1 - ((old - 0.25) / 0.75) ** 2));
        fire.setMatrixAt(i, matrix.makeScale(now, now, now).setPosition(x, y, z));
        const at = from + Math.min(old, 0.999) * (BURNS.length - 1 - from);
        fire.setColorAt(i, colour.copy(BURNS[Math.floor(at)]!).lerp(BURNS[Math.floor(at) + 1]!, at % 1));
      });
      flash.intensity = 130 * Math.max(0, 1 - flashed / FLASH_LASTS) ** 2;
      for (const mesh of [glow, sparkles, fire]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
