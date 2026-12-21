import * as THREE from 'three';
import { CURRENT_TANK_TIER, INNER_HALF_D, INNER_HALF_W, TANK_TIERS, sandHeightAt } from './constants';
import { createSandTexture } from './textures';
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
    color: '#f2e2c2',
    roughness: 0.9,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(sandMat, waterRig.causticUniforms, 1.25);

  const sandMesh = new THREE.Mesh(new THREE.BufferGeometry(), sandMat);
  sandMesh.receiveShadow = true;
  group.add(sandMesh);

  // 2. Layered Substrate Cross-Section Skirts against all 4 glass walls
  const skirtMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    color: '#cfb68b',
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
    const segX = Math.max(40, Math.round(INNER_HALF_W * 24));
    const sandGeo = new THREE.PlaneGeometry(INNER_HALF_W * 2, INNER_HALF_D * 2, segX, 40);
    sandGeo.rotateX(-Math.PI * 0.5);
    const sPos = sandGeo.attributes.position;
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
      uvs.push(t * uvSpan, 0.5);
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

  function rebuildForTier() {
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
    placedBoxes: [],
    colliders,
    habitat,
    rebuildForTier,
    update() {
      // Static sculpted sandbed — all living flora & decor animate in decorRig!
    },
  };
}
