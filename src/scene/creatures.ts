import * as THREE from 'three';
import { AquascapeRig } from './aquascape';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';
import { WaterRig, waterWaveOffset } from './water';

export interface CreaturesRig {
  group: THREE.Group;
  dropFood: (x?: number, z?: number, count?: number) => void;
  spawnBubbleBurst: (x: number, y: number, z: number, count?: number) => void;
  update: (time: number, dt: number) => void;
}

interface FishAgent {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  homeBias: THREE.Vector3;
  phase: number;
  speedScale: number;
  pauseTimer: number;
  curiousTarget: THREE.Vector3 | null;
}

interface ShrimpAgent {
  root: THREE.Group;
  legsGroup: THREE.Group;
  antL: THREE.Mesh;
  antR: THREE.Mesh;
  pos: THREE.Vector3;
  currentPerch: number;
  targetPerch: number;
  mode: 'graze' | 'hop';
  timer: number;
  hopProgress: number;
  hopStart: THREE.Vector3;
  hopEnd: THREE.Vector3;
  yaw: number;
  phase: number;
}

interface SnailAgent {
  root: THREE.Group;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  angle: number;
  speed: number;
  mode: 'stone' | 'glass';
  glassZ: number;
}

interface BubbleParticle {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  speed: number;
  wobblePhase: number;
  wobbleAmp: number;
  scale: number;
  active: boolean;
}

interface FoodPellet {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  active: boolean;
  settled: boolean;
  age: number;
}

function buildNanoFishMesh(hueShift: number, sizeScale: number): {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
} {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bodyColor = new THREE.Color('#eba044').offsetHSL(hueShift, 0.04, hueShift * 0.5);
  const bellyColor = new THREE.Color('#fce1b0');
  const finColor = new THREE.Color('#f7be72').offsetHSL(hueShift * 0.7, 0.02, 0.04);

  const bodyGeo = new THREE.SphereGeometry(0.088, 18, 14);
  const bPos = bodyGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);

    const nz = z / 0.088;
    const taper = nz < 0 ? 1.0 + nz * 0.58 : 1.0 - Math.pow(nz, 2.2) * 0.22;
    const fx = x * 0.56 * Math.max(0.22, taper);
    const fy = y * 0.82 * Math.max(0.26, taper) + (nz > 0 ? 0.004 * nz : 0);
    const fz = z * 1.65;
    bPos.setXYZ(i, fx, fy, fz);
  }
  bodyGeo.computeVertexNormals();

  const colors = new Float32Array(bPos.count * 3);
  const tmpCol = new THREE.Color();
  for (let i = 0; i < bPos.count; i++) {
    const y = bPos.getY(i);
    const t = THREE.MathUtils.clamp((y + 0.06) / 0.125, 0, 1);
    tmpCol.lerpColors(bellyColor, bodyColor, Math.pow(t, 0.75));
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.08,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyPivot.add(bodyMesh);

  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#d96e32',
    roughness: 0.42,
    transparent: true,
    opacity: 0.72,
  });
  const stripeGeo = new THREE.SphereGeometry(0.042, 10, 8);
  stripeGeo.scale(0.32, 0.24, 1.85);
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(side * 0.036, 0.004, -0.01);
    bodyPivot.add(stripe);
  }

  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#181412',
    roughness: 0.08,
    metalness: 0.15,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyeGeo = new THREE.SphereGeometry(0.0155, 10, 8);
  const dotGeo = new THREE.SphereGeometry(0.0052, 6, 6);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.034, 0.014, 0.086);
    bodyPivot.add(eye);

    const catchlight = new THREE.Mesh(dotGeo, catchlightMat);
    catchlight.position.set(side * 0.041, 0.02, 0.095);
    catchlight.userData.skipOutline = true;
    bodyPivot.add(catchlight);
  }

  const finMat = new THREE.MeshStandardMaterial({
    color: finColor,
    roughness: 0.42,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0, 0);
  dorsalShape.quadraticCurveTo(0.02, 0.072, -0.048, 0.062);
  dorsalShape.quadraticCurveTo(-0.072, 0.032, -0.06, 0);
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ShapeGeometry(dorsalShape);
  dorsalGeo.rotateY(Math.PI * 0.5);
  const dorsal = new THREE.Mesh(dorsalGeo, finMat);
  dorsal.position.set(0, 0.055, 0.018);
  bodyPivot.add(dorsal);

  const analGeo = new THREE.ShapeGeometry(dorsalShape);
  analGeo.rotateY(Math.PI * 0.5);
  analGeo.scale(1, -0.58, 0.72);
  const anal = new THREE.Mesh(analGeo, finMat);
  anal.position.set(0, -0.044, -0.042);
  bodyPivot.add(anal);

  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.quadraticCurveTo(0.045, 0.018, 0.056, -0.018);
  pecShape.quadraticCurveTo(0.025, -0.032, 0, -0.012);
  pecShape.closePath();
  const pecGeo = new THREE.ShapeGeometry(pecShape);

  const leftFin = new THREE.Mesh(pecGeo, finMat);
  leftFin.position.set(-0.042, -0.016, 0.032);
  leftFin.rotation.y = Math.PI * 0.72;
  bodyPivot.add(leftFin);

  const rightFin = new THREE.Mesh(pecGeo, finMat);
  rightFin.position.set(0.042, -0.016, 0.032);
  rightFin.rotation.y = -Math.PI * 0.28;
  bodyPivot.add(rightFin);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -0.125);
  bodyPivot.add(tailPivot);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0.015);
  tailShape.quadraticCurveTo(-0.068, 0.088, -0.115, 0.072);
  tailShape.quadraticCurveTo(-0.072, 0.018, -0.058, 0.0);
  tailShape.quadraticCurveTo(-0.072, -0.018, -0.112, -0.068);
  tailShape.quadraticCurveTo(-0.065, -0.084, 0, -0.015);
  tailShape.closePath();
  const tailGeo = new THREE.ShapeGeometry(tailShape);
  tailGeo.rotateY(-Math.PI * 0.5);
  const tailFin = new THREE.Mesh(tailGeo, finMat);
  tailPivot.add(tailFin);

  root.scale.setScalar(sizeScale);
  return { root, bodyPivot, tailPivot, leftFin, rightFin };
}

