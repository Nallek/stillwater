import * as THREE from 'three';
import { GLASS_THICK, INNER_HALF_D, INNER_HALF_W, TANK_D, TANK_H, TANK_W, WATER_Y, sandHeightAt } from './constants';

export interface TankGlassRig {
  group: THREE.Group;
  edgeLines: THREE.LineSegments;
  setTier: (tier: 1 | 2 | 3) => void;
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
  // Center extruded Z along [-length/2, length/2]
  geo.translate(0, 0, -length * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function createTankGlass(): TankGlassRig {
  const group = new THREE.Group();

  // 1. Sleek slightly beveled dark neoprene leveling mat with subtle stitched border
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
    bevelSegments: 3,
    curveSegments: 8,
  });
  padGeo.rotateX(Math.PI * 0.5);
  // After rotateX(+PI/2), z in [-padBevelH, padCoreH + padBevelH] maps to y in [-(padCoreH + padBevelH), +padBevelH]
  padGeo.translate(0, padCoreH + padBevelH, 0);
  padGeo.computeVertexNormals();

  const matPad = new THREE.Mesh(
    padGeo,
    new THREE.MeshStandardMaterial({
      color: '#2c2622',
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  matPad.receiveShadow = true;
  matPad.castShadow = true;
  group.add(matPad);

  // Subtle top stitched seam perimeter on the neoprene mat
  const stitchShape = createRoundedRectShape(padW - 0.022, padD - 0.022, 0.024);
  const stitchPts2D = stitchShape.getPoints(36);
  const stitchPts3D = stitchPts2D.map((p) => new THREE.Vector3(p.x, padCoreH + padBevelH * 2 + 0.0006, p.y));
  const stitchGeo = new THREE.BufferGeometry().setFromPoints(stitchPts3D);
  const stitchMat = new THREE.LineDashedMaterial({
    color: '#5a5048',
    dashSize: 0.028,
    gapSize: 0.022,
    transparent: true,
    opacity: 0.55,
  });
  const stitchLoop = new THREE.LineLoop(stitchGeo, stitchMat);
  stitchLoop.computeLineDistances();
  stitchLoop.userData.skipOutline = true;
  group.add(stitchLoop);

  // 2. Refined crystal-clear low-iron glass pane shader
  const glassPaneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uGlassColor: { value: new THREE.Color('#c8ece6') },
      uEdgeRefractColor: { value: new THREE.Color('#8cd9cc') },
      uHighlightColor: { value: new THREE.Color('#fffdf6') },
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
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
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

        // Crisp low-iron optical edge tint right along the cut perimeter
        vec2 edgeDist = min(vUv, 1.0 - vUv);
        float minEdge = min(edgeDist.x, edgeDist.y);
        float border = 1.0 - smoothstep(0.0, 0.022, minEdge);
        float topRimGlow = (1.0 - smoothstep(0.0, 0.018, 1.0 - vUv.y)) * 0.65;

        // Subtle painterly angled studio window reflections that keep the center crystal clear
        float viewShift = dot(v, vec3(0.35, 0.0, -0.35)) * 0.08;
        float diag = vUv.x * 0.8 + vUv.y * 0.6 + viewShift;
        float upperMask = smoothstep(0.28, 0.88, vUv.y);
        float streak1 = smoothstep(0.024, 0.0, abs(diag - 1.02)) * upperMask;
        float streak2 = smoothstep(0.011, 0.0, abs(diag - 0.93)) * smoothstep(0.42, 0.94, vUv.y) * 0.62;
        float cornerSheen = smoothstep(0.18, 0.0, length(vUv - vec2(0.86, 0.84))) * 0.14;
        float streak = (streak1 + streak2) * 0.28 + cornerSheen;

        // Visible soft painterly green-gold algae biofilm patina near lower/edge glass during blooms!
        float bioNoise = 0.5 + 0.5 * sin(vUv.x * 19.0 + sin(vUv.y * 13.0) * 1.4) * cos(vUv.y * 17.0);
        float lowerBio = (1.0 - smoothstep(0.06, 0.58, vUv.y)) * (0.45 + 0.55 * bioNoise);
        float edgeBio = (1.0 - smoothstep(0.0, 0.16, minEdge)) * 0.65;
        float bioMask = clamp((lowerBio + edgeBio) * uBiofilm, 0.0, 0.55);

        // Shimmering wipe ribbon when player clicks Polish!
        float polishDist = abs((vUv.x * 0.85 + vUv.y * 0.35) - uPolishWave);
        float polishRibbon = uPolishWave >= -0.2 ? smoothstep(0.14, 0.0, polishDist) * 0.68 : 0.0;

        // Keep center almost optically invisible; edges & reflections catch crisp light
        vec3 baseTint = mix(uGlassColor, uEdgeRefractColor, clamp(border * 0.85 + topRimGlow * 0.5, 0.0, 1.0));
        baseTint = mix(baseTint, vec3(0.48, 0.64, 0.34), bioMask * 0.85);
        vec3 col = mix(baseTint, uHighlightColor, clamp(fresnel * 0.78 + streak * 1.45 + topRimGlow * 0.45 + polishRibbon, 0.0, 1.0));
        float alpha = clamp(
          0.004 + fresnel * 0.14 + border * 0.17 + topRimGlow * 0.14 + streak * 0.68 + bioMask * 0.36 + polishRibbon * 0.42,
          0.0,
          0.54
        );

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const wallGeoFB = new THREE.PlaneGeometry(TANK_W, TANK_H);
  const wallGeoLR = new THREE.PlaneGeometry(TANK_D, TANK_H);

  const frontWall = new THREE.Mesh(wallGeoFB, glassPaneMat);
  frontWall.position.set(0, TANK_H * 0.5, TANK_D * 0.5);
  frontWall.renderOrder = 10;
  frontWall.userData.skipOutline = true;
  group.add(frontWall);

  const backWall = new THREE.Mesh(wallGeoFB, glassPaneMat);
  backWall.position.set(0, TANK_H * 0.5, -TANK_D * 0.5);
  backWall.rotation.y = Math.PI;
  backWall.renderOrder = 6;
  backWall.userData.skipOutline = true;
  group.add(backWall);

  const rightWall = new THREE.Mesh(wallGeoLR, glassPaneMat);
  rightWall.position.set(TANK_W * 0.5, TANK_H * 0.5, 0);
  rightWall.rotation.y = Math.PI * 0.5;
  rightWall.renderOrder = 9;
  rightWall.userData.skipOutline = true;
  group.add(rightWall);

  const leftWall = new THREE.Mesh(wallGeoLR, glassPaneMat);
  leftWall.position.set(-TANK_W * 0.5, TANK_H * 0.5, 0);
  leftWall.rotation.y = -Math.PI * 0.5;
  leftWall.renderOrder = 7;
  leftWall.userData.skipOutline = true;
  group.add(leftWall);

  // 3. Crisp polished chamfered top glass rim strips with pale sea-green low-iron refraction
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: '#9ee2d6',
    emissive: new THREE.Color('#356d65'),
    emissiveIntensity: 0.08,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });

  const rimHighlightMat = new THREE.MeshBasicMaterial({
    color: '#e8fffb',
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });

  const rimH = GLASS_THICK * 0.82;
  const rimChamfer = 0.008;

  // Front & back chamfered rim bars (running along X)
  const topStripFB = createChamferedRimGeometry(TANK_W, GLASS_THICK, rimH, rimChamfer);
  topStripFB.rotateY(Math.PI * 0.5);

  const topFront = new THREE.Mesh(topStripFB, rimMat);
  topFront.position.set(0, TANK_H - rimH * 0.5, TANK_D * 0.5 - GLASS_THICK * 0.5);
  topFront.renderOrder = 11;
  topFront.userData.skipOutline = true;
  group.add(topFront);

  const topBack = topFront.clone();
  topBack.position.z = -TANK_D * 0.5 + GLASS_THICK * 0.5;
  topBack.userData.skipOutline = true;
  group.add(topBack);

  // Left & right chamfered rim bars (running along Z, cleanly inset between front & back)
  const topStripLR = createChamferedRimGeometry(TANK_D - GLASS_THICK * 2, GLASS_THICK, rimH, rimChamfer);

  const topRight = new THREE.Mesh(topStripLR, rimMat);
  topRight.position.set(TANK_W * 0.5 - GLASS_THICK * 0.5, TANK_H - rimH * 0.5, 0);
  topRight.renderOrder = 11;
  topRight.userData.skipOutline = true;
  group.add(topRight);

  const topLeft = topRight.clone();
  topLeft.position.x = -TANK_W * 0.5 + GLASS_THICK * 0.5;
  topLeft.userData.skipOutline = true;
  group.add(topLeft);

  // Delicate luminous top polished bevel reflection strips
  const glintFBGeo = new THREE.BoxGeometry(TANK_W - 0.01, 0.004, GLASS_THICK * 0.52);
  const glintFront = new THREE.Mesh(glintFBGeo, rimHighlightMat);
  glintFront.position.set(0, TANK_H + 0.001, TANK_D * 0.5 - GLASS_THICK * 0.5);
  glintFront.renderOrder = 11;
  glintFront.userData.skipOutline = true;
  group.add(glintFront);

  const glintBack = glintFront.clone();
  glintBack.position.z = -TANK_D * 0.5 + GLASS_THICK * 0.5;
  glintBack.userData.skipOutline = true;
  group.add(glintBack);

  const glintLRGeo = new THREE.BoxGeometry(GLASS_THICK * 0.52, 0.004, TANK_D - GLASS_THICK * 2);
  const glintRight = new THREE.Mesh(glintLRGeo, rimHighlightMat);
  glintRight.position.set(TANK_W * 0.5 - GLASS_THICK * 0.5, TANK_H + 0.001, 0);
  glintRight.renderOrder = 11;
  glintRight.userData.skipOutline = true;
  group.add(glintRight);

  const glintLeft = glintRight.clone();
  glintLeft.position.x = -TANK_W * 0.5 + GLASS_THICK * 0.5;
  glintLeft.userData.skipOutline = true;
  group.add(glintLeft);

  // 4. Vertical low-iron corner refraction strips + delicate inner translucent silicone beads
  const cornerGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#a7e3d8',
    roughness: 0.07,
    metalness: 0.0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const siliconeMat = new THREE.MeshPhysicalMaterial({
    color: '#f0f8f6',
    roughness: 0.15,
    metalness: 0.0,
    clearcoat: 0.7,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const cornerGeo = new THREE.BoxGeometry(GLASS_THICK * 0.72, TANK_H - rimH, GLASS_THICK * 0.72);
  const siliconeHeight = TANK_H - rimH - 0.025;
  // Slender rounded-fillet silicone bead tucked cleanly along the 4 inner glass corners
  const siliconeGeo = new THREE.CylinderGeometry(0.0115, 0.0115, siliconeHeight, 6);

  const cornerOffsets: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of cornerOffsets) {
    const corner = new THREE.Mesh(cornerGeo, cornerGlassMat);
    corner.position.set(
      sx * (TANK_W * 0.5 - GLASS_THICK * 0.42),
      (TANK_H - rimH) * 0.5,
      sz * (TANK_D * 0.5 - GLASS_THICK * 0.42)
    );
    corner.renderOrder = 10;
    corner.userData.skipOutline = true;
    group.add(corner);

    const silicone = new THREE.Mesh(siliconeGeo, siliconeMat);
    silicone.position.set(
      sx * (TANK_W * 0.5 - GLASS_THICK * 0.96),
      0.022 + siliconeHeight * 0.5,
      sz * (TANK_D * 0.5 - GLASS_THICK * 0.96)
    );
    silicone.rotation.y = Math.PI * 0.25;
    silicone.renderOrder = 10;
    silicone.userData.skipOutline = true;
    group.add(silicone);
  }

  // 5. Crisp ink-friendly subtle glass edge wireframe
  const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(TANK_W + 0.004, TANK_H + 0.004, TANK_D + 0.004));
  const edgeMat = new THREE.LineBasicMaterial({
    color: '#34281f',
    transparent: true,
    opacity: 0.42,
  });
  const edgeLines = new THREE.LineSegments(boxEdges, edgeMat);
  edgeLines.position.y = TANK_H * 0.5;
  edgeLines.renderOrder = 12;
  edgeLines.userData.skipOutline = true;
  group.add(edgeLines);

  // 6. Tier 2 Visual Upgrade: Brushed-Brass & Oak Clip-On Botanical Grow Lamp + Glass O2 Micro-Diffuser!
  const tier2Group = new THREE.Group();
  tier2Group.visible = false;
  group.add(tier2Group);

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#c2974d',
    roughness: 0.32,
    metalness: 0.72,
  });
  const oakAccentMat = new THREE.MeshStandardMaterial({
    color: '#8f5e36',
    roughness: 0.68,
    metalness: 0.04,
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: new THREE.Color('#ffebb8'),
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const blownGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#def7f3',
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1.0,
    depthWrite: false,
  });

  // Back-rim brass clamp + arched gooseneck + sleek oak-backed LED lightbar centered over the aquarium
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.09), brassMat);
  clamp.position.set(0, TANK_H - 0.02, -TANK_D * 0.5);
  clamp.castShadow = true;
  tier2Group.add(clamp);

  const lampArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, TANK_H + 0.02, -TANK_D * 0.5 - 0.01),
    new THREE.Vector3(0, TANK_H + 0.36, -TANK_D * 0.5 - 0.02),
    new THREE.Vector3(0, TANK_H + 0.48, -0.32),
    new THREE.Vector3(0, TANK_H + 0.46, 0.02),
  ]);
  const lampArm = new THREE.Mesh(new THREE.TubeGeometry(lampArmCurve, 18, 0.018, 8, false), brassMat);
  lampArm.castShadow = true;
  tier2Group.add(lampArm);

  const lightBarOak = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.036, 0.16), oakAccentMat);
  lightBarOak.position.set(0, TANK_H + 0.455, 0.02);
  lightBarOak.castShadow = true;
  tier2Group.add(lightBarOak);

  const lightBarRim = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.012, 0.175), brassMat);
  lightBarRim.position.set(0, TANK_H + 0.438, 0.02);
  tier2Group.add(lightBarRim);

  const ledPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.12), ledStripMat);
  ledPlate.rotation.x = Math.PI * 0.5;
  ledPlate.position.set(0, TANK_H + 0.431, 0.02);
  ledPlate.userData.skipOutline = true;
  tier2Group.add(ledPlate);

  const growLight = new THREE.PointLight('#fff3d4', 1.45, 4.6, 1.6);
  growLight.position.set(0, TANK_H + 0.34, 0.02);
  tier2Group.add(growLight);

  // Delicate blown-glass micro-bubbler diffuser in back-left corner matching creatures.ts diffuser stream!
  const diffX = -INNER_HALF_W + 0.16;
  const diffZ = -INNER_HALF_D + 0.18;
  const diffY = sandHeightAt(diffX, diffZ) + 0.14;
  const diffTubeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(diffX, diffY, diffZ),
    new THREE.Vector3(diffX - 0.06, diffY - 0.02, diffZ - 0.06),
    new THREE.Vector3(diffX - 0.07, TANK_H + 0.04, diffZ - 0.08),
    new THREE.Vector3(diffX - 0.07, TANK_H + 0.06, -TANK_D * 0.5 - 0.06),
    new THREE.Vector3(diffX - 0.07, TANK_H - 0.35, -TANK_D * 0.5 - 0.07),
  ]);
  const diffTube = new THREE.Mesh(new THREE.TubeGeometry(diffTubeCurve, 22, 0.011, 7, false), blownGlassMat);
  diffTube.userData.skipOutline = true;
  tier2Group.add(diffTube);

  const diffCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.030, 0.055, 14), blownGlassMat);
  diffCup.position.set(diffX, diffY + 0.022, diffZ);
  diffCup.userData.skipOutline = true;
  tier2Group.add(diffCup);

  const ceramicDisk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.012, 14),
    new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.9 })
  );
  ceramicDisk.position.set(diffX, diffY + 0.045, diffZ);
  tier2Group.add(ceramicDisk);

  // 7. Tier 3 Visual Upgrade: Walnut Gallery Plinth Frame + Hand-Blown Glass Lily Pipe Outflow!
  const tier3Group = new THREE.Group();
  tier3Group.visible = false;
  group.add(tier3Group);

  const walnutMat = new THREE.MeshStandardMaterial({
    color: '#4e3322',
    roughness: 0.52,
    metalness: 0.06,
  });
  const plinthH = 0.036;
  const plinthRimT = 0.055;
  const plinthFBGeo = new THREE.BoxGeometry(TANK_W + plinthRimT * 2 + 0.04, plinthH, plinthRimT);
  const plinthLRGeo = new THREE.BoxGeometry(plinthRimT, plinthH, TANK_D + 0.04);
  const pFront = new THREE.Mesh(plinthFBGeo, walnutMat);
  pFront.position.set(0, plinthH * 0.5, TANK_D * 0.5 + plinthRimT * 0.5 + 0.018);
  pFront.castShadow = true;
  pFront.receiveShadow = true;
  tier3Group.add(pFront);
  const pBack = pFront.clone();
  pBack.position.z = -(TANK_D * 0.5 + plinthRimT * 0.5 + 0.018);
  tier3Group.add(pBack);
  const pRight = new THREE.Mesh(plinthLRGeo, walnutMat);
  pRight.position.set(TANK_W * 0.5 + plinthRimT * 0.5 + 0.018, plinthH * 0.5, 0);
  pRight.castShadow = true;
  pRight.receiveShadow = true;
  tier3Group.add(pRight);
  const pLeft = pRight.clone();
  pLeft.position.x = -(TANK_W * 0.5 + plinthRimT * 0.5 + 0.018);
  tier3Group.add(pLeft);

  // Tiny brass corner brackets on the walnut gallery plinth
  const bracketGeo = new THREE.BoxGeometry(0.065, plinthH + 0.004, 0.065);
  for (const [sx, sz] of cornerOffsets) {
    const br = new THREE.Mesh(bracketGeo, brassMat);
    br.position.set(
      sx * (TANK_W * 0.5 + plinthRimT * 0.5 + 0.018),
      plinthH * 0.5,
      sz * (TANK_D * 0.5 + plinthRimT * 0.5 + 0.018)
    );
    tier3Group.add(br);
  }

  // Graceful hand-blown glass Lily Pipe outflow curved over back-right glass rim!
  const lilyX = INNER_HALF_W - 0.24;
  const lilyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(lilyX, TANK_H - 0.42, -TANK_D * 0.5 - 0.08),
    new THREE.Vector3(lilyX, TANK_H + 0.07, -TANK_D * 0.5 - 0.07),
    new THREE.Vector3(lilyX, TANK_H + 0.07, -INNER_HALF_D + 0.06),
    new THREE.Vector3(lilyX, WATER_Y - 0.09, -INNER_HALF_D + 0.08),
    new THREE.Vector3(lilyX - 0.04, WATER_Y - 0.08, -INNER_HALF_D + 0.20),
  ]);
  const lilyPipe = new THREE.Mesh(new THREE.TubeGeometry(lilyCurve, 24, 0.016, 8, false), blownGlassMat);
  lilyPipe.userData.skipOutline = true;
  tier3Group.add(lilyPipe);

  const lilyBell = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.085, 14, 1, true), blownGlassMat);
  lilyBell.position.set(lilyX - 0.055, WATER_Y - 0.08, -INNER_HALF_D + 0.23);
  lilyBell.rotation.set(Math.PI * 0.5, 0, 0.28);
  lilyBell.userData.skipOutline = true;
  tier3Group.add(lilyBell);

  let polishWave = -1.0;

  return {
    group,
    edgeLines,
    setTier(tier: 1 | 2 | 3) {
      tier2Group.visible = tier >= 2;
      tier3Group.visible = tier >= 3;
    },
    setBiofilmHaze(level: number) {
      glassPaneMat.uniforms.uBiofilm.value = THREE.MathUtils.clamp(level, 0, 1);
    },
    triggerPolishShimmer() {
      polishWave = -0.15;
    },
    update(dt: number) {
      if (polishWave >= -0.2) {
        polishWave += dt * 1.65;
        if (polishWave > 1.45) polishWave = -1.0;
        glassPaneMat.uniforms.uPolishWave.value = polishWave;
      }
    },
  };
}
