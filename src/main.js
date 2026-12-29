// LEAD-OWNED entry. URL switches for testing:
//   ?t=4.5        simulate to 4.5 s, then freeze (repeatable screenshots)
//   ?only=head    build only these parts: head,body,tail,environment (keep environment for light)
//   ?cam=x,y,z    camera position, looking at VIEW_TARGET (applied right after createView)
//   ?stats=food:10,joy:90,energy:20,clean:50   start with these stats (nothing is loaded or saved)
//   ?do=apple     scripted scene from t=0.5 s: apple, bamboo, ball, leaf, pet, brush, sleep (sleep starts at once)
//   ?ui=1         show the interface in a ?t= shot
//   ?fps=1        print the live frame rate
import * as THREE from 'three';
import { FIXED_DT, JOINTS, VIEW_TARGET } from './shared/constants.js';
import { poseJoints } from './shared/posture.js';
import { createPose, createAnchors } from './pet/pose.js';
import { createState } from './pet/state.js';
import { createBrain } from './pet/brain.js';
import { createProps } from './pet/props.js';
import { createInput } from './pet/input.js';
import { createUI } from './pet/ui.js';
import { createHead } from './parts/head.js';
import { createBody } from './parts/body.js';
import { createTail } from './parts/tail.js';
import { createEnvironment } from './parts/environment.js';
import { createView, MAX_PIXEL_RATIO } from './parts/view.js';

const q = new URLSearchParams(location.search);
const only = q.get('only')?.split(',');
const freezeAt = q.has('t') ? Number(q.get('t')) : null;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: freezeAt !== null });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

const joints = { root: new THREE.Group() };
for (const [name, parent] of [['pelvis', 'root'], ['chest', 'pelvis'], ['head', 'chest'], ['tail', 'pelvis']]) {
  joints[name] = new THREE.Group(); joints[name].name = name;
  joints[name].position.copy(JOINTS[name]); joints[parent].add(joints[name]);
}
scene.add(joints.root);

// ?fps=1 prints one FPS line after 2 s warm-up + 5 s of live running (see tools/fps.mjs).
let fps = null;
if (q.has('fps')) {
  let start = 0, from = 0, prev = 0; const times = [];
  fps = (now) => {
    start ||= now;
    if (now - start > 2000) { if (from) times.push(now - prev); else from = now; }
    prev = now;
    if (from && now - from > 5000) {
      times.sort((x, y) => x - y); fps = null;
      const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
      console.log(`FPS mean ${(1000 * times.length / (now - from)).toFixed(1)}, p95 frame ${times[Math.floor(times.length * 0.95)].toFixed(1)} ms, canvas ${renderer.domElement.width}x${renderer.domElement.height}, ${gl.getParameter(info.UNMASKED_RENDERER_WEBGL)}`);
    }
  };
}

// Passed to every create*() and update().
const ctx = { renderer, scene, camera, joints, uniforms: { uTime: { value: 0 } }, time: 0, dt: FIXED_DT,
  pose: createPose(), anchors: createAnchors() };
const live = freezeAt === null && !q.has('stats') && !q.has('do') && !q.has('fps');
const preset = Object.fromEntries((q.get('stats') ?? '').split(',').filter(Boolean).map((x) => [x.split(':')[0], Number(x.split(':')[1])]));
ctx.state = createState({ live, preset });
ctx.props = createProps(ctx);
ctx.brain = createBrain(ctx);

const parts = [];
for (const [name, create] of Object.entries({ environment: createEnvironment, body: createBody, head: createHead, tail: createTail })) {
  if (!only || only.includes(name)) parts.push(create(ctx));
}
const view = createView(ctx);
ctx.input = createInput(ctx);
const ui = freezeAt === null || q.has('ui') ? createUI(ctx) : null;
if (q.has('cam')) { camera.position.set(...q.get('cam').split(',').map(Number)); camera.lookAt(VIEW_TARGET); }

function resize() {
  const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight);
  view.resize(innerWidth, innerHeight, ratio);
}
addEventListener('resize', resize); resize();

const script = q.get('do'), from = new THREE.Vector3(1.6, 1.6, 1.6), near = new THREE.Vector3(0.25, 1.05, 0.95);
function runScript(t) {
  if (script === 'sleep') ctx.brain.setLights(false);
  if (t < 0.5) return;
  if (script === 'pet' || script === 'brush') return ctx.brain.stroke(script === 'pet' ? 'hand' : 'brush', 'head', 0.9 * FIXED_DT);
  if (script === 'sleep') return;
  if (t - FIXED_DT < 0.5) ctx.props.spawn(script, from);
  const p = ctx.props.active;
  if (p?.state === 'drag') p.position.lerpVectors(from, near, Math.min(1, (t - 0.5) / 1.2)); // carried to the panda
}

function step() {
  ctx.time += FIXED_DT; ctx.uniforms.uTime.value = ctx.time;
  if (script) runScript(ctx.time);
  ctx.brain.update();
  poseJoints(joints, ctx.time, ctx.pose); joints.root.updateMatrixWorld(true);
  joints.head.localToWorld(ctx.anchors.mouth.set(0, 0.2, 0.75)); // defaults; head.js and body.js publish the exact ones
  joints.pelvis.localToWorld(ctx.anchors.handL.set(0.16, -0.02, 0.4).lerp(ctx.pose.pawL.target, ctx.pose.pawL.reach));
  joints.pelvis.localToWorld(ctx.anchors.handR.set(-0.16, -0.02, 0.4).lerp(ctx.pose.pawR.target, ctx.pose.pawR.reach));
  for (const p of parts) p.update(ctx);
  ctx.props.update(ctx);
  view.update(ctx);
}
step();

if (freezeAt !== null) {
  while (ctx.time < freezeAt) step();
  // A frozen scene needs only a few frames (controls and composer settle), then it stops.
  let left = 4;
  renderer.setAnimationLoop(() => { if (left-- > 0) { ui?.render(); view.render(); } });
  addEventListener('resize', () => { left = 4; });
} else {
  let last = performance.now(), debt = 0;
  if (live) { const tick = () => ctx.state.tick(!ctx.brain.lights); tick(); setInterval(tick, 1000); addEventListener('visibilitychange', tick); }
  renderer.setAnimationLoop((now) => {
    debt = Math.min(debt + Math.max(0, now - last) / 1000, 0.1); last = now;
    while (debt >= FIXED_DT) { step(); debt -= FIXED_DT; }
    ui.render(); view.render();
    if (fps) fps(now);
  });
}
