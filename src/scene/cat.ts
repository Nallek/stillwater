import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type CatActivity = 'watching' | 'sleeping' | 'rolled' | 'windowsill' | 'strolling' | 'standing';

export interface CatRig {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  getActivity: () => CatActivity;
  isAutoMode: () => boolean;
  setPose: (pose: CatActivity, lockManual?: boolean) => string;
  setAutoMode: (enabled: boolean) => void;
  pet: () => { message: string; activity: CatActivity };
  cycleSpot: () => { message: string; activity: CatActivity };
  update: (time: number, dt: number, fishTarget: THREE.Vector3 | null) => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createWovenMatTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(6113);

  ctx.fillStyle = '#efe2ca';
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;
  const ringColors = ['#e8d8bc', '#d99a6c', '#efe2ca', '#c97d56', '#e4d3b6', '#8a9c7a', '#efe2ca', '#d8a674'];
  for (let r = 248; r >= 12; r -= 16) {
    const idx = Math.floor(r / 16) % ringColors.length;
    ctx.strokeStyle = ringColors[idx];
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const stitches = Math.max(12, Math.floor((r * Math.PI * 2) / 14));
    ctx.strokeStyle = 'rgba(116, 78, 48, 0.22)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < stitches; k++) {
      const a = (k / stitches) * Math.PI * 2 + (idx % 2) * 0.15;
      const r0 = r - 6;
      const r1 = r + 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a + 0.04) * r1, cy + Math.sin(a + 0.04) * r1);
      ctx.stroke();
    }
  }

  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 250, 240, 0.18)' : 'rgba(120, 84, 52, 0.12)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const POSE_LABELS: Record<CatActivity, string> = {
  watching: 'Potato sits beside the glass to watch the fish',
  sleeping: 'Potato curls up into a warm golden ball to sleep',
  rolled: 'Potato flops onto her back for a cozy belly-up stretch!',
  windowsill: 'Potato hops onto the sunlit windowsill in a cozy sphinx perch',
  strolling: 'Potato goes for a calm little stroll beside the tank',
  standing: 'Potato stands tall beside the tank watching the water',
};

