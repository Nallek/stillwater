import * as THREE from 'three';

export interface InkPipeline {
  render: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) => void;
  resize: (width: number, height: number, dpr: number) => void;
  setParams: (params: Partial<InkParams>) => void;
  dispose: () => void;
}

export interface InkParams {
  inkStrength: number;
  inkWobble: number;
  paperGrain: number;
  warmth: number;
  inkColor: string;
}

export function createInkPipeline(
  renderer: THREE.WebGLRenderer,
  initialWidth: number,
  initialHeight: number,
  dpr: number
): InkPipeline {
  const pw = Math.max(1, Math.floor(initialWidth * dpr));
  const ph = Math.max(1, Math.floor(initialHeight * dpr));

  const depthTexture = new THREE.DepthTexture(pw, ph);
  depthTexture.type = THREE.UnsignedIntType;
  depthTexture.format = THREE.DepthFormat;

  const colorTarget = new THREE.WebGLRenderTarget(pw, ph, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: true,
    depthTexture,
  });

  const normalTarget = new THREE.WebGLRenderTarget(pw, ph, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: true,
  });

  const normalMat = new THREE.MeshNormalMaterial();

  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    tColor: { value: colorTarget.texture },
    tDepth: { value: depthTexture },
    tNormal: { value: normalTarget.texture },
    uResolution: { value: new THREE.Vector2(pw, ph) },
    uCameraNear: { value: 0.1 },
    uCameraFar: { value: 40.0 },
    uTime: { value: 0 },
    uInkStrength: { value: 0.48 },
    uInkWobble: { value: 0.38 },
    uPaperGrain: { value: 0.32 },
    uWarmth: { value: 0.18 },
    uInkColor: { value: new THREE.Color('#2c2118') },
  };

  const compositeMat = new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      #include <packing>

      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tNormal;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform float uTime;
      uniform float uInkStrength;
      uniform float uInkWobble;
      uniform float uPaperGrain;
      uniform float uWarmth;
      uniform vec3 uInkColor;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float linearDepth(vec2 uv) {
        float fragCoordZ = texture2D(tDepth, uv).x;
        float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
        return -viewZ;
      }

      vec3 ACESFilm(vec3 x) {
        float a = 2.51;
        float b = 0.03;
        float c = 2.43;
        float d = 0.59;
        float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      void main() {
        vec2 texel = 1.0 / uResolution;
        vec3 baseCol = texture2D(tColor, vUv).rgb;

        vec3 blur = (
          texture2D(tColor, vUv + texel * vec2(2.5, 1.5)).rgb +
          texture2D(tColor, vUv + texel * vec2(-2.5, 1.5)).rgb +
          texture2D(tColor, vUv + texel * vec2(1.5, -2.5)).rgb +
          texture2D(tColor, vUv + texel * vec2(-1.5, -2.5)).rgb
        ) * 0.25;
        float bright = max(0.0, dot(blur, vec3(0.299, 0.587, 0.114)) - 0.85);
        baseCol += blur * bright * 0.22;

        vec2 wobbleNoise = vec2(
          valueNoise(vUv * 85.0 + vec2(1.7, 3.1)) - 0.5,
          valueNoise(vUv * 85.0 + vec2(8.3, 2.4)) - 0.5
        );
        vec2 sampleUv = vUv + wobbleNoise * texel * 2.4 * uInkWobble;

        float radius = mix(1.05, 1.65, uInkStrength);
        vec2 off = texel * radius;

        float dTL = linearDepth(sampleUv + vec2(-off.x,  off.y));
        float dTR = linearDepth(sampleUv + vec2( off.x,  off.y));
        float dBL = linearDepth(sampleUv + vec2(-off.x, -off.y));
        float dBR = linearDepth(sampleUv + vec2( off.x, -off.y));
        float dCenter = (dTL + dTR + dBL + dBR) * 0.25;

        float depthDiff = sqrt(pow(dTL - dBR, 2.0) + pow(dTR - dBL, 2.0)) / max(0.35, dCenter);
        float depthEdge = smoothstep(0.028, 0.085, depthDiff);

        vec3 nTL = texture2D(tNormal, sampleUv + vec2(-off.x,  off.y)).rgb;
        vec3 nTR = texture2D(tNormal, sampleUv + vec2( off.x,  off.y)).rgb;
        vec3 nBL = texture2D(tNormal, sampleUv + vec2(-off.x, -off.y)).rgb;
        vec3 nBR = texture2D(tNormal, sampleUv + vec2( off.x, -off.y)).rgb;

        vec3 nDiff1 = nTL - nBR;
        vec3 nDiff2 = nTR - nBL;
        float normalDiff = sqrt(dot(nDiff1, nDiff1) + dot(nDiff2, nDiff2));
        float normalEdge = smoothstep(0.24, 0.62, normalDiff);

        float distFade = 1.0 - smoothstep(6.2, 13.0, dCenter);
        float nibBreak = mix(1.0, 0.62 + 0.38 * valueNoise(vUv * 130.0), uInkWobble);

        float edge = max(depthEdge, normalEdge * 0.72) * distFade * nibBreak;
        float inkMask = clamp(edge * uInkStrength * 1.15, 0.0, 0.88);

        vec3 graded = ACESFilm(baseCol);
        graded = pow(graded, vec3(1.0 / 2.2));

        graded.r += uWarmth * 0.035;
        graded.g += uWarmth * 0.015;
        graded.b -= uWarmth * 0.02;

        float grainFine = valueNoise(gl_FragCoord.xy * 0.38);
        float grainCoarse = valueNoise(gl_FragCoord.xy * 0.085 + vec2(12.4, 5.2));
        float paper = ((grainFine * 0.6 + grainCoarse * 0.4) - 0.5) * 0.085 * uPaperGrain;
        graded += paper;

        vec3 inkTone = mix(uInkColor, graded * 0.35, 0.22);
        vec3 finalCol = mix(graded, inkTone, inkMask);

        vec2 vigUv = (vUv - 0.5) * 2.0;
        float vig = 1.0 - dot(vigUv, vigUv) * 0.13;
        finalCol *= clamp(vig, 0.78, 1.0);

        gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
      }
    `,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compositeMat);
  postScene.add(quad);

  const hiddenList: THREE.Object3D[] = [];

  return {
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) {
      uniforms.uTime.value = time;
      uniforms.uCameraNear.value = camera.near;
      uniforms.uCameraFar.value = camera.far;

      renderer.setRenderTarget(colorTarget);
      renderer.clear();
      renderer.render(scene, camera);

      hiddenList.length = 0;
      scene.traverse((obj) => {
        if (obj.visible && obj.userData.skipOutline) {
          obj.visible = false;
          hiddenList.push(obj);
        }
      });

      const prevOverride = scene.overrideMaterial;
      const prevBg = scene.background;
      scene.overrideMaterial = normalMat;
      scene.background = null;

      renderer.setRenderTarget(normalTarget);
      renderer.setClearColor(0x8080ff, 1);
      renderer.clear();
      renderer.render(scene, camera);

      scene.overrideMaterial = prevOverride;
      scene.background = prevBg;
      for (const obj of hiddenList) {
        obj.visible = true;
      }

      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    },
    resize(width: number, height: number, newDpr: number) {
      const nw = Math.max(1, Math.floor(width * newDpr));
      const nh = Math.max(1, Math.floor(height * newDpr));
      colorTarget.setSize(nw, nh);
      normalTarget.setSize(nw, nh);
      uniforms.uResolution.value.set(nw, nh);
    },
    setParams(params: Partial<InkParams>) {
      if (params.inkStrength !== undefined) uniforms.uInkStrength.value = params.inkStrength;
      if (params.inkWobble !== undefined) uniforms.uInkWobble.value = params.inkWobble;
      if (params.paperGrain !== undefined) uniforms.uPaperGrain.value = params.paperGrain;
      if (params.warmth !== undefined) uniforms.uWarmth.value = params.warmth;
      if (params.inkColor !== undefined) uniforms.uInkColor.value.set(params.inkColor);
    },
    dispose() {
      colorTarget.dispose();
      normalTarget.dispose();
      depthTexture.dispose();
      normalMat.dispose();
      compositeMat.dispose();
    },
  };
}