function buildCherryShrimpMesh(scale: number): {
  root: THREE.Group;
  legsGroup: THREE.Group;
  antL: THREE.Mesh;
  antR: THREE.Mesh;
} {
  const root = new THREE.Group();

  const shellMat = new THREE.MeshStandardMaterial({
    color: '#d93826',
    emissive: new THREE.Color('#4a0d06'),
    emissiveIntensity: 0.22,
    roughness: 0.32,
    metalness: 0.06,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef6346',
    roughness: 0.35,
    transparent: true,
    opacity: 0.85,
  });

  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), shellMat);
  thorax.scale.set(0.68, 0.78, 1.48);
  thorax.position.set(0, 0.046, 0.025);
  thorax.castShadow = true;
  root.add(thorax);

  const rostrum = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.048, 8), tailMat);
  rostrum.rotation.x = Math.PI * 0.44;
  rostrum.position.set(0, 0.05, 0.095);
  root.add(rostrum);

  const segSpecs = [
    { z: -0.032, y: 0.048, r: 0.034, rx: -0.15 },
    { z: -0.068, y: 0.042, r: 0.028, rx: -0.35 },
    { z: -0.098, y: 0.029, r: 0.022, rx: -0.55 },
    { z: -0.122, y: 0.014, r: 0.015, rx: -0.75 },
  ];
  for (const s of segSpecs) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(s.r, 10, 8), shellMat);
    seg.scale.set(0.72, 0.84, 1.25);
    seg.position.set(0, s.y, s.z);
    seg.rotation.x = s.rx;
    seg.castShadow = true;
    root.add(seg);
  }

  const fanGeo = new THREE.CircleGeometry(0.032, 8, -0.6, 1.2);
  fanGeo.rotateX(-Math.PI * 0.35);
  fanGeo.rotateY(Math.PI);
  const fan = new THREE.Mesh(fanGeo, tailMat);
  fan.position.set(0, 0.008, -0.138);
  root.add(fan);

  const eyeMat = new THREE.MeshStandardMaterial({ color: '#141110', roughness: 0.1 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 6), eyeMat);
    eye.position.set(side * 0.021, 0.056, 0.076);
    root.add(eye);
  }

  const antMat = new THREE.MeshBasicMaterial({
    color: '#fff2e0',
    transparent: true,
    opacity: 0.85,
  });
  const makeAntenna = (side: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.012, 0.052, 0.088),
      new THREE.Vector3(side * 0.052, 0.088, 0.145),
      new THREE.Vector3(side * 0.095, 0.115, 0.11),
      new THREE.Vector3(side * 0.125, 0.11, 0.02),
    ]);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0028, 5, false), antMat);
    mesh.userData.skipOutline = true;
    root.add(mesh);
    return mesh;
  };
  const antL = makeAntenna(-1);
  const antR = makeAntenna(1);

  const legsGroup = new THREE.Group();
  root.add(legsGroup);
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.002, 0.044, 5), tailMat);
      leg.position.set(side * 0.024, 0.022, 0.058 - i * 0.024);
      leg.rotation.z = side * 0.35;
      leg.rotation.x = 0.25 - i * 0.12;
      leg.userData.skipOutline = true;
      legsGroup.add(leg);
    }
  }

  root.scale.setScalar(scale);
  return { root, legsGroup, antL, antR };
}

