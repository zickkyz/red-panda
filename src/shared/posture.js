// OWNER: builder-2. Signature FROZEN. Sets the chest and head joints from the pose. root, pelvis and tail joints stay put.
import { JOINTS } from './constants.js';
import { breath, drift } from './life.js';

const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;

// Curled up asleep: the chest folds over the thighs, the chin lies on the wrists, the head is tipped on one side.
export const SLEEP = {
  chest: { y: 0.62, z: 0.1, pitch: 1.25 },                  // pelvis space
  head: { y: 0.345, z: 0.389, pitch: 0.1, yaw: 0.22, roll: 0.2 }, // position in chest space; angles as seen from outside
};

// 0 sitting .. 1 curled up: pose.sleep with a soft start and end.
export const curl = (pose) => ease(pose.sleep);
// The breath everyone should use: slower and deeper asleep (up to 1.35), and never jumping in between.
export const bodyBreath = (t, pose) => { const s = curl(pose); return s > 0 ? mix(breath(t), 1.35 * breath(t * 0.62), s) : breath(t); };

export function poseJoints(j, t, pose) {
  const b = bodyBreath(t, pose), s = curl(pose), awake = 1 - s, idle = awake * (1 - 0.85 * pose.look), k = awake * pose.look;
  const slump = awake * Math.max(pose.tired, 0.8 * pose.earDroop) * (1 - 0.8 * pose.yawn), yawn = awake * pose.yawn, bliss = awake * pose.bliss;
  const sway = bliss * Math.sin(t * 1.7), shake = awake * pose.no * Math.sin(t * 13);
  const { chest: C, head: H } = SLEEP;
  j.chest.position.set(0, mix(JOINTS.chest.y, C.y, s) + 0.012 * b - 0.03 * slump + 0.025 * yawn, C.z * s + 0.03 * slump);
  j.chest.rotation.set(
    awake * -0.015 * b + C.pitch * s + 0.17 * slump - 0.13 * yawn + 0.05 * k * pose.lookPitch,
    awake * 0.03 * drift(t * 0.25, 1) + 0.2 * k * pose.lookYaw - 0.04 * shake,
    awake * 0.02 * drift(t * 0.3, 2) + 0.05 * bliss + 0.02 * sway);
  j.head.position.set(0, mix(JOINTS.head.y, H.y, s), mix(JOINTS.head.z, H.z, s));
  j.head.rotation.set(
    idle * 0.06 * drift(t * 0.45, 3) + awake * 0.015 * b + 0.65 * k * pose.lookPitch + (H.pitch - C.pitch) * s + 0.1 * slump - 0.25 * yawn - 0.05 * bliss,
    idle * 0.28 * drift(t * 0.35, 4) + 0.65 * k * pose.lookYaw + 0.3 * shake + H.yaw * s,
    idle * 0.10 * drift(t * 0.3, 5) + 0.12 * bliss + 0.04 * sway + H.roll * s);
}
