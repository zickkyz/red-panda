// LEAD-OWNED entry. URL switches for testing:
//   ?t=4.5        simulate to 4.5 s, then freeze (repeatable screenshots)
//   ?only=body    show only these parts: body,wings,appendages,environment
//   ?cam=x,y,z    camera position, looking at the origin (applied after view is created)
import * as THREE from 'three';
import { FIXED_DT } from './shared/constants.js';
import { rootPose } from './shared/motion.js';
import { createBody } from './parts/body.js';
import { createWings } from './parts/wings.js';
import { createAppendages } from './parts/appendages.js';
import { createEnvironment } from './parts/environment.js';
import { createView } from './parts/view.js';

const q = new URLSearchParams(location.search);
const only = q.get('only')?.split(',');
const freezeAt = q.has('t') ? Number(q.get('t')) : null;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: freezeAt !== null });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
const rig = new THREE.Group(); // the animal: body, wings and appendages live here
scene.add(rig);

// Passed to every create*() and update(). uniforms.uTime is shared by reference.
const ctx = { renderer, scene, camera, rig, uniforms: { uTime: { value: 0 } }, time: 0, dt: FIXED_DT };

const parts = [];
for (const [name, create, parent] of [
  ['environment', createEnvironment, scene], ['body', createBody, rig],
  ['wings', createWings, rig], ['appendages', createAppendages, rig],
]) {
  if (only && !only.includes(name)) continue;
  const part = create(ctx);
  parent.add(part.object); parts.push(part);
}
const view = createView(ctx);
if (q.has('cam')) { camera.position.set(...q.get('cam').split(',').map(Number)); camera.lookAt(0, 0, 0); }

function resize() {
  const ratio = Math.min(devicePixelRatio, 1.75);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight);
  view.resize(innerWidth, innerHeight, ratio);
}
addEventListener('resize', resize); resize();

function step() {
  ctx.time += FIXED_DT; ctx.uniforms.uTime.value = ctx.time;
  rootPose(rig, ctx.time); rig.updateMatrixWorld(true);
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
