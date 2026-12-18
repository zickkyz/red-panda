// LEAD-OWNED entry. URL switches for testing:
//   ?t=4.5        simulate to 4.5 s, then freeze (repeatable screenshots)
//   ?only=head    build only these parts: head,body,tail,environment (keep environment for light)
//   ?cam=x,y,z    camera position, looking at VIEW_TARGET (applied right after createView)
import * as THREE from 'three';
import { FIXED_DT, JOINTS, VIEW_TARGET } from './shared/constants.js';
import { poseJoints } from './shared/life.js';
import { createHead } from './parts/head.js';
import { createBody } from './parts/body.js';
import { createTail } from './parts/tail.js';
import { createEnvironment } from './parts/environment.js';
import { createView } from './parts/view.js';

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

// Passed to every create*() and update().
const ctx = { renderer, scene, camera, joints, uniforms: { uTime: { value: 0 } }, time: 0, dt: FIXED_DT };

const parts = [];
for (const [name, create] of Object.entries({ environment: createEnvironment, body: createBody, head: createHead, tail: createTail })) {
  if (!only || only.includes(name)) parts.push(create(ctx));
}
const view = createView(ctx);
if (q.has('cam')) { camera.position.set(...q.get('cam').split(',').map(Number)); camera.lookAt(VIEW_TARGET); }

function resize() {
  const ratio = Math.min(devicePixelRatio, 1.75);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight);
  view.resize(innerWidth, innerHeight, ratio);
}
addEventListener('resize', resize); resize();

function step() {
  ctx.time += FIXED_DT; ctx.uniforms.uTime.value = ctx.time;
  poseJoints(joints, ctx.time); joints.root.updateMatrixWorld(true);
  for (const p of parts) p.update(ctx);
  view.update(ctx);
}
step();

if (freezeAt !== null) {
  while (ctx.time < freezeAt) step();
  renderer.setAnimationLoop(() => view.render());
} else {
  let last = performance.now(), debt = 0;
  renderer.setAnimationLoop((now) => {
    debt = Math.min(debt + Math.max(0, now - last) / 1000, 0.1); last = now;
    while (debt >= FIXED_DT) { step(); debt -= FIXED_DT; }
    view.render();
  });
}
