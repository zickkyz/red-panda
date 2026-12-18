// OWNER: builder-4. Branch, forest, light, motes and leaves. Adds itself to ctx.scene.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRANCH, COLORS } from '../shared/constants.js';
import { createFur } from '../shared/fur.js';
import { paintFur } from '../shared/geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 90210;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const NOISE = `
  float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// --- out-of-focus forest, drawn once into a panorama; also lights the scene and gives the eyes their reflections ---
function paintForest(renderer) {
  const rt = new THREE.WebGLRenderTarget(2048, 1024, { type: THREE.HalfFloatType, depthBuffer: false });
  rt.texture.mapping = THREE.EquirectangularReflectionMapping; rt.texture.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv; ${NOISE}
      const float PI = 3.14159265;
      vec3 dir(vec2 uv) { float a = (uv.x - .5) * 2. * PI, e = (uv.y - .5) * PI; return vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)); }
      // soft discs of light on a wrapped grid
      vec3 discs(vec2 uv, float n, float size, float amount, vec3 tint, float s) {
        vec2 g = uv * vec2(n, n * .5), c = floor(g); vec3 sum = vec3(0.);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 k = c + vec2(i, j); vec3 id = vec3(mod(k.x, n), k.y, s);
          float a = h3(id + 1.7), r = size * (.5 + .6 * h3(id + 5.1));
          vec2 d = g - k - vec2(h3(id), h3(id + 9.3));
          d.x *= max(cos((uv.y - .5) * PI), .2);
          float l = length(d);
          sum += step(1. - amount, a) * smoothstep(r, r * .62, l) * (.7 + .3 * smoothstep(r * .5, r, l)) * (.4 + .6 * h3(id + 3.3))
            * mix(tint, vec3(1., .86, .5), h3(id + 7.7) * .7);
        }
        return sum;
      }
      void main() {
        vec3 d = dir(vUv);
        float sun = max(dot(d, normalize(vec3(-.45, .42, -.75))), 0.);
        float big = n3(d * 3. + 4.), mid = n3(d * 7. + 11.), small = n3(d * 15.);
        float leafy = big * .55 + mid * .32 + small * .13;
        vec3 c = mix(vec3(.030, .062, .032), vec3(.22, .33, .115), smoothstep(.28, .72, leafy));
        c = mix(c, vec3(.42, .52, .25), smoothstep(-.1, .9, d.y + (leafy - .5) * .9) * .75);       // canopy light above
        c = mix(c, vec3(.10, .105, .05), smoothstep(-.1, -.6, d.y));                              // forest floor
        float a = atan(d.z, d.x);                                                                // far trunks
        vec2 ring = vec2(cos(a), sin(a));
        float t = n3(vec3(ring * 5.5, d.y * .35 + 2.)) * .7 + n3(vec3(ring * 13., d.y * .6 + 8.)) * .3;
        c = mix(c, vec3(.075, .062, .042), smoothstep(.58, .74, t) * smoothstep(.75, .25, abs(d.y - .05)) * .75);
        c += vec3(.95, .80, .42) * (pow(sun, 5.) * .42 + pow(sun, 28.) * .55);                    // the low sun behind
        float lit = smoothstep(-.35, .25, d.y) * (.35 + 1.3 * pow(sun, 2.));
        c += discs(vUv, 46., .42, .36, vec3(.50, .72, .22), 1.) * .17 * lit;
        c += discs(vUv, 84., .42, .34, vec3(.72, .85, .36), 2.) * .20 * lit;
        c += vec3(1., .86, .62) * 5. * smoothstep(.90, .97, dot(d, normalize(vec3(3., 5., 4.))));  // key light, for reflections
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(); quad.frustumCulled = false; scene.add(quad);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(scene, new THREE.Camera()); renderer.setRenderTarget(before);
  quad.geometry.dispose(); mat.dispose();
  return rt.texture;
}

