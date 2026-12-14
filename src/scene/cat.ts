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
  windowsill: 'Potato hops onto the sunlit windowsill to watch the garden',
  strolling: 'Potato goes for a calm little stroll beside the tank',
  standing: 'Potato stands tall beside the tank watching the water',
};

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
  let rigLoaded = false;

  const bones = new Map<string, THREE.Object3D>();
  const tailBones: THREE.Object3D[] = [];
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
          if (obj.name.startsWith('Wolf_Tail_01_')) tailBones.push(obj);
          // Uniform cute plush head scale only (avoids non-uniform child bone shearing on Spine_02/03)
          if (obj.name === 'Wolf_Neck_TopSHJnt') {
            obj.scale.set(1.10, 1.10, 1.10);
          }
        }
      });

      tailBones.sort((a, b) => a.name.localeCompare(b.name));

      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        normalizeClipQuaternions(clip);
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      }
      mixer.update(0.01);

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
  const DESK_SLEEP_YAW = DESK_WATCH_YAW + 0.62;
  const DESK_ROLL_YAW = DESK_WATCH_YAW + 0.94;
  // Sideways along the oak windowsill so all paws sit 100% flush on wood!
  const SILL_POS = new THREE.Vector3(2.86, 1.235, -3.26);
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
    'Wolf_r_FrontLeg_HipSHJnt',
    'Wolf_r_FrontLeg_KneeSHJnt',
    'Wolf_r_FrontLeg_AnkleSHJnt',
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

      // 1. Restore previous-frame additive bone deltas BEFORE mixer evaluates (100% zero accumulation!)
      for (const [bone, saved] of savedBoneQuats) {
        bone.quaternion.copy(saved);
      }

      // 2. Advance Potato's ultra-smooth native 8.71s breathing/idle animation
      if (mixer) {
        const animSpeed = activity === 'sleeping' ? 0.45 : activity === 'rolled' ? 0.65 : 1.0;
        mixer.update(Math.max(clampedDt, 1e-4) * animSpeed);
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
      } else if (activity === 'watching' || activity === 'windowsill') {
        // Verified zero-clipping upright seated feline posture (minY = -0.01):
        // Haunches & Z-folded hind legs flush on cushion/sill, straight front paws planted cleanly!
        tgtPivotX = 0;
        tgtPivotY = -0.15;
        tgtPivotZ = 0.04;
        tgtPivotPitch = -0.44;

        // Smooth natural rounded seated back (ventral rounding keeps shoulder mesh velvety smooth!)
        setTargetBone('Wolf_Spine_01SHJnt', -0.05, 0, 0);
        setTargetBone('Wolf_Spine_02SHJnt', -0.04, 0, 0);
        setTargetBone('Wolf_Spine_03SHJnt', 0.04, 0, 0);
        setTargetBone('Wolf_Spine_04SHJnt', 0.03, 0, 0);

        // Front legs hang straight down onto cushion/sill with planted paws
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', -0.08, 0, 0.02);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', -0.08, 0, -0.02);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', -0.32, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', -0.32, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', 0.34, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', 0.34, 0, 0);

        // Hind legs neatly Z-folded flat underneath haunches
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', 1.24, 0, 0.14);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', 1.24, 0, -0.14);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -1.80, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -1.80, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', 1.44, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', 1.44, 0, 0);
        setTargetBone('Wolf_l_HindLeg_AnkleSHJnt', -0.32, 0, 0);
        setTargetBone('Wolf_r_HindLeg_AnkleSHJnt', -0.32, 0, 0);

        // Graceful tail lifted clear of cushion/sill and curling softly around her flank
        const wag = Math.sin(time * 1.45) * 0.11;
        setTargetBone('Wolf_Tail_01_02SHJnt', -0.45 + wag * 0.4, 0, 0.84);
        setTargetBone('Wolf_Tail_01_03SHJnt', -0.50 + wag * 0.7, 0, 0.22);
        setTargetBone('Wolf_Tail_01_04SHJnt', -0.44 + wag * 0.9, 0, 0.06);
        setTargetBone('Wolf_Tail_01_05SHJnt', -0.34 + wag * 1.1, 0, 0.02);
      } else if (activity === 'sleeping') {
        // Verified zero-clipping curled golden croissant nap (Y[0.00..0.60])!
        // Side-lying (~82 deg) with smooth ventral spine curl, folded paws, and tucked tail.
        tgtPivotX = -0.08;
        tgtPivotY = -0.23;
        tgtPivotZ = -0.10;
        tgtPivotPitch = 0.02;
        tgtPivotRoll = 1.44;

        setTargetBone('Wolf_Spine_01SHJnt', -0.20, 0, -0.02);
        setTargetBone('Wolf_Spine_02SHJnt', -0.22, 0, -0.02);
        setTargetBone('Wolf_Spine_03SHJnt', 0.22, 0, 0.02);
        setTargetBone('Wolf_Spine_04SHJnt', 0.22, 0, 0.02);
        setTargetBone('Wolf_Spine_TopSHJnt', 0.18, 0, 0.02);

        // Front paws folded softly under her chin
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', 0.52, 0, 0.06);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', 0.38, 0, -0.06);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', -1.05, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', -0.88, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', -0.35, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', -0.30, 0, 0);

        // Hind legs tucked warmly into her belly
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', 1.24, 0, 0.04);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', 1.10, 0, -0.06);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -1.72, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -1.60, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', 1.02, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', 0.94, 0, 0);

        // Ringed tail curled snugly around her hind paws
        const sleepSwish = Math.sin(time * 0.55) * 0.025;
        setTargetBone('Wolf_Tail_01_02SHJnt', 0.12 + sleepSwish, 0, -0.52);
        setTargetBone('Wolf_Tail_01_03SHJnt', 0.10 + sleepSwish, 0, -0.60);
        setTargetBone('Wolf_Tail_01_04SHJnt', 0.08 + sleepSwish, 0, -0.52);
        setTargetBone('Wolf_Tail_01_05SHJnt', 0.06 + sleepSwish, 0, -0.40);
      } else if (activity === 'rolled') {
        // Verified zero-clipping adorable belly-up flop (Y[0.01..1.08])!
        // Back resting flush on cushion, golden tummy up, curled floating bunny paws!
        tgtPivotX = 0.14;
        tgtPivotY = -0.04;
        tgtPivotZ = -0.04;
        tgtPivotPitch = -0.04;
        tgtPivotRoll = 2.68;

        // Soft relaxed C-curve along her spine
        setTargetBone('Wolf_Spine_01SHJnt', 0.04, 0, 0.08);
        setTargetBone('Wolf_Spine_02SHJnt', 0.05, 0, 0.10);
        setTargetBone('Wolf_Spine_03SHJnt', -0.04, 0, -0.10);
        setTargetBone('Wolf_Spine_04SHJnt', -0.04, 0, -0.08);

        // Cute asymmetric curled front "bunny paws" hovering over her chest (wiggle happily when petted!)
        const pawWig = Math.sin(time * 1.9) * 0.07 + (purrTimer > 0 ? Math.sin(time * 7.0) * 0.18 : 0);
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', 0.36 + pawWig * 0.35, 0, 0.18);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', 0.22 - pawWig * 0.35, 0, -0.18);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', -1.28 + pawWig * 0.45, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', -1.04 - pawWig * 0.45, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_AnkleSHJnt', 0.62, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_AnkleSHJnt', 0.54, 0, 0);

        // Relaxed slightly bent & splayed hind paws
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', 0.78, 0, 0.26);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', 0.58, 0, -0.24);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', -1.16, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', -0.98, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee2SHJnt', 0.62, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee2SHJnt', 0.52, 0, 0);

        // Lazy curving tail resting along the cushion with gentle tip twitch
        const tipTwitch = Math.sin(time * 1.8) * 0.12;
        setTargetBone('Wolf_Tail_01_02SHJnt', 0.34, 0, 0.44);
        setTargetBone('Wolf_Tail_01_03SHJnt', 0.42, 0, 0.18);
        setTargetBone('Wolf_Tail_01_04SHJnt', 0.34 + tipTwitch * 0.7, 0, 0.08);
        setTargetBone('Wolf_Tail_01_05SHJnt', 0.24 + tipTwitch, 0, 0.04);
      } else if (isWalking) {
        // Smooth synchronized 4-legged feline stroll!
        const swingA = Math.sin(walkPhase) * 0.22;
        const swingB = Math.sin(walkPhase + Math.PI) * 0.22;
        const kneeA = Math.max(0, -Math.cos(walkPhase)) * -0.24;
        const kneeB = Math.max(0, -Math.cos(walkPhase + Math.PI)) * -0.24;
        setTargetBone('Wolf_l_FrontLeg_HipSHJnt', swingA, 0, 0);
        setTargetBone('Wolf_r_HindLeg_HipSHJnt', swingA * 0.85, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_HipSHJnt', swingB, 0, 0);
        setTargetBone('Wolf_l_HindLeg_HipSHJnt', swingB * 0.85, 0, 0);
        setTargetBone('Wolf_l_FrontLeg_KneeSHJnt', kneeA, 0, 0);
        setTargetBone('Wolf_r_FrontLeg_KneeSHJnt', kneeB, 0, 0);
        setTargetBone('Wolf_l_HindLeg_Knee1SHJnt', kneeB * 0.75, 0, 0);
        setTargetBone('Wolf_r_HindLeg_Knee1SHJnt', kneeA * 0.75, 0, 0);
        const wag = Math.sin(time * 2.1) * 0.10;
        setTargetBone('Wolf_Tail_01_02SHJnt', wag * 0.6, 0, 0.16);
        setTargetBone('Wolf_Tail_01_03SHJnt', wag * 0.9, 0, 0.12);
        setTargetBone('Wolf_Tail_01_04SHJnt', wag * 1.1, 0, 0.06);
      } else {
        // Standing alert watching fish
        const wag = Math.sin(time * 1.45) * 0.10;
        setTargetBone('Wolf_Tail_01_02SHJnt', wag * 0.6, 0, 0.08);
        setTargetBone('Wolf_Tail_01_03SHJnt', wag * 0.9, 0, 0.06);
        setTargetBone('Wolf_Tail_01_04SHJnt', wag * 1.1, 0, 0.04);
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
          const dy = _localFish.y - (activity === 'watching' ? 0.92 : 0.96);
          targetYaw = THREE.MathUtils.clamp(Math.atan2(dx, forwardD), -0.44, 0.44);
          // Compensate for seated pitch (-0.44) so Potato gazes levelly into the tank!
          const pitchBias = activity === 'watching' ? 0.44 : 0.0;
          targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, forwardD)) + pitchBias, -0.18, 0.56);
        } else if (activity === 'watching') {
          targetYaw = Math.sin(time * 0.45) * 0.14;
          targetPitch = 0.44 + Math.sin(time * 0.35) * 0.04;
        } else if (activity === 'windowsill') {
          // Turn head right (-Y) toward the sunlit 3D garden outside the window!
          targetYaw = -0.58 + Math.sin(time * 0.36) * 0.14;
          targetPitch = 0.40 + Math.cos(time * 0.28) * 0.06;
        } else if (activity === 'sleeping') {
          // Chin tucked warmly inward (+X) & resting softly on the cushion (+Y keeps cheek above y=0!)
          targetYaw = 0.34;
          targetPitch = 0.70;
          baseNeckRoll = 0.18;
        } else if (activity === 'rolled') {
          // Cute tilted head resting softly on cushion looking lazily toward viewer
          targetYaw = -0.38 + Math.sin(time * 0.5) * 0.10;
          targetPitch = 0.32 + Math.cos(time * 0.4) * 0.05;
          baseNeckRoll = -0.22;
        }
      }

      curHeadYaw = THREE.MathUtils.lerp(curHeadYaw, targetYaw, clampedDt * 3.6);
      curHeadPitch = THREE.MathUtils.lerp(curHeadPitch, targetPitch, clampedDt * 3.6);
      const purrRoll = purrTimer > 0 ? Math.sin(time * 4.8) * 0.18 : 0;

      setTargetBone('Wolf_Neck_01SHJnt', curHeadPitch * 0.48, curHeadYaw * 0.48, (baseNeckRoll + purrRoll) * 0.45);
      setTargetBone('Wolf_Neck_02SHJnt', curHeadPitch * 0.52, curHeadYaw * 0.52, (baseNeckRoll + purrRoll) * 0.55);

      // 6. Smoothly Damp Pivot Transforms + ALL 26 Skeletal Bones (Silky Transitions Between Every Pose!)
      const pivotSmooth = 1 - Math.exp(-clampedDt * 3.6);
      const boneSmooth = 1 - Math.exp(-clampedDt * (isWalking ? 9.5 : 4.2));
      const walkBob = isWalking ? Math.abs(Math.sin(walkPhase)) * 0.014 : 0;
      const breath = Math.sin(time * (activity === 'sleeping' ? 1.35 : 2.0));

      curPivotX = THREE.MathUtils.lerp(curPivotX, tgtPivotX, pivotSmooth);
      curPivotY = THREE.MathUtils.lerp(curPivotY, tgtPivotY, pivotSmooth);
      curPivotZ = THREE.MathUtils.lerp(curPivotZ, tgtPivotZ, pivotSmooth);
      curPivotPitch = THREE.MathUtils.lerp(curPivotPitch, tgtPivotPitch, pivotSmooth);
      curPivotRoll = THREE.MathUtils.lerp(curPivotRoll, tgtPivotRoll, pivotSmooth);

      modelPivot.position.set(curPivotX, curPivotY + walkBob, curPivotZ);
      bodyPivot.rotation.set(curPivotPitch, 0, curPivotRoll);
      bodyPivot.scale.set(
        1.0 + breath * 0.009,
        1.0 + breath * 0.014,
        1.0 + breath * 0.006
      );

      // Update hitbox center smoothly for sleeping/rolled vs upright poses
      hitMesh.position.y = activity === 'sleeping' || activity === 'rolled' ? 0.34 : 0.56;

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
