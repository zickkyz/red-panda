// OWNER: builder-4. createFur's name, arguments and input attributes are FROZEN; the look inside is yours.
// Shell fur: one mesh drawn `shells` times, pushed out along the normal. Strands come from one shared 3D texture
// holding a height field (R = strand height, G = strand id), sampled at the rest position: one fetch per fragment,
// tapering tips, and mipmaps that melt strands into soft fluff far away.
import * as THREE from 'three';

// Cheap quality control: scales the shell count of all fur, 0.4..1. view.js lowers it on slow machines.
export const furQuality = { value: 1 };

const CELLS = 24, RES = 96;
let strandTexture;
function getStrands() {
  if (strandTexture) return strandTexture;
  let seed = 1234567;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const data = new Uint8Array(RES ** 3 * 2), k = RES / CELLS, R = 1.0 * k, wrap = (i) => (i + RES) % RES;
  for (let z = 0; z < CELLS; z++) for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
    const cx = (x + rnd()) * k, cy = (y + rnd()) * k, cz = (z + rnd()) * k, h = 255 * (0.5 + 0.5 * rnd()), id = 255 * rnd();
    for (let c = Math.ceil(cz - R); c <= cz + R; c++) for (let b = Math.ceil(cy - R); b <= cy + R; b++) for (let a = Math.ceil(cx - R); a <= cx + R; a++) {
      const H = h * (1 - ((a - cx) ** 2 + (b - cy) ** 2 + (c - cz) ** 2) / (R * R)), o = ((wrap(c) * RES + wrap(b)) * RES + wrap(a)) * 2;
      if (H > data[o]) { data[o] = H; data[o + 1] = id; }
    }
  }
  const t = strandTexture = new THREE.Data3DTexture(data, RES, RES, RES);
  t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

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
  g.instanceCount = shells;

  const uShells = { value: shells }, uNight = ctx.uniforms.uNight ??= { value: 0 }; // environment.js moves uNight
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 1 });
  mat.alphaToCoverage = true; // soft strand edges, using the composer's MSAA
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uShells, uStrands: { value: getStrands() }, uScale: { value: density * 1.9 / CELLS }, uTime: ctx.uniforms.uTime, uNight,
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 rest, furComb, color; attribute float furLength;
        uniform float uShells, uTime;
        varying vec3 vRest; varying float vShell;
        centroid varying vec3 vFur; centroid varying float vLen; // centroid: no wild colours on edge-on triangles under MSAA`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest = rest; vLen = furLength; vFur = color;
        vShell = float(gl_InstanceID) / max(uShells - 1., 1.);
        // lean: combing, gravity, loose tufts and a breath of wind; it grows towards the tip
        vec3 lean = furComb + vec3(0., -.3, 0.)
          + .16 * sin(rest.yzx * 13. + 2.1 * sin(rest.zxy * 7.))
          + .035 * sin(uTime * vec3(1.3, 1.1, 1.7) + rest.zxy * 4.);
        lean -= normal * min(dot(lean, normal), 0.);
        transformed += furLength * vShell * (normal * (1. - .22 * dot(lean, lean) * vShell) + lean * (.35 + .65 * vShell));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler3D uStrands; uniform float uScale, uNight;
        varying vec3 vRest; varying float vShell;
        centroid varying vec3 vFur; centroid varying float vLen; // centroid: no wild colours on edge-on triangles under MSAA`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vFur;
        float furry = smoothstep(.002, .02, vLen), furTip = 1.;
        {
          // slight waviness: strands drift sideways towards the tip and gather into tufts
          vec3 wave = sin(vRest.yzx * 31. + 1.7 * sin(vRest.zxy * 19.));
          vec2 strand = texture(uStrands, vRest * uScale + wave * vShell * .012, -.8).rg;
          float tuft = .5 + .5 * wave.x * wave.y;
          if (vShell > 0.) {
            if (vLen < .002) discard;
            float edge = strand.r * mix(.84, 1.08, tuft) - vShell * .93;
            diffuseColor.a = clamp(edge / max(fwidth(strand.r), .02) + .5, 0., 1.);
            if (diffuseColor.a < .15) discard;
          }
          furTip = mix(1., vShell, furry);
          vec3 c = diffuseColor.rgb;
          float grey = dot(c, vec3(.3, .6, .1));
          c *= mix(1., mix(.74, 1.22, strand.g), furry);                        // each strand its own tone
          c *= mix(vec3(.50, .44, .42), vec3(1.14, 1.12, 1.08), pow(furTip, .7)); // deep roots, light tips
          c += furry * furTip * .020 * (1. - smoothstep(.0, .12, grey)) * vec3(1., .72, .56); // dark fur keeps form
          diffuseColor.rgb = c;
        }`)
      .replace('#include <opaque_fragment>', `
        {
          // no specular: fur is matte, and grazing shells would sparkle
          outgoingLight = min(totalDiffuse, diffuseColor.rgb * 4.);
          // light scattered through the tips: a soft warm rim, strongest towards the back light
          vec3 V = normalize(vViewPosition);
          float f = pow(1. - clamp(dot(normal, V), 0., 1.), 2.6) * furry * furTip;
          vec3 back = normalize((viewMatrix * vec4(-.45, .6, -.75, 0.)).xyz);
          float b = .25 + .75 * smoothstep(-.5, .9, dot(normal, back));
          outgoingLight += f * b * (diffuseColor.rgb * 1.5 + .06) * mix(vec3(1.15, 1., .82), vec3(.80, .56, .34), uNight);
          // unlit fur: bounce inside the coat keeps rust orange instead of deep red
          outgoingLight += diffuseColor.rgb * mix(vec3(.10, .115, .10), vec3(.030, .032, .045), uNight) * furry;
        }
        #include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  // Only the skin casts shadows: cheap, and free of strand noise.
  const count = () => Math.max(Math.min(shells, 6), Math.round(shells * furQuality.value));
  mesh.onBeforeShadow = () => { g.instanceCount = 1; };
  mesh.onAfterShadow = () => { g.instanceCount = count(); };
  mesh.onBeforeRender = () => {
    const n = count(); g.instanceCount = n;
    if (uShells.value !== n) { uShells.value = n; mat.uniformsNeedUpdate = true; }
  };
  return mesh;
}
