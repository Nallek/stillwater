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
 * Enhances the ginger cat UV palette (`potato_ginger.png`) into a warm, hand-painted
 * Studio-diorama orange tabby coat: softens bright yellow eye regions into warm honey-amber,
 * and brushes subtle cinnamon tabby stripes & soft fur texture over the ginger coat regions!
 */
function buildPaintedTabbyTexture(img: HTMLImageElement): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const rand = seededRand(8831);

  ctx.drawImage(img, 0, 0, w, h);

  // Remap neon yellow eye backdrop (r>215, g>215, b<70) to warm cozy honey-amber
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (r > 210 && g > 205 && b < 75) {
      // Warm golden-amber cat iris tone
      d[i] = 216;
      d[i + 1] = 158;
      d[i + 2] = 52;
    } else if (r > 155 && r < 225 && g > 75 && g < 145 && b < 85) {
      // Slightly warm up the ginger coat into sunlit marmalade orange
      d[i] = Math.min(255, r + 24);
      d[i + 1] = Math.min(255, g + 20);
      d[i + 2] = Math.min(255, b + 12);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Paint delicate cinnamon tabby stripes & soft fur strokes strictly inside the left ginger coat swatch
  // (left swatch spans approx x: 14..198, y: 20..190 in 512x256 space)
  ctx.save();
  ctx.beginPath();
  ctx.rect(14, 22, 184, 168);
  ctx.clip();
  ctx.lineCap = 'round';
  for (let s = 0; s < 9; s++) {
    const sx = 24 + s * 20;
    ctx.strokeStyle = 'rgba(154, 62, 18, 0.34)';
    ctx.lineWidth = 7 + (s % 2) * 3;
    ctx.beginPath();
    ctx.moveTo(sx, 16);
    ctx.bezierCurveTo(sx + 8, 72, sx - 8, 128, sx + 5, 195);
    ctx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    const fx = 14 + rand() * 184;
    const fy = 22 + rand() * 168;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(255, 226, 178, 0.20)' : 'rgba(138, 56, 16, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + (rand() - 0.5) * 4, fy + 6 + rand() * 7);
    ctx.stroke();
  }
  ctx.restore();

  // Gentle painterly fur wisps inside the right ginger + cream belly swatch (x: 328..500, y: 18..210)
  ctx.save();
  ctx.beginPath();
  ctx.rect(328, 18, 172, 192);
  ctx.clip();
  for (let i = 0; i < 260; i++) {
    const fx = 328 + rand() * 172;
    const fy = 18 + rand() * 192;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(255, 236, 198, 0.16)' : 'rgba(154, 72, 24, 0.12)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + (rand() - 0.5) * 3, fy + 5 + rand() * 6);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // glTF UV convention!
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads and animates **Potato**, a fully rigged stylized orange tabby cat (`potato_cat.glb`,
 * 22 skeletal joints + 7 animations: Idle, Sit, Walk, Run, Leap, Pounce, Flinch).
 *
 * Potato sits on his braided desk cushion watching your fish swim (tracking them with his
 * real rigged Neck & Head bones!), strolls calmly beside the tank, curls up to nap next to
 * the warm glass, or hops onto the sunlit windowsill to admire the painted landscape outside.
 */
export function createCozyCat(): CatRig {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];

  // 1. Cozy braided round cat cushion cleanly beside the right glass of the tank
  //    Tank spans x in [-1.2, 1.2], Lamp is at (2.25, -1.55) -> (2.36, 0, 0.58) has wide clearance!
  const matCenter = new THREE.Vector3(2.36, 0.0, 0.58);
  const matMat = new THREE.MeshStandardMaterial({
    map: createWovenMatTexture(),
    roughness: 0.92,
    metalness: 0.0,
  });

  const cushionProfile = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.59, 0.014),
    new THREE.Vector2(0.58, 0.042),
    new THREE.Vector2(0.51, 0.064),
    new THREE.Vector2(0.36, 0.066),
    new THREE.Vector2(0.18, 0.052),
    new THREE.Vector2(0.002, 0.048),
  ];
  const cushionGeo = new THREE.LatheGeometry(cushionProfile, 32);
  const cPos = cushionGeo.attributes.position;
  const cUv = cushionGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    cUv.setXY(i, 0.5 + cPos.getX(i) / 1.22, 0.5 + cPos.getZ(i) / 1.22);
  }
  cUv.needsUpdate = true;

  const cushion = new THREE.Mesh(cushionGeo, matMat);
  cushion.position.copy(matCenter);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);

  // 2. Rigged Cat Root + Click Hitbox
  const catRoot = new THREE.Group();
  catRoot.position.set(matCenter.x, 0.05, matCenter.z);
  group.add(catRoot);

  // Inner pivot lets us tilt/settle Potato smoothly for napping without fighting root world yaw
  const modelPivot = new THREE.Group();
  catRoot.add(modelPivot);

  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.36, 0);
  hitMesh.userData.cat = true;
  hitMesh.userData.skipOutline = true;
  catRoot.add(hitMesh);
  pickables.push(hitMesh);

  // Skeletal animation state
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  let currentActionName = '';
  let rigLoaded = false;

  // Key rig bones for live fish-tracking, tail sway, and cozy napping tuck
  let boneNeck: THREE.Object3D | null = null;
  let boneHead: THREE.Object3D | null = null;
  const tailBones: THREE.Object3D[] = [];
  const savedBoneQuats = new Map<THREE.Object3D, THREE.Quaternion>();

  /**
   * Fixes antipodal quaternion sign flips (q -> -q, dot < 0) in glTF animation tracks
   * so Three.js slerp & crossfades NEVER spin legs or limbs the long way around!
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

  function fadeToAction(name: string, fadeSec = 0.4, once = false) {
    const next = actions[name];
    if (!next) return;
    if (currentActionName === name && !once) return;
    const prev = actions[currentActionName];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeSec, true);
    }
    currentActionName = name;
  }

  // Load Potato's rigged GLB + hand-painted ginger tabby texture
  const gltfLoader = new GLTFLoader();
  const baseUrl = './';
  let loadedCatMat: THREE.MeshStandardMaterial | null = null;

  const gingerImg = new Image();
  gingerImg.crossOrigin = 'anonymous';
  let paintedTabbyTex: THREE.CanvasTexture | null = null;
  gingerImg.onload = () => {
    paintedTabbyTex = buildPaintedTabbyTexture(gingerImg);
    if (loadedCatMat) {
      loadedCatMat.map = paintedTabbyTex;
      loadedCatMat.needsUpdate = true;
    }
  };
  gingerImg.src = `${baseUrl}textures/potato_ginger.png`;

  gltfLoader.load(
    `${baseUrl}models/potato_cat.glb`,
    (gltf) => {
      const model = gltf.scene;
      // Scale smoothly to cozy desktop cat proportions (~0.78 high beside the 2.25 tank)
      model.scale.setScalar(1.55);

      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false; // Prevent skinned-mesh frustum pop during animations

          const srcMat = mesh.material as THREE.MeshStandardMaterial;
          const catMat = new THREE.MeshStandardMaterial({
            map: paintedTabbyTex ?? srcMat.map,
            color: '#ffffff',
            roughness: 0.84, // Soft velvety painted fur (removes shiny plastic look!)
            metalness: 0.0,
          });
          mesh.material = catMat;
          loadedCatMat = catMat;
        }
        if (obj.name === 'Neck') boneNeck = obj;
        else if (obj.name === 'Head') boneHead = obj;
        else if (obj.name === 'tail1' || obj.name === 'tail2' || obj.name === 'tail3' || obj.name === 'tail4') {
          tailBones.push(obj);
        }
      });

      // Ensure tailBones are sorted tail1 -> tail4
      tailBones.sort((a, b) => a.name.localeCompare(b.name));

      modelPivot.add(model);
      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        normalizeClipQuaternions(clip);
        actions[clip.name] = mixer.clipAction(clip);
      }

      rigLoaded = true;
      syncAnimationForActivity(true);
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
        catRoot.position.x + (Math.random() - 0.5) * 0.36,
        catRoot.position.y + 0.56 + Math.random() * 0.16,
        catRoot.position.z + (Math.random() - 0.5) * 0.24
      );
      pm.vel.set((Math.random() - 0.5) * 0.16, 0.32 + Math.random() * 0.18, (Math.random() - 0.5) * 0.12);
    }
  }

  // 4. Potato's Cozy Life State Machine
  // Note: potato_cat.glb faces local -Z!
  // So yaw = Math.atan2(-dx, -dz) points Potato's face directly toward (dx, dz)!
  const DESK_WATCH_POS = new THREE.Vector3(matCenter.x, 0.048, matCenter.z);
  const DESK_WATCH_YAW = Math.atan2(-(0.0 - matCenter.x), -(0.0 - matCenter.z)); // Facing directly at the tank!
  const DESK_NAP_YAW = DESK_WATCH_YAW + 0.45;
  // Sunlit windowsill right side (well clear of succulent pot at x=1.48 and curtain at x=4.06!)
  const SILL_POS = new THREE.Vector3(2.74, 1.235, -3.26);
  const SILL_YAW = 0.22; // Local -Z looks straight out the sunlit window!

  // Safe clip-free stroll waypoints right around his cushion & the right side of the tank
  const STROLL_POINTS = [
    new THREE.Vector3(2.05, 0.004, 0.96),
    new THREE.Vector3(2.76, 0.004, 0.72),
    new THREE.Vector3(2.12, 0.004, 0.08),
    DESK_WATCH_POS.clone(),
  ];

  let activity: CatActivity = 'watching';
  let stateTimer = 28;
  let purrTimer = 0;
  let zzzTimer = 1.2;
  let oneShotTimer = 0;
  let strollIdx = 0;
  const strollTarget = new THREE.Vector3().copy(DESK_WATCH_POS);

  // Smoothly tracked head angles
  let curHeadYaw = 0;
  let curHeadPitch = 0;
  let napBlend = 0;

  function syncAnimationForActivity(instant = false) {
    if (!rigLoaded) return;
    const fade = instant ? 0.05 : 0.45;
    if (activity === 'watching') {
      fadeToAction('Sit', fade);
    } else if (activity === 'strolling') {
      fadeToAction('Walk', fade);
    } else if (activity === 'napping') {
      fadeToAction('Sit', fade);
    } else {
      fadeToAction('Sit', fade);
    }
  }

  function setActivity(next: CatActivity) {
    activity = next;
    oneShotTimer = 0;
    if (next === 'watching') {
      catRoot.position.copy(DESK_WATCH_POS);
      catRoot.rotation.set(0, DESK_WATCH_YAW, 0);
      hitMesh.position.set(0, 0.36, 0);
      stateTimer = 28 + Math.random() * 16;
    } else if (next === 'strolling') {
      strollIdx = (strollIdx + 1) % STROLL_POINTS.length;
      strollTarget.copy(STROLL_POINTS[strollIdx]);
      // If Potato was on the windowsill, start his stroll cleanly from his desk cushion!
      if (catRoot.position.y > 0.5) {
        catRoot.position.copy(DESK_WATCH_POS);
      }
      hitMesh.position.set(0, 0.36, 0);
      stateTimer = 10;
    } else if (next === 'napping') {
      catRoot.position.copy(DESK_WATCH_POS);
      catRoot.rotation.set(0, DESK_NAP_YAW, 0);
      hitMesh.position.set(0, 0.24, 0);
      stateTimer = 34 + Math.random() * 18;
    } else {
      catRoot.position.copy(SILL_POS);
      catRoot.rotation.set(0, SILL_YAW, 0);
      hitMesh.position.set(0, 0.36, 0);
      stateTimer = 26 + Math.random() * 14;
    }
    syncAnimationForActivity(false);
  }

  setActivity('watching');

  const _localFish = new THREE.Vector3();
  const _invMat = new THREE.Matrix4();
  const _deltaEuler = new THREE.Euler(0, 0, 0, 'YZX');
  const _deltaQuat = new THREE.Quaternion();

  function applyAdditiveBoneDelta(bone: THREE.Object3D | null, rotX: number, rotY: number, rotZ: number) {
    if (!bone) return;
    let saved = savedBoneQuats.get(bone);
    if (!saved) {
      saved = new THREE.Quaternion();
      savedBoneQuats.set(bone, saved);
    }
    // Snapshot clean post-mixer quaternion, then post-multiply small local delta (ZERO accumulation!)
    saved.copy(bone.quaternion);
    _deltaEuler.set(rotX, rotY, rotZ, 'YZX');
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
        return { message: 'Potato purrs softly in his sleep beside the warm glass', activity };
      }
      if (rigLoaded && actions['Pounce']) {
        fadeToAction('Pounce', 0.22, true);
        oneShotTimer = 1.25;
      }
      return { message: 'Potato purrs happily and wiggles excitedly at the fish!', activity };
    },
    cycleSpot() {
      const order: CatActivity[] = ['watching', 'strolling', 'napping', 'windowsill'];
      const next = order[(order.indexOf(activity) + 1) % order.length];
      setActivity(next);
      spawnPurrBurst();
      const labels: Record<CatActivity, string> = {
        watching: 'Potato sits beside the tank to watch the fish',
        strolling: 'Potato goes for a cozy little desk stroll',
        napping: 'Potato curls up for a warm nap next to the tank',
        windowsill: 'Potato perches on the sunlit windowsill to enjoy the view',
      };
      return { message: labels[next], activity: next };
    },
    update(time: number, dt: number, fishTarget: THREE.Vector3 | null) {
      const clampedDt = Math.min(dt, 0.05);

      // Restore any previous-frame additive bone deltas BEFORE mixer evaluates (100% zero accumulation!)
      for (const [bone, saved] of savedBoneQuats) {
        bone.quaternion.copy(saved);
      }

      // Advance Potato's skeletal animations
      if (mixer) {
        const animSpeed = activity === 'napping' ? 0.25 : activity === 'strolling' ? 1.1 : 0.85;
        mixer.update(Math.max(clampedDt, 1e-4) * animSpeed);
      }

      // Return cleanly from one-shot Pounce/Flinch back to current pose
      if (oneShotTimer > 0) {
        oneShotTimer -= clampedDt;
        if (oneShotTimer <= 0) {
          syncAnimationForActivity(false);
        }
      }

      if (purrTimer > 0) purrTimer = Math.max(0, purrTimer - clampedDt);

      // Autonomous cozy life cycle
      stateTimer -= clampedDt;
      if (activity === 'strolling') {
        const dx = strollTarget.x - catRoot.position.x;
        const dz = strollTarget.z - catRoot.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.04) {
          // Smoothly face target along local -Z
          const desiredYaw = Math.atan2(-dx, -dz);
          let diff = desiredYaw - catRoot.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          catRoot.rotation.y += diff * Math.min(1, clampedDt * 4.5);

          const step = Math.min(dist, clampedDt * 0.42);
          catRoot.position.x += (dx / dist) * step;
          catRoot.position.z += (dz / dist) * step;
          // Lift gently when stepping onto his braided cushion
          const distToMat = Math.hypot(catRoot.position.x - matCenter.x, catRoot.position.z - matCenter.z);
          const targetY = distToMat < 0.56 ? 0.048 : 0.004;
          catRoot.position.y = THREE.MathUtils.lerp(catRoot.position.y, targetY, clampedDt * 8.0);
        } else {
          // Finished stroll -> settle back onto cushion to watch or nap!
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
        } else if (activity === 'napping') {
          setActivity('watching');
        } else {
          setActivity('watching');
        }
      }

      // Smoothly blend cozy napping loaf posture (gentle crouch + calm breathing, zero awkward tilt!)
      const targetNap = activity === 'napping' ? 1 : 0;
      napBlend = THREE.MathUtils.lerp(napBlend, targetNap, clampedDt * 3.2);

      const breath = Math.sin(time * (activity === 'napping' ? 1.45 : 2.0));
      modelPivot.position.y = -0.035 * napBlend;
      modelPivot.rotation.set(0, 0, 0);
      modelPivot.scale.set(
        1.0 + 0.04 * napBlend + breath * 0.01,
        1.0 - 0.12 * napBlend + breath * 0.014,
        1.0 + 0.03 * napBlend
      );

      // Additive Quaternion Bone Controls (verified local axes: +Y = yaw, +Z = pitch up/down, +X = roll!)
      if (rigLoaded && oneShotTimer <= 0) {
        let targetYaw = Math.sin(time * 0.45) * 0.16;
        let targetPitch = Math.sin(time * 0.35) * 0.05;

        if (activity === 'watching' && fishTarget) {
          catRoot.updateMatrixWorld(true);
          _invMat.copy(catRoot.matrixWorld).invert();
          _localFish.copy(fishTarget).applyMatrix4(_invMat);
          // Model faces local -Z, so forward distance is -_localFish.z
          const forwardD = Math.max(0.3, -_localFish.z);
          const dx = _localFish.x;
          const dy = _localFish.y - 0.56;
          targetYaw = THREE.MathUtils.clamp(Math.atan2(-dx, forwardD), -0.46, 0.46);
          targetPitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, forwardD)), -0.22, 0.24);
        } else if (activity === 'windowsill') {
          targetYaw = Math.sin(time * 0.36) * 0.36;
          targetPitch = 0.08 + Math.cos(time * 0.28) * 0.08;
        } else if (activity === 'napping') {
          targetYaw = 0.24;
          targetPitch = -0.34; // Tuck chin peacefully downward
        }

        curHeadYaw = THREE.MathUtils.lerp(curHeadYaw, targetYaw, clampedDt * 3.4);
        curHeadPitch = THREE.MathUtils.lerp(curHeadPitch, targetPitch, clampedDt * 3.4);
        const purrRoll = purrTimer > 0 ? Math.sin(time * 4.8) * 0.14 : 0;

        // Apply cleanly around verified local bone axes: X=roll, Y=yaw, Z=pitch
        applyAdditiveBoneDelta(boneNeck, purrRoll * 0.35, curHeadYaw * 0.4, curHeadPitch * 0.4);
        applyAdditiveBoneDelta(boneHead, purrRoll * 0.65, curHeadYaw * 0.6, curHeadPitch * 0.6);

        // Expressive gentle tail sway around tail local +X (side-to-side wag) + soft curl when napping
        const tailSpeed = activity === 'watching' ? 1.55 : activity === 'napping' ? 0.45 : 1.05;
        const tailAmp = activity === 'watching' ? 0.095 : activity === 'napping' ? 0.025 : 0.065;
        for (let t = 0; t < tailBones.length; t++) {
          const wag = Math.sin(time * tailSpeed - t * 0.6) * tailAmp + 0.14 * napBlend;
          applyAdditiveBoneDelta(tailBones[t], wag, 0, -0.06 * napBlend);
        }
      }

      // 3. Occasional sleepy rising motes when Potato is napping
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
                catRoot.position.y + 0.44,
                catRoot.position.z + 0.06
              );
              zm.vel.set(0.05, 0.16, 0.02);
              break;
            }
          }
        }
      }

      // Update floating purr sparkles & sleepy motes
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