function distToSegmentSq(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  let t = lenSq > 1e-10 ? (apx * abx + apy * aby + apz * abz) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const dx = apx - abx * t;
  const dy = apy - aby * t;
  const dz = apz - abz * t;
  return dx * dx + dy * dy + dz * dz;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Rebuilds clean, anatomically exact, Laplacian-smoothed skin weights for potato_cat.glb.
 * The source GLB export left Spine_01..Top and Neck_01/02 with 0 weights while pinning
 * 324 mid-back vertices to Wolf_MAINSHJnt and letting knee joints pull upper-back skin.
 * Re-skinning once at load time against the real 39-bone bind skeleton yields silky-smooth,
 * realistic feline deformation across every pose and transition!
 */
function rebuildCleanCatSkinWeights(skinnedMesh: THREE.SkinnedMesh): void {
  const skel = skinnedMesh.skeleton;
  if (!skel || skel.bones.length === 0) return;

  const boneIndex = new Map<string, number>();
  const bindPos = new Map<string, THREE.Vector3>();
  const inv = new THREE.Matrix4();
  const tmp = new THREE.Vector3();

  for (let i = 0; i < skel.bones.length; i++) {
    const name = skel.bones[i].name;
    boneIndex.set(name, i);
    inv.copy(skel.boneInverses[i]).invert();
    tmp.setFromMatrixPosition(inv);
    bindPos.set(name, tmp.clone());
  }

  const posAttr = skinnedMesh.geometry.attributes.position;
  const skinIndexAttr = skinnedMesh.geometry.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWeightAttr = skinnedMesh.geometry.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (!posAttr || !skinIndexAttr || !skinWeightAttr) return;

  const vCount = posAttr.count;
  const bCount = skel.bones.length;
  const bi = (n: string) => boneIndex.get(n) ?? 0;
  const bp = (n: string) => bindPos.get(n) ?? new THREE.Vector3();

  const headIdx = bi('Wolf_Neck_TopSHJnt');
  const rootIdx = bi('Wolf_ROOTSHJnt');

  // Eye mesh (~246 verts): 100% rigid on Neck_Top so her sage-green eyes stay locked to her head
  if (vCount < 1000) {
    for (let i = 0; i < vCount; i++) {
      skinIndexAttr.setXYZW(i, headIdx, 0, 0, 0);
      skinWeightAttr.setXYZW(i, 1, 0, 0, 0);
    }
    skinIndexAttr.needsUpdate = true;
    skinWeightAttr.needsUpdate = true;
    return;
  }

  const spineChain = [
    { idx: rootIdx, p: bp('Wolf_ROOTSHJnt') },
    { idx: bi('Wolf_Spine_01SHJnt'), p: bp('Wolf_Spine_01SHJnt') },
    { idx: bi('Wolf_Spine_02SHJnt'), p: bp('Wolf_Spine_02SHJnt') },
    { idx: bi('Wolf_Spine_03SHJnt'), p: bp('Wolf_Spine_03SHJnt') },
    { idx: bi('Wolf_Spine_04SHJnt'), p: bp('Wolf_Spine_04SHJnt') },
    { idx: bi('Wolf_Spine_TopSHJnt'), p: bp('Wolf_Spine_TopSHJnt') },
    { idx: bi('Wolf_Neck_01SHJnt'), p: bp('Wolf_Neck_01SHJnt') },
    { idx: bi('Wolf_Neck_02SHJnt'), p: bp('Wolf_Neck_02SHJnt') },
    { idx: headIdx, p: bp('Wolf_Neck_TopSHJnt') },
  ];

  const tailTip = bp('Wolf_Tail_01_05SHJnt').clone().add(new THREE.Vector3(0.01, -0.015, -0.055));
  const tailSegs = [
    { idx: bi('Wolf_Tail_01_02SHJnt'), a: bp('Wolf_Tail_01_02SHJnt'), b: bp('Wolf_Tail_01_03SHJnt') },
    { idx: bi('Wolf_Tail_01_03SHJnt'), a: bp('Wolf_Tail_01_03SHJnt'), b: bp('Wolf_Tail_01_04SHJnt') },
    { idx: bi('Wolf_Tail_01_04SHJnt'), a: bp('Wolf_Tail_01_04SHJnt'), b: bp('Wolf_Tail_01_05SHJnt') },
    { idx: bi('Wolf_Tail_01_05SHJnt'), a: bp('Wolf_Tail_01_05SHJnt'), b: tailTip },
  ];

  interface LimbSeg {
    idx: number;
    a: THREE.Vector3;
    b: THREE.Vector3;
    sigma: number;
  }

  const makeFrontSegs = (side: 'l' | 'r'): LimbSeg[] => {
    const p = `Wolf_${side}_FrontLeg_`;
    const toeEnd = bp(`${p}ToeSHJnt`).clone().add(new THREE.Vector3(0, 0, 0.025));
    return [
      { idx: bi(`${p}HipSHJnt`), a: bp(`${p}HipSHJnt`), b: bp(`${p}KneeSHJnt`), sigma: 0.032 },
      { idx: bi(`${p}KneeSHJnt`), a: bp(`${p}KneeSHJnt`), b: bp(`${p}AnkleSHJnt`), sigma: 0.028 },
      { idx: bi(`${p}AnkleSHJnt`), a: bp(`${p}AnkleSHJnt`), b: bp(`${p}BallSHJnt`), sigma: 0.024 },
      { idx: bi(`${p}BallSHJnt`), a: bp(`${p}BallSHJnt`), b: toeEnd, sigma: 0.024 },
    ];
  };

  const makeHindSegs = (side: 'l' | 'r'): LimbSeg[] => {
    const p = `Wolf_${side}_HindLeg_`;
    const toeEnd = bp(`${p}ToeSHJnt`).clone().add(new THREE.Vector3(0, 0, 0.025));
    return [
      { idx: bi(`${p}HipSHJnt`), a: bp(`${p}HipSHJnt`), b: bp(`${p}Knee1SHJnt`), sigma: 0.036 },
      { idx: bi(`${p}Knee1SHJnt`), a: bp(`${p}Knee1SHJnt`), b: bp(`${p}Knee2SHJnt`), sigma: 0.032 },
      { idx: bi(`${p}Knee2SHJnt`), a: bp(`${p}Knee2SHJnt`), b: bp(`${p}AnkleSHJnt`), sigma: 0.028 },
      { idx: bi(`${p}AnkleSHJnt`), a: bp(`${p}AnkleSHJnt`), b: toeEnd, sigma: 0.025 },
    ];
  };

  const lFrontSegs = makeFrontSegs('l');
  const rFrontSegs = makeFrontSegs('r');
  const lHindSegs = makeHindSegs('l');
  const rHindSegs = makeHindSegs('r');

  const weights = new Float32Array(vCount * bCount);
  const vRegion = new Uint8Array(vCount); // 0=torso/head/tail, 1=left leg, 2=right leg

  for (let i = 0; i < vCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const base = i * bCount;

    // 1. Head (ears, face, snout, jaw): rigid on Neck_Top so her face never stretches
    if ((z > 0.215 && y > 0.215) || (z > 0.185 && y > 0.285)) {
      weights[base + headIdx] = 1.0;
      continue;
    }

    // 2. Tail (strictly behind hind hocks or above tail base)
    if (z < -0.195 || (z < -0.168 && y > 0.165)) {
      let sum = 0;
      for (const seg of tailSegs) {
        const d2 = distToSegmentSq(x, y, z, seg.a.x, seg.a.y, seg.a.z, seg.b.x, seg.b.y, seg.b.z);
        const w = Math.exp(-d2 / (2 * 0.038 * 0.038));
        weights[base + seg.idx] += w;
        sum += w;
      }
      const rootBlend = smoothstep(-0.210, -0.168, z) * 0.65;
      if (sum > 0) {
        for (const seg of tailSegs) {
          weights[base + seg.idx] = (weights[base + seg.idx] / sum) * (1 - rootBlend);
        }
      }
      weights[base + rootIdx] += rootBlend;
      continue;
    }

    // Smooth spine weights along ROOT -> Spine_01..Top -> Neck_01..Top
    const torsoW = new Float32Array(spineChain.length);
    let torsoSum = 0;
    for (let s = 0; s < spineChain.length; s++) {
      const a = spineChain[s].p;
      const b = spineChain[Math.min(spineChain.length - 1, s + 1)].p;
      const d2 = distToSegmentSq(0, y, z, 0, a.y, a.z, 0, b.y, b.z);
      const sigma = s >= 6 ? 0.036 : 0.044;
      const w = Math.exp(-d2 / (2 * sigma * sigma));
      torsoW[s] = w;
      torsoSum += w;
    }
    if (torsoSum > 0) {
      for (let s = 0; s < spineChain.length; s++) torsoW[s] /= torsoSum;
    }

    // 3. Front & Hind legs with smooth shoulder/hip blend into torso
    const isFrontZone = z > 0.055 && y < 0.232;
    const isHindZone = z < 0.015 && y < 0.235;
    let legMask = 0;
    let legSegs: LimbSeg[] | null = null;

    if (isFrontZone) {
      const sideSegs = x >= 0 ? lFrontSegs : rFrontSegs;
      let minD2 = Infinity;
      for (const seg of sideSegs) {
        minD2 = Math.min(minD2, distToSegmentSq(x, y, z, seg.a.x, seg.a.y, seg.a.z, seg.b.x, seg.b.y, seg.b.z));
      }
      const d = Math.sqrt(minD2);
      legMask = y < 0.168 ? 1.0 : (1.0 - smoothstep(0.168, 0.225, y)) * (1.0 - smoothstep(0.032, 0.068, d));
      if (legMask > 0.01) {
        legSegs = sideSegs;
        if (legMask > 0.7) vRegion[i] = x >= 0 ? 1 : 2;
      }
    } else if (isHindZone) {
      const sideSegs = x >= 0 ? lHindSegs : rHindSegs;
      let minD2 = Infinity;
      for (const seg of sideSegs) {
        minD2 = Math.min(minD2, distToSegmentSq(x, y, z, seg.a.x, seg.a.y, seg.a.z, seg.b.x, seg.b.y, seg.b.z));
      }
      const d = Math.sqrt(minD2);
      legMask = y < 0.162 ? 1.0 : (1.0 - smoothstep(0.162, 0.228, y)) * (1.0 - smoothstep(0.038, 0.078, d));
      if (legMask > 0.01) {
        legSegs = sideSegs;
        if (legMask > 0.7) vRegion[i] = x >= 0 ? 1 : 2;
      }
    }

    if (legSegs && legMask > 0.01) {
      let legSum = 0;
      const lw = new Float32Array(legSegs.length);
      for (let k = 0; k < legSegs.length; k++) {
        const seg = legSegs[k];
        const d2 = distToSegmentSq(x, y, z, seg.a.x, seg.a.y, seg.a.z, seg.b.x, seg.b.y, seg.b.z);
        const w = Math.exp(-d2 / (2 * seg.sigma * seg.sigma));
        lw[k] = w;
        legSum += w;
      }
      if (legSum > 0) {
        for (let k = 0; k < legSegs.length; k++) {
          weights[base + legSegs[k].idx] += (lw[k] / legSum) * legMask;
        }
      }
    }

    const torsoMask = 1.0 - legMask;
    if (torsoMask > 0.001) {
      for (let s = 0; s < spineChain.length; s++) {
        weights[base + spineChain[s].idx] += torsoW[s] * torsoMask;
      }
    }
  }

  // Merge UV seam duplicate vertices & run 4 passes of triangle-edge Laplacian weight smoothing
  const seamGroups = new Map<string, number[]>();
  for (let i = 0; i < vCount; i++) {
    const k = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
    let g = seamGroups.get(k);
    if (!g) {
      g = [];
      seamGroups.set(k, g);
    }
    g.push(i);
  }

  const adj: Set<number>[] = Array.from({ length: vCount }, () => new Set<number>());
  const indexAttr = skinnedMesh.geometry.index;
  const triCount = indexAttr ? indexAttr.count / 3 : vCount / 3;
  for (let t = 0; t < triCount; t++) {
    const a = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const b = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    adj[a].add(b); adj[a].add(c);
    adj[b].add(a); adj[b].add(c);
    adj[c].add(a); adj[c].add(b);
  }

  const nextWeights = new Float32Array(vCount * bCount);
  const acc = new Float32Array(bCount);
  for (let pass = 0; pass < 4; pass++) {
    nextWeights.set(weights);
    for (let i = 0; i < vCount; i++) {
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      if ((z > 0.225 && y > 0.225) || (z > 0.195 && y > 0.295)) continue;
      const nbrs = adj[i];
      if (nbrs.size === 0) continue;
      const myReg = vRegion[i];
      let validCount = 0;
      acc.fill(0);
      for (const nb of nbrs) {
        if (myReg !== 0 && vRegion[nb] !== 0 && myReg !== vRegion[nb]) continue;
        const nbBase = nb * bCount;
        for (let b = 0; b < bCount; b++) acc[b] += weights[nbBase + b];
        validCount++;
      }
      if (validCount > 0) {
        const base = i * bCount;
        const blend = 0.45;
        for (let b = 0; b < bCount; b++) {
          nextWeights[base + b] = weights[base + b] * (1 - blend) + (acc[b] / validCount) * blend;
        }
      }
    }
    for (const grp of seamGroups.values()) {
      if (grp.length <= 1) continue;
      for (let b = 0; b < bCount; b++) {
        let avg = 0;
        for (const vi of grp) avg += nextWeights[vi * bCount + b];
        avg /= grp.length;
        for (const vi of grp) nextWeights[vi * bCount + b] = avg;
      }
    }
    weights.set(nextWeights);
  }

  // Pack top-4 bone weights per vertex and normalize to 1.0
  for (let i = 0; i < vCount; i++) {
    const base = i * bCount;
    const topIdx = [0, 0, 0, 0];
    const topW = [0, 0, 0, 0];
    for (let b = 0; b < bCount; b++) {
      const w = weights[base + b];
      if (w <= topW[3]) continue;
      let slot = 3;
      while (slot > 0 && w > topW[slot - 1]) {
        topW[slot] = topW[slot - 1];
        topIdx[slot] = topIdx[slot - 1];
        slot--;
      }
      topW[slot] = w;
      topIdx[slot] = b;
    }
    const sum = topW[0] + topW[1] + topW[2] + topW[3];
    if (sum > 1e-6) {
      for (let k = 0; k < 4; k++) topW[k] /= sum;
    } else {
      topIdx[0] = rootIdx;
      topW[0] = 1;
    }
    skinIndexAttr.setXYZW(i, topIdx[0], topIdx[1], topIdx[2], topIdx[3]);
    skinWeightAttr.setXYZW(i, topW[0], topW[1], topW[2], topW[3]);
  }
  skinIndexAttr.needsUpdate = true;
  skinWeightAttr.needsUpdate = true;
}

/**
 * Loads and animates **Potato**, a smooth 5,351-vertex, 39-bone fully rigged golden-ginger
 * tabby cat with custom real-life Potato UV coat (sage-green eyes, freckled pink nose,
 * pink toe beans) and a smooth skeletal pose-transition engine across 6 distinct feline poses!
 */
export function createCozyCat(): CatRig {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];

  // 1. Cozy braided round cat cushion cleanly beside the right glass of the tank
  const matCenter = new THREE.Vector3(2.84, 0.0, 0.86);
  const matMat = new THREE.MeshStandardMaterial({
    map: createWovenMatTexture(),
    roughness: 0.92,
    metalness: 0.0,
  });

  const cushionProfile = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.86, 0.0),
    new THREE.Vector2(0.90, 0.016),
    new THREE.Vector2(0.88, 0.052),
    new THREE.Vector2(0.78, 0.078),
    new THREE.Vector2(0.54, 0.082),
    new THREE.Vector2(0.28, 0.066),
    new THREE.Vector2(0.002, 0.060),
  ];
  const cushionGeo = new THREE.LatheGeometry(cushionProfile, 36);
  const cPos = cushionGeo.attributes.position;
  const cUv = cushionGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    cUv.setXY(i, 0.5 + cPos.getX(i) / 1.84, 0.5 + cPos.getZ(i) / 1.84);
  }
  cUv.needsUpdate = true;

  const cushion = new THREE.Mesh(cushionGeo, matMat);
  cushion.position.copy(matCenter);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);

  // 2. Rigged Cat Root + Smooth Pose Pivot + Click Hitbox
  const catRoot = new THREE.Group();
  catRoot.position.set(matCenter.x, 0.062, matCenter.z);
  group.add(catRoot);

  const modelPivot = new THREE.Group();
  catRoot.add(modelPivot);

  // Center-of-mass body pivot so pitch (sitting) and roll (sleeping / belly-up) rotate cleanly
  // around Potato's torso without shifting her off the braided cushion or sinking below the desk!
  const BODY_PIVOT_Y = 0.58;
  const BODY_PIVOT_Z = 0.14;
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, BODY_PIVOT_Y, BODY_PIVOT_Z);
  modelPivot.add(bodyPivot);

  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.52, 0.12);
  hitMesh.userData.cat = true;
  hitMesh.userData.skipOutline = true;
  catRoot.add(hitMesh);
  pickables.push(hitMesh);

  // 3. Skeletal Rig & Bone Registry
  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let idleWeight = 0;
  let rigLoaded = false;

  const bones = new Map<string, THREE.Object3D>();
  const tailBones: THREE.Object3D[] = [];
  const restBoneQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  const restBonePos = new Map<THREE.Object3D, THREE.Vector3>();
  const savedBoneQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  const curBoneEuler = new Map<string, THREE.Vector3>();
  const tgtBoneEuler = new Map<string, THREE.Vector3>();

  function setTargetBone(name: string, rx: number, ry: number, rz: number) {
    let v = tgtBoneEuler.get(name);
    if (!v) {
      v = new THREE.Vector3();
      tgtBoneEuler.set(name, v);
    }
    v.set(rx, ry, rz);
  }

  function normalizeClipQuaternions(clip: THREE.AnimationClip) {
    for (const track of clip.tracks) {
      if (!(track instanceof THREE.QuaternionKeyframeTrack)) continue;
      const v = track.values;
      for (let i = 4; i < v.length; i += 4) {
        const dot =
          v[i - 4] * v[i] +
          v[i - 3] * v[i + 1] +
          v[i - 2] * v[i + 2] +
          v[i - 1] * v[i + 3];
        if (dot < 0) {
          v[i] = -v[i];
          v[i + 1] = -v[i + 1];
          v[i + 2] = -v[i + 2];
          v[i + 3] = -v[i + 3];
        }
      }
    }
  }

  const texLoader = new THREE.TextureLoader();
  const potatoCoatTex = texLoader.load('./textures/potato_coat.jpg');
  potatoCoatTex.colorSpace = THREE.SRGBColorSpace;
  potatoCoatTex.flipY = false;
  potatoCoatTex.anisotropy = 4;

  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    './models/potato_cat.glb',
    (gltf) => {
      const model = gltf.scene;

      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
            rebuildCleanCatSkinWeights(mesh as THREE.SkinnedMesh);
          }
          const isWhiskers =
            !(mesh as THREE.SkinnedMesh).isSkinnedMesh ||
            mesh.name.toLowerCase().includes('hair') ||
            (mesh.parent?.name.toLowerCase().includes('hair') ?? false);

          mesh.castShadow = !isWhiskers;
          mesh.receiveShadow = !isWhiskers;
          mesh.frustumCulled = false;

          if (isWhiskers) {
            mesh.userData.skipOutline = true;
          }

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const updatedMats = mats.map((m) => {
            const sm = m as THREE.MeshStandardMaterial;
            if (!sm || !sm.isMeshStandardMaterial) return m;
            if (isWhiskers) {
              const wMat = sm.clone();
              wMat.map = null;
              wMat.color.set('#fff3de');
              wMat.roughness = 0.7;
              wMat.normalMap = null;
              wMat.transparent = true;
              wMat.opacity = 0.72;
              wMat.needsUpdate = true;
              return wMat;
            }
            sm.map = potatoCoatTex;
            sm.transparent = false;
            sm.opacity = 1.0;
            sm.depthWrite = true;
            if (sm.name.toLowerCase().includes('eye')) {
              sm.roughness = 0.08;
              sm.metalness = 0.05;
              sm.normalMap = null;
            } else {
              sm.roughness = 0.88;
              sm.metalness = 0.0;
              sm.normalMap = null;
            }
            sm.needsUpdate = true;
            return sm;
          });
          mesh.material = Array.isArray(mesh.material) ? updatedMats : updatedMats[0];
        }

        if (obj.name.startsWith('Wolf_')) {
          bones.set(obj.name, obj);
          restBoneQuats.set(obj, obj.quaternion.clone());
          restBonePos.set(obj, obj.position.clone());
          if (obj.name.startsWith('Wolf_Tail_01_')) tailBones.push(obj);
          // Subtle uniform head plushness only (preserves crisp anatomical skinning!)
          if (obj.name === 'Wolf_Neck_TopSHJnt') {
            obj.scale.set(1.08, 1.08, 1.08);
          }
        }
      });

      tailBones.sort((a, b) => a.name.localeCompare(b.name));

      // Compute clean ground-flush scale from exact bind pose BEFORE mixer evaluates
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const targetHeight = 1.18;
      const sc = size.y > 1e-4 ? targetHeight / size.y : 3.1;
      model.scale.multiplyScalar(sc);
      model.position.set(
        -center.x * sc,
        -box.min.y * sc - BODY_PIVOT_Y,
        -center.z * sc - BODY_PIVOT_Z
      );

      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        normalizeClipQuaternions(clip);
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.setEffectiveWeight(0);
        action.play();
        if (!idleAction) idleAction = action;
      }

      bodyPivot.add(model);
      rigLoaded = true;
    },
    undefined,
    (err) => {
      console.warn('Could not load Potato cat model:', err);
    }
  );

  // 4. Floating Purr Sparkles & Dreamy Sleepy Motes
  const purrMotes: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];
  const sparkleGeo = new THREE.OctahedronGeometry(0.026, 0);
  const purrMat = new THREE.MeshBasicMaterial({ color: '#ff9678', transparent: true, opacity: 0.9 });
  const zzzMat = new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: 0.72 });

  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(sparkleGeo, i < 6 ? purrMat : zzzMat);
    m.visible = false;
    m.userData.skipOutline = true;
    group.add(m);
    purrMotes.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
  }

  function spawnPurrBurst() {
    for (let i = 0; i < 6; i++) {
      const pm = purrMotes[i];
      pm.life = 1.0;
      pm.mesh.visible = true;
      pm.mesh.position.set(
        catRoot.position.x + (Math.random() - 0.5) * 0.55,
        catRoot.position.y + 0.85 + Math.random() * 0.24,
        catRoot.position.z + (Math.random() - 0.5) * 0.35
      );
      pm.vel.set((Math.random() - 0.5) * 0.16, 0.32 + Math.random() * 0.18, (Math.random() - 0.5) * 0.12);
    }
  }

  // 5. Locations & Smooth Parabolic Leap / Root Transition State
  const DESK_POS = new THREE.Vector3(matCenter.x, 0.062, matCenter.z);
  const DESK_WATCH_YAW = Math.atan2(0.0 - matCenter.x, 0.0 - matCenter.z);
  // Orient curled sleeping donut so her tucked face & paws face warmly toward the room camera
  const DESK_SLEEP_YAW = DESK_WATCH_YAW + 0.95;
  // Orient belly-twist flop so her helically-twisted warm golden chest & bunny paws open toward the viewer!
  const DESK_ROLL_YAW = DESK_WATCH_YAW + 1.15;
  // Sideways along the oak windowsill so her sphinx paws & curled tail stay 100% flush on wood!
  const SILL_POS = new THREE.Vector3(2.86, 1.235, -3.23);
  const SILL_YAW = -Math.PI * 0.5 + 0.06;

  const STROLL_POINTS = [
    new THREE.Vector3(2.65, 0.004, 1.48),
    new THREE.Vector3(3.38, 0.004, 0.96),
    new THREE.Vector3(2.74, 0.004, 0.22),
    DESK_POS.clone(),
  ];

  let activity: CatActivity = 'watching';
  let autoMode = true;
  let stateTimer = 30;
  let purrTimer = 0;
  let zzzTimer = 1.2;
  let strollIdx = 0;
  let walkPhase = 0;
  const strollTarget = new THREE.Vector3().copy(DESK_POS);

  // Smooth parabolic hop when moving between desk cushion and windowsill!
  let hopping = false;
  let hopT = 1;
  const hopStart = new THREE.Vector3().copy(DESK_POS);
  const hopEnd = new THREE.Vector3().copy(DESK_POS);
  let targetRootPos = new THREE.Vector3().copy(DESK_POS);
  let targetRootYaw = DESK_WATCH_YAW;

  // Smoothed modelPivot translation & bodyPivot rotation offsets
  let curPivotX = 0;
  let curPivotY = 0;
  let curPivotZ = 0;
  let curPivotPitch = 0;
  let curPivotRoll = 0;
  let curHeadYaw = 0;
  let curHeadPitch = 0;

  function shortestAngleDiff(target: number, current: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  function transitionToActivity(next: CatActivity, instant = false) {
    const prevWasSill = catRoot.position.y > 0.6;
    const nextIsSill = next === 'windowsill';
    activity = next;

    if (next === 'watching') {
      targetRootPos.copy(DESK_POS);
      targetRootYaw = DESK_WATCH_YAW;
      stateTimer = 28 + Math.random() * 14;
    } else if (next === 'standing') {
      targetRootPos.copy(DESK_POS);
      targetRootYaw = DESK_WATCH_YAW;
      stateTimer = 22 + Math.random() * 12;
    } else if (next === 'sleeping') {
      targetRootPos.copy(DESK_POS);
      targetRootYaw = DESK_SLEEP_YAW;
      stateTimer = 34 + Math.random() * 16;
    } else if (next === 'rolled') {
      targetRootPos.copy(DESK_POS);
      targetRootYaw = DESK_ROLL_YAW;
      stateTimer = 26 + Math.random() * 14;
    } else if (next === 'windowsill') {
      targetRootPos.copy(SILL_POS);
      targetRootYaw = SILL_YAW;
      stateTimer = 28 + Math.random() * 14;
    } else if (next === 'strolling') {
      strollIdx = (strollIdx + 1) % STROLL_POINTS.length;
      strollTarget.copy(STROLL_POINTS[strollIdx]);
      targetRootPos.copy(DESK_POS);
      stateTimer = 14;
    }

    if (instant) {
      catRoot.position.copy(targetRootPos);
      catRoot.rotation.set(0, targetRootYaw, 0);
      hopping = false;
      hopT = 1;
    } else if (prevWasSill !== nextIsSill) {
      // Launch a smooth parabolic feline leap between desk cushion and oak windowsill!
      hopping = true;
      hopT = 0;
      hopStart.copy(catRoot.position);
      hopEnd.copy(targetRootPos);
    }
  }

  transitionToActivity('watching', true);

  const _localFish = new THREE.Vector3();
  const _invMat = new THREE.Matrix4();
  const _deltaEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _deltaQuat = new THREE.Quaternion();
  const _zeroVec = new THREE.Vector3(0, 0, 0);

  const CONTROLLED_BONES = [
    'Wolf_Spine_01SHJnt',
    'Wolf_Spine_02SHJnt',
    'Wolf_Spine_03SHJnt',
    'Wolf_Spine_04SHJnt',
    'Wolf_Spine_TopSHJnt',
    'Wolf_Neck_01SHJnt',
    'Wolf_Neck_02SHJnt',
    'Wolf_Neck_TopSHJnt',
    'Wolf_l_FrontLeg_HipSHJnt',
    'Wolf_l_FrontLeg_KneeSHJnt',
    'Wolf_l_FrontLeg_AnkleSHJnt',
    'Wolf_l_FrontLeg_BallSHJnt',
    'Wolf_r_FrontLeg_HipSHJnt',
    'Wolf_r_FrontLeg_KneeSHJnt',
    'Wolf_r_FrontLeg_AnkleSHJnt',
    'Wolf_r_FrontLeg_BallSHJnt',
    'Wolf_l_HindLeg_HipSHJnt',
    'Wolf_l_HindLeg_Knee1SHJnt',
    'Wolf_l_HindLeg_Knee2SHJnt',
    'Wolf_l_HindLeg_AnkleSHJnt',
    'Wolf_r_HindLeg_HipSHJnt',
    'Wolf_r_HindLeg_Knee1SHJnt',
    'Wolf_r_HindLeg_Knee2SHJnt',
    'Wolf_r_HindLeg_AnkleSHJnt',
    'Wolf_Tail_01_02SHJnt',
    'Wolf_Tail_01_03SHJnt',
    'Wolf_Tail_01_04SHJnt',
    'Wolf_Tail_01_05SHJnt',
  ];

  function applySmoothedBoneDelta(name: string, smoothFactor: number) {
    const bone = bones.get(name);
    if (!bone) return;

    const tgt = tgtBoneEuler.get(name);
    let cur = curBoneEuler.get(name);
    if (!cur) {
      cur = new THREE.Vector3();
      curBoneEuler.set(name, cur);
    }
    if (tgt) {
      cur.lerp(tgt, smoothFactor);
    } else {
      cur.lerp(_zeroVec, smoothFactor);
    }

    if (cur.lengthSq() < 1e-7) return;

    let saved = savedBoneQuats.get(bone);
    if (!saved) {
      saved = new THREE.Quaternion();
      savedBoneQuats.set(bone, saved);
    }
    saved.copy(bone.quaternion);
    _deltaEuler.set(cur.x, cur.y, cur.z, 'YXZ');
    _deltaQuat.setFromEuler(_deltaEuler);
    bone.quaternion.multiply(_deltaQuat);
  }

  return {
    group,
    pickables,
    getActivity() {
      return activity;
    },
    isAutoMode() {
      return autoMode;
    },
    setPose(pose: CatActivity, lockManual = true) {
      if (lockManual) autoMode = false;
      transitionToActivity(pose, false);
      spawnPurrBurst();
      return POSE_LABELS[pose];
    },
    setAutoMode(enabled: boolean) {
      autoMode = enabled;
      if (enabled) stateTimer = 18;
    },
    pet() {
      purrTimer = 2.8;
      spawnPurrBurst();
      if (activity === 'windowsill') {
        transitionToActivity('watching', false);
        return { message: 'Potato hops down to the cushion to watch the fish!', activity };
      }
      if (activity === 'sleeping') {
        return { message: 'Potato purrs softly in her sleep beside the warm glass', activity };
      }
      if (activity === 'rolled') {
        return { message: 'Potato wiggles her paws happily during tummy rubs!', activity };
      }
      return { message: 'Potato tilts her head and purrs happily while watching your fish!', activity };
    },
    cycleSpot() {
      const order: CatActivity[] = ['watching', 'sleeping', 'rolled', 'windowsill', 'strolling', 'standing'];
      const next = order[(order.indexOf(activity) + 1) % order.length];
      transitionToActivity(next, false);
      spawnPurrBurst();
      return { message: POSE_LABELS[next], activity: next };
    },
    update(time: number, dt: number, fishTarget: THREE.Vector3 | null) {
      const clampedDt = Math.min(dt, 0.05);

      // 1. Restore clean bind pose (prevents standing-clip spine translations from fighting sculpted poses!)
      for (const [bone, q] of restBoneQuats) {
        bone.quaternion.copy(q);
      }
      for (const [bone, p] of restBonePos) {
        bone.position.copy(p);
      }

      // 2. Smoothly blend native 8.71s standing breathing clip ONLY during standing/strolling
      const wantsStandingClip = activity === 'standing' || activity === 'strolling';
      idleWeight = THREE.MathUtils.lerp(idleWeight, wantsStandingClip ? 0.65 : 0.0, 1 - Math.exp(-clampedDt * 4.5));
      if (mixer && idleAction) {
        idleAction.setEffectiveWeight(idleWeight);
        if (idleWeight > 0.002) {
          mixer.update(Math.max(clampedDt, 1e-4));
        }
      }

      if (purrTimer > 0) purrTimer = Math.max(0, purrTimer - clampedDt);

      // 3. Smooth Root Motion (Parabolic Windowsill Hop, Strolling, or Smooth Cushion Align!)
      let isWalking = false;
      let leapArc = 0;

      if (hopping) {
        hopT = Math.min(1, hopT + clampedDt * 0.92);
        const ease = hopT * hopT * (3 - 2 * hopT);
        leapArc = Math.sin(hopT * Math.PI);
        catRoot.position.lerpVectors(hopStart, hopEnd, ease);
        catRoot.position.y += leapArc * 0.92;
        const hopYaw = Math.atan2(hopEnd.x - hopStart.x, hopEnd.z - hopStart.z);
        const desiredYaw = hopT < 0.72 ? hopYaw : targetRootYaw;
        catRoot.rotation.y += shortestAngleDiff(desiredYaw, catRoot.rotation.y) * Math.min(1, clampedDt * 6.5);
        if (hopT >= 1) {
          hopping = false;
          catRoot.position.copy(hopEnd);
        }
      } else if (activity === 'strolling') {
        const dx = strollTarget.x - catRoot.position.x;
        const dz = strollTarget.z - catRoot.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.04) {
          isWalking = true;
          const desiredYaw = Math.atan2(dx, dz);
          catRoot.rotation.y += shortestAngleDiff(desiredYaw, catRoot.rotation.y) * Math.min(1, clampedDt * 4.5);
          const step = Math.min(dist, clampedDt * 0.36);
          catRoot.position.x += (dx / dist) * step;
          catRoot.position.z += (dz / dist) * step;
          const distToMat = Math.hypot(catRoot.position.x - matCenter.x, catRoot.position.z - matCenter.z);
          const targetY = distToMat < 0.84 ? 0.062 : 0.004;
          catRoot.position.y = THREE.MathUtils.lerp(catRoot.position.y, targetY, clampedDt * 8.0);
          walkPhase += clampedDt * 6.2;
        } else {
          if (autoMode && strollTarget.distanceTo(DESK_POS) < 0.08) {
            transitionToActivity(Math.random() < 0.5 ? 'watching' : 'sleeping', false);
          } else {
            strollIdx = (strollIdx + 1) % STROLL_POINTS.length;
            strollTarget.copy(STROLL_POINTS[strollIdx]);
          }
        }
      } else {
        // Smoothly glide root onto cushion or sill spot & gently align yaw
        catRoot.position.lerp(targetRootPos, 1 - Math.exp(-clampedDt * 4.5));
        catRoot.rotation.y += shortestAngleDiff(targetRootYaw, catRoot.rotation.y) * (1 - Math.exp(-clampedDt * 4.2));
      }

      // Autonomous cozy life cycle (only when Auto mode is enabled!)
      if (autoMode && !hopping && activity !== 'strolling') {
        stateTimer -= clampedDt;
        if (stateTimer <= 0) {
          const choices: CatActivity[] = ['watching', 'sleeping', 'rolled', 'windowsill', 'strolling'];
          const others = choices.filter((c) => c !== activity);
          transitionToActivity(others[Math.floor(Math.random() * others.length)], false);
        }
      }

      // 4. Compute Target Skeletal Pose for ALL 26 Controlled Joints + Root Pivot!
      // Clear targets to neutral (0,0,0) first
      for (const name of CONTROLLED_BONES) {
        setTargetBone(name, 0, 0, 0);
      }

      let tgtPivotX = 0;
      let tgtPivotY = 0;
      let tgtPivotZ = 0;
      let tgtPivotPitch = 0;
      let tgtPivotRoll = 0;

      if (hopping) {
        // Graceful stretched mid-air feline leap!
        tgtPivotPitch = (0.5 - hopT) * 0.65;
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', 0.55 * leapArc, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', 0.50 * leapArc, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', -0.25 * leapArc, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', -0.25 * leapArc, 0, 0);
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', -0.65 * leapArc, 0, 0);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', -0.65 * leapArc, 0, 0);
        setTargetBone('Wolf_Tail_01_02SHJnt', 0, 0, 0.25 * leapArc);
        setTargetBone('Wolf_Tail_01_03SHJnt', 0, 0, 0.16 * leapArc);
      } else if (activity === 'watching') {
        // TRUE FELINE SIT (3-angle visually verified):
        // Compact upright teardrop! Pelvis & folded haunches flush on cushion, straight vertical front legs planted!
        tgtPivotX = 0;
        tgtPivotY = -0.44;
        tgtPivotZ = 0.08;
        tgtPivotPitch = -0.09;

        const breathMicro = Math.sin(time * 1.9) * 0.012;
        setTargetBone('Wolf_Spine_01SHJnt', 0.26, 0, 0);
        setTargetBone('Wolf_Spine_02SHJnt', 0.24 + breathMicro, 0, 0);
        setTargetBone('Wolf_Spine_03SHJnt', -0.18 - breathMicro, 0, 0);
        setTargetBone('Wolf_Spine_04SHJnt', 0.11, 0, 0);
        setTargetBone('Wolf_Spine_TopSHJnt', 0.15, 0, 0);

        // Straight proud vertical front legs planted solidly on cushion
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', -0.42, 0, -0.04);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', -0.42, 0, 0.04);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', 0.02, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', 0.02, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', 0.36, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', 0.36, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_BallSHJnt', 0.08, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_BallSHJnt', 0.08, 0, 0);

        // Plump feline haunches folded tightly & flat on cushion beside her rump
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', 1.28, 0, 0.30);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', 1.28, 0, -0.30);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -2.18, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -2.18, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', 1.50, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', 1.50, 0, 0);
        setTargetBone('Wolf_l_HindLeg_AnkleSHJnt', -0.44, 0, 0);
        setTargetBone('Wolf_r_HindLeg_AnkleSHJnt', -0.44, 0, 0);

        // Tail resting flat on cushion wrapping snugly forward around her right paws
        const wag = Math.sin(time * 1.4) * 0.08;
        setTargetBone('Wolf_Tail_01_02SHJnt', -0.68 + wag * 0.3, 0, 0.02);
        setTargetBone('Wolf_Tail_01_03SHJnt', -0.82 + wag * 0.6, 0, 0.10);
        setTargetBone('Wolf_Tail_01_04SHJnt', -0.76 + wag * 0.9, 0, 0.06);
        setTargetBone('Wolf_Tail_01_05SHJnt', -0.60 + wag * 1.2, 0, 0.02);
      } else if (activity === 'windowsill') {
        // REAL-LIFE POTATO SPHINX PERCH (3-angle visually verified):
        // Entire belly, elbows, forearms, paws & folded haunches resting 100% FLAT on the oak windowsill!
        tgtPivotX = 0;
        tgtPivotY = -0.46;
        tgtPivotZ = 0.0;
        tgtPivotPitch = 0.02;

        const breathMicro = Math.sin(time * 1.65) * 0.01;
        setTargetBone('Wolf_Spine_01SHJnt', -0.04, 0, 0);
        setTargetBone('Wolf_Spine_02SHJnt', -0.03 + breathMicro, 0, 0);
        setTargetBone('Wolf_Spine_03SHJnt', 0.02 - breathMicro, 0, 0);
        setTargetBone('Wolf_Spine_04SHJnt', -0.07, 0, 0);
        setTargetBone('Wolf_Spine_TopSHJnt', -0.07, 0, 0);

        // Front arms: elbows tucked beside chest, forearms & paws resting completely flat forward on wood!
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', -0.94, 0, 0.08);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', -0.94, 0, -0.08);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', 2.40, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', 2.40, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', -1.40, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', -1.40, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_BallSHJnt', 0.08, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_BallSHJnt', 0.08, 0, 0);

        // Hind legs tucked cleanly outside her flanks resting flat on wood
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', 1.18, 0, 0.34);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', 1.18, 0, -0.34);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -2.05, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -2.05, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', 1.38, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', 1.38, 0, 0);
        setTargetBone('Wolf_l_HindLeg_AnkleSHJnt', -0.36, 0, 0);
        setTargetBone('Wolf_r_HindLeg_AnkleSHJnt', -0.36, 0, 0);

        // Tail resting flat along the oak windowsill with calm garden-watching tip twitch
        const wag = Math.sin(time * 1.1) * 0.07;
        setTargetBone('Wolf_Tail_01_02SHJnt', -0.62 + wag * 0.3, 0, -0.10);
        setTargetBone('Wolf_Tail_01_03SHJnt', -0.74 + wag * 0.6, 0, 0.08);
        setTargetBone('Wolf_Tail_01_04SHJnt', -0.68 + wag * 0.9, 0, 0.04);
        setTargetBone('Wolf_Tail_01_05SHJnt', -0.54 + wag * 1.2, 0, 0.02);
      } else if (activity === 'sleeping') {
        // REAL SLEEPING CAT CINNAMON-ROLL DONUT (3-angle visually verified):
        // Tight 160° horizontal curl dead-center inside the braided cushion, chin nestled onto paws,
        // tail wrapped all the way around to her nose!
        tgtPivotX = -0.43;
        tgtPivotY = -0.41;
        tgtPivotZ = 0.11;
        tgtPivotPitch = -0.08;
        tgtPivotRoll = -0.14;

        const sleepBreath = Math.sin(time * 1.25) * 0.018;
        setTargetBone('Wolf_Spine_01SHJnt', -0.02, 0.02, 0.36);
        setTargetBone('Wolf_Spine_02SHJnt', -0.02 + sleepBreath, 0.02, 0.44);
        setTargetBone('Wolf_Spine_03SHJnt', 0.04 - sleepBreath, 0.02, -0.46);
        setTargetBone('Wolf_Spine_04SHJnt', 0.06, 0.02, -0.44);
        setTargetBone('Wolf_Spine_TopSHJnt', 0.08, 0.02, -0.36);

        // Front paws tucked completely flat at belly level right underneath her lowered chin
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', -1.04, 0, 0.16);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', -1.04, 0, -0.08);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', 2.62, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', 2.58, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', -1.52, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', -1.50, 0, 0);

        // Hind legs tucked completely flat beside her flanks
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', 1.18, 0, 0.32);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', 1.18, 0, -0.32);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -2.06, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -2.04, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', 1.40, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', 1.38, 0, 0);
        setTargetBone('Wolf_l_HindLeg_AnkleSHJnt', -0.38, 0, 0);
        setTargetBone('Wolf_r_HindLeg_AnkleSHJnt', -0.36, 0, 0);

        // Tail wrapped forward on the same side to close the cozy sleeping donut!
        const sleepSwish = Math.sin(time * 0.55) * 0.025;
        setTargetBone('Wolf_Tail_01_02SHJnt', 0.72 + sleepSwish, 0, -0.14);
        setTargetBone('Wolf_Tail_01_03SHJnt', 0.86 + sleepSwish, 0, 0.04);
        setTargetBone('Wolf_Tail_01_04SHJnt', 0.84 + sleepSwish, 0, 0.04);
        setTargetBone('Wolf_Tail_01_05SHJnt', 0.74 + sleepSwish * 1.4, 0, 0.02);
      } else if (activity === 'rolled') {
        // REAL FELINE "BELLY-TRAP TWIST" (3-angle visually verified):
        // Hips & lower hind leg grounded comfortably on her side (~102°), smooth helical spine twist
        // opens her warm golden chest & tummy up toward the viewer, limp cute bunny paws folded over chest!
        tgtPivotX = 0.15;
        tgtPivotY = -0.35;
        tgtPivotZ = 0.02;
        tgtPivotPitch = 0.02;
        tgtPivotRoll = 1.78;

        const tummyBreath = Math.sin(time * 1.55) * 0.016;
        setTargetBone('Wolf_Spine_01SHJnt', -0.02, 0.18, 0.10);
        setTargetBone('Wolf_Spine_02SHJnt', -0.02 + tummyBreath, 0.22, 0.12);
        setTargetBone('Wolf_Spine_03SHJnt', 0.02 - tummyBreath, 0.22, -0.12);
        setTargetBone('Wolf_Spine_04SHJnt', 0.02, 0.20, -0.10);
        setTargetBone('Wolf_Spine_TopSHJnt', 0.02, 0.16, -0.06);

        // Adorable limp relaxed "bunny / T-rex paws" tucked softly over her chest (happy knead when petted!)
        const pawWig = Math.sin(time * 1.8) * 0.06 + (purrTimer > 0 ? Math.sin(time * 6.8) * 0.18 : 0);
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', 0.58 + pawWig * 0.28, 0, -0.04);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', 0.36 - pawWig * 0.28, 0, 0.10);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', -1.88 + pawWig * 0.35, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', -1.62 - pawWig * 0.35, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', -0.72 - pawWig * 0.3, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', -0.58 + pawWig * 0.3, 0, 0);

        // Lower hind leg resting comfortably ON cushion, upper hind leg lazily bent & open!
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', 0.96, 0, 0.38);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', 0.68, 0, -0.06);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -1.56, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -1.16, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', 0.98, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', 0.72, 0, 0);
        setTargetBone('Wolf_l_HindLeg_AnkleSHJnt', -0.36, 0, 0);
        setTargetBone('Wolf_r_HindLeg_AnkleSHJnt', -0.24, 0, 0);

        // Tail draped horizontally flat along the cushion with lazy curling tip twitch
        const tipTwitch = Math.sin(time * 1.65) * 0.10;
        setTargetBone('Wolf_Tail_01_02SHJnt', 0.16, 0, 0.44);
        setTargetBone('Wolf_Tail_01_03SHJnt', 0.12, 0, 0.56);
        setTargetBone('Wolf_Tail_01_04SHJnt', 0.06, 0, 0.46 + tipTwitch * 0.7);
        setTargetBone('Wolf_Tail_01_05SHJnt', 0.02, 0, 0.34 + tipTwitch);
      } else if (isWalking) {
        // Fluid 4-beat feline walk cycle (hind-left -> front-left -> hind-right -> front-right)
        const pHL = walkPhase;
        const pFL = walkPhase - 0.85;
        const pHR = walkPhase + Math.PI;
        const pFR = walkPhase + Math.PI - 0.85;
        const stride = 0.26;
        const lift = (ph: number) => Math.max(0, -Math.cos(ph));

        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', Math.sin(pFL) * stride, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', -lift(pFL) * 0.38, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', lift(pFL) * 0.32, 0, 0);

        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', Math.sin(pFR) * stride, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', -lift(pFR) * 0.38, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', lift(pFR) * 0.32, 0, 0);

        setTargetBone('Wolf_l_HindLeg_HipSHJnt', Math.sin(pHL) * stride * 0.9, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -lift(pHL) * 0.32, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', lift(pHL) * 0.24, 0, 0);

        setTargetBone('Wolf_r_HindLeg_HipSHJnt', Math.sin(pHR) * stride * 0.9, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -lift(pHR) * 0.32, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', lift(pHR) * 0.24, 0, 0);

        // Gentle feline hip/shoulder lateral sway & raised happy curved tail
        const sway = Math.sin(walkPhase) * 0.04;
        setTargetBone('Wolf_Spine_02SHJnt', 0, 0, sway);
        setTargetBone('Wolf_Spine_03SHJnt', 0, 0, -sway);
        const wag = Math.sin(time * 2.1) * 0.09;
        setTargetBone('Wolf_Tail_01_02SHJnt', wag * 0.5, 0, 0.38);
        setTargetBone('Wolf_Tail_01_03SHJnt', wag * 0.8, 0, 0.24);
        setTargetBone('Wolf_Tail_01_04SHJnt', wag * 1.1, 0, 0.08);
        setTargetBone('Wolf_Tail_01_05SHJnt', wag * 1.2, 0, -0.06);
      } else {
        // Standing alert watching fish with relaxed curved tail
        const wag = Math.sin(time * 1.45) * 0.09;
        setTargetBone('Wolf_Tail_01_02SHJnt', wag * 0.6, 0, 0.18);
        setTargetBone('Wolf_Tail_01_03SHJnt', wag * 0.9, 0, 0.12);
        setTargetBone('Wolf_Tail_01_04SHJnt', wag * 1.1, 0, 0.06);
        setTargetBone('Wolf_Tail_01_05SHJnt', wag * 1.2, 0, 0.02);
      }

      // 5. Head & Neck Expressive Tracking for Every Pose!
      let targetYaw = Math.sin(time * 0.45) * 0.14;
      let targetPitch = Math.sin(time * 0.35) * 0.05;
      let baseNeckRoll = 0;

      if (!hopping) {
        if ((activity === 'watching' || activity === 'standing') && fishTarget) {
          catRoot.updateMatrixWorld(true);
          _invMat.copy(catRoot.matrixWorld).invert();
          _localFish.copy(fishTarget).applyMatrix4(_invMat);
          const forwardD = Math.max(0.45, _localFish.z);
          const dx = _localFish.x;
          const dy = _localFish.y - (activity === 'watching' ? 0.96 : 0.96);
          targetYaw = THREE.MathUtils.clamp(Math.atan2(dx, forwardD), -0.44, 0.44);
          // Compensate for proud upright sit spine curve so Potato looks level into the aquarium!
          const pitchBias = activity === 'watching' ? 0.40 : 0.0;
          targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, forwardD)) + pitchBias, -0.14, 0.56);
        } else if (activity === 'watching') {
          targetYaw = Math.sin(time * 0.45) * 0.14;
          targetPitch = 0.40 + Math.sin(time * 0.35) * 0.04;
        } else if (activity === 'windowsill') {
          // Gaze out right (-Y) through the sunlit window at the 3D garden!
          targetYaw = -0.52 + Math.sin(time * 0.36) * 0.14;
          targetPitch = -0.08 + Math.cos(time * 0.28) * 0.06;
        } else if (activity === 'sleeping') {
          // Head lowered & curled warmly left right onto her tucked front paws
          targetYaw = 0.92;
          targetPitch = 0.82;
          baseNeckRoll = 0.36;
        } else if (activity === 'rolled') {
          // Head resting softly tilted on cushion looking lazily toward the viewer
          targetYaw = -0.46 + Math.sin(time * 0.48) * 0.09;
          targetPitch = 0.28 + Math.cos(time * 0.38) * 0.05;
          baseNeckRoll = -0.34;
        }
      }

      curHeadYaw = THREE.MathUtils.lerp(curHeadYaw, targetYaw, clampedDt * 3.6);
      curHeadPitch = THREE.MathUtils.lerp(curHeadPitch, targetPitch, clampedDt * 3.6);
      const purrRoll = purrTimer > 0 ? Math.sin(time * 4.8) * 0.18 : 0;

      setTargetBone('Wolf_Neck_01SHJnt', curHeadPitch * 0.48, curHeadYaw * 0.48, (baseNeckRoll + purrRoll) * 0.46);
      setTargetBone('Wolf_Neck_02SHJnt', curHeadPitch * 0.52, curHeadYaw * 0.52, (baseNeckRoll + purrRoll) * 0.54);

      // 6. Smoothly Damp Pivot Transforms + ALL 28 Skeletal Bones (Silky Organic Transitions!)
      const pivotSmooth = 1 - Math.exp(-clampedDt * 3.2);
      const boneSmooth = 1 - Math.exp(-clampedDt * (isWalking ? 10.0 : 3.8));
      const walkBob = isWalking ? Math.abs(Math.sin(walkPhase)) * 0.012 : 0;
      const breath = Math.sin(time * (activity === 'sleeping' ? 1.25 : 1.9));

      curPivotX = THREE.MathUtils.lerp(curPivotX, tgtPivotX, pivotSmooth);
      curPivotY = THREE.MathUtils.lerp(curPivotY, tgtPivotY, pivotSmooth);
      curPivotZ = THREE.MathUtils.lerp(curPivotZ, tgtPivotZ, pivotSmooth);
      curPivotPitch = THREE.MathUtils.lerp(curPivotPitch, tgtPivotPitch, pivotSmooth);
      curPivotRoll = THREE.MathUtils.lerp(curPivotRoll, tgtPivotRoll, pivotSmooth);

      // Natural weight-shift lift while rolling onto/off her back or rising from a curl (zero mid-transition floor clip!)
      const rollDelta = Math.abs(tgtPivotRoll - curPivotRoll);
      const pitchDelta = Math.abs(tgtPivotPitch - curPivotPitch);
      const transitionAmt = Math.min(1, rollDelta * 0.65 + pitchDelta * 1.1);
      const transitionLift = hopping ? 0 : Math.sin(transitionAmt * Math.PI * 0.5) * 0.14;

      modelPivot.position.set(curPivotX, curPivotY + walkBob + transitionLift, curPivotZ);
      bodyPivot.rotation.set(curPivotPitch, 0, curPivotRoll);
      bodyPivot.scale.set(
        1.0 + breath * 0.008,
        1.0 + breath * 0.013,
        1.0 + breath * 0.005
      );

      // Update hitbox center smoothly for low/curled vs upright poses
      hitMesh.position.y = activity === 'sleeping' || activity === 'rolled' || activity === 'windowsill' ? 0.30 : 0.54;

      if (rigLoaded) {
        for (const name of CONTROLLED_BONES) {
          applySmoothedBoneDelta(name, boneSmooth);
        }
      }

      // 7. Occasional sleepy rising motes when Potato is sleeping
      if (activity === 'sleeping' && !hopping) {
        zzzTimer -= clampedDt;
        if (zzzTimer <= 0) {
          zzzTimer = 2.4 + Math.random() * 1.4;
          for (let i = 6; i < purrMotes.length; i++) {
            const zm = purrMotes[i];
            if (zm.life <= 0) {
              zm.life = 1.0;
              zm.mesh.visible = true;
              zm.mesh.position.set(
                catRoot.position.x + 0.05,
                catRoot.position.y + 0.55,
                catRoot.position.z + 0.12
              );
              zm.vel.set(0.05, 0.16, 0.02);
              break;
            }
          }
        }
      }

      // 8. Update floating purr sparkles & sleepy motes
      for (const pm of purrMotes) {
        if (pm.life <= 0) continue;
        pm.life -= clampedDt * 0.65;
        if (pm.life <= 0) {
          pm.mesh.visible = false;
          continue;
        }
        pm.mesh.position.addScaledVector(pm.vel, clampedDt);
        pm.mesh.position.x += Math.sin(time * 4.0 + pm.life * 6.0) * 0.002;
        pm.mesh.rotation.y += clampedDt * 3.0;
        const sc = Math.sin(pm.life * Math.PI) * 1.15;
        pm.mesh.scale.setScalar(Math.max(0.01, sc));
      }
    },
  };
}
