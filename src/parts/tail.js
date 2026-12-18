// OWNER: builder-3. Placeholder.
import * as THREE from 'three';
import { COLORS, JOINTS, TAIL_CURVE, TAIL_RADIUS } from '../shared/constants.js';
import { paintFur } from '../shared/geo.js';
import { createFur } from '../shared/fur.js';

export function createTail(ctx) {
  // ctx.joints.tail sits at the tail root, so subtract it from the pelvis-space curve.
  const curve = new THREE.CatmullRomCurve3(TAIL_CURVE.map((p) => p.clone().sub(JOINTS.tail)));
  const n = 96, m = 28, g = new THREE.TubeGeometry(curve, n, 1, m), P = g.attributes.position, c0 = new THREE.Vector3();
  const rust = new THREE.Color(COLORS.rust), ochre = new THREE.Color(COLORS.ochre);
  for (let i = 0; i <= n; i++) {
    const s = i / n, r = TAIL_RADIUS * Math.min(0.5 + 2.5 * s, 1) * Math.sqrt(Math.max(1 - s ** 6, 0)); curve.getPointAt(s, c0);
    for (let j = 0; j <= m; j++) {
      const k = i * (m + 1) + j;
      P.setXYZ(k, ...['X', 'Y', 'Z'].map((a) => c0[a.toLowerCase()] + (P[`get${a}`](k) - c0[a.toLowerCase()]) * r));
    }
  }
  let k = 0;
  paintFur(g, (p, nn, c) => { const s = Math.floor(k++ / (m + 1)) / n; c.copy(Math.floor(s * 11) % 2 ? ochre : rust); return 0.12; });
  ctx.joints.tail.add(createFur(ctx, g));
  return { update() {} };
}
