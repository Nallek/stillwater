import * as THREE from 'three';
import { swayDeclarations, swayVertex } from '../scene/water';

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

/**
 * Custom Cozy Painted Diorama + Delicate Hand-Drawn Ink Outline Post-Processing Pipeline.
 * Includes full NaN/Inf sanitization so grazing thin geometry or caustics never produce black blotches.
 */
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

  // 4x Hardware MSAA on the color pass (WebGL2) — gives silky anti-aliased edges on tank, Potato,
  // AND enables alphaToCoverage feathered softening on all 3D outside foliage/blossom sprigs!
  const msaaSamples = renderer.capabilities.isWebGL2 ? 4 : 0;
  const colorTarget = new THREE.WebGLRenderTarget(pw, ph, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: true,
    samples: msaaSamples,
  });

  // DepthTexture attached cleanly to the non-multisampled normal/outline pass (WebGL2-safe!)
  // UnsignedByteType is exact for [0,1] view-space normals and halves normal-pass memory bandwidth!
  const normalTarget = new THREE.WebGLRenderTarget(pw, ph, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    depthTexture,
  });

  const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });

  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    tColor: { value: colorTarget.texture },
    tDepth: { value: depthTexture },
    tNormal: { value: normalTarget.texture },
    uResolution: { value: new THREE.Vector2(pw, ph) },
    uCameraNear: { value: 0.1 },
    uCameraFar: { value: 90.0 },
    uTime: { value: 0 },
    uInkStrength: { value: 0.45 },
    uInkWobble: { value: 0.35 },
    uPaperGrain: { value: 0.28 },
    uWarmth: { value: 0.18 },
    uInkColor: { value: new THREE.Color('#34261c') },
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

      // WebGL1/GLSL-safe NaN & Inf sanitizer (NaN comparisons always return false)
      vec3 safeColor(vec3 c) {
        float r = (c.r >= 0.0 && c.r < 32.0) ? c.r : 0.0;
        float g = (c.g >= 0.0 && c.g < 32.0) ? c.g : 0.0;
        float b = (c.b >= 0.0 && c.b < 32.0) ? c.b : 0.0;
        return vec3(r, g, b);
      }

      vec3 safeNormal(vec3 n) {
        float r = (n.r >= 0.0 && n.r <= 1.0) ? n.r : 0.5;
        float g = (n.g >= 0.0 && n.g <= 1.0) ? n.g : 0.5;
        float b = (n.b >= 0.0 && n.b <= 1.0) ? n.b : 1.0;
        return vec3(r, g, b);
      }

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
        return clamp(-viewZ, uCameraNear, uCameraFar);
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
        vec3 baseCol = safeColor(texture2D(tColor, vUv).rgb);

        // Depth-aware painterly soft-focus for the distant 3D garden outside the window
        // (keeps foreground tank, Potato & wooden window frame razor-crisp while softening background edges!)
        float centerD = linearDepth(vUv);
        float bgBlurAmt = smoothstep(8.4, 15.5, centerD) * 0.52;
        if (bgBlurAmt > 0.01) {
          vec3 softAcc = baseCol;
          float wSum = 1.0;
          float r = 1.35 * bgBlurAmt + 0.55;
          vec2 dirs[4];
          dirs[0] = vec2( r,  r * 0.45);
          dirs[1] = vec2(-r,  r * 0.45);
          dirs[2] = vec2( r * 0.45, -r);
          dirs[3] = vec2(-r * 0.45, -r);
          for (int i = 0; i < 4; i++) {
            vec2 suv = clamp(vUv + dirs[i] * texel, texel, 1.0 - texel);
            float sd = linearDepth(suv);
            // Never bleed foreground window frame/muntins into the background garden!
            float depthMatch = 1.0 - smoothstep(0.3, 2.2, abs(sd - centerD));
            float w = depthMatch * 0.65;
            softAcc += safeColor(texture2D(tColor, suv).rgb) * w;
            wSum += w;
          }
          baseCol = mix(baseCol, softAcc / wSum, bgBlurAmt);
        }

        // Soft warm sunlit bloom-halation (fully sanitized)
        vec3 blur = (
          safeColor(texture2D(tColor, vUv + texel * vec2(2.2, 1.4)).rgb) +
          safeColor(texture2D(tColor, vUv + texel * vec2(-2.2, 1.4)).rgb) +
          safeColor(texture2D(tColor, vUv + texel * vec2(1.4, -2.2)).rgb) +
          safeColor(texture2D(tColor, vUv + texel * vec2(-1.4, -2.2)).rgb)
        ) * 0.25;
        float bright = max(0.0, dot(blur, vec3(0.299, 0.587, 0.114)) - 0.88);
        baseCol += blur * bright * 0.24;

        // Delicate hand-drawn nib UV wobble
        vec2 wobbleNoise = vec2(
          valueNoise(vUv * 92.0 + vec2(1.7, 3.1)) - 0.5,
          valueNoise(vUv * 92.0 + vec2(8.3, 2.4)) - 0.5
        );
        vec2 sampleUv = clamp(vUv + wobbleNoise * texel * 1.55 * uInkWobble, texel, 1.0 - texel);

        // Fine pen-nib sampling radius (keeps lines crisp & refined, never chunky)
        float radius = mix(0.47, 1.02, uInkStrength);
        vec2 off = texel * radius;

        // Roberts Cross on Depth (clean silhouettes)
        float dTL = linearDepth(sampleUv + vec2(-off.x,  off.y));
        float dTR = linearDepth(sampleUv + vec2( off.x,  off.y));
        float dBL = linearDepth(sampleUv + vec2(-off.x, -off.y));
        float dBR = linearDepth(sampleUv + vec2( off.x, -off.y));
        float dCenter = (dTL + dTR + dBL + dBR) * 0.25;

        float depthDiff = length(vec2(dTL - dBR, dTR - dBL)) / max(0.45, dCenter);
        float depthEdge = smoothstep(0.036, 0.105, depthDiff);

        // Roberts Cross on View-Space Normals (subtle interior form accents, ignoring smooth facets)
        vec3 nTL = safeNormal(texture2D(tNormal, sampleUv + vec2(-off.x,  off.y)).rgb);
        vec3 nTR = safeNormal(texture2D(tNormal, sampleUv + vec2( off.x,  off.y)).rgb);
        vec3 nBL = safeNormal(texture2D(tNormal, sampleUv + vec2(-off.x, -off.y)).rgb);
        vec3 nBR = safeNormal(texture2D(tNormal, sampleUv + vec2( off.x, -off.y)).rgb);

        vec3 nDiff1 = nTL - nBR;
        vec3 nDiff2 = nTR - nBL;
        float normalDiff = sqrt(dot(nDiff1, nDiff1) + dot(nDiff2, nDiff2));
        float normalEdge = smoothstep(0.42, 0.85, normalDiff);

        // Keep ink outlines crisp even when camera pulls back for the 450L Living Wall Gallery!
        float distFade = 1.0 - smoothstep(10.5, 18.5, dCenter);
        float nibBreak = mix(1.0, 0.72 + 0.28 * valueNoise(vUv * 135.0), uInkWobble);

        // Fine strokes keep distant leaves and slender fins readable.
        float stroke = 1.0 - 0.38 * smoothstep(5.0, 11.0, centerD);
        float edge = max(depthEdge, normalEdge * 0.46) * distFade * nibBreak * stroke;
        float inkMask = clamp(edge * uInkStrength * 0.92, 0.0, 0.78);

        // Cyan in the shadows, ochre in the lights, like a transparent watercolor wash.
        float shade = 1.0 - smoothstep(0.02, 0.46, dot(baseCol, vec3(0.27, 0.62, 0.11)));
        baseCol = baseCol * mix(vec3(1.05, 1.01, 0.96), vec3(0.91, 1.01, 1.08), shade)
                  + vec3(0.009, 0.014, 0.022) * shade;
        vec3 graded = ACESFilm(baseCol * 1.04);
        graded = pow(graded, vec3(1.0 / 2.2));

        // Gentle saturation lift so moss, amber fish, ruby shrimp & warm oak glow richly
        float luma = dot(graded, vec3(0.299, 0.587, 0.114));
        graded = mix(vec3(luma), graded, 1.18);

        graded.r += uWarmth * 0.03;
        graded.g += uWarmth * 0.012;
        graded.b -= uWarmth * 0.018;

        // Subtle tactile cotton-paper watercolor grain
        float grainFine = valueNoise(gl_FragCoord.xy * 0.36);
        float grainCoarse = valueNoise(gl_FragCoord.xy * 0.08 + vec2(12.4, 5.2));
        float paper = ((grainFine * 0.6 + grainCoarse * 0.4) - 0.5) * 0.14 * uPaperGrain;
        graded += paper;

        // Blend warm espresso-sepia ink outlines gracefully
        vec3 inkTone = mix(sqrt(uInkColor), graded * 0.28, 0.42);
        vec3 finalCol = mix(graded, inkTone, inkMask);

        // Soft warm vignette framing the diorama
        vec2 vigUv = (vUv - 0.5) * 2.0;
        float vig = 1.0 - dot(vigUv, vigUv) * 0.11;
        finalCol *= clamp(vig, 0.82, 1.0);

        gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
      }
    `,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compositeMat);
  postScene.add(quad);

  const hiddenList: THREE.Object3D[] = [];

  // A single scene override would leave ink silhouettes at the undeformed positions.
  // Reuse one normal material per sway amplitude, and two scratch arrays every frame.
  const currents = new Map<number, THREE.MeshNormalMaterial>();
  const solids: THREE.Mesh[] = [];
  const originals: THREE.Mesh['material'][] = [];

  function inkMaterial(mat: THREE.Mesh['material']) {
    const current = !Array.isArray(mat) && mat.userData.current;
    if (!current) return normalMat;
    const { amplitude, uniforms } = current;
    let m = currents.get(amplitude);
    if (!m) {
      m = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
      m.onBeforeCompile = shader => {
        shader.uniforms.uTime = uniforms.uTime;
        shader.uniforms.uPlantLush = uniforms.uPlantLush;
        shader.uniforms.uSwayAmp = { value: amplitude };
        shader.vertexShader = swayDeclarations + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n' + swayVertex
        );
      };
      currents.set(amplitude, m);
    }
    return m;
  }

  // Fast recursive cull: stops descending into invisible or skipOutline subtrees immediately!
  function hideSkipped(node: THREE.Object3D) {
    if (!node.visible) return;
    if (node.userData.skipOutline) {
      node.visible = false;
      hiddenList.push(node);
      return;
    }
    if (node instanceof THREE.Mesh) {
      solids.push(node);
      originals.push(node.material);
      node.material = inkMaterial(node.material);
    }
    const ch = node.children;
    for (let i = 0; i < ch.length; i++) {
      hideSkipped(ch[i]);
    }
  }

  return {
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) {
      uniforms.uTime.value = time;
      uniforms.uCameraNear.value = camera.near;
      uniforms.uCameraFar.value = camera.far;

      // Pass 1: Color + Depth
      renderer.setRenderTarget(colorTarget);
      renderer.clear();
      renderer.render(scene, camera);

      // Pass 2: Solid Geometry Normals (excluding transparent glass/water/sunbeams/distant outside world)
      hiddenList.length = 0;
      hideSkipped(scene);

      const prevBg = scene.background;
      scene.background = null;

      renderer.setRenderTarget(normalTarget);
      renderer.setClearColor(0x8080ff, 1);
      renderer.clear();
      renderer.render(scene, camera);

      for (let i = 0; i < solids.length; i++) solids[i].material = originals[i];
      solids.length = originals.length = 0;
      scene.background = prevBg;
      for (const obj of hiddenList) {
        obj.visible = true;
      }

      // Pass 3: Composite to screen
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
      for (const m of currents.values()) m.dispose();
      quad.geometry.dispose();
      compositeMat.dispose();
    },
  };
}
