import * as THREE from 'three';
import { GLASS_THICK, INNER_HALF_D, INNER_HALF_W, TANK_D, TANK_H, TANK_W, TankTier, WATER_Y, sandHeightAt } from './constants';
import { disposeSubtreeGeometries, mergeGroupByMaterial } from './mergeUtils';

export interface TankGlassRig {
  group: THREE.Group;
  edgeLines: THREE.LineSegments;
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

  // Crystal-clear low-iron glass pane shader with live biofilm haze & Polish shimmer wave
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

        vec2 edgeDist = min(vUv, 1.0 - vUv);
        float minEdge = min(edgeDist.x, edgeDist.y);
        float border = 1.0 - smoothstep(0.0, 0.018, minEdge);
        float topRimGlow = (1.0 - smoothstep(0.0, 0.016, 1.0 - vUv.y)) * 0.65;

        float viewShift = dot(v, vec3(0.35, 0.0, -0.35)) * 0.08;
        float diag = vUv.x * 0.8 + vUv.y * 0.6 + viewShift;
        float upperMask = smoothstep(0.28, 0.88, vUv.y);
        float streak1 = smoothstep(0.024, 0.0, abs(diag - 1.02)) * upperMask;
        float streak2 = smoothstep(0.011, 0.0, abs(diag - 0.93)) * smoothstep(0.42, 0.94, vUv.y) * 0.62;
        float cornerSheen = smoothstep(0.18, 0.0, length(vUv - vec2(0.86, 0.84))) * 0.14;
        float streak = (streak1 + streak2) * 0.28 + cornerSheen;

        float bioNoise = 0.5 + 0.5 * sin(vUv.x * 19.0 + sin(vUv.y * 13.0) * 1.4) * cos(vUv.y * 17.0);
        float lowerBio = (1.0 - smoothstep(0.06, 0.58, vUv.y)) * (0.45 + 0.55 * bioNoise);
        float edgeBio = (1.0 - smoothstep(0.0, 0.16, minEdge)) * 0.65;
        float bioMask = clamp((lowerBio + edgeBio) * uBiofilm, 0.0, 0.55);

        float polishDist = abs((vUv.x * 0.85 + vUv.y * 0.35) - uPolishWave);
        float polishRibbon = uPolishWave >= -0.2 ? smoothstep(0.14, 0.0, polishDist) * 0.68 : 0.0;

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
    color: '#c2974d',
    roughness: 0.32,
    metalness: 0.72,
  });
  const oakAccentMat = new THREE.MeshStandardMaterial({
    color: '#8f5e36',
    roughness: 0.68,
    metalness: 0.04,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: '#4a3020',
    roughness: 0.54,
    metalness: 0.06,
  });
  const walnutDeepMat = new THREE.MeshStandardMaterial({
    color: '#332015',
    roughness: 0.62,
    metalness: 0.05,
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: new THREE.Color('#ffebb8'),
    emissiveIntensity: 1.7,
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
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.9 });

  const cornerOffsets: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  function addDiffuser(parent: THREE.Group, sideX: -1 | 1) {
    const diffX = sideX < 0 ? -INNER_HALF_W + 0.16 : INNER_HALF_W - 0.16;
    const diffZ = -INNER_HALF_D + 0.18;
    const diffY = sandHeightAt(diffX, diffZ) + 0.14;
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

    const lilyBell = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.095, 14, 1, true), blownGlassMat);
    lilyBell.position.set(xPos + aimInwardSign * 0.065, WATER_Y - 0.10, -INNER_HALF_D + 0.25);
    lilyBell.rotation.set(Math.PI * 0.5, 0, -aimInwardSign * 0.28);
    lilyBell.userData.skipOutline = true;
    parent.add(lilyBell);
  }

  function rebuildVessel(tier: TankTier) {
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
    edgeLines.geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(TANK_W + 0.004, TANK_H + 0.004, TANK_D + 0.004));
    edgeLines.position.set(0, TANK_H * 0.5, 0);

    // 5. TIER 2: 90L Panoramic Studio — Walnut Plinth Frame + Twin Brass Arch Grow Lamps + Glass O2 Diffuser!
    if (tier === 2) {
      const hardware = new THREE.Group();

      // Sleek dark-walnut leveling plinth wrapping the wide 4.4m panoramic footprint
      const pH = 0.045;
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
      }

      const barW = 3.55;
      const lightBarOak = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.046, 0.22), oakAccentMat);
      lightBarOak.position.set(0, TANK_H + 0.515, 0.02);
      lightBarOak.castShadow = true;
      hardware.add(lightBarOak);

      const lightBarRim = new THREE.Mesh(new THREE.BoxGeometry(barW + 0.03, 0.015, 0.24), brassMat);
      lightBarRim.position.set(0, TANK_H + 0.492, 0.02);
      hardware.add(lightBarRim);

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
        vesselGroup.add(gl);
      }
    }
  }

  rebuildVessel(1);

  let polishWave = -1.0;

  return {
    group,
    edgeLines,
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
      if (polishWave >= -0.2) {
        polishWave += dt * 1.65;
        if (polishWave > 1.45) polishWave = -1.0;
        glassPaneMat.uniforms.uPolishWave.value = polishWave;
      }
    },
  };
}
