import * as THREE from 'three';
import { DecorItemId, PlantItemId } from '../game/catalog';
import { AquascapeRig } from './aquascape';
import { WATER_Y, sandHeightAt } from './constants';
import { createMossTexture, createStoneTexture } from './textures';
import { WaterRig, enhanceUnderwaterMaterial, waterWaveOffset } from './water';

export interface DecorRig {
  group: THREE.Group;
  placePlant: (id: PlantItemId, index: number) => THREE.Vector3 | null;
  placeDecor: (id: DecorItemId, index: number) => THREE.Vector3 | null;
  update: (time: number) => void;
}

interface DynamicSway {
  obj: THREE.Object3D;
  baseX: number;
  baseZ: number;
  amp: number;
  speed: number;
  phase: number;
}

interface DynamicFloat {
  obj: THREE.Object3D;
  bx: number;
  bz: number;
  phase: number;
}

interface PopInAnim {
  obj: THREE.Object3D;
  targetScale: number;
  progress: number;
}

function createPointedLeafGeo(height: number, width: number, curve: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 2, 10);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / height, 0, 1);
    const wFac = Math.max(0.09, (0.55 + THREE.MathUtils.smoothstep(t, 0, 0.18) * 0.45) * Math.pow(1 - t, 0.58) * 1.12);
    pos.setXYZ(i, x * wFac, y, Math.pow(t, 1.7) * curve);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Manages dynamically placed plants & charming decorations inside the 3D tank!
 * Every placed decoration registers its solid collider into aquascape.colliders
 * and pops in with a cozy spring scale animation.
 */
