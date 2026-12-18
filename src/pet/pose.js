// LEAD-OWNED. The channels between the brain and the body parts. Only brain.js writes them; they are already smooth.
// Every number is 0..1 unless noted. Parts read ctx.pose in update() and never change it.
import { Vector3 } from 'three';

export const createPose = () => ({
  sleep: 0,        // 0 sitting awake .. 1 curled up asleep (takes about 2.5 s to change)
  night: 0,        // 0 day .. 1 lights off
  eyesClosed: 0,   // lids, on top of normal blinking
  happy: 0,        // sparkling eyes, raised cheeks, perky ears
  bliss: 0,        // being stroked: contented closed "smile" eyes, ears twitch, leaning into the hand
  earDroop: 0,     // hungry or sad
  tired: 0,        // heavy lids, slow movement
  yawn: 0,         // mouth wide open at 1
  mouthOpen: 0,    // opening for a bite
  chew: 0,         // strength of chewing; the rhythm is sin(2*PI*2.6*time)
  no: 0,           // refusing: small head shake
  wag: 0,          // extra tail movement on top of idle
  dirt: 0,         // dull, dusty fur
  lookYaw: 0, lookPitch: 0,  // radians, where it wants to look, relative to straight ahead (+yaw = its left, +pitch = down)
  look: 0,                   // how strongly it follows lookYaw/lookPitch instead of idling
  // Front paws: target in pelvis space; reach 0 = resting on the branch, 1 = paw at target. L is +X.
  pawL: { reach: 0, target: new Vector3(0.16, -0.02, 0.4) },
  pawR: { reach: 0, target: new Vector3(-0.16, -0.02, 0.4) },
});
// World positions that parts publish every step (main.js fills in rough defaults first).
export const createAnchors = () => ({ mouth: new Vector3(), handL: new Vector3(), handR: new Vector3() }); // head.js; body.js
