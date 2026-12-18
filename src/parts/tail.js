// OWNER: builder-3. The big fluffy ringed tail.
// A centre line is bent by a travelling wave (root fixed, length constant), kept clear of the branch, then skinned
// with twist-free frames. Position, normal and furComb are rewritten every step; `rest` keeps the fur anchored.
// Asleep it lies round the front of the body: it is lifted out to the side first, then swung round, tip leading.
import * as THREE from 'three';
import { BRANCH, COLORS, JOINTS, TAIL_CURVE, TAIL_RADIUS } from '../shared/constants.js';
import { drift } from '../shared/life.js';
import { createFur } from '../shared/fur.js';
import { bodyBreath, curl } from '../shared/posture.js';

const RINGS = 150, SIDES = 32;       // about 4.8k vertices
const FUR = 0.21;                    // longest fur
const BANDS = 12;                    // 6 rust + 6 ochre, starting with rust at the root
const LAG = 1.15;                    // seconds for a movement to travel from root to tip
const FLICK_EVERY = 13, FLICK_TIME = 1.5;
const WAG = 5.4;                     // rad/s, always the same; `wag` only changes how far it swings, so nothing jumps
// Where the tail lies asleep, pelvis space: over the branch beside the hip, then along the feet, under the chin.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SLEEP_CURVE = [JOINTS.tail, V(0.42, 0.24, -0.74), V(0.88, 0.3, -0.42), V(1.03, 0.36, 0.08), V(1.01, 0.22, 0.64), V(0.68, 0.03, 1.04), V(0.14, -0.05, 1.13), V(-0.38, -0.05, 1.04)];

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

  // The sleeping line as angles per segment: az from +X towards +Z, el upwards. `out` is the way there, held out to the side.
  const sleepCurve = new THREE.CatmullRomCurve3(SLEEP_CURVE.map((v) => v.clone().sub(JOINTS.tail)), false, 'centripetal');
  sleepCurve.arcLengthDivisions = 600;
  const stretch = sleepCurve.getLength() / length;
  const az = new Float32Array(rows), el = new Float32Array(rows), azOut = new Float32Array(rows), elOut = new Float32Array(rows);
  for (let i = 1; i < rows; i++) {
    const s = (S[i] + S[i - 1]) / 2; sleepCurve.getTangentAt(s, p);
    let a = Math.atan2(p.z, p.x); if (a < -2) a += 2 * Math.PI;
    az[i] = a; el[i] = Math.asin(p.y);
    const o = smooth((s - 0.06) / 0.3); azOut[i] = a + (-0.12 - a) * o; elOut[i] = el[i] + (0.5 - 0.3 * s - el[i]) * o;
  }

  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), comb = new Float32Array(count * 3);
  const col = new Float32Array(count * 3), len = new Float32Array(count), full = new Float32Array(count), dusty = new Float32Array(count * 3), index = [];
  const cosA = new Float32Array(SIDES), sinA = new Float32Array(SIDES);
  const flat = new Float32Array(count), swirl = new Float32Array(count); // fur lean: towards the skin, and sideways
  const rust = new THREE.Color(COLORS.rust), ochre = new THREE.Color(COLORS.ochre), dark = new THREE.Color(COLORS.rustDark);
  const tip = dark.clone().lerp(new THREE.Color(COLORS.dark), 0.5), c = new THREE.Color(), dust = new THREE.Color().setRGB(0.17, 0.085, 0.055), dull = new THREE.Color();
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
    len[k] = full[k] = F[i] * (0.8 + 0.14 * tuft + 0.06 * fine);
    // dust: the same colours as on the head (createDirt in head.js), duller with smudges
    const grey = 0.3 * c.r + 0.6 * c.g + 0.1 * c.b;
    c.lerp(dull.setScalar(grey), 0.38).multiplyScalar(0.74).add(dull.copy(dust).multiplyScalar(0.12));
    c.lerp(dust, 0.62 * smooth((0.6 * wide + 0.5 * tuft + 0.25 * fine - 0.05) / 0.4)).toArray(dusty, k * 3);
    flat[k] = -0.17 + 0.08 * fine; swirl[k] = 0.14 * wide + 0.1 * tuft;
    if (i < RINGS) {
      const n = i * SIDES + (j + 1) % SIDES;
      index.push(k, n, k + SIDES, n, n + SIDES, k + SIDES);
    }
  }

  // Branch axis in tail space (a straight line along X).
  const by = BRANCH.center.y - JOINTS.tail.y, bz = BRANCH.center.z - JOINTS.tail.z;

  // asleep: 0 hanging .. 1 wrapped; wag: 0..1; breathing: how far the sleeping body has swollen
  function pose(t, asleep = 0, wag = 0, breathing = 0) {
    const lift = smooth(asleep / 0.5), round = smooth((asleep - 0.1) / 0.9), calm = 1 - smooth(asleep / 0.8), size2 = 1 + (stretch - 1) * round;
    // 1. Bend: rotate each rest direction by a small vector that depends on the delayed time, then add them up.
    let x = 0, y = 0, z = 0;
    C[0] = C[1] = C[2] = 0;
    for (let i = 1; i < rows; i++) {
      const s = (S[i] + S[i - 1]) / 2, d = t - LAG * s, a = Math.pow(s, 1.3) * calm, happy = a * wag;
      const size = 0.8 + 0.3 * drift(d * 0.13, 11);
      const tipPart = smooth((s - 0.55) / 0.45);
      const beat = Math.sin(WAG * (t - 0.42 * s));
      const wz = happy * 0.42 * beat + a * (0.17 * size * Math.sin(d * 1.15) + 0.05 * drift(d * 0.4, 12)) + a * s * 0.75 * flick(d)
        - calm * tipPart * (0.3 + 0.3 * Math.sin(d * 0.62 + 1));
      const wx = happy * 0.16 * Math.cos(WAG * (t - 0.42 * s)) + a * (0.12 * size * Math.sin(d * 0.8 + 0.9) + 0.04 * drift(d * 0.35, 13)) + calm * tipPart * 0.12 * Math.sin(d * 1.15 - 0.8);
      const wy = happy * 0.14 * beat + a * 0.06 * Math.sin(d * 0.7 + 2);
      const angle = Math.hypot(wx, wy, wz) + 1e-9, si = Math.sin(angle) / angle, co = Math.cos(angle);
      const q = i * 3, tx = restT[q], ty = restT[q + 1], tz = restT[q + 2];
      const dot = (wx * tx + wy * ty + wz * tz) * (1 - co) / (angle * angle), step = (S[i] - S[i - 1]) * length * size2;
      let dx = tx * co + (wy * tz - wz * ty) * si + wx * dot, dy = ty * co + (wz * tx - wx * tz) * si + wy * dot, dz = tz * co + (wx * ty - wy * tx) * si + wz * dot;
      if (lift > 0) {
        const k = smooth(round * 1.25 - 0.25 * (1 - s)), A = azOut[i] + (az[i] - azOut[i]) * k;
        const E = elOut[i] + (el[i] - elOut[i]) * k + 0.3 * Math.sin(Math.PI * k) * smooth((s - 0.1) / 0.25) * (1 - s), ce = Math.cos(E);
        dx += (Math.cos(A) * ce - dx) * lift; dy += (Math.sin(E) - dy) * lift; dz += (Math.sin(A) * ce - dz) * lift;
        const l = 1 / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l;
      }
      x += dx * step; y += dy * step; z += dz * step;
      C[q] = x; C[q + 1] = y; C[q + 2] = z;
    }
    if (breathing && lift) for (let i = 1; i < rows; i++) { // the sleeping body nudges it outwards
      const k = breathing * lift * smooth(S[i] / 0.3); C[i * 3] += 0.012 * k * (1 - S[i]); C[i * 3 + 1] += 0.012 * k; C[i * 3 + 2] += 0.012 * k * S[i];
    }
    // 2. Keep clear of the branch: a soft push straight away from its axis.
    for (let i = 1; i < rows; i++) {
      const q = i * 3, dy = C[q + 1] - by, dz = C[q + 2] - bz, dist = Math.hypot(dy, dz);
      const need = BRANCH.radius + R[i] + F[i] * (1 - 0.8 * asleep) + 0.02 - dist;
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
        if (asleep > 0) { // fur that meets the bark is pressed flat
          const hy = pos[o + 1] - by, hz = pos[o + 2] - bz, h = Math.hypot(hy, hz), toward = -(ny * hy + nz * hz) / h;
          len[k] = toward > 0.05 ? Math.min(full[k], Math.max(0.012, (h - BRANCH.radius) / toward)) : full[k];
        }
        comb[o] = tx * 0.74 + nx * f + gx * g; comb[o + 1] = ty * 0.74 + ny * f + gy * g; comb[o + 2] = tz * 0.74 + nz * f + gz * g;
      }
    }
  }

  pose(0);
  const g = new THREE.BufferGeometry(), live = [], shown = col.slice();
  g.setIndex(index);
  for (const [name, array, size, moving] of [
    ['position', pos, 3, true], ['normal', nor, 3, true], ['furComb', comb, 3, true],
    ['rest', pos.slice(), 3, false], ['color', shown, 3, false], ['furLength', len, 1, false],
  ]) {
    const attribute = new THREE.BufferAttribute(array, size);
    if (moving) { attribute.setUsage(THREE.DynamicDrawUsage); live.push(attribute); }
    g.setAttribute(name, attribute);
  }
  ctx.joints.tail.add(createFur(ctx, g, { shells: 30, density: 36 }));

  // For input.js: what a hand can stroke, in world space.
  const spheres = ctx.tailSpheres = Array.from({ length: 11 }, () => ({ center: new THREE.Vector3(), radius: 0 }));
  const { furLength, color } = g.attributes; furLength.setUsage(THREE.DynamicDrawUsage); color.setUsage(THREE.DynamicDrawUsage);
  let asleep = 0, speed = 0, dirt = 0, pressed = false;

  return {
    update({ time, dt, pose: want, joints }) {
      // Follows the body into sleep with some weight: slow start, slow end.
      speed += ((curl(want) - asleep) * 3.4 - 3.5 * speed) * dt; asleep = Math.min(1, Math.max(0, asleep + speed * dt));
      if (want.sleep < 1e-3 && asleep < 1e-3) asleep = speed = 0;
      pose(time, asleep, want.wag, asleep > 0 ? bodyBreath(time, want) : 0);
      for (let i = 0; i < live.length; i++) live[i].needsUpdate = true;
      if (asleep > 0 || pressed) { if (asleep === 0) len.set(full); furLength.needsUpdate = true; pressed = asleep > 0; }
      for (let i = 0; i < spheres.length; i++) {
        const k = Math.round((i + 0.7) / spheres.length * RINGS); spheres[i].radius = R[k] + F[k] * 0.6;
        joints.tail.localToWorld(spheres[i].center.fromArray(C, k * 3));
      }
      if (Math.abs(want.dirt - dirt) > 0.015 || (want.dirt < 0.001 && dirt > 0)) {
        dirt = want.dirt < 0.001 ? 0 : want.dirt;
        for (let i = 0; i < shown.length; i++) shown[i] = col[i] + (dusty[i] - col[i]) * dirt;
        color.needsUpdate = true;
      }
    },
  };
}
