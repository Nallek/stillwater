import * as THREE from 'three';
import { CURRENT_TANK_TIER, INNER_HALF_D, INNER_HALF_W, WATER_Y } from './constants';

const MAX_RIPPLES = 6;

// Shared by the color and linework passes so ink follows each moving leaf.
export const swayDeclarations = 'uniform float uTime;\nuniform float uSwayAmp;\nuniform float uPlantLush;\n';
export const swayVertex = `
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float hMask = clamp((wp0.y - 0.24) / 1.12, 0.0, 1.0);
        transformed.y -= max(0.0, wp0.y - 0.26) * (1.0 - uPlantLush) * 0.45;
        float wBend = hMask * hMask * uSwayAmp;
        transformed.x += sin(uTime * 1.18 + wp0.x * 2.9 + wp0.z * 1.8 + wp0.y * 1.6) * wBend;
        transformed.z += cos(uTime * 0.94 + wp0.z * 2.5 - wp0.x * 1.7 + wp0.y * 1.3) * wBend * 0.85;
`;

export interface WaterRig {
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  triggerRipple: (x: number, z: number, strength?: number) => void;
  rebuildForTier: () => void;
  update: (time: number, dt: number) => void;
  setMood: (tint: string, deep: string, beam: string, caustic: string) => void;
  setSunStrength: (strength: number) => void;
  setAlgaeTint: (bloomFactor: number) => void;
  setTanninTint: (tanninFactor: number) => void;
  causticUniforms: {
    uTime: { value: number };
    uCausticIntensity: { value: number };
    uCausticColor: { value: THREE.Color };
    uPlantLush: { value: number };
    uWaterY: { value: number };
  };
}

export function waterWaveOffset(x: number, z: number, t: number): number {
  return (
    Math.sin(x * 3.2 + t * 1.65) * 0.011 +
    Math.cos(z * 3.8 - t * 1.35) * 0.009 +
    Math.sin((x - z) * 4.5 + t * 2.1) * 0.005
  );
}

/**
 * Injects shimmering underwater caustics (NaN-safe!) + subtle liquid depth harmonization
 * into any MeshStandardMaterial placed inside the aquarium.
 */
