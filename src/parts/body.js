// OWNER: builder-2. Torso, legs and paws: one smooth skin meshed from a single distance field, so shoulders and
// thighs flow into the torso, then moved on the CPU by breathing, the chest joint, and the hind feet and toes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRANCH, COLORS, FRONT_PAW, HIND_FOOT, JOINTS, NECK_RADIUS, SHOULDER } from '../shared/constants.js';
import { sdEllipsoid, sdCapsule, smin, paintFur } from '../shared/geo.js';
import { createFur } from '../shared/fur.js';
import { breath, drift } from '../shared/life.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const CELL = 0.0165;

// ---- shape (pelvis space; limbs are modelled on +X and mirrored) ----
const branchDist = (p) => Math.hypot(p.y - BRANCH.center.y, p.z - BRANCH.center.z) - BRANCH.radius;
// Point at angle th round the branch (0 = top, + = towards the viewer), h above the bark.
const onBranch = (x, th, h) => V(x, BRANCH.center.y + Math.cos(th) * (BRANCH.radius + h), BRANCH.center.z + Math.sin(th) * (BRANCH.radius + h));

const BELLY = [V(0, 0.42, 0), V(0.54, 0.47, 0.475)], RIBS = [V(0, 0.84, 0.01), V(0.43, 0.42, 0.37)];
const NECK = [V(0, 0.85, 0.02), V(0, JOINTS.chest.y + JOINTS.head.y - 0.06, 0.07)];
const RUMP = [V(0, 0.25, -0.26), V(0.05, 0.22, -0.42)];
const ELBOW = V(0.41, 0.57, 0.31), WRIST = V(FRONT_PAW.x + 0.03, 0.13, 0.425);
const HIP = V(0.33, 0.25, 0.08), KNEE = V(0.44, 0.18, 0.4), ANKLE = V(HIND_FOOT.x, -0.01, 0.56);
const FOOT = V(HIND_FOOT.x, HIND_FOOT.y + 0.01, HIND_FOOT.z - 0.03), FOOT_R = V(0.145, 0.175, 0.085);

const PAW_TH = 0.62, PAW = onBranch(FRONT_PAW.x, PAW_TH, 0.068);
const paw = [[-1.5, 0.22], [-0.5, 0.27], [0.5, 0.27], [1.5, 0.22]].map(([i, d]) => ({
  a: onBranch(FRONT_PAW.x + i * 0.04, PAW_TH + 0.08, 0.06), b: onBranch(FRONT_PAW.x + i * 0.059, PAW_TH + d, 0.038), x: FRONT_PAW.x + i * 0.066, th: PAW_TH + d,
}));
const toes = [-0.98, -0.49, 0, 0.49, 0.98].map((a) => ({
  a: V(FOOT.x + Math.sin(a) * 0.09, FOOT.y + 0.02 + Math.cos(a) * 0.1, FOOT.z),
  b: V(FOOT.x + Math.sin(a) * 0.142, FOOT.y + 0.015 + Math.cos(a) * 0.178, FOOT.z + 0.028),
}));

const q = V(0, 0, 0);
const sdTorso = (p) => smin(
  smin(smin(sdEllipsoid(p, ...BELLY), sdEllipsoid(p, ...RIBS), 0.28), sdCapsule(p, ...NECK, NECK_RADIUS, NECK_RADIUS - 0.04), 0.16),
  sdCapsule(p, ...RUMP, 0.2, 0.15), 0.14);
const sdArm = (p) => { // p.x >= 0
  let d = smin(sdCapsule(p, SHOULDER, ELBOW, 0.165, 0.125), sdCapsule(p, ELBOW, WRIST, 0.125, 0.098), 0.06);
  if (p.y < 0.3) {
    q.set(p.x, Math.hypot(p.y - BRANCH.center.y, p.z - BRANCH.center.z) - BRANCH.radius - 0.066,
      (Math.atan2(p.z - BRANCH.center.z, p.y - BRANCH.center.y) - PAW_TH) * 0.48); // paw, bent round the branch
    d = smin(d, sdEllipsoid(q, PAW_C, PAW_R), 0.08);
    let t = 1; for (const { a, b } of paw) t = smin(t, sdCapsule(p, a, b, 0.04, 0.037), 0.012);
    d = smin(d, t, 0.03);
  }
  return d;
};
const PAW_C = V(FRONT_PAW.x, 0, 0), PAW_R = V(0.118, 0.08, 0.12);
const sdLeg = (p) => {
  let d = smin(sdCapsule(p, HIP, KNEE, 0.26, 0.175), sdCapsule(p, KNEE, ANKLE, 0.175, 0.115), 0.1);
  if (p.z > 0.4) {
    d = smin(d, sdEllipsoid(p, FOOT, FOOT_R), 0.07);
    let t = 1; for (const { a, b } of toes) t = smin(t, sdCapsule(p, a, b, 0.045, 0.043), 0.012);
    d = smin(d, t, 0.03);
  }
  return d;
};
const m = V(0, 0, 0);
function sdBody(p) {
  const torso = sdTorso(p); m.set(Math.abs(p.x), p.y, p.z);
  const high = sstep(0.45, 0.95, p.y), back = 1 - sstep(0.05, 0.42, p.z);
  let d = smin(torso, sdLeg(m), 0.05 + 0.17 * back);
  d = smin(d, sdArm(m), 0.03 + 0.2 * high);
  return Math.max(d, -0.02 - branchDist(p)); // squashed flat where it rests on the branch
}

