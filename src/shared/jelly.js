// OWNER: builder-1. Name and signature are FROZEN; the look inside is yours.
// The wet-jelly skin shared by body and wings. Placeholder look for now.
import * as THREE from 'three';
import { COLORS } from './constants.js';
import { DEFORM_GLSL } from './motion.js';

// opts: { side = THREE.FrontSide, opacity = 1 }
// Geometry must supply position, normal and uv (uv.x = |u|, uv.y = v), all in rest pose.
export function createJellyMaterial(ctx, { side = THREE.FrontSide, opacity = 1 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side,
    uniforms: {
      uTime: ctx.uniforms.uTime, // shared object: never clone
      uOpacity: { value: opacity },
      uShell: { value: new THREE.Color(COLORS.shell) },
      uRim: { value: new THREE.Color(COLORS.rim) },
    },
    vertexShader: /* glsl */`
      uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      ${DEFORM_GLSL}
      void main() {
        vec4 mv = modelViewMatrix * vec4(mantaDeform(position, uTime), 1.);
        vN = normalMatrix * mantaDeformNormal(position, normal, uTime);
        vV = -mv.xyz; vUv = uv; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity; uniform vec3 uShell, uRim; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main() {
        float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.5);
        gl_FragColor = vec4(mix(uShell * .5, uRim, f), (.22 + .7 * f) * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
