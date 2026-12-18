// OWNER: builder-3. Pointer (mouse, touch, pen) on the 3D scene. grab() is FROZEN: the UI calls it.
// One pointer at a time is ours (`mine`); everything else belongs to OrbitControls.
import * as THREE from 'three';
import { HEAD } from '../shared/constants.js';

const LIFT = 64;                   // px: a dragged thing sits this far above a touching finger
const MAX_THROW = 6, MEMORY = 110; // units/s; ms of movement that decide the release speed
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Ellipsoids in joint space, fur included: zone, joint, centre, radii.
const R = HEAD.radii, ZONES = [
  ['head', 'head', HEAD.center, V(R.x + 0.07, R.y + 0.07, R.z + 0.09)],
  ['head', 'head', V(0.47, 0.9, 0.03), V(0.2, 0.24, 0.16)], ['head', 'head', V(-0.47, 0.9, 0.03), V(0.2, 0.24, 0.16)],
  ['body', 'chest', V(0, 0.1, 0.02), V(0.48, 0.46, 0.46)], ['body', 'pelvis', V(0, 0.42, 0), V(0.62, 0.52, 0.58)],
  ['body', 'pelvis', V(0.42, 0.12, 0.42), V(0.21, 0.24, 0.42)], ['body', 'pelvis', V(-0.42, 0.12, 0.42), V(0.21, 0.24, 0.42)],
];

