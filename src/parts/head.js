// OWNER: builder-1. Head, face and ears: small living motions (blink, glance, ear twitch, sniff) and the feelings
// in ctx.pose. The skin is cut along the mouth line and shaped by a few sparse morphs (see FIELDS), on the CPU.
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
const mouthProfile = (ax) => Math.max(0, 1 - (ax / MOUTH_W) ** 2) ** 0.6;

// ---------- face morphs ----------
// Each field gives the full-strength shift of a skin point. They work on |x| and are mirrored afterwards.
// `lower` tells the two lips apart, as they lie on the same line when the mouth is shut.
const HINGE = V(0, 0.26, 0.12), JAW = 0.34;
const bump = (x, y, z, cx, cy, cz, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
function jawWeight(x, y, z, lower) {
  if (!lower) return 0;
  const e = Math.hypot(x / 0.21, (y - 0.16) / 0.15, (z - 0.62) / 0.26), k = Math.exp(-(((mouthY(x) - y) / 0.05) ** 2));
  return smooth(1.75, 0.7, e) * (1 - k + k * mouthProfile(x));
}
const COS = Math.cos(JAW) - 1, SIN = Math.sin(JAW);
const FIELDS = {
  open(x, y, z, lower, o) {
    const w = jawWeight(x, y, z, lower), dy = y - HINGE.y, dz = z - HINGE.z;
    const up = lower ? 0 : 0.016 * mouthProfile(x) * bump(0, y, z, 0, mouthY(x), 0.75, 0.07);
    o.set(0, w * (COS * dy - SIN * dz) + up, w * (SIN * dy + COS * dz));
  },
  side(x, y, z, lower, o) { o.set(0.02 * jawWeight(x, y, z, lower), 0, 0); },
  smile(x, y, z, lower, o) { o.set(0.026, 0.055, -0.016).multiplyScalar(bump(x, y, z, 0.15, 0.21, 0.69, 0.085)); },
  cheek(x, y, z, lower, o) { o.set(0.012, 0.045, 0.030).multiplyScalar(bump(x, y, z, 0.30, 0.29, 0.52, 0.12)); },
  puff(x, y, z, lower, o) { o.set(0.034, -0.006, 0.022).multiplyScalar(bump(x, y, z, 0.28, 0.16, 0.50, 0.14)); },
  sad(x, y, z, lower, o) {
    const a = bump(x, y, z, 0.13, 0.62, 0.55, 0.10), b = bump(x, y, z, 0.34, 0.62, 0.48, 0.11);
    o.set(-0.012 * a, 0.055 * a - 0.050 * b, 0.016 * a);
  },
  lift(x, y, z, lower, o) { // a yawn pulls the brows and the upper muzzle up
    o.set(0, 0.040 * bump(x, y, z, 0.22, 0.65, 0.5, 0.15) + 0.022 * bump(x, y, z, 0.07, 0.30, 0.72, 0.11), 0);
  },
};
const FIELD_NAMES = Object.keys(FIELDS);

// Bakes the fields for one geometry. at(i, q) puts the skin point that vertex i follows in q and returns `lower`.
function createMorph(g, at, normals = false) {
  const P = g.attributes.position, n = P.count, base = P.array.slice(), size = normals ? 6 : 3;
  const q = V(0, 0, 0), o = V(0, 0, 0), full = FIELD_NAMES.map(() => new Float32Array(n * 3)), used = [];
  for (let i = 0; i < n; i++) {
    const lower = at(i, q), sx = q.x < 0 ? -1 : 1; let most = 0;
    FIELD_NAMES.forEach((k, f) => {
      FIELDS[k](Math.abs(q.x), q.y, q.z, lower, o); if (k !== 'side') o.x *= sx; // side: both halves go one way
      o.toArray(full[f], i * 3); most = Math.max(most, o.lengthSq());
    });
    if (most > 4e-8) used.push(i);
  }
  let baseN = null, flat = null; const bent = [];
  if (normals) { // change of the mesh normal under each field, added to the smooth original normal
    baseN = g.attributes.normal.array.slice();
    const tmp = new THREE.BufferGeometry(); tmp.setIndex(g.index);
    const normalsOf = (d) => {
      tmp.setAttribute('position', new THREE.BufferAttribute(base.map((v, i) => v + (d ? d[i] : 0)), 3));
      tmp.deleteAttribute('normal'); tmp.computeVertexNormals(); return tmp.attributes.normal.array;
    };
    flat = normalsOf(null); for (const d of full) bent.push(normalsOf(d));
  }
  const idx = Uint32Array.from(used), sum = new Float32Array(idx.length * size), last = new Float32Array(FIELD_NAMES.length);
  const packed = full.map((d, f) => {
    const a = new Float32Array(idx.length * size);
    idx.forEach((v, j) => { for (let c = 0; c < 3; c++) {
      a[j * size + c] = d[v * 3 + c]; if (normals) a[j * size + 3 + c] = bent[f][v * 3 + c] - flat[v * 3 + c];
    } });
    return a;
  });
  P.setUsage(THREE.DynamicDrawUsage); if (normals) g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  return (weights) => {
    let changed = false;
    for (let f = 0; f < last.length; f++) if (Math.abs(weights[f] - last[f]) > 1e-4) changed = true;
    if (!changed) return;
    last.set(weights); sum.fill(0);
    for (let f = 0; f < last.length; f++) {
      const w = last[f], a = packed[f]; if (Math.abs(w) < 1e-4) continue;
      for (let j = 0; j < sum.length; j++) sum[j] += w * a[j];
    }
    const p = P.array, N = normals ? g.attributes.normal.array : null;
    for (let j = 0, k = 0; j < idx.length; j++, k += size) {
      const v = idx[j] * 3;
      p[v] = base[v] + sum[k]; p[v + 1] = base[v + 1] + sum[k + 1]; p[v + 2] = base[v + 2] + sum[k + 2];
      if (N) {
        const x = baseN[v] + sum[k + 3], y = baseN[v + 1] + sum[k + 4], z = baseN[v + 2] + sum[k + 5], l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        N[v] = x * l; N[v + 1] = y * l; N[v + 2] = z * l;
      }
    }
    P.needsUpdate = true; if (N) g.attributes.normal.needsUpdate = true;
  };
}

// Cuts the skin along the mouth line: nearby vertices snap onto it, then the lower lip gets its own copies.
// Returns { geometry, lower } with lower[i] = 1 for skin below the line.
function cutMouth(g) {
  const P = g.attributes.position, N = g.attributes.normal, I = Array.from(g.index.array), n = P.count;
  const on = new Uint8Array(n), side = (i) => (P.getZ(i) > 0.5 && Math.abs(P.getX(i)) < MOUTH_W + 0.06 ? P.getY(i) - mouthY(Math.abs(P.getX(i))) : NaN);
  const snap = (i, x, mark) => { const y = mouthY(Math.abs(x)); P.setXYZ(i, x, y, frontZ(x, y)); on[i] = mark; };
  for (const x of [MOUTH_W, -MOUTH_W]) {
    const y = mouthY(MOUTH_W), z = frontZ(x, y); let best = 0, dist = 9;
    for (let i = 0; i < n; i++) { const d = Math.hypot(P.getX(i) - x, P.getY(i) - y, P.getZ(i) - z); if (d < dist) { dist = d; best = i; } }
    snap(best, x, 2);
  }
  for (let t = 0; t < I.length; t++) {
    const a = I[t], b = I[t % 3 === 2 ? t - 2 : t + 1], sa = side(a), sb = side(b);
    if (on[a] || on[b] || !(sa * sb < 0)) continue;
    if (Math.abs(P.getX(a) + (P.getX(b) - P.getX(a)) * sa / (sa - sb)) >= MOUTH_W) continue;
    const i = Math.abs(sa) < Math.abs(sb) ? a : b, lim = MOUTH_W - 0.004;
    snap(i, Math.min(lim, Math.max(-lim, P.getX(i))), 1);
  }
  const copy = new Map(), pos = Array.from(P.array), nor = Array.from(N.array);
  for (let t = 0; t < I.length; t += 3) {
    let s = 0; for (let k = 0; k < 3; k++) if (!on[I[t + k]]) s += side(I[t + k]) || 0;
    if (s >= 0) continue;
    for (let k = 0; k < 3; k++) {
      const i = I[t + k]; if (on[i] !== 1) continue;
      if (!copy.has(i)) { copy.set(i, pos.length / 3); for (let c = 0; c < 3; c++) { pos.push(P.array[i * 3 + c]); nor.push(N.array[i * 3 + c]); } }
      I[t + k] = copy.get(i);
    }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setIndex(I);
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  const lower = new Uint8Array(pos.length / 3);
  for (let i = 0; i < lower.length; i++) lower[i] = i >= n || (!on[i] && P.getY(i) < mouthY(Math.abs(P.getX(i)))) ? 1 : 0;
  return { geometry, lower };
}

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
function wet(mat, strength, mood, extra = '') {
  mat.customProgramCacheKey = () => `wet${strength}${extra}`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mood);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; uniform float uHappy, uShine;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 wv = normalize(vViewPosition), wr = reflect(-wv, normal);
        float wf = pow(1. - max(dot(normal, wv), 0.), 3.);
        float key = smoothstep(.945 - .022 * uHappy, .975 - .022 * uHappy, dot(wr, normalize(vec3(.42, .62, .66))));
        float fill = smoothstep(.975 - .02 * uHappy, .99 - .02 * uHappy, dot(wr, normalize(vec3(-.55, -.5, .67))));
        vec3 sky = (wr * mat3(viewMatrix)).y * vec3(.10, .12, .13) + vec3(.07, .075, .08);
        totalEmissiveRadiance += uShine * ${strength.toFixed(2)} * (vec3(1.5, 1.42, 1.3) * key + vec3(.16, .17, .18) * (1. + 3. * uHappy) * fill + max(sky, 0.) * (.06 + 2. * wf));`);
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

// Lip lines. The smile is there twice, once for each lip; shut, the two coincide.
function lipGeometry() {
  const at = (x, y) => V(x, y, frontZ(x, y) + 0.007), philtrum = [], right = [], left = [];
  for (let i = 0; i <= 8; i++) philtrum.push(at(0, 0.312 + (mouthY(0) - 0.312) * i / 8));
  for (let i = 0; i <= 14; i++) { const ax = MOUTH_W * i / 14; right.push(at(ax, mouthY(ax))); left.push(at(-ax, mouthY(ax))); }
  const lines = [philtrum, right, left, right, left].map((l) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), 24, 0.0065, 6));
  const perLine = lines[0].attributes.position.count;
  return { geometry: mergeGeometries(lines), lower: (i) => (i >= perLine * 3 ? 1 : 0) };
}

const tint = (g, r, gr, b) => {
  const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set([r, gr, b], i);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g;
};
// The pocket behind the lips. Shut, it is a flat slit hidden in the head.
function cavity() {
  const U = 28, W = 12, pos = [], col = [], idx = [], lip = [], row = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= W; j++) {
    const x = MOUTH_W * 0.99 * (2 * i / U - 1), v = j / W, y = mouthY(Math.abs(x)), z = frontZ(x, y) - 0.002;
    const deep = Math.sin(Math.PI * v) ** 0.7 * mouthProfile(Math.abs(x)) ** 0.5;
    pos.push(x, y, z - 0.2 * deep); lip.push(V(x, y, z)); row.push(smooth(0.1, 0.9, v));
    const k = 1 - 0.85 * deep; col.push(0.20 * k + 0.012, 0.035 * k + 0.003, 0.035 * k + 0.003);
    if (i < U && j < W) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setIndex(idx);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return { geometry, lip, row };
}
function createPocket({ geometry: g, lip, row }) {
  const P = g.attributes.position, base = P.array.slice(), o = V(0, 0, 0), u = V(0, 0, 0);
  const d = FIELD_NAMES.map((k) => Float32Array.from(lip.flatMap((q, i) => {
    const sx = q.x < 0 ? -1 : 1, ax = Math.abs(q.x);
    FIELDS[k](ax, q.y, q.z, 0, u); FIELDS[k](ax, q.y, q.z, 1, o); u.lerp(o, row[i]);
    return [k === 'side' ? u.x : u.x * sx, u.y, u.z];
  })));
  const apply = (weights) => {
    P.array.set(base);
    for (let f = 0; f < d.length; f++) { const w = weights[f]; if (w) for (let i = 0; i < base.length; i++) P.array[i] += w * d[f][i]; }
    P.needsUpdate = true;
  };
  apply(FIELD_NAMES.map((k) => (k === 'open' ? 1 : 0))); g.computeVertexNormals(); // normals of the open mouth are fine throughout
  return apply;
}
const tooth = (x, y, z, h, r) => tint(new THREE.ConeGeometry(r, Math.abs(h), 8).rotateX(h < 0 ? Math.PI : 0).translate(x, y + h / 2, z), 0.9, 0.84, 0.70);
function upperTeeth() {
  const out = []; // two small canines and a row of tiny front teeth
  for (const s of [1, -1]) {
    const row = [[0.062, -0.040, 0.0095], [0.034, -0.017, 0.008], [0.020, -0.016, 0.0075], [0.007, -0.016, 0.0075]];
    for (const [x, h, r] of row) { const y = mouthY(x); out.push(tooth(x * s, y + 0.012, frontZ(x, y) - 0.030, h - 0.008, r)); }
  }
  return mergeGeometries(out);
}
function tongueAndTeeth() { // moves with the lower jaw
  const c = V(0, mouthY(0) - 0.022, 0.625), r = V(0.074, 0.024, 0.105);
  const tongue = sdfBlob((p) => sdEllipsoid(p, c, r) + 0.007 * Math.exp(-((p.x / 0.011) ** 2)) * smooth(c.y, c.y + 0.02, p.y), c, { detail: 9, radius: 0.15 });
  const parts = [tint(tongue, 0.78, 0.20, 0.19)];
  for (const s of [1, -1]) { const y = mouthY(0.048); parts.push(tooth(0.048 * s, y - 0.012, frontZ(0.048, y) - 0.026, 0.036, 0.008)); }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

function whiskerGeometry(side) {
  const out = [], roots = [];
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
    out.push(g); for (let i = 0; i < P.count; i++) roots.push(a);
  }
  return { geometry: mergeGeometries(out), roots };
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

// Dust: greyer, browner fur with darker smudges. Returns set(amount).
function createDirt(g) {
  const col = g.attributes.color, P = g.attributes.position, clean = col.array.slice(), dirty = clean.slice(); let last = 0;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = i * 3;
    const n = Math.sin(x * 9 + 2.1 * Math.sin(y * 7 + 1)) * Math.sin(y * 11 + 1.7 * Math.sin(z * 8)) * Math.cos(z * 7 + 1.3 * Math.sin(x * 6 + 2));
    const spot = 0.62 * smooth(0.10, 0.45, n + 0.12 * ragged({ x, y, z })), grey = 0.3 * clean[k] + 0.6 * clean[k + 1] + 0.1 * clean[k + 2];
    const dust = [0.17, 0.085, 0.055];
    for (let c = 0; c < 3; c++) { const dull = (clean[k + c] * 0.62 + grey * 0.38) * 0.74 + dust[c] * 0.12; dirty[k + c] = dull + (dust[c] - dull) * spot; }
  }
  return (amount) => {
    if (Math.abs(amount - last) < 0.015 && !(amount < 0.002 && last)) return;
    last = amount < 0.002 ? 0 : amount;
    for (let i = 0; i < clean.length; i++) col.array[i] = clean[i] + (dirty[i] - clean[i]) * last;
    col.needsUpdate = true;
  };
}

const CHEW = 2 * Math.PI * 2.6, mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createHead(ctx) {
  const root = new THREE.Group(); root.name = 'headPart'; ctx.joints.head.add(root);
  const C = {}; for (const k of ['rust', 'rustDark', 'ochre', 'cream', 'dark']) C[k] = new THREE.Color(COLORS[k]);
  C.earIn = C.rustDark.clone().lerp(C.dark, 0.45);

  const mood = { uHappy: { value: 0 }, uShine: { value: 1 } }, weights = new Float32Array(FIELD_NAMES.length);
  const { geometry: skin, lower } = cutMouth(sdfBlob(headSdf, HEAD.center, { detail: 40, radius: 1.1 }));
  root.add(createFur(ctx, paintHead(skin, C)));
  const morphs = [createMorph(skin, (i, q) => { q.fromBufferAttribute(skin.attributes.position, i); return lower[i]; }, true)];

  // Eyes: warm iris round a large pupil, under two furry lids.
  const eyeMat = wet(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12 }), 1, mood, `
    float er = acos(clamp(normalize(vObj).z, -1., 1.));
    vec3 iris = mix(vec3(.13, .046, .014), vec3(.035, .012, .005), smoothstep(.5, .9, er));
    iris *= (1. + 1.2 * uHappy) * (.85 + .15 * sin(atan(vObj.y, vObj.x) * 38.));
    diffuseColor.rgb = mix(vec3(.004, .003, .003), iris, smoothstep(.50 + .05 * uHappy, .62 + .05 * uHappy, er));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008, .004, .003), smoothstep(.80, .95, er));`);
  const eyeGeo = new THREE.SphereGeometry(EYE_R, 32, 24), upGeo = lidGeometry(C, true), lowGeo = lidGeometry(C, false);
  const earGeo = earGeometry(C), eyes = [], ears = [];
  for (const s of [1, -1]) {
    const g = new THREE.Group(); g.position.set(EYE.x * s, EYE.y, EYE.z); g.rotation.set(-0.04, 0.30 * s, 0.10 * s, 'YXZ');
    const ball = new THREE.Mesh(eyeGeo, eyeMat), furry = { shells: 8, density: 90 };
    const up = createFur(ctx, upGeo, furry), low = createFur(ctx, lowGeo, furry);
    g.add(ball, up, low); root.add(g); eyes.push({ group: g, ball, up, low });

    const ear = new THREE.Group(), mesh = createFur(ctx, earGeo);
    ear.position.set(0.415 * s, 0.775, 0.03); ear.add(mesh); root.add(ear);
    ears.push({ ear, s, seed: s > 0 ? 41 : 43 });
  }

  const nose = new THREE.Mesh(noseGeometry(), wet(new THREE.MeshStandardMaterial({ color: COLORS.nose, roughness: 0.3 }), 0.7, mood));
  nose.castShadow = true; root.add(nose);
  const lips = lipGeometry();
  root.add(new THREE.Mesh(lips.geometry, new THREE.MeshStandardMaterial({ color: COLORS.dark, roughness: 0.6 })));
  morphs.push(createMorph(lips.geometry, (i, q) => { q.fromBufferAttribute(lips.geometry.attributes.position, i); return lips.lower(i); }));

  // Inside of the mouth: only drawn while it is open.
  const mouthMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide });
  const inside = new THREE.Group(), pocket = cavity(), jaw = new THREE.Group(); root.add(inside);
  const morphPocket = createPocket(pocket), tongue = new THREE.Mesh(tongueAndTeeth().translate(0, -HINGE.y, -HINGE.z), mouthMat);
  const teeth = new THREE.Mesh(upperTeeth(), mouthMat);
  jaw.position.copy(HINGE); jaw.add(tongue); inside.add(new THREE.Mesh(pocket.geometry, mouthMat), teeth, jaw);
  const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.5 });
  const whiskers = [1, -1].map((s) => {
    const { geometry, roots } = whiskerGeometry(s), w = new THREE.Mesh(geometry, whiskerMat); root.add(w);
    morphs.push(createMorph(geometry, (i, q) => { q.copy(roots[i]); return 0; })); return w;
  });
  const dirts = [createDirt(skin), createDirt(earGeo)], lipZ = frontZ(0, mouthY(0)), { head, chest } = ctx.joints;

  function update({ time: t, pose, anchors }) {
    const { happy, bliss, tired, yawn, chew, sleep, look } = pose, droop = pose.earDroop, calm = 1 - 0.85 * sleep;
    const b = blink(t), sn = sniff(t) * calm * (1 - yawn), relax = 0.05 * drift(t * 0.4, 15);

    // Gaze: the part of the wanted direction that the head has not turned to yet, so the eyes arrive first.
    const quick = (1 - 0.6 * tired) * (1 - look);
    const gx = mix(glance(t, 13, 0.30) * quick, clamp(pose.lookYaw - head.rotation.y - chest.rotation.y, -0.38, 0.38), look);
    const gy = mix(glance(t + 0.02, 14, 0.14) * quick, clamp(head.rotation.x + chest.rotation.x - pose.lookPitch, -0.30, 0.26), look);

    // Lids: `shut` is how far they are closed, `seam` where they meet (above the middle for a smiling eye).
    const shut = 1 - (1 - b) * (1 - clamp(Math.max(pose.eyesClosed, bliss, 0.45 * tired, yawn), 0, 1));
    const seam = -0.72 * bliss * (1 - yawn), top = -0.82 - 0.5 * gy + relax - 0.13 * happy + 0.16 * droop;
    const size = 1 + 0.10 * happy * (1 - shut);
    for (let i = 0; i < 2; i++) {
      const e = eyes[i], { ear, s, seed } = ears[i];
      e.group.scale.setScalar(size);
      e.ball.rotation.set(-gy, gx - 0.08 * s * look, 0);
      e.up.rotation.set(mix(top, 0.31 + seam, shut), 0, s * 0.24 * droop * (1 - bliss));
      e.low.rotation.x = mix(0.78 - 0.2 * gy - 0.14 * happy, 0.26 + seam, shut);

      const w = twitch(t, seed) * calm + 0.7 * bliss * twitch(t * 1.3 + 0.9, seed + 11), perk = happy * (1 - droop);
      ear.rotation.set(
        -0.10 + 0.10 * w + 0.04 * drift(t * 0.5, seed) + 0.10 * perk - 0.42 * droop - 0.22 * yawn,
        s * (0.28 + 0.45 * w + 0.10 * drift(t * 0.33, seed + 1) - 0.12 * perk + 0.42 * bliss + 0.40 * droop),
        -s * (0.50 + 0.16 * w - 0.14 * perk + 0.20 * bliss + 1.02 * droop + 0.22 * yawn), 'ZYX');
      ear.position.set((0.415 + 0.015 * droop) * s, 0.775 - 0.055 * droop, 0.03 - 0.01 * droop); // keeps the base in the fur
      whiskers[i].rotation.set(0, s * 0.05 * sn, s * (0.03 * sn + 0.008 * drift(t * 0.8, 17) + 0.05 * happy - 0.07 * droop));
    }

    // Mouth and face shape, in the order of FIELDS: open, side, smile, cheek, puff, sad, lift.
    const beat = Math.sin(CHEW * t), open = clamp(Math.max(0.66 * pose.mouthOpen, yawn) + chew * (0.10 + 0.09 * beat), 0, 1);
    weights[0] = open;
    weights[1] = chew * Math.sin(CHEW * 0.5 * t);
    weights[2] = (Math.max(1.25 * happy, 1.1 * bliss) - 0.85 * droop * (1 - bliss)) * (1 - 0.7 * open);
    weights[3] = Math.max(0.55 * happy, bliss, 0.8 * yawn);
    weights[4] = chew * (0.55 + 0.45 * Math.sin(CHEW * t + 1.2));
    weights[5] = droop * (1 - bliss);
    weights[6] = yawn + 0.35 * happy;
    for (let i = 0; i < morphs.length; i++) morphs[i](weights);
    inside.visible = open > 0.004;
    if (inside.visible) {
      morphPocket(weights);
      jaw.position.x = 0.02 * weights[1]; jaw.rotation.x = JAW * open; teeth.position.y = 0.014 * open + 0.02 * yawn;
      tongue.rotation.x = -0.05 * yawn; tongue.position.z = 0.012 * yawn;
    }

    nose.position.set(0, NOSE.y + 0.007 * sn + 0.001 * breath(t) + 0.018 * weights[6], NOSE.z + 0.002 * sn);
    nose.scale.set(1 + 0.05 * sn + 0.06 * yawn, 1 - 0.04 * sn, 1);
    mood.uHappy.value = happy; mood.uShine.value = 1 - 0.72 * pose.night;
    for (let i = 0; i < 2; i++) dirts[i](pose.dirt);
    head.localToWorld(anchors.mouth.set(0, mouthY(0) - 0.03 * pose.mouthOpen, lipZ + 0.05));
  }
  update(ctx);
  return { update };
}
