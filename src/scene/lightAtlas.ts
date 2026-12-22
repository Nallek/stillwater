import * as THREE from 'three';

// Map a periodic sheet of parallel rays through the slopes of eleven waves.
// A bilinear splat records how much light converges at each point. The other
// channels carry the broad pools of light and fine ripples used by the glass.
export function createLightAtlas() {
  const n = 256;
  const rays = new Float32Array(n * n);
  const rgba = new Uint8Array(4 * n * n);
  const waves = [
    [3, 1, .022], [1, -4, .019], [4, -3, .013], [1, 5, .012], [-5, 2, .011],
    [6, 3, .008], [3, -7, .008], [7, -5, .006], [9, 2, .005], [-6, 9, .004], [11, -3, .003]
  ].map(([x, z, a], i) => {
    const table = Float32Array.from({ length: n }, (_, j) => Math.sin(j * 2 * Math.PI / n + i * 2.4));
    return { x, z, table, spread: a * n / Math.hypot(x, z) };
  });
  const at = (x: number, z: number) => (x & 255) + (z & 255) * n;
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    let sx = x, sz = z;
    for (const w of waves) {
      const slope = w.table[(w.x * x + w.z * z) & 255] * w.spread;
      sx += w.x * slope;
      sz += w.z * slope;
    }
    const a = Math.floor(sx), b = Math.floor(sz), u = sx - a, v = sz - b;
    rays[at(a, b)] += (1 - u) * (1 - v);
    rays[at(a + 1, b)] += u * (1 - v);
    rays[at(a, b + 1)] += (1 - u) * v;
    rays[at(a + 1, b + 1)] += u * v;
    const index = 4 * at(x, z);
    const p = x * 2 * Math.PI / n, q = z * 2 * Math.PI / n;
    const dapples = .46 * Math.cos(p * 2 + Math.sin(q * 2)) + .24 * Math.sin(q * 3 + p) + .16 * Math.sin(p * 5 - q * 4) + .11 * Math.cos(p * 7 + q * 8);
    rgba[index + 1] = Math.round(127.5 + 127.5 * dapples);
    rgba[index + 2] = Math.round(127.5 + 127.5 * (.6 * Math.sin(p * 4 + q + Math.sin(q * 4)) + .4 * Math.cos(q * 7 - p * 3)));
    rgba[index + 3] = 255;
  }
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = at(x, z);
    const light = .54 * rays[i] + .115 * (rays[at(x + 1, z)] + rays[at(x - 1, z)] + rays[at(x, z + 1)] + rays[at(x, z - 1)]);
    rgba[4 * i] = Math.round(255 * THREE.MathUtils.smoothstep(light, .8, 5.2));
  }
  const tex = new THREE.DataTexture(rgba, n, n);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Project both shafts and caustics along the refracted light direction.
// Drift the distortion field separately from the light field so individual
// cells continually split and rejoin without repeating a short loop.
export const incidentGLSL = /* glsl */ `
  uniform vec2 uSunSlope;
  uniform sampler2D uLightAtlas;
  uniform float uWaterY;
  uniform float uCausticIntensity;
  uniform vec3 uCausticColor;

  vec2 incidentUV(vec3 p) {
    return p.xz + (uWaterY-p.y)*uSunSlope;
  }
  vec3 lightField(vec2 p, float t) {
    vec2 drift=vec2(.009,-.012)*t;
    vec3 swell=texture2D(uLightAtlas,p*.219+drift).rgb;
    vec2 warp=(swell.gb-.5)*.061;
    vec3 cell=texture2D(uLightAtlas,p*vec2(.625,.711)+warp-drift*.46).rgb;
    return vec3(cell.r, swell.g, cell.b);
  }
`;