export function enhanceUnderwaterMaterial(
  mat: THREE.MeshStandardMaterial,
  causticUniforms: WaterRig['causticUniforms'],
  causticAmount = 1.0,
  swayAmp = 0.0
): void {
  if (swayAmp > 0) mat.userData.current = { amplitude: swayAmp, uniforms: causticUniforms };
  mat.customProgramCacheKey = () => `uw_v2_${swayAmp > 0 ? 'sway' : 'static'}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = causticUniforms.uTime;
    shader.uniforms.uCausticIntensity = causticUniforms.uCausticIntensity;
    shader.uniforms.uCausticColor = causticUniforms.uCausticColor;
    shader.uniforms.uPlantLush = causticUniforms.uPlantLush;
    shader.uniforms.uWaterY = causticUniforms.uWaterY;
    shader.uniforms.uCausticAmount = { value: causticAmount };
    shader.uniforms.uSwayAmp = { value: swayAmp };

    const swayDecl = swayAmp > 0 ? swayDeclarations : '';
    const swayCode = swayAmp > 0 ? swayVertex : '';

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${swayDecl}
        varying vec3 vUwWorldPos;
        varying vec3 vUwWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${swayCode}`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vUwWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vUwWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uCausticIntensity;
        uniform vec3 uCausticColor;
        uniform float uCausticAmount;
        uniform float uWaterY;
        varying vec3 vUwWorldPos;
        varying vec3 vUwWorldNormal;

        // Smooth, singularity-free underwater caustic web (zero division-by-zero!)
        float uwCaustic(vec2 p, float t) {
          // Intersect three warped wave families. A soft skirt surrounds each hot core.
          vec2 q = p + 0.54 * sin(p.yx * 1.7 + vec2(0.52,-0.64)*t)
                     + 0.21 * cos(p.xy * 3.1 - t * 0.6);
          vec3 phases = vec3(q.x * 3.5, q.y * 3.9, (q.x + q.y) * 2.45);
          vec3 wave = sin(phases + vec3(0.72,-0.48,0.53)*t);
          float d = min(abs(wave.x-wave.z), abs(wave.y+wave.z));
          float glow = 1.0 - smoothstep(0.0, 0.34, d);
          return glow * (0.22 + 0.58 * glow) * (0.65 + 0.35 * wave.y);
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        float belowWater = 1.0 - smoothstep(uWaterY - 0.12, uWaterY + 0.05, vUwWorldPos.y);
        float upFacing = 0.16 + 0.84 * smoothstep(-0.2, 0.78, vUwWorldNormal.y);
        vec2 cUv = vUwWorldPos.xz * 1.9 + vec2(vUwWorldPos.y * 0.24, -vUwWorldPos.y * 0.14);
        float cVal = uwCaustic(cUv, uTime);
        float depthFade = mix(0.7, 1.0, clamp((vUwWorldPos.y - 0.15) / max(1.5, uWaterY - 0.15), 0.0, 1.0));
        gl_FragColor.rgb += uCausticColor * cVal * upFacing * belowWater * depthFade * uCausticIntensity * uCausticAmount * 0.36;

        float depth = clamp((uWaterY - vUwWorldPos.y) / uWaterY, 0.0, 1.0);
        gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.89, 0.96), depth * belowWater);
        // Transmitted light through thin leaves, concentrated at the crown.
        ${swayAmp > 0 ? `float rim = 1.0 - abs(dot(normalize(cameraPosition - vUwWorldPos), normalize(vUwWorldNormal)));
        gl_FragColor.rgb += diffuseColor.rgb * (0.18 + 0.52 * rim * rim) * (1.18 - depth) * uCausticIntensity;` : ''}

        #include <dithering_fragment>
        `
      );
  };
}

export function createWaterSystem(): WaterRig {
  const group = new THREE.Group();

  const ripples: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    ripples.push(new THREE.Vector4(0, 0, -99, 0));
  }
  let rippleCursor = 0;
  let currentTime = 0;

  const causticUniforms = {
    uTime: { value: 0 },
    uCausticIntensity: { value: 0.78 },
    uCausticColor: { value: new THREE.Color('#fff5d8') },
    uPlantLush: { value: 1.0 },
    uWaterY: { value: WATER_Y },
  };

  // 1. Animated Interactive Water Surface
  const surfaceUniforms = {
    uTime: { value: 0 },
    uTint: { value: new THREE.Color('#79bcc0') },
    uDeep: { value: new THREE.Color('#3d7982') },
    uSunColor: { value: new THREE.Color('#fff5dc') },
    uSunStrength: { value: 0.78 },
    uRipples: { value: ripples },
  };

  const surfaceGeo = new THREE.PlaneGeometry(INNER_HALF_W * 2, INNER_HALF_D * 2, 56, 56);
  surfaceGeo.rotateX(-Math.PI * 0.5);

  const surfaceMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: surfaceUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vRippleCrest;

      float waveHeight(vec2 p, float t, out float rCrest) {
        float h =
          sin(p.x * 3.2 + t * 1.65) * 0.011 +
          cos(p.y * 3.8 - t * 1.35) * 0.009 +
          sin((p.x - p.y) * 4.5 + t * 2.1) * 0.005;

        rCrest = 0.0;
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 r = uRipples[i];
          float age = t - r.z;
          if (age > 0.0 && age < 3.4 && r.w > 0.001) {
            float d = length(p - r.xy);
            float radius = age * 0.92;
            float delta = (d - radius) * 6.5;
            float ring = exp(-delta * delta);
            float fade = exp(-age * 1.15) * r.w;
            float osc = sin((d - radius) * 26.0);
            h += osc * ring * fade * 0.026;
            rCrest += abs(osc) * ring * fade;
          }
        }
        return h;
      }

      void main() {
        vUv = uv;
        vec3 pos = position;
        float rCrest = 0.0;
        pos.y += waveHeight(pos.xz, uTime, rCrest);
        vRippleCrest = rCrest;

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uDeep;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vRippleCrest;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float n1 = noise(vWorldPos.xz * 3.8 + vec2(uTime * 0.45, -uTime * 0.3));
        float n2 = noise(vWorldPos.xz * 6.5 + vec2(-uTime * 0.32, uTime * 0.5));
        vec3 normal = normalize(vec3((n1 - 0.5) * 0.28, 1.0, (n2 - 0.5) * 0.28));

        float ndv = abs(dot(normal, viewDir));
        float fresnel = pow(max(0.0, 1.0 - ndv), 2.4);

        // Long broken reflections of the lamp and window mullions.
        vec2 ref = reflect(-viewDir, normal).xz + vec2(n1, n2) * 0.12;
        float lite = sin(ref.x * 19.0 + ref.y * 8.0 + n2);
        float band = smoothstep(0.46, 0.96, lite) * smoothstep(0.32, 0.68, n1);
        float glint = smoothstep(0.94, 0.999, lite) * smoothstep(0.46, 0.59, n2);
        float rippleWhite = smoothstep(0.18, 0.65, vRippleCrest);

        vec2 edge = min(vUv, 1.0 - vUv);
        float meniscus = 1.0 - smoothstep(0.0, 0.013, min(edge.x, edge.y));

        vec3 baseCol = mix(uDeep, uTint, 0.55 + fresnel * 0.45);
        vec3 col = mix(baseCol, uSunColor, clamp(band * 0.62 * uSunStrength + rippleWhite * 0.78 + meniscus * 0.72, 0.0, 1.0));

        float alpha = clamp(0.30 + fresnel * 0.32 + band * 0.22 + rippleWhite * 0.38 + meniscus * 0.45, 0.0, 0.84);
        gl_FragColor = vec4(col + uSunColor * glint * uSunStrength * 0.88, alpha);
      }
    `,
  });

  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.position.y = WATER_Y;
  surfaceMesh.renderOrder = 8;
  surfaceMesh.userData.skipOutline = true;
  group.add(surfaceMesh);

  // Far walls absorb the room color under water. The near glass stays clear.
  const volUniforms = {
    uHaze: { value: 0 },
    uIllumination: { value: 1 },
    uTint: { value: new THREE.Color('#79bcc0') },
    uDeep: { value: new THREE.Color('#3d7982') },
    uTime: { value: 0 },
  };
  const volMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: volUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform vec3 uDeep;
      uniform float uTime;
      uniform float uHaze;
      uniform float uIllumination;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        float h = vUv.y;
        float ray = vWorldPos.x + vWorldPos.z * 0.47 - vWorldPos.y * 0.36;
        float shafts = sin(ray*8.0 + sin(ray*5.0 + uTime*0.38)) * 0.5 + 0.5;
        float luster = sin(ray*21.0 - uTime*0.36) * 0.5 + 0.5;
        float edge = smoothstep(0.0, 0.28, min(vUv.x, 1.0 - vUv.x));
        vec3 bed = uDeep * vec3(0.23,0.44,0.56);
        vec3 lagoon = mix(bed, uTint * vec3(0.50,1.04,0.91), h*h);
        lagoon *= uIllumination * (0.82 + 0.15*edge + h*(0.24*shafts + 0.09*luster));
        // Absorption is strongest along the bed. Leave the studio visible through the water.
        gl_FragColor = vec4(lagoon, 0.55 - 0.29 * h + 0.16*uHaze);
      }
    `,
  });

  // Only tint the submerged sides. Leave the interactive water surface unobstructed.
  function immersionWalls(height: number) {
    const walls = new THREE.BoxGeometry(INNER_HALF_W * 2, height, INNER_HALF_D * 2);
    const idx = walls.index!.array;
    walls.setIndex([...idx.slice(0, 12), ...idx.slice(24)]);
    walls.clearGroups();
    return walls;
  }
  const waterHeight = WATER_Y - 0.18;
  const volMesh = new THREE.Mesh(immersionWalls(waterHeight), volMat);
  volMesh.userData.skipOutline = true;
  volMesh.position.y = 0.18 + waterHeight * 0.5;
  volMesh.renderOrder = -5;
  group.add(volMesh);

  // 3. Parallel Painterly Diagonal Sunbeams (all aligned harmoniously with the window sun — zero crossing X!)
  const beamUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color('#fff0c8') },
    uStrength: { value: 0.78 },
  };
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: beamUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec2 vUv;

      void main() {
        // Soft feathery Gaussian-like envelope across beam width and length
        float horiz = pow(sin(clamp(vUv.x, 0.0, 1.0) * 3.14159), 2.2);
        float vert = smoothstep(0.0, 0.68, vUv.y) * (1.0 - smoothstep(0.86, 0.97, vUv.y));
        float ray1 = 0.5 + 0.5 * sin(vUv.x * 14.0 + uTime * 0.65);
        float ray2 = 0.5 + 0.5 * sin(vUv.x * 7.5 - uTime * 0.42 + 1.2);
        float shimmer = mix(0.55, 1.0, ray1 * 0.55 + ray2 * 0.45);
        float threads = 0.5 + 0.5 * sin(vUv.x*33.0 + 2.0*ray1 + uTime*0.48);
        float alpha = horiz * vert * shimmer * (0.13 + 0.07*threads) * uStrength;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const beamsGroup = new THREE.Group();
  group.add(beamsGroup);

  function rebuildForTier() {
    causticUniforms.uWaterY.value = WATER_Y;

    // Rebuild surface mesh for new tank width & depth
    const segX = Math.max(48, Math.round(INNER_HALF_W * 26));
    const nextSurfGeo = new THREE.PlaneGeometry(INNER_HALF_W * 2, INNER_HALF_D * 2, segX, 48);
    nextSurfGeo.rotateX(-Math.PI * 0.5);
    surfaceMesh.geometry.dispose();
    surfaceMesh.geometry = nextSurfGeo;
    surfaceMesh.position.y = WATER_Y;

    // Rebuild translucent water-edge volume
    const wh = WATER_Y - 0.18;
    const nextVolGeo = immersionWalls(wh);
    volMesh.geometry.dispose();
    volMesh.geometry = nextVolGeo;
    volMesh.position.y = 0.18 + wh * 0.5;

    // Rebuild cathedral-like parallel volumetric sunbeams spanning the entire tank width & height!
    while (beamsGroup.children.length > 0) {
      const ch = beamsGroup.children[0] as THREE.Mesh;
      ch.geometry?.dispose();
      beamsGroup.remove(ch);
    }
    const beamCount = CURRENT_TANK_TIER === 3 ? 8 : CURRENT_TANK_TIER === 2 ? 5 : 3;
    const beamH = Math.max(1.55, WATER_Y - 0.22);
    const beamY = 0.22 + beamH * 0.54;
    for (let i = 0; i < beamCount; i++) {
      const t = (i / (beamCount - 1)) * 2 - 1;
      const bx = t * (INNER_HALF_W * 0.72) + (i % 2 === 0 ? 0.12 : -0.08);
      const bz = ((i % 3) - 1) * (INNER_HALF_D * 0.26);
      const bw = CURRENT_TANK_TIER === 3 ? 1.25 : 0.92;
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(bw, beamH), beamMat);
      beam.position.set(bx, beamY, bz);
      beam.rotation.set(0.05, 0.26, -0.34);
      beam.renderOrder = 6;
      beam.userData.skipOutline = true;
      beamsGroup.add(beam);
    }
  }

  rebuildForTier();

  const baseTint = new THREE.Color('#79bcc0');
  const baseDeep = new THREE.Color('#3d7982');
  const algaeTint = new THREE.Color('#7aa356');
  const algaeDeep = new THREE.Color('#476b33');
  const tanninTint = new THREE.Color('#c89c5e');
  const tanninDeep = new THREE.Color('#7a552c');
  let curAlgaeFactor = 0;
  let curTanninFactor = 0;

  function applyWaterColors() {
    surfaceUniforms.uTint.value
      .copy(baseTint)
      .lerp(tanninTint, curTanninFactor)
      .lerp(algaeTint, curAlgaeFactor);
    surfaceUniforms.uDeep.value
      .copy(baseDeep)
      .lerp(tanninDeep, curTanninFactor)
      .lerp(algaeDeep, curAlgaeFactor);
    volUniforms.uHaze.value = Math.min(1, curAlgaeFactor + curTanninFactor);
    volUniforms.uTint.value.copy(surfaceUniforms.uTint.value);
    volUniforms.uDeep.value.copy(surfaceUniforms.uDeep.value);
  }

  return {
    group,
    surfaceMesh,
    causticUniforms,
    rebuildForTier,
    triggerRipple(x: number, z: number, strength = 1.0) {
      ripples[rippleCursor].set(
        THREE.MathUtils.clamp(x, -INNER_HALF_W * 0.92, INNER_HALF_W * 0.92),
        THREE.MathUtils.clamp(z, -INNER_HALF_D * 0.92, INNER_HALF_D * 0.92),
        currentTime,
        strength
      );
      rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    },
    update(time: number) {
      currentTime = time;
      causticUniforms.uTime.value = time;
      surfaceUniforms.uTime.value = time;
      volUniforms.uTime.value = time;
      beamUniforms.uTime.value = time;
    },
    setMood(tint: string, deep: string, beam: string, caustic: string) {
      baseTint.set(tint);
      volUniforms.uIllumination.value = 0.35 + 1.2 * baseTint.g;
      baseDeep.set(deep);
      applyWaterColors();
      beamUniforms.uColor.value.set(beam);
      causticUniforms.uCausticColor.value.set(caustic);
    },
    setAlgaeTint(bloomFactor: number) {
      curAlgaeFactor = THREE.MathUtils.clamp(bloomFactor, 0, 0.72);
      applyWaterColors();
    },
    setTanninTint(tanninFactor: number) {
      curTanninFactor = THREE.MathUtils.clamp(tanninFactor, 0, 0.34);
      applyWaterColors();
    },
    setSunStrength(strength: number) {
      causticUniforms.uCausticIntensity.value = strength;
      surfaceUniforms.uSunStrength.value = strength;
      beamUniforms.uStrength.value = strength;
    },
  };
}
