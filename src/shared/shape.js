// LEAD-OWNED. The single rest-pose surface that body AND wings sample, so the seam is watertight.
//   u: -1..1 across the span (x = u * HALF_SPAN)
//   v:  0..1 along the chord (0 = leading edge / head, 1 = trailing edge / tail)
//   side: +1 top, -1 belly. Top and belly meet exactly at v = 0 and v = 1.
import { Vector3 } from 'three';
import { HALF_SPAN } from './constants.js';

const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export const leadZ = (u) => 1.2 - 1.9 * Math.pow(u * u + 1e-4, 0.8);
export const trailZ = (u) => { const a = Math.abs(u); return -1.3 + 1.1 * smooth(a * 2.2) - 0.5 * a * a; };
export const halfThickness = (u) => 0.06 * (1 - Math.abs(u)) + 0.36 * Math.exp(-((u / 0.28) ** 2));

export function surfacePoint(u, v, side, out = new Vector3()) {
  const lead = leadZ(u), trail = trailZ(u);
  const profile = 2.6 * Math.sqrt(Math.max(v, 0)) * (1 - v);
  const y = halfThickness(u) * profile * (side > 0 ? 1 : -0.7);
  return out.set(u * HALF_SPAN, y, lead + (trail - lead) * v);
}

const a = new Vector3(), b = new Vector3(), c = new Vector3();
// Outward unit normal. Use this (not computeVertexNormals) so shading matches across the seam.
export function surfaceNormal(u, v, side, out = new Vector3()) {
  const e = 1e-3;
  const uu = Math.min(0.99, Math.max(-0.99, u)), vv = Math.min(1 - 2 * e, Math.max(2 * e, v));
  a.copy(surfacePoint(uu + e, vv, side, c)).sub(surfacePoint(uu - e, vv, side, c));
  b.copy(surfacePoint(uu, vv + e, side, c)).sub(surfacePoint(uu, vv - e, side, c));
  return out.crossVectors(b, a).multiplyScalar(-side).normalize();
}

// Attachment points, rest pose, rig-local. Run them through deform() every frame.
export const TAIL_ROOT = surfacePoint(0, 0.97, 1);
export const bellyPoint = (u, v) => surfacePoint(u, v, -1); // tentacle roots: |u| <= 0.2, v 0.25..0.8
