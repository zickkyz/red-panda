// LEAD-OWNED. Helpers for smooth organic shapes.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Signed-distance pieces; p is a Vector3.
export const sdEllipsoid = (p, c, r) => {
  const x = (p.x - c.x) / r.x, y = (p.y - c.y) / r.y, z = (p.z - c.z) / r.z;
  const k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r.x, y / r.y, z / r.z);
  return k1 < 1e-9 ? -Math.min(r.x, r.y, r.z) : k0 * (k0 - 1) / k1;
};
export const sdCapsule = (p, a, b, ra, rb = ra) => {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
  const h = Math.min(1, Math.max(0, ((p.x - a.x) * bx + (p.y - a.y) * by + (p.z - a.z) * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(p.x - a.x - bx * h, p.y - a.y - by * h, p.z - a.z - bz * h) - (ra + (rb - ra) * h);
};
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };

// Shrink-wraps a sphere onto sdf, seen from center. Every surface point must be visible from center
// (star-shaped); build limbs as separate overlapping blobs. detail 40 is about 17k vertices.
export function sdfBlob(sdf, center, { detail = 32, radius = 2 } = {}) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-5);
  const pos = g.attributes.position, nor = new Float32Array(pos.count * 3), d = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    let lo = 0, hi = radius;
    for (let r = radius; r > 0; r -= radius / 80) { if (sdf(p.copy(center).addScaledVector(d, r)) < 0) { lo = r; break; } hi = r; }
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (sdf(p.copy(center).addScaledVector(d, m)) < 0) lo = m; else hi = m; }
    p.copy(center).addScaledVector(d, lo); pos.setXYZ(i, p.x, p.y, p.z);
    const e = 1e-3, x = p.x, y = p.y, z = p.z;
    const n = d.set(
      sdf(p.set(x + e, y, z)) - sdf(p.set(x - e, y, z)),
      sdf(p.set(x, y + e, z)) - sdf(p.set(x, y - e, z)),
      sdf(p.set(x, y, z + e)) - sdf(p.set(x, y, z - e))).normalize();
    nor.set([n.x, n.y, n.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

// Bakes colour and fur length. fn(p, n, color) sets color and returns fur length in units (0 = bare).
export function paintFur(g, fn) {
  const { position: P, normal: N } = g.attributes, col = new Float32Array(P.count * 3), len = new Float32Array(P.count);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    len[i] = fn(p.fromBufferAttribute(P, i), n.fromBufferAttribute(N, i), c) ?? 0.06;
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('furLength', new THREE.BufferAttribute(len, 1));
  return g;
}