function buildSnailMesh(scale: number): {
  root: THREE.Group;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
} {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#e8d8b7', roughness: 0.72 });
  const shellMat = new THREE.MeshStandardMaterial({
    color: '#a86432',
    roughness: 0.42,
    metalness: 0.05,
  });
  const whorlMat = new THREE.MeshStandardMaterial({ color: '#6b3a1b', roughness: 0.5 });

  const foot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), bodyMat);
  foot.scale.set(0.68, 0.42, 1.55);
  foot.position.set(0, 0.018, 0.01);
  root.add(foot);

  const shellOuter = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.024, 12, 20), shellMat);
  shellOuter.rotation.y = Math.PI * 0.5;
  shellOuter.position.set(0, 0.056, -0.012);
  shellOuter.castShadow = true;
  root.add(shellOuter);

  const shellInner = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.014, 10, 16), whorlMat);
  shellInner.rotation.y = Math.PI * 0.5;
  shellInner.position.set(0, 0.056, -0.012);
  root.add(shellInner);

  const stalkGeo = new THREE.CylinderGeometry(0.003, 0.0045, 0.036, 6);
  const eyeL = new THREE.Mesh(stalkGeo, bodyMat);
  eyeL.position.set(-0.014, 0.034, 0.068);
  eyeL.rotation.set(0.65, 0, 0.28);
  root.add(eyeL);

  const eyeR = new THREE.Mesh(stalkGeo, bodyMat);
  eyeR.position.set(0.014, 0.034, 0.068);
  eyeR.rotation.set(0.65, 0, -0.28);
  root.add(eyeR);

  root.scale.setScalar(scale);
  return { root, eyeL, eyeR };
}