// --- branch: straight on BRANCH for |x| < 1.4, dropping into a trunk at -X, thinning to a tip at +X ---
const C = BRANCH.center, R = BRANCH.radius;
const branchCurve = new THREE.CurvePath();
const L = V(-1.5, C.y, C.z), E = V(1.5, C.y, C.z);
branchCurve.add(new THREE.CubicBezierCurve3(V(-3.15, -8, -0.5), V(-3.15, -3.2, -0.3), V(-3.1, C.y, C.z), L));
branchCurve.add(new THREE.LineCurve3(L, E));
branchCurve.add(new THREE.CubicBezierCurve3(E, V(2.15, C.y, C.z), V(2.5, -0.35, 0.35), V(3.5, 0.42, 0.75)));
const branchRadius = (p) => p.x > 1.45 ? R * (1 - 0.95 * smooth(1.45, 3.6, p.x)) : R * (1 + 0.3 * smooth(-1.9, -3.2, p.x));
const bump = (x, a) => Math.sin(a * 3 + x * 1.3) * Math.sin(x * 2.1 + a) + 0.6 * Math.sin(a * 7 - x * 2.7) * Math.sin(x * 4.3 + 1);

function sweep(curve, radius, steps, sides, { from = 0, to = 1, shape = () => 0, arc = [0, Math.PI * 2] } = {}) {
  const pos = [], bark = [], idx = [], p = V(), t = V(), n = V(0, 0, 1), b = V(), len = curve.getLength();
  for (let i = 0; i <= steps; i++) {
    const u = from + (to - from) * i / steps; curve.getPointAt(u, p); curve.getTangentAt(u, t);
    n.addScaledVector(t, -n.dot(t)).normalize(); b.crossVectors(t, n); // twist-free frame
    for (let j = 0; j <= sides; j++) {
      const a = arc[0] + (arc[1] - arc[0]) * j / sides, r = radius(p, u) + shape(p, a, i / steps, j / sides);
      pos.push(p.x + (n.x * Math.cos(a) + b.x * Math.sin(a)) * r, p.y + (n.y * Math.cos(a) + b.y * Math.sin(a)) * r, p.z + (n.z * Math.cos(a) + b.z * Math.sin(a)) * r);
      bark.push(u * len, Math.cos(a) * r, Math.sin(a) * r);
      if (i < steps && j < sides) { const k = i * (sides + 1) + j; idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBark', new THREE.Float32BufferAttribute(bark, 3));
  g.setIndex(idx); g.computeVertexNormals();
  if (arc[1] - arc[0] > 6.28) { // hide the seam where the loop closes
    const N = g.attributes.normal, s = V();
    for (let i = 0; i <= steps; i++) { const a = i * (sides + 1), z = a + sides; s.fromBufferAttribute(N, a).add(t.fromBufferAttribute(N, z)).normalize(); N.setXYZ(a, s.x, s.y, s.z); N.setXYZ(z, s.x, s.y, s.z); }
  }
  return g;
}

function barkMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: COLORS.bark, roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBark; varying vec3 vBark; varying vec3 vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = aBark; vUp = vec3(normal.y, position.xz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBark; varying vec3 vUp; ${NOISE}
      float barkHeight(vec3 p) {
        vec3 w = p + .10 * vec3(0., n3(p * 3.), n3(p * 3. + 7.));
        float plate = abs(n3(w * vec3(2.6, 11., 11.)) * 2. - 1.), crack = abs(n3(w * vec3(5.5, 25., 25.) + 3.) * 2. - 1.);
        return smoothstep(0., .5, plate) * .62 + smoothstep(0., .6, crack) * .28 + n3(p * vec3(30., 70., 70.)) * .10;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bh = barkHeight(vBark), tone = n3(vBark * vec3(1.3, 4., 4.) + 20.);
        diffuseColor.rgb *= mix(.28, 1.35, bh) * mix(.8, 1.2, tone);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .36, .27) * (.5 + .7 * bh), smoothstep(.62, .74, n3(vBark * vec3(4., 6., 6.) + 40.)) * .35); // lichen
        float mossy = smoothstep(.15, .95, vUp.x + (n3(vBark * vec3(2.2, 5., 5.) + 60.) - .5) * 1.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .20, .045) * (.45 + .9 * bh), mossy * .75);`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          float keep = 1. / (1. + 60. * max(dot(sx, sx), dot(sy, sy)) * 400.); // fade detail when tiny on screen
          normal = normalize(abs(det) * normal - .030 * keep * sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2));
        }`);
  };
  return m;
}

