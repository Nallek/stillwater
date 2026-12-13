import * as THREE from 'three';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';
import {
  createDriftwoodTexture,
  createMossTexture,
  createSandTexture,
  createStoneTexture,
} from './textures';
import { WaterRig, enhanceUnderwaterMaterial, waterWaveOffset } from './water';

export interface CapsuleCollider {
  a: THREE.Vector3;
  b: THREE.Vector3;
  radius: number;
}

export interface SphereCollider {
  center: THREE.Vector3;
  radius: number;
}

export interface TankColliders {
  capsules: CapsuleCollider[];
  spheres: SphereCollider[];
}

export interface TankHabitatSummary {
  driftwoodCount: number;
  mossPatchCount: number;
  plantClusterCount: number;
  stoneCount: number;
  openWaterLiters: number;
}

export interface AquascapeRig {
  group: THREE.Group;
  shrimpPerches: THREE.Vector3[];
  plantPearlPoints: THREE.Vector3[];
  stonePerches: THREE.Vector3[];
  colliders: TankColliders;
  habitat: TankHabitatSummary;
  update: (time: number) => void;
}

interface SwayItem {
  obj: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  ampX: number;
  ampZ: number;
  speed: number;
  phase: number;
}

/**
 * Samples a curved driftwood branch into accurate 3D capsule segments for solid collisions.
 */
function addCurveCapsules(
  target: CapsuleCollider[],
  curve: THREE.CatmullRomCurve3,
  steps: number,
  radiusStart: number,
  radiusEnd: number,
  extraPadding = 0.015
): void {
  let prev = curve.getPointAt(0);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const next = curve.getPointAt(t);
    const tMid = (i - 0.5) / steps;
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(tMid, 0.85)) + extraPadding;
    target.push({ a: prev.clone(), b: next.clone(), radius: r });
    prev = next;
  }
}

/**
 * Smooth tapered organic branch tube along a 3D Catmull-Rom curve.
 */
function createTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  radialSegments: number,
  radiusStart: number,
  radiusEnd: number,
  ridgeAmp = 0.07
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const ridge =
        1.0 +
        Math.sin(theta * 3.0 + t * 5.0) * ridgeAmp +
        Math.cos(theta * 5.0 - t * 8.0) * (ridgeAmp * 0.4);
      const r = Math.max(0.012, baseR * ridge);

      const sin = Math.sin(theta);
      const cos = Math.cos(theta);
      positions.push(
        p.x + r * (cos * N.x + sin * B.x),
        p.y + r * (cos * N.y + sin * B.y),
        p.z + r * (cos * N.z + sin * B.z)
      );
      uvs.push(u, t * 2.5);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth sculpted river stone (high smoothness so ink outlines hug the silhouette cleanly).
 */
