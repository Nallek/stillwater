import * as THREE from 'three';
import { CURRENT_TANK_TIER, INNER_HALF_D, INNER_HALF_W, TANK_TIERS, sandHeightAt } from './constants';
import { createSandTexture, createStrata, seededRand } from './textures';
import { WaterRig, enhanceUnderwaterMaterial } from './water';

export interface CapsuleCollider {
  a: THREE.Vector3;
  b: THREE.Vector3;
  radius: number;
}

export interface SphereCollider {
  center: THREE.Vector3;
  radius: number;
}

export interface PlacedBoxRecord {
  id: string;
  box: THREE.Box3;
  surfaceOnly: boolean;
}

export interface TankColliders {
  capsules: CapsuleCollider[];
  spheres: SphereCollider[];
  plantCapsules: CapsuleCollider[];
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
  sandMesh: THREE.Mesh;
  shrimpPerches: THREE.Vector3[];
  plantPearlPoints: THREE.Vector3[];
  stonePerches: THREE.Vector3[];
  plantPickables: THREE.Object3D[];
  placedPickables: THREE.Object3D[];
  placedBoxes: PlacedBoxRecord[];
  colliders: TankColliders;
  habitat: TankHabitatSummary;
  rebuildForTier: () => void;
  update: (time: number) => void;
}

/**
 * Clean, empty sunlit aquarium canvas: sculpted undulating pale sandbed with
 * glass-wall substrate cross-section skirts, ready for the player's first living spark
 * and freely placed 3D plants, driftwood, stones, and ornaments!
 */
