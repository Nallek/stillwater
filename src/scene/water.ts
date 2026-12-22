import { activeHabitat } from '../game/habitats';
import * as THREE from 'three';
import { createLightAtlas, incidentGLSL } from './lightAtlas';
import { CURRENT_TANK_TIER, GLASS_THICK, INNER_HALF_D, INNER_HALF_W, TANK_H, WATER_Y } from './constants';

const MAX_RIPPLES = 6;

// Shared by the color and linework passes so ink follows each moving leaf.
export const swayDeclarations = 'uniform float uTime;\nuniform float uSwayAmp;\nuniform vec2 uSurge;\nuniform float uPlantLush;\n';
export const swayVertex = `
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        if(uSwayAmp > .09) {
          // Reuse the same local bending weights in the ink pass. The base
          // stays anchored even as the flow rate changes mid-cycle.
          float theta = uSurge.x + wp0.z*3.4 + wp0.x*3.8 + .45*uv.y;
          float tip = uv.x * uSwayAmp * uSurge.y;
          transformed.x += tip*(.72*sin(theta)+.21*sin(2.6*theta+uv.y));
          transformed.z += tip*.71*cos(1.4*theta+uv.y);
          transformed.y -= tip*.18*sin(theta)*sin(theta);
        } else {
        float hMask = clamp((wp0.y - 0.24) / 1.12, 0.0, 1.0);
        transformed.y -= max(0.0, wp0.y - 0.26) * (1.0 - uPlantLush) * 0.45;
        float wBend = hMask * hMask * uSwayAmp;
        transformed.x += sin(uTime * 1.18 + wp0.x * 2.9 + wp0.z * 1.8 + wp0.y * 1.6) * wBend;
        transformed.z += cos(uTime * 0.94 + wp0.z * 2.5 - wp0.x * 1.7 + wp0.y * 1.3) * wBend * 0.85;
        }
`;

