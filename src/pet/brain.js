// LEAD-OWNED. Decides what the panda does and writes ctx.pose. Runs first in every step.
import { Vector3 } from 'three';
import { FRONT_PAW, SHOULDER } from '../shared/constants.js';
import { drift } from '../shared/life.js';

const FOODS = { apple: 22, bamboo: 30 };   // prop kinds it eats, and how filling they are
const BITE = 0.9, BITES = 6;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const low = (x, from, to) => clamp((from - x) / (from - to)); // 0 at `from`, 1 at `to`

export function createBrain(ctx) {
  const { pose, anchors, state } = ctx, pelvis = ctx.joints.pelvis;
  const listeners = {};
  const brain = {
    mode: 'idle',       // idle | eat | play | sleep
    lights: true,
    on(name, fn) { (listeners[name] ??= []).push(fn); },   // bite, ate, refuse, pet, brush, swat, sleep, wake, yawn
    emit(name, data) { for (const fn of listeners[name] ?? []) fn(data); },
    setLights(on) { // the light button or real night time
      if (on === brain.lights) return;
      brain.lights = on; brain.emit(on ? 'wake' : 'sleep');
    },
    // kind: 'hand' | 'brush'; zone: 'head' | 'body'; amount: distance stroked in world units
    stroke(kind, zone, amount) {
      stroke = Math.min(1, stroke + amount * 0.9); strokeZone = zone;
      state.add('joy', amount * (kind === 'brush' ? 0.6 : 1.2));
      if (kind === 'brush') state.add('clean', amount * 5);
      strokeSum += amount; if (strokeSum > 1.2) { strokeSum = 0; brain.emit(kind === 'brush' ? 'brush' : 'pet', zone); }
    },
  };
  let stroke = 0, strokeZone = 'head', strokeSum = 0, food = null, phase = 0, glow = 0, refuse = 0, yawnAt = 6, yawnT = -1;
  let swat = null, cooldown = 0;
  const face = new Vector3(), v = new Vector3(), w = new Vector3(), grab = new Vector3();
  const to = (key, goal, rate) => { pose[key] += (goal - pose[key]) * (1 - Math.exp(-rate * ctx.dt)); };
  const lookAt = (world, weight) => {
    pelvis.worldToLocal(v.copy(world)).sub(face);
    to('lookYaw', clamp(Math.atan2(v.x, Math.max(v.z, 0.15)), -0.95, 0.95), 7);
    to('lookPitch', clamp(Math.atan2(-v.y, Math.hypot(v.x, v.z)), -0.6, 0.6), 7); to('look', weight, 5);
  };
  const reach = (paw, goal, world, rate = 8) => {
    if (world) pelvis.worldToLocal(v.copy(world)), paw.target.lerp(v, 1 - Math.exp(-14 * ctx.dt));
    paw.reach += (goal - paw.reach) * (1 - Math.exp(-rate * ctx.dt));
  };

  brain.update = () => {
    const { dt, time } = ctx, s = state.stats, props = ctx.props;
    face.set(0, 1.45, 0.35);
    stroke *= Math.exp(-0.9 * dt); glow *= Math.exp(-0.35 * dt); refuse = Math.max(0, refuse - dt); cooldown -= dt;

    const asleep = !brain.lights;
    let handsL = 0, handsR = 0, worldL = null, worldR = null, rate = 8, mouth = 0, chew = 0, watching = false;
    const item = props.active; // the prop being dragged or lying about, or null
    if (asleep) { if (food) { food.state = 'free'; food = null; } swat = null; brain.mode = 'sleep'; }
    else if (food) { // eating: phase < 0.6 brings it to the mouth, then bites
      brain.mode = 'eat'; phase += dt;
      const bite = Math.max(0, phase - 0.6) / BITE, up = clamp(phase / 0.6), open = Math.sin(Math.PI * clamp((bite % 1) / 0.35));
      w.copy(anchors.mouth); w.y -= 0.17 - 0.05 * open; w.z += 0.02;
      v.copy(grab).lerp(w, up * up * (3 - 2 * up)); w.copy(v);
      worldL = v.clone(); worldL.x += 0.11; worldR = w; worldR.x -= 0.11; handsL = handsR = 1; rate = 12;
      mouth = bite < BITES ? open : 0; chew = phase > 0.8 && bite % 1 > 0.35 ? 1 : 0;
      const eaten = Math.min(1, Math.floor(bite + 0.8) / BITES); if (eaten > food.eaten) { food.eaten = eaten; brain.emit('bite', food); }
      if (bite >= BITES + 0.6) {
        state.add('food', FOODS[food.kind]); state.add('joy', 4); state.add('clean', -2); glow = 1;
        brain.emit('ate', food); food.remove(); food = null;
      }
    } else {
      brain.mode = 'idle';
      if (item) {
        watching = true; lookAt(item.position, 1);
        const near = pelvis.worldToLocal(v.copy(item.position)).distanceTo(w.set(0, 0.95, 0.75));
        if (item.kind in FOODS) {
          if (s.food > 95) { if (near < 1 && refuse <= 0) { refuse = 2.2; brain.emit('refuse', item); } }
          else if (near < 1.1) {
            handsL = handsR = 1; worldL = item.position.clone(); worldL.x += 0.11; worldR = item.position.clone(); worldR.x -= 0.11;
            if (near < 0.5 || item.state === 'free') { food = item; food.state = 'held'; phase = 0; grab.copy(item.position); }
          }
        } else if (item.kind === 'ball' || item.kind === 'leaf') {
          brain.mode = 'play';
          const side = pelvis.worldToLocal(v.copy(item.position)).x >= 0 ? 1 : -1;
          const d = v.distanceTo(w.set(SHOULDER.x * side, SHOULDER.y, SHOULDER.z));
          if (!swat && d < 1.15 && cooldown <= 0 && s.energy > 4) swat = { side, t: 0, done: false };
        }
      }
      if (swat) {
        swat.t += dt; const k = swat.t < 0.2 ? 1 : 0; rate = swat.t < 0.2 ? 18 : 9;
        if (swat.side > 0) { handsL = k; worldL = item?.position.clone(); } else { handsR = k; worldR = item?.position.clone(); }
        if (!swat.done && swat.t > 0.17) {
          swat.done = true;
          if (item?.hit) {
            item.hit(v.set(swat.side * 0.8 + 0.5 * drift(time * 3, 61), 2.2, 2.0));
            state.add('joy', 3); state.add('energy', -0.8); glow = Math.max(glow, 0.8); brain.emit('swat', item);
          }
        }
        if (swat.t > 0.5) { swat = null; cooldown = 0.35; }
      }
    }
    if (!watching) to('look', 0, 2.5);
    reach(pose.pawL, handsL, worldL, rate); reach(pose.pawR, handsR, worldR, rate);

    // Feelings, from the four stats.
    const hungry = low(s.food, 35, 12), sad = low(s.joy, 35, 10), tired = low(s.energy, 35, 10);
    const bliss = asleep ? 0 : clamp(stroke * 1.6);
    if (!asleep && !food && !item && tired > 0.15 && yawnT < 0 && time > yawnAt) { yawnT = 0; brain.emit('yawn'); }
    if (yawnT >= 0) { yawnT += dt; if (yawnT > 2.4 || food) { yawnT = -1; yawnAt = time + 9 + 4 * drift(time, 62); } }
    const yawn = yawnT < 0 ? 0 : Math.sin(Math.PI * clamp(yawnT / 2.4)) ** 1.5;
    to('sleep', asleep ? 1 : 0, 1.5); to('night', asleep ? 1 : 0, 1.6);
    to('tired', tired, 2); to('yawn', yawn, 14); to('mouthOpen', mouth, 18); to('chew', chew, 10);
    to('bliss', bliss, 5); to('happy', asleep ? 0 : clamp(glow + 0.9 * low(-s.joy, -60, -90) * (1 - hungry) + 0.4 * stroke), 3);
    to('earDroop', asleep ? 0.35 : clamp(Math.max(hungry, sad) - bliss), 2.5);
    to('eyesClosed', Math.max(asleep ? 1 : 0, bliss, 0.9 * yawn, 0.45 * tired), asleep ? 2 : 6);
    to('wag', asleep ? 0 : clamp(bliss + glow * 0.8 + (brain.mode === 'play' ? 0.5 : 0)), 3);
    to('no', refuse > 1 ? 1 : 0, 8); to('dirt', low(s.clean, 60, 10), 1);
    brain.strokeZone = strokeZone;
  };
  return brain;
}
