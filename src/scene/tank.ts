import * as THREE from 'three';
import { GLASS_THICK, TANK_D, TANK_H, TANK_W } from './constants';

export interface TankGlassRig {
  group: THREE.Group;
  edgeLines: THREE.LineSegments;
}

export function createTankGlass(): TankGlassRig {
  const group = new THREE.Group();

  const matPad = new THREE.Mesh(
    new THREE.BoxGeometry(TANK_W + 0.02, 0.018, TANK_D + 0.02),
    new THREE.MeshStandardMaterial({
      color: '#342c24',
      roughness: 0.92,
    })
  );
  matPad.position.y = 0.009;
  matPad.receiveShadow = true;
  group.add(matPad);

  const glassPaneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uGlassColor: { value: new THREE.Color('#d8f0ee') },
      uHighlightColor: { value: new THREE.Color('#fffdf7') },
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
      uniform vec3 uHighlightColor;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndv, 2.8);

        vec2 edgeDist = min(vUv, 1.0 - vUv);
        float border = 1.0 - smoothstep(0.0, 0.026, min(edgeDist.x, edgeDist.y));

        float diag = vUv.x * 0.82 + vUv.y * 0.58;
        float streak1 = smoothstep(0.028, 0.0, abs(diag - 0.96)) * smoothstep(0.25, 0.85, vUv.y);
        float streak2 = smoothstep(0.014, 0.0, abs(diag - 0.86)) * smoothstep(0.35, 0.92, vUv.y) * 0.65;
        float streak = (streak1 + streak2) * 0.34;

        vec3 col = mix(uGlassColor, uHighlightColor, clamp(fresnel * 0.8 + streak * 1.35, 0.0, 1.0));
        float alpha = clamp(0.014 + fresnel * 0.16 + border * 0.19 + streak * 0.72, 0.0, 0.42);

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

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: '#c9e8e4',
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const topStripFB = new THREE.BoxGeometry(TANK_W, GLASS_THICK * 0.72, GLASS_THICK);
  const topFront = new THREE.Mesh(topStripFB, rimMat);
  topFront.position.set(0, TANK_H - GLASS_THICK * 0.36, TANK_D * 0.5 - GLASS_THICK * 0.5);
  topFront.userData.skipOutline = true;
  group.add(topFront);

  const topBack = topFront.clone();
  topBack.position.z = -TANK_D * 0.5 + GLASS_THICK * 0.5;
  group.add(topBack);

  const topStripLR = new THREE.BoxGeometry(GLASS_THICK, GLASS_THICK * 0.72, TANK_D - GLASS_THICK * 2);
  const topRight = new THREE.Mesh(topStripLR, rimMat);
  topRight.position.set(TANK_W * 0.5 - GLASS_THICK * 0.5, TANK_H - GLASS_THICK * 0.36, 0);
  topRight.userData.skipOutline = true;
  group.add(topRight);

  const topLeft = topRight.clone();
  topLeft.position.x = -TANK_W * 0.5 + GLASS_THICK * 0.5;
  group.add(topLeft);

  const cornerGeo = new THREE.BoxGeometry(GLASS_THICK * 0.85, TANK_H, GLASS_THICK * 0.85);
  const cornerOffsets = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of cornerOffsets) {
    const corner = new THREE.Mesh(cornerGeo, rimMat);
    corner.position.set(
      sx * (TANK_W * 0.5 - GLASS_THICK * 0.45),
      TANK_H * 0.5,
      sz * (TANK_D * 0.5 - GLASS_THICK * 0.45)
    );
    corner.userData.skipOutline = true;
    group.add(corner);
  }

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
