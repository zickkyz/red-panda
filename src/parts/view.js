// OWNER: builder-4. Placeholder: camera control and final image.
// update(ctx) runs once per fixed step; render() once per displayed frame.
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VIEW_TARGET } from '../shared/constants.js';

export function createView(ctx) {
  const { renderer, scene, camera } = ctx;
  camera.position.set(2.6, 1.7, 6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(VIEW_TARGET); controls.enableDamping = true;
  return {
    update() {},
    render() { controls.update(); renderer.render(scene, camera); },
    resize(width, height, pixelRatio) {},
  };
}
