import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type CatActivity = 'watching' | 'strolling' | 'napping' | 'windowsill';

export interface CatRig {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  getActivity: () => CatActivity;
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

/**
 * Woven cozy desk cushion / cat mat texture with warm cream & terracotta braided rings.
 */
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

/**
 * Loads and animates **Potato**, a smooth 5,351-vertex, 39-bone fully rigged orange-and-white
 * tabby cat ("Bicolor Cat" / "Fripouille", CC-BY 4.0) with whiskers, expressive olive eyes,
 * and a native 8.71-second lifelike breathing/idle animation.
 *
 * Potato watches your fish swim (tracking them with his real rigged Neck bones!), takes gentle
 * 4-legged strolls beside the glass, settles into a cozy doze on his braided cushion, or perches
 * on the sunlit windowsill to admire the painted landscapes outside.
 */
export function createCozyCat(): CatRig {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];

  // 1. Cozy braided round cat cushion sized cleanly for full house-cat Potato beside the tank!
  //    Tank spans x in [-1.2, 1.2], Lamp is at (2.25, -1.55), Desk extends to x=+4.9, z=+2.9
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

  // 2. Rigged Cat Root + Click Hitbox
  const catRoot = new THREE.Group();
  catRoot.position.set(matCenter.x, 0.062, matCenter.z);
  group.add(catRoot);

