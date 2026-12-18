// OWNER: builder-3. The big fluffy ringed tail.
// A centre line is bent by a travelling wave (root fixed, length constant), kept clear of the branch, then skinned
// with twist-free frames. Position, normal and furComb are rewritten every step; `rest` keeps the fur anchored.
import * as THREE from 'three';
import { BRANCH, COLORS, JOINTS, TAIL_CURVE, TAIL_RADIUS } from '../shared/constants.js';
import { drift } from '../shared/life.js';
import { createFur } from '../shared/fur.js';

const RINGS = 150, SIDES = 32;       // about 4.8k vertices
const FUR = 0.21;                    // longest fur
const BANDS = 12;                    // 6 rust + 6 ochre, starting with rust at the root
const LAG = 1.15;                    // seconds for a movement to travel from root to tip
const FLICK_EVERY = 13, FLICK_TIME = 1.5;

const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
// Smooth value noise in -1..1; x wraps every `wrap` cells.
const noise = (x, y, wrap) => {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
  const a = i % wrap, b = (i + 1) % wrap;
  return ((hash(a, j) * (1 - u) + hash(b, j) * u) * (1 - v) + (hash(a, j + 1) * (1 - u) + hash(b, j + 1) * u) * v) * 2 - 1;
};

// Skin radius: slim root, full middle, soft rounded point.
const radiusAt = (s) => TAIL_RADIUS * (0.5 + 0.5 * smooth(s / 0.36)) * Math.pow(Math.max(1 - Math.pow(s, 4.5), 0), 0.62);
const furAt = (s) => FUR * (0.5 + 0.5 * smooth(s / 0.22)) * (1 - 0.3 * smooth((s - 0.8) / 0.2));

// One quick, smooth swish at an irregular moment in each time slot. Always zero at slot borders.
function flick(t) {
  const slot = Math.floor(t / FLICK_EVERY), start = 2 + hash(slot, 7) * (FLICK_EVERY - FLICK_TIME - 4);
  const x = (t - slot * FLICK_EVERY - start) / FLICK_TIME;
  if (x <= 0 || x >= 1) return 0;
  const w = Math.sin(Math.PI * x);
  return w * w * Math.sin(2 * Math.PI * x) * (hash(slot, 3) < 0.5 ? -1 : 1);
}