export function createAquascape(waterRig: WaterRig): AquascapeRig {
  const group = new THREE.Group();
  const colliders: TankColliders = { capsules: [], spheres: [], plantCapsules: [] };

  const sandTex = createSandTexture();

  // 1. Undulating Sunlit Sandbed (enhanced with underwater caustics + used for 3D placement raycasting!)
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    color: '#fff1dc',
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(sandMat, waterRig.causticUniforms, 1.25);

  const sandMesh = new THREE.Mesh(new THREE.BufferGeometry(), sandMat);
  sandMesh.receiveShadow = true;
  group.add(sandMesh);

  // 2. Layered Substrate Cross-Section Skirts against all 4 glass walls
  const skirtMat = new THREE.MeshStandardMaterial({
    map: createStrata(),
    color: '#fbeedc',
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const skirtGroup = new THREE.Group();
  group.add(skirtGroup);

  const habitat: TankHabitatSummary = {
    driftwoodCount: 0,
    mossPatchCount: 0,
    plantClusterCount: 0,
    stoneCount: 0,
    openWaterLiters: 18,
  };

  function buildSandGeometry(): THREE.BufferGeometry {
    const segX = Math.round(INNER_HALF_W * 52);
    const sandGeo = new THREE.PlaneGeometry(INNER_HALF_W * 2, INNER_HALF_D * 2, segX, 60);
    sandGeo.rotateX(-Math.PI * 0.5);
    const sPos = sandGeo.attributes.position;
    sandGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sPos.count * 3), 3));
    const uv = sandGeo.attributes.uv;
    const repX = Math.max(1, INNER_HALF_W / 1.15);
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const z = sPos.getZ(i);
      sPos.setY(i, sandHeightAt(x, z));
      uv.setXY(i, uv.getX(i) * repX, uv.getY(i));
    }
    sandGeo.computeVertexNormals();
    return sandGeo;
  }

  const buildSandSkirt = (side: 'front' | 'back' | 'left' | 'right') => {
    const segs = side === 'front' || side === 'back' ? Math.max(36, Math.round(INNER_HALF_W * 20)) : 32;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const baseY = 0.025;
    const uvSpan = side === 'front' || side === 'back' ? Math.max(2, INNER_HALF_W * 1.8) : 2;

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
      uvs.push(t * uvSpan, 0);
      positions.push(x, topY, z);
      uvs.push(t * uvSpan, 1);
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
    skirtGroup.add(m);
  };

  const placedBoxes: PlacedBoxRecord[] = [];
  // One instanced batch for embedded chips. Reuse it across all tank sizes.
  const chips = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.86 }),
    2100
  );
  chips.userData.skipOutline = true;
  chips.receiveShadow = true;
  group.add(chips);
  const pebble = new THREE.Object3D();
  const pigments = ['#b08768', '#786964', '#dfb585', '#fff2ce', '#907b69', '#d59869'].map(hex => new THREE.Color(hex));
  let lastCount = -1;
  let lastBox: PlacedBoxRecord | undefined;

  function settleBed() {
    lastCount = placedBoxes.length;
    lastBox = placedBoxes[lastCount - 1];
    const { position, color } = sandMesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const edge = Math.min(INNER_HALF_W - Math.abs(x), INNER_HALF_D - Math.abs(z));
      let ao = 1 - 0.42 * Math.exp(-edge * 14);
      for (const { box, surfaceOnly } of placedBoxes) {
        if (surfaceOnly) continue;
        const dx = (2*x - box.min.x - box.max.x) / (box.max.x - box.min.x);
        const dz = (2*z - box.min.z - box.max.z) / (box.max.z - box.min.z);
        const r = dx*dx + dz*dz;
        if (r < 5) ao *= 1 - 0.65 * Math.exp(-1.05 * r);
      }
      const back = THREE.MathUtils.smoothstep(-z, -0.1, INNER_HALF_D);
      color.setXYZ(i, ao * (1 - 0.52 * back), ao * (1 - 0.25 * back), ao);
    }
    color.needsUpdate = true;

    const rand = seededRand(1528);
    let count = 0;
    for (let i = 0; i < 455 * INNER_HALF_W; i++) {
      const x = (rand()*2 - 1) * (INNER_HALF_W - 0.05);
      const z = (rand()*2 - 1) * (INNER_HALF_D - 0.05);
      const r = 0.004 + rand() ** 4 * 0.025;
      pebble.rotation.set(rand(),rand()*6,rand()*0.4);
      pebble.scale.set(r*1.3, r*0.55, r*0.92);
      const pigment = pigments[Math.floor(rand()*pigments.length)];
      if (placedBoxes.some(({box, surfaceOnly}) => !surfaceOnly &&
        x+r*1.3 > box.min.x && x-r*1.3 < box.max.x && z+r*1.3 > box.min.z && z-r*1.3 < box.max.z)) continue;
      pebble.position.set(x, sandHeightAt(x,z), z);
      pebble.updateMatrix();
      chips.setMatrixAt(count, pebble.matrix);
      chips.setColorAt(count++, pigment);
    }
    chips.count = count;
    chips.instanceMatrix.needsUpdate = true;
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
    chips.computeBoundingSphere();
  }

  function rebuildForTier() {
    lastCount = -1;
    sandMesh.geometry.dispose();
    sandMesh.geometry = buildSandGeometry();

    while (skirtGroup.children.length > 0) {
      const ch = skirtGroup.children[0] as THREE.Mesh;
      ch.geometry?.dispose();
      skirtGroup.remove(ch);
    }
    buildSandSkirt('front');
    buildSandSkirt('back');
    buildSandSkirt('left');
    buildSandSkirt('right');
    habitat.openWaterLiters = TANK_TIERS[CURRENT_TANK_TIER].liters;
  }

  rebuildForTier();

  return {
    group,
    sandMesh,
    shrimpPerches: [],
    plantPearlPoints: [],
    stonePerches: [],
    plantPickables: [],
    placedPickables: [],
    placedBoxes,
    colliders,
    habitat,
    rebuildForTier,
    update() {
      if (placedBoxes.length !== lastCount || lastBox !== placedBoxes[lastCount - 1]) settleBed();
    },
  };
}
