import * as THREE from 'three';
import { INNER_HALF_D, INNER_HALF_W, sandHeightAt } from './constants';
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

  // 2. Layered Substrate Cross-Section Skirts against all 4 glass walls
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
    habitat: {
      driftwoodCount: 0,
      mossPatchCount: 0,
      plantClusterCount: 0,
      stoneCount: 0,
      openWaterLiters: 18,
    },
    update() {
      // Static sculpted sandbed — all living flora & decor animate in decorRig!
    },
  };
}
