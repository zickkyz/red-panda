// OWNER: builder-1. Placeholder.
import * as THREE from 'three';
import { COLORS, ORDER, SEAM_U } from '../shared/constants.js';
import { surfacePatch } from '../shared/patch.js';
import { createJellyMaterial } from '../shared/jelly.js';

export function createBody(ctx) {
  const object = new THREE.Group();
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(surfacePatch(-SEAM_U, SEAM_U, side, 48), createJellyMaterial(ctx));
    m.renderOrder = ORDER.shellFront; m.frustumCulled = false; object.add(m);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshBasicMaterial({ color: COLORS.core }));
  core.renderOrder = ORDER.core; core.position.z = 0.3; object.add(core);
  return { object, update() {} };
}