export function createCreatures(aquascape: AquascapeRig, waterRig: WaterRig): CreaturesRig {
  const group = new THREE.Group();

  const fishes: FishAgent[] = [];
  const fishCount = 6;
  for (let i = 0; i < fishCount; i++) {
    const hueShift = (i - 2.5) * 0.012;
    const sizeScale = 0.88 + (i % 3) * 0.1;
    const built = buildNanoFishMesh(hueShift, sizeScale);

    const startPos = new THREE.Vector3(
      0.15 + Math.cos(i * 1.4) * 0.45,
      1.12 + (i % 3) * 0.17,
      -0.05 + Math.sin(i * 1.7) * 0.42
    );
    built.root.position.copy(startPos);
    group.add(built.root);

    fishes.push({
      ...built,
      pos: startPos,
      vel: new THREE.Vector3(Math.cos(i * 2.1) * 0.25, 0, Math.sin(i * 2.1) * 0.25),
      homeBias: new THREE.Vector3(0.24 + (i % 2) * 0.14, 1.24 + (i % 3 - 1) * 0.14, 0.05),
      phase: i * 1.37,
      speedScale: 0.85 + (i % 4) * 0.09,
      pauseTimer: 0,
      curiousTarget: null,
    });
  }

  const shrimps: ShrimpAgent[] = [];
  const perches = aquascape.shrimpPerches;
  const startIndices = [1, 3, 5, 7];

  startIndices.forEach((pIdx, i) => {
    const safeIdx = pIdx % Math.max(1, perches.length);
    const built = buildCherryShrimpMesh(0.95 + (i % 2) * 0.14);
    const p = perches[safeIdx].clone();
    built.root.position.copy(p);
    group.add(built.root);

    shrimps.push({
      ...built,
      pos: p,
      currentPerch: safeIdx,
      targetPerch: (safeIdx + 2) % perches.length,
      mode: 'graze',
      timer: 2.5 + i * 1.8,
      hopProgress: 0,
      hopStart: p.clone(),
      hopEnd: p.clone(),
      yaw: i * 1.5,
      phase: i * 2.1,
    });
  });

  const snails: SnailAgent[] = [];
  if (aquascape.stonePerches.length > 0) {
    const built1 = buildSnailMesh(1.0);
    const stoneCenter = aquascape.stonePerches[0].clone();
    group.add(built1.root);
    snails.push({
      ...built1,
      center: stoneCenter,
      radius: 0.12,
      angle: 0.5,
      speed: 0.14,
      mode: 'stone',
      glassZ: 0,
    });
  }
  const built2 = buildSnailMesh(0.86);
  group.add(built2.root);
  snails.push({
    ...built2,
    center: new THREE.Vector3(0.45, 0.65, INNER_HALF_D - 0.022),
    radius: 0.16,
    angle: 0.2,
    speed: 0.09,
    mode: 'glass',
    glassZ: INNER_HALF_D - 0.022,
  });

  const bubbles: BubbleParticle[] = [];
  const bubbleGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    opacity: 0.58,
    emissive: new THREE.Color('#e2f7f5'),
    emissiveIntensity: 0.25,
  });

  const pearlPoints = aquascape.plantPearlPoints;
  for (let i = 0; i < 34; i++) {
    const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    mesh.userData.skipOutline = true;
    const src = pearlPoints[i % pearlPoints.length];
    const startY = THREE.MathUtils.lerp(src.y, WATER_Y - 0.06, Math.random());
    const pos = new THREE.Vector3(
      src.x + (Math.random() - 0.5) * 0.08,
      startY,
      src.z + (Math.random() - 0.5) * 0.08
    );
    const sc = 0.45 + Math.random() * 0.85;
    mesh.scale.setScalar(sc);
    mesh.position.copy(pos);
    group.add(mesh);

    bubbles.push({
      mesh,
      pos,
      speed: 0.22 + Math.random() * 0.22,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 0.015 + Math.random() * 0.025,
      scale: sc,
      active: i < 22,
    });
    mesh.visible = i < 22;
  }

  const moteCount = 44;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds: Array<{ bx: number; by: number; bz: number; sp: number; ph: number }> = [];

  for (let i = 0; i < moteCount; i++) {
    const bx = (Math.random() - 0.5) * (INNER_HALF_W * 1.75);
    const by = 0.45 + Math.random() * (WATER_Y - 0.58);
    const bz = (Math.random() - 0.5) * (INNER_HALF_D * 1.75);
    moteSeeds.push({ bx, by, bz, sp: 0.35 + Math.random() * 0.8, ph: Math.random() * Math.PI * 2 });
    motePositions[i * 3] = bx;
    motePositions[i * 3 + 1] = by;
    motePositions[i * 3 + 2] = bz;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#fff6d6',
    size: 0.032,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.userData.skipOutline = true;
  group.add(motePoints);

  const foods: FoodPellet[] = [];
  const foodGeo = new THREE.DodecahedronGeometry(0.022, 0);
  const foodMat = new THREE.MeshStandardMaterial({
    color: '#d48636',
    emissive: new THREE.Color('#6b3b10'),
    emissiveIntensity: 0.18,
    roughness: 0.65,
  });
  for (let i = 0; i < 24; i++) {
    const mesh = new THREE.Mesh(foodGeo, foodMat);
    mesh.visible = false;
    group.add(mesh);
    foods.push({
      mesh,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      active: false,
      settled: false,
      age: 0,
    });
  }

  function spawnBubbleBurst(x: number, y: number, z: number, count = 5) {
    let spawned = 0;
    for (const b of bubbles) {
      if (!b.active) {
        b.active = true;
        b.mesh.visible = true;
        b.pos.set(x + (Math.random() - 0.5) * 0.14, y, z + (Math.random() - 0.5) * 0.14);
        b.speed = 0.28 + Math.random() * 0.24;
        b.scale = 0.4 + Math.random() * 0.7;
        b.mesh.scale.setScalar(b.scale);
        b.mesh.position.copy(b.pos);
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  function dropFood(x = 0.05, z = 0.05, count = 5) {
    let dropped = 0;
    const cx = THREE.MathUtils.clamp(x, -INNER_HALF_W * 0.72, INNER_HALF_W * 0.72);
    const cz = THREE.MathUtils.clamp(z, -INNER_HALF_D * 0.72, INNER_HALF_D * 0.72);
    waterRig.triggerRipple(cx, cz, 0.75);
    spawnBubbleBurst(cx, WATER_Y - 0.12, cz, 3);

    for (const f of foods) {
      if (!f.active) {
        f.active = true;
        f.settled = false;
        f.age = 0;
        f.pos.set(
          cx + (Math.random() - 0.5) * 0.28,
          WATER_Y - 0.03,
          cz + (Math.random() - 0.5) * 0.28
        );
        f.vel.set((Math.random() - 0.5) * 0.08, -0.14 - Math.random() * 0.06, (Math.random() - 0.5) * 0.08);
        f.mesh.position.copy(f.pos);
        f.mesh.visible = true;
        dropped++;
        if (dropped >= count) break;
      }
    }
  }

  const tmpVec = new THREE.Vector3();
  const steer = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  return {
    group,
    dropFood,
    spawnBubbleBurst,
    update(time: number, dt: number) {
      const clampedDt = Math.min(dt, 0.05);

      for (const f of foods) {
        if (!f.active) continue;
        f.age += clampedDt;
        if (!f.settled) {
          f.pos.x += (f.vel.x + Math.sin(time * 2.5 + f.age * 4) * 0.03) * clampedDt;
          f.pos.z += (f.vel.z + Math.cos(time * 2.1 + f.age * 3) * 0.03) * clampedDt;
          f.pos.y += f.vel.y * clampedDt;
          f.vel.x *= 0.96;
          f.vel.z *= 0.96;

          const floorY = sandHeightAt(f.pos.x, f.pos.z) + 0.025;
          if (f.pos.y <= floorY) {
            f.pos.y = floorY;
            f.settled = true;
          }
        }
        f.mesh.position.copy(f.pos);
        f.mesh.rotation.x += clampedDt * 1.4;
        f.mesh.rotation.y += clampedDt * 1.1;

        if (f.age > 26) {
          f.active = false;
          f.mesh.visible = false;
        }
      }

      const schoolCenter = new THREE.Vector3();
      for (const f of fishes) schoolCenter.add(f.pos);
      schoolCenter.divideScalar(fishes.length);

      for (let i = 0; i < fishes.length; i++) {
        const fish = fishes[i];
        steer.set(0, 0, 0);

        let nearestFood: FoodPellet | null = null;
        let nearestFoodDist = 1.65;
        for (const fp of foods) {
          if (!fp.active) continue;
          const d = fish.pos.distanceTo(fp.pos);
          if (d < nearestFoodDist) {
            nearestFoodDist = d;
            nearestFood = fp;
          }
        }

        if (nearestFood) {
          tmpVec.subVectors(nearestFood.pos, fish.pos).normalize();
          steer.addScaledVector(tmpVec, 1.55);
          if (nearestFoodDist < 0.12) {
            nearestFood.active = false;
            nearestFood.mesh.visible = false;
            spawnBubbleBurst(fish.pos.x, fish.pos.y, fish.pos.z, 2);
          }
        } else {
          const orbitGoal = tmpVec.set(
            Math.sin(time * 0.34 + fish.phase * 0.5) * 0.62 + 0.1,
            1.16 + Math.sin(time * 0.45 + fish.phase) * 0.28,
            Math.cos(time * 0.28 + fish.phase * 0.4) * 0.55
          );
          steer.addScaledVector(orbitGoal.sub(fish.pos), 0.38);

          tmpVec.subVectors(schoolCenter, fish.pos);
          steer.addScaledVector(tmpVec, 0.26);

          for (let j = 0; j < fishes.length; j++) {
            if (i === j) continue;
            const other = fishes[j];
            const dist = fish.pos.distanceTo(other.pos);
            if (dist < 0.32 && dist > 0.001) {
              tmpVec.subVectors(fish.pos, other.pos).normalize();
              steer.addScaledVector(tmpVec, (0.32 - dist) * 2.2);
            }
            if (dist < 0.72) {
              steer.addScaledVector(other.vel, 0.14);
            }
          }
        }

        const wallMargin = 0.28;
        if (fish.pos.x > INNER_HALF_W - wallMargin) steer.x -= 1.8;
        if (fish.pos.x < -INNER_HALF_W + wallMargin) steer.x += 1.8;
        if (fish.pos.z > INNER_HALF_D - wallMargin) steer.z -= 1.8;
        if (fish.pos.z < -INNER_HALF_D + wallMargin) steer.z += 1.8;

        const minY = sandHeightAt(fish.pos.x, fish.pos.z) + 0.28;
        const maxY = WATER_Y - 0.18;
        if (fish.pos.y < minY) steer.y += 2.1;
        if (fish.pos.y > maxY) steer.y -= 2.1;

        const woodCenterDist = Math.hypot(fish.pos.x + 0.08, fish.pos.y - 0.75, fish.pos.z + 0.04);
        if (woodCenterDist < 0.36) {
          steer.x += (fish.pos.x + 0.08) * 2.5;
          steer.y += (fish.pos.y - 0.75) * 2.5;
          steer.z += (fish.pos.z + 0.04) * 2.5;
        }

        fish.vel.addScaledVector(steer, clampedDt);

        const curiousMod = nearestFood
          ? 1.65
          : 0.65 + 0.35 * Math.sin(time * 0.75 + fish.phase * 1.9);
        const maxSpeed = 0.44 * fish.speedScale * curiousMod;
        const minSpeed = 0.11 * fish.speedScale;
        const curSpeed = fish.vel.length();
        if (curSpeed > maxSpeed) fish.vel.multiplyScalar(maxSpeed / curSpeed);
        else if (curSpeed < minSpeed && curSpeed > 0.0001) fish.vel.multiplyScalar(minSpeed / curSpeed);

        fish.pos.addScaledVector(fish.vel, clampedDt);
        fish.pos.x = THREE.MathUtils.clamp(fish.pos.x, -INNER_HALF_W + 0.16, INNER_HALF_W - 0.16);
        fish.pos.z = THREE.MathUtils.clamp(fish.pos.z, -INNER_HALF_D + 0.16, INNER_HALF_D - 0.16);
        fish.pos.y = THREE.MathUtils.clamp(fish.pos.y, minY - 0.06, maxY + 0.04);

        fish.root.position.copy(fish.pos);

        if (fish.vel.lengthSq() > 0.0004) {
          lookTarget.copy(fish.pos).add(fish.vel);
          const m = new THREE.Matrix4().lookAt(lookTarget, fish.pos, THREE.Object3D.DEFAULT_UP);
          const targetQuat = new THREE.Quaternion().setFromRotationMatrix(m);
          fish.root.quaternion.slerp(targetQuat, Math.min(1, clampedDt * 6.5));
        }

        const swimFreq = 7.5 + curSpeed * 18.0;
        const wig = Math.sin(time * swimFreq + fish.phase);
        fish.tailPivot.rotation.y = wig * (0.28 + curSpeed * 0.45);
        fish.bodyPivot.rotation.y = -wig * 0.065;
        fish.leftFin.rotation.z = Math.sin(time * swimFreq * 0.7 + fish.phase) * 0.32;
        fish.rightFin.rotation.z = -Math.sin(time * swimFreq * 0.7 + fish.phase) * 0.32;
      }

      for (const sh of shrimps) {
        sh.antL.rotation.y = Math.sin(time * 2.6 + sh.phase) * 0.18;
        sh.antR.rotation.y = -Math.sin(time * 2.3 + sh.phase + 0.8) * 0.18;

        if (sh.mode === 'graze') {
          sh.timer -= clampedDt;
          sh.legsGroup.position.y = Math.sin(time * 18.0 + sh.phase) * 0.003;
          const nudgeX = Math.sin(time * 0.65 + sh.phase) * 0.025;
          const nudgeZ = Math.cos(time * 0.55 + sh.phase) * 0.022;
          const anchor = perches[sh.currentPerch];
          sh.pos.set(anchor.x + nudgeX, anchor.y, anchor.z + nudgeZ);
          sh.root.position.copy(sh.pos);
          sh.root.rotation.set(0, sh.yaw + Math.sin(time * 0.45 + sh.phase) * 0.35, 0);

          if (sh.timer <= 0) {
            sh.mode = 'hop';
            sh.hopProgress = 0;
            sh.hopStart.copy(sh.pos);
            let next = Math.floor(Math.random() * perches.length);
            if (next === sh.currentPerch) next = (next + 1) % perches.length;
            sh.targetPerch = next;
            sh.hopEnd.copy(perches[next]);
            sh.yaw = Math.atan2(sh.hopEnd.x - sh.hopStart.x, sh.hopEnd.z - sh.hopStart.z);
          }
        } else {
          sh.hopProgress += clampedDt * 0.58;
          const t = Math.min(1, sh.hopProgress);
          const smoothT = t * t * (3 - 2 * t);
          sh.pos.lerpVectors(sh.hopStart, sh.hopEnd, smoothT);
          sh.pos.y += Math.sin(t * Math.PI) * 0.24;
          sh.root.position.copy(sh.pos);
          sh.root.rotation.set(Math.cos(t * Math.PI) * -0.28, sh.yaw, 0);
          sh.legsGroup.position.y = Math.sin(time * 28.0) * 0.005;

          if (t >= 1) {
            sh.currentPerch = sh.targetPerch;
            sh.mode = 'graze';
            sh.timer = 4.2 + Math.random() * 5.0;
          }
        }
      }

      for (const sn of snails) {
        sn.angle += sn.speed * clampedDt;
        sn.eyeL.rotation.z = 0.25 + Math.sin(time * 2.2) * 0.14;
        sn.eyeR.rotation.z = -0.25 - Math.sin(time * 2.0 + 0.6) * 0.14;

        if (sn.mode === 'stone') {
          const sx = sn.center.x + Math.cos(sn.angle) * sn.radius;
          const sz = sn.center.z + Math.sin(sn.angle) * sn.radius;
          sn.root.position.set(sx, sn.center.y - 0.02, sz);
          sn.root.rotation.set(0, -sn.angle, 0);
        } else {
          const gx = sn.center.x + Math.sin(sn.angle) * 0.26;
          const gy = sn.center.y + Math.cos(sn.angle * 0.7) * 0.14;
          sn.root.position.set(gx, gy, sn.glassZ);
          sn.root.rotation.set(-Math.PI * 0.5, 0, Math.atan2(-Math.sin(sn.angle * 0.7) * 0.14, Math.cos(sn.angle) * 0.26));
        }
      }

      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (!b.active) continue;
        b.pos.y += b.speed * clampedDt;
        const wx = b.pos.x + Math.sin(time * 3.4 + b.wobblePhase) * b.wobbleAmp;
        const wz = b.pos.z + Math.cos(time * 2.8 + b.wobblePhase) * b.wobbleAmp;
        b.mesh.position.set(wx, b.pos.y, wz);

        const surfaceY = WATER_Y + waterWaveOffset(wx, wz, time);
        if (b.pos.y >= surfaceY - 0.02) {
          if (i < 22) {
            const src = pearlPoints[Math.floor(Math.random() * pearlPoints.length)];
            b.pos.set(
              src.x + (Math.random() - 0.5) * 0.08,
              src.y,
              src.z + (Math.random() - 0.5) * 0.08
            );
          } else {
            b.active = false;
            b.mesh.visible = false;
          }
        }
      }

      const posArr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const m = moteSeeds[i];
        const mx = m.bx + Math.sin(time * 0.42 * m.sp + m.ph) * 0.16;
        const my = m.by + Math.cos(time * 0.36 * m.sp + m.ph * 1.4) * 0.1;
        const mz = m.bz + Math.sin(time * 0.31 * m.sp + m.ph * 0.8) * 0.16;
        posArr.setXYZ(i, mx, my, mz);
      }
      posArr.needsUpdate = true;
    },
  };
}
