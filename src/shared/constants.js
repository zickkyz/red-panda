// LEAD-OWNED. Read-only for builders: ask on the board if a value must change.
// Y up, the panda faces +Z, its left is +X. The seated panda is about 2.3 units tall.
// y = 0 is the top of the branch, where it sits. All joint offsets are parent-local.
import { Vector3 } from 'three';
const v = (x, y, z) => new Vector3(x, y, z);

export const FIXED_DT = 1 / 60; // update() always receives this step
export const VIEW_TARGET = v(0, 0.75, 0);

// Joints (Groups in ctx.joints): root > pelvis > chest > head, and pelvis > tail.
export const JOINTS = {
  pelvis: v(0, 0, 0),
  chest: v(0, 0.75, 0),         // in pelvis space
  head: v(0, 0.47, 0.08),       // in chest space: top of neck (rest: y = 1.22)
  tail: v(0, 0.22, -0.42),      // in pelvis space: tail root
};

// Agreed volumes, so neighbouring parts overlap with no gap. Radii exclude fur.
export const TORSO = { center: v(0, 0.62, 0), radii: v(0.55, 0.68, 0.5) };     // pelvis space
export const HEAD = { center: v(0, 0.42, 0.08), radii: v(0.68, 0.54, 0.55) };  // head space
export const NECK_RADIUS = 0.36;   // torso must reach the head joint with about this radius
export const TAIL_RADIUS = 0.27;   // at the thickest; about 0.14 at the root

// Contact points, pelvis space, for the +X side; mirror x for the other.
export const HIND_FOOT = v(0.44, 0.0, 0.66);  // legs over the branch, soles forward
export const FRONT_PAW = v(0.16, -0.02, 0.40); // resting on the branch between the feet
export const SHOULDER = v(0.36, 0.98, 0.14);

// Tail rest curve, pelvis space, starting at JOINTS.tail: behind the branch, then drooping at +X.
export const TAIL_CURVE = [
  JOINTS.tail, v(0.45, 0.15, -0.74), v(1.05, 0.0, -0.74),
  v(1.52, -0.45, -0.68), v(1.64, -1.05, -0.6), v(1.45, -1.55, -0.5),
];

// Branch: a straight cylinder along X for |x| < 1.4; free to bend beyond that.
export const BRANCH = { center: v(0, -0.42, 0.12), radius: 0.42 };

export const COLORS = {
  rust: 0xc4501c, rustDark: 0x8a2f12, ochre: 0xe9a35c, cream: 0xfff1dd,
  dark: 0x2a1613, nose: 0x1b1110, eye: 0x2b1408, earInner: 0xf6dcc0,
  bark: 0x6b4a35, moss: 0x7c9a4a, leaf: 0x6fae5a, sky: 0xcfe3d4, sun: 0xffe2b0,
};
