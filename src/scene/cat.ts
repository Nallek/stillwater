import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { Posture, rigPotato } from './catPose';
import type { TankTier } from './constants';

export type CatActivity = 'watching' | 'sleeping' | 'rolled' | 'windowsill' | 'strolling' | 'standing';

export interface CatRig {
  group: THREE.Group;
  setTier: (tier: TankTier) => void;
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

  ctx.translate(256, 256);
  ctx.fillStyle = '#405953';
  ctx.fillRect(-256, -256, 512, 512);
  // Rows of twisted yarn interspersed with a band of embroidered sprigs.
  ctx.lineCap = 'round';
  const tau = Math.PI * 2;
  for (let r = 4; r <= 256; r += 8) {
    const border = r >= 164 && r <= 219;
    ctx.lineWidth = 8;
    ctx.strokeStyle = border ? '#366063' : r === 156 || r === 228 ? '#d3ab69'
      : r > 228 ? '#305052' : r === 148 || r === 140 ? '#974f3b' : '#7d9480';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.stroke();
    const n = Math.floor(tau * r / 5);
    for (let i = 0; i < n; i++) {
      const a = tau * i / n;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(r, 0);
      for (const side of [-1, 1]) {
        ctx.strokeStyle = 'rgba(23,33,33,.32)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 1);
        ctx.lineTo(3.6 * side, -2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,231,176,' + (.15 + rand() * .24) + ')';
        ctx.beginPath();
        ctx.moveTo(0, 2.4);
        ctx.lineTo(3.5 * side, -.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  for (let i = 0; i < 24; i++) {
    ctx.save();
    ctx.rotate(i * tau / 24);
    ctx.translate(191, 0);
    ctx.strokeStyle = '#e5bc70';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -19);
    ctx.quadraticCurveTo(8, 0, -1, 16);
    ctx.stroke();
    for (let j = 0; j < 4; j++) {
      const side = j % 2 === 0 ? 1 : -1;
      ctx.fillStyle = j === 3 ? '#f1b386' : i % 2 === 0 ? '#e0ce95' : '#c3d3ad';
      ctx.beginPath();
      ctx.ellipse(side * 7, 7 * j - 12, 7.4, 3.2, side * .54, 0, tau);
      ctx.fill();
    }
    ctx.fillStyle = '#f2cc84';
    ctx.beginPath();
    ctx.arc(0, 18, 2.35, 0, tau);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 9200; i++) {
    ctx.fillStyle = rand() > .5 ? '#fff7dc33' : '#18252338';
    ctx.fillRect(rand() * 512 - 256, rand() * 512 - 256, 1, 2);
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
  const cushionGeo = new THREE.LatheGeometry(cushionProfile, 80);
  const cPos = cushionGeo.attributes.position;
  const cUv = cushionGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    cUv.setXY(i, 0.5 + cPos.getX(i) / 1.84, 0.5 + cPos.getZ(i) / 1.84);
  }
  cUv.needsUpdate = true;

  matMat.bumpMap = matMat.map;
  matMat.bumpScale = .012;
  const cushion = new THREE.Mesh(cushionGeo, matMat);
  cushion.position.copy(matCenter);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);

  // 2. Rigged Cat Root + Smooth Pose Pivot + Click Hitbox
  const catRoot = new THREE.Group();
  catRoot.position.set(matCenter.x, 0.062, matCenter.z);
  group.add(catRoot);

  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.52, 0.12);
  hitMesh.userData.cat = true;
  hitMesh.userData.skipOutline = true;
  catRoot.add(hitMesh);
  pickables.push(hitMesh);

  let rig: ReturnType<typeof rigPotato> | undefined;
  const scale = 3.02;
  const coat = new THREE.TextureLoader().load('./textures/potato_coat.jpg');
  coat.colorSpace = THREE.SRGBColorSpace;
  coat.flipY = false;
  coat.anisotropy = 4;
  new GLTFLoader().load('./models/potato_cat.glb', gltf => {
    rig = rigPotato(gltf.scene, coat);
    rig.group.scale.setScalar(scale);
    catRoot.add(rig.group);
  }, undefined, err => console.warn('Could not load Potato', err));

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
        head.x + (Math.random() - 0.5) * 0.38,
        head.y + .14 + Math.random() * 0.17,
        head.z + (Math.random() - 0.5) * 0.28
      );
      pm.vel.set((Math.random() - 0.5) * 0.16, 0.32 + Math.random() * 0.18, (Math.random() - 0.5) * 0.12);
    }
  }

  const { clamp, smoothstep, lerp } = THREE.MathUtils;
  const sill = new THREE.Vector3(2.83, 1.233, -2.978);
  const home = new THREE.Vector3();
  const walkTo = new THREE.Vector3();
  const course = new THREE.Vector3();
  const leapFrom = new THREE.Vector3(), leapTo = new THREE.Vector3();
  const fish = new THREE.Vector3();
  const head = new THREE.Vector3();
  const state: Posture = {
    sit: 1, lie: 0, curl: 0, roll: 0, stride: 0, phase: 0, turn: 0, forward: 0, lateral: 0, push: 0,
    crouch: 0, flight: 0, jumpPitch: 0, yaw: 0, pitch: 0, purr: 0
  };
  // Contact shade under the chest, haunches and four paws follows the rig,
  // even between shadow-map updates. All seven patches share one draw.
  const [shadeCanvas, shadeCtx] = makeCanvas(64, 64);
  const falloff = shadeCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  falloff.addColorStop(0, '#211816bb');
  falloff.addColorStop(.52, '#21181659');
  falloff.addColorStop(1, '#21181600');
  shadeCtx.fillStyle = falloff;
  shadeCtx.fillRect(0, 0, 64, 64);
  const patch = new THREE.PlaneGeometry(1, 1);
  patch.rotateX(-Math.PI / 2);
  const shade = new THREE.InstancedMesh(patch, new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadeCanvas), transparent: true, depthWrite: false,
  }), 7);
  shade.frustumCulled = false;
  shade.userData.skipOutline = true;
  group.add(shade);
  const stamp = new THREE.Object3D();
  function contacts() {
    shade.visible = !!rig && leap < 0;
    if (!rig || !shade.visible) return;
    for (let i = 0; i < 7; i++) {
      if (i === 4) stamp.position.copy(catRoot.position);
      else stamp.position.copy(i === 5 ? rig.pelvis : i === 6 ? rig.chest : rig.pads[i]).multiplyScalar(scale)
        .applyQuaternion(catRoot.quaternion).add(catRoot.position);
      const pos = stamp.position;
      const floor = perched ? sill.y : deck(pos.x, pos.z);
      const body = i > 4;
      const weight = 1 - smoothstep(pos.y - floor, body ? .29 : .047, body ? .48 : .165);
      stamp.rotation.y = catRoot.rotation.y;
      if (i === 4) stamp.scale.set(.69 + .34 * state.lie, 1, 1.45);
      else stamp.scale.set((body ? .79 : .23) * weight, 1, (body ? .87 : .29) * weight);
      pos.y = floor + (i >= 4 && !perched ? .022 : .006);
      stamp.updateMatrix();
      shade.setMatrixAt(i, stamp.matrix);
    }
    shade.instanceMatrix.needsUpdate = true;
  }
  let tier: TankTier = 1;
  let activity: CatActivity = 'watching';
  let autoMode = true, stateTimer = 32, purrTimer = 0, zzzTimer = 2;
  let strollIndex = 0, perched = false, leap = -1, takeoffYaw = 0;
  let speed = 0, yawSpeed = 0;
  let aisle: 'desk' | 'window' | null = null;
  // Sit is the hindquarter fold. Lie is a second, independent forequarter
  // fold. The order is reversed on the way up, including mid-motion changes.
  const rates = { sit: 0, lie: 0, curl: 0, roll: 0 };
  function fold(key: keyof typeof rates, down: boolean, duration: number, dt: number) {
    const goal = down ? 1 : 0;
    const velocity = Math.sign(goal - state[key]) / duration;
    rates[key] += clamp(velocity - rates[key], -dt * 8.5, dt * 8.5);
    state[key] = clamp(state[key] + rates[key] * dt, 0, 1);
    if (state[key] === 0 || state[key] === 1) rates[key] = 0;
  }
  const watchYaw = () => tier === 3 ? -1.83 : Math.atan2(-home.x, -home.z);
  const diff = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const route = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), home];

  function setTier(next: TankTier) {
    tier = next;
    matCenter.set(tier === 1 ? 2.84 : tier === 2 ? 3.69 : 3.46, 0, tier === 1 ? .86 : tier === 2 ? 1.11 : 2.125);
    cushion.position.copy(matCenter);
    home.copy(matCenter).setY(.062);
    // The gallery fills the desk. Go around the right end before jumping.
    course.copy(tier === 3 ? new THREE.Vector3(4.79, .002, -2.084) : home);
    route[0].copy(home).add(new THREE.Vector3(tier === 3 ? .64 : .59, 0, tier === 3 ? 0 : .62));
    route[1].copy(home).add(new THREE.Vector3(tier === 3 ? 1.05 : .64, 0, tier === 3 ? -.06 : -.42));
    route[2].copy(home).add(new THREE.Vector3(tier === 3 ? .52 : -.26, 0, tier === 3 ? .08 : -.64));
    leap = -1;
    catRoot.position.copy(perched ? sill : home);
    catRoot.rotation.y = perched ? -1.53 : watchYaw();
    aisle = null;
    speed = yawSpeed = state.forward = state.lateral = state.turn = state.stride = state.crouch = state.flight = state.jumpPitch = 0;
  }
  setTier(1);
  function select(next: CatActivity) {
    activity = next;
    stateTimer = (next === 'sleeping' ? 38 : next === 'strolling' ? 14 : 23) + Math.random() * 11;
    if (next === 'strolling') strollIndex = 0;
  }
  const angleTo = (p: THREE.Vector3) => Math.atan2(p.x - catRoot.position.x, p.z - catRoot.position.z);
  const deck = (x: number, z: number) => {
    const d = Math.hypot(x - home.x, z - home.z);
    return .002 + (.06 + .02 * smoothstep(d, .12, .54)) * (1 - smoothstep(d, .775, .91));
  };
  state.ground = (x, z) => {
    if (perched && leap < 0) return 0;
    // Retain the height of the cushion through compression and touchdown.
    const contact = leap < 0 ? 1 : perched ? smoothstep(leap, .71, .84) : 1 - smoothstep(leap, .18, .31);
    if (!contact) return 0;
    const c = Math.cos(catRoot.rotation.y), s = Math.sin(catRoot.rotation.y);
    const unit = scale * .001;
    const x0 = catRoot.position.x, z0 = catRoot.position.z;
    const base = leap < 0 ? catRoot.position.y : deck(x0, z0);
    return contact * (deck(x0 + (c * x + s * z) * unit, z0 + (c * z - s * x) * unit) - base) / unit;
  };
  function move(dt: number) {
    const pos = catRoot.position;
    const jumping = (activity === 'windowsill') !== perched;
    const stroll = activity === 'strolling' && !perched;
    const destination = jumping ? (perched ? sill : course) : perched ? sill : stroll ? route[strollIndex] : home;
    walkTo.copy(destination);
    // There is no room to turn across the narrow end of the gallery.
    // Finish the current leg to a clear corner on an interrupted trip.
    if (!perched && tier === 3 && leap < 0) {
      if (aisle === 'window' && pos.z <= course.z + .025) aisle = null;
      if (aisle === 'desk' && pos.z >= 2.025) aisle = null;
      if (!aisle && pos.z < 1.88 && destination !== course) aisle = 'desk';
      if (!aisle && pos.z > 1.88 && pos.x >= 4.76 && destination === course) aisle = 'window';
      if (aisle === 'desk' || (!aisle && destination === course && pos.x < 4.76))
        walkTo.set(4.82, 0, 2.05);
      if (aisle === 'window') walkTo.copy(course);
    }
    const distance = Math.hypot(walkTo.x - pos.x, walkTo.z - pos.z);
    const traveling = !perched && distance > .025;
    const resting = !jumping && !traveling && leap < 0 && !stroll;
    let yaw = perched ? -1.53 : watchYaw();
    if (traveling) yaw = angleTo(walkTo);
    else if (jumping) yaw = perched ? -1.53 : angleTo(sill);
    let turn = diff(yaw - catRoot.rotation.y);
    const settled = resting && Math.abs(turn) < .065 && Math.abs(yawSpeed) < .1 && speed < .03 && state.stride < .01;
    const bed = settled && (perched || activity === 'sleeping' || activity === 'rolled');
    const sitDown = settled && (bed || activity === 'watching');
    const approach = (a: number, b: number, rate: number) => a + clamp(b - a, -dt * rate, dt * rate);

    // Unwind on the cushion. Switching between a nap and a roll passes
    // through the sphinx pose without getting up or spinning in place.
    fold('curl', bed && activity === 'sleeping' && state.lie === 1 && !state.roll, 1.17, dt);
    fold('roll', bed && activity === 'rolled' && state.lie === 1 && !state.curl, 1.21, dt);
    fold('lie', (bed && state.sit === 1) || !!(state.curl || state.roll), bed ? 1.13 : .86, dt);
    fold('sit', sitDown || state.lie > 0, sitDown ? 1.35 : .99, dt);
    // A rising cat leans over her front legs before extending the hips.
    // Lag the push slightly so a reversal never snaps the head backward.
    state.push = lerp(state.push, clamp(-rates.sit, 0, 1), 1 - Math.exp(-13 * dt));
    const ready = state.sit === 0 && state.lie === 0;
    if (tier === 3 && Math.abs(pos.z) < 1.7 && pos.x > 4.62) {
      // The four-metre wall is on her left in this aisle.
      turn = diff(yaw - Math.PI / 2) - diff(catRoot.rotation.y - Math.PI / 2);
    } else if (tier === 3 && pos.z > 1.72 && pos.x < 4.62) {
      // Turn toward the room on the narrow strip in front of the gallery.
      turn = diff(yaw) - diff(catRoot.rotation.y);
    }
    const turnSpeed = Math.sign(turn) * Math.min(2.12, Math.sqrt(17 * Math.abs(turn)));
    yawSpeed = ready && leap < 0 ? approach(yawSpeed, turnSpeed, 9.5) : 0;
    const delta = Math.sign(yawSpeed) * Math.min(Math.abs(turn), Math.abs(yawSpeed) * dt);
    const strideLength = scale * .105 / .61;
    let steps = 0;
    const xBefore = pos.x, zBefore = pos.z;
    if (leap >= 0) {
      const up = !perched;
      leap = Math.min(1, leap + dt / (up ? 1.42 : 1.27));
      const t = smoothstep(leap, .18, .84);
      const lift = 4 * t * (1 - t);
      const windup = smoothstep(leap, 0, .14) * (1 - smoothstep(leap, .14, .28));
      const land = smoothstep(leap, .76, .86) * (1 - smoothstep(leap, .86, 1));
      pos.lerpVectors(leapFrom, leapTo, t);
      pos.y += lift * 1.08;
      // Push away from the window before the hips turn on the short return jump.
      if (!up && tier === 3) pos.z += lift * .105;
      const direction = Math.atan2(leapTo.x - leapFrom.x, leapTo.z - leapFrom.z);
      const airborne = takeoffYaw + diff(direction - takeoffYaw) * smoothstep(leap, up ? .19 : .35, up ? .47 : .63);
      const end = up ? -1.53 : tier === 3 ? 0 : watchYaw();
      catRoot.rotation.y = airborne + diff(end - airborne) * smoothstep(leap, .48, .85);
      state.crouch = .86 * windup + .73 * land;
      state.flight = lift;
      state.jumpPitch = lift * (t - .57) * .88;
      if (leap >= 1) { perched = up; leap = -1; }
    } else {
      catRoot.rotation.y += delta;
      const desired = traveling && ready ? Math.min(.98, Math.sqrt(distance * 3.4)) * smoothstep(Math.cos(turn), .5, .99) : 0;
      speed = approach(speed, desired, 3.9);
      const step = traveling ? Math.min(distance, dt * speed * smoothstep(Math.cos(turn), .12, .88)) : 0;
      if (traveling) {
        pos.x += (walkTo.x - pos.x) * step / distance;
        pos.z += (walkTo.z - pos.z) * step / distance;
        // Average over the body footprint as she steps off the cushion.
        const d = Math.hypot(pos.x - home.x, pos.z - home.z);
        pos.y = .002 + (.06 + .016 * smoothstep(d, .12, .48)) * (1 - smoothstep(d, .51, 1.18));
      } else if (stroll) {
        strollIndex = (strollIndex + 1) % route.length;
        if (!strollIndex && autoMode) select('watching');
      } else if (jumping && ready && state.stride < .04 && Math.abs(turn) < .02) {
        leapFrom.copy(pos);
        leapTo.copy(perched ? course : sill);
        leap = 0;
        takeoffYaw = catRoot.rotation.y;
      }
      steps = Math.hypot(step, delta * .55);
    }
    state.wall = 1 - smoothstep(pos.z, -2.38, -1.65);
    const facesRoom = smoothstep(Math.cos(catRoot.rotation.y), .16, .63);
    state.edge = Math.max(smoothstep(pos.x, 4.18, 4.95), tier === 3 ? facesRoom : 0);
    state.phase = (state.phase + steps / strideLength) % 1;
    if (steps > 0) {
      const c = Math.cos(catRoot.rotation.y), s = Math.sin(catRoot.rotation.y);
      const dx = pos.x - xBefore, dz = pos.z - zBefore;
      const rate = 1 - Math.exp(-17 * dt);
      state.forward = lerp(state.forward, (dx * s + dz * c) / steps, rate);
      state.lateral = lerp(state.lateral, (dx * c - dz * s) / steps, rate);
      state.turn = lerp(state.turn, delta * .55 / steps, rate);
    }
    state.stride = approach(state.stride, clamp(steps / (dt || 1) / .55, 0, 1), 5.1);
    if (autoMode && leap < 0 && (stateTimer -= dt) <= 0) {
      const choices = (Object.keys(POSE_LABELS) as CatActivity[]).filter(a => a !== activity);
      select(choices[Math.floor(Math.random() * choices.length)]);
    }
  }

  return {
    group,
    pickables,
    setTier,
    getActivity() {
      return activity;
    },
    isAutoMode() {
      return autoMode;
    },
    setPose(pose: CatActivity, lockManual = true) {
      if (lockManual) autoMode = false;
      select(pose);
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
        select('watching');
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
      select(next);
      spawnPurrBurst();
      return { message: POSE_LABELS[next], activity: next };
    },
    update(time: number, dt: number, fishTarget: THREE.Vector3 | null) {
      const clampedDt = clamp(dt, 0, .05);
      move(clampedDt);
      purrTimer = Math.max(0, purrTimer - clampedDt);
      const damping = 1 - Math.exp(-clampedDt * 5);
      state.purr = lerp(state.purr, smoothstep(purrTimer, 0, .85), damping);
      let yaw = .11 * Math.sin(time * .89), pitch = .042 * Math.cos(time * .67);
      if (fishTarget && (activity === 'standing' || activity === 'watching') && leap < 0 && !perched) {
        fish.copy(fishTarget).sub(catRoot.position);
        yaw = clamp(diff(Math.atan2(fish.x, fish.z) - catRoot.rotation.y), -.62, .62);
        pitch = clamp(Math.atan2(1 - fish.y, Math.hypot(fish.x, fish.z)), -.32, .36);
      }
      const alert = 1 - state.curl;
      state.yaw = lerp(state.yaw, (yaw + .18 * state.purr) * alert, damping);
      state.pitch = lerp(state.pitch, pitch * alert, damping);
      rig?.pose(state, time);
      contacts();
      hitMesh.position.y = .55 - .29 * state.lie;
      if (rig) head.copy(rig.head).multiplyScalar(scale * .001).applyQuaternion(catRoot.quaternion).add(catRoot.position);

      // 7. Occasional sleepy rising motes when Potato is sleeping
      if (state.curl > .9) {
        zzzTimer -= clampedDt;
        if (zzzTimer <= 0) {
          zzzTimer = 2.4 + Math.random() * 1.4;
          for (let i = 6; i < purrMotes.length; i++) {
            const zm = purrMotes[i];
            if (zm.life <= 0) {
              zm.life = 1.0;
              zm.mesh.visible = true;
              zm.mesh.position.copy(head);
              zm.mesh.position.y += .15;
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
        pm.mesh.position.x += Math.sin(time * 4.0 + pm.life * 6.0) * clampedDt * .12;
        pm.mesh.rotation.y += clampedDt * 3.0;
        const sc = Math.sin(pm.life * Math.PI) * 1.15;
        pm.mesh.scale.setScalar(Math.max(0.01, sc));
      }
    },
  };
}
