import { activeHabitat } from '../game/habitats';
import * as THREE from 'three';
import { GLASS_THICK, INNER_HALF_D, INNER_HALF_W, TANK_D, TANK_H, TANK_W, TankTier, WATER_Y, sandHeightAt } from './constants';
import { createWalnutTexture, seededRand } from './textures';
import { disposeSubtreeGeometries, mergeGroupByMaterial } from './mergeUtils';

export interface TankGlassRig {
  group: THREE.Group;
  edgeLines: THREE.LineSegments;
  setLighting: (highlight: string, lamp: number, actinic?:boolean) => void;
  setTier: (tier: TankTier) => void;
  setBiofilmHaze: (level: number) => void;
  triggerPolishShimmer: () => void;
  update: (dt: number) => void;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createChamferedRimGeometry(
  length: number,
  thickness: number,
  height: number,
  chamfer: number
): THREE.ExtrudeGeometry {
  const ht = thickness * 0.5;
  const hh = height * 0.5;
  const c = Math.min(chamfer, ht * 0.45, hh * 0.45);

  const profile = new THREE.Shape();
  profile.moveTo(-ht, -hh);
  profile.lineTo(ht, -hh);
  profile.lineTo(ht, hh - c);
  profile.lineTo(ht - c, hh);
  profile.lineTo(-ht + c, hh);
  profile.lineTo(-ht, hh - c);
  profile.closePath();

  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -length * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function createTankGlass(): TankGlassRig {
  const group = new THREE.Group();
  const vesselGroup = new THREE.Group();
  group.add(vesselGroup);

  // Shared materials reused cleanly across Tier 1 -> Tier 2 -> Tier 3 physical rebuilds!
  const padMat = new THREE.MeshStandardMaterial({
    color: '#2c2622',
    roughness: 0.9,
    metalness: 0.04,
  });

  const stitchMat = new THREE.LineDashedMaterial({
    color: '#5a5048',
    dashSize: 0.028,
    gapSize: 0.022,
    transparent: true,
    opacity: 0.55,
  });

  const keyColor = { value: new THREE.Color('#fff8df') };
  const tankSize = { value: new THREE.Vector3() };
  const clock = { value: 0 };
  let lampLevel = 0;
  let reefBlue=false;
  const growLights: THREE.PointLight[] = [];

  // Crystal-clear low-iron glass pane shader with live biofilm haze & Polish shimmer wave
  const glassPaneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uGlassColor: { value: new THREE.Color('#c8ece6') },
      uEdgeRefractColor: { value: new THREE.Color('#8cd9cc') },
      uHighlightColor: keyColor,
      uSize: tankSize,
      uBiofilm: { value: 0.0 },
      uPolishWave: { value: -1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = cameraPosition - worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSize;
      uniform vec3 uGlassColor;
      uniform vec3 uEdgeRefractColor;
      uniform vec3 uHighlightColor;
      uniform float uBiofilm;
      uniform float uPolishWave;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(vViewDir);
        float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 3.4);

        vec2 edgeDist = min(vUv, 1.0 - vUv);
        float minEdge = min(edgeDist.x, edgeDist.y);
        // Keep the edge thickness constant across the three different pane widths.
        float width = mix(uSize.x, uSize.z, abs(n.x));
        vec2 edge = edgeDist * vec2(width,uSize.y);
        float border = 1.-smoothstep(.0,.041,min(edge.x,edge.y));
        float topRimGlow = 1.-smoothstep(.0,.084,(1.-vUv.y)*uSize.y);

        // Narrow reflected window mullions fade just past the corners.
        vec3 reflected=reflect(-v,n);
        float across=dot(reflected,vec3(n.z,0.,-n.x));
        float diag=across-.32*reflected.y;
        float band=1.-smoothstep(.004,.023,abs(diag-.202));
        float fine=1.-smoothstep(.0,.005,abs(diag-.165));
        float edgeFalloff=1.-smoothstep(.12,.85,edge.x);
        float upper=smoothstep(.47,.98,vUv.y);
        float streak=((.31*band+.22*fine)*upper+.11*fresnel)*edgeFalloff;

        float bioNoise = 0.5 + 0.5 * sin(vUv.x * 19.0 + sin(vUv.y * 13.0) * 1.4) * cos(vUv.y * 17.0);
        float lowerBio = (1.0 - smoothstep(0.06, 0.58, vUv.y)) * (0.45 + 0.55 * bioNoise);
        float edgeBio = (1.0 - smoothstep(0.0, 0.16, minEdge)) * 0.65;
        float bioMask = clamp((lowerBio + edgeBio) * uBiofilm, 0.0, 0.55);

        float polishDist = abs((vUv.x * 0.85 + vUv.y * 0.35) - uPolishWave);
        float polishRibbon = uPolishWave >= -0.2 ? (1.-smoothstep(0.0, 0.14, polishDist)) * 0.68 : 0.0;

        vec3 baseTint = mix(uGlassColor, uEdgeRefractColor, clamp(border * 0.85 + topRimGlow * 0.5, 0.0, 1.0));
        baseTint = mix(baseTint, vec3(0.48, 0.64, 0.34), bioMask * 0.85);
        vec3 col = mix(baseTint, uHighlightColor, clamp(fresnel * 0.78 + streak * 1.45 + topRimGlow * 0.45 + polishRibbon, 0.0, 1.0));
        float alpha = clamp(
          0.003 + fresnel * 0.18 + border * 0.125 + topRimGlow * 0.09 + streak * 0.68 + bioMask * 0.36 + polishRibbon * 0.42,
          0.0,
          0.54
        );

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Tint through the cut face, with slender highlights that travel around the
  // polished bevels when the viewer orbits. Also used for the blown glass.
  function cutGlass(opacity: number) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uKey: keyColor, uOpacity: { value: opacity }, uSize: tankSize },
      vertexShader: /* glsl */ `
        varying vec3 vP,vN;
        void main(){
          vec4 w=modelMatrix*vec4(position,1.);
          vP=w.xyz;
          vN=mat3(modelMatrix)*normal;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP,vN;
        uniform vec3 uKey,uSize;
        uniform float uOpacity;
        void main(){
          vec3 eye=normalize(cameraPosition-vP), n=normalize(vN);
          vec3 r=reflect(-eye,n);
          float span=dot(r,vec3(.94,-.53,.28));
          float glint=1.-smoothstep(.003,.041,abs(abs(span)-.458));
          float soft=1.-smoothstep(.0,.46,abs(span+.28));
          float fres=1.-clamp(abs(dot(n,eye)),0.,1.);
          float top=smoothstep(.05,.68,n.y);
          float seam=1.-smoothstep(.0,.014,abs(uSize.y-vP.y-.030));
          // Polished joint: keep a dark inner edge and a hairline of silver.
          vec2 corner=uSize.xz*.5-abs(vP.xz);
          float vertical=1.-smoothstep(.038,.045,max(corner.x,corner.y));
          vertical*=1.-smoothstep(uSize.y-.048,uSize.y-.034,vP.y);
          float across=max(corner.x,corner.y);
          float silver=1.-smoothstep(.0,.0045,abs(across-.011));
          float jade=smoothstep(.016,.035,across);
          float t=clamp(.24+.5*soft+.45*top-.35*seam,0.,1.);
          vec3 edge=mix(vec3(.017,.091,.096),vec3(.37,.91,.81),t*t);
          float spec=clamp(.94*glint+.72*top+.31*fres*fres,0.,1.);
          float pin=glint*(.5+.5*cos(vP.y*4.+span*5.));
          spec=clamp(spec-.74*glint+.55*pin,0.,1.);
          vec3 color=mix(edge,1.21*uKey,spec);
          color=mix(color,vec3(.016,.083,.072),.89*vertical*jade);
          color=mix(color,uKey*1.32,vertical*silver);
          gl_FragColor=vec4(color,min(.91,uOpacity+.24*spec+.12*fres+vertical*(.45*silver+.28*jade)));
        }`,
    });
  }
  const rimMat = cutGlass(.49);
  const rimHighlightMat = new THREE.MeshBasicMaterial({
    color: '#e8fffb',
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });

  const cornerGlassMat = cutGlass(.31);
  const siliconeMat = new THREE.MeshBasicMaterial({
    color: '#e4fffb', transparent: true, opacity: .52, depthWrite: false,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: '#34281f',
    transparent: true,
    opacity: 0.42,
  });

  // Persistent LineSegments object so main.ts inkStrength slider keeps its exact reference!
  const edgeLines = new THREE.LineSegments(new THREE.BufferGeometry(), edgeMat);
  edgeLines.renderOrder = 12;
  edgeLines.userData.skipOutline = true;
  group.add(edgeLines);

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#e4aa5c',
    roughness: .28, metalness: .42,
    emissive: '#c97c32', emissiveIntensity: .31,
  });
  // A long softbox reflection gives the brushed metal a warm glancing edge.
  brassMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 R=reflect(-normalize(vViewPosition),normal);
      float key=dot(R,vec3(.78,.37,.2));
      float strip=1.-smoothstep(.01,.14,abs(abs(key)-.27));
      outgoingLight+=vec3(1.,.68,.24)*(.057+.35*strip+.19*abs(R.y));
      outgoingLight=min(outgoingLight,vec3(1.32,.84,.36));
      #include <opaque_fragment>`);
  };
  const veneer = createWalnutTexture();
  const oakAccentMat = new THREE.MeshStandardMaterial({
    map: veneer, color: '#ffe8ba', emissiveMap: veneer, emissive: '#cd9562', emissiveIntensity: .45,
    roughness: 0.68,
    metalness: 0.04,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    map: veneer, color: '#fce3ca', emissiveMap: veneer, emissive: '#ffcfb2', emissiveIntensity: .34,
    roughness: 0.54,
    metalness: 0.06,
  });
  const walnutDeepMat = new THREE.MeshStandardMaterial({
    map: veneer, color: '#ae8269', emissiveMap: veneer, emissive: '#ba7255', emissiveIntensity: .26,
    roughness: 0.62,
    metalness: 0.05,
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: new THREE.Color('#ffebb8'),
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  const blownGlassMat = cutGlass(.16);
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.9 });

  const cornerOffsets: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  // One draw for all the microbubbles. Velocity and wobble vary per bubble.
  const bubblesPerSide = 48;
  const bubbleGeo = new THREE.BufferGeometry();
  const random = seededRand(1439);
  const seeds = new Float32Array(2 * bubblesPerSide * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const sources = [new THREE.Vector3(), new THREE.Vector3()];
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uClock: clock, uSources: { value: sources }, uLevel: { value: WATER_Y }, uKey: keyColor },
    vertexShader:/* glsl */ `
      uniform float uClock, uLevel;
      uniform vec3 uSources[2];
      varying float vFade;
      void main(){
        vec3 p=uSources[gl_VertexID<${bubblesPerSide}?0:1];
        float seed=position.y*6.2831853;
        float progress=fract(position.x+uClock*(.23+.16*position.z)/(uLevel-p.y));
        float height=progress*(uLevel-p.y);
        p.y+=height;
        p.xz+=vec2(cos(seed),sin(seed))*(.024+progress*.074);
        p.xz+=.024*vec2(sin(height*9.+seed),cos(height*5.-seed))*smoothstep(0.,.2,height);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        vFade=(1.-smoothstep(.93,1.,progress))*(.4+.6*position.z);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((3.+9.*position.z)*projectionMatrix[1][1]/max(.1,-mv.z),1.65,18.);
      }`,
    fragmentShader:/* glsl */ `
      uniform vec3 uKey;
      varying float vFade;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=length(q);
        float rim=smoothstep(.4,.83,d)*(1.-smoothstep(.83,1.,d));
        float pin=1.-smoothstep(.05,.54,length(q+vec2(.38)));
        gl_FragColor=vec4(mix(vec3(.57,.96,1.),uKey*1.45,pin),(.13+rim*.71+pin)*vFade);
      }`
  });
  const bubbles = new THREE.Points(bubbleGeo, bubbleMat);
  bubbles.userData.skipOutline = true;
  bubbles.renderOrder = 5;
  bubbles.frustumCulled = false;
  group.add(bubbles);

  function piece(parent: THREE.Group, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    part.position.set(x, y, z);
    part.userData.skipOutline = mat === brassMat || mat === ledStripMat;
    parent.add(part);
    return part;
  }

  // Brass water-lily inlay. Each petal is two tapered arcs of flat wire.
  function lily(parent: THREE.Group, x: number, y: number, z: number, size: number, angle = 0) {
    const motif = new THREE.Group();
    motif.position.set(x, y, z);
    motif.scale.setScalar(size);
    motif.rotation.z = angle;
    for (let i = -2; i <= 2; i++) {
      const petal = new THREE.Group();
      petal.rotation.z = i * .54;
      petal.scale.setScalar(1 - .126 * Math.abs(i));
      for (const side of [-1, 1]) {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(), new THREE.Vector3(side * .46, .49, 0), new THREE.Vector3(0, 1, 0)
        );
        const arc = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, .036, 5, false), brassMat);
        arc.userData.skipOutline = true;
        petal.add(arc);
      }
      motif.add(petal);
    }
    const bud = new THREE.Mesh(new THREE.SphereGeometry(.105, 12, 8), brassMat);
    bud.userData.skipOutline = true;
    motif.add(bud);
    parent.add(motif);
  }

  function addDiffuser(parent: THREE.Group, sideX: -1 | 1) {
    const diffX = sideX < 0 ? -INNER_HALF_W + 0.16 : INNER_HALF_W - 0.16;
    const diffZ = -INNER_HALF_D + 0.18;
    const diffY = sandHeightAt(diffX, diffZ) + 0.14;
    sources[sideX < 0 ? 0 : 1].set(diffX, diffY + .052, diffZ);
    const nudgeX = sideX < 0 ? -0.06 : 0.06;
    const diffTubeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(diffX, diffY, diffZ),
      new THREE.Vector3(diffX + nudgeX, diffY - 0.02, diffZ - 0.06),
      new THREE.Vector3(diffX + nudgeX * 1.15, TANK_H + 0.04, diffZ - 0.08),
      new THREE.Vector3(diffX + nudgeX * 1.15, TANK_H + 0.06, -TANK_D * 0.5 - 0.06),
      new THREE.Vector3(diffX + nudgeX * 1.15, TANK_H - 0.35, -TANK_D * 0.5 - 0.07),
    ]);
    const diffTube = new THREE.Mesh(new THREE.TubeGeometry(diffTubeCurve, 22, 0.011, 7, false), blownGlassMat);
    diffTube.userData.skipOutline = true;
    parent.add(diffTube);

    const diffCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.030, 0.055, 14), blownGlassMat);
    diffCup.position.set(diffX, diffY + 0.022, diffZ);
    diffCup.userData.skipOutline = true;
    parent.add(diffCup);

    const ceramicDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 14), ceramicMat);
    ceramicDisk.position.set(diffX, diffY + 0.045, diffZ);
    parent.add(ceramicDisk);
  }

  function addLilyPipe(parent: THREE.Group, xPos: number, aimInwardSign: number) {
    const lilyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xPos, TANK_H - 0.48, -TANK_D * 0.5 - 0.08),
      new THREE.Vector3(xPos, TANK_H + 0.07, -TANK_D * 0.5 - 0.07),
      new THREE.Vector3(xPos, TANK_H + 0.07, -INNER_HALF_D + 0.06),
      new THREE.Vector3(xPos, WATER_Y - 0.11, -INNER_HALF_D + 0.08),
      new THREE.Vector3(xPos + aimInwardSign * 0.05, WATER_Y - 0.10, -INNER_HALF_D + 0.22),
    ]);
    const lilyPipe = new THREE.Mesh(new THREE.TubeGeometry(lilyCurve, 24, 0.018, 8, false), blownGlassMat);
    lilyPipe.userData.skipOutline = true;
    parent.add(lilyPipe);

    const flare = [[.018, 0], [.019, .028], [.024, .053], [.041, .077], [.061, .093],
    [.068, .096], [.069, .102], [.065, .105], [.058, .099], [.036, .082], [.019, .055], [.014, .028], [.014, 0]];
    const lilyBell = new THREE.Mesh(new THREE.LatheGeometry(flare.map(([r, y]) => new THREE.Vector2(r, y)), 24), blownGlassMat);
    lilyBell.position.copy(lilyCurve.getPoint(1));
    lilyBell.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lilyCurve.getTangent(1));
    lilyBell.userData.skipOutline = true;
    parent.add(lilyBell);
  }

  // Spun-metal reading lamps over the open tanks. The uprights sit
  // behind the rear pane so they never claim any planting space.
  function readingLamp(frame: THREE.Group, x: number, radius: number) {
    const h = TANK_H, rear = -TANK_D * .5 - .056;
    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x,h-.1,rear), new THREE.Vector3(x,h+.44,rear),
      new THREE.Vector3(x,h+.66,rear+.17),new THREE.Vector3(x,h+.68,-.20),
      new THREE.Vector3(x,h+.64,0), new THREE.Vector3(x,h+.53,0),
    ]);
    frame.add(new THREE.Mesh(new THREE.TubeGeometry(spine,28,.019,8),brassMat));
    piece(frame,walnutDeepMat,x,h-.06,rear+.035,.18,.14,.165);
    piece(frame,brassMat,x,h+.012,rear+.035,.19,.02,.17);
    const lathe = (mat: THREE.Material, points:number[][]) => {
      const g = new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r*radius,y)),40);
      const m = new THREE.Mesh(g,mat);
      m.position.set(x,h,0);
      m.userData.skipOutline = mat !== walnutMat;
      frame.add(m);
    };
    lathe(walnutMat,[[.96,.29],[1,.32],[.93,.36],[.7,.41],[.53,.49],[.32,.52],[.26,.56],[.02,.56]]);
    lathe(brassMat,[[.93,.284],[1.015,.29],[1.015,.317],[.99,.32]]);
    lathe(brassMat,[[.26,.531],[.3,.54],[.295,.574],[.025,.577]]);
    lathe(ledStripMat,[[0,.26],[.53,.268],[.95,.298]]);
    const gl = new THREE.PointLight('#fff3d4',1,6.4,1.5);
    gl.position.set(x,h+.21,0);
    growLights.push(gl);
    vesselGroup.add(gl);
  }

  function rebuildVessel(tier: TankTier) {
    const h = activeHabitat;
    walnutMat.color.set(h?.wood ?? '#fce3ca');
    walnutMat.emissive.set(h?.wood ?? '#ffcfb2');
    oakAccentMat.color.set(h?.wood ?? '#ffe8ba');
    walnutDeepMat.color.set(h?.wood ?? '#ae8269').multiplyScalar(h ? .53 : 1);
    walnutDeepMat.emissive.set(h?.wood ?? '#ba7255');
    brassMat.color.set(h?.metal ?? '#e4aa5c');
    ledStripMat.emissive.set(h?.light ?? '#ffebb8');
    tankSize.value.set(TANK_W, TANK_H, TANK_D);
    growLights.length = 0;
    bubbles.visible = tier > 1 && !h?.ocean;
    bubbleGeo.setDrawRange(0, bubblesPerSide * (tier - 1));
    bubbleMat.uniforms.uLevel.value = WATER_Y - .014;
    vesselGroup.traverse(obj => { if (obj instanceof THREE.Line) obj.geometry.dispose() });
    disposeSubtreeGeometries(vesselGroup);
    while (vesselGroup.children.length > 0) {
      vesselGroup.remove(vesselGroup.children[0]);
    }

    // 1. Neoprene leveling mat + stitched perimeter scaled to current TANK_W x TANK_D
    const padW = TANK_W + 0.036;
    const padD = TANK_D + 0.036;
    const padCoreH = 0.01;
    const padBevelH = 0.004;
    const padShape = createRoundedRectShape(padW - 0.01, padD - 0.01, 0.032);
    const padGeo = new THREE.ExtrudeGeometry(padShape, {
      depth: padCoreH,
      bevelEnabled: true,
      bevelThickness: padBevelH,
      bevelSize: 0.0055,
      bevelSegments: 2,
      curveSegments: 8,
    });
    padGeo.rotateX(Math.PI * 0.5);
    padGeo.translate(0, padCoreH + padBevelH, 0);
    padGeo.computeVertexNormals();
    const matPad = new THREE.Mesh(padGeo, padMat);
    matPad.receiveShadow = true;
    matPad.castShadow = true;
    vesselGroup.add(matPad);

    if (tier < 3) {
      const stitchShape = createRoundedRectShape(padW - 0.022, padD - 0.022, 0.024);
      const stitchPts3D = stitchShape
        .getPoints(36)
        .map((p) => new THREE.Vector3(p.x, padCoreH + padBevelH * 2 + 0.0006, p.y));
      const stitchLoop = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(stitchPts3D), stitchMat);
      stitchLoop.computeLineDistances();
      stitchLoop.userData.skipOutline = true;
      vesselGroup.add(stitchLoop);
    }

    // 2. Four crystal-clear low-iron glass walls
    const wallGeoFB = new THREE.PlaneGeometry(TANK_W, TANK_H);
    const wallGeoLR = new THREE.PlaneGeometry(TANK_D, TANK_H);

    const frontWall = new THREE.Mesh(wallGeoFB, glassPaneMat);
    frontWall.position.set(0, TANK_H * 0.5, TANK_D * 0.5);
    frontWall.renderOrder = 10;
    frontWall.userData.skipOutline = true;
    vesselGroup.add(frontWall);

    const backWall = new THREE.Mesh(wallGeoFB, glassPaneMat);
    backWall.position.set(0, TANK_H * 0.5, -TANK_D * 0.5);
    backWall.rotation.y = Math.PI;
    backWall.renderOrder = 6;
    backWall.userData.skipOutline = true;
    vesselGroup.add(backWall);

    const rightWall = new THREE.Mesh(wallGeoLR, glassPaneMat);
    rightWall.position.set(TANK_W * 0.5, TANK_H * 0.5, 0);
    rightWall.rotation.y = Math.PI * 0.5;
    rightWall.renderOrder = 9;
    rightWall.userData.skipOutline = true;
    vesselGroup.add(rightWall);

    const leftWall = new THREE.Mesh(wallGeoLR, glassPaneMat);
    leftWall.position.set(-TANK_W * 0.5, TANK_H * 0.5, 0);
    leftWall.rotation.y = -Math.PI * 0.5;
    leftWall.renderOrder = 7;
    leftWall.userData.skipOutline = true;
    vesselGroup.add(leftWall);

    // 3. Polished chamfered top glass rims + highlight strips + corners + silicone beads
    const trimGroup = new THREE.Group();
    const rimH = GLASS_THICK * 0.82;
    const rimChamfer = 0.008;

    const topStripFB = createChamferedRimGeometry(TANK_W, GLASS_THICK, rimH, rimChamfer);
    topStripFB.rotateY(Math.PI * 0.5);
    const topFront = new THREE.Mesh(topStripFB, rimMat);
    topFront.position.set(0, TANK_H - rimH * 0.5, TANK_D * 0.5 - GLASS_THICK * 0.5);
    topFront.userData.skipOutline = true;
    trimGroup.add(topFront);

    const topBack = new THREE.Mesh(topStripFB.clone(), rimMat);
    topBack.position.set(0, TANK_H - rimH * 0.5, -TANK_D * 0.5 + GLASS_THICK * 0.5);
    topBack.userData.skipOutline = true;
    trimGroup.add(topBack);

    const topStripLR = createChamferedRimGeometry(TANK_D - GLASS_THICK * 2, GLASS_THICK, rimH, rimChamfer);
    const topRight = new THREE.Mesh(topStripLR, rimMat);
    topRight.position.set(TANK_W * 0.5 - GLASS_THICK * 0.5, TANK_H - rimH * 0.5, 0);
    topRight.userData.skipOutline = true;
    trimGroup.add(topRight);

    const topLeft = new THREE.Mesh(topStripLR.clone(), rimMat);
    topLeft.position.set(-TANK_W * 0.5 + GLASS_THICK * 0.5, TANK_H - rimH * 0.5, 0);
    topLeft.userData.skipOutline = true;
    trimGroup.add(topLeft);

    const glintFBGeo = new THREE.BoxGeometry(TANK_W - 0.01, 0.004, GLASS_THICK * 0.52);
    const glintFront = new THREE.Mesh(glintFBGeo, rimHighlightMat);
    glintFront.position.set(0, TANK_H + 0.001, TANK_D * 0.5 - GLASS_THICK * 0.5);
    glintFront.userData.skipOutline = true;
    trimGroup.add(glintFront);

    const glintBack = new THREE.Mesh(glintFBGeo.clone(), rimHighlightMat);
    glintBack.position.set(0, TANK_H + 0.001, -TANK_D * 0.5 + GLASS_THICK * 0.5);
    glintBack.userData.skipOutline = true;
    trimGroup.add(glintBack);

    const glintLRGeo = new THREE.BoxGeometry(GLASS_THICK * 0.52, 0.004, TANK_D - GLASS_THICK * 2);
    const glintRight = new THREE.Mesh(glintLRGeo, rimHighlightMat);
    glintRight.position.set(TANK_W * 0.5 - GLASS_THICK * 0.5, TANK_H + 0.001, 0);
    glintRight.userData.skipOutline = true;
    trimGroup.add(glintRight);

    const glintLeft = new THREE.Mesh(glintLRGeo.clone(), rimHighlightMat);
    glintLeft.position.set(-TANK_W * 0.5 + GLASS_THICK * 0.5, TANK_H + 0.001, 0);
    glintLeft.userData.skipOutline = true;
    trimGroup.add(glintLeft);

    const cornerGeo = new THREE.BoxGeometry(GLASS_THICK * 0.72, TANK_H - rimH, GLASS_THICK * 0.72);
    const siliconeHeight = TANK_H - rimH - 0.025;
    const siliconeGeo = new THREE.CylinderGeometry(0.0115, 0.0115, siliconeHeight, 6);
    for (const [sx, sz] of cornerOffsets) {
      const corner = new THREE.Mesh(cornerGeo.clone(), cornerGlassMat);
      corner.position.set(
        sx * (TANK_W * 0.5 - GLASS_THICK * 0.42),
        (TANK_H - rimH) * 0.5,
        sz * (TANK_D * 0.5 - GLASS_THICK * 0.42)
      );
      corner.userData.skipOutline = true;
      trimGroup.add(corner);

      const silicone = new THREE.Mesh(siliconeGeo.clone(), siliconeMat);
      silicone.position.set(
        sx * (TANK_W * 0.5 - GLASS_THICK * 0.96),
        0.022 + siliconeHeight * 0.5,
        sz * (TANK_D * 0.5 - GLASS_THICK * 0.96)
      );
      silicone.rotation.y = Math.PI * 0.25;
      silicone.userData.skipOutline = true;
      trimGroup.add(silicone);
    }
    cornerGeo.dispose();
    siliconeGeo.dispose();
    mergeGroupByMaterial(trimGroup, { disposeSources: true });
    trimGroup.traverse((c) => {
      if (c instanceof THREE.Mesh) c.renderOrder = 11;
    });
    vesselGroup.add(trimGroup);

    // 4. Crisp ink-friendly glass edge wireframe matching new dimensions
    edgeLines.geometry.dispose();
    const outlineBox = new THREE.BoxGeometry(TANK_W + 0.004, TANK_H + 0.004, TANK_D + 0.004);
    edgeLines.geometry = new THREE.EdgesGeometry(outlineBox);
    outlineBox.dispose();
    edgeLines.position.set(0, TANK_H * 0.5, 0);

    // A floating veneer foot with a slim brass reveal, clear of the sand cap.
    if(h?.ocean){
      // A recessed public aquarium window with a low slate plinth and
      // narrow illuminated reveals. The central opening stays unobstructed.
      const frame=new THREE.Group(),w=TANK_W,d=TANK_D,z=d*.5+.078;
      for(const y of [-.12,TANK_H+.056]){
        piece(frame,walnutDeepMat,0,y,0,w+.34,.422,d+.25);
        piece(frame,walnutMat,0,y+.016,0,w+.37,.287,d+.33);
        piece(frame,brassMat,0,y-.091,0,w+.381,.017,d+.34);
        piece(frame,ledStripMat,0,y+.118,0,w+.372,.009,d+.344);
      }
      for(const s of [-1,1])for(const q of [-1,1]){
        const x=s*(w*.5+.041);
        piece(frame,walnutMat,x,TANK_H*.5,q*z,.22,TANK_H,.176);
        piece(frame,brassMat,x-s*.074,TANK_H*.5,q*(z+.089),.017,TANK_H,.012);
        for(let j=1;j<TANK_H*2;j++)piece(frame,brassMat,x,.5*j,q*(z+.09),j%2?.045:.085,.012,.01);
      }
      mergeGroupByMaterial(frame,{disposeSources:true});
      vesselGroup.add(frame);
      updateLights();
      return;
    }
    if (h && h.id !== 'moon') {
      const frame = new THREE.Group();
      const front = TANK_D*.5 + .06;
      const river = h.id === 'rapids', canopy = h.id === 'tea';
      piece(frame,walnutMat,0,.069,0,TANK_W+.122,.117,TANK_D+.117);
      for (const y of [.026,.118]) piece(frame,brassMat,0,y,0,TANK_W+.128,.009,TANK_D+.123);
      for (const side of [-1,1]) {
        const x = side*(TANK_W*.5-.085);
        piece(frame,brassMat,x,.071,front,.053,.053,.009).rotation.z=Math.PI/4;
        if (canopy || h.id === 'lotus') {
          piece(frame,walnutMat,x+side*.096,TANK_H*.5,front-.032,.082,TANK_H,.082);
          piece(frame,brassMat,x+side*.096,TANK_H*.5,front+.011,.01,TANK_H,.007);
        }
      }
      lily(frame,0,.035,front+.003,.076);
      if (h.sea) {
        // Rimless reef lights. A pair of folded brass brackets supports
        // modular vented housings entirely above the water.
        const span=TANK_W*.88,y=TANK_H+.27;
        const count=h.id==='lagoon'?2:h.id==='shelf'?4:3;
        for(const sign of [-1,1]){
          const x=sign*span*.42, rear=-TANK_D*.5-.06;
          piece(frame,walnutDeepMat,x,TANK_H-.11,rear,.174,.36,.1);
          piece(frame,brassMat,x,TANK_H+.13,rear,.051,.43,.048);
          piece(frame,brassMat,x,y+.042,rear*.5,.05,.04,-rear+.09);
          piece(frame,brassMat,x,y-.022,0,.052,.147,.05);
        }
        piece(frame,walnutDeepMat,0,y,0,span,.084,.19);
        for(let j=0;j<count;j++){
          const x=span*((j+.5)/count-.5), size=span/count*.87;
          for(const [dy,w,d,thickness,mat] of [
            [-.028,size,.62,.067,walnutMat],[-.065,size+.018,.64,.017,brassMat],
            [-.093,size-.027,.61,.04,walnutDeepMat],[-.12,size-.095,.536,.017,ledStripMat]
          ] as const)piece(frame,mat,x,y+dy,0,w,thickness,d);
          for(let k=0;k<16;k++)piece(frame,walnutDeepMat,x+(k-7.5)*size/18,y+.026,0,.02,.044,.5);
          for(let k=0;k<4;k++)piece(frame,k?brassMat:ledStripMat,x+size*.26+k*.07,y-.025,.312,.043,.02,.016);
          if(count!==4||j!==1){
            const gl=new THREE.PointLight(h.light,1,7.2,1.46);
            gl.position.set(count===4?(j===2?0:x):x,y-.16,0);
            growLights.push(gl);vesselGroup.add(gl);
          }
        }
        for(const sign of [-1,1]){
          for(let k=0;k<4;k++){
            const curve=new THREE.CatmullRomCurve3(Array.from({length:23},(_,i)=>
              new THREE.Vector3(sign*(.11+(TANK_W*.5-.35)*i/22),.066+.018*Math.sin(i*1.3+k*.6),front+.006)));
            frame.add(new THREE.Mesh(new THREE.TubeGeometry(curve,44,.0027,4),brassMat));
          }
        }
      } else if (h.id === 'court' || h.id === 'forge') {
        const wide = h.id === 'forge';
        // A shallow stepped lintel with upswept eaves and two inlaid rails.
        for(const [height,thick,extra,mat] of [
          [0,.103,.12,walnutMat],[.06,.018,.2,brassMat],[.114,.092,.28,walnutDeepMat],
        ] as const) piece(frame,mat,0,TANK_H+height,0,TANK_W+extra,thick,TANK_D+.15);
        for(const s of [-1,1]){
          const x=s*(TANK_W*.5+.012);
          for(const z of [front-.05,-front+.05]){
            piece(frame,walnutMat,x,TANK_H*.5,z,.09,TANK_H,.095);
            for(const y of [.185,TANK_H-.11])piece(frame,brassMat,x,y,z,.119,.048,.125);
            for(const [dy,thickness,mat] of [[0,.082,walnutMat],[.05,.013,brassMat]] as const)
              piece(frame,mat,x-.047*s,TANK_H+.194+dy,z,.66,thickness,.14).rotation.z=s*.19;
          }
          for(let i=0;i<4;i++){
            piece(frame,brassMat,x-s*(.27+i*.085),TANK_H,front+.006,.041,.041,.009).rotation.z=.785;
          }
        }
        for(const x of wide ? [-2.55,0,2.55] : [-1,1]){
          piece(frame,ledStripMat,x,TANK_H-.063,0,wide?1.98:1.42,.014,.3);
          const gl = new THREE.PointLight(h.light,1,6.4,1.5);
          gl.position.set(x,TANK_H-.102,0);
          growLights.push(gl);
          vesselGroup.add(gl);
        }
      } else if(h.id==='summit' || h.id==='orchard'){
        // End brackets support a clear span with pendant luminaires.
        const long = h.id==='summit';
        const y=TANK_H+.255;
        for(const sign of [-1,1]){
          const x=(TANK_W*.5-.14)*sign;
          piece(frame,brassMat,x,TANK_H+.016,0,.105,.048,TANK_D+.021);
          piece(frame,walnutMat,x,TANK_H+.134,0,.086,.246,.096);
        }
        piece(frame,walnutMat,0,y,0,TANK_W+.07,.063,.1);
        piece(frame,brassMat,0,y+.036,0,TANK_W+.09,.015,.115);
        for(const x of long ? [-2.31,0,2.31] : [-.98,.98]) {
          piece(frame,brassMat,x,y-.06,0,.062,.104,.062);
          if(long){
            piece(frame,walnutMat,x,y-.133,0,1.86,.075,.31);
            piece(frame,ledStripMat,x,y-.176,0,1.78,.02,.28);
          } else {
            for(const [top,base,height,dy,mat] of [[.12,.365,.155,.148,walnutMat],[.376,.376,.018,.221,brassMat],[.345,.345,.01,.233,ledStripMat]] as const) {
              const shade=new THREE.Mesh(new THREE.CylinderGeometry(top,base,height,32),mat);
              shade.position.set(x,y-dy,0); frame.add(shade);
            }
          }
          const gl=new THREE.PointLight(h.light,1,6.4,1.5);
          gl.position.set(x,TANK_H-.018,0);
          growLights.push(gl);vesselGroup.add(gl);
        }
      } else if (canopy) {
        // Cedar valance with stepped moulding and gold fan inlay.
        for (const [y,band,reach,mat] of [
          [-.034,.16,.159,walnutMat],[.055,.023,.178,brassMat],[.099,.066,.232,walnutDeepMat],
          [-.109,.012,.17,brassMat],
        ] as const) piece(frame,mat,0,TANK_H+y,0,TANK_W+reach,band,TANK_D+reach);
        for (let i=-3;i<=3;i++) lily(frame,i*.59,TANK_H-.085,front+.024,.105);
        piece(frame,ledStripMat,0,TANK_H-.119,0,TANK_W-.12,.015,.29);
        for (const x of [-1,1]) {
          const gl = new THREE.PointLight(h.light,1,6.4,1.5);
          gl.position.set(x,TANK_H-.145,0);
          growLights.push(gl);
          vesselGroup.add(gl);
        }
      } else if (h.id==='sunset') {
        // A low, open centre with two copper rails bridging the ends.
        for (const side of [-1,1]) {
          const x=side*(TANK_W*.5-.28);
          for(const sign of [-1,1]) piece(frame,brassMat,x,TANK_H+.064,sign*(TANK_D*.5-.023),.122,.133,.057);
          piece(frame,brassMat,x,TANK_H+.137,0,.137,.039,TANK_D+.034);
          piece(frame,ledStripMat,x,TANK_H+.109,0,.105,.022,TANK_D-.087);
          const gl = new THREE.PointLight(h.light,1,6.4,1.5);
          gl.position.set(x,TANK_H+.07,0);
          growLights.push(gl);
          vesselGroup.add(gl);
        }
      } else {
        const positions = river ? [-2.71,0,2.71] : h.id==='lotus' ? [-.84,.84] : [0];
        for(const x of positions) readingLamp(frame,x,river ? .56 : .37);
      }
      if (tier>1) {
        addDiffuser(frame,-1);
        addLilyPipe(frame, INNER_HALF_W-.26,-1);
      }
      if (tier===3) {
        addDiffuser(frame,1);
        addLilyPipe(frame,-INNER_HALF_W+.46,1);
      }
      mergeGroupByMaterial(frame,{disposeSources:true});
      vesselGroup.add(frame);
      updateLights();
      return;
    }

    if (tier === 1) {
      const base = new THREE.Group();
      piece(base, walnutMat, 0, .034, 0, TANK_W + .076, .043, TANK_D + .076);
      piece(base, brassMat, 0, .023, 0, TANK_W + .079, .007, TANK_D + .079);
      piece(base, walnutDeepMat, 0, .059, 0, TANK_W + .028, .009, TANK_D + .028);
      for (const [sx, sz] of cornerOffsets) {
        piece(base, brassMat, sx * (TANK_W * .5 + .003), .034, sz * (TANK_D * .5 + .003), .076, .045, .076);
      }
      mergeGroupByMaterial(base, { disposeSources: true });
      vesselGroup.add(base);
    }

    // 5. TIER 2: 90L Panoramic Studio — Walnut Plinth Frame + Twin Brass Arch Grow Lamps + Glass O2 Diffuser!
    if (tier === 2) {
      const hardware = new THREE.Group();

      // Sleek dark-walnut leveling plinth wrapping the wide 4.4m panoramic footprint
      const pH = 0.072;
      const pT = 0.06;
      const pFront = new THREE.Mesh(new THREE.BoxGeometry(TANK_W + pT * 2 + 0.04, pH, pT), walnutMat);
      pFront.position.set(0, pH * 0.5, TANK_D * 0.5 + pT * 0.5 + 0.018);
      pFront.castShadow = true;
      pFront.receiveShadow = true;
      hardware.add(pFront);
      const pBack = pFront.clone();
      pBack.position.z = -(TANK_D * 0.5 + pT * 0.5 + 0.018);
      hardware.add(pBack);
      const pRight = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, TANK_D + 0.04), walnutMat);
      pRight.position.set(TANK_W * 0.5 + pT * 0.5 + 0.018, pH * 0.5, 0);
      pRight.castShadow = true;
      pRight.receiveShadow = true;
      hardware.add(pRight);
      const pLeft = pRight.clone();
      pLeft.position.x = -(TANK_W * 0.5 + pT * 0.5 + 0.018);
      hardware.add(pLeft);

      for (const [sx, sz] of cornerOffsets) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.072, pH + 0.005, 0.072), brassMat);
        br.position.set(
          sx * (TANK_W * 0.5 + pT * 0.5 + 0.018),
          pH * 0.5,
          sz * (TANK_D * 0.5 + pT * 0.5 + 0.018)
        );
        hardware.add(br);
      }

      piece(hardware, brassMat, 0, .022, 0, TANK_W + .161, .011, TANK_D + .161);
      piece(hardware, walnutDeepMat, 0, pH + .007, 0, TANK_W + .101, .015, TANK_D + .101);
      // Twin arched brushed-brass suspension arms holding a full-width 3.55m oak & brass botanical LED bar!
      for (const sx of [-1.28, 1.28]) {
        const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.095), brassMat);
        clamp.position.set(sx, TANK_H - 0.02, -TANK_D * 0.5);
        clamp.castShadow = true;
        hardware.add(clamp);

        const armCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx, TANK_H + 0.02, -TANK_D * 0.5 - 0.01),
          new THREE.Vector3(sx, TANK_H + 0.42, -TANK_D * 0.5 - 0.02),
          new THREE.Vector3(sx, TANK_H + 0.54, -0.34),
          new THREE.Vector3(sx, TANK_H + 0.52, 0.02),
        ]);
        const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 18, 0.02, 8, false), brassMat);
        arm.castShadow = true;
        hardware.add(arm);
        piece(hardware, walnutDeepMat, sx, TANK_H + .09, -TANK_D * .5 - .012, .067, .1, .072);
        piece(hardware, brassMat, sx, TANK_H + .136, -TANK_D * .5 - .012, .071, .018, .076);
        piece(hardware, brassMat, sx, TANK_H + .549, .02, .116, .037, .18);
      }

      const barW = 3.55;
      const lightBarOak = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.046, 0.22), oakAccentMat);
      lightBarOak.position.set(0, TANK_H + 0.515, 0.02);
      lightBarOak.castShadow = true;
      hardware.add(lightBarOak);

      const lightBarRim = new THREE.Mesh(new THREE.BoxGeometry(barW + 0.03, 0.015, 0.24), brassMat);
      lightBarRim.position.set(0, TANK_H + 0.492, 0.02);
      hardware.add(lightBarRim);

      for (const sign of [-1, 1]) {
        piece(hardware, brassMat, sign * (barW * .5 - .037), TANK_H + .515, .02, .086, .07, .246);
        piece(hardware, walnutDeepMat, sign * (barW * .5 - .097), TANK_H + .518, .02, .02, .051, .225);
      }
      piece(hardware, ledStripMat, 0, TANK_H + .485, .02, barW - .16, .014, .232);
      const ledPlate = new THREE.Mesh(new THREE.PlaneGeometry(barW - 0.14, 0.16), ledStripMat);
      ledPlate.rotation.x = Math.PI * 0.5;
      ledPlate.position.set(0, TANK_H + 0.483, 0.02);
      ledPlate.userData.skipOutline = true;
      hardware.add(ledPlate);

      addDiffuser(hardware, -1);
      addLilyPipe(hardware, INNER_HALF_W - 0.26, -1);

      mergeGroupByMaterial(hardware, { disposeSources: true });
      vesselGroup.add(hardware);

      // Twin warm botanical grow lights illuminating the panoramic span
      for (const lx of [-1.15, 1.15]) {
        const gl = new THREE.PointLight('#fff3d4', 1.35, 6.4, 1.5);
        gl.position.set(lx, TANK_H + 0.36, 0.02);
        growLights.push(gl);
        vesselGroup.add(gl);
      }
    }

    // 6. TIER 3: 450L LIVING WALL GALLERY — Architectural Full-Wall Walnut Cabinetry, Brass Pilasters,
    //    Overhead Suspended Gallery Light Canopy, Twin Lily Pipes & Twin Ceramic O2 Diffusers!
    if (tier === 3) {
      const gallery = new THREE.Group();

      // Massive recessed walnut architectural surround framing the ENTIRE 8.4 x 4.05 wall span!
      const pilasterW = 0.36;
      const crownH = 0.38;
      const baseH = 0.14;
      const surroundD = TANK_D + 0.18;

      // Heavy crafted lower walnut gallery plinth + brushed-brass inlay reveal
      const basePlinth = new THREE.Mesh(
        new THREE.BoxGeometry(TANK_W + pilasterW * 2 + 0.12, baseH, surroundD + 0.08),
        walnutMat
      );
      basePlinth.position.set(0, baseH * 0.5 - 0.02, 0);
      basePlinth.receiveShadow = true;
      basePlinth.castShadow = true;
      gallery.add(basePlinth);

      const baseBrassInlay = new THREE.Mesh(
        new THREE.BoxGeometry(TANK_W + pilasterW * 2 + 0.14, 0.024, surroundD + 0.10),
        brassMat
      );
      baseBrassInlay.position.set(0, baseH - 0.025, 0);
      gallery.add(baseBrassInlay);

      // Left & Right floor-to-ceiling walnut architectural columns with vertical recessed brass flutes!
      for (const side of [-1, 1]) {
        const colX = side * (TANK_W * 0.5 + pilasterW * 0.5 + 0.015);
        const colH = TANK_H + crownH + 0.04;
        const col = new THREE.Mesh(new THREE.BoxGeometry(pilasterW, colH, surroundD), walnutMat);
        col.position.set(colX, colH * 0.5, 0);
        col.castShadow = true;
        col.receiveShadow = true;
        gallery.add(col);

        // Recessed darker wood panel + vertical brass accent strip on front face of each pilaster
        const inset = new THREE.Mesh(new THREE.BoxGeometry(pilasterW * 0.54, TANK_H - 0.25, 0.03), walnutDeepMat);
        inset.position.set(colX, TANK_H * 0.5, surroundD * 0.5 + 0.008);
        gallery.add(inset);

        const brassFlute = new THREE.Mesh(new THREE.BoxGeometry(0.022, TANK_H - 0.12, 0.036), brassMat);
        brassFlute.position.set(colX - side * (pilasterW * 0.36), TANK_H * 0.5, surroundD * 0.5 + 0.01);
        gallery.add(brassFlute);
        // Run the veneer along the stile, not across it.
        for (const part of [col, inset]) {
          const uv = part.geometry.attributes.uv;
          for (let j = 0; j < uv.count; j++)uv.setXY(j, uv.getY(j), uv.getX(j));
        }
        const face = surroundD * .5 + .03;
        piece(gallery, brassMat, colX + side * .13, TANK_H * .5, face, .012, TANK_H - .26, .009);
        piece(gallery, brassMat, colX, TANK_H * .5, face, .009, TANK_H - 1.16, .008);
        for (const end of [-1, 1]) {
          const h = TANK_H * .5 + end * (TANK_H * .5 - .21);
          piece(gallery, walnutMat, colX, h, face, pilasterW + .052, .135, .095);
          piece(gallery, brassMat, colX, h - end * .077, face, pilasterW + .062, .021, .105);
          piece(gallery, brassMat, colX, h + end * .054, face, pilasterW + .06, .012, .106);
          lily(gallery, colX, h - end * .128, face, .15, end > 0 ? Math.PI : 0);
          piece(gallery, brassMat, colX, h - end * .349, face, .05, .05, .01).rotation.z = Math.PI / 4;
        }
      }

      // Full-span architectural upper walnut gallery crown header & recessed lighting canopy!
      const headerW = TANK_W + pilasterW * 2 + 0.18;
      const header = new THREE.Mesh(new THREE.BoxGeometry(headerW, crownH, surroundD + 0.12), walnutMat);
      header.position.set(0, TANK_H + crownH * 0.5 + 0.02, 0);
      header.castShadow = true;
      header.receiveShadow = true;
      gallery.add(header);

      // Crown brass trim molding along bottom & top edges of the upper canopy
      const crownBrassBot = new THREE.Mesh(new THREE.BoxGeometry(headerW + 0.03, 0.032, surroundD + 0.15), brassMat);
      crownBrassBot.position.set(0, TANK_H + 0.036, 0);
      gallery.add(crownBrassBot);

      const crownBrassTop = new THREE.Mesh(new THREE.BoxGeometry(headerW + 0.08, 0.045, surroundD + 0.20), walnutDeepMat);
      crownBrassTop.position.set(0, TANK_H + crownH + 0.04, 0);
      gallery.add(crownBrassTop);

      const cy = header.position.y, front = surroundD / 2 + .062;
      piece(gallery, walnutDeepMat, 0, cy, front, headerW - .25, .236, .026);
      piece(gallery, brassMat, 0, cy + .15, front, headerW + .014, .014, .022);
      lily(gallery, 0, cy - .092, front + .02, .218);
      for (const s of [-1, 1]) {
        const x = headerW * .25;
        piece(gallery, brassMat, s * x, cy, front + .016, headerW * .5 - .695, .014, .009);
        piece(gallery, brassMat, s * x, cy - .052, front + .016, headerW * .5 - .99, .008, .01);
        for (const dx of [.28, headerW * .5 - .28]) {
          piece(gallery, brassMat, s * dx, cy, front + .022, .078, .078, .024).rotation.z = Math.PI / 4;
        }
      }

      // Three wide glowing botanical museum LED panels recessed into the canopy ceiling
      for (const px of [-2.45, 0, 2.45]) {
        const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.025, 0.54), brassMat);
        panelFrame.position.set(px, TANK_H + 0.022, 0.04);
        gallery.add(panelFrame);

        const ledPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 0.44), ledStripMat);
        ledPanel.rotation.x = Math.PI * 0.5;
        ledPanel.position.set(px, TANK_H + 0.008, 0.04);
        ledPanel.userData.skipOutline = true;
        gallery.add(ledPanel);
      }

      // Twin blown-glass Lily Pipes & Twin ceramic O2 micro-diffusers on both wings of the 450L wall!
      addDiffuser(gallery, -1);
      addDiffuser(gallery, 1);
      addLilyPipe(gallery, -INNER_HALF_W + 0.55, 1);
      addLilyPipe(gallery, INNER_HALF_W - 0.55, -1);

      mergeGroupByMaterial(gallery, { disposeSources: true });
      vesselGroup.add(gallery);

      // Three warm gallery canopy point lights illuminating the entire 8.4m x 4.05m living wall!
      for (const lx of [-2.6, 0, 2.6]) {
        const gl = new THREE.PointLight('#fff4d8', 1.55, 8.8, 1.4);
        gl.position.set(lx, TANK_H - 0.08, 0.08);
        growLights.push(gl);
        vesselGroup.add(gl);
      }
    }
    updateLights();
  }

  function updateLights() {
    for (const light of growLights) {
      const gallery = growLights.length === 3;
      light.intensity = (gallery ? 2.65 : 1.65) * (1 + .83 * lampLevel);
      light.color.set(activeHabitat?.light ?? '#fff4d8').lerp(new THREE.Color('#c8faff'), lampLevel * (activeHabitat ? .22 : 1));
    }
    if(activeHabitat?.sea){
      for(const light of growLights){
        light.intensity=reefBlue?3.7:3.3;
        light.color.set(reefBlue?'#526fff':activeHabitat.light);
      }
      ledStripMat.emissive.set(reefBlue?'#6260ff':activeHabitat.light);
    }
    ledStripMat.emissiveIntensity = 1.45 + lampLevel * 1.1;
  }

  rebuildVessel(1);

  let polishWave = -1.0;

  return {
    group,
    edgeLines,
    setLighting(highlight, lamp, actinic=false) {
      reefBlue=actinic;
      keyColor.value.set(highlight);
      lampLevel = lamp;
      updateLights();
    },
    setTier(tier: TankTier) {
      rebuildVessel(tier);
    },
    setBiofilmHaze(level: number) {
      glassPaneMat.uniforms.uBiofilm.value = THREE.MathUtils.clamp(level, 0, 1);
    },
    triggerPolishShimmer() {
      polishWave = -0.15;
    },
    update(dt: number) {
      clock.value += dt;
      if (polishWave >= -0.2) {
        polishWave += dt * 1.65;
        if (polishWave > 1.45) polishWave = -1.0;
        glassPaneMat.uniforms.uPolishWave.value = polishWave;
      }
    },
  };
}
