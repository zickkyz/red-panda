// OWNER: builder-3. createProps' interface is FROZEN.
// Food, toys, brush and effects. One active prop at a time. Kinds: apple, bamboo, ball, leaf, brush.
// A prop is { kind, position (world Vector3), state: 'drag'|'free'|'held', eaten: 0..1, hit(velocity)?, remove() }.
//   drag: input.js moves it.  free: physics here.  held: follow the midpoint of ctx.anchors.handL/handR.
// Also here: prop.radius (for picking), prop.velocity, props.touch (the glow under a stroking hand), props.offer().
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRANCH, HIND_FOOT } from '../shared/constants.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), C = (hex) => new THREE.Color(hex);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, GRAVITY = 5;

// ---- models ----------------------------------------------------------------------------------------------------
// Vertex colours only, so each prop is one draw call. fn(p, color) sets the colour and may move p.
function paint(g, fn) {
  g.deleteAttribute('uv');
  const P = g.attributes.position, col = new Float32Array(P.count * 3), p = V(), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) { fn(p.fromBufferAttribute(P, i), c); P.setXYZ(i, p.x, p.y, p.z); c.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
// A folded blade along +Y from the origin, then placed by the matrix.
function blade(length, width, hex, matrix, curl = 0.25) {
  const tone = C(hex);
  return paint(new THREE.PlaneGeometry(1, 1, 2, 8), (p, c) => {
    const s = p.y + 0.5, x = p.x * 2, w = width * Math.pow(Math.sin(Math.PI * Math.pow(clamp(s, 0.001, 0.999), 0.7)), 0.8);
    c.copy(tone).multiplyScalar(0.75 + 0.35 * s + (x === 0 ? 0.25 : 0));
    p.set(x * w, s * length, Math.abs(x) * w * 0.4 - curl * length * s * s);
  }).applyMatrix4(matrix);
}
const place = (x, y, z, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);

const BITES = [[0.5, 0.5, -0.55], [-0.75, 0.3, -0.3], [0.85, 0.05, 0.4], [-0.6, -0.05, 0.75], [0.25, 0.25, 0.95], [0.1, 0.0, -1]]
  .map((a) => V(...a).normalize().multiplyScalar(0.152));
function appleModel() {
  let body = new THREE.SphereGeometry(1, 48, 34);
  body.deleteAttribute('uv'); body.deleteAttribute('normal'); body = mergeVertices(body, 1e-5);
  const red = C(0xc4161c), gold = C(0xf0a63a);
  paint(body, (p, c) => {
    const a = Math.atan2(p.z, p.x), q = Math.hypot(p.x, p.z), y = p.y;
    const streak = 0.5 + 0.5 * Math.sin(a * 13 + 3 * Math.sin(a * 5)) * Math.sin(a * 29);
    c.copy(red).lerp(gold, clamp(0.75 * Math.exp(-((q / 0.42) ** 2)) + 0.22 * streak * smooth(-0.2, 0.9, y)
      + 0.3 * smooth(0.5, 1, Math.sin(a - 0.6)) * (1 - smooth(0, 0.9, Math.abs(y)))));
    const k = 0.135 * (1 + 0.10 * y) * (1 + 0.025 * Math.cos(a * 5) * (1 - smooth(-0.9, 0.2, y)));
    p.set(p.x * k, 0.128 * (y - (y > 0 ? 0.42 : -0.24) * Math.exp(-((q / 0.36) ** 2))), p.z * k);
  });
  const brown = C(0x4a2c18);
  const stem = paint(new THREE.CylinderGeometry(0.009, 0.006, 0.09, 8, 4), (p, c) => { c.copy(brown); p.x += 1.6 * (p.y + 0.045) ** 2; p.y += 0.115; });
  const count = body.attributes.position.count;
  const g = mergeGeometries([body, stem, blade(0.12, 0.034, 0x5f9a34, place(0.004, 0.12, 0, 0.2, 0.5, -1.05))]);
  const rest = g.attributes.position.array.slice(), skin = g.attributes.color.array.slice(), flesh = C(0xffefc2).toArray(), p = V(), d = V();
  let shown = 0;
  g.userData.eat = (eaten) => { // each bite is a sphere pressed into the apple
    const n = Math.round(eaten * BITES.length);
    if (n === shown) return;
    shown = n;
    const P = g.attributes.position.array, K = g.attributes.color.array; P.set(rest); K.set(skin);
    for (let i = 0; i < count; i++) {
      p.fromArray(rest, i * 3); const l = p.length(); let cut = 1; d.copy(p).divideScalar(l);
      for (let b = 0; b < n; b++) { // along the ray from the centre, stop at the first sphere
        const R = 0.098 + 0.004 * Math.sin(d.x * 40 + b) * Math.sin(d.y * 47), m = d.dot(BITES[b]), disc = m * m - BITES[b].lengthSq() + R * R;
        if (disc > 0) { const near = m - Math.sqrt(disc); if (near > 0 && near < l * cut) cut = near / l; }
      }
      if (cut === 1) continue;
      p.multiplyScalar(cut).toArray(P, i * 3);
      const w = 1 - smooth(0.94, 1, cut);
      for (let a = 0; a < 3; a++) K[i * 3 + a] += (flesh[a] - K[i * 3 + a]) * w;
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals();
  };
  return g;
}

const CANE_TOP = 0.17, CANE = 0.66; // local Y; the top end sits at the mouth while eating
function bambooModel() {
  const green = C(0x86a83c), pale = C(0xc9cf86), cut = C(0xeeeac0);
  const parts = [paint(new THREE.CylinderGeometry(1, 1, 1, 16, 44), (p, c) => {
    const s = 0.5 - p.y, node = Math.abs(((s * 4.0 + 0.45) % 1) - 0.5), r = 0.030 * (1 - 0.18 * s) * (1 + 0.22 * Math.exp(-((node / 0.045) ** 2)));
    c.copy(green).lerp(pale, 0.7 * Math.exp(-((node / 0.06) ** 2)) + 0.15 * s); if (Math.hypot(p.x, p.z) < 0.5) c.copy(cut);
    p.set(p.x * r, CANE_TOP - s * CANE, p.z * r);
  })];
  for (let i = 0; i < 9; i++) {
    const y = CANE_TOP - CANE * (0.60 + 0.045 * i), a = i * 2.4;
    parts.push(blade(0.24 - 0.008 * i, 0.026, i % 2 ? 0x6b9a34 : 0x86b043, place(0.02 * Math.sin(a), y, 0.02 * Math.cos(a), 1.25 + 0.5 * Math.sin(i * 1.7), a), 0.45));
  }
  const g = mergeGeometries(parts), rest = g.attributes.position.array.slice();
  let shown = 0;
  g.userData.eat = (eaten) => { // the cane is pushed up into the mouth, and whatever passes the lips is gone
    if (Math.abs(eaten - shown) < 1e-3) return;
    shown = eaten;
    const P = g.attributes.position.array;
    for (let i = 1; i < P.length; i += 3) P[i] = Math.min(CANE_TOP, rest[i] + eaten * CANE * 0.62);
    g.attributes.position.needsUpdate = true;
  };
  return g;
}

function ballModel() {
  const g = new THREE.SphereGeometry(0.17, 48, 24).toNonIndexed(), P = g.attributes.position, col = new Float32Array(P.count * 3);
  const white = C(0xfff3dc), tones = [C(0xe8503a), white, C(0xf3b53a), white, C(0x3f9aa8), white];
  for (let i = 0; i < P.count; i += 3) { // one colour per triangle keeps the borders crisp
    const x = P.getX(i) + P.getX(i + 1) + P.getX(i + 2), y = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, z = P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2);
    const c = Math.abs(y) > 0.157 ? white : tones[Math.floor((Math.atan2(z, x) / TAU + 1) * 6 + 1e-4) % 6];
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function leafModel() { // a five-lobed autumn leaf in the XY plane, stem towards -Y
  const A = 90, R = 5, pos = [], idx = [], col = [], a1 = C(0xd9601f), a2 = C(0xf2b23a), vein = C(0x8a3414), c = new THREE.Color();
  const lobes = [[0, 1], [0.95, 0.86], [-0.95, 0.86], [1.95, 0.56], [-1.95, 0.56]];
  for (let r = 0; r <= R; r++) for (let i = 0; i < A; i++) {
    const a = i / A * TAU - Math.PI, k = r / R; let out = 0.26, rib = 0; // a = 0 points up
    for (const [at, size] of lobes) {
      const d = Math.abs(a - at);
      out = Math.max(out, size * Math.pow(clamp(1 - d / 0.62), 0.75) * (1 + 0.10 * Math.cos(d * 38)));
      rib = Math.max(rib, Math.exp(-((d * (k + 0.08) / 0.07) ** 2)));
    }
    const q = 0.19 * out * k;
    pos.push(Math.sin(a) * q, Math.cos(a) * q, 0.9 * q * q + 0.012 * Math.sin(a * 5) * k);
    c.copy(a2).lerp(a1, k * k).lerp(vein, rib * 0.55); col.push(c.r, c.g, c.b);
    if (r < R) { const j = (i + 1) % A, n = r * A; idx.push(n + i, n + A + i, n + j, n + j, n + A + i, n + A + j); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const stem = paint(new THREE.CylinderGeometry(0.004, 0.006, 0.12, 6, 4), (p, k) => { k.copy(vein); p.y -= 0.06; p.z += 2 * p.y * p.y; });
  return mergeGeometries([g, stem]);
}

function brushModel() { // bristle tips at the origin pointing to -Z (away from the viewer), handle towards -Y
  const wood = C(0xb5743c), dark = C(0x8a5228), hair = C(0xf6e6c4);
  const parts = [
    paint(new THREE.SphereGeometry(1, 32, 20), (p, c) => {
      c.copy(wood).lerp(dark, 0.5 + 0.5 * Math.sin(p.x * 9 + 2 * Math.sin(p.y * 3))); p.set(p.x * 0.085, p.y * 0.135, p.z * 0.026 + 0.085);
    }),
    paint(new THREE.CapsuleGeometry(1, 2, 8, 16), (p, c) => {
      const s = (p.y + 2) / 4, w = 0.021 + 0.008 * Math.sin(s * 5);
      c.copy(wood).lerp(dark, 0.5 + 0.5 * Math.sin(p.x * 5 + p.y * 1.5)); p.set(p.x * w, -0.36 + s * 0.27, p.z * 0.018 + 0.085);
    }),
  ];
  for (let j = -5; j <= 5; j++) for (let i = -3; i <= 3; i++) {
    const x = (i + (j & 1) * 0.5) / 3.6, y = j / 5.6;
    if (x * x + y * y > 0.9) continue;
    parts.push(paint(new THREE.ConeGeometry(0.0085, 0.085, 5, 1, true), (p, c) => {
      const tip = p.y > 0 ? 1.12 : 1; c.copy(hair).multiplyScalar(p.y < 0 ? 0.7 : 1.05);
      p.set(p.x + x * 0.068 * tip, p.z + y * 0.115 * tip, 0.0425 - p.y);
    }));
  }
  return mergeGeometries(parts);
}

// ---- what toys bounce on ---------------------------------------------------------------------------------------
// The branch as environment.js draws it: straight, then a curve up and thinner at +X. Returns (y, z, radius) or null.
const BY = BRANCH.center.y, BZ = BRANCH.center.z;
const bend = new THREE.CubicBezierCurve3(V(1.5, BY, BZ), V(2.15, BY, BZ), V(2.5, -0.35, 0.35), V(3.5, 0.42, 0.75)).getPoints(40);
const axis = V();
export function branchAt(x) {
  if (x < -3.2 || x > 3.5) return null;
  axis.set(BY, BZ, x > 1.45 ? BRANCH.radius * (1 - 0.95 * smooth(1.45, 3.6, x)) : BRANCH.radius);
  if (x > 1.5) {
    let i = 1; while (i < 40 && bend[i].x < x) i++;
    const a = bend[i - 1], b = bend[i], k = (x - a.x) / (b.x - a.x);
    axis.x = a.y + (b.y - a.y) * k; axis.y = a.z + (b.z - a.z) * k;
  }
  return axis;
}
const BODY = [ // joint, centre, radius
  ['head', V(0, 0.42, 0.08), 0.6], ['chest', V(0, 0, 0), 0.46], ['pelvis', V(0, 0.4, 0), 0.56],
  ['pelvis', HIND_FOOT, 0.17], ['pelvis', V(-HIND_FOOT.x, HIND_FOOT.y, HIND_FOOT.z), 0.17],
  ['pelvis', V(0.38, 0.2, 0.3), 0.24], ['pelvis', V(-0.38, 0.2, 0.3), 0.24],
];

// ---- effects: one instanced draw call --------------------------------------------------------------------------
const POOL = 120, CRUMB = 0, HEART = 1, STAR = 2, DUST = 3, ZED = 4, GLOW = 5;
function createEffects(scene) {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
  const at = new Float32Array(POOL * 3), look = new Float32Array(POOL * 4), tint = new Float32Array(POOL * 3);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  const live = [['aAt', at, 3], ['aLook', look, 4], ['aTint', tint, 3]].map(([name, array, size]) => {
    const a = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a;
  });
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aAt, aTint; attribute vec4 aLook; varying vec2 vP; varying vec3 vTint; varying vec2 vKind;
      void main() { vP = position.xy; vTint = aTint; vKind = aLook.zw; float c = cos(aLook.y), s = sin(aLook.y);
        vec4 v = viewMatrix * vec4(aAt, 1.); v.xy += mat2(c, s, -s, c) * position.xy * aLook.x; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vTint; varying vec2 vKind;
      float seg(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }
      float dot2(vec2 a) { return dot(a, a); }
      float heart(vec2 p) {
        p.x = abs(p.x);
        if (p.x + p.y > 1.) return sqrt(dot2(p - vec2(.25, .75))) - .35355;
        return sqrt(min(dot2(p - vec2(0., 1.)), dot2(p - .5 * max(p.x + p.y, 0.)))) * sign(p.x - p.y);
      }
      void main() {
        vec2 p = vP; float d = length(p), k = vKind.y, a, light = 1.;
        if (k < .5) { a = d + .12 * sin(atan(p.y, p.x) * 3. + 1.) - .75; light = .8 + .35 * p.y; }
        else if (k < 1.5) { a = heart(p / 1.35 + vec2(0., .55)); light = .92 + .25 * p.y + .9 * smoothstep(.22, .05, length(p - vec2(-.38, .34))); }
        else if (k < 2.5) { a = pow(abs(p.x), .55) + pow(abs(p.y), .55) - .95; light = 1.3 + 1.2 * exp(-d * d * 12.); }
        else if (k > 3.5 && k < 4.5) {
          a = min(min(seg(p, vec2(-.5, .55), vec2(.5, .55)), seg(p, vec2(.5, .55), vec2(-.5, -.55))), seg(p, vec2(-.5, -.55), vec2(.5, -.55))) - .15;
        }
        else { gl_FragColor = vec4(vTint, vKind.x * exp(-d * d * 4.) * smoothstep(1., .7, d)); return; } // dust, glow
        a = 1. - smoothstep(-.5, .5, a / max(fwidth(a), 1e-4));
        if (a * vKind.x < .01) discard;
        gl_FragColor = vec4(vTint * light, a * vKind.x);
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; scene.add(mesh);
  const bits = Array.from({ length: POOL - 1 }, () => ({ t: 1, life: 0, p: V(), v: V(), size: 0, rot: 0, spin: 0, kind: 0, fall: 0, sway: 0, tint: C(0) }));
  const glow = { p: V(), want: 0, a: 0, tint: C(0xffd98a) };
  let next = 0, n = 0;
  const put = (p, size, rot, alpha, kind, c) => {
    p.toArray(at, n * 3); c.toArray(tint, n * 3);
    look[n * 4] = size; look[n * 4 + 1] = rot; look[n * 4 + 2] = alpha; look[n * 4 + 3] = kind; n++;
  };
  return {
    glow,
    emit(kind, p, v, size, life, hex, fall = 0, spin = 0, rot = 0, sway = 0) {
      const b = bits[next]; next = (next + 1) % bits.length;
      b.kind = kind; b.p.copy(p); b.v.copy(v); b.size = size; b.life = life; b.t = 0; b.tint.setHex(hex);
      b.fall = fall; b.spin = spin; b.rot = rot; b.sway = sway;
    },
    update(dt, time) {
      n = 0;
      glow.a += (glow.want - glow.a) * (1 - Math.exp(-10 * dt));
      if (glow.a > 0.01) put(glow.p, 0.30 + 0.02 * Math.sin(time * 5), 0, 0.5 * glow.a, GLOW, glow.tint);
      for (const b of bits) {
        if (b.t >= b.life) continue;
        b.t += dt; b.v.y -= b.fall * dt; b.p.addScaledVector(b.v, dt); b.rot += b.spin * dt;
        if (b.sway) b.p.x += b.sway * Math.cos(time * 3 + b.life * 9) * dt;
        const k = Math.min(1, b.t / b.life), pop = b.kind === DUST ? 0.6 + k : smooth(0, 0.14, k) * (b.kind === STAR ? 1 - k * k : 1);
        put(b.p, b.size * pop, b.rot, (b.kind === DUST ? 0.45 : 1) * (1 - smooth(0.65, 1, k)), b.kind, b.tint);
      }
      mesh.visible = n > 0; g.instanceCount = n;
      if (n) for (const a of live) a.needsUpdate = true;
    },
  };
}

// ---- props -----------------------------------------------------------------------------------------------------
// r: contact radius; bounce; drag: sideways speed lost per second on the bark
const KINDS = {
  apple: { make: appleModel, r: 0.13, bounce: 0.3, drag: 2.2, rough: 0.28 },
  bamboo: { make: bambooModel, r: 0.06, bounce: 0.2, drag: 5, rough: 0.55 },
  ball: { make: ballModel, r: 0.17, bounce: 0.68, drag: 0.5, rough: 0.35 },
  leaf: { make: leafModel, r: 0.05, bounce: 0, drag: 6, rough: 0.6 },
  brush: { make: brushModel, r: 0.12, bounce: 0.2, drag: 5, rough: 0.5 },
};
const LIE_TIME = 14, GONE_Y = -2.4, FADE = 0.35;
const isToy = (kind) => kind === 'ball' || kind === 'leaf';

export function createProps(ctx) {
  const fx = createEffects(ctx.scene), models = {}, Z = V(0, 0, 1);
  let seed = 4711;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, pm = () => rnd() * 2 - 1;
  const p = V(), v = V(), n = V(), w = V(), q = new THREE.Quaternion(), goal = new THREE.Quaternion(), e = new THREE.Euler();
  for (const kind in KINDS) { // built up front, so the first grab does not stutter
    const mesh = new THREE.Mesh(KINDS[kind].make(), new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: KINDS[kind].rough, transparent: true, side: THREE.DoubleSide,
    }));
    mesh.castShadow = mesh.receiveShadow = true; mesh.visible = mesh.frustumCulled = false; ctx.scene.add(mesh);
    models[kind] = { mesh, kind, prop: null, leaving: -1, age: 0, still: 0, rest: false, eaten: 0, velocity: V() };
  }

  const strokePoint = V();
  let touched = -9, zed = 0.6, listening = false;

  const props = {
    active: null,
    touch: { on: false, position: fx.glow.p },                                    // input.js: where a hand strokes
    stroked(point) { strokePoint.copy(point); touched = ctx.time; },              // input.js: where effects start
    spawn(kind, position, state = 'drag') {
      props.active?.remove();
      const m = models[kind], velocity = m.velocity.set(0, 0, 0);
      m.leaving = -1; m.eaten = m.age = m.still = 0; m.rest = false;
      m.mesh.visible = true; m.mesh.material.opacity = 1; m.mesh.scale.setScalar(1);
      m.mesh.geometry.userData.eat?.(0);
      const prop = m.prop = {
        kind, state, eaten: 0, velocity, position: position.clone(), radius: kind === 'bamboo' ? 0.28 : Math.max(KINDS[kind].r, 0.13),
        remove() { if (props.active === prop) { props.active = null; m.leaving = 0; } },
      };
      if (isToy(kind)) prop.hit = (to) => { prop.state = 'free'; velocity.copy(to); m.rest = false; m.still = 0; };
      carry(m, 'drag', ctx.time, 1); m.mesh.position.copy(prop.position);
      return props.active = prop;
    },
    // Without a pointer (keyboard): hand the thing over, toss it, or brush for a moment.
    offer(kind) {
      const toy = isToy(kind); p.set(toy ? 0.95 : 0, toy ? 1.5 : 0.95, 1.0);
      const item = props.spawn(kind, ctx.joints.pelvis.localToWorld(p), kind === 'brush' ? 'drag' : 'free');
      if (toy) item.velocity.set(-0.35, 1.5, -0.3);
      if (kind === 'brush') item.auto = 0;
    },
    update({ dt, time }) {
      if (!listening) { listening = true; listen(); } // the brain is created after the props
      for (const kind in models) if (models[kind].mesh.visible) updateModel(models[kind], dt, time);
      fx.glow.want = props.touch.on ? 1 : 0;
      snore(dt); fx.update(dt, time);
    },
  };

  function updateModel(m, dt, time) {
    const a = m.prop, mesh = m.mesh;
    if (m.leaving >= 0) { // fades where it is, still falling if it was
      m.leaving += dt; const k = 1 - m.leaving / FADE;
      if (k <= 0) { mesh.visible = false; m.leaving = -1; return; }
      if (a.state === 'free' && !m.rest) { m.velocity.y -= GRAVITY * dt; mesh.position.addScaledVector(m.velocity, dt); }
      mesh.material.opacity = k; mesh.scale.setScalar(0.6 + 0.4 * k); return;
    }
    m.age += dt;
    if (a.state === 'free') fly(a, m, dt, time);
    else {
      m.rest = false; m.still = 0;
      if (a.state === 'held') a.position.lerp(p.copy(ctx.anchors.handL).lerp(ctx.anchors.handR, 0.5), 1 - Math.exp(-16 * dt));
      else if (a.auto !== undefined) brushAlone(a, dt);
    }
    m.eaten += (a.eaten - m.eaten) * (1 - Math.exp(-9 * dt));
    mesh.geometry.userData.eat?.(a.kind === 'apple' ? a.eaten : m.eaten);
    carry(m, a.state, time, 1 - Math.exp(-10 * dt)); mesh.position.copy(a.position);
  }

  // Turns the model towards how it should be carried. fly() turns free ones.
  function carry(m, state, time, k) {
    if (state === 'free') return;
    if (m.kind === 'brush') goal.copy(ctx.camera.quaternion).multiply(q.setFromAxisAngle(Z, 0.7));
    else if (m.kind === 'bamboo') goal.setFromEuler(state === 'held' ? e.set(0.12, 0, 0.1) : e.set(0.25, 0.3, 0.55));
    else if (m.kind === 'leaf') goal.setFromEuler(e.set(-0.35 + 0.15 * Math.sin(time * 2.3), 0.35 * Math.sin(time * 1.7), 0.3));
    else if (m.kind === 'ball') goal.setFromEuler(e.set(0.4, 0.3, 0.35));
    else goal.setFromEuler(e.set(0.1, 0, -0.12));
    m.mesh.quaternion.slerp(goal, k);
  }

  function fly(a, m, dt, time) {
    const k = KINDS[a.kind], vel = a.velocity, pos = a.position, mesh = m.mesh, leaf = a.kind === 'leaf', flat = leaf || a.kind === 'bamboo';
    if (a.kind === 'brush') { a.remove(); return; }
    if (m.rest) { if ((m.still += dt) > LIE_TIME) a.remove(); return; }
    if (leaf) { // floats down, sliding from side to side
      const f = 1 - Math.exp(-1.9 * dt);
      vel.x += (0.55 * Math.sin(time * 2.6) - vel.x) * f; vel.y += (-0.75 - 0.25 * Math.cos(time * 5.2) - vel.y) * f; vel.z += (0.3 * Math.cos(time * 1.9) - vel.z) * f;
      goal.setFromEuler(e.set(-1.25 + 0.5 * Math.sin(time * 1.9 + 1), time * 0.9, 0.7 * Math.cos(time * 2.6)));
      mesh.quaternion.slerp(goal, 1 - Math.exp(-5 * dt));
    } else vel.y -= GRAVITY * dt;
    if (a.kind === 'bamboo') mesh.quaternion.slerp(goal.setFromAxisAngle(Z, Math.PI / 2), 1 - Math.exp(-5 * dt));
    pos.addScaledVector(vel, dt);

    for (const [joint, centre, r] of BODY) { // slides off the panda
      n.copy(pos).sub(ctx.joints[joint].localToWorld(w.copy(centre)));
      const d = n.length(), need = r + k.r * 0.8;
      if (d >= need || d < 1e-4) continue;
      n.divideScalar(d); pos.addScaledVector(n, (need - d) * 0.35);
      const into = vel.dot(n); if (into < 0) vel.addScaledVector(n, -into * (1 + 0.5 * k.bounce));
    }
    const b = branchAt(pos.x);
    if (b) {
      n.set(0, pos.y - b.x, pos.z - b.y);
      const d = n.length(), need = b.z + k.r;
      if (d < need && d > 1e-4) {
        n.divideScalar(d); pos.addScaledVector(n, need - d);
        const into = vel.dot(n); if (into < 0) vel.addScaledVector(n, -into * (into < -0.45 ? 1 + k.bounce : 1));
        vel.multiplyScalar(Math.exp(-k.drag * dt));
        const roll = flat ? 0 : w.crossVectors(n, vel).length();
        if (roll > 1e-4) mesh.quaternion.premultiply(q.setFromAxisAngle(w.divideScalar(roll), roll / k.r * dt));
        if (n.y > 0.9 && vel.lengthSq() < (flat ? 0.2 : 0.05)) { m.rest = true; vel.set(0, 0, 0); } // the moss holds it
      }
    }
    if (pos.y < GONE_Y || m.age > 60) a.remove();
  }

  function brushAlone(a, dt) {
    a.auto += dt; const t = a.auto;
    ctx.joints.head.localToWorld(p.set(0.42 * Math.sin(t * 4), 0.75 - 0.12 * t, 0.62));
    const moved = a.position.distanceTo(p); a.position.copy(p); props.stroked(p);
    ctx.brain.stroke('brush', 'head', Math.min(0.2, moved));
    if (t > 2.6) a.remove();
  }

  // ---- effects on events ----
  const spot = (zone) => { // the stroked place, or a sensible one
    if (ctx.time - touched < 0.5) return p.copy(strokePoint);
    return zone === 'body' ? ctx.joints.pelvis.localToWorld(p.set(0.2, 0.75, 0.55)) : ctx.joints.head.localToWorld(p.set(0.25, 0.85, 0.5));
  };
  const near = (from, x, y, z) => w.set(x * pm(), y * pm(), z).add(from);
  const heart = (from, up) => fx.emit(HEART, near(from, 0.22, 0.1, 0.03), v.set(0.12 * pm(), up * (0.8 + 0.4 * rnd()), 0.08),
    0.055 + 0.035 * rnd(), 1.5 + 0.5 * rnd(), rnd() < 0.5 ? 0xff5a6e : 0xff8a94, 0, 0, 0.3 * pm(), 0.25);
  function snore(dt) {
    if (ctx.pose.sleep < 0.85) { zed = 0.6; return; }
    if ((zed -= dt) > 0) return;
    zed = 1.7; ctx.joints.head.localToWorld(p.set(0.72, 0.95, 0.3));
    fx.emit(ZED, p, v.set(0.13, 0.26, 0.02), 0.07 + 0.03 * rnd(), 2.9, 0xe8f0ff, 0, 0, -0.15 + 0.2 * rnd(), 0.12);
  }
  const CRUMBS = { apple: [0xffefc2, 0xffe2a0, 0xd8342a], bamboo: [0x9dbb4e, 0xd5dc96, 0x6b9a34] };
  function listen() {
    const { brain } = ctx;
    brain.on('bite', (item) => {
      for (let i = 0; i < 8; i++) fx.emit(CRUMB, near(ctx.anchors.mouth, 0.06, 0.03, 0.04), v.set(0.5 * pm(), 0.5 + 0.5 * rnd(), 0.35 + 0.4 * rnd()),
        0.010 + 0.012 * rnd(), 0.9, CRUMBS[item.kind][i % 3], 4, 5 * pm());
    });
    brain.on('ate', () => { ctx.joints.head.localToWorld(p.set(0, 0.98, 0.25)); for (let i = 0; i < 6; i++) heart(p, 0.5); });
    brain.on('pet', (zone) => { spot(zone); p.y += 0.12; for (let i = 0; i < 2; i++) heart(p, 0.4); });
    brain.on('brush', (zone) => {
      spot(zone);
      for (let i = 0; i < 4; i++) fx.emit(STAR, near(p, 0.2, 0.18, 0.1), v.set(0.1 * pm(), 0.15 * rnd(), 0.05), 0.05 + 0.05 * rnd(), 0.7 + 0.5 * rnd(), 0xfff2c0, 0, pm());
      const dusty = 2 + Math.round(5 * ctx.pose.dirt);
      for (let i = 0; i < dusty; i++) fx.emit(DUST, near(p, 0.12, 0.1, 0.08), v.set(0.35 * pm(), 0.1 + 0.2 * rnd(), 0.15), 0.07 + 0.05 * rnd(), 1 + 0.4 * rnd(), 0xb8a284, 0.5);
    });
    brain.on('swat', (item) => { for (let i = 0; i < 4; i++) fx.emit(STAR, item.position, v.set(0.6 * pm(), 0.6 * pm(), 0.4), 0.05 + 0.03 * rnd(), 0.45, 0xfff2c0); });
  }
  return props;
}
