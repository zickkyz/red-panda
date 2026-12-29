// OWNER: builder-4. Camera control and final image.
// update(ctx) runs once per fixed step; render() once per displayed frame.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HEAD, JOINTS, TAIL_CURVE, VIEW_TARGET } from '../shared/constants.js';
import { furQuality } from '../shared/fur.js';
import { createQuality } from '../shared/quality.js';

// Sharpest canvas. Phones report 3, but that doubles the pixels again for little visible gain, and heats the phone.
export const MAX_PIXEL_RATIO = 2.1;

// Runs after OutputPass, on display colours.
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAspect; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 p = (vUv - .5) * mix(vec2(1.), vec2(uAspect, 1.) / max(uAspect, 1.), .5);
      c *= mix(vec3(1.), vec3(.66, .70, .70), smoothstep(.12, .62, dot(p, p) * 1.6));
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor = vec4(c + (n - .5) / 255., 1.); // dither: no banding in the soft background
    }`,
};

export function createView(ctx) {
  const { renderer, scene, camera } = ctx;
  const q = new URLSearchParams(location.search), fixedCam = q.has('cam'), frozen = q.has('t');
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps rust orange; ACES bends it to red. Applied by OutputPass.
  renderer.toneMappingExposure = 1.0;

  // --- camera -------------------------------------------------------------------------------------------------
  const controls = new OrbitControls(camera, renderer.domElement);
  ctx.controls = controls; // input.js switches them off while petting or dragging
  controls.target.copy(fixedCam ? VIEW_TARGET : new THREE.Vector3(0.42, 0.27, 0));
  controls.enableDamping = true; controls.dampingFactor = 0.06; controls.enablePan = false;
  controls.rotateSpeed = 0.7; controls.zoomSpeed = 0.7;
  controls.minPolarAngle = 0.75; controls.maxPolarAngle = 1.72;

  // Spheres that must stay in frame: head with ears, body, feet, whole tail.
  const keep = [[0, JOINTS.chest.y + JOINTS.head.y + HEAD.center.y + 0.22, 0.1, 0.78], [0, 0.6, 0, 0.75], [0, 0, 0.6, 0.6],
    ...TAIL_CURVE.map((p) => [p.x, p.y, p.z, 0.44])];
  const home = new THREE.Vector3(2.3, 1.05, 6).normalize(), sph = new THREE.Spherical(), v = new THREE.Vector3();
  const inset = { top: 0, right: 0, bottom: 0, left: 0 }, calm = !frozen && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  // Distance at which everything fits the part of the window the interface leaves free.
  function fitDistance(width, height) {
    const full = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const ty = full * (height - inset.top - inset.bottom) / height, tx = full * (width - inset.left - inset.right) / height;
    const cy = Math.hypot(1, ty), cx = Math.hypot(1, tx);
    right.crossVectors(Y, home).normalize(); up.crossVectors(home, right);
    let d = 0;
    for (const [x, y, z, r] of keep) {
      v.set(x, y, z).sub(controls.target);
      const near = v.dot(home);
      d = Math.max(d, near + (Math.abs(v.dot(right)) + r * cx) / tx, near + (Math.abs(v.dot(up)) + r * cy) / ty);
    }
    return d * 1.03;
  }
  let fit = 0, touched = false;
  controls.addEventListener('start', () => { touched = true; });
  if (!fixedCam) { camera.position.copy(controls.target).addScaledVector(home, 7); camera.lookAt(controls.target); }

  // --- final image --------------------------------------------------------------------------------------------
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.65, 0.92), finish = new ShaderPass(FinishShader);
  for (const p of [new RenderPass(scene, camera), bloom, new OutputPass(), finish]) composer.addPass(p);

  // --- quality: resolution first, then fur shells; follows the measured speed both ways (shared/quality.js).
  // Starts at START and gets sharper only once that runs smoothly. Off for ?t= shots, so those repeat exactly.
  const START = 1, levels = [ // [pixels per CSS pixel on a screen of density d, fur]
    [(d) => Math.min(d, MAX_PIXEL_RATIO), 1],
    ...[[1, 1], [0.85, 0.9], [0.75, 0.75], [0.62, 0.6], [0.5, 0.45]].map(([k, fur]) => [(d) => Math.min(d, 1.75) * k, fur])];
  const quality = createQuality({ count: levels.length, start: START });
  let density = 1, last = 0;
  function applyLevel() {
    const [pixels, fur] = levels[frozen ? 0 : quality.level];
    furQuality.value = fur; composer.setPixelRatio(pixels(density));
  }
  function watchSpeed() {
    const now = performance.now(), ms = now - last; last = now;
    if (quality.frame(ms)) applyLevel();
  }

  // Draws everything hidden once, so that the first toy, crumb or open mouth does not stop the game to build its shader.
  let warm = false;
  function warmUp() {
    const hidden = [], empty = []; warm = true;
    scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.geometry?.instanceCount === 0) { empty.push(o.geometry); o.geometry.instanceCount = 1; }
    });
    composer.render();
    for (const o of hidden) o.visible = false;
    for (const g of empty) g.instanceCount = 0;
  }

  return {
    update() {
      if (fixedCam || touched || calm) return;
      // gentle idle sway until the viewer takes over
      sph.setFromVector3(home);
      sph.theta += 0.07 * Math.sin(ctx.time * 0.22); sph.phi += 0.02 * Math.sin(ctx.time * 0.17);
      sph.radius = camera.position.distanceTo(controls.target);
      camera.position.setFromSpherical(sph).add(controls.target);
    },
    render() {
      if (!warm && !frozen) warmUp();
      if (!frozen) watchSpeed();
      controls.update(); composer.render();
    },
    resize(width, height, pixelRatio) {
      density = pixelRatio;
      quality.setTop(density > 1.75 ? 0 : START); // the level above would look the same
      applyLevel(); composer.setSize(width, height);
      finish.uniforms.uAspect.value = width / height;
      if (fixedCam) { controls.minDistance = 0.5; controls.maxDistance = 30; return; }
      // ui.js sets ctx.uiInsets (px): centre the picture in the free part, without changing the perspective
      for (const k in inset) inset[k] = Math.min(ctx.uiInsets?.[k] ?? 0, (k === 'top' || k === 'bottom' ? height : width) * 0.4);
      const dx = (inset.right - inset.left) / 2, dy = (inset.bottom - inset.top) / 2;
      if (dx || dy) camera.setViewOffset(width, height, dx, dy, width, height); else if (camera.view) camera.clearViewOffset();
      const next = fitDistance(width, height);
      // keep the viewer's own zoom when the window changes
      const d = fit ? camera.position.distanceTo(controls.target) * next / fit : next;
      fit = next; controls.minDistance = 3.7; controls.maxDistance = Math.max(next * 1.35, 10);
      camera.far = Math.max(80, controls.maxDistance + 50); camera.updateProjectionMatrix();
      camera.position.sub(controls.target).setLength(d).add(controls.target);
    },
  };
}
