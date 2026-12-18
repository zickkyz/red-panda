// OWNER: builder-2. Names and signatures are FROZEN; the maths inside is yours.
// deform() (JS) and mantaDeform() (GLSL) must always give the same result:
// body, wings, tail and tentacles all follow them.
import { HALF_SPAN } from './constants.js';

const FREQ = 1.9, AMP = 0.95, LAG = 2.2;

// Rest-pose rig-local position -> animated rig-local position (in place).
export function deform(p, t) {
  const u = Math.abs(p.x) / HALF_SPAN;
  p.y += AMP * Math.pow(u, 1.6) * Math.sin(FREQ * t - LAG * u + 0.5 * p.z);
  return p;
}

// Whole-animal pose, applied to ctx.rig before the parts update.
export function rootPose(rig, t) {
  rig.position.set(Math.sin(t * 0.23) * 0.25, -0.14 * Math.sin(FREQ * t - 0.4), 0);
  rig.rotation.set(0.05 * Math.sin(FREQ * t), 0.06 * Math.sin(t * 0.31), 0.08 * Math.sin(t * 0.27));
}

// Use in any vertex shader: p = rest position, n = rest normal, t = uTime.
export const DEFORM_GLSL = /* glsl */`
vec3 mantaDeform(vec3 p, float t) {
  float u = abs(p.x) / ${HALF_SPAN.toFixed(4)};
  p.y += ${AMP.toFixed(4)} * pow(u, 1.6) * sin(${FREQ.toFixed(4)} * t - ${LAG.toFixed(4)} * u + 0.5 * p.z);
  return p;
}
vec3 mantaDeformNormal(vec3 p, vec3 n, float t) {
  vec3 a = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.)));
  vec3 b = cross(n, a);
  const float e = 0.01;
  vec3 da = mantaDeform(p + a * e, t) - mantaDeform(p - a * e, t);
  vec3 db = mantaDeform(p + b * e, t) - mantaDeform(p - b * e, t);
  return normalize(cross(da, db));
}`;
