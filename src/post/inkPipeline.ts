import * as THREE from 'three';
import { swayDeclarations, swayVertex, WaterRig } from '../scene/water';
import { incidentGLSL } from '../scene/lightAtlas';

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
  dpr: number,
  water?: WaterRig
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
    ...(water?.causticUniforms ?? {}),
    uCameraWorld: { value: new THREE.Matrix4() },
    uInvProjection: { value: new THREE.Matrix4() },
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
    defines: water ? { AQUARIUM: 1 } : {},
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #ifdef AQUARIUM
        uniform mat4 uCameraWorld;
        uniform mat4 uInvProjection;
        varying vec3 vSight;
      #endif
      void main() {
        vUv = uv;
        #ifdef AQUARIUM
          vec3 local = (uInvProjection*vec4(2.*uv-1.,1.,1.)).xyz;
          vSight = mat3(uCameraWorld)*local;
        #endif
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

      #ifdef AQUARIUM
        uniform mat4 uCameraWorld;
        uniform vec2 uHalfSize;
        uniform vec2 uRim;
        uniform vec3 uTint;
        uniform vec3 uDeep;
        uniform vec3 uBeam;
        uniform float uHaze;
        uniform float uSea;
        uniform float uReefLight;
        varying vec3 vSight;
        ${incidentGLSL}

        // Slab intersection in eye-depth units. The normal pass supplies
        // the first opaque hit so both glass sides and orbit views work.
        vec2 waterSegment(vec3 eye, float hit) {
          vec3 inv=(step(vec3(0.),vSight)*2.-1.)/max(abs(vSight),vec3(.00001));
          vec3 a=(vec3(-uHalfSize.x,.132,-uHalfSize.y)-eye)*inv;
          vec3 b=(vec3(uHalfSize.x,uWaterY,uHalfSize.y)-eye)*inv;
          vec3 nearT=min(a,b), farT=max(a,b);
          return vec2(max(0.,max(max(nearT.x,nearT.z),nearT.y)),
                      min(hit,min(min(farT.x,farT.z),farT.y)));
        }

        // One coherent light field for scattered light, the moving water
        // surface, and the caustics projected onto the planted bed.
        vec3 throughWater(vec3 col, vec3 enter, vec3 exitPoint, float len, float submerged) {
          float sun=uCausticIntensity;
          float height=clamp((enter.y+exitPoint.y)*.5/uWaterY,0.,1.);
          float density=(1.08-.35*height)*(1.+1.45*uHaze);
          // Let the room recede while keeping the warm fin and leaf pigments clear.
          density *= 1.-.39*submerged*(1.-uHaze);
          vec3 extinction=mix(vec3(.61,.31,.28),vec3(.5,.4,.53),uHaze);
          // Stronger far-field scatter on the reef keeps the room soft
          // while preserving the orange and red markings on nearby fish.
          density*=1.+uSea*((1.-submerged)*(.62+.6*uReefLight)-.41*submerged);
          // Preserve colour over the much longer sightlines in public exhibits.
          float ocean=smoothstep(2.14,3.,uHalfSize.y);
          density*=mix(1.,.26+.15*submerged,ocean);
          vec3 clarity=exp(-extinction*len*density);
          vec3 scatter=mix(uDeep*vec3(.26,.37,.47),uTint*vec3(.49,.82,.85),height*height);
          scatter=mix(scatter,vec3(.009,.028,.258)*(1.+height*height*1.9),uReefLight*.78);
          scatter=mix(scatter,mix(vec3(.001,.012,.042),uTint*.32,height*height),ocean*.89);
          vec3 waterCol=col*clarity+scatter*(1.-clarity);
          if(sun>0.){
            // Integrate a few samples along the actual path through water.
            float rays=0.;
            for(int i=0;i<5;i++){
              vec3 pt=mix(enter,exitPoint,(float(i)+.5)*.2);
              vec2 uv=incidentUV(pt);
              // Stretch the mottled aperture along the window. Only one filtered
              // atlas lookup per step, even in the panoramic tank.
              vec3 field=textureLod(uLightAtlas,uv*vec2(.289,.061)+vec2(.009,-.012)*uTime,0.).rgb;
              float h=clamp(pt.y/uWaterY,0.,1.);
              float beam=smoothstep(.49,.89,field.g)*(.18+1.17*field.b);
              rays+=beam*(.09+.91*h*h)*(.89+.76*field.r);
            }
            waterCol+=uBeam*(.2*rays)*sun*(1.-exp(-1.12*len))*.68*(1.-.54*submerged)*(1.-.69*ocean);
          }
          return waterCol;
        }
      #endif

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
        float fragCoordZ = textureLod(tDepth, uv, 0.).x;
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
        vec2 sceneUV=vUv;
        float centerD=linearDepth(sceneUV);
        #ifdef AQUARIUM
          vec3 eye=uCameraWorld[3].xyz;
          vec2 segment=waterSegment(eye,centerD);
          float distanceInWater=max(0.,segment.y-segment.x)*length(vSight);
          vec3 enter=eye+vSight*segment.x;
          if(distanceInWater>.002) {
            // Bend both tone and linework through the same small offset.
            // The plane used for placement is never displaced by a screen filter.
            float fromAbove=1.-smoothstep(.0,.04,abs(enter.y-uWaterY));
            vec2 border=uHalfSize-abs(enter.xz);
            float side=max(border.x,border.y);
            float fold=1.-smoothstep(0.,.09,side);
            vec2 bend=vec2(0.);
            if(fromAbove>.0) {
              vec3 field=lightField(enter.xz*1.39,uTime);
              bend=(field.gb-.5)*vec2(.008,.011)*fromAbove;
            }
            bend+=vec2(sign(vSight.x)*.003,-.001)*fold;
            // A transparent foreground rim is absent from the normal pass.
            // Intersect its profile so the glass stays rigid in overhead views.
            if(eye.y>uRim.x-uRim.y && vSight.y<-.001){
              float y=uRim.x-.41*uRim.y;
              vec2 atRim=abs(eye.xz+vSight.xz*((y-eye.y)/vSight.y))-uHalfSize;
              float planeDist=abs(max(atRim.x,atRim.y)-uRim.y*.61);
              float band=uRim.y*(.86+.48*length(vSight.xz)/abs(vSight.y));
              bend*=smoothstep(band,band+.04,planeDist);
            }
            sceneUV=clamp(vUv+bend*smoothstep(0.,.32,distanceInWater),texel,1.-texel);
            centerD=linearDepth(sceneUV);
            segment=waterSegment(eye,centerD);
            distanceInWater=max(0.,segment.y-segment.x)*length(vSight);
          }
        #endif
        vec3 baseCol = safeColor(texture2D(tColor, sceneUV).rgb);

        // Depth-aware painterly soft-focus for the distant 3D garden outside the window
        // (keeps foreground tank, Potato & wooden window frame razor-crisp while softening background edges!)
        float bgBlurAmt = smoothstep(8.4, 15.5, centerD) * 0.52;
        #ifdef AQUARIUM
          bgBlurAmt*=1.-smoothstep(2.14,3.,uHalfSize.y);
        #endif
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
            vec2 suv = clamp(sceneUV + dirs[i] * texel, texel, 1.0 - texel);
            float sd = linearDepth(suv);
            // Never bleed foreground window frame/muntins into the background garden!
            float depthMatch = 1.0 - smoothstep(0.3, 2.2, abs(sd - centerD));
            float w = depthMatch * 0.65;
            softAcc += safeColor(textureLod(tColor, suv, 0.).rgb) * w;
            wSum += w;
          }
          baseCol = mix(baseCol, softAcc / wSum, bgBlurAmt);
        }

        // Soft warm sunlit bloom-halation (fully sanitized)
        vec3 blur = (
          safeColor(texture2D(tColor, sceneUV + texel * vec2(2.2, 1.4)).rgb) +
          safeColor(texture2D(tColor, sceneUV + texel * vec2(-2.2, 1.4)).rgb) +
          safeColor(texture2D(tColor, sceneUV + texel * vec2(1.4, -2.2)).rgb) +
          safeColor(texture2D(tColor, sceneUV + texel * vec2(-1.4, -2.2)).rgb)
        ) * 0.25;
        float bright = max(0.0, dot(blur, vec3(0.299, 0.587, 0.114)) - 0.88);
        baseCol += blur * bright * 0.24;

        // Delicate hand-drawn nib UV wobble
        vec2 wobbleNoise = vec2(
          valueNoise(vUv * 92.0 + vec2(1.7, 3.1)) - 0.5,
          valueNoise(vUv * 92.0 + vec2(8.3, 2.4)) - 0.5
        );
        vec2 sampleUv = clamp(sceneUV + wobbleNoise * texel * 1.55 * uInkWobble, texel, 1.0 - texel);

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

        #ifdef AQUARIUM
          if(distanceInWater>.002) {
            vec3 exitP=eye+vSight*segment.y;
            vec2 room=uHalfSize-abs(exitP.xz);
            float submerged=smoothstep(.0,.08,min(min(room.x,room.y),uWaterY-exitP.y));
            baseCol=throughWater(baseCol,enter,exitP,distanceInWater,submerged);
            // Distant outlines soften through the water, especially in an algae bloom.
            inkMask*=exp(-distanceInWater*(.068+.14*uHaze));
          }
        #endif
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
        shader.uniforms.uSurge = uniforms.uSurge;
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
      uniforms.uCameraWorld.value.copy(camera.matrixWorld);
      uniforms.uInvProjection.value.copy(camera.projectionMatrixInverse);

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
