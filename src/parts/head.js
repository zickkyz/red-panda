// OWNER: builder-1. Placeholder.
import * as THREE from 'three';
import { COLORS, HEAD } from '../shared/constants.js';
import { sdEllipsoid, sdfBlob, smin, paintFur } from '../shared/geo.js';
import { createFur } from '../shared/fur.js';

export function createHead(ctx) {
  const rust = new THREE.Color(COLORS.rust), cream = new THREE.Color(COLORS.cream);
  const muzzle = new THREE.Vector3(0, 0.28, 0.55), mr = new THREE.Vector3(0.26, 0.19, 0.24);
  const g = sdfBlob((p) => smin(sdEllipsoid(p, HEAD.center, HEAD.radii), sdEllipsoid(p, muzzle, mr), 0.15), HEAD.center);
  paintFur(g, (p, n, c) => { c.copy(p.z > 0.3 && p.y < 0.4 ? cream : rust); return p.z > 0.6 ? 0.02 : 0.08; });
  ctx.joints.head.add(createFur(ctx, g));
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 24, 16), new THREE.MeshStandardMaterial({ color: COLORS.eye, roughness: 0.1 }));
    eye.position.set(0.25 * s, 0.47, 0.57); ctx.joints.head.add(eye);
    const ear = paintFur(new THREE.SphereGeometry(0.2, 24, 16), (p, n, c) => { c.copy(cream); return 0.06; });
    const m = createFur(ctx, ear); m.position.set(0.48 * s, 0.88, 0); ctx.joints.head.add(m);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), new THREE.MeshStandardMaterial({ color: COLORS.nose, roughness: 0.25 }));
  nose.position.set(0, 0.36, 0.8); ctx.joints.head.add(nose);
  return { update() {} };
}