export function createTail(ctx) {
  const curve = new THREE.CatmullRomCurve3(TAIL_CURVE.map((p) => p.clone().sub(JOINTS.tail)), false, 'centripetal');
  curve.arcLengthDivisions = 600;
  const length = curve.getLength(), rows = RINGS + 1, count = rows * SIDES;

  const S = new Float32Array(rows), R = new Float32Array(rows), F = new Float32Array(rows);
  const restT = new Float32Array(rows * 3), C = new Float32Array(rows * 3), T = new Float32Array(rows * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < rows; i++) {
    const x = i / RINGS; S[i] = x + 0.035 * Math.sin(Math.PI * 2 * x) / 2 + 0.06 * x * (1 - x); // denser near the tip
    R[i] = radiusAt(S[i]); F[i] = furAt(S[i]);
    // direction at the middle of the segment that ends at i, so integrating restores the curve
    curve.getTangentAt(i ? (S[i] + S[i - 1]) / 2 : 0, p).toArray(restT, i * 3);
  }

  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), comb = new Float32Array(count * 3);
  const col = new Float32Array(count * 3), len = new Float32Array(count), index = [];
  const cosA = new Float32Array(SIDES), sinA = new Float32Array(SIDES);
  const flat = new Float32Array(count), swirl = new Float32Array(count); // fur lean: towards the skin, and sideways
  const rust = new THREE.Color(COLORS.rust), ochre = new THREE.Color(COLORS.ochre), dark = new THREE.Color(COLORS.rustDark);
  const tip = dark.clone().lerp(new THREE.Color(COLORS.dark), 0.5), c = new THREE.Color();
  for (let j = 0; j < SIDES; j++) { cosA[j] = Math.cos(j / SIDES * 2 * Math.PI); sinA[j] = Math.sin(j / SIDES * 2 * Math.PI); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < SIDES; j++) {
    const k = i * SIDES + j, s = S[i];
    const wide = noise(j / SIDES * 5, s * 9, 5), fine = noise(j / SIDES * 16, s * 45 + 20, 16);
    const b = (s + 0.007 * wide + 0.006 * fine) * BANDS;
    // light = 1 inside odd (ochre) bands, with soft borders
    const light = smooth(0.5 + Math.sin((b - 1) * Math.PI) * 1.5);
    c.copy(rust).lerp(dark, 0.12 + 0.12 * wide).lerp(ochre, light);
    c.lerp(tip, smooth((s + 0.012 * fine - 0.865) / 0.05));
    c.multiplyScalar(1 + 0.07 * fine);
    c.toArray(col, k * 3);
    const tuft = noise(j / SIDES * 8, s * 16 + 5, 8);
    len[k] = F[i] * (0.8 + 0.14 * tuft + 0.06 * fine);
    flat[k] = -0.17 + 0.08 * fine; swirl[k] = 0.14 * wide + 0.1 * tuft;
    if (i < RINGS) {
      const n = i * SIDES + (j + 1) % SIDES;
      index.push(k, n, k + SIDES, n, n + SIDES, k + SIDES);
    }
  }

  // Branch axis in tail space (a straight line along X).
  const by = BRANCH.center.y - JOINTS.tail.y, bz = BRANCH.center.z - JOINTS.tail.z;

  function pose(t) {
    // 1. Bend: rotate each rest direction by a small vector that depends on the delayed time, then add them up.
    let x = 0, y = 0, z = 0;
    C[0] = C[1] = C[2] = 0;
    for (let i = 1; i < rows; i++) {
      const s = (S[i] + S[i - 1]) / 2, d = t - LAG * s, a = Math.pow(s, 1.3);
      const size = 0.8 + 0.3 * drift(d * 0.13, 11);
      const tipPart = smooth((s - 0.55) / 0.45);
      const wz = a * (0.17 * size * Math.sin(d * 1.15) + 0.05 * drift(d * 0.4, 12)) + a * s * 0.75 * flick(d)
        - tipPart * (0.3 + 0.3 * Math.sin(d * 0.62 + 1));
      const wx = a * (0.12 * size * Math.sin(d * 0.8 + 0.9) + 0.04 * drift(d * 0.35, 13)) + tipPart * 0.12 * Math.sin(d * 1.15 - 0.8);
      const wy = a * 0.06 * Math.sin(d * 0.7 + 2);
      const angle = Math.hypot(wx, wy, wz) + 1e-9, si = Math.sin(angle) / angle, co = Math.cos(angle);
      const q = i * 3, tx = restT[q], ty = restT[q + 1], tz = restT[q + 2];
      const dot = (wx * tx + wy * ty + wz * tz) * (1 - co) / (angle * angle), step = (S[i] - S[i - 1]) * length;
      x += (tx * co + (wy * tz - wz * ty) * si + wx * dot) * step;
      y += (ty * co + (wz * tx - wx * tz) * si + wy * dot) * step;
      z += (tz * co + (wx * ty - wy * tx) * si + wz * dot) * step;
      C[q] = x; C[q + 1] = y; C[q + 2] = z;
    }
    // 2. Keep clear of the branch: a soft push straight away from its axis.
    for (let i = 1; i < rows; i++) {
      const q = i * 3, dy = C[q + 1] - by, dz = C[q + 2] - bz, dist = Math.hypot(dy, dz);
      const need = BRANCH.radius + R[i] + F[i] + 0.02 - dist;
      const push = 0.04 * Math.log(1 + Math.exp(need / 0.04)) * smooth(S[i] / 0.2) / dist;
      C[q + 1] += dy * push; C[q + 2] += dz * push;
    }
    // 3. Directions of the final line.
    for (let i = 0; i < rows; i++) {
      const a = Math.max(i - 1, 0) * 3, b = Math.min(i + 1, RINGS) * 3, q = i * 3;
      const tx = C[b] - C[a], ty = C[b + 1] - C[a + 1], tz = C[b + 2] - C[a + 2], l = 1 / Math.hypot(tx, ty, tz);
      T[q] = tx * l; T[q + 1] = ty * l; T[q + 2] = tz * l;
    }
    // 4. Skin. (ux,uy,uz) is carried along the line without twist; v = T x u.
    let ux = 0, uy = 1, uz = 0;
    for (let i = 0; i < rows; i++) {
      const q = i * 3, tx = T[q], ty = T[q + 1], tz = T[q + 2], r = R[i];
      const d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d;
      const l = 1 / Math.hypot(ux, uy, uz); ux *= l; uy *= l; uz *= l;
      const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
      const a = Math.max(i - 1, 0), b = Math.min(i + 1, RINGS), ds = 1 / ((S[b] - S[a]) * length);
      const slope = i === RINGS ? 1e3 : (R[b] - R[a]) * ds; // last ring is the closed tip
      const kx = (T[b * 3] - T[a * 3]) * ds, ky = (T[b * 3 + 1] - T[a * 3 + 1]) * ds, kz = (T[b * 3 + 2] - T[a * 3 + 2]) * ds;
      for (let j = 0; j < SIDES; j++) {
        const co = cosA[j], si = sinA[j], k = i * SIDES + j, o = k * 3;
        const ex = ux * co + vx * si, ey = uy * co + vy * si, ez = uz * co + vz * si;
        pos[o] = C[q] + ex * r; pos[o + 1] = C[q + 1] + ey * r; pos[o + 2] = C[q + 2] + ez * r;
        const w = Math.max(0.15, 1 - r * (kx * ex + ky * ey + kz * ez)), m = 1 / Math.hypot(w, slope);
        const nx = (ex * w - tx * slope) * m, ny = (ey * w - ty * slope) * m, nz = (ez * w - tz * slope) * m;
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
        const f = flat[k], g = swirl[k], gx = vx * co - ux * si, gy = vy * co - uy * si, gz = vz * co - uz * si;
        comb[o] = tx * 0.74 + nx * f + gx * g; comb[o + 1] = ty * 0.74 + ny * f + gy * g; comb[o + 2] = tz * 0.74 + nz * f + gz * g;
      }
    }
  }

  pose(0);
  const g = new THREE.BufferGeometry(), live = [];
  g.setIndex(index);
  for (const [name, array, size, moving] of [
    ['position', pos, 3, true], ['normal', nor, 3, true], ['furComb', comb, 3, true],
    ['rest', pos.slice(), 3, false], ['color', col, 3, false], ['furLength', len, 1, false],
  ]) {
    const attribute = new THREE.BufferAttribute(array, size);
    if (moving) { attribute.setUsage(THREE.DynamicDrawUsage); live.push(attribute); }
    g.setAttribute(name, attribute);
  }
  ctx.joints.tail.add(createFur(ctx, g, { shells: 30, density: 36 }));

  return {
    update(ctx) {
      pose(ctx.time);
      for (let i = 0; i < live.length; i++) live[i].needsUpdate = true;
    },
  };
}
