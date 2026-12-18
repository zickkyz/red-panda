// OWNER: builder-3. Placeholder look and physics. createProps' interface is FROZEN.
// Food, toys, brush and effects. One active prop at a time. Kinds: apple, bamboo, ball, leaf, brush.
// A prop is { kind, position (world Vector3), state: 'drag'|'free'|'held', eaten: 0..1, hit(velocity)?, remove() }.
//   drag: input.js moves it.  free: physics here.  held: follow the midpoint of ctx.anchors.handL/handR.
import * as THREE from 'three';

const LOOK = { apple: [0.13, 0xd8342a], bamboo: [0.12, 0x6fae3a], ball: [0.17, 0x3f8fd0], leaf: [0.12, 0xe0a52c], brush: [0.12, 0xb98a5a] };

export function createProps(ctx) {
  const velocity = new THREE.Vector3(); let mesh = null;
  const props = {
    active: null,
    spawn(kind, position, state = 'drag') {
      props.active?.remove();
      const [r, color] = LOOK[kind];
      mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      mesh.castShadow = true; ctx.scene.add(mesh); velocity.set(0, 0, 0);
      const mine = mesh, prop = { kind, state, eaten: 0, position: mine.position.copy(position),
        remove() { ctx.scene.remove(mine); mine.geometry.dispose(); mine.material.dispose(); if (props.active === prop) props.active = null; } };
      if (kind === 'ball' || kind === 'leaf') prop.hit = (v) => { prop.state = 'free'; velocity.copy(v); };
      return props.active = prop;
    },
    update({ dt, anchors }) {
      const p = props.active; if (!p) return;
      if (p.state === 'held') { p.position.copy(anchors.handL).lerp(anchors.handR, 0.5); mesh.scale.setScalar(1 - 0.85 * p.eaten); }
      if (p.state === 'free') { velocity.y -= 5 * dt; p.position.addScaledVector(velocity, dt); if (p.position.y < -4) p.remove(); }
    },
  };
  return props;
}
