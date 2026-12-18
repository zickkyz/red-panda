// OWNER: builder-3. Placeholder. Pointer (mouse and touch) on the 3D scene. grab() is FROZEN: the UI calls it.
import * as THREE from 'three';
import { HEAD, TORSO } from '../shared/constants.js';

export function createInput(ctx) {
  const el = ctx.renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const plane = new THREE.Plane(), hit = new THREE.Vector3(), last = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
  const ball = new THREE.Sphere();
  let drag = null, stroking = null;
  const aim = (e) => { const r = el.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, ctx.camera); };
  const zoneAt = () => {
    for (const [zone, joint, part] of [['head', 'head', HEAD], ['body', 'pelvis', TORSO]]) {
      ball.set(ctx.joints[joint].localToWorld(c.copy(part.center)), part.radii.x + 0.08);
      if (ray.ray.intersectSphere(ball, hit)) return zone;
    }
    return null;
  };
  // Drag plane: faces the camera, through a point just in front of the panda.
  const onPlane = () => { plane.setFromNormalAndCoplanarPoint(ctx.camera.getWorldDirection(n), c.set(0, 0.95, 0.75)); return ray.ray.intersectPlane(plane, hit); };
  const move = (e) => {
    aim(e);
    if (drag) {
      if (onPlane()) drag.position.copy(hit);
      if (drag.kind === 'brush') { const z = zoneAt(); if (z) ctx.brain.stroke('brush', z, Math.min(0.2, last.distanceTo(hit))); last.copy(hit); }
      if (drag.state !== 'drag') drag = null; // the panda took it
    } else if (stroking) { const z = zoneAt(); if (z) { ctx.brain.stroke('hand', z, Math.min(0.2, last.distanceTo(hit))); last.copy(hit); } }
  };
  const end = () => {
    if (drag) { if (drag.kind === 'brush') drag.remove(); else if (drag.state === 'drag') drag.state = 'free'; }
    drag = stroking = null; if (ctx.controls) ctx.controls.enabled = true;
  };
  el.addEventListener('pointerdown', (e) => { // capture phase: runs before OrbitControls
    aim(e); if (!zoneAt()) return;
    stroking = true; last.copy(hit); ctx.controls.enabled = false; ctx.brain.stroke('hand', zoneAt(), 0.15);
  }, true);
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  return {
    // Called by a UI button's pointerdown: the prop appears under the finger and follows it.
    grab(kind, event) { aim(event); onPlane(); drag = ctx.props.spawn(kind, hit); last.copy(hit); ctx.controls.enabled = false; },
  };
}