// ---- surface nets: one vertex per crossed cell, then pulled onto the surface ----
function meshBody() {
  const lo = V(-0.76, -0.36, -0.68), hi = V(0.76, 1.6, 0.84), K = 4;
  const N = ['x', 'y', 'z'].map((a) => Math.ceil((hi[a] - lo[a]) / CELL / K) * K + 1), [nx, ny, nz] = N;
  const f = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k), p = V(0, 0, 0);
  const at = (i, j, k) => sdBody(p.set(lo.x + i * CELL, lo.y + j * CELL, lo.z + k * CELL));
  for (let k = 0; k < nz - 1; k += K) for (let j = 0; j < ny - 1; j += K) for (let i = 0; i < nx - 1; i += K) {
    const d = at(i + K / 2, j + K / 2, k + K / 2), far = Math.abs(d) > CELL * K * 1.9;
    for (let c = 0; c < K; c++) for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) f[id(i + a, j + b, k + c)] = far ? d : at(i + a, j + b, k + c);
  }
  const cell = new Int32Array(f.length).fill(-1), P = [], I = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const edge = (a, b, c, A, B, C) => {
      const u = f[id(i + a, j + b, k + c)], v = f[id(i + A, j + B, k + C)];
      if (u < 0 !== v < 0) { const t = u / (u - v); sx += a + (A - a) * t; sy += b + (B - b) * t; sz += c + (C - c) * t; n++; }
    };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (n) { cell[id(i, j, k)] = P.length / 3; P.push(lo.x + (i + sx / n) * CELL, lo.y + (j + sy / n) * CELL, lo.z + (k + sz / n) * CELL); }
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let a = 0; a < 3; a++) {
    const o = id(i, j, k), s = f[o] < 0; if (s === f[o + step[a]] < 0) continue;
    const u = step[(a + 1) % 3], v = step[(a + 2) % 3], A = cell[o], B = cell[o - u], C = cell[o - u - v], D = cell[o - v];
    s ? I.push(A, B, C, A, C, D) : I.push(A, C, B, A, D, C);
  }
  const nor = new Float32Array(P.length), g = V(0, 0, 0);
  const grad = (x, y, z, e) => g.set(sdBody(p.set(x + e, y, z)) - sdBody(p.set(x - e, y, z)), sdBody(p.set(x, y + e, z)) - sdBody(p.set(x, y - e, z)),
    sdBody(p.set(x, y, z + e)) - sdBody(p.set(x, y, z - e))).divideScalar(2 * e);
  for (let o = 0; o < P.length; o += 3) {
    const x = P[o], y = P[o + 1], z = P[o + 2];
    for (let r = 0; r < 2; r++) {
      const d = sdBody(p.set(P[o], P[o + 1], P[o + 2])); grad(P[o], P[o + 1], P[o + 2], 2e-3);
      const s = -d / Math.max(0.3, g.lengthSq());
      P[o] += g.x * s; P[o + 1] += g.y * s; P[o + 2] += g.z * s;
    }
    const l = Math.hypot(P[o] - x, P[o + 1] - y, P[o + 2] - z), c = l > CELL * 0.6 ? CELL * 0.6 / l : 1;
    P[o] = x + (P[o] - x) * c; P[o + 1] = y + (P[o + 1] - y) * c; P[o + 2] = z + (P[o + 2] - z) * c;
    grad(P[o], P[o + 1], P[o + 2], 6e-3).normalize().toArray(nor, o);
  }
  const geo = new THREE.BufferGeometry(); geo.setIndex(I);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return geo;
}

