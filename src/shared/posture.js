// OWNER: builder-2. Signature FROZEN. Sets the chest and head joints from the pose. root, pelvis and tail joints stay put.
// Placeholder sleep: leans forward with the head low.
import { JOINTS } from './constants.js';
import { breath, drift } from './life.js';

export function poseJoints(j, t, pose) {
  const b = breath(t), s = pose.sleep, awake = 1 - s, idle = awake * (1 - 0.85 * pose.look), k = awake * pose.look;
  j.chest.position.copy(JOINTS.chest); j.chest.position.y += 0.012 * b - 0.12 * s; j.chest.position.z += 0.1 * s;
  j.chest.rotation.set(-0.015 * b + 0.45 * s, awake * 0.03 * drift(t * 0.25, 1) + 0.15 * k * pose.lookYaw, awake * 0.02 * drift(t * 0.3, 2));
  j.head.position.copy(JOINTS.head);
  j.head.rotation.set(
    idle * 0.06 * drift(t * 0.45, 3) + 0.015 * b + 0.7 * k * pose.lookPitch + 0.35 * s - 0.25 * pose.yawn,
    idle * 0.28 * drift(t * 0.35, 4) + 0.7 * k * pose.lookYaw + 0.3 * pose.no * Math.sin(t * 13),
    idle * 0.10 * drift(t * 0.3, 5) + 0.12 * pose.bliss + 0.25 * s);
}
