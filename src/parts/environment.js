// OWNER: builder-4. Placeholder: branch, background, lights. Adds itself to ctx.scene.
import * as THREE from 'three';
import { BRANCH, COLORS } from '../shared/constants.js';

export function createEnvironment(ctx) {
  ctx.scene.background = new THREE.Color(COLORS.sky);
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(BRANCH.radius, BRANCH.radius, 9, 32), new THREE.MeshStandardMaterial({ color: COLORS.bark, roughness: 0.9 }));
  branch.rotation.z = Math.PI / 2; branch.position.copy(BRANCH.center); branch.receiveShadow = branch.castShadow = true;
  const sun = new THREE.DirectionalLight(COLORS.sun, 3); sun.position.set(3, 5, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 });
  ctx.scene.add(branch, sun, new THREE.HemisphereLight(0xdff2ff, 0x8a7a5a, 1.4));
  return { update() {} };
}
