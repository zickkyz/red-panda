// OWNER: builder-1. Head, face, ears and their small living motions (blink, glance, ear twitch, sniff).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS, HEAD } from '../shared/constants.js';
import { sdCapsule, sdEllipsoid, sdfBlob, smin, paintFur } from '../shared/geo.js';
import { createFur } from '../shared/fur.js';
import { breath, drift } from '../shared/life.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const smax = (a, b, k) => -smin(-a, -b, k);
const rnd = (i, seed) => drift(i, seed) * 0.5 + 0.5; // 0..1, constant per integer i

// ---------- shape (head space, mirrored in x) ----------
const EYE = V(0.245, 0.455, 0.518), EYE_R = 0.108, NOSE = V(0, 0.345, 0.775);
const MUZZLE = V(0, 0.265, 0.55), MUZZLE_R = V(0.235, 0.165, 0.235);
const BRIDGE_A = V(0, 0.52, 0.50), BRIDGE_B = V(0, 0.35, 0.67);
const CHEEK = V(0.40, 0.24, 0.16), CHEEK_R = V(0.29, 0.25, 0.30);
const SOCKET = V(0.25, 0.46, 0.70);
const m = V(0, 0, 0);
function headSdf(p) {
  m.set(Math.abs(p.x), p.y, p.z);
  let d = smin(sdEllipsoid(m, HEAD.center, HEAD.radii), sdEllipsoid(m, CHEEK, CHEEK_R), 0.16);
  d = smin(d, sdCapsule(m, BRIDGE_A, BRIDGE_B, 0.10, 0.085), 0.12);
  d = smin(d, sdEllipsoid(m, MUZZLE, MUZZLE_R), 0.10);
  return smax(d, 0.115 - m.distanceTo(SOCKET), 0.07);
}
// Front surface depth at (x, y).
function frontZ(x, y) {
  const p = V(x, y, 1.2);
  while (p.z > 0 && headSdf(p) > 0) p.z -= 0.002;
  return p.z;
}

// Mouth: a short line under the nose, then a soft smile to each side.
const mouthY = (ax) => 0.215 - 0.030 * Math.sin(Math.min(1, ax / 0.085) * Math.PI * 0.6) + 0.9 * Math.max(0, ax - 0.07) ** 1.5;
const MOUTH_W = 0.145;

// ---------- paint ----------
// Cheap smooth ragged noise for marking borders.
const ragged = (p) => 0.5 * Math.sin(p.x * 31 + p.y * 17) * Math.sin(p.y * 37 - p.z * 23) + 0.5 * Math.sin(p.x * 61 - p.z * 47) * Math.sin(p.y * 71 + p.x * 13);
const ell = (x, y, cx, cy, rx, ry) => Math.hypot((x - cx) / rx, (y - cy) / ry);

