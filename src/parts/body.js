// OWNER: builder-2. Placeholder.
import * as THREE from 'three';
import { COLORS, TORSO, SHOULDER, FRONT_PAW, HIND_FOOT, NECK_RADIUS } from '../shared/constants.js';
import { sdEllipsoid, sdCapsule, sdfBlob, smin, paintFur } from '../shared/geo.js';
import { createFur } from '../shared/fur.js';

export function createBody(ctx) {
  const rust = new THREE.Color(COLORS.rust), dark = new THREE.Color(COLORS.dark);
  const a = new THREE.Vector3(0, 0.8, 0), b = new THREE.Vector3(0, 1.2, 0.06);
  const torso = sdfBlob((p) => smin(sdEllipsoid(p, TORSO.center, TORSO.radii), sdCapsule(p, a, b, NECK_RADIUS), 0.2), TORSO.center);
  paintFur(torso, (p, n, c) => { c.copy(n.z > 0.45 ? dark : rust); return 0.08; });
  ctx.joints.pelvis.add(createFur(ctx, torso));
  const limb = (from, to, r0, r1) => {
    const g = sdfBlob((p) => sdCapsule(p, from, to, r0, r1), from.clone().lerp(to, 0.5), { detail: 16 });
    paintFur(g, (p, n, c) => { c.copy(dark); return 0.05; });
    ctx.joints.pelvis.add(createFur(ctx, g));
  };
  const mir = (v, s) => new THREE.Vector3(v.x * s, v.y, v.z);
  for (const s of [1, -1]) {
    limb(mir(SHOULDER, s), mir(FRONT_PAW, s).add(new THREE.Vector3(0, 0.1, 0)), 0.17, 0.13);
    limb(new THREE.Vector3(0.36 * s, 0.26, 0.1), mir(HIND_FOOT, s), 0.28, 0.15);
  }
  return { update() {} };
}
