import * as THREE from 'three';
import { GLASS_THICK, TANK_D, TANK_H, TANK_W } from './constants';

export interface TankGlassRig {
  group: THREE.Group;
  edgeLines: THREE.LineSegments;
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

        // Keep center almost optically invisible; edges & reflections catch crisp light
        vec3 baseTint = mix(uGlassColor, uEdgeRefractColor, clamp(border * 0.85 + topRimGlow * 0.5, 0.0, 1.0));
        vec3 col = mix(baseTint, uHighlightColor, clamp(fresnel * 0.78 + streak * 1.45 + topRimGlow * 0.45, 0.0, 1.0));
        float alpha = clamp(
          0.004 + fresnel * 0.14 + border * 0.17 + topRimGlow * 0.14 + streak * 0.68,
          0.0,
          0.38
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

  return { group, edgeLines };
}