export function createInput(ctx) {
  const el = ctx.renderer.domElement, { props, controls } = ctx;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), local = new THREE.Ray(), inverse = new THREE.Matrix4();
  const plane = new THREE.Plane(), hit = V(), last = V(), n = V(), c = V(), o = V(), d = V();
  let mine = null;   // pointer id we follow, or null
  let drag = null;   // the prop under the pointer
  let touch = false, atX = 0, atY = 0;
  const trail = Array.from({ length: 8 }, () => ({ t: -1e9, p: V() }));
  let newest = 0;

  const aim = (e, lift = 0) => {
    const r = el.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - lift - r.top) / r.height * 2); ray.setFromCamera(ndc, ctx.camera);
  };
  // Nearest part of the panda under the ray; the point goes to `hit`.
  const zoneAt = () => {
    let best = Infinity, zone = null;
    for (const [name, joint, centre, radii] of ZONES) {
      local.copy(ray.ray).applyMatrix4(inverse.copy(ctx.joints[joint].matrixWorld).invert());
      o.copy(local.origin).sub(centre).divide(radii); d.copy(local.direction).divide(radii); // unit sphere; t stays a world distance
      const a = d.dot(d), b = o.dot(d), k = b * b - a * (o.dot(o) - 1), t = k > 0 ? (-b - Math.sqrt(k)) / a : 0;
      if (t > 0 && t < best) { best = t; zone = name; }
    }
    for (const s of ctx.tailSpheres ?? []) { // published by tail.js
      const b = o.copy(ray.ray.origin).sub(s.center).dot(ray.ray.direction), k = b * b - o.lengthSq() + s.radius * s.radius;
      const t = k > 0 ? -b - Math.sqrt(k) : 0;
      if (t > 0 && t < best) { best = t; zone = 'body'; }
    }
    if (zone) ray.ray.at(best, hit);
    return zone;
  };
  // Drag plane: faces the camera, through a point just in front of the panda.
  const onPlane = () => {
    plane.setFromNormalAndCoplanarPoint(ctx.camera.getWorldDirection(n), c.set(0, 0.95, 0.75));
    return ray.ray.intersectPlane(plane, hit);
  };
  const looseAt = () => { // a thing lying or flying about, with a generous edge for fingers
    const p = props.active;
    return p?.state === 'free' && ray.ray.distanceToPoint(p.position) < p.radius + (touch ? 0.16 : 0.06);
  };
  const cursor = (name) => { if (el.style.cursor !== name) el.style.cursor = name; };

  const remember = (t, p) => { newest = (newest + 1) % trail.length; trail[newest].t = t; trail[newest].p.copy(p); };
  const forget = () => { for (const s of trail) s.t = -1e9; };
  // Speed over the last moments; zero when the pointer had stopped.
  const throwSpeed = (now, out) => {
    const end = trail[newest]; let first = end;
    if (now - end.t > MEMORY * 0.6) return out.set(0, 0, 0);
    for (const s of trail) if (now - s.t < MEMORY && s.t < first.t) first = s;
    const dt = (end.t - first.t) / 1000;
    return dt < 0.008 ? out.set(0, 0, 0) : out.copy(end.p).sub(first.p).divideScalar(dt).clampLength(0, MAX_THROW);
  };

  function start(e) {
    mine = e.pointerId; touch = e.pointerType === 'touch'; atX = e.clientX; atY = e.clientY;
    controls.enabled = false;
    try { el.setPointerCapture(mine); } catch { /* pointer already gone; the window listeners still work */ }
  }
  function stop() {
    const id = mine; mine = drag = null;
    if (id !== null && el.hasPointerCapture(id)) el.releasePointerCapture(id);
    props.touch.on = false; cursor(''); controls.enabled = true;
  }
  // thrownAt: event time for a throw, or null to just let go (cancel, blur and the like).
  function release(thrownAt) {
    const p = drag;
    if (p && p === props.active && p.state === 'drag') {
      if (p.kind === 'brush') p.remove();
      else { p.state = 'free'; if (thrownAt !== null) throwSpeed(thrownAt, p.velocity); }
    }
    stop();
  }

  function carry(e) { // the dragged thing follows the pointer
    aim(e, touch ? LIFT : 0);
    const zone = drag.kind === 'brush' ? zoneAt() : null;
    if (!zone && !onPlane()) return;
    if (zone) { ctx.brain.stroke('brush', zone, Math.min(0.2, last.distanceTo(hit))); props.stroked(hit); }
    last.copy(hit); drag.position.copy(hit); remember(e.timeStamp, hit);
  }
  const glow = () => { props.stroked(hit); props.touch.position.copy(hit).addScaledVector(ray.ray.direction, -0.22); }; // in front of the fur

  function move(e) {
    if (mine === null) { // hovering with a mouse: show what can be touched
      if (e.pointerType === 'mouse' && e.buttons === 0 && e.target === el) { touch = false; aim(e); cursor(looseAt() ? 'pointer' : zoneAt() ? 'grab' : ''); }
      return;
    }
    if (e.pointerId !== mine) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { release(null); return; } // let go where we could not see it
    atX = e.clientX; atY = e.clientY;
    if (drag) {
      if (drag.state !== 'drag' || drag !== props.active) stop(); // the panda took it or hit it
      else carry(e);
      return;
    }
    aim(e); const zone = zoneAt(); props.touch.on = !!zone;
    if (zone) { ctx.brain.stroke('hand', zone, Math.min(0.2, last.distanceTo(hit))); last.copy(hit); glow(); }
  }
  function down(e) { // capture phase on window: runs before OrbitControls
    if (e.target !== el || !e.isTrusted) return;
    if (mine !== null) {
      if (e.pointerId === mine || drag) return; // carrying something: other fingers do nothing
      // Second finger while stroking: hand the first one to OrbitControls too, so the two pinch and zoom.
      const id = mine, pointerType = touch ? 'touch' : 'mouse'; stop();
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, pointerType, clientX: atX, clientY: atY, button: 0, buttons: 1 }));
      return;
    }
    if (e.button !== 0 || !e.isPrimary) return;
    touch = e.pointerType === 'touch'; aim(e);
    if (looseAt()) {
      start(e); drag = props.active; drag.state = 'drag'; drag.velocity.set(0, 0, 0); forget(); cursor('grabbing'); carry(e); return;
    }
    const zone = zoneAt(); if (!zone) return;
    start(e); last.copy(hit); props.touch.on = true; glow(); cursor('grabbing'); ctx.brain.stroke('hand', zone, 0.15);
  }
  const cancel = (e) => { if (e.pointerId === mine) release(null); };
  const leave = () => { if (mine !== null) release(null); };

  addEventListener('pointerdown', down, true); addEventListener('pointermove', move);
  addEventListener('pointerup', (e) => { if (e.pointerId === mine) release(e.timeStamp); }, true);
  addEventListener('pointercancel', cancel, true); el.addEventListener('lostpointercapture', cancel);
  addEventListener('blur', leave); document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

  return {
    // Called by a UI button's pointerdown: the prop appears under the finger and follows it.
    // With a click or key event (no pointer to follow) the thing is handed to the panda instead.
    grab(kind, event) {
      leave();
      if (event?.type !== 'pointerdown') { props.offer(kind); return; }
      start(event); aim(event, touch ? LIFT : 0); if (!onPlane()) hit.set(0, 0.95, 0.75);
      drag = props.spawn(kind, hit); last.copy(hit); forget(); cursor('grabbing');
    },
  };
}