export function createDecorSystem(aquascape: AquascapeRig, waterRig: WaterRig): DecorRig {
  const group = new THREE.Group();
  const sways: DynamicSway[] = [];
  const floats: DynamicFloat[] = [];
  const popIns: PopInAnim[] = [];

  const mossTex = createMossTexture();
  const stoneTex = createStoneTexture();

  const mossMat = new THREE.MeshStandardMaterial({ map: mossTex, color: '#82ba49', roughness: 0.9 });
  enhanceUnderwaterMaterial(mossMat, waterRig.causticUniforms, 0.85);

  const vallisMat = new THREE.MeshStandardMaterial({ color: '#68ad52', roughness: 0.55, side: THREE.DoubleSide });
  enhanceUnderwaterMaterial(vallisMat, waterRig.causticUniforms, 0.55);

  const fernMat = new THREE.MeshStandardMaterial({ color: '#4d8e46', roughness: 0.6, side: THREE.DoubleSide });
  enhanceUnderwaterMaterial(fernMat, waterRig.causticUniforms, 0.5);

  const ludwigiaMat = new THREE.MeshStandardMaterial({ color: '#c4584c', roughness: 0.52, side: THREE.DoubleSide });
  enhanceUnderwaterMaterial(ludwigiaMat, waterRig.causticUniforms, 0.65);

  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#c8724b', roughness: 0.78, side: THREE.DoubleSide });
  enhanceUnderwaterMaterial(terracottaMat, waterRig.causticUniforms, 0.8);

  const lavaMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#5b4b48', roughness: 0.92 });
  enhanceUnderwaterMaterial(lavaMat, waterRig.causticUniforms, 0.7);

  const leafBotanicalMat = new THREE.MeshStandardMaterial({ color: '#9c6233', roughness: 0.82, side: THREE.DoubleSide });
  enhanceUnderwaterMaterial(leafBotanicalMat, waterRig.causticUniforms, 0.85);

  const quartzMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#dfd6c5', roughness: 0.62 });
  enhanceUnderwaterMaterial(quartzMat, waterRig.causticUniforms, 1.0);

  // Curated natural placement slots so every addition composes like a master aquascape!
  const PLANT_SLOTS: Record<PlantItemId, Array<[number, number]>> = {
    mossCushion: [
      [-0.28, 0.04],
      [0.14, -0.02],
      [0.48, 0.08],
      [-0.56, -0.14],
    ],
    vallisneria: [
      [-0.42, -0.86],
      [0.36, -0.84],
      [0.92, -0.35],
      [-0.92, -0.38],
    ],
    javaFern: [
      [-0.18, -0.72],
      [0.54, -0.58],
      [-0.74, 0.02],
      [0.74, -0.02],
    ],
    ludwigia: [
      [-0.64, -0.62],
      [0.64, -0.66],
      [-0.22, -0.82],
      [0.26, -0.78],
    ],
    frogbit: [
      [-0.24, -0.42],
      [0.32, -0.45],
      [0.02, -0.68],
    ],
  };

  const DECOR_SLOTS: Record<DecorItemId, Array<[number, number, number]>> = {
    // [x, z, rotY]
    terracottaHide: [
      [0.52, 0.66, -0.55],
      [-0.56, 0.74, 0.65],
    ],
    lavaRock: [
      [-0.82, -0.52, 0.4],
      [0.82, -0.42, -0.7],
      [0.08, -0.46, 1.2],
    ],
    almondLeaf: [
      [-0.08, 0.56, 0.35],
      [0.42, 0.14, -0.8],
      [-0.36, 0.24, 1.15],
    ],
    amphora: [[0.14, 0.54, -0.45]],
    quartzPebbles: [
      [0.02, 0.84, 0.2],
      [-0.62, 0.82, -0.5],
      [0.78, 0.64, 0.9],
    ],
  };

  function registerPopIn(obj: THREE.Object3D, targetScale = 1.0) {
    obj.scale.setScalar(0.01);
    popIns.push({ obj, targetScale, progress: 0 });
  }

  function placePlant(id: PlantItemId, index: number): THREE.Vector3 | null {
    const slots = PLANT_SLOTS[id];
    if (!slots || slots.length === 0) return null;
    const [x, z] = slots[index % slots.length];
    const sy = sandHeightAt(x, z);

    if (id === 'mossCushion') {
      const container = new THREE.Group();
      // Place directly near driftwood/sand mounds & add a new shrimp perch!
      const py = sy + 0.08;
      container.position.set(x, py, z);
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + index;
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 3), mossMat);
        puff.scale.set(1.25, 0.5, 1.15);
        puff.position.set(Math.cos(ang) * 0.055, (k === 0 ? 0.02 : 0), Math.sin(ang) * 0.055);
        puff.castShadow = true;
        puff.receiveShadow = true;
        container.add(puff);
      }
      group.add(container);
      registerPopIn(container, 1);
      aquascape.shrimpPerches.push(new THREE.Vector3(x, py + 0.06, z));
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, py + 0.09, z));
      aquascape.habitat.mossPatchCount += 1;
      return container.position.clone();
    }

    if (id === 'vallisneria') {
      const cluster = new THREE.Group();
      cluster.position.set(x, sy - 0.02, z);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + index;
        const h = 0.95 + (i % 3) * 0.22;
        const blade = new THREE.Mesh(createPointedLeafGeo(h, 0.082, 0.16), vallisMat);
        blade.position.set(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07);
        blade.rotation.y = a + 0.4;
        blade.castShadow = true;
        cluster.add(blade);
        sways.push({ obj: blade, baseX: 0, baseZ: 0, amp: 0.05, speed: 1.1 + i * 0.1, phase: x * 3 + i });
      }
      group.add(cluster);
      registerPopIn(cluster, 1);
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, Math.min(WATER_Y - 0.2, sy + 1.05), z));
      aquascape.habitat.plantClusterCount += 1;
      return cluster.position.clone();
    }

    if (id === 'javaFern') {
      const fern = new THREE.Group();
      fern.position.set(x, sy - 0.02, z);
      fern.rotation.y = index * 1.1;
      for (let f = 0; f < 5; f++) {
        const pivot = new THREE.Group();
        const baseZ = (f - 2) * 0.13;
        pivot.rotation.y = (f - 2) * 0.45;
        pivot.rotation.z = baseZ;
        const fh = 0.72 + (f % 3) * 0.14;
        pivot.add(new THREE.Mesh(createPointedLeafGeo(fh, 0.025, 0.12), fernMat));
        for (let p = 1; p <= 4; p++) {
          const pt = p / 5;
          for (const side of [-1, 1]) {
            const lf = new THREE.Mesh(createPointedLeafGeo(0.17, 0.052, 0.025), fernMat);
            lf.position.set(0, fh * pt, Math.pow(pt, 1.7) * 0.12);
            lf.rotation.z = side * 0.92;
            pivot.add(lf);
          }
        }
        fern.add(pivot);
        sways.push({ obj: pivot, baseX: 0, baseZ, amp: 0.04, speed: 0.95 + f * 0.1, phase: z * 3 + f });
      }
      group.add(fern);
      registerPopIn(fern, 1);
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, sy + 0.65, z));
      aquascape.habitat.plantClusterCount += 1;
      return fern.position.clone();
    }

    if (id === 'ludwigia') {
      const stemGroup = new THREE.Group();
      stemGroup.position.set(x, sy - 0.02, z);
      for (let s = 0; s < 3; s++) {
        const stem = new THREE.Group();
        const h = 0.85 + s * 0.2;
        stem.position.set((s - 1) * 0.065, 0, (s % 2 - 0.5) * 0.05);
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, h, 6), ludwigiaMat);
        stalk.position.y = h * 0.5;
        stem.add(stalk);

        for (let tier = 1; tier <= 6; tier++) {
          const ty = (tier / 6.5) * h;
          const pairYaw = tier * 1.15;
          for (const side of [-1, 1]) {
            const leafGeo = new THREE.SphereGeometry(0.058, 8, 6);
            leafGeo.scale(0.82, 1.35, 0.16);
            leafGeo.translate(0, 0.06, 0);
            const leaf = new THREE.Mesh(leafGeo, ludwigiaMat);
            leaf.position.set(0, ty, 0);
            leaf.rotation.set(0, pairYaw + (side > 0 ? 0 : Math.PI), side * 0.95);
            leaf.castShadow = true;
            stem.add(leaf);
          }
        }
        stemGroup.add(stem);
        sways.push({ obj: stem, baseX: 0, baseZ: 0, amp: 0.045, speed: 1.0 + s * 0.15, phase: x * 4 + s });
      }
      group.add(stemGroup);
      registerPopIn(stemGroup, 1);
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, sy + 0.95, z));
      aquascape.habitat.plantClusterCount += 1;
      return stemGroup.position.clone();
    }

    if (id === 'frogbit') {
      const cluster = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const ox = (k - 1) * 0.13;
        const oz = (k % 2 - 0.5) * 0.11;
        const pg = new THREE.Group();
        const padGeo = new THREE.CircleGeometry(0.11 - k * 0.015, 16, 0.25, Math.PI * 1.84);
        padGeo.rotateX(-Math.PI * 0.5);
        pg.add(new THREE.Mesh(padGeo, vallisMat));
        pg.position.set(x + ox, WATER_Y + 0.007, z + oz);
        group.add(pg);
        registerPopIn(pg, 1);
        floats.push({ obj: pg, bx: x + ox, bz: z + oz, phase: index * 2.1 + k * 1.3 });
      }
      aquascape.habitat.plantClusterCount += 1;
      return new THREE.Vector3(x, WATER_Y, z);
    }

    return null;
  }

  function placeDecor(id: DecorItemId, index: number): THREE.Vector3 | null {
    const slots = DECOR_SLOTS[id];
    if (!slots || slots.length === 0) return null;
    const [x, z, rotY] = slots[index % slots.length];
    const sy = sandHeightAt(x, z);

    if (id === 'terracottaHide') {
      // Cozy half-buried curved clay shelter arch with mossy accent!
      const hide = new THREE.Group();
      hide.position.set(x, sy + 0.01, z);
      hide.rotation.y = rotY;

      const archGeo = new THREE.CylinderGeometry(0.16, 0.17, 0.34, 20, 1, true, 0, Math.PI);
      archGeo.rotateZ(Math.PI * 0.5);
      const arch = new THREE.Mesh(archGeo, terracottaMat);
      arch.castShadow = true;
      arch.receiveShadow = true;
      hide.add(arch);

      // Cute rim lip on front
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.016, 10, 20, Math.PI), terracottaMat);
      rim.rotation.y = Math.PI * 0.5;
      rim.position.x = 0.17;
      hide.add(rim);

      // Little tuft of velvet moss perched on top of the clay cave
      const mossCap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 2), mossMat);
      mossCap.scale.set(1.4, 0.42, 1.0);
      mossCap.position.set(0, 0.168, 0);
      hide.add(mossCap);

      group.add(hide);
      registerPopIn(hide, 1);

      // Register solid collision sphere + shrimp perch on top!
      aquascape.colliders.spheres.push({
        center: new THREE.Vector3(x, sy + 0.1, z),
        radius: 0.19,
      });
      aquascape.shrimpPerches.push(new THREE.Vector3(x, sy + 0.21, z));
      return hide.position.clone();
    }

    if (id === 'lavaRock') {
      // Sculpted dark craggy volcanic bio-filter stone with moss flecks
      const rockGroup = new THREE.Group();
      rockGroup.position.set(x, sy + 0.12, z);
      rockGroup.rotation.y = rotY;

      const geo = new THREE.IcosahedronGeometry(0.22, 3);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const crag = 1.0 + Math.sin(vx * 18 + index) * 0.14 + Math.cos(vy * 16) * 0.12 + Math.sin(vz * 19) * 0.1;
        pos.setXYZ(i, vx * crag * 1.05, vy * crag * 1.25, vz * crag * 0.95);
      }
      geo.computeVertexNormals();
      const rock = new THREE.Mesh(geo, lavaMat);
      rock.castShadow = true;
      rock.receiveShadow = true;
      rockGroup.add(rock);

      const mossDot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 2), mossMat);
      mossDot.scale.set(1.2, 0.5, 1.1);
      mossDot.position.set(0.04, 0.22, 0.03);
      rockGroup.add(mossDot);

      group.add(rockGroup);
      registerPopIn(rockGroup, 1);

      aquascape.colliders.spheres.push({
        center: new THREE.Vector3(x, sy + 0.14, z),
        radius: 0.26,
      });
      aquascape.shrimpPerches.push(new THREE.Vector3(x + 0.03, sy + 0.39, z + 0.02));
      return rockGroup.position.clone();
    }

    if (id === 'almondLeaf') {
      // Gently curled warm autumn botanical Catappa leaf resting on the sand!
      const leafGeo = new THREE.PlaneGeometry(0.28, 0.42, 6, 10);
      leafGeo.rotateX(-Math.PI * 0.5);
      const pos = leafGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const nz = (lz + 0.21) / 0.42; // 0..1
        const shape = Math.sin(nz * Math.PI);
        const curlY = Math.pow(Math.abs(lx) / 0.14, 1.7) * 0.045 + Math.sin(nz * Math.PI * 1.5) * 0.018;
        pos.setXYZ(i, lx * Math.max(0.08, shape), curlY, lz);
      }
      leafGeo.computeVertexNormals();
      const leaf = new THREE.Mesh(leafGeo, leafBotanicalMat);
      leaf.position.set(x, sy + 0.018, z);
      leaf.rotation.y = rotY;
      leaf.receiveShadow = true;
      leaf.castShadow = true;
      group.add(leaf);
      registerPopIn(leaf, 1);

      aquascape.shrimpPerches.push(new THREE.Vector3(x, sy + 0.055, z));
      return leaf.position.clone();
    }

    if (id === 'amphora') {
      // Cute miniature tipped earthenware amphora jar half-nestled into the sand!
      const jar = new THREE.Group();
      jar.position.set(x, sy + 0.095, z);
      jar.rotation.set(0.18, rotY, Math.PI * 0.44);

      const pts = [
        new THREE.Vector2(0.02, -0.14),
        new THREE.Vector2(0.095, -0.09),
        new THREE.Vector2(0.125, -0.01),
        new THREE.Vector2(0.095, 0.08),
        new THREE.Vector2(0.055, 0.14),
        new THREE.Vector2(0.072, 0.175),
      ];
      const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), terracottaMat);
      lathe.castShadow = true;
      lathe.receiveShadow = true;
      jar.add(lathe);

      // Cute twin handles
      for (const side of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 8, 14, Math.PI), terracottaMat);
        h.position.set(side * 0.075, 0.095, 0);
        h.rotation.z = side * -Math.PI * 0.5;
        jar.add(h);
      }

      const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 2), mossMat);
      moss.scale.set(1.1, 0.55, 1.3);
      moss.position.set(-0.08, 0.02, 0.05);
      jar.add(moss);

      group.add(jar);
      registerPopIn(jar, 1);

      aquascape.colliders.spheres.push({
        center: new THREE.Vector3(x, sy + 0.1, z),
        radius: 0.18,
      });
      aquascape.shrimpPerches.push(new THREE.Vector3(x, sy + 0.22, z));
      return jar.position.clone();
    }

    if (id === 'quartzPebbles') {
      const cluster = new THREE.Group();
      cluster.position.set(x, sy, z);
      cluster.rotation.y = rotY;
      const specs = [
        { ox: 0, oz: 0, r: 0.095 },
        { ox: 0.11, oz: 0.04, r: 0.068 },
        { ox: -0.08, oz: 0.07, r: 0.058 },
      ];
      for (const sp of specs) {
        const p = new THREE.Mesh(new THREE.IcosahedronGeometry(sp.r, 3), quartzMat);
        p.scale.set(1.18, 0.65, 1.0);
        p.position.set(sp.ox, sp.r * 0.35, sp.oz);
        p.castShadow = true;
        p.receiveShadow = true;
        cluster.add(p);
      }
      group.add(cluster);
      registerPopIn(cluster, 1);
      aquascape.colliders.spheres.push({
        center: new THREE.Vector3(x, sy + 0.05, z),
        radius: 0.13,
      });
      aquascape.habitat.stoneCount += 3;
      return cluster.position.clone();
    }

    return null;
  }

  return {
    group,
    placePlant,
    placeDecor,
    update(time: number) {
      for (const sw of sways) {
        sw.obj.rotation.x = sw.baseX + Math.sin(time * sw.speed + sw.phase) * sw.amp;
        sw.obj.rotation.z = sw.baseZ + Math.cos(time * sw.speed * 0.85 + sw.phase) * sw.amp;
      }
      for (const fl of floats) {
        const dx = fl.bx + Math.sin(time * 0.3 + fl.phase) * 0.035;
        const dz = fl.bz + Math.cos(time * 0.26 + fl.phase) * 0.035;
        fl.obj.position.set(dx, WATER_Y + waterWaveOffset(dx, dz, time) + 0.007, dz);
      }
      for (let i = popIns.length - 1; i >= 0; i--) {
        const p = popIns[i];
        p.progress = Math.min(1, p.progress + 0.055);
        // Elastic cozy overshoot pop-in!
        const t = p.progress;
        const ease = 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 1.4);
        p.obj.scale.setScalar(Math.max(0.01, ease * p.targetScale));
        if (p.progress >= 1) {
          p.obj.scale.setScalar(p.targetScale);
          popIns.splice(i, 1);
        }
      }
    },
  };
}
