// OWNER: builder-4. Placeholder. Added to the scene, not to the rig.
import * as THREE from 'three';
import { COLORS } from '../shared/constants.js';

export function createEnvironment(ctx) {
  ctx.scene.background = new THREE.Color(COLORS.deep);
  ctx.scene.fog = new THREE.FogExp2(COLORS.deep, 0.06);
  return { object: new THREE.Group(), update() {} };
}