function paintHead(g, C) {
  const tmp = new THREE.Color();
  paintFur(g, (p, n, c) => {
    const w = ragged(p), ax = Math.abs(p.x), front = smooth(0.0, 0.25, p.z + 0.03 * w);
    const dEye = Math.hypot(ax - EYE.x, p.y - EYE.y, p.z - EYE.z - 0.06), dNose = p.distanceTo(NOSE);
    // Rust base: brighter crown, deeper towards the nape and under the jaw.
    c.copy(C.rust).lerp(C.ochre, 0.28 * smooth(0.6, 0.95, p.y) * smooth(-0.3, 0.2, p.z));
    c.lerp(C.rustDark, 0.3 * smooth(0.15, -0.1, p.y) + 0.25 * smooth(0.0, 0.10, 0.10 - ax) * smooth(0.45, 0.6, p.y) * front);
    // Pale bridge running up from the muzzle between the eyes.
    c.lerp(C.ochre, 0.55 * front * smooth(0.13, 0.05, ax + 0.02 * w) * smooth(0.62, 0.42, p.y) * smooth(0.25, 0.35, p.y));
    const muzzle = smooth(1.12, 0.9, ell(ax, p.y, 0, 0.235, 0.255, 0.19) + 0.06 * w) * smooth(0.25, 0.4, p.z);
    const cheek = smooth(1.15, 0.85, ell(ax, p.y, 0.57, 0.30, 0.17, 0.19) + 0.16 * w) * smooth(-0.14, 0.04, p.z + 0.04 * w);
    const brow = smooth(1.2, 0.8, ell(ax - 0.25 * (p.y - 0.66), p.y, 0.235, 0.655, 0.115, 0.062) + 0.15 * w) * front;
    c.lerp(C.cream, Math.max(muzzle, cheek, 0.95 * brow));
    // Tear band: from the eye down and out to the jaw.
    const k = Math.min(1, Math.max(0, (0.44 - p.y) / 0.46)), bandX = 0.275 + 0.085 * k + 0.05 * k * k;
    const band = smooth(0.030, -0.030, Math.abs(ax - bandX) - (0.055 + 0.045 * k) + 0.018 * w) * smooth(0.50, 0.42, p.y) * front;
    c.lerp(tmp.copy(C.rustDark).lerp(C.dark, 0.25), band * 0.95);
    c.lerp(C.dark, 0.85 * smooth(0.145, 0.112, dEye + 0.006 * w));   // eye rim
    c.lerp(C.dark, 0.7 * smooth(0.085, 0.06, dNose));               // skin round the nose
    const dMouth = p.z > 0.5 ? (ax < MOUTH_W ? Math.abs(p.y - mouthY(ax)) : 1) : 1;
    c.lerp(C.dark, 0.35 * smooth(0.022, 0.006, dMouth));

    // Length: short on the face, long on cheeks and nape, bare at eyes, nose and mouth.
    const face = smooth(0.22, 0.5, p.z) * smooth(0.45, 0.2, ax);
    let len = 0.085 + 0.02 * smooth(0.1, -0.35, p.z);
    len += 0.085 * smooth(0.36, 0.58, ax) * smooth(0.55, 0.3, p.y) * smooth(-0.3, 0.0, p.z);
    len += (0.028 - len) * face;
    len += (0.02 - len) * smooth(0.48, 0.6, p.z) * smooth(0.28, 0.2, ax) * smooth(0.45, 0.38, p.y);
    len *= smooth(0.118, 0.26, dEye) * smooth(0.055, 0.12, dNose);
    return len * (0.25 + 0.75 * smooth(0.008, 0.03, dMouth));
  });
  // Comb: away from the nose, along the skin, sweeping down on the cheeks.
  const P = g.attributes.position, N = g.attributes.normal, comb = new Float32Array(P.count * 3);
  const p = V(0, 0, 0), n = V(0, 0, 0), d = V(0, 0, 0);
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
    d.copy(p).sub(NOSE).normalize();
    d.y -= 0.5 * smooth(0.3, 0.55, Math.abs(p.x)) * smooth(0.7, 0.3, p.y);
    d.addScaledVector(n, -d.dot(n)); if (d.lengthSq() > 1) d.normalize();
    d.multiplyScalar(0.75).toArray(comb, i * 3);
  }
  g.setAttribute('furComb', new THREE.BufferAttribute(comb, 3));
  return g;
}

// ---------- pieces ----------
// A cupped leaf: convex back, hollow front, rounded rim and a soft point. Pivot at the base.
function earGeometry(C) {
  let g = new THREE.IcosahedronGeometry(1, 15);
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-5);
  const P = g.attributes.position, uvw = P.array.slice();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r2 = Math.min(1, x * x + y * y), s = Math.sqrt(1 - r2);
    const taper = 1 - 0.46 * Math.max(0, y + 0.25) ** 1.5 * 0.8;
    const depth = z > 0 ? -0.115 * (1 - r2) + 0.035 * s : -0.15 * s;
    P.setXYZ(i, x * 0.205 * taper, 0.15 + y * 0.215, depth + 0.05 * x * x - 0.02 * y);
  }
  g.computeVertexNormals();
  let i = 0;
  const comb = new Float32Array(P.count * 3);
  paintFur(g, (p, n, c) => {
    const x = uvw[i * 3], y = uvw[i * 3 + 1], z = uvw[i * 3 + 2], r = Math.hypot(x, y), w = ragged(p);
    const inside = z > 0 ? smooth(0.86, 0.6, r + 0.06 * w) : 0, back = smooth(0.1, -0.45, z + 0.1 * w);
    c.copy(C.cream).lerp(C.earIn, inside * 0.85).lerp(C.rustDark, back * 0.85);
    // Rim fur fans outwards, inner fur lifts up and out of the cup.
    comb.set(z > 0 && r < 0.8 ? [x * 0.3, 0.75, 0.25] : [x * 0.5, 0.35 + y * 0.45, 0], i * 3);
    i++;
    return z > 0 ? 0.035 + 0.06 * smooth(0.62, 0.95, r) + 0.05 * smooth(-0.1, -0.7, y) : 0.06;
  });
  g.setAttribute('furComb', new THREE.BufferAttribute(comb, 3));
  return g;
}

// Half a sphere, pole up, hinged on its x axis: turning it closes it over the eye.
function lidGeometry(C, upper) {
  const R = EYE_R + (upper ? 0.006 : 0.004), g = mergeVertices(new THREE.SphereGeometry(R, 32, 11, 0, Math.PI * 2, 0, Math.PI / 2).deleteAttribute('uv'), 1e-5);
  if (!upper) g.rotateX(Math.PI);
  return paintFur(g, (p, n, c) => {
    const e = Math.abs(p.y) / R; // 0 at the lid edge
    c.copy(C.rust).lerp(C.rustDark, 0.5).lerp(C.dark, smooth(0.34, 0.12, e));
    return 0.014 * smooth(0.08, 0.35, e);
  });
}

