import { BoxGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, type Scene } from 'three';
import type { Plan } from '../players/build';
import { boxesAt } from '../world/shapes';
import type { World } from '../world/world';

/** A faint copy of a shaped block where it would go, so it's clear which way round it'll be before it's placed. */
export function createGhost(scene: Scene, world: World) {
  const group = new Group();
  scene.add(group);
  const cube = new BoxGeometry(1, 1, 1);
  const edges = new EdgesGeometry(cube);
  const fill = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false });
  const line = new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 });
  let shown = '';
  return {
    show(plan: Plan | null): void {
      group.visible = plan !== null;
      if (!plan) return;
      const { cell: { x, y, z }, form } = plan;
      // Its neighbours can change its shape.
      const boxes = boxesAt(world, x, y, z, form);
      const key = `${x},${y},${z},${form},${boxes.join()}`;
      if (key === shown) return;
      shown = key;
      group.clear();
      group.position.set(x, y, z);
      for (const [x0, y0, z0, x1, y1, z1] of boxes) {
        const part = new Mesh(cube, fill).add(new LineSegments(edges, line));
        part.position.set((x0 + x1) / 32, (y0 + y1) / 32, (z0 + z1) / 32);
        // A hair bigger, so it doesn't shimmer against what it touches.
        part.scale.set((x1 - x0) / 16 + 0.004, (y1 - y0) / 16 + 0.004, (z1 - z0) / 16 + 0.004);
        group.add(part);
      }
    },
  };
}
