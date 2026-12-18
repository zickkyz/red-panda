// LEAD-OWNED. Builds one side of the shared surface between two u values.
import * as THREE from 'three';
import { CHORD_SEGMENTS } from './constants.js';
import { surfacePoint, surfaceNormal } from './shape.js';

// side: +1 top, -1 belly. Faces always point outwards.
export function surfacePatch(u0, u1, side, uSegments) {
  const pos = [], nor = [], uv = [], idx = [], p = new THREE.Vector3();
  const row = CHORD_SEGMENTS + 1;
  for (let i = 0; i <= uSegments; i++) {
    const u = u0 + (u1 - u0) * i / uSegments;
    for (let j = 0; j < row; j++) {
      // cosine spacing: dense at both edges, where the curvature is
      const v = 0.5 - 0.5 * Math.cos(Math.PI * j / CHORD_SEGMENTS);
      pos.push(...surfacePoint(u, v, side, p)); nor.push(...surfaceNormal(u, v, side, p));
      uv.push(Math.abs(u), v);
      if (i < uSegments && j < CHORD_SEGMENTS) {
        const a = i * row + j, b = a + row;
        if ((u1 > u0) === (side > 0)) idx.push(a, a + 1, b, b, a + 1, b + 1);
        else idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
