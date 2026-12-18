// OWNER: builder-3. Placeholder: tail and tentacles as plain lines.
import * as THREE from 'three';
import { COLORS, ORDER } from '../shared/constants.js';
import { TAIL_ROOT, bellyPoint } from '../shared/shape.js';
import { deform } from '../shared/motion.js';

export function createAppendages(ctx) {
  const object = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: COLORS.rim, transparent: true, opacity: 0.6 });
  const items = [{ root: TAIL_ROOT, dir: new THREE.Vector3(0, 0, -2.5) }];
  for (const u of [-0.15, -0.05, 0.05, 0.15]) items.push({ root: bellyPoint(u, 0.5), dir: new THREE.Vector3(0, -1.6, -0.6) });
  for (const it of items) {
    it.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), it.dir]), mat);
    it.line.renderOrder = ORDER.tentacles; object.add(it.line);
  }
  return { object, update(ctx) { for (const it of items) deform(it.line.position.copy(it.root), ctx.time); } };
}