export interface WaterRig {
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  triggerRipple: (x: number, z: number, strength?: number) => void;
  rebuildForTier: () => void;
  update: (time: number, dt: number) => void;
  setMood: (tint: string, deep: string, beam: string, caustic: string, sun?: [number, number, number]) => void;
  setSunStrength: (strength: number) => void;
  setAlgaeTint: (bloomFactor: number) => void;
  setTanninTint: (tanninFactor: number) => void;
  causticUniforms: {
    uTime: { value: number };
    uCausticIntensity: { value: number };
    uCausticColor: { value: THREE.Color };
    uPlantLush: { value: number };
    uSurge: { value: THREE.Vector2 };
    uReefLight: { value: number };
    uSea: {value:number};
    uWaterY: { value: number };
    uLightAtlas: { value: THREE.DataTexture };
    uSunSlope: { value: THREE.Vector2 };
    uHalfSize: { value: THREE.Vector2 };
    uRim: { value: THREE.Vector2 };
    uTint: { value: THREE.Color };
    uDeep: { value: THREE.Color };
    uHaze: { value: number };
    uBeam: { value: THREE.Color };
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
  const luminous=!!mat.userData.fluorescent;
  mat.customProgramCacheKey = () => `uw_v4_${luminous}_${swayAmp > 0 ? 'sway' : 'static'}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, causticUniforms);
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
        uniform float uReefLight;
        ${incidentGLSL}
        uniform float uCausticAmount;
        varying vec3 vUwWorldPos;
        varying vec3 vUwWorldNormal;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        float belowWater = 1.0 - smoothstep(uWaterY - 0.12, uWaterY + 0.05, vUwWorldPos.y);
        float upFacing = 0.16 + 0.84 * smoothstep(-0.2, 0.78, vUwWorldNormal.y);
        vec3 pattern=lightField(incidentUV(vUwWorldPos),uTime);
        float depth = clamp((uWaterY - vUwWorldPos.y) / uWaterY, 0.0, 1.0);
        float sunlight=belowWater*uCausticIntensity*uCausticAmount;
        float dapple=smoothstep(.18,.85,pattern.g);
        float focus=pattern.r*(.28+1.14*dapple);
        // Preserve contact shadows even under a bright caustic.
        float lit=smoothstep(.025,.43,dot(gl_FragColor.rgb,vec3(.22,.68,.10)));
        gl_FragColor.rgb *= mix(vec3(1.0), vec3(.78,.96,.98), depth * belowWater);
        gl_FragColor.rgb *= 1.0+(.51*dapple-.35)*sunlight*upFacing;
        gl_FragColor.rgb += uCausticColor*focus*upFacing*sunlight*(.06+.57*lit);
        // Transmitted light through thin leaves, concentrated at the crown.
        ${swayAmp > 0 && !luminous ? `float rim = 1.0 - abs(dot(normalize(cameraPosition - vUwWorldPos), normalize(vUwWorldNormal)));
        gl_FragColor.rgb += diffuseColor.rgb * (0.18 + 0.52 * rim * rim) * (1.18 - depth) * uCausticIntensity;` : ''}

        ${luminous?`vec3 phosphor=pow(max(vec3(0.0),diffuseColor.rgb),vec3(.72));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb*vec3(.44,.57,.75)+phosphor*vec3(.61,.68,.62), uReefLight);
        gl_FragColor.rgb += .046*phosphor;`:''}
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
    uSurge: { value: new THREE.Vector2(0,1) },
    uReefLight: { value: 0 },
    uSea: {value:0},
    uWaterY: { value: WATER_Y },
    uSunSlope: { value: new THREE.Vector2(.41, .23) },
    uLightAtlas: { value: createLightAtlas() },
    uHalfSize: { value: new THREE.Vector2(INNER_HALF_W, INNER_HALF_D) },
    uRim: { value: new THREE.Vector2(TANK_H, GLASS_THICK) },
    uTint: { value: new THREE.Color('#79bcc0') },
    uDeep: { value: new THREE.Color('#3d7982') },
    uHaze: { value: 0 },
    uBeam: { value: new THREE.Color('#fff0c8') },
  };

  // 1. Animated Interactive Water Surface
  const surfaceUniforms = {
    ...causticUniforms,
    uRipples: { value: ripples },
    uTier: { value: 1 },
  };

  const surfaceGeo = new THREE.BufferGeometry();
  const surfaceMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: surfaceUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uHalfSize;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      varying vec3 vWorldPos;
      varying vec2 vSlope;
      varying float vCrest;
      varying float vDrop;

      void main() {
        vec2 p=position.xz;
        float t=uTime;
        // Differentiate the very waves used for the floating plant anchors.
        vec3 phase=vec3(3.2*p.x+1.65*t,3.8*p.y-1.35*t,4.5*(p.x-p.y)+2.1*t);
        float h=.011*sin(phase.x)+.009*cos(phase.y)+.005*sin(phase.z);
        vSlope=vec2(.0352*cos(phase.x),-.0342*sin(phase.y))
          +vec2(.0225,-.0225)*cos(phase.z);
        vCrest=0.;
        for(int i=0;i<${MAX_RIPPLES};i++){
          vec4 r=uRipples[i];
          float age=t-r.z;
          if(age>=0. && age<3.4 && r.w>.001) {
            float d=length(p-r.xy);
            float delta=d-age*.92;
            float env=exp(-delta*delta*36.-age*1.04)*r.w;
            float pulse=sin(delta*30.);
            h+=.022*pulse*env;
            vSlope+=.022*env*(30.*cos(delta*30.)-72.*delta*pulse)*(p-r.xy)/max(d,.001);
            vCrest+=max(0.,pulse)*env;
          }
        }
        vec2 edge=uHalfSize-abs(p);
        float rise=1.-smoothstep(0.,.045,min(edge.x,edge.y));
        h+=.009*rise;
        vDrop=-position.y;
        vec4 wp=modelMatrix*vec4(p.x,h+position.y,p.y,1.);
        vWorldPos=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uDeep;
      uniform vec3 uBeam;
      uniform float uTier;
      uniform vec2 uHalfSize;
      ${incidentGLSL}
      varying vec3 vWorldPos;
      varying vec2 vSlope;
      varying float vCrest;
      varying float vDrop;
      void main() {
        vec3 eye=normalize(cameraPosition-vWorldPos);
        vec2 p=vWorldPos.xz;
        vec3 lacery=lightField(p*1.42,uTime);
        vec2 slope=vSlope+(lacery.gb-.5)*.054;
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
        float facing=clamp(abs(dot(n,eye)),0.,1.);
        float F=.02+.98*pow(1.-facing,4.);
        // From below, the air-water boundary becomes a mirror outside Snell's window.
        float underside=(1.-step(0.,eye.y))*(1.-smoothstep(.60,.72,facing));
        vec3 r=reflect(-eye,n);
        // The room window has three lights separated by narrow wooden bars.
        // Project its reflection onto the ripples in world space.
        vec2 win=vWorldPos.xy + r.xy*(3.48+p.y)/max(.08,-r.z);
        vec2 panes=(win-vec2(2.45,2.73))/vec2(3.08,2.95)+.5;
        vec2 gap=abs(fract(panes*vec2(3.,2.))-.5);
        float bars=1.-smoothstep(.394,.498,max(gap.x,gap.y));
        float frame=1.-smoothstep(.43,.54,max(abs(panes.x-.5),abs(panes.y-.5)));
        float sky=frame*(.25+.75*bars)*smoothstep(.06,.36,-r.z);
        // The grow light reflects as a narrow broken ribbon across the surface.
        vec2 led=p+r.xz*(uTier>2.5?.38:.83)/max(.08,r.y);
        float strip=step(1.5,uTier)*smoothstep(.06,.21,r.y)
          *(1.-smoothstep(.044,.131,abs(led.y-.03)))
          *(1.-smoothstep(.74,.86,abs(led.x)/uHalfSize.x));
        vec2 wall=uHalfSize-abs(p);
        float d=min(wall.x,wall.y);
        float lip=1.-smoothstep(.001,.015,d);
        float rim=1.-smoothstep(.0,.032,d);
        float line=1.-smoothstep(.001,.008,abs(vDrop-.004));
        float sparkle=smoothstep(.48,.87,lacery.r)*smoothstep(.29,.73,lacery.b);
        float rimLight=1.-smoothstep(.0,.036,abs(r.y-.27));
        float glimmer=rimLight*smoothstep(.4,.89,lacery.g)*(.14+.86*lacery.b);
        float sun=(sky*.61+strip*.82+sparkle*.91+glimmer*.63)*uCausticIntensity;
        float ripple=smoothstep(.1,.64,vCrest);
        float gleam=clamp(sun+lip*.63+ripple*.9,0.,1.);
        vec3 color=mix(uDeep*.57,uTint,.39+facing*.29+.15*lacery.g);
        color=mix(color,mix(uDeep*.45,uTint,.12+lacery.g*.69),underside);
        color=mix(color,uBeam*1.42,gleam);
        float alpha=.108+.41*F+.34*gleam+.19*rim+.34*underside;
        #ifdef WATERLINE
          float tide=1.-smoothstep(.014,.041,vDrop);
          color=mix(uDeep*.18,uBeam*(1.15+.51*lacery.r),line);
          alpha=(.53+.22*line)*tide;
        #endif
        gl_FragColor=vec4(color,clamp(alpha,0.,.91));
      }
    `,
  });

  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.position.y = WATER_Y;
  surfaceMesh.renderOrder = 8;
  surfaceMesh.userData.skipOutline = true;
  group.add(surfaceMesh);

  // This ribbon gives the meniscus a visible thickness from the side.
  // Keep it separate so raycasts still hit only the upper surface.
  const lineMat = new THREE.ShaderMaterial({
    uniforms: surfaceUniforms, defines: { WATERLINE: 1 },
    vertexShader: surfaceMat.vertexShader, fragmentShader: surfaceMat.fragmentShader,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
  });
  const waterline = new THREE.Mesh(new THREE.BufferGeometry(), lineMat);
  waterline.renderOrder = 9;
  waterline.userData.skipOutline = true;
  group.add(waterline);

  function lineGeometry(segX: number, segZ: number) {
    const positions: number[] = [], indices: number[] = [];
    const point = (x: number, z: number) => {
      const a = positions.length / 3;
      positions.push(x, 0, z, x, -.043, z);
      if (a) indices.push(a - 2, a - 1, a, a - 1, a + 1, a);
    };
    const w = INNER_HALF_W, d = INNER_HALF_D;
    for (let i = 0; i < segX; i++) point((2 * i / segX - 1) * w, d);
    for (let i = 0; i < segZ; i++) point(w, (1 - 2 * i / segZ) * d);
    for (let i = 0; i < segX; i++) point((1 - 2 * i / segX) * w, -d);
    for (let i = 0; i <= segZ; i++) point(-w, (2 * i / segZ - 1) * d);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    return g;
  }

  // Optical depth and light scattering are integrated up to the nearest
  // solid object in the ink composite. No tinted sheet behind the tank.
  function rebuildForTier() {
    causticUniforms.uWaterY.value = WATER_Y;
    causticUniforms.uRim.value.set(TANK_H, GLASS_THICK);

    // Rebuild surface mesh for new tank width & depth
    const segX = Math.max(64, Math.round(INNER_HALF_W * 48));
    const nextSurfGeo = new THREE.PlaneGeometry(INNER_HALF_W * 2, INNER_HALF_D * 2, segX, 48);
    nextSurfGeo.rotateX(-Math.PI * 0.5);
    surfaceMesh.geometry.dispose();
    surfaceMesh.geometry = nextSurfGeo;
    surfaceMesh.position.y = WATER_Y;
    waterline.geometry.dispose();
    waterline.geometry = lineGeometry(segX, 48);
    waterline.position.y = WATER_Y;

    causticUniforms.uHalfSize.value.set(INNER_HALF_W, INNER_HALF_D);
    surfaceUniforms.uTier.value = CURRENT_TANK_TIER;
    for (const r of ripples) r.w = 0;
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
    causticUniforms.uHaze.value = Math.min(1, curAlgaeFactor + curTanninFactor);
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
    update(time: number, dt: number) {
      currentTime = time;
      causticUniforms.uTime.value = time;
      causticUniforms.uSurge.value.x += dt * causticUniforms.uSurge.value.y * 1.58;
    },
    setMood(tint: string, deep: string, beam: string, caustic: string, sun?: [number, number, number]) {
      causticUniforms.uSea.value=activeHabitat?.sea?1:0;
      baseTint.set(tint);
      if (sun) {
        const [x, y, z] = sun;
        const vertical = Math.sqrt(Math.max(.001, (x * x + y * y + z * z) * 1.333 ** 2 - x * x - z * z));
        causticUniforms.uSunSlope.value.set(x / vertical, z / vertical);
      }
      baseDeep.set(deep);
      if (activeHabitat) {
        const dye = new THREE.Color(activeHabitat.tint);
        baseTint.lerp(dye, .59);
        baseDeep.lerp(dye.multiplyScalar(.34), .72);
      }
      applyWaterColors();
      causticUniforms.uBeam.value.set(beam);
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
    },
  };
}