// a leaf, 1 long, folded along its rib and arched; +Z is its length
function leafGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 4, 8), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) * 2, s = P.getY(i) + 0.5, w = 0.27 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.85) * (s >= 1 ? 0 : 1) + 0.008;
    P.setXYZ(i, x * w, Math.abs(x) * w * 0.35 - 0.28 * s * s, s);
  }
  g.computeVertexNormals();
  return g;
}
function leafMaterial(ctx, sway) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = ctx.uniforms.uTime; s.uniforms.uNight = ctx.uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vLeaf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = vec2(uv.x * 2. - 1., uv.y);
        ${sway ? 'transformed.y += position.z * position.z * .09 * sin(uTime * 1.4 + instanceMatrix[3].x * 5. + instanceMatrix[3].y * 3.);' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeaf; uniform float uNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rib = smoothstep(.10, .0, abs(vLeaf.x)), side = abs(fract((vLeaf.y - abs(vLeaf.x) * .16) * 8.) - .5);
        diffuseColor.rgb *= .86 + .35 * rib + .16 * smoothstep(.12, .0, side);`)
      .replace('#include <opaque_fragment>', `
        vec3 back = normalize((viewMatrix * vec4(-.45, .6, -.75, 0.)).xyz);
        outgoingLight += diffuseColor.rgb * vec3(1.1, 1.15, .5) * (.12 + .8 * max(dot(-normal, back), 0.)) * mix(1., .10, uNight); // light through the leaf
        #include <opaque_fragment>`);
  };
  return m;
}