  const modelPivot = new THREE.Group();
  catRoot.add(modelPivot);

  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.58, 0.14);
  hitMesh.userData.cat = true;
  hitMesh.userData.skipOutline = true;
  catRoot.add(hitMesh);
  pickables.push(hitMesh);

  // Skeletal animation state
  let mixer: THREE.AnimationMixer | null = null;
  let rigLoaded = false;

  // Key rig bones (39-bone quadruped skeleton)
  let boneNeck1: THREE.Object3D | null = null;
  let boneNeck2: THREE.Object3D | null = null;
  let boneLFHip: THREE.Object3D | null = null;
  let boneRFHip: THREE.Object3D | null = null;
  let boneLHHip: THREE.Object3D | null = null;
  let boneRHHip: THREE.Object3D | null = null;
  let boneLFKnee: THREE.Object3D | null = null;
  let boneRFKnee: THREE.Object3D | null = null;
  let boneLHKnee: THREE.Object3D | null = null;
  let boneRHKnee: THREE.Object3D | null = null;
  const tailBones: THREE.Object3D[] = [];
  const savedBoneQuats = new Map<THREE.Object3D, THREE.Quaternion>();

  /**
   * Aligns consecutive quaternion keyframes into the same hemisphere (dot >= 0)
   * so slerp never spins a joint the long way around.
   */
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

  // Load real-life Potato's hand-painted golden-ginger UV coat (sage-green eyes + freckled pink nose!)
  const texLoader = new THREE.TextureLoader();
  const potatoCoatTex = texLoader.load('./textures/potato_coat.jpg');
  potatoCoatTex.colorSpace = THREE.SRGBColorSpace;
  potatoCoatTex.flipY = false; // glTF UV orientation!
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

          // Strictly skip ink outline on fine whiskers/brow hairs so zero dotted ink specks appear!
          if (isWhiskers) {
            mesh.userData.skipOutline = true;
          }

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const updatedMats = mats.map((m) => {
            const sm = m as THREE.MeshStandardMaterial;
            if (!sm || !sm.isMeshStandardMaterial) return m;
            if (isWhiskers) {
              // Clone whisker material so setting transparency NEVER makes Potato's body translucent!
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
            // Body & eye materials: 100% solid opaque with Potato's painted golden-ginger coat & sage-green eyes!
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

        if (obj.name === 'Wolf_Neck_01SHJnt') boneNeck1 = obj;
        else if (obj.name === 'Wolf_Neck_02SHJnt') boneNeck2 = obj;
        else if (obj.name === 'Wolf_Neck_TopSHJnt') {
          // Subtly rounder, cuter head proportions to match Stillwater's charming diorama style!
          obj.scale.set(1.11, 1.09, 1.11);
        } else if (obj.name === 'Wolf_Spine_02SHJnt' || obj.name === 'Wolf_Spine_03SHJnt') {
          // Gently plumper cozy torso worthy of the name Potato!
          obj.scale.set(1.06, 1.08, 1.05);
        } else if (obj.name === 'Wolf_l_FrontLeg_HipSHJnt') boneLFHip = obj;
        else if (obj.name === 'Wolf_r_FrontLeg_HipSHJnt') boneRFHip = obj;
        else if (obj.name === 'Wolf_l_HindLeg_HipSHJnt') boneLHHip = obj;
        else if (obj.name === 'Wolf_r_HindLeg_HipSHJnt') boneRHHip = obj;
        else if (obj.name === 'Wolf_l_FrontLeg_KneeSHJnt') boneLFKnee = obj;
        else if (obj.name === 'Wolf_r_FrontLeg_KneeSHJnt') boneRFKnee = obj;
        else if (obj.name === 'Wolf_l_HindLeg_Knee1SHJnt') boneLHKnee = obj;
        else if (obj.name === 'Wolf_r_HindLeg_Knee1SHJnt') boneRHKnee = obj;
        else if (obj.name.startsWith('Wolf_Tail_01_')) tailBones.push(obj);
      });

      tailBones.sort((a, b) => a.name.localeCompare(b.name));

      // Play Potato's smooth native 8.71s breathing/idle animation immediately
      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        normalizeClipQuaternions(clip);
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      }
      mixer.update(0.01);

      // Measure exact posed bounding box -> proper adult house-cat scale (~1.18 tall, ~2.4x the mug!)
      // with all four paws seated flush at y = 0!
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const targetHeight = 1.18;
      const sc = size.y > 1e-4 ? targetHeight / size.y : 3.1;
      model.scale.multiplyScalar(sc);
      model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);

      modelPivot.add(model);
      rigLoaded = true;
    },
    undefined,
    (err) => {
      console.warn('Could not load Potato cat model:', err);
    }
  );

  // 3. Floating Purr Sparkles & Dreamy Napping Motes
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
        catRoot.position.y + 0.96 + Math.random() * 0.24,
        catRoot.position.z + (Math.random() - 0.5) * 0.35
      );
      pm.vel.set((Math.random() - 0.5) * 0.16, 0.32 + Math.random() * 0.18, (Math.random() - 0.5) * 0.12);
    }
  }

  // 4. Potato's Cozy Life State Machine (Full House-Cat Scale — ZERO Clipping!)
  const DESK_WATCH_POS = new THREE.Vector3(matCenter.x, 0.062, matCenter.z);
  const DESK_WATCH_YAW = Math.atan2(0.0 - matCenter.x, 0.0 - matCenter.z); // Facing straight at the aquarium!
  const DESK_NAP_YAW = DESK_WATCH_YAW + 0.34;
  // On the sunlit oak windowsill, perch SIDEWAYS along the sill so all four paws sit 100% flush on wood!
  const SILL_POS = new THREE.Vector3(2.86, 1.235, -3.26);
  const SILL_YAW = -Math.PI * 0.5 + 0.06; // Body parallel to sill, head turned out toward the 3D garden!

  // Safe clip-free desk stroll waypoints strictly clear of tank glass (x=1.2), lamp (z=-1.23) & edges
  const STROLL_POINTS = [
    new THREE.Vector3(2.65, 0.004, 1.48),
    new THREE.Vector3(3.38, 0.004, 0.96),
    new THREE.Vector3(2.74, 0.004, 0.22),
    DESK_WATCH_POS.clone(),
  ];

  let activity: CatActivity = 'watching';
  let stateTimer = 30;
  let purrTimer = 0;
  let zzzTimer = 1.2;
  let strollIdx = 0;
  let walkPhase = 0;
  const strollTarget = new THREE.Vector3().copy(DESK_WATCH_POS);

  let curHeadYaw = 0;
  let curHeadPitch = 0;
  let napBlend = 0;

  function setActivity(next: CatActivity) {
    activity = next;
    if (next === 'watching') {
      catRoot.position.copy(DESK_WATCH_POS);
      catRoot.rotation.set(0, DESK_WATCH_YAW, 0);
      hitMesh.position.set(0, 0.58, 0.14);
      stateTimer = 28 + Math.random() * 16;
    } else if (next === 'strolling') {
      strollIdx = (strollIdx + 1) % STROLL_POINTS.length;
      strollTarget.copy(STROLL_POINTS[strollIdx]);
      if (catRoot.position.y > 0.5) {
        catRoot.position.copy(DESK_WATCH_POS);
      }
      hitMesh.position.set(0, 0.58, 0.14);
      stateTimer = 10;
    } else if (next === 'napping') {
      catRoot.position.copy(DESK_WATCH_POS);
      catRoot.rotation.set(0, DESK_NAP_YAW, 0);
      hitMesh.position.set(0, 0.42, 0.10);
      stateTimer = 34 + Math.random() * 18;
    } else {
      catRoot.position.copy(SILL_POS);
      catRoot.rotation.set(0, SILL_YAW, 0);
      hitMesh.position.set(0, 0.58, 0.14);
      stateTimer = 26 + Math.random() * 14;
    }
  }

  setActivity('watching');

  const _localFish = new THREE.Vector3();
  const _invMat = new THREE.Matrix4();
  const _deltaEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _deltaQuat = new THREE.Quaternion();

  function applyAdditiveBoneDelta(bone: THREE.Object3D | null, rotX: number, rotY: number, rotZ: number) {
    if (!bone) return;
    let saved = savedBoneQuats.get(bone);
    if (!saved) {
      saved = new THREE.Quaternion();
      savedBoneQuats.set(bone, saved);
    }
    saved.copy(bone.quaternion);
    _deltaEuler.set(rotX, rotY, rotZ, 'YXZ');
    _deltaQuat.setFromEuler(_deltaEuler);
    bone.quaternion.multiply(_deltaQuat);
  }

  return {
    group,
    pickables,
    getActivity() {
      return activity;
    },
    pet() {
      purrTimer = 2.8;
      spawnPurrBurst();
      if (activity === 'windowsill') {
        setActivity('watching');
        return { message: 'Potato hops down to the cushion to watch the fish!', activity };
      }
      if (activity === 'napping') {
        return { message: 'Potato purrs softly in her sleep beside the warm glass', activity };
      }
      return { message: 'Potato tilts her head and purrs happily while watching your fish!', activity };
    },
    cycleSpot() {
      const order: CatActivity[] = ['watching', 'strolling', 'napping', 'windowsill'];
      const next = order[(order.indexOf(activity) + 1) % order.length];
      setActivity(next);
      spawnPurrBurst();
      const labels: Record<CatActivity, string> = {
        watching: 'Potato watches the fish from her braided cushion',
        strolling: 'Potato goes for a calm little stroll beside the tank',
        napping: 'Potato settles in for a cozy doze beside the warm glass',
        windowsill: 'Potato perches on the sunlit windowsill to enjoy the view',
      };
      return { message: labels[next], activity: next };
    },
    update(time: number, dt: number, fishTarget: THREE.Vector3 | null) {
      const clampedDt = Math.min(dt, 0.05);

      // 1. Restore previous-frame additive bone deltas BEFORE mixer evaluates (100% zero accumulation!)
      for (const [bone, saved] of savedBoneQuats) {
        bone.quaternion.copy(saved);
      }

      // 2. Advance Potato's ultra-smooth native 8.71s breathing/idle animation
      if (mixer) {
        const animSpeed = activity === 'napping' ? 0.55 : 1.0;
        mixer.update(Math.max(clampedDt, 1e-4) * animSpeed);
      }

      if (purrTimer > 0) purrTimer = Math.max(0, purrTimer - clampedDt);

      // 3. Autonomous cozy life cycle
      stateTimer -= clampedDt;
      let isWalking = false;
      if (activity === 'strolling') {
        const dx = strollTarget.x - catRoot.position.x;
        const dz = strollTarget.z - catRoot.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.04) {
          isWalking = true;
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - catRoot.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          catRoot.rotation.y += diff * Math.min(1, clampedDt * 4.2);

          const step = Math.min(dist, clampedDt * 0.36);
          catRoot.position.x += (dx / dist) * step;
          catRoot.position.z += (dz / dist) * step;
          const distToMat = Math.hypot(catRoot.position.x - matCenter.x, catRoot.position.z - matCenter.z);
          const targetY = distToMat < 0.84 ? 0.062 : 0.004;
          catRoot.position.y = THREE.MathUtils.lerp(catRoot.position.y, targetY, clampedDt * 8.0);
          walkPhase += clampedDt * 6.2;
        } else {
          if (strollTarget.distanceTo(DESK_WATCH_POS) < 0.08) {
            setActivity(Math.random() < 0.55 ? 'watching' : 'napping');
          } else {
            strollTarget.copy(DESK_WATCH_POS);
          }
        }
      } else if (stateTimer <= 0) {
        if (activity === 'watching') {
          const r = Math.random();
          setActivity(r < 0.45 ? 'napping' : r < 0.78 ? 'strolling' : 'windowsill');
        } else {
          setActivity('watching');
        }
      }

      // 4. Smooth cozy doze/crouch blend on cushion (zero awkward limb flips!)
      const targetNap = activity === 'napping' ? 1 : 0;
      napBlend = THREE.MathUtils.lerp(napBlend, targetNap, clampedDt * 2.8);

      const walkBob = isWalking ? Math.abs(Math.sin(walkPhase)) * 0.012 : 0;
      const breath = Math.sin(time * (activity === 'napping' ? 1.4 : 2.0));
      modelPivot.position.y = walkBob - 0.055 * napBlend;
      modelPivot.scale.set(
        1.0 + 0.05 * napBlend + breath * 0.008,
        1.0 - 0.16 * napBlend + breath * 0.012,
        1.0 + 0.03 * napBlend
      );

      // 5. Verified Additive Quaternion Bone Controls (NEVER touches Euler bone.rotation!)
      if (rigLoaded) {
        // Neck_01 & Neck_02 verified axes: +Y = world UP (yaw), +X = world RIGHT (pitch: + down, - up), +Z = forward (roll)
        let targetYaw = Math.sin(time * 0.45) * 0.14;
        let targetPitch = Math.sin(time * 0.35) * 0.05;

        if (activity === 'watching' && fishTarget) {
          catRoot.updateMatrixWorld(true);
          _invMat.copy(catRoot.matrixWorld).invert();
          _localFish.copy(fishTarget).applyMatrix4(_invMat);
          // Model faces local +Z
          const forwardD = Math.max(0.45, _localFish.z);
          const dx = _localFish.x;
          const dy = _localFish.y - 0.92;
          targetYaw = THREE.MathUtils.clamp(Math.atan2(dx, forwardD), -0.44, 0.44);
          // Positive X rotation tilts +Z down, so negate dy to look UP at high fish!
          targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, forwardD)), -0.24, 0.24);
        } else if (activity === 'windowsill') {
          // Body sits sideways along the oak sill; turn head gracefully right (-Y) toward the open 3D window!
          targetYaw = -0.42 + Math.sin(time * 0.36) * 0.16;
          targetPitch = -0.04 + Math.cos(time * 0.28) * 0.07;
        } else if (activity === 'napping') {
          targetYaw = 0.22;
          targetPitch = 0.28; // Chin tucked peacefully downward for a cozy nap
        }

        curHeadYaw = THREE.MathUtils.lerp(curHeadYaw, targetYaw, clampedDt * 3.4);
        curHeadPitch = THREE.MathUtils.lerp(curHeadPitch, targetPitch, clampedDt * 3.4);
        const purrRoll = purrTimer > 0 ? Math.sin(time * 4.6) * 0.18 : 0;

        applyAdditiveBoneDelta(boneNeck1, curHeadPitch * 0.45, curHeadYaw * 0.45, purrRoll * 0.4);
        applyAdditiveBoneDelta(boneNeck2, curHeadPitch * 0.55, curHeadYaw * 0.55, purrRoll * 0.6);

        // Tail bones verified axes: +X = -UP (side-to-side swish), +Z = RIGHT (tail lift/drop)
        const tailSpeed = activity === 'watching' ? 1.55 : activity === 'napping' ? 0.5 : 1.2;
        const tailAmp = activity === 'watching' ? 0.11 : activity === 'napping' ? 0.02 : 0.08;
        for (let t = 0; t < tailBones.length; t++) {
          const wag = Math.sin(time * tailSpeed - t * 0.55) * tailAmp + 0.16 * napBlend;
          const lift = activity === 'watching' ? -0.05 : 0.04 * napBlend;
          applyAdditiveBoneDelta(tailBones[t], wag, 0, lift);
        }

        // Gentle synchronized 4-legged walking stride ONLY while strolling!
        if (isWalking) {
          const swingA = Math.sin(walkPhase) * 0.24;
          const swingB = Math.sin(walkPhase + Math.PI) * 0.24;
          const kneeA = Math.max(0, -Math.cos(walkPhase)) * 0.22;
          const kneeB = Math.max(0, -Math.cos(walkPhase + Math.PI)) * 0.22;
          // Front/Hind hips verified +X points left (-1,0,0), so ±X swings legs cleanly forward/back!
          applyAdditiveBoneDelta(boneLFHip, swingA, 0, 0);
          applyAdditiveBoneDelta(boneRHHip, swingA * 0.85, 0, 0);
          applyAdditiveBoneDelta(boneRFHip, swingB, 0, 0);
          applyAdditiveBoneDelta(boneLHHip, swingB * 0.85, 0, 0);
          applyAdditiveBoneDelta(boneLFKnee, -kneeA, 0, 0);
          applyAdditiveBoneDelta(boneRFKnee, -kneeB, 0, 0);
          applyAdditiveBoneDelta(boneLHKnee, kneeB * 0.7, 0, 0);
          applyAdditiveBoneDelta(boneRHKnee, kneeA * 0.7, 0, 0);
        }
      }

      // 6. Occasional sleepy rising motes when Potato is napping
      if (activity === 'napping') {
        zzzTimer -= clampedDt;
        if (zzzTimer <= 0) {
          zzzTimer = 2.6 + Math.random() * 1.6;
          for (let i = 6; i < purrMotes.length; i++) {
            const zm = purrMotes[i];
            if (zm.life <= 0) {
              zm.life = 1.0;
              zm.mesh.visible = true;
              zm.mesh.position.set(
                catRoot.position.x,
                catRoot.position.y + 0.84,
                catRoot.position.z + 0.12
              );
              zm.vel.set(0.05, 0.16, 0.02);
              break;
            }
          }
        }
      }

      // 7. Update floating purr sparkles & sleepy motes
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