// ---- markings ----
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) { // smooth, -1..1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), w = (t) => t * t * (3 - 2 * t), u = w(x - i), v = w(y - j), t = w(z - k);
  let r = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) r += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? t : 1 - t);
  return r * 2 - 1;
}
const isSole = (x, y, z, n) => (z > FOOT.z - 0.02 ? sstep(0.45, 0.75, n.z) * sstep(0.25, 0.31, x) * (y < 0.3 ? 1 : 0) : 0);

function paint(g) {
  const C = (h) => new THREE.Color(h), rust = C(COLORS.rust), rustDark = C(COLORS.rustDark), ochre = C(COLORS.ochre), dark = C(COLORS.dark);
  const brown = C(0x6b3826), sole = C(0xb98a6c), t = V(0, 0, 0), comb = new Float32Array(g.attributes.position.count * 3);
  let i = 0;
  paintFur(g, (p, n, c) => {
    const ax = Math.abs(p.x), rag = noise(p.x * 9, p.y * 5, p.z * 9) * 0.6 + noise(p.x * 26, p.y * 11, p.z * 26) * 0.4, big = noise(p.x * 3, p.y * 3, p.z * 3 + 7);
    m.set(ax, p.y, p.z); const dt = sdTorso(p), da = sdArm(m), dl = sdLeg(m);
    const ang = Math.atan2(ax, p.z + 0.1) + rag * 0.16;
    const front = 1 - sstep(0.82, 1.06, ang);
    const arm = sstep(-0.04, 0.05, dt - da + rag * 0.03) * (1 - sstep(0.8, 1.02, p.y + rag * 0.07));
    const leg = sstep(-0.04, 0.05, dt - dl + rag * 0.03) * sstep(0.14, 0.34, p.z + rag * 0.07 - Math.max(0, p.y - 0.2) * 0.3);
    const k = Math.max(front, arm, leg);
    // Rust: deeper along the spine, lighter on the flanks. Dark: lifted to warm brown on outward faces for form.
    c.copy(rust).lerp(rustDark, 0.35 * (1 - sstep(0.05, 0.3, ax)) * sstep(0, 0.4, -n.z)).lerp(ochre, 0.12 + 0.12 * big);
    t.set(dark.r, dark.g, dark.b);
    const lift = Math.min(1, Math.max(0, 0.06 + 0.1 * big) + 0.85 * Math.max(arm, leg) * sstep(-0.2, 0.9, n.y * 0.6 + n.x * Math.sign(p.x) * 0.5));
    c.lerp(q2.copy(dark).lerp(brown, lift), k);
    const s = isSole(ax, p.y, p.z, n); c.lerp(sole, s * 0.85);

    const pawZone = Math.max(1 - sstep(0.04, 0.2, p.y) * 1, 0) * Math.max(sstep(0.03, -0.02, da), 0);
    const footZone = sstep(0.5, 0.6, p.z) * (dl < da ? 1 : 0);
    let len = 0.1 - 0.012 * front; len += (0.052 - len) * Math.max(arm, leg);
    len += (0.02 - len) * Math.max(pawZone, footZone); len += (0.01 - len) * s;
    len *= 1 + 0.18 * big;
    if (p.y > 1.16) len *= 1 - sstep(1.16, 1.34, p.y);                 // hidden inside the head
    len *= sstep(-0.012, 0.05, branchDist(p));                        // squashed on the bark

    // Comb: down and back on the torso, along the limbs towards the paws.
    if (footZone > 0.5) t.set(0, 0.5, 0.5); else if (dl < dt && dl < da) t.set(0, -0.35, 0.9);
    else if (da < dt) t.set(-0.15 * Math.sign(p.x), -1, 0.1 + 0.7 * pawZone); else t.set(0.1 * Math.sign(p.x), -1, -0.35);
    t.addScaledVector(n, -t.dot(n)).multiplyScalar(0.62).toArray(comb, 3 * i++);
    return len;
  });
  g.setAttribute('furComb', new THREE.BufferAttribute(comb, 3));
}
const q2 = new THREE.Color();

// ---- breathing: offset at full breath ----
function swell(p, out) {
  const belly = Math.exp(-(((p.y - 0.42) / 0.26) ** 2)), chest = Math.exp(-(((p.y - 0.86) / 0.24) ** 2));
  const r = Math.hypot(p.x, p.z) || 1, f = sstep(-0.45, 0.35, p.z), still = sstep(0.1, 0.36, p.y);
  const a = (0.026 * belly + 0.019 * chest) * (0.25 + 0.75 * f) * Math.min(1, r / 0.15) * still;
  const lift = 0.013 * sstep(0.15, 0.42, Math.abs(p.x)) * sstep(0.6, 0.95, p.y) * (1 - sstep(1.0, 1.2, p.y));
  return out.set(p.x / r * a * 0.75, 0.25 * a + lift, p.z / r * a);
}

