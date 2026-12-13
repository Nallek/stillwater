import * as THREE from 'three';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y } from './constants';

const MAX_RIPPLES = 6;

export interface WaterRig {
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  triggerRipple: (x: number, z: number, strength?: number) => void;
  update: (time: number, dt: number) => void;
  setMood: (tint: string, deep: string, beam: string, caustic: string) => void;
  setSunStrength: (strength: number) => void;
  causticUniforms: {
    uTime: { value: number };
    uCausticIntensity: { value: number };
    uCausticColor: { value: THREE.Color };
  };
}

export function waterWaveOffset(x: number, z: number, t: number): number {
  return (
    Math.sin(x * 3.2 + t * 1.65) * 0.011 +
    Math.cos(z * 3.8 - t * 1.35) * 0.009 +
    Math.sin((x - z) * 4.5 + t * 2.1) * 0.005
  );
}

export function enhanceUnderwaterMaterial(
  mat: THREE.MeshStandardMaterial,
  causticUniforms: WaterRig['causticUniforms'],
  causticAmount = 1.0
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = causticUniforms.uTime;
    shader.uniforms.uCausticIntensity = causticUniforms.uCausticIntensity;
    shader.uniforms.uCausticColor = causticUniforms.uCausticColor;
    shader.uniforms.uCausticAmount = { value: causticAmount };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vUwWorldPos;
        varying vec3 vUwWorldNormal;`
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
        varying vec3 vUwWorldPos;
        varying vec3 vUwWorldNormal;

        float uwCaustic(vec2 p, float t) {
          vec2 i = p;
          float c = 0.0;
          for (int n = 0; n < 3; n++) {
            float fn = float(n + 1);
            i = p + vec2(
              cos(t * 0.72 * fn - i.x * 1.45) + sin(t * 0.52 + i.y * 1.55),
              sin(t * 0.62 * fn - i.y * 1.5) + cos(t * 0.48 + i.x * 1.35)
            );
            c += 1.0 / length(vec2(
              p.x / (sin(i.x + t * 0.42) * 0.88 + 1.24),
              p.y / (cos(i.y + t * 0.36) * 0.88 + 1.24)
            ));
          }
          c /= 3.0;
          return pow(clamp(c * 0.27, 0.0, 1.0), 3.0);
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        float belowWater = smoothstep(${(WATER_Y + 0.05).toFixed(2)}, ${(WATER_Y - 0.12).toFixed(2)}, vUwWorldPos.y);
        float upFacing = smoothstep(0.05, 0.78, vUwWorldNormal.y);
        vec2 cUv = vUwWorldPos.xz * 2.15 + vec2(vUwWorldPos.y * 0.28, -vUwWorldPos.y * 0.16);
        float cVal = uwCaustic(cUv, uTime);
        float depthFade = mix(0.65, 1.0, clamp((vUwWorldPos.y - 0.15) / 1.75, 0.0, 1.0));
        gl_FragColor.rgb += uCausticColor * cVal * upFacing * belowWater * depthFade * uCausticIntensity * uCausticAmount * 0.52;

        float waterDepth = clamp((${WATER_Y.toFixed(2)} - vUwWorldPos.y) / 1.9, 0.0, 1.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.87, 0.98, 0.99), waterDepth * 0.22 * belowWater);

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
  };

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
            float ring = exp(-pow((d - radius) * 6.5, 2.0));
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
        float fresnel = pow(1.0 - ndv, 2.4);

        float band = smoothstep(0.62, 0.72, n1 * 0.6 + n2 * 0.4);
        float rippleWhite = smoothstep(0.18, 0.65, vRippleCrest);

        vec2 edge = min(vUv, 1.0 - vUv);
        float meniscus = 1.0 - smoothstep(0.0, 0.032, min(edge.x, edge.y));

        vec3 baseCol = mix(uDeep, uTint, 0.55 + fresnel * 0.45);
        vec3 col = mix(baseCol, uSunColor, clamp(band * 0.38 * uSunStrength + rippleWhite * 0.78 + meniscus * 0.7, 0.0, 1.0));

        float alpha = clamp(0.28 + fresnel * 0.34 + band * 0.14 + rippleWhite * 0.38 + meniscus * 0.42, 0.0, 0.85);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.position.y = WATER_Y;
  surfaceMesh.renderOrder = 8;
  surfaceMesh.userData.skipOutline = true;
  group.add(surfaceMesh);

  const volUniforms = {
    uTint: { value: new THREE.Color('#79bcc0') },
    uDeep: { value: new THREE.Color('#3d7982') },
    uTime: { value: 0 },
  };
  const volMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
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
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec3 col = mix(uDeep, uTint, vUv.y);
        float wave = sin(vWorldPos.x * 4.0 + vWorldPos.z * 4.0 + uTime * 1.8) * 0.008;
        float topLine = smoothstep(0.965 + wave, 0.995 + wave, vUv.y);
        col = mix(col, vec3(0.95, 0.99, 0.98), topLine * 0.65);

        float alpha = mix(0.16, 0.09, vUv.y) + topLine * 0.24;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterHeight = WATER_Y - 0.18;
  const volBox = new THREE.BoxGeometry(INNER_HALF_W * 1.995, waterHeight, INNER_HALF_D * 1.995);
  const invisibleMat = new THREE.MeshBasicMaterial({ visible: false });
  const volMesh = new THREE.Mesh(volBox, [volMat, volMat, invisibleMat, invisibleMat, volMat, volMat]);
  volMesh.position.y = 0.18 + waterHeight * 0.5;
  volMesh.renderOrder = 5;
  volMesh.userData.skipOutline = true;
  group.add(volMesh);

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
        float horiz = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float vert = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float ray1 = 0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 0.75);
        float ray2 = 0.5 + 0.5 * sin(vUv.x * 9.0 - uTime * 0.52 + 1.4);
        float shimmer = mix(0.45, 1.0, ray1 * 0.6 + ray2 * 0.4);
        float alpha = horiz * vert * shimmer * 0.145 * uStrength;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const beamConfigs = [
    { x: 0.25, z: 0.1, w: 0.95, h: 1.75, rotY: 0.32, tiltZ: 0.32 },
    { x: -0.15, z: -0.18, w: 0.8, h: 1.65, rotY: -0.22, tiltZ: 0.28 },
    { x: 0.42, z: -0.25, w: 0.65, h: 1.55, rotY: 0.55, tiltZ: 0.34 },
    { x: -0.35, z: 0.22, w: 0.7, h: 1.5, rotY: 0.12, tiltZ: 0.26 },
  ];
  for (const cfg of beamConfigs) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), beamMat);
    beam.position.set(cfg.x, 1.16, cfg.z);
    beam.rotation.set(0.08, cfg.rotY, cfg.tiltZ);
    beam.renderOrder = 6;
    beam.userData.skipOutline = true;
    group.add(beam);
  }

  return {
    group,
    surfaceMesh,
    causticUniforms,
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
      surfaceUniforms.uTint.value.set(tint);
      surfaceUniforms.uDeep.value.set(deep);
      volUniforms.uTint.value.set(tint);
      volUniforms.uDeep.value.set(deep);
      beamUniforms.uColor.value.set(beam);
      causticUniforms.uCausticColor.value.set(caustic);
    },
    setSunStrength(strength: number) {
      causticUniforms.uCausticIntensity.value = strength;
      surfaceUniforms.uSunStrength.value = strength;
      beamUniforms.uStrength.value = strength;
    },
  };
}
