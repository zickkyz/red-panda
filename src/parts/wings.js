// OWNER: builder-2. Placeholder.
import * as THREE from 'three';
import { ORDER, SEAM_U } from '../shared/constants.js';
import { surfacePatch } from '../shared/patch.js';
import { createJellyMaterial } from '../shared/jelly.js';

export function createWings(ctx) {
  const object = new THREE.Group();
  for (const dir of [1, -1]) for (const side of [1, -1]) {
    const m = new THREE.Mesh(surfacePatch(dir * SEAM_U, dir * 0.995, side, 80), createJellyMaterial(ctx));
    m.renderOrder = ORDER.shellFront; m.frustumCulled = false; object.add(m);
  }
  return { object, update() {} };
}
