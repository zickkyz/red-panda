// OWNER: builder-4. createFur's name, arguments and input attributes are FROZEN; the look inside is yours.
// Shell fur: one mesh drawn `shells` times, pushed out along the normal, with strands cut by 3D noise.
import * as THREE from 'three';

// geometry attributes:
//   position, normal   required. May be rewritten every step (set needsUpdate): they are shared, not copied.
//   color, furLength   required, see paintFur()
//   furComb (vec3)     optional: lean direction in mesh space, length 0..1
//   rest (vec3)        optional: undeformed position, REQUIRED if position is animated, or the fur will swim
// Returns a Mesh. Move and parent it freely, but do not scale it non-uniformly.
export function createFur(ctx, geometry, { shells = 20, density = 42 } = {}) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geometry.index;
  for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
  if (!g.attributes.rest) g.setAttribute('rest', new THREE.BufferAttribute(geometry.attributes.position.array.slice(), 3));
  if (!g.attributes.furComb) g.setAttribute('furComb', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  g.setAttribute('aShell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: shells }, (_, i) => i / (shells - 1)), 1));
  g.instanceCount = shells;

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uDensity = { value: density };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 rest, furComb; attribute float furLength, aShell;
        varying vec3 vRest; varying float vShell, vLen;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest = rest; vShell = aShell; vLen = furLength;
        transformed += (normal + (furComb + vec3(0., -.35, 0.)) * aShell) * furLength * aShell;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uDensity; varying vec3 vRest; varying float vShell, vLen;
        float furHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vShell > 0.) {
          vec3 q = vRest * uDensity, c = floor(q);
          float h = furHash(c), d = length(fract(q) - .5);
          if (vLen < .002 || vShell > .25 + .75 * h || d > .75 * (1. - .75 * vShell)) discard;
        }
        diffuseColor.rgb *= mix(.55, 1.12, vLen < .002 ? .8 : vShell);`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}