export function createEnvironment(ctx) {
  const { scene, renderer } = ctx, uNight = ctx.uniforms.uNight ??= { value: 0 };

  // forest and light
  const forest = paintForest(renderer), pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(forest).texture; scene.environmentIntensity = 0.9; pmrem.dispose();
  scene.background = new THREE.Color(0x46582c);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: forest }, uNight, uTime: ctx.uniforms.uTime },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float uNight, uTime; varying vec3 vDir; ${NOISE}
      void main() { vec3 d = normalize(vDir);
        vec3 c = textureLod(map, vec2(atan(d.z, d.x) / 6.2831853 + .5, asin(d.y) / 3.14159265 + .5), 0.).rgb;
        c = min(c, vec3(1.1));
        if (uNight > 0.) {
          vec3 n = vec3(.006, .012, .026) + dot(c, vec3(.3, .55, .15)) * vec3(.075, .135, .25); // moonlit mist
          n += vec3(.10, .15, .25) * pow(max(dot(d, normalize(vec3(-.45, .42, -.75))), 0.), 9.);
          // stars through the gaps in the leaves: one per cell on the six faces of a cube
          vec3 a = abs(d); float m = max(a.x, max(a.y, a.z));
          vec2 f = (m == a.x ? d.yz : m == a.y ? d.xz : d.xy) / m * 26. + (m == a.x ? 100. + 60. * step(0., d.x) : m == a.y ? 300. + 60. * step(0., d.y) : 500. + 60. * step(0., d.z));
          vec3 id = vec3(floor(f), 3.); float h = h3(id);
          vec2 q = fract(f) - .25 - .5 * vec2(h3(id + 4.), h3(id + 8.));
          float star = step(.60, h) * smoothstep(.085, .0, length(q)) * (.65 + .35 * sin(uTime * (.6 + h) + h * 90.));
          n += vec3(.75, .85, 1.) * star * smoothstep(.02, .35, d.y) * smoothstep(.62, .38, n3(d * 5. + 4.)) * (.3 + h3(id + 12.));
          c = mix(c, n, uNight);
        }
        gl_FragColor = vec4(c, 1.); }`,
  }));
  dome.renderOrder = -1; dome.frustumCulled = false;

  const sun = new THREE.DirectionalLight(COLORS.sun, 2.35); sun.position.set(3, 5, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.04; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.2, bottom: -3.2, near: 1, far: 14 });
  const fill = new THREE.DirectionalLight(0xa9cdf0, 0.9); fill.position.set(-5, 2, 3.5);
  const rim = new THREE.DirectionalLight(0xffd890, 2.2); rim.position.set(-3.2, 4.3, -5.4);
  const hemi = new THREE.HemisphereLight(0xe4f2ea, 0x8f7d58, 1.0);
  scene.add(dome, sun, fill, rim, hemi);
  // [light, day strength, night strength, night colour]; the rim stays warm, like a lantern in the trees
  const lamps = [[sun, sun.intensity, 0.62, 0x9dbcff], [fill, fill.intensity, 0.22, 0x6f93dd], [rim, rim.intensity, 1.5, 0xffb061], [hemi, hemi.intensity, 0.20, 0x8fb0ff]]
    .map(([light, day, night, hex]) => ({ light, day, night, from: light.color.clone(), to: new THREE.Color(hex) }));
  const skyDay = scene.background.clone(), skyNight = new THREE.Color(0x060b14);
  let shown = 0;
  function setNight(n) {
    if (n === shown) return; shown = n; uNight.value = n;
    for (const l of lamps) { l.light.intensity = l.day + (l.night - l.day) * n; l.light.color.lerpColors(l.from, l.to, n); }
    scene.environmentIntensity = 0.9 - 0.78 * n; scene.background.lerpColors(skyDay, skyNight, n);
  }

  // branch and twigs
  const shape = (p, a) => 0.012 * bump(p.x, a) * (Math.abs(p.x) < 1.4 ? 0.6 : 1 + smooth(1.4, 2, Math.abs(p.x)) * (p.x < 0 ? 1.6 : 0));
  const wood = [sweep(branchCurve, branchRadius, 260, 48, { shape })];
  const twigs = [
    [[-2.05, -0.15, 0.1], [-2.3, 0.35, 0.12], [-2.42, 0.85, 0.0], [-2.75, 1.4, -0.12], 0.075],
    [[-2.36, 0.6, 0.05], [-2.15, 0.85, 0.22], [-2.08, 1.15, 0.34], [-1.95, 1.4, 0.5], 0.035],
    [[2.35, -0.22, 0.35], [2.62, -0.35, 0.7], [2.95, -0.62, 0.95], [3.1, -1.0, 1.1], 0.05],
    [[2.75, -0.05, 0.42], [2.85, 0.35, 0.35], [2.8, 0.62, 0.3], [3.05, 0.85, 0.2], 0.05],
    [[-2.75, -1.2, 0.05], [-2.35, -1.45, 0.3], [-2.05, -1.8, 0.45], [-1.95, -2.2, 0.5], 0.05],
  ].map(([a, b, c, d, r]) => ({ curve: new THREE.CatmullRomCurve3([a, b, c, d].map((p) => V(...p))), r }));
  for (const { curve, r } of twigs) wood.push(sweep(curve, (p, u) => r * (1 - 0.75 * u), 24, 8));
  const branch = new THREE.Mesh(mergeGeometries(wood), barkMaterial());
  branch.castShadow = branch.receiveShadow = true; scene.add(branch);

  // moss cushions on top; thin where the panda sits so paws keep touching the bark
  const total = branchCurve.getLength(), span = [(branchCurve.curves[0].getLength() - 0.9) / total, (branchCurve.curves[0].getLength() + 3 + 0.9) / total];
  const top = Math.PI * 1.5, moss = sweep(branchCurve, branchRadius, 170, 44, { from: span[0], to: span[1], arc: [top - 1.25, top + 1.25], shape: (p, a) => shape(p, a) - 0.004 });
  const B = moss.attributes.aBark; let k = 0;
  const m1 = new THREE.Color(0x4a6a26), m2 = new THREE.Color(0x7d9038);
  paintFur(moss, (p, n, c) => {
    const i = Math.floor(k / 45) / 170, j = (k % 45) / 44, x = B.getX(k++);
    const patch = Math.sin(p.x * 3.1 + 0.6) * Math.sin(p.z * 5 + p.x * 1.7) + 0.7 * Math.sin(p.x * 7.3 + p.z * 9) * Math.sin(x * 4.1) + 0.35 * Math.sin(p.x * 17 + p.z * 23);
    const edge = smooth(0, 0.3, Math.min(j, 1 - j)) * smooth(0, 0.12, Math.min(i, 1 - i));
    const seat = smooth(0.62, 1.0, Math.abs(p.x));
    c.copy(m1).lerp(m2, 0.5 + 0.5 * Math.sin(p.x * 5 + p.z * 8));
    return 0.075 * smooth(0.15, 1.0, patch + 1.5 * edge - 0.55) * edge * seat;
  });
  // sink the mat below the bark wherever no moss grows
  const MP = moss.attributes.position, MN = moss.attributes.normal, ML = moss.attributes.furLength;
  for (let i = 0; i < MP.count; i++) {
    const d = 0.035 * (1 - smooth(0.002, 0.03, ML.getX(i)));
    MP.setXYZ(i, MP.getX(i) - MN.getX(i) * d, MP.getY(i) - MN.getY(i) * d, MP.getZ(i) - MN.getZ(i) * d);
  }
  scene.add(createFur(ctx, moss, { shells: 12, density: 46 }));

  // leaves on the twigs
  const places = [], o = new THREE.Object3D(), q = V(), t = V(), col = new THREE.Color();
  for (const { curve } of [...twigs, { curve: branchCurve.curves[2], tip: true }]) {
    const isTip = curve === branchCurve.curves[2], n = 9;
    for (let i = 0; i < n; i++) {
      const u = i === n - 1 ? 1 : (isTip ? 0.72 : 0.3) + (isTip ? 0.28 : 0.7) * i / (n - 1), a = i * 2.4 + rnd();
      curve.getPoint(u, q); curve.getTangent(u, t);
      places.push([q.clone(), t.clone().multiplyScalar(i === n - 1 ? 2 : 0.55).add(V(Math.cos(a), 0.25 + 0.3 * rnd(), Math.sin(a) * 0.8)).normalize(), 0.24 + 0.16 * rnd()]);
    }
  }
  const leafGeo = leafGeometry(), leaves = new THREE.InstancedMesh(leafGeo, leafMaterial(ctx, true), places.length);
  places.forEach(([p, d, s], i) => {
    o.position.copy(p); o.up.set(0, 1, 0); o.lookAt(q.copy(p).add(d)); o.rotateZ((rnd() - 0.5) * 0.9); o.scale.setScalar(s); o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix); leaves.setColorAt(i, col.setHSL(0.24 + 0.06 * rnd(), 0.46 + 0.14 * rnd(), 0.28 + 0.12 * rnd()));
  });
  leaves.castShadow = leaves.receiveShadow = true; leaves.frustumCulled = false; scene.add(leaves);

  // falling leaves, kept on a ring so none drops through the panda or its tail
  const FALL = 9, falling = new THREE.InstancedMesh(leafGeo, leafMaterial(ctx, false), FALL), drop = [];
  for (let i = 0; i < FALL; i++) {
    const a = (i + rnd() * 0.7) / FALL * Math.PI * 2, r = 2.7 + 1.6 * rnd();
    drop.push({ x: Math.cos(a) * r, z: Math.sin(a) * r - 0.5, phase: rnd(), speed: 0.034 + 0.018 * rnd(), spin: 0.5 + rnd(), s: 0.14 + 0.08 * rnd() });
    falling.setColorAt(i, col.setHSL(0.09 + 0.1 * rnd(), 0.62, 0.42));
  }
  falling.frustumCulled = false; scene.add(falling);

  // drifting motes, moved on the GPU
  const MOTES = 130, mp = new Float32Array(MOTES * 3), ms = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i++) { mp.set([(rnd() - 0.5) * 10, rnd() * 6, (rnd() - 0.5) * 9], i * 3); ms[i] = rnd(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('aSeed', new THREE.BufferAttribute(ms, 1));
  const size = new THREE.Vector2(), motes = new THREE.Points(mg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: ctx.uniforms.uTime, uNight, uHeight: { value: 720 } },
    vertexShader: `attribute float aSeed; uniform float uTime, uHeight, uNight; varying float vGlow;
      void main() {
        vec3 p = position; float s = aSeed * 6.283;
        p.y = mod(p.y + uTime * (.03 + .05 * aSeed), 6.) ;
        float ends = smoothstep(0., .8, p.y) * smoothstep(6., 5.2, p.y); p.y -= 2.4;
        p.x += .35 * sin(uTime * .21 + s * 3.); p.z += .35 * cos(uTime * .17 + s * 5.);
        vec4 v = modelViewMatrix * vec4(p, 1.);
        vGlow = ends * (.35 + .65 * pow(.5 + .5 * sin(uTime * (.5 + aSeed) + s * 7.), 2.)) * smoothstep(1., 2.5, -v.z);
        // at night a third of them are fireflies: larger, blinking slowly; the rest fade away
        float fly = step(fract(aSeed * 13.7), .33), blink = pow(.5 + .5 * sin(uTime * (.7 + .8 * aSeed) + s * 11.), 3.);
        vGlow = mix(vGlow, ends * fly * blink * 2.6 * smoothstep(1., 2.5, -v.z), uNight);
        gl_PointSize = uHeight * (.010 + .022 * fract(aSeed * 7.3) + .016 * uNight * fly) * projectionMatrix[1][1] / -v.z;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying float vGlow; uniform float uNight; void main() { float d = length(gl_PointCoord - .5) * 2.;
      gl_FragColor = vec4(mix(vec3(1., .86, .5), vec3(.85, 1., .32), uNight) * vGlow * (.55 * exp(-d * d * 14.) + .10 * exp(-d * d * 3.)) * smoothstep(1., .6, d), 1.); }`,
  }));
  motes.frustumCulled = false;
  motes.onBeforeRender = (r) => { motes.material.uniforms.uHeight.value = (r.getRenderTarget() ?? r.getDrawingBufferSize(size)).height; motes.material.uniformsNeedUpdate = true; };
  scene.add(motes);

  return {
    update({ time, pose }) {
      setNight(pose.night < 0.001 ? 0 : pose.night > 0.999 ? 1 : pose.night);
      for (let i = 0; i < FALL; i++) {
        const f = drop[i], k = (f.phase + time * f.speed) % 1, w = time * f.spin + i * 2;
        o.position.set(f.x + 0.35 * Math.sin(w), 4.2 - 8 * k, f.z + 0.25 * Math.cos(w * 0.8));
        o.rotation.set(0.5 * Math.sin(w * 1.1), w * 0.6 + i, 0.8 * Math.sin(w));
        o.scale.setScalar(f.s * Math.min(1, k * 12, (1 - k) * 12)); o.updateMatrix(); falling.setMatrixAt(i, o.matrix);
      }
      falling.instanceMatrix.needsUpdate = true;
    },
  };
}