// Adds a soft fake reflection (sky window + ground bounce), so wet things shine under any light rig.
function wet(mat, strength, extra = '') {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 wv = normalize(vViewPosition), wr = reflect(-wv, normal);
        float wf = pow(1. - max(dot(normal, wv), 0.), 3.);
        float key = smoothstep(.945, .975, dot(wr, normalize(vec3(.42, .62, .66))));
        float fill = smoothstep(.975, .99, dot(wr, normalize(vec3(-.55, -.5, .67))));
        vec3 sky = (wr * mat3(viewMatrix)).y * vec3(.10, .12, .13) + vec3(.07, .075, .08);
        totalEmissiveRadiance += ${strength.toFixed(2)} * (vec3(1.5, 1.42, 1.3) * key + vec3(.16, .17, .18) * fill + max(sky, 0.) * (.06 + 2. * wf));`);
  };
  return mat;
}

function noseGeometry() {
  const a = V(0.030, 0.012, 0), ra = V(0.052, 0.036, 0.042), b = V(0, -0.018, 0.004), rb = V(0.036, 0.036, 0.038);
  const h0 = V(0.034, -0.006, 0.044), h1 = V(0.062, 0.004, 0.018), q = V(0, 0, 0);
  return sdfBlob((p) => {
    q.set(Math.abs(p.x), p.y, p.z);
    return smax(smin(sdEllipsoid(q, a, ra), sdEllipsoid(q, b, rb), 0.03), -sdCapsule(q, h0, h1, 0.011, 0.005), 0.010);
  }, V(0, 0, 0), { detail: 13, radius: 0.12 });
}

function mouthGeometry() {
  const at = (x, y) => V(x, y, frontZ(x, y) + 0.007), lines = [[], [], []];
  for (let i = 0; i <= 8; i++) lines[0].push(at(0, 0.312 + (mouthY(0) - 0.312) * i / 8));
  for (let i = 0; i <= 14; i++) for (const s of [1, -1]) { const ax = MOUTH_W * i / 14; lines[s > 0 ? 1 : 2].push(at(ax * s, mouthY(ax))); }
  return mergeGeometries(lines.map((l) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), 24, 0.0065, 6)));
}

function whiskerGeometry(side) {
  const out = [];
  for (let k = 0; k < 7; k++) {
    const row = k % 3, y = 0.30 - 0.036 * row + 0.01 * rnd(k, 31), x = 0.125 + 0.013 * (k % 2) + 0.012 * row;
    const a = V(x * side, y, frontZ(x * side, y) - 0.01), len = 0.34 + 0.16 * rnd(k, 32), up = 0.10 - 0.12 * row + 0.05 * drift(k, 33);
    const b = a.clone().add(V(side * len * 0.55, up * 0.6 + 0.02, 0.07)), e = a.clone().add(V(side * len, up - 0.07, -0.06 - 0.05 * rnd(k, 34)));
    const curve = new THREE.QuadraticBezierCurve3(a, b, e), g = new THREE.TubeGeometry(curve, 14, 0.0034, 5);
    const P = g.attributes.position, c = V(0, 0, 0), p = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) { // taper to a point
      const u = Math.floor(i / 6) / 14; curve.getPointAt(u, c);
      p.fromBufferAttribute(P, i).sub(c).multiplyScalar(1 - 0.85 * u).add(c); P.setXYZ(i, p.x, p.y, p.z);
    }
    out.push(g);
  }
  return mergeGeometries(out);
}

// ---------- motion (pure functions of time) ----------
const pulse = (x) => (x < 0 || x > 0.34 ? 0 : x < 0.075 ? smooth(0, 0.075, x) : 1 - smooth(0.11, 0.34, x));
function blink(t) {
  const L = 3.3, i = Math.floor(t / L), x = t - i * L - 0.5 - 1.9 * rnd(i, 11);
  return Math.max(pulse(x), rnd(i, 12) > 0.72 ? pulse(x - 0.36) : 0);
}
function glance(t, seed, range) { // quick jumps between resting directions
  const L = 1.9, i = Math.floor(t / L), k = smooth(0, 0.09, t - i * L);
  const a = drift(i - 1, seed), b = drift(i, seed);
  return range * (a * Math.abs(a) * (1 - k) + b * Math.abs(b) * k);
}
function twitch(t, seed) {
  const L = 2.7, u = t + seed * 1.37, i = Math.floor(u / L), x = u - i * L - 1.5 * rnd(i, seed);
  return x < 0 || rnd(i, seed + 5) < 0.45 ? 0 : Math.exp(-7 * x) * Math.sin(24 * x) * smooth(1.1, 0.7, x);
}
function sniff(t) {
  const L = 5.3, i = Math.floor(t / L), x = t - i * L - 0.8 - 2.5 * rnd(i, 23);
  return x < 0 || x > 1 ? 0 : Math.sin(Math.PI * x) * (0.5 - 0.5 * Math.cos(x * Math.PI * 10));
}

export function createHead(ctx) {
  const root = new THREE.Group(); root.name = 'headPart'; ctx.joints.head.add(root);
  const C = {}; for (const k of ['rust', 'rustDark', 'ochre', 'cream', 'dark']) C[k] = new THREE.Color(COLORS[k]);
  C.earIn = C.rustDark.clone().lerp(C.dark, 0.45);

  root.add(createFur(ctx, paintHead(sdfBlob(headSdf, HEAD.center, { detail: 40, radius: 1.1 }), C)));

  // Eyes: warm iris round a large pupil, under two furry lids.
  const eyeMat = wet(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12 }), 1, `
    float er = acos(clamp(normalize(vObj).z, -1., 1.));
    vec3 iris = mix(vec3(.13, .046, .014), vec3(.035, .012, .005), smoothstep(.5, .9, er));
    iris *= .85 + .15 * sin(atan(vObj.y, vObj.x) * 38.);
    diffuseColor.rgb = mix(vec3(.004, .003, .003), iris, smoothstep(.50, .62, er));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008, .004, .003), smoothstep(.80, .95, er));`);
  const eyeGeo = new THREE.SphereGeometry(EYE_R, 32, 24), upGeo = lidGeometry(C, true), lowGeo = lidGeometry(C, false);
  const earGeo = earGeometry(C), eyes = [], ears = [];
  for (const s of [1, -1]) {
    const g = new THREE.Group(); g.position.set(EYE.x * s, EYE.y, EYE.z); g.rotation.set(-0.04, 0.30 * s, 0.10 * s, 'YXZ');
    const ball = new THREE.Mesh(eyeGeo, eyeMat), furry = { shells: 8, density: 90 };
    const up = createFur(ctx, upGeo, furry), low = createFur(ctx, lowGeo, furry);
    g.add(ball, up, low); root.add(g); eyes.push({ ball, up, low });

    const ear = new THREE.Group(), mesh = createFur(ctx, earGeo);
    ear.position.set(0.415 * s, 0.775, 0.03); ear.add(mesh); root.add(ear);
    ears.push({ ear, s, seed: s > 0 ? 41 : 43 });
  }

  const nose = new THREE.Mesh(noseGeometry(), wet(new THREE.MeshStandardMaterial({ color: COLORS.nose, roughness: 0.3 }), 0.45));
  nose.castShadow = true; root.add(nose);
  root.add(new THREE.Mesh(mouthGeometry(), new THREE.MeshStandardMaterial({ color: COLORS.dark, roughness: 0.6 })));
  const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.5 });
  const whiskers = [1, -1].map((s) => { const w = new THREE.Mesh(whiskerGeometry(s), whiskerMat); root.add(w); return w; });

  function update({ time: t }) {
    const b = blink(t), gx = glance(t, 13, 0.30), gy = glance(t + 0.02, 14, 0.14), sn = sniff(t);
    const relax = 0.05 * drift(t * 0.4, 15);
    for (let i = 0; i < 2; i++) {
      const e = eyes[i];
      e.ball.rotation.set(-gy, gx, 0);
      e.up.rotation.x = -0.82 - 0.5 * gy + relax + b * (1.13 + 0.5 * gy - relax); // edge angle: open .. closed
      e.low.rotation.x = 0.78 - 0.2 * gy - b * (0.52 - 0.2 * gy);
      const { ear, s, seed } = ears[i], w = twitch(t, seed);
      ear.rotation.set(-0.10 + 0.10 * w + 0.04 * drift(t * 0.5, seed), s * (0.28 + 0.45 * w + 0.10 * drift(t * 0.33, seed + 1)), -s * (0.50 + 0.16 * w), 'ZYX');
      whiskers[i].rotation.set(0, s * 0.05 * sn, s * (0.03 * sn + 0.008 * drift(t * 0.8, 17)));
    }
    nose.position.set(0, NOSE.y + 0.007 * sn + 0.001 * breath(t), NOSE.z + 0.002 * sn);
    nose.scale.set(1 + 0.05 * sn, 1 - 0.04 * sn, 1);
  }
  update(ctx);
  return { update };
}
