import { activeHabitat } from '../game/habitats';
import * as THREE from 'three';
import { CURRENT_TANK_TIER, INNER_HALF_D, INNER_HALF_W, tankSpec, channelDistance, sandHeightAt } from './constants';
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
  // The rotated mesh bounds and the larger clearance box for neighbouring pieces.
  bounds: THREE.Box3;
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
  setGround: (color?: string) => void;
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
    color: '#fff5e2',
    bumpMap: sandTex,
    bumpScale: .005,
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
    const repX = INNER_HALF_W * 1.53;
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const z = sPos.getZ(i);
      sPos.setY(i, sandHeightAt(x, z));
      uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * INNER_HALF_D * 1.53);
    }
    sandGeo.computeVertexNormals();
    return sandGeo;
  }

  const buildSandSkirt = (side: 'front' | 'back' | 'left' | 'right') => {
    const segs = side === 'front' || side === 'back' ? Math.round(INNER_HALF_W * 52) : 60;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const baseY = .018;
    const uvSpan = side === 'front' || side === 'back' ? Math.max(2, Math.round(INNER_HALF_W * 1.78)) : 2;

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
    new THREE.MeshStandardMaterial({ roughness: .76, vertexColors: true }),
    5600
  );
  // Slightly rounded chips, with contact shade baked into the lower facets.
  const unit = chips.geometry.attributes.position;
  const normals = chips.geometry.attributes.normal;
  const shade = new THREE.Float32BufferAttribute(new Float32Array(unit.count * 3), 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < unit.count; i++) {
    v.fromBufferAttribute(unit, i);
    const soil = .32 + .75 * THREE.MathUtils.smoothstep(v.y, -.24, .65);
    shade.setXYZ(i, soil, soil, soil);
    v.multiplyScalar(.68).addScaledVector(new THREE.Vector3().fromBufferAttribute(normals, i), .32).normalize();
    normals.setXYZ(i, v.x, v.y, v.z);
  }
  chips.geometry.setAttribute('color', shade);
  chips.userData.skipOutline = true;
  chips.receiveShadow = true;
  group.add(chips);
  const pebble = new THREE.Object3D();
  const pigments = ['#bd8a5e', '#6e5a52', '#d99d5b', '#fff1cb', '#968173', '#a06b51', '#526563', '#cdb195', '#423b40', '#917064', '#eac488'].map(hex => new THREE.Color(hex));
  const shellChips = ['#ffeaca', '#fffadf', '#e6bfa9', '#e3ced2', '#c8b395', '#fff6d9', '#eead85', '#afa7b9', '#7a6b81'].map(hex => new THREE.Color(hex));
  let lastCount = -1;
  let lastBox: PlacedBoxRecord | undefined;

  function settleBed() {
    lastCount = placedBoxes.length;
    const palette = activeHabitat?.sea ? shellChips : pigments;
    lastBox = placedBoxes[lastCount - 1];
    const { position, color } = sandMesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const edge = Math.min(INNER_HALF_W - Math.abs(x), INNER_HALF_D - Math.abs(z));
      let ao = 1 - .54 * Math.exp(-edge * 11.8);
      for (const { box, surfaceOnly } of placedBoxes) {
        if (surfaceOnly) continue;
        const dx = (2*x - box.min.x - box.max.x) / (box.max.x - box.min.x);
        const dz = (2*z - box.min.z - box.max.z) / (box.max.z - box.min.z);
        const r = dx*dx + dz*dz;
        if (r < 5) ao *= 1 - 0.65 * Math.exp(-1.05 * r);
      }
      const back = THREE.MathUtils.smoothstep(-z, -0.1, INNER_HALF_D);
      const ridges = Math.sin(x * 9.5 + z * 4.7) * Math.cos(z * 11.2 - x * 3.4);
      const bank = THREE.MathUtils.smoothstep(channelDistance(x, z) + ridges * .21, .58, 1.52);
      ao *= 1 - .29 * bank + .08 * ridges - .16 * back;
      if (activeHabitat?.sea) {
        const wave = .5+.5*Math.cos(z*25+2*Math.sin(3*x+z)+Math.cos(x*5));
        ao *= 1.18 + .19*wave*wave;
        color.setXYZ(i, ao*(.97-.53*back), ao*(1.03-.38*back), ao*(1.02-.1*back));
      } else color.setXYZ(i, ao * (1.08 - .50 * back), ao * (1.02 - .13 * bank - .22 * back), ao * (1.02 - .21 * bank + .05 * back));
    }
    color.needsUpdate = true;

    const rand = seededRand(1528);
    let count = 0;
    const density = Math.min(chips.instanceMatrix.count, Math.floor(1230 * INNER_HALF_W));
    let clusterX = 0, clusterZ = 0;
    for (let i = 0; i < density; i++) {
      if (i % 15 === 0) {
        clusterX = (rand() * 2 - 1) * INNER_HALF_W;
        clusterZ = (rand() * 2 - 1) * INNER_HALF_D;
      }
      const a = rand() * Math.PI * 2, spread = .023 + .19 * rand() ** 2;
      const cluster = i % 15 < 10;
      const x = cluster ? clusterX + Math.sin(a) * spread : (rand() * 2 - 1) * INNER_HALF_W;
      const z = cluster ? clusterZ + Math.cos(a) * spread * .66 : (rand() * 2 - 1) * INNER_HALF_D;
      const bank = THREE.MathUtils.smoothstep(channelDistance(x, z), .38, 1.24);
      const r = (.005 + rand() ** 3 * (cluster ? .043 : .026)) * (.38 + .66 * bank);
      const w = r * (1.08 + .49 * rand());
      pebble.rotation.set(rand() * .42 - .21, rand() * 6, rand() * .41 - .2, 'YXZ');
      pebble.scale.set(w, r * (.29 + .34 * rand()), r * .88);
      const pigment = palette[Math.floor(rand() * palette.length)];
      if (Math.abs(x) + w > INNER_HALF_W || Math.abs(z) + w > INNER_HALF_D) continue;
      // Do not consume more random values after culling. Adding a plant
      // must not shuffle the unoccupied portions of the bed.
      if (placedBoxes.some(({ box, surfaceOnly }) => !surfaceOnly &&
        x + w > box.min.x && x - w < box.max.x && z + w > box.min.z && z - w < box.max.z)) continue;
      pebble.position.set(x, sandHeightAt(x, z) + r * .036, z);
      pebble.updateMatrix();
      chips.setMatrixAt(count, pebble.matrix);
      chips.setColorAt(count++, pigment);
    }
    chips.count = count;
    chips.instanceMatrix.needsUpdate = true;
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
    chips.computeBoundingSphere();
  }

  function setGround(color?:string) {
    const tint=color || activeHabitat?.sand;
    sandMat.color.set(tint ?? '#fff5e2');
    skirtMat.color.set(tint ?? '#fbeedc');
    chips.material.color.set(tint ?? '#ffffff').lerp(new THREE.Color('#ffffff'),.36);
  }
  function rebuildForTier() {
    lastCount = -1;
    setGround();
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
    habitat.openWaterLiters = tankSpec(CURRENT_TANK_TIER).liters;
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
    setGround,
    rebuildForTier,
    update() {
      if (placedBoxes.length !== lastCount || lastBox !== placedBoxes[lastCount - 1]) settleBed();
    },
  };
}