function createRiverStoneGeometry(rx: number, ry: number, rz: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const n =
      Math.sin(x * 2.1 + seed) * 0.08 +
      Math.cos(y * 2.6 - seed * 1.3) * 0.06 +
      Math.sin(z * 2.2 + seed * 1.9) * 0.07;

    const scale = 1.0 + n;
    x *= rx * scale;
    y *= ry * scale;
    z *= rz * scale;

    if (y < -ry * 0.35) {
      y = -ry * 0.35 + (y + ry * 0.35) * 0.32;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Graceful botanical ribbon blade with a smooth tapered leaf tip (non-degenerate, zero NaN normals!).
 */
function createRibbonBladeGeometry(height: number, width: number, curveAmount: number): THREE.BufferGeometry {
  const segsY = 14;
  const geo = new THREE.PlaneGeometry(width, height, 2, segsY);
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / height, 0, 1);

    // Smooth botanical blade profile: sturdy base -> full middle -> delicate pointed tip (never zero-width!)
    const baseExpand = THREE.MathUtils.smoothstep(t, 0.0, 0.14) * 0.45 + 0.55;
    const tipTaper = Math.pow(1.0 - t, 0.58);
    const widthFactor = Math.max(0.08, baseExpand * tipTaper * 1.15);
    const nx = x * widthFactor;

    const archZ = Math.pow(t, 1.75) * curveAmount;
    const twist = Math.sin(t * Math.PI * 1.2) * width * 0.18;

    pos.setXYZ(i, nx + twist, y, archZ);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createAquascape(waterRig: WaterRig): AquascapeRig {
  const group = new THREE.Group();
  const swayItems: SwayItem[] = [];
  const colliders: TankColliders = { capsules: [], spheres: [] };

  const sandTex = createSandTexture();
  const woodTex = createDriftwoodTexture();
  const stoneTex = createStoneTexture();
  const mossTex = createMossTexture();

  // ---------------------------------------------------------------------------
  // 1. Undulating Sandbed + Side Glass Strata Skirt
  // ---------------------------------------------------------------------------
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    color: '#f2e2c2',
    roughness: 0.9,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(sandMat, waterRig.causticUniforms, 1.25);

  const sandGeo = new THREE.PlaneGeometry(INNER_HALF_W * 2, INNER_HALF_D * 2, 44, 44);
  sandGeo.rotateX(-Math.PI * 0.5);
  const sPos = sandGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const z = sPos.getZ(i);
    sPos.setY(i, sandHeightAt(x, z));
  }
  sandGeo.computeVertexNormals();
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.receiveShadow = true;
  group.add(sandMesh);

  const skirtMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    color: '#cfb68b',
    roughness: 0.94,
    side: THREE.DoubleSide,
  });

  const buildSandSkirt = (side: 'front' | 'back' | 'left' | 'right') => {
    const segs = 36;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const baseY = 0.025;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const u = THREE.MathUtils.lerp(-1, 1, t);
      let x = 0;
      let z = 0;
      if (side === 'front') {
        x = u * INNER_HALF_W;
        z = INNER_HALF_D;
      } else if (side === 'back') {
        x = -u * INNER_HALF_W;
        z = -INNER_HALF_D;
      } else if (side === 'right') {
        x = INNER_HALF_W;
        z = -u * INNER_HALF_D;
      } else {
        x = -INNER_HALF_W;
        z = u * INNER_HALF_D;
      }
      const topY = sandHeightAt(x, z);
      positions.push(x, baseY, z);
      uvs.push(t * 2, 0);
      positions.push(x, topY, z);
      uvs.push(t * 2, 0.5);
    }

    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, skirtMat);
    m.receiveShadow = true;
    group.add(m);
  };

  buildSandSkirt('front');
  buildSandSkirt('back');
  buildSandSkirt('left');
  buildSandSkirt('right');

  // ---------------------------------------------------------------------------
  // 2. Smooth River Stones (with solid sphere colliders!)
  // ---------------------------------------------------------------------------
  const stonePerches: THREE.Vector3[] = [];
  const stoneSpecs = [
    { x: -0.68, z: 0.42, rx: 0.24, ry: 0.16, rz: 0.2, rot: 0.4, tint: '#a69f90', seed: 1.1 },
    { x: -0.38, z: 0.62, rx: 0.17, ry: 0.12, rz: 0.15, rot: -0.6, tint: '#948e82', seed: 2.3 },
    { x: 0.34, z: 0.48, rx: 0.23, ry: 0.15, rz: 0.19, rot: 1.1, tint: '#ada493', seed: 3.7 },
    { x: 0.68, z: 0.28, rx: 0.26, ry: 0.18, rz: 0.22, rot: -0.25, tint: '#969086', seed: 4.5 },
    { x: 0.52, z: -0.35, rx: 0.22, ry: 0.16, rz: 0.18, rot: 0.85, tint: '#a29b8e', seed: 5.9 },
    { x: -0.78, z: -0.22, rx: 0.21, ry: 0.15, rz: 0.18, rot: -1.2, tint: '#918c81', seed: 6.4 },
    { x: -0.1, z: 0.68, rx: 0.1, ry: 0.065, rz: 0.085, rot: 0.2, tint: '#b5ab99', seed: 7.2 },
    { x: 0.15, z: 0.72, rx: 0.08, ry: 0.055, rz: 0.07, rot: 1.4, tint: '#a29a8a', seed: 8.6 },
    { x: -0.82, z: 0.72, rx: 0.11, ry: 0.075, rz: 0.095, rot: -0.7, tint: '#aaa190', seed: 9.1 },
  ];

  for (const s of stoneSpecs) {
    const mat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: s.tint,
      roughness: 0.76,
      metalness: 0.02,
    });
    enhanceUnderwaterMaterial(mat, waterRig.causticUniforms, 0.9);
    const geo = createRiverStoneGeometry(s.rx, s.ry, s.rz, s.seed);
    const mesh = new THREE.Mesh(geo, mat);
    const sy = sandHeightAt(s.x, s.z);
    const cy = sy + s.ry * 0.28;
    mesh.position.set(s.x, cy, s.z);
    mesh.rotation.y = s.rot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    colliders.spheres.push({
      center: new THREE.Vector3(s.x, cy, s.z),
      radius: Math.max(s.rx, s.ry, s.rz) * 0.95,
    });

    if (s.rx >= 0.2) {
      stonePerches.push(new THREE.Vector3(s.x, cy + s.ry * 0.92, s.z));
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Sculptural Warm Chestnut Driftwood Arch + Plush Velvety Moss Carpet
  // ---------------------------------------------------------------------------
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#ab7446', // Warm sunlit chestnut so wood stays rich and inviting!
    roughness: 0.82,
    metalness: 0.02,
  });
  enhanceUnderwaterMaterial(woodMat, waterRig.causticUniforms, 0.75);

  const mainTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, sandHeightAt(-0.74, 0.18) - 0.05, 0.18),
    new THREE.Vector3(-0.48, 0.62, 0.04),
    new THREE.Vector3(-0.12, 0.82, -0.08),
    new THREE.Vector3(0.32, 0.76, -0.02),
    new THREE.Vector3(0.68, 0.56, 0.16),
    new THREE.Vector3(0.84, sandHeightAt(0.84, 0.36) - 0.02, 0.36),
  ]);
  const mainTrunk = new THREE.Mesh(
    createTaperedBranchGeometry(mainTrunkCurve, 36, 16, 0.155, 0.055, 0.08),
    woodMat
  );
  mainTrunk.castShadow = true;
  mainTrunk.receiveShadow = true;
  group.add(mainTrunk);
  addCurveCapsules(colliders.capsules, mainTrunkCurve, 8, 0.16, 0.06, 0.03);

  const spireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 0.64, 0.01),
    new THREE.Vector3(-0.56, 0.98, -0.14),
    new THREE.Vector3(-0.62, 1.32, -0.22),
    new THREE.Vector3(-0.54, 1.56, -0.24),
  ]);
  const spire = new THREE.Mesh(
    createTaperedBranchGeometry(spireCurve, 24, 14, 0.125, 0.04, 0.09),
    woodMat
  );
  spire.castShadow = true;
  spire.receiveShadow = true;
  group.add(spire);
  addCurveCapsules(colliders.capsules, spireCurve, 6, 0.13, 0.045, 0.03);

  const twigCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.78, -0.04),
    new THREE.Vector3(0.48, 0.96, -0.18),
    new THREE.Vector3(0.72, 1.06, -0.26),
  ]);
  const twig = new THREE.Mesh(
    createTaperedBranchGeometry(twigCurve, 18, 12, 0.068, 0.02, 0.07),
    woodMat
  );
  twig.castShadow = true;
  group.add(twig);
  addCurveCapsules(colliders.capsules, twigCurve, 4, 0.072, 0.025, 0.02);

  // Graceful sweeping curved root hugging the left-center stone (replaces awkward vertical post!)
  const rootCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.69, -0.02),
    new THREE.Vector3(-0.44, 0.56, 0.18),
    new THREE.Vector3(-0.52, 0.41, 0.34),
    new THREE.Vector3(-0.48, sandHeightAt(-0.48, 0.48) - 0.03, 0.48),
  ]);
  const root1 = new THREE.Mesh(
    createTaperedBranchGeometry(rootCurve1, 16, 10, 0.072, 0.024, 0.07),
    woodMat
  );
  root1.castShadow = true;
  group.add(root1);
  addCurveCapsules(colliders.capsules, rootCurve1, 4, 0.075, 0.03, 0.02);

  // Back stabilizing sweeping root
  const rootCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.8, -0.07),
    new THREE.Vector3(0.08, 0.62, -0.32),
    new THREE.Vector3(0.02, sandHeightAt(0.02, -0.56) - 0.03, -0.56),
  ]);
  const root2 = new THREE.Mesh(
    createTaperedBranchGeometry(rootCurve2, 16, 10, 0.074, 0.028, 0.07),
    woodMat
  );
  root2.castShadow = true;
  group.add(root2);
  addCurveCapsules(colliders.capsules, rootCurve2, 4, 0.076, 0.032, 0.02);

  // Plush Velvety Moss Carpet nestled smoothly into the sunlit wood ridges
  const mossMat = new THREE.MeshStandardMaterial({
    map: mossTex,
    color: '#7eb546',
    roughness: 0.9,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(mossMat, waterRig.causticUniforms, 0.85);

  const shrimpPerches: THREE.Vector3[] = [];
  const plantPearlPoints: THREE.Vector3[] = [];

  const mossPatches: Array<{ curve: THREE.CatmullRomCurve3; t: number; scale: number; yOff: number }> = [
    { curve: mainTrunkCurve, t: 0.24, scale: 0.105, yOff: 0.075 },
    { curve: mainTrunkCurve, t: 0.34, scale: 0.115, yOff: 0.082 },
    { curve: mainTrunkCurve, t: 0.45, scale: 0.12, yOff: 0.084 },
    { curve: mainTrunkCurve, t: 0.56, scale: 0.11, yOff: 0.078 },
    { curve: mainTrunkCurve, t: 0.67, scale: 0.095, yOff: 0.068 },
    { curve: mainTrunkCurve, t: 0.77, scale: 0.082, yOff: 0.058 },
    { curve: spireCurve, t: 0.38, scale: 0.088, yOff: 0.052 },
    { curve: spireCurve, t: 0.58, scale: 0.074, yOff: 0.044 },
    { curve: twigCurve, t: 0.45, scale: 0.064, yOff: 0.038 },
  ];

  mossPatches.forEach((mp, idx) => {
    const pt = mp.curve.getPointAt(mp.t);
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + idx * 1.1;
      const puffGeo = new THREE.IcosahedronGeometry(mp.scale * (0.72 + (k % 2) * 0.16), 3);
      const pAttr = puffGeo.attributes.position;
      for (let v = 0; v < pAttr.count; v++) {
        const vx = pAttr.getX(v);
        const vy = pAttr.getY(v);
        const vz = pAttr.getZ(v);
        const bump = 1.0 + Math.sin(vx * 22 + idx) * 0.09 + Math.cos(vz * 22 - k) * 0.09;
        pAttr.setXYZ(v, vx * bump * 1.28, vy * bump * 0.48, vz * bump * 1.15);
      }
      puffGeo.computeVertexNormals();
      const puff = new THREE.Mesh(puffGeo, mossMat);
      puff.position.set(
        pt.x + Math.cos(ang) * mp.scale * 0.34,
        pt.y + mp.yOff + (k === 0 ? 0.008 : -0.005),
        pt.z + Math.sin(ang) * mp.scale * 0.32
      );
      puff.castShadow = true;
      puff.receiveShadow = true;
      group.add(puff);
    }

    shrimpPerches.push(new THREE.Vector3(pt.x, pt.y + mp.yOff + mp.scale * 0.44, pt.z));
    if (idx % 2 === 0) {
      plantPearlPoints.push(new THREE.Vector3(pt.x, pt.y + mp.yOff + mp.scale * 0.5, pt.z));
    }
  });

  // ---------------------------------------------------------------------------
  // 4. Swaying Aquatic Flora (Animated via real 3D mesh transforms — ZERO outline ghosting!)
  // ---------------------------------------------------------------------------
  const vallisMat = new THREE.MeshStandardMaterial({
    color: '#63a64e',
    roughness: 0.56,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(vallisMat, waterRig.causticUniforms, 0.55);

  const vallisClusters = [
    { x: -0.92, z: 0.18, count: 7, minH: 1.0, maxH: 1.56 },
    { x: -0.78, z: -0.72, count: 6, minH: 1.15, maxH: 1.62 },
    { x: 0.86, z: -0.68, count: 6, minH: 0.95, maxH: 1.48 },
    { x: 0.94, z: 0.05, count: 5, minH: 0.72, maxH: 1.18 },
  ];

  vallisClusters.forEach((cluster, ci) => {
    for (let i = 0; i < cluster.count; i++) {
      const ang = (i / cluster.count) * Math.PI * 2 + ci;
      const ox = cluster.x + Math.cos(ang) * 0.11;
      const oz = cluster.z + Math.sin(ang) * 0.11;
      const h = THREE.MathUtils.lerp(cluster.minH, cluster.maxH, ((i * 37 + ci * 13) % 10) / 10);
      const w = 0.08 + (i % 3) * 0.016;
      const bladeGeo = createRibbonBladeGeometry(h, w, 0.16 + (i % 3) * 0.05);
      const blade = new THREE.Mesh(bladeGeo, vallisMat);
      const sy = sandHeightAt(ox, oz) - 0.02;
      blade.position.set(ox, sy, oz);
      blade.rotation.y = ang + 0.5;
      blade.castShadow = true;
      group.add(blade);

      swayItems.push({
        obj: blade,
        baseRotX: 0,
        baseRotZ: 0,
        ampX: 0.045,
        ampZ: 0.055,
        speed: 1.05 + (i % 3) * 0.18,
        phase: ox * 2.5 + oz * 3.1 + i * 0.7,
      });

      if (i === 0 || i === 3) {
        plantPearlPoints.push(new THREE.Vector3(ox, Math.min(WATER_Y - 0.18, sy + h * 0.8), oz));
      }
    }
  });

  // Java Fern / Pinnate Fronds
  const fernMat = new THREE.MeshStandardMaterial({
    color: '#539448',
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(fernMat, waterRig.causticUniforms, 0.5);

  const fernSpots = [
    { x: -0.58, z: -0.34, rot: 0.4, scale: 1.05 },
    { x: 0.12, z: -0.68, rot: -0.25, scale: 1.15 },
    { x: 0.62, z: -0.32, rot: -0.85, scale: 0.92 },
    { x: -0.84, z: 0.56, rot: 0.95, scale: 0.72 },
  ];

  for (const fs of fernSpots) {
    const fernGroup = new THREE.Group();
    const sy = sandHeightAt(fs.x, fs.z) - 0.02;
    fernGroup.position.set(fs.x, sy, fs.z);
    fernGroup.rotation.y = fs.rot;

    for (let f = 0; f < 5; f++) {
      const frondPivot = new THREE.Group();
      const fAng = (f - 2) * 0.45;
      const baseZ = (f - 2) * 0.12;
      frondPivot.rotation.y = fAng;
      frondPivot.rotation.z = baseZ;

      const frondH = (0.72 + (f % 3) * 0.18) * fs.scale;
      const stem = new THREE.Mesh(createRibbonBladeGeometry(frondH, 0.024, 0.14), fernMat);
      frondPivot.add(stem);

      for (let pair = 1; pair <= 5; pair++) {
        const pt = pair / 6;
        const leafLen = (0.19 - Math.abs(pt - 0.45) * 0.13) * fs.scale;
        for (const side of [-1, 1]) {
          const leaflet = new THREE.Mesh(createRibbonBladeGeometry(leafLen, 0.054, 0.03), fernMat);
          leaflet.position.set(0, frondH * pt, Math.pow(pt, 1.75) * 0.14);
          leaflet.rotation.y = side * 0.22;
          leaflet.rotation.z = side * 0.92;
          frondPivot.add(leaflet);
        }
      }

      fernGroup.add(frondPivot);
      swayItems.push({
        obj: frondPivot,
        baseRotX: 0,
        baseRotZ: baseZ,
        ampX: 0.04,
        ampZ: 0.042,
        speed: 0.95 + f * 0.12,
        phase: fs.x * 3.0 + f * 1.1,
      });
    }
    group.add(fernGroup);
    plantPearlPoints.push(new THREE.Vector3(fs.x, sy + 0.68 * fs.scale, fs.z));
  }

  // Cozy broad-leaf Anubias tufts
  const anubiasMat = new THREE.MeshStandardMaterial({
    color: '#468247',
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(anubiasMat, waterRig.causticUniforms, 0.55);

  const anubiasSpots = [
    { x: -0.45, z: 0.42 },
    { x: 0.25, z: 0.28 },
    { x: 0.72, z: 0.46 },
  ];
  for (const as of anubiasSpots) {
    const sy = sandHeightAt(as.x, as.z) - 0.01;
    const tuftGroup = new THREE.Group();
    tuftGroup.position.set(as.x, sy, as.z);
    for (let l = 0; l < 6; l++) {
      const ang = (l / 6) * Math.PI * 2 + 0.4;
      const leafGeo = new THREE.SphereGeometry(0.105, 10, 8);
      leafGeo.scale(0.85, 1.25, 0.15);
      leafGeo.translate(0, 0.15, 0);
      const leaf = new THREE.Mesh(leafGeo, anubiasMat);
      leaf.rotation.set(Math.sin(ang) * 0.56, ang, Math.cos(ang) * 0.56);
      leaf.castShadow = true;
      tuftGroup.add(leaf);
    }
    group.add(tuftGroup);
    swayItems.push({
      obj: tuftGroup,
      baseRotX: 0,
      baseRotZ: 0,
      ampX: 0.025,
      ampZ: 0.025,
      speed: 0.85,
      phase: as.x * 4.0 + as.z,
    });
  }

  // Floating Frogbit Pads
  const floatingPads: Array<{ group: THREE.Group; bx: number; bz: number; phase: number }> = [];
  const padMat = new THREE.MeshStandardMaterial({
    color: '#6da84e',
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const rootHairMat = new THREE.MeshBasicMaterial({
    color: '#d8ceb0',
    transparent: true,
    opacity: 0.55,
  });

  const padCoords = [
    { x: -0.78, z: -0.68, s: 1.05 },
    { x: -0.58, z: -0.82, s: 0.78 },
    { x: -0.88, z: -0.46, s: 0.68 },
    { x: 0.76, z: -0.78, s: 0.95 },
    { x: 0.58, z: -0.88, s: 0.65 },
    { x: -0.42, z: -0.64, s: 0.56 },
  ];

  padCoords.forEach((pc, i) => {
    const pg = new THREE.Group();
    const padGeo = new THREE.CircleGeometry(0.115 * pc.s, 16, 0.25, Math.PI * 1.84);
    padGeo.rotateX(-Math.PI * 0.5);
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.y = i * 1.4;
    pg.add(pad);

    for (let r = 0; r < 3; r++) {
      const len = (0.18 + r * 0.09) * pc.s;
      const rootLine = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.001, len, 4), rootHairMat);
      rootLine.position.set((r - 1) * 0.025, -len * 0.5, (r % 2 - 0.5) * 0.02);
      rootLine.rotation.z = (r - 1) * 0.14;
      rootLine.userData.skipOutline = true;
      pg.add(rootLine);
    }

    pg.position.set(pc.x, WATER_Y + 0.006, pc.z);
    group.add(pg);
    floatingPads.push({ group: pg, bx: pc.x, bz: pc.z, phase: i * 1.7 });
  });

  return {
    group,
    shrimpPerches,
    plantPearlPoints,
    stonePerches,
    colliders,
    habitat: {
      driftwoodCount: 1,
      mossPatchCount: mossPatches.length,
      plantClusterCount: vallisClusters.length + fernSpots.length + anubiasSpots.length,
      stoneCount: stoneSpecs.length,
      openWaterLiters: 18,
    },
    update(time: number) {
      for (const sw of swayItems) {
        sw.obj.rotation.x = sw.baseRotX + Math.sin(time * sw.speed + sw.phase) * sw.ampX;
        sw.obj.rotation.z = sw.baseRotZ + Math.cos(time * sw.speed * 0.85 + sw.phase) * sw.ampZ;
      }
      for (const fp of floatingPads) {
        const driftX = fp.bx + Math.sin(time * 0.32 + fp.phase) * 0.045;
        const driftZ = fp.bz + Math.cos(time * 0.28 + fp.phase * 1.3) * 0.045;
        const wy = WATER_Y + waterWaveOffset(driftX, driftZ, time) + 0.007;
        fp.group.position.set(driftX, wy, driftZ);
        fp.group.rotation.y = fp.phase + Math.sin(time * 0.4 + fp.phase) * 0.18;
        fp.group.rotation.z = Math.sin(time * 1.3 + fp.phase) * 0.05;
      }
    },
  };
}
