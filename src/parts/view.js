// OWNER: builder-4. Placeholder: camera control and final image (bloom goes here).
// update(ctx) runs once per fixed step; render() once per displayed frame.
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createView(ctx) {
  const { renderer, scene, camera } = ctx;
  camera.position.set(3.6, 2.6, 5.6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  return {
    update() {},
    render() { controls.update(); renderer.render(scene, camera); },
    resize(width, height, pixelRatio) {},
  };
}