// ---- bare parts ----
const ball = (c, r, rx = 0, rz = 0) => new THREE.SphereGeometry(1, 20, 14).applyMatrix4(
  new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), r));
function claw(base, dir, bend, len, r) { // small curved cone
  const g = new THREE.ConeGeometry(r, len, 10, 6); g.translate(0, len / 2 - 0.008, 0);
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + (Math.max(0, P.getY(i)) / len) ** 2 * len * 0.4);
  g.computeVertexNormals();
  const y = dir.clone().normalize(), z = bend.clone().addScaledVector(y, -bend.dot(y)).normalize(), x = V(0, 0, 0).crossVectors(y, z);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(base));
}
const soleZ = (x, y) => { let a = 0.85, b = FOOT.z; const p = V(x, y, 0); for (let i = 0; i < 24; i++) { p.z = (a + b) / 2; if (sdLeg(p) < 0) b = p.z; else a = p.z; } return a; };

export function createBody(ctx) {
  const pelvis = ctx.joints.pelvis, geo = meshBody(); paint(geo);
  const P = geo.attributes.position, N = geo.attributes.normal, count = P.count;
  const rest = P.array.slice(), restN = N.array.slice();
  geo.setAttribute('rest', new THREE.BufferAttribute(rest, 3));
  P.setUsage(THREE.DynamicDrawUsage); N.setUsage(THREE.DynamicDrawUsage);
  pelvis.add(createFur(ctx, geo));

  // Breath offsets and the normal change they cause (inverse-transpose of the offset's Jacobian, first order).
  const dP = new Float32Array(count * 3), dN = new Float32Array(count * 3), wChest = new Float32Array(count);
  const p = V(0, 0, 0), n = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), e = 2e-3, axes = ['x', 'y', 'z'];
  const feet = [1, -1].map((s) => ({ s, idx: [], w: [], wt: [] }));
  for (let i = 0; i < count; i++) {
    p.fromArray(rest, i * 3); n.fromArray(restN, i * 3); swell(p, a).toArray(dP, i * 3);
    wChest[i] = sstep(0.5, 1.08, p.y);
    const g = axes.map((k) => { p[k] += e; swell(p, a); p[k] -= 2 * e; swell(p, b); p[k] += e; return -a.sub(b).dot(n) / (2 * e); });
    dN.set(g, i * 3);
    m.set(Math.abs(p.x), p.y, p.z);
    const w = sstep(0.42, 0.6, p.z) * (sdLeg(m) < sdArm(m) ? 1 : 0);
    if (w > 0) { const f = feet[p.x > 0 ? 0 : 1]; f.idx.push(i); f.w.push(w); f.wt.push(sstep(FOOT.y + 0.07, FOOT.y + 0.15, p.y) * sstep(0.55, 0.6, p.z)); }
  }

  // Pads and claws. Feet and toes are groups that turn exactly like the skin around them.
  const skin = new THREE.MeshStandardMaterial({ color: 0xd98f86, roughness: 0.5 });
  const horn = new THREE.MeshStandardMaterial({ color: 0xe6d3b8, roughness: 0.35 });
  const add = (parent, list, mat, off) => {
    const g = mergeGeometries(list); if (off) g.translate(-off.x, -off.y, -off.z);
    const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; parent.add(o);
  };
  const front = [];
  const TOE_Y = FOOT.y + 0.09;
  for (const s of [1, -1]) {
    for (const t of paw) front.push(claw(onBranch(t.x * s, t.th + 0.06, 0.04), V(0, -Math.sin(t.th) * 0.8, Math.cos(t.th)), V(0, -1, -0.2), 0.055, 0.0125));
    const f = feet[s > 0 ? 0 : 1], at = (x, y, dz) => V(x * s, y, soleZ(x, y) + dz);
    f.pivot = V(ANKLE.x * s, ANKLE.y, ANKLE.z); f.toePivot = V(FOOT.x * s, TOE_Y, FOOT.z - 0.02);
    f.foot = new THREE.Group(); f.foot.position.copy(f.pivot); f.toes = new THREE.Group(); f.toes.position.copy(f.toePivot).sub(f.pivot);
    f.foot.add(f.toes); pelvis.add(f.foot);
    const x = FOOT.x, y = FOOT.y;
    add(f.foot, [ball(at(x, y + 0.012, 0), V(0.072, 0.042, 0.02)), ball(at(x - 0.042, y - 0.008, -0.002), V(0.036, 0.036, 0.018)),
      ball(at(x + 0.042, y - 0.008, -0.002), V(0.036, 0.036, 0.018)), ball(at(x, y - 0.1, 0), V(0.04, 0.032, 0.017), 0.3)], skin, f.pivot);
    add(f.toes, toes.map(({ b: t }) => ball(at(t.x, t.y - 0.004, 0), V(0.026, 0.031, 0.015), -0.2)), skin, f.toePivot);
    add(f.toes, toes.map(({ a: r, b: t }) => { const d = V((t.x - r.x) * s, t.y - r.y, 0.03);
      return claw(V(t.x * s, t.y, t.z).addScaledVector(d.clone().normalize(), 0.036), d, V(0, 0, 1), 0.05, 0.0125); }), horn, f.toePivot);
  }
  add(pelvis, front, horn);

  const M = new THREE.Matrix4(), B = new THREE.Matrix4(), rp = P.array, rn = N.array;
  // Now and then: 0 most of the time, a smooth 0..1..0 bump inside a window of each period.
  const now = (t, period, offset, length) => { const x = ((t + offset) % period) / length; return x < 1 ? Math.sin(Math.PI * x) ** 2 : 0; };

  function update({ time: t }) {
    const br = breath(t), chest = ctx.joints.chest; chest.updateMatrix();
    // Chest joint relative to its rest pose, blended in by height: the neck follows the head exactly.
    M.copy(chest.matrix).multiply(B.makeTranslation(-JOINTS.chest.x, -JOINTS.chest.y, -JOINTS.chest.z));
    const [c0, c1, c2, , c4, c5, c6, , c8, c9, c10, , c12, c13, c14] = M.elements;
    for (let i = 0, o = 0; i < count; i++, o += 3) {
      const w = wChest[i], x = rest[o] + dP[o] * br, y = rest[o + 1] + dP[o + 1] * br, z = rest[o + 2] + dP[o + 2] * br;
      rp[o] = x + w * (c0 * x + c4 * y + c8 * z + c12 - x);
      rp[o + 1] = y + w * (c1 * x + c5 * y + c9 * z + c13 - y);
      rp[o + 2] = z + w * (c2 * x + c6 * y + c10 * z + c14 - z);
      const nx = restN[o] + dN[o] * br, ny = restN[o + 1] + dN[o + 1] * br, nz = restN[o + 2] + dN[o + 2] * br, l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      rn[o] = nx * l; rn[o + 1] = ny * l; rn[o + 2] = nz * l;
    }
    for (const f of feet) {
      const k = f.s > 0 ? 0 : 1, swing = now(t, 17, k ? 4 : 11.5, 4.2), wig = now(t, 13, k ? 8.2 : 1.5, 1.8);
      const rx = 0.05 * drift(t * 0.3, 11 + k) + 0.16 * swing * Math.sin(t * 4.2), ry = f.s * (0.13 + 0.03 * k), rz = -f.s * (0.1 + 0.05 * k) + 0.04 * drift(t * 0.25, 14 + k);
      const curl = -0.04 + 0.24 * wig * Math.sin(t * 8);
      f.foot.rotation.set(rx, ry, rz); f.toes.rotation.set(curl, 0, 0);
      for (let j = 0; j < f.idx.length; j++) {
        const o = f.idx[j] * 3, w = f.w[j];
        p.fromArray(rp, o); n.fromArray(rn, o);
        turn(p, n, f.toePivot, curl * f.wt[j], 0, 0); turn(p, n, f.pivot, rx * w, ry * w, rz * w);
        p.toArray(rp, o); n.toArray(rn, o);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  update({ time: 0 });
  return { update };
}

// Same order as Group.rotation ('XYZ': z first, then y, then x).
function turn(p, n, c, rx, ry, rz) {
  p.sub(c); spin(p, rx, ry, rz); p.add(c); spin(n, rx, ry, rz);
}
function spin(v, rx, ry, rz) {
  let { x, y, z } = v, s = Math.sin(rz), c = Math.cos(rz), u = x * c - y * s; y = x * s + y * c; x = u;
  s = Math.sin(ry); c = Math.cos(ry); u = x * c + z * s; z = z * c - x * s; x = u;
  s = Math.sin(rx); c = Math.cos(rx); u = y * c - z * s; z = y * s + z * c; v.set(x, u, z);
}
