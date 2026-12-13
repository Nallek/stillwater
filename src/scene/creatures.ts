import * as THREE from 'three';
import { FaunaItemId } from '../game/catalog';
import { EcosystemState } from '../game/ecosystem';
import { AquascapeRig, TankColliders } from './aquascape';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';
import { WaterRig, waterWaveOffset } from './water';

export type SpeciesId = FaunaItemId;

export interface PreferenceCheck {
  label: string;
  status: 'thriving' | 'neutral' | 'wants';
  detail: string;
}

export interface CreatureSnapshot {
  id: string;
  name: string;
  speciesId: SpeciesId;
  speciesName: string;
  latinName: string;
  role: string;
  speciesNote: string;
  personality: string;
  favoriteThing: string;
  activity: string;
  health: number;
  happiness: number;
  satiety: number;
  preferences: PreferenceCheck[];
}

export interface CreaturesRig {
  group: THREE.Group;
  addCreature: (species: FaunaItemId) => { id: string; name: string };
  dropFood: (x?: number, z?: number, count?: number) => void;
  spawnBubbleBurst: (x: number, y: number, z: number, count?: number) => void;
  notifyWaterAeration: () => void;
  getPickables: () => THREE.Object3D[];
  getCreatureSnapshot: (id: string, eco: EcosystemState) => CreatureSnapshot | null;
  getCreaturePosition: (id: string, out: THREE.Vector3) => boolean;
  setSelectedCreature: (id: string | null) => void;
  getAverageHappiness: () => number;
  update: (time: number, dt: number, eco: EcosystemState) => void;
}

interface SpeciesProfile {
  speciesName: string;
  latinName: string;
  role: string;
  speciesNote: string;
}

const SPECIES_PROFILES: Record<SpeciesId, SpeciesProfile> = {
  rasbora: {
    speciesName: 'Ember Honey Rasbora',
    latinName: 'Trigonostigma melleus',
    role: 'Mid-Water Schooler',
    speciesNote:
      'Gentle sunlit schoolers that feel bravest in groups of five or more, gliding between tall Vallisneria and cozy hides.',
  },
  danio: {
    speciesName: 'Pearl Mist Danio',
    latinName: 'Danio albolineatus',
    role: 'Upper-Water Swimmer',
    speciesNote:
      'Shimmering rose-pearl swimmers that dance near sunlit surface ripples and seek shelter beneath trailing Frogbit roots.',
  },
  shrimp: {
    speciesName: 'Ruby Cherry Shrimp',
    latinName: 'Neocaridina davidi',
    role: 'Moss & Biofilm Grazer',
    speciesNote:
      'Tireless crimson gardeners that comb driftwood moss and almond leaves for biofilm, keeping every leaf sparkling.',
  },
  blueShrimp: {
    speciesName: 'Blue Velvet Shrimp',
    latinName: 'Neocaridina davidi var. blue',
    role: 'Rare Biofilm Gardener',
    speciesNote:
      'A prized sapphire-blue morph that flourishes in crystal-clear, well-oxygenated water carpeted with velvety moss.',
  },
  snail: {
    speciesName: 'Honey Ramshorn Snail',
    latinName: 'Planorbella duryi',
    role: 'Glass & Stone Polisher',
    speciesNote:
      'Unhurried amber-shelled grazers that polish sunlit stones and glass panes, cycling stray algae into plant food.',
  },
};

const NAME_POOLS: Record<SpeciesId, Array<{ name: string; personality: string; favoriteThing: string }>> = {
  rasbora: [
    { name: 'Pip', personality: 'Curious Explorer', favoriteThing: 'Tall Vallisneria & sunlit hides' },
    { name: 'Saffron', personality: 'Calm School Leader', favoriteThing: 'Open mid-water glides' },
    { name: 'Milo', personality: 'Eager Nibbler', favoriteThing: 'Fresh sinking food morsels' },
    { name: 'Clover', personality: 'Shy Fern-Lover', favoriteThing: 'Terracotta hides & shady ferns' },
    { name: 'Bramble', personality: 'Playful Darter', favoriteThing: 'Surface ripples & bubbles' },
    { name: 'Tansy', personality: 'Gentle Drifter', favoriteThing: 'Warm afternoon sunbeams' },
    { name: 'Marigold', personality: 'Bold Swimmer', favoriteThing: 'Exploring mossy clay amphorae' },
    { name: 'Sorrel', personality: 'Peaceful Shadow', favoriteThing: 'Quiet groups of companions' },
    { name: 'Honeydew', personality: 'Bubble Chaser', favoriteThing: 'Pearling O₂ streams' },
  ],
  danio: [
    { name: 'Opal', personality: 'Surface Dancer', favoriteThing: 'Floating Frogbit & crisp O₂' },
    { name: 'Lyra', personality: 'Graceful Glider', favoriteThing: 'Bright crimson Ludwigia stems' },
    { name: 'Peony', personality: 'Sunbeam Chaser', favoriteThing: 'Freshly rippled water' },
    { name: 'Gossamer', personality: 'Curious Scout', favoriteThing: 'Open sunlit headroom' },
    { name: 'Vesper', personality: 'Shimmering Dart', favoriteThing: 'Fellow Pearl Danios' },
    { name: 'Iris', personality: 'Serene Cruiser', favoriteThing: 'Dappled surface reflections' },
  ],
  shrimp: [
    { name: 'Biscuit', personality: 'Moss Perfectionist', favoriteThing: 'Plush sunlit driftwood moss' },
    { name: 'Nori', personality: 'Acrobatic Hopper', favoriteThing: 'High driftwood spires' },
    { name: 'Maple', personality: 'Gentle Forager', favoriteThing: 'Soothing Indian almond leaves' },
    { name: 'Paprika', personality: 'Dainty Explorer', favoriteThing: 'Terracotta hide moss caps' },
    { name: 'Chili', personality: 'Busy Gardener', favoriteThing: 'Biofilm on porous lava rock' },
    { name: 'Cinnamon', personality: 'Shy Nibbler', favoriteThing: 'Quiet mossy nooks' },
    { name: 'Ember', personality: 'Antenna Waver', favoriteThing: 'Fallen food crumbs' },
    { name: 'Poppy', personality: 'Sun-Bather', favoriteThing: 'Warm mossy arches' },
  ],
  blueShrimp: [
    { name: 'Cobalt', personality: 'Jewel Gardener', favoriteThing: 'Crystal clarity & velvet moss' },
    { name: 'Indigo', personality: 'Calm Percher', favoriteThing: 'Almond leaf tannins' },
    { name: 'Lapis', personality: 'Dainty Swimmer', favoriteThing: 'Porous lava rock biofilm' },
    { name: 'Marina', personality: 'Graceful Forager', favoriteThing: 'Peaceful tankmates & moss' },
    { name: 'Azure', personality: 'Quiet Observer', favoriteThing: 'Shady terracotta shelters' },
  ],
  snail: [
    { name: 'Pebble', personality: 'Unhurried Philosopher', favoriteThing: 'Sunlit river & quartz stones' },
    { name: 'Hazel', personality: 'Window-Gazing Cleaner', favoriteThing: 'Sunlit front glass biofilm' },
    { name: 'Acorn', personality: 'Stone Polisher', favoriteThing: 'Smooth quartz pebbles' },
    { name: 'Nutmeg', personality: 'Gentle Voyager', favoriteThing: 'Warm algae-dusted surfaces' },
  ],
};

interface IndividualMeta {
  id: string;
  name: string;
  speciesId: SpeciesId;
  personality: string;
  favoriteThing: string;
  health: number;
  happiness: number;
  satiety: number;
  activity: string;
  hitMesh: THREE.Mesh;
}

interface FishAgent extends IndividualMeta {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  phase: number;
  swimPhase: number;
  speedScale: number;
  preferredY: number;
  nearbyFriends: number;
}

interface ShrimpAgent extends IndividualMeta {
  root: THREE.Group;
  legsGroup: THREE.Group;
  antL: THREE.Mesh;
  antR: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  currentPerch: number;
  targetPerch: number;
  mode: 'graze' | 'hop';
  timer: number;
  hopProgress: number;
  hopStart: THREE.Vector3;
  hopEnd: THREE.Vector3;
  yaw: number;
  phase: number;
  legPhase: number;
}

interface SnailAgent extends IndividualMeta {
  root: THREE.Group;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  center: THREE.Vector3;
  stoneRadius: number;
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

// ---------------------------------------------------------------------------
// Solid 3D Collision Helpers
// ---------------------------------------------------------------------------
const _ab = new THREE.Vector3();
const _ap = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _push = new THREE.Vector3();

function closestPointOnSegment(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
  out: THREE.Vector3
): THREE.Vector3 {
  _ab.subVectors(b, a);
  const lenSq = _ab.lengthSq();
  if (lenSq < 1e-8) return out.copy(a);
  _ap.subVectors(p, a);
  const t = THREE.MathUtils.clamp(_ap.dot(_ab) / lenSq, 0, 1);
  return out.copy(a).addScaledVector(_ab, t);
}

function resolveHardscapeCollision(
  pos: THREE.Vector3,
  vel: THREE.Vector3 | null,
  radius: number,
  colliders: TankColliders,
  keepBelowSurface = true
): boolean {
  let hit = false;

  for (let iter = 0; iter < 2; iter++) {
    for (const cap of colliders.capsules) {
      closestPointOnSegment(pos, cap.a, cap.b, _closest);
      _push.subVectors(pos, _closest);
      const distSq = _push.lengthSq();
      const minDist = cap.radius + radius;
      if (distSq < minDist * minDist) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) _push.divideScalar(dist);
        else _push.set(0, 1, 0);
        pos.copy(_closest).addScaledVector(_push, minDist);
        if (vel) {
          const vn = vel.dot(_push);
          if (vn < 0) vel.addScaledVector(_push, -vn * 1.15);
        }
      }
    }

    for (const sp of colliders.spheres) {
      _push.subVectors(pos, sp.center);
      const distSq = _push.lengthSq();
      const minDist = sp.radius + radius;
      if (distSq < minDist * minDist) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) _push.divideScalar(dist);
        else _push.set(0, 1, 0);
        pos.copy(sp.center).addScaledVector(_push, minDist);
        if (vel) {
          const vn = vel.dot(_push);
          if (vn < 0) vel.addScaledVector(_push, -vn * 1.15);
        }
      }
    }

    const maxX = INNER_HALF_W - radius - 0.03;
    const maxZ = INNER_HALF_D - radius - 0.03;
    if (pos.x > maxX) {
      pos.x = maxX;
      if (vel && vel.x > 0) vel.x *= -0.3;
      hit = true;
    } else if (pos.x < -maxX) {
      pos.x = -maxX;
      if (vel && vel.x < 0) vel.x *= -0.3;
      hit = true;
    }

    if (pos.z > maxZ) {
      pos.z = maxZ;
      if (vel && vel.z > 0) vel.z *= -0.3;
      hit = true;
    } else if (pos.z < -maxZ) {
      pos.z = -maxZ;
      if (vel && vel.z < 0) vel.z *= -0.3;
      hit = true;
    }

    const floorY = sandHeightAt(pos.x, pos.z) + radius + 0.02;
    if (pos.y < floorY) {
      pos.y = floorY;
      if (vel && vel.y < 0) vel.y *= -0.25;
      hit = true;
    }

    if (keepBelowSurface) {
      const ceilY = WATER_Y - radius - 0.06;
      if (pos.y > ceilY) {
        pos.y = ceilY;
        if (vel && vel.y > 0) vel.y *= -0.25;
        hit = true;
      }
    }
  }

  return hit;
}

// ---------------------------------------------------------------------------
// Creature Mesh Builders
// ---------------------------------------------------------------------------
function makeHitSphere(radius: number, creatureId: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  mesh.userData.creatureId = creatureId;
  mesh.userData.skipOutline = true;
  return mesh;
}

function buildFishMesh(species: 'rasbora' | 'danio', hueShift: number, sizeScale: number, creatureId: string) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const hitMesh = makeHitSphere(0.19, creatureId);
  root.add(hitMesh);

  const isDanio = species === 'danio';
  const bodyColor = new THREE.Color(isDanio ? '#c993b8' : '#eba044').offsetHSL(hueShift, 0.04, hueShift * 0.4);
  const bellyColor = new THREE.Color(isDanio ? '#f8ecf4' : '#fde5b8');
  const finColor = new THREE.Color(isDanio ? '#e8bad4' : '#f7be72').offsetHSL(hueShift * 0.6, 0.02, 0.04);
  const stripeCol = isDanio ? '#8ab2d8' : '#d96e32';

  const bodyGeo = new THREE.SphereGeometry(0.088, 18, 14);
  const bPos = bodyGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);

    const nz = z / 0.088;
    const taper = nz < 0 ? 1.0 + nz * 0.56 : 1.0 - Math.pow(nz, 2.2) * 0.22;
    const fx = x * (isDanio ? 0.5 : 0.56) * Math.max(0.24, taper);
    const fy = y * (isDanio ? 0.72 : 0.82) * Math.max(0.28, taper) + (nz > 0 ? 0.004 * nz : 0);
    const fz = z * (isDanio ? 1.85 : 1.62);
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

  const bodyMesh = new THREE.Mesh(
    bodyGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: isDanio ? 0.28 : 0.36,
      metalness: isDanio ? 0.14 : 0.06,
    })
  );
  bodyMesh.castShadow = true;
  bodyPivot.add(bodyMesh);

  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeCol,
    roughness: 0.38,
    transparent: true,
    opacity: 0.75,
  });
  const stripeGeo = new THREE.SphereGeometry(0.04, 10, 8);
  stripeGeo.scale(0.3, 0.22, isDanio ? 2.15 : 1.8);
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(side * (isDanio ? 0.032 : 0.036), 0.004, -0.01);
    bodyPivot.add(stripe);
  }

  const eyeMat = new THREE.MeshStandardMaterial({ color: '#181412', roughness: 0.08, metalness: 0.12 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyeGeo = new THREE.SphereGeometry(0.0155, 10, 8);
  const dotGeo = new THREE.SphereGeometry(0.0052, 6, 6);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * (isDanio ? 0.031 : 0.034), 0.014, isDanio ? 0.098 : 0.084);
    bodyPivot.add(eye);

    const catchlight = new THREE.Mesh(dotGeo, catchlightMat);
    catchlight.position.set(side * (isDanio ? 0.038 : 0.041), 0.02, isDanio ? 0.107 : 0.093);
    catchlight.userData.skipOutline = true;
    bodyPivot.add(catchlight);
  }

  const finMat = new THREE.MeshStandardMaterial({
    color: finColor,
    roughness: 0.45,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });

  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0, 0);
  dorsalShape.quadraticCurveTo(0.02, 0.072, -0.048, 0.062);
  dorsalShape.quadraticCurveTo(-0.072, 0.03, -0.058, 0);
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ShapeGeometry(dorsalShape);
  dorsalGeo.rotateY(Math.PI * 0.5);
  const dorsal = new THREE.Mesh(dorsalGeo, finMat);
  dorsal.position.set(0, isDanio ? 0.048 : 0.055, 0.016);
  bodyPivot.add(dorsal);

  const analGeo = new THREE.ShapeGeometry(dorsalShape);
  analGeo.rotateY(Math.PI * 0.5);
  analGeo.scale(1, -0.56, 0.72);
  const anal = new THREE.Mesh(analGeo, finMat);
  anal.position.set(0, -0.042, -0.042);
  bodyPivot.add(anal);

  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.quadraticCurveTo(0.044, 0.016, 0.054, -0.016);
  pecShape.quadraticCurveTo(0.024, -0.03, 0, -0.012);
  pecShape.closePath();
  const pecGeo = new THREE.ShapeGeometry(pecShape);

  const leftFin = new THREE.Mesh(pecGeo, finMat);
  leftFin.position.set(-0.04, -0.016, 0.03);
  leftFin.rotation.y = Math.PI * 0.72;
  bodyPivot.add(leftFin);

  const rightFin = new THREE.Mesh(pecGeo, finMat);
  rightFin.position.set(0.04, -0.016, 0.03);
  rightFin.rotation.y = -Math.PI * 0.28;
  bodyPivot.add(rightFin);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, isDanio ? -0.14 : -0.122);
  bodyPivot.add(tailPivot);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0.015);
  tailShape.quadraticCurveTo(-0.068, 0.088, -0.118, 0.072);
  tailShape.quadraticCurveTo(-0.072, 0.016, -0.058, 0.0);
  tailShape.quadraticCurveTo(-0.072, -0.016, -0.116, -0.068);
  tailShape.quadraticCurveTo(-0.064, -0.084, 0, -0.015);
  tailShape.closePath();
  const tailGeo = new THREE.ShapeGeometry(tailShape);
  tailGeo.rotateY(-Math.PI * 0.5);
  tailPivot.add(new THREE.Mesh(tailGeo, finMat));

  root.scale.setScalar(sizeScale);
  return { root, bodyPivot, tailPivot, leftFin, rightFin, hitMesh };
}

function buildShrimpMesh(species: 'shrimp' | 'blueShrimp', scale: number, creatureId: string) {
  const root = new THREE.Group();
  const hitMesh = makeHitSphere(0.17, creatureId);
  hitMesh.position.y = 0.04;
  root.add(hitMesh);

  const isBlue = species === 'blueShrimp';
  const shellMat = new THREE.MeshStandardMaterial({
    color: isBlue ? '#326dc4' : '#de3b28',
    emissive: new THREE.Color(isBlue ? '#0d234a' : '#4a0d06'),
    emissiveIntensity: 0.24,
    roughness: 0.3,
    metalness: isBlue ? 0.1 : 0.05,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: isBlue ? '#65a2eb' : '#f26a4b',
    roughness: 0.36,
    transparent: true,
    opacity: 0.86,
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

  const antMat = new THREE.MeshBasicMaterial({ color: '#fff4e3', transparent: true, opacity: 0.88 });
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
  return { root, legsGroup, antL, antR, hitMesh };
}

function buildSnailMesh(scale: number, creatureId: string) {
  const root = new THREE.Group();
  const hitMesh = makeHitSphere(0.16, creatureId);
  hitMesh.position.y = 0.045;
  root.add(hitMesh);

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#efe0c0', roughness: 0.72 });
  const shellMat = new THREE.MeshStandardMaterial({ color: '#c47539', roughness: 0.4, metalness: 0.05 });
  const whorlMat = new THREE.MeshStandardMaterial({ color: '#7a421c', roughness: 0.48 });

  const foot = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), bodyMat);
  foot.scale.set(0.7, 0.36, 1.52);
  foot.position.set(0, 0.015, 0.01);
  root.add(foot);

  const shellOuter = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.024, 12, 20), shellMat);
  shellOuter.rotation.y = Math.PI * 0.5;
  shellOuter.position.set(0, 0.056, -0.012);
  shellOuter.castShadow = true;
  root.add(shellOuter);

  const shellInner = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.014, 10, 16), whorlMat);
  shellInner.rotation.y = Math.PI * 0.5;
  shellInner.position.set(0, 0.056, -0.012);
  root.add(shellInner);

  const stalkGeo = new THREE.CylinderGeometry(0.0032, 0.0046, 0.036, 6);
  const eyeL = new THREE.Mesh(stalkGeo, bodyMat);
  eyeL.position.set(-0.015, 0.028, 0.072);
  eyeL.rotation.set(0.68, 0, 0.28);
  root.add(eyeL);

  const eyeR = new THREE.Mesh(stalkGeo, bodyMat);
  eyeR.position.set(0.015, 0.028, 0.072);
  eyeR.rotation.set(0.68, 0, -0.28);
  root.add(eyeR);

  root.scale.setScalar(scale);
  return { root, eyeL, eyeR, hitMesh };
}

// ---------------------------------------------------------------------------
// Main Dynamic Creature Manager
// ---------------------------------------------------------------------------
export function createCreatures(aquascape: AquascapeRig, waterRig: WaterRig): CreaturesRig {
  const group = new THREE.Group();
  const colliders = aquascape.colliders;
  const pickables: THREE.Object3D[] = [];

  const fishes: FishAgent[] = [];
  const shrimps: ShrimpAgent[] = [];
  const snails: SnailAgent[] = [];

  const nameIndex: Record<SpeciesId, number> = {
    rasbora: 0,
    danio: 0,
    shrimp: 0,
    blueShrimp: 0,
    snail: 0,
  };

  // Selection halo ring
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.138, 32),
    new THREE.MeshBasicMaterial({
      color: '#fff2be',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthTest: false,
    })
  );
  selectionRing.visible = false;
  selectionRing.renderOrder = 20;
  selectionRing.userData.skipOutline = true;
  group.add(selectionRing);
  let selectedId: string | null = null;

  function nextIdentity(species: SpeciesId) {
    const pool = NAME_POOLS[species];
    const idx = nameIndex[species];
    nameIndex[species] += 1;
    const base = pool[idx % pool.length];
    const suffix = idx >= pool.length ? ` ${Math.floor(idx / pool.length) + 1}` : '';
    return {
      id: `${species}-${idx}`,
      name: `${base.name}${suffix}`,
      personality: base.personality,
      favoriteThing: base.favoriteThing,
    };
  }

  function addCreature(species: FaunaItemId): { id: string; name: string } {
    const identity = nextIdentity(species);

    if (species === 'rasbora' || species === 'danio') {
      const idx = fishes.length;
      const hueShift = ((idx % 5) - 2) * 0.012;
      const sizeScale = (species === 'danio' ? 0.94 : 0.9) + (idx % 3) * 0.07;
      const built = buildFishMesh(species, hueShift, sizeScale, identity.id);
      pickables.push(built.hitMesh);

      const startPos = new THREE.Vector3(
        (Math.random() - 0.5) * 0.9,
        species === 'danio' ? 1.54 : 1.24 + (idx % 3) * 0.12,
        (Math.random() - 0.5) * 0.85
      );
      resolveHardscapeCollision(startPos, null, 0.115, colliders, true);
      built.root.position.copy(startPos);
      group.add(built.root);

      fishes.push({
        id: identity.id,
        name: identity.name,
        speciesId: species,
        personality: identity.personality,
        favoriteThing: identity.favoriteThing,
        health: 94,
        happiness: 84,
        satiety: 72,
        activity: species === 'danio' ? 'Gliding beneath the sunlit surface' : 'Schooling calmly in mid-water',
        ...built,
        pos: startPos,
        vel: new THREE.Vector3(Math.cos(idx * 2.1) * 0.2, 0, Math.sin(idx * 2.1) * 0.2),
        radius: 0.11 * sizeScale,
        phase: idx * 1.43,
        swimPhase: idx * 1.9,
        speedScale: (species === 'danio' ? 0.96 : 0.84) + (idx % 4) * 0.06,
        preferredY: species === 'danio' ? 1.56 : 1.25,
        nearbyFriends: fishes.length,
      });
      spawnBubbleBurst(startPos.x, startPos.y, startPos.z, 4);
      return { id: identity.id, name: identity.name };
    }

    if (species === 'shrimp' || species === 'blueShrimp') {
      const idx = shrimps.length;
      const perches = aquascape.shrimpPerches;
      const occupied = new Set(shrimps.map((s) => s.currentPerch));
      let perchIdx = idx % Math.max(1, perches.length);
      for (let p = 0; p < perches.length; p++) {
        if (!occupied.has(p)) {
          perchIdx = p;
          break;
        }
      }
      const scale = 0.94 + (idx % 2) * 0.12;
      const built = buildShrimpMesh(species, scale, identity.id);
      pickables.push(built.hitMesh);

      const p = perches[perchIdx].clone();
      built.root.position.copy(p);
      group.add(built.root);

      shrimps.push({
        id: identity.id,
        name: identity.name,
        speciesId: species,
        personality: identity.personality,
        favoriteThing: identity.favoriteThing,
        health: 95,
        happiness: 88,
        satiety: 78,
        activity: 'Grazing velvet driftwood moss',
        ...built,
        pos: p,
        radius: 0.085,
        currentPerch: perchIdx,
        targetPerch: (perchIdx + 2) % perches.length,
        mode: 'graze',
        timer: 3.2 + idx * 1.6,
        hopProgress: 0,
        hopStart: p.clone(),
        hopEnd: p.clone(),
        yaw: idx * 1.5,
        phase: idx * 2.1,
        legPhase: idx * 1.3,
      });
      spawnBubbleBurst(p.x, p.y + 0.08, p.z, 3);
      return { id: identity.id, name: identity.name };
    }

    // Snail
    const idx = snails.length;
    const isGlass = idx % 2 === 1;
    const built = buildSnailMesh(isGlass ? 0.88 : 1.0, identity.id);
    pickables.push(built.hitMesh);
    group.add(built.root);

    if (!isGlass && aquascape.stonePerches.length > 0) {
      const stoneCenter = aquascape.stonePerches[Math.floor(idx / 2) % aquascape.stonePerches.length].clone();
      snails.push({
        id: identity.id,
        name: identity.name,
        speciesId: 'snail',
        personality: identity.personality,
        favoriteThing: identity.favoriteThing,
        health: 96,
        happiness: 90,
        satiety: 84,
        activity: 'Polishing a sunlit river stone',
        ...built,
        pos: stoneCenter.clone(),
        radius: 0.075,
        center: stoneCenter,
        stoneRadius: 0.11,
        angle: idx * 1.4 + 0.5,
        speed: 0.11,
        mode: 'stone',
        glassZ: 0,
      });
    } else {
      const glassZ = INNER_HALF_D - 0.008;
      const offsetX = idx <= 1 ? 0.42 : -0.35;
      const initPos = new THREE.Vector3(offsetX, 0.72, glassZ);
      snails.push({
        id: identity.id,
        name: identity.name,
        speciesId: 'snail',
        personality: identity.personality,
        favoriteThing: identity.favoriteThing,
        health: 95,
        happiness: 89,
        satiety: 80,
        activity: 'Gliding across the inside of the glass',
        ...built,
        pos: initPos,
        radius: 0.07,
        center: new THREE.Vector3(offsetX, 0.72, glassZ),
        stoneRadius: 0.16,
        angle: idx * 1.7 + 0.2,
        speed: 0.08,
        mode: 'glass',
        glassZ,
      });
    }
    return { id: identity.id, name: identity.name };
  }

  // Bubbles, micro-fauna motes, food pellets
  const bubbles: BubbleParticle[] = [];
  const bubbleGeo = new THREE.SphereGeometry(0.02, 10, 8);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    opacity: 0.55,
    emissive: new THREE.Color('#e2f7f5'),
    emissiveIntensity: 0.25,
  });

  const pearlPoints = aquascape.plantPearlPoints;
  for (let i = 0; i < 38; i++) {
    const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    mesh.userData.skipOutline = true;
    const src = pearlPoints[i % pearlPoints.length];
    const startY = THREE.MathUtils.lerp(src.y, WATER_Y - 0.06, Math.random());
    const pos = new THREE.Vector3(
      src.x + (Math.random() - 0.5) * 0.08,
      startY,
      src.z + (Math.random() - 0.5) * 0.08
    );
    const sc = 0.45 + Math.random() * 0.8;
    mesh.scale.setScalar(sc);
    mesh.position.copy(pos);
    group.add(mesh);

    bubbles.push({
      mesh,
      pos,
      speed: 0.22 + Math.random() * 0.2,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 0.015 + Math.random() * 0.022,
      scale: sc,
      active: i < 20,
    });
    mesh.visible = i < 20;
  }

  const moteCount = 42;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds: Array<{ bx: number; by: number; bz: number; sp: number; ph: number }> = [];
  for (let i = 0; i < moteCount; i++) {
    const bx = (Math.random() - 0.5) * (INNER_HALF_W * 1.72);
    const by = 0.48 + Math.random() * (WATER_Y - 0.6);
    const bz = (Math.random() - 0.5) * (INNER_HALF_D * 1.72);
    moteSeeds.push({ bx, by, bz, sp: 0.35 + Math.random() * 0.75, ph: Math.random() * Math.PI * 2 });
    motePositions[i * 3] = bx;
    motePositions[i * 3 + 1] = by;
    motePositions[i * 3 + 2] = bz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#fff6d6',
    size: 0.03,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.userData.skipOutline = true;
  group.add(motePoints);

  const foods: FoodPellet[] = [];
  const foodGeo = new THREE.DodecahedronGeometry(0.022, 0);
  const foodMat = new THREE.MeshStandardMaterial({
    color: '#d98836',
    emissive: new THREE.Color('#6b3b10'),
    emissiveIntensity: 0.2,
    roughness: 0.65,
  });
  for (let i = 0; i < 28; i++) {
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
        b.speed = 0.26 + Math.random() * 0.22;
        b.scale = 0.4 + Math.random() * 0.65;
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
          WATER_Y - 0.04,
          cz + (Math.random() - 0.5) * 0.28
        );
        f.vel.set((Math.random() - 0.5) * 0.07, -0.14 - Math.random() * 0.05, (Math.random() - 0.5) * 0.07);
        f.mesh.position.copy(f.pos);
        f.mesh.visible = true;
        dropped++;
        if (dropped >= count) break;
      }
    }
  }

  // Spawn cozy starter population (4 Rasboras, 3 Cherry Shrimp, 2 Honey Snails)
  for (let i = 0; i < 4; i++) addCreature('rasbora');
  for (let i = 0; i < 3; i++) addCreature('shrimp');
  for (let i = 0; i < 2; i++) addCreature('snail');

  function getIndividualPosition(id: string, out: THREE.Vector3): boolean {
    const f = fishes.find((x) => x.id === id);
    if (f) {
      out.copy(f.pos);
      return true;
    }
    const sh = shrimps.find((x) => x.id === id);
    if (sh) {
      out.copy(sh.pos).add(new THREE.Vector3(0, 0.05, 0));
      return true;
    }
    const sn = snails.find((x) => x.id === id);
    if (sn) {
      out.copy(sn.pos);
      return true;
    }
    return false;
  }

  function evaluateFishTargetHappiness(fish: FishAgent, eco: EcosystemState): number {
    const sameSpeciesCount = fishes.filter((x) => x.speciesId === fish.speciesId).length;
    const hasHide = eco.counts.terracottaHide > 0 || eco.counts.amphora > 0;
    const hasSurfaceCover = eco.counts.frogbit > 0;
    const hasSpace = eco.bioload <= eco.capacity;

    let score = 52;
    if (fish.speciesId === 'rasbora') {
      score += sameSpeciesCount >= 5 ? 16 : 7;
      score += hasHide ? 10 : 3;
      score += eco.counts.vallisneria + eco.counts.javaFern > 0 ? 8 : 3;
    } else {
      // Pearl Danio loves surface Frogbit, high O2, and company
      score += sameSpeciesCount >= 3 ? 14 : 6;
      score += hasSurfaceCover ? 12 : 3;
      score += eco.oxygen >= 80 ? 10 : 4;
    }
    score += hasSpace ? 8 : -10;
    score += (fish.satiety / 100) * 12;
    score += (eco.clarity / 100) * 8;
    return THREE.MathUtils.clamp(score, 25, 100);
  }

  function evaluateShrimpTargetHappiness(sh: ShrimpAgent, eco: EcosystemState): number {
    let score = 60;
    score += eco.counts.mossCushion > 0 ? 14 : 6;
    score += eco.counts.almondLeaf > 0 ? 12 : 3;
    score += eco.clarity >= 78 ? 10 : 4;
    score += eco.counts.terracottaHide > 0 ? 6 : 0;
    if (sh.speciesId === 'blueShrimp' && eco.clarity < 75) score -= 12;
    return THREE.MathUtils.clamp(score, 30, 100);
  }

  function evaluateSnailTargetHappiness(eco: EcosystemState): number {
    let score = 68;
    score += eco.counts.quartzPebbles > 0 ? 12 : 5;
    score += eco.algae >= 16 && eco.algae <= 45 ? 12 : 6;
    score += eco.clarity >= 70 ? 8 : 3;
    return THREE.MathUtils.clamp(score, 35, 100);
  }

  function buildSnapshot(id: string, eco: EcosystemState): CreatureSnapshot | null {
    const fish = fishes.find((x) => x.id === id);
    if (fish) {
      const prof = SPECIES_PROFILES[fish.speciesId];
      const sameCount = fishes.filter((x) => x.speciesId === fish.speciesId).length;
      const hasHide = eco.counts.terracottaHide > 0 || eco.counts.amphora > 0;
      const prefs: PreferenceCheck[] =
        fish.speciesId === 'rasbora'
          ? [
              {
                label: `Schooling (${sameCount}/5+ rasboras)`,
                status: sameCount >= 5 ? 'thriving' : 'wants',
                detail: sameCount >= 5 ? 'Feels brave in a cozy shoal!' : 'Add 1 more Rasbora to complete a 5-fish shoal',
              },
              {
                label: 'Cozy Hide / Shelter',
                status: hasHide ? 'thriving' : 'wants',
                detail: hasHide ? 'Loves having a clay hide nearby' : 'Would love a Terracotta Hide or Amphora',
              },
              {
                label: 'Swimming Space',
                status: eco.bioload <= eco.capacity ? 'thriving' : 'wants',
                detail:
                  eco.bioload <= eco.capacity
                    ? `${eco.tankTier === 2 ? '30L Studio' : '18L Cube'} — comfortable glide room`
                    : 'Crowded! Add Lava Rock or upgrade tank',
              },
              {
                label: 'Water Oxygen',
                status: eco.oxygen >= 75 ? 'thriving' : 'neutral',
                detail: eco.oxygen >= 75 ? 'Crisp, oxygenated water' : 'Ripple the water or add plants for O₂',
              },
              {
                label: 'Well-Fed',
                status: fish.satiety >= 55 ? 'thriving' : 'wants',
                detail: fish.satiety >= 55 ? 'Content and lively' : 'Drop food morsels for a boost!',
              },
            ]
          : [
              {
                label: 'Floating Frogbit Shade',
                status: eco.counts.frogbit > 0 ? 'thriving' : 'wants',
                detail: eco.counts.frogbit > 0 ? 'Loves dancing beneath trailing roots!' : 'Add Floating Frogbit for surface shade',
              },
              {
                label: `Danio Companions (${sameCount}/3+)`,
                status: sameCount >= 3 ? 'thriving' : 'neutral',
                detail: sameCount >= 3 ? 'Shimmering together happily' : 'Enjoys 3+ Pearl Danio friends',
              },
              {
                label: 'High Dissolved O₂',
                status: eco.oxygen >= 80 ? 'thriving' : 'neutral',
                detail: 'Active upper swimmer loves pearling plants',
              },
              {
                label: 'Well-Fed',
                status: fish.satiety >= 55 ? 'thriving' : 'wants',
                detail: fish.satiety >= 55 ? 'Full of sparkle' : 'Drop food morsels!',
              },
            ];

      return {
        id: fish.id,
        name: fish.name,
        speciesId: fish.speciesId,
        ...prof,
        personality: fish.personality,
        favoriteThing: fish.favoriteThing,
        activity: fish.activity,
        health: Math.round(fish.health),
        happiness: Math.round(fish.happiness),
        satiety: Math.round(fish.satiety),
        preferences: prefs,
      };
    }

    const sh = shrimps.find((x) => x.id === id);
    if (sh) {
      const prof = SPECIES_PROFILES[sh.speciesId];
      const prefs: PreferenceCheck[] = [
        {
          label: 'Plush Driftwood Moss',
          status: eco.counts.mossCushion > 0 ? 'thriving' : 'neutral',
          detail: eco.counts.mossCushion > 0 ? 'Abundant velvet moss pastures!' : 'Add extra Driftwood Moss for grazing',
        },
        {
          label: 'Indian Almond Leaf',
          status: eco.counts.almondLeaf > 0 ? 'thriving' : 'wants',
          detail: eco.counts.almondLeaf > 0 ? 'Soothing tannins & biofilm feast!' : 'Loves botanical Almond Leaves on the sand',
        },
        {
          label: 'Crystal Water Clarity',
          status: eco.clarity >= 78 ? 'thriving' : 'neutral',
          detail: `${Math.round(eco.clarity)}% clarity — ${eco.clarity >= 78 ? 'sparkling clean' : 'add Lava Rock or polish glass'}`,
        },
      ];
      return {
        id: sh.id,
        name: sh.name,
        speciesId: sh.speciesId,
        ...prof,
        personality: sh.personality,
        favoriteThing: sh.favoriteThing,
        activity: sh.activity,
        health: Math.round(sh.health),
        happiness: Math.round(sh.happiness),
        satiety: Math.round(sh.satiety),
        preferences: prefs,
      };
    }

    const sn = snails.find((x) => x.id === id);
    if (sn) {
      const prof = SPECIES_PROFILES.snail;
      const prefs: PreferenceCheck[] = [
        {
          label: 'Smooth Quartz & River Stones',
          status: eco.counts.quartzPebbles > 0 ? 'thriving' : 'neutral',
          detail: eco.counts.quartzPebbles > 0 ? 'Loves polishing the sunlit quartz!' : 'Add Quartz Pebbles for extra grazing',
        },
        {
          label: 'Healthy Biofilm Grazing',
          status: eco.algae >= 15 ? 'thriving' : 'neutral',
          detail: 'Steady micro-algae keeps shell glossy & strong',
        },
        {
          label: 'Peaceful Tankmates',
          status: 'thriving',
          detail: 'Calm community with zero shell nibblers',
        },
      ];
      return {
        id: sn.id,
        name: sn.name,
        speciesId: sn.speciesId,
        ...prof,
        personality: sn.personality,
        favoriteThing: sn.favoriteThing,
        activity: sn.activity,
        health: Math.round(sn.health),
        happiness: Math.round(sn.happiness),
        satiety: Math.round(sn.satiety),
        preferences: prefs,
      };
    }

    return null;
  }

  const tmpVec = new THREE.Vector3();
  const steer = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const glassUp = new THREE.Vector3(0, 0, -1);
  const glassFwd = new THREE.Vector3();
  const glassRight = new THREE.Vector3();
  const basisMat = new THREE.Matrix4();
  const selPos = new THREE.Vector3();

  return {
    group,
    addCreature,
    dropFood,
    spawnBubbleBurst,
    notifyWaterAeration() {
      for (const f of fishes) {
        f.happiness = Math.min(100, f.happiness + 3.0);
      }
    },
    getPickables() {
      return pickables;
    },
    getCreatureSnapshot: buildSnapshot,
    getCreaturePosition: getIndividualPosition,
    setSelectedCreature(id: string | null) {
      selectedId = id;
      selectionRing.visible = id !== null;
    },
    getAverageHappiness() {
      const totalCount = fishes.length + shrimps.length + snails.length;
      if (totalCount === 0) return 80;
      let sum = 0;
      for (const f of fishes) sum += f.happiness;
      for (const sh of shrimps) sum += sh.happiness;
      for (const sn of snails) sum += sn.happiness;
      return sum / totalCount;
    },
    update(time: number, dt: number, eco: EcosystemState) {
      const clampedDt = Math.min(dt, 0.05);

      // 1. Update solid sinking food pellets
      for (const f of foods) {
        if (!f.active) continue;
        f.age += clampedDt;
        if (!f.settled) {
          f.pos.x += (f.vel.x + Math.sin(time * 2.2 + f.age * 3.5) * 0.025) * clampedDt;
          f.pos.z += (f.vel.z + Math.cos(time * 1.9 + f.age * 3.0) * 0.025) * clampedDt;
          f.pos.y += f.vel.y * clampedDt;
          f.vel.x *= 0.96;
          f.vel.z *= 0.96;

          const hitSolid = resolveHardscapeCollision(f.pos, f.vel, 0.022, colliders, false);
          if (hitSolid && Math.abs(f.vel.y) < 0.06) {
            f.settled = true;
          }
        }
        f.mesh.position.copy(f.pos);
        if (!f.settled) {
          f.mesh.rotation.x += clampedDt * 1.2;
          f.mesh.rotation.y += clampedDt * 0.9;
        }
        if (f.age > 28) {
          f.active = false;
          f.mesh.visible = false;
        }
      }

      // 2. Update Fish (Solid Collisions + Silky Smooth Accumulated Fins!)
      const schoolCenter = new THREE.Vector3();
      if (fishes.length > 0) {
        for (const f of fishes) schoolCenter.add(f.pos);
        schoolCenter.divideScalar(fishes.length);
      }

      for (let i = 0; i < fishes.length; i++) {
        const fish = fishes[i];
        steer.set(0, 0, 0);
        fish.satiety = Math.max(18, fish.satiety - clampedDt * 0.3);

        let nearestFood: FoodPellet | null = null;
        let nearestFoodDist = 1.75;
        for (const fp of foods) {
          if (!fp.active) continue;
          const d = fish.pos.distanceTo(fp.pos);
          if (d < nearestFoodDist) {
            nearestFoodDist = d;
            nearestFood = fp;
          }
        }

        if (nearestFood) {
          fish.activity = 'Darting happily for food!';
          tmpVec.subVectors(nearestFood.pos, fish.pos).normalize();
          steer.addScaledVector(tmpVec, 1.45);
          if (nearestFoodDist < 0.14) {
            nearestFood.active = false;
            nearestFood.mesh.visible = false;
            fish.satiety = Math.min(100, fish.satiety + 28);
            fish.happiness = Math.min(100, fish.happiness + 7);
            fish.health = Math.min(100, fish.health + 2);
            spawnBubbleBurst(fish.pos.x, fish.pos.y, fish.pos.z, 2);
          }
        } else {
          const orbitGoal = tmpVec.set(
            Math.sin(time * 0.28 + fish.phase * 0.55) * 0.68 + 0.08,
            fish.preferredY + Math.sin(time * 0.36 + fish.phase) * 0.2,
            Math.cos(time * 0.24 + fish.phase * 0.45) * 0.58
          );
          steer.addScaledVector(orbitGoal.sub(fish.pos), 0.34);

          tmpVec.subVectors(schoolCenter, fish.pos);
          steer.addScaledVector(tmpVec, 0.2);

          let friends = 0;
          for (let j = 0; j < fishes.length; j++) {
            if (i === j) continue;
            const other = fishes[j];
            const dist = fish.pos.distanceTo(other.pos);
            if (dist < 1.15) friends++;
            if (dist < 0.34 && dist > 0.001) {
              tmpVec.subVectors(fish.pos, other.pos).normalize();
              steer.addScaledVector(tmpVec, (0.34 - dist) * 2.4);
            }
            if (dist < 0.72) {
              steer.addScaledVector(other.vel, 0.14);
            }
          }
          fish.nearbyFriends = friends;

          const slowGlide = Math.sin(time * 0.6 + fish.phase * 1.9);
          fish.activity =
            slowGlide < -0.55
              ? 'Hovering curiously in a sunbeam'
              : friends >= 3
                ? 'Schooling calmly with companions'
                : 'Exploring near the tall plants';
        }

        // Proactive soft steering away from driftwood capsules & stones
        for (const cap of colliders.capsules) {
          closestPointOnSegment(fish.pos, cap.a, cap.b, _closest);
          _push.subVectors(fish.pos, _closest);
          const dist = _push.length();
          const avoidDist = cap.radius + fish.radius + 0.16;
          if (dist < avoidDist && dist > 1e-4) {
            steer.addScaledVector(_push.divideScalar(dist), (avoidDist - dist) * 4.2);
          }
        }
        for (const sp of colliders.spheres) {
          _push.subVectors(fish.pos, sp.center);
          const dist = _push.length();
          const avoidDist = sp.radius + fish.radius + 0.14;
          if (dist < avoidDist && dist > 1e-4) {
            steer.addScaledVector(_push.divideScalar(dist), (avoidDist - dist) * 3.8);
          }
        }

        const wallMargin = 0.28;
        if (fish.pos.x > INNER_HALF_W - wallMargin) steer.x -= 1.6;
        if (fish.pos.x < -INNER_HALF_W + wallMargin) steer.x += 1.6;
        if (fish.pos.z > INNER_HALF_D - wallMargin) steer.z -= 1.6;
        if (fish.pos.z < -INNER_HALF_D + wallMargin) steer.z += 1.6;
        const minY = sandHeightAt(fish.pos.x, fish.pos.z) + 0.28;
        const maxY = WATER_Y - 0.18;
        if (fish.pos.y < minY) steer.y += 1.9;
        if (fish.pos.y > maxY) steer.y -= 1.9;

        fish.vel.addScaledVector(steer, clampedDt);

        const speedMod = nearestFood
          ? 1.45
          : 0.72 + 0.28 * Math.sin(time * 0.55 + fish.phase * 1.7);
        const maxSpeed = 0.38 * fish.speedScale * speedMod;
        const minSpeed = 0.09 * fish.speedScale;
        const curSpeed = fish.vel.length();
        if (curSpeed > maxSpeed) fish.vel.multiplyScalar(maxSpeed / curSpeed);
        else if (curSpeed < minSpeed && curSpeed > 0.0001) fish.vel.multiplyScalar(minSpeed / curSpeed);

        fish.pos.addScaledVector(fish.vel, clampedDt);
        resolveHardscapeCollision(fish.pos, fish.vel, fish.radius, colliders, true);

        const targetHap = evaluateFishTargetHappiness(fish, eco);
        fish.happiness = THREE.MathUtils.lerp(fish.happiness, targetHap, clampedDt * 0.4);
        const targetHealth = Math.min(100, 72 + (eco.clarity + eco.oxygen) * 0.14 + (eco.counts.almondLeaf > 0 ? 4 : 0));
        fish.health = THREE.MathUtils.lerp(fish.health, targetHealth, clampedDt * 0.25);
      }

      // 2b. Solid Creature-to-Creature Separation
      for (let i = 0; i < fishes.length; i++) {
        for (let j = i + 1; j < fishes.length; j++) {
          const a = fishes[i];
          const b = fishes[j];
          _push.subVectors(b.pos, a.pos);
          const distSq = _push.lengthSq();
          const minDist = a.radius + b.radius + 0.025;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-4) _push.divideScalar(dist);
            else _push.set(1, 0, 0);
            const overlap = (minDist - dist) * 0.5;
            a.pos.addScaledVector(_push, -overlap);
            b.pos.addScaledVector(_push, overlap);
            a.vel.addScaledVector(_push, -0.04);
            b.vel.addScaledVector(_push, 0.04);
          }
        }
        const f = fishes[i];
        for (const sh of shrimps) {
          _push.subVectors(f.pos, sh.pos);
          const distSq = _push.lengthSq();
          const minDist = f.radius + sh.radius + 0.03;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-4) _push.divideScalar(dist);
            else _push.set(0, 1, 0);
            f.pos.copy(sh.pos).addScaledVector(_push, minDist);
            const vn = f.vel.dot(_push);
            if (vn < 0) f.vel.addScaledVector(_push, -vn * 1.1);
          }
        }
        for (const sn of snails) {
          _push.subVectors(f.pos, sn.pos);
          const distSq = _push.lengthSq();
          const minDist = f.radius + sn.radius + 0.03;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-4) _push.divideScalar(dist);
            else _push.set(0, 1, 0);
            f.pos.copy(sn.pos).addScaledVector(_push, minDist);
          }
        }
      }

      // Apply Fish Transforms & Silky Accumulated Swim Phase
      for (const fish of fishes) {
        fish.root.position.copy(fish.pos);

        if (fish.vel.lengthSq() > 0.0004) {
          tmpVec.copy(fish.vel);
          tmpVec.y = THREE.MathUtils.clamp(tmpVec.y, -0.22, 0.22);
          lookTarget.copy(fish.pos).add(tmpVec);
          basisMat.lookAt(lookTarget, fish.pos, THREE.Object3D.DEFAULT_UP);
          const targetQuat = new THREE.Quaternion().setFromRotationMatrix(basisMat);
          fish.root.quaternion.slerp(targetQuat, Math.min(1, clampedDt * 5.2));
        }

        const speed = fish.vel.length();
        fish.swimPhase += clampedDt * (4.2 + speed * 7.2);
        const wig = Math.sin(fish.swimPhase);

        fish.tailPivot.rotation.y = wig * (0.19 + speed * 0.34);
        fish.bodyPivot.rotation.y = -wig * 0.045;
        fish.leftFin.rotation.z = Math.sin(fish.swimPhase * 0.68) * 0.18;
        fish.rightFin.rotation.z = -Math.sin(fish.swimPhase * 0.68) * 0.18;
      }

      // 3. Update Shrimp (Solid Perches + Obstacle-Clearing Hops)
      const perches = aquascape.shrimpPerches;
      for (let i = 0; i < shrimps.length; i++) {
        const sh = shrimps[i];
        sh.antL.rotation.y = Math.sin(time * 2.2 + sh.phase) * 0.15;
        sh.antR.rotation.y = -Math.sin(time * 2.0 + sh.phase + 0.8) * 0.15;

        sh.happiness = THREE.MathUtils.lerp(sh.happiness, evaluateShrimpTargetHappiness(sh, eco), clampedDt * 0.4);
        sh.satiety = THREE.MathUtils.lerp(sh.satiety, Math.min(98, 62 + eco.algae * 0.9), clampedDt * 0.25);

        if (sh.mode === 'graze') {
          sh.activity = 'Grazing velvet moss & biofilm';
          sh.timer -= clampedDt;
          sh.legPhase += clampedDt * 11.5;
          sh.legsGroup.position.y = Math.sin(sh.legPhase) * 0.0025;

          const anchor = perches[sh.currentPerch % perches.length];
          const nudgeX = Math.sin(time * 0.55 + sh.phase) * 0.02;
          const nudgeZ = Math.cos(time * 0.48 + sh.phase) * 0.018;
          sh.pos.set(anchor.x + nudgeX, anchor.y, anchor.z + nudgeZ);
          sh.root.position.copy(sh.pos);
          sh.root.rotation.set(0, sh.yaw + Math.sin(time * 0.38 + sh.phase) * 0.28, 0);

          if (sh.timer <= 0) {
            const occupied = new Set(shrimps.map((other, idx) => (idx === i ? -1 : other.currentPerch)));
            const candidates: number[] = [];
            for (let p = 0; p < perches.length; p++) {
              if (p !== sh.currentPerch && !occupied.has(p)) candidates.push(p);
            }
            if (candidates.length > 0) {
              sh.mode = 'hop';
              sh.hopProgress = 0;
              sh.hopStart.copy(sh.pos);
              sh.targetPerch = candidates[Math.floor(Math.random() * candidates.length)];
              sh.hopEnd.copy(perches[sh.targetPerch]);
              sh.yaw = Math.atan2(sh.hopEnd.x - sh.hopStart.x, sh.hopEnd.z - sh.hopStart.z);
            } else {
              sh.timer = 3.5;
            }
          }
        } else {
          sh.activity = 'Swim-hopping to a fresh moss patch';
          sh.hopProgress += clampedDt * 0.52;
          const t = Math.min(1, sh.hopProgress);
          const smoothT = t * t * (3 - 2 * t);
          sh.pos.lerpVectors(sh.hopStart, sh.hopEnd, smoothT);
          sh.pos.y += Math.sin(t * Math.PI) * 0.32;
          if (t > 0.12 && t < 0.88) {
            resolveHardscapeCollision(sh.pos, null, sh.radius * 0.85, colliders, true);
          }

          sh.root.position.copy(sh.pos);
          sh.root.rotation.set(Math.cos(t * Math.PI) * -0.24, sh.yaw, 0);
          sh.legPhase += clampedDt * 18.0;
          sh.legsGroup.position.y = Math.sin(sh.legPhase) * 0.004;

          if (t >= 1) {
            sh.currentPerch = sh.targetPerch;
            sh.mode = 'graze';
            sh.timer = 4.8 + Math.random() * 5.2;
          }
        }
      }

      // 4. Update Snails (Glass snail flush with inside of glass!)
      for (const sn of snails) {
        sn.angle += sn.speed * clampedDt;
        sn.eyeL.rotation.z = 0.25 + Math.sin(time * 1.8) * 0.1;
        sn.eyeR.rotation.z = -0.25 - Math.sin(time * 1.7 + 0.6) * 0.1;
        sn.happiness = THREE.MathUtils.lerp(sn.happiness, evaluateSnailTargetHappiness(eco), clampedDt * 0.4);

        if (sn.mode === 'stone') {
          const sx = sn.center.x + Math.cos(sn.angle) * sn.stoneRadius;
          const sz = sn.center.z + Math.sin(sn.angle) * sn.stoneRadius;
          sn.pos.set(sx, sn.center.y - 0.015, sz);
          sn.root.position.copy(sn.pos);
          const headingYaw = Math.atan2(-Math.sin(sn.angle), Math.cos(sn.angle));
          sn.root.rotation.set(0, headingYaw, 0);
        } else {
          const gx = sn.center.x + Math.sin(sn.angle) * 0.26;
          const gy = sn.center.y + Math.sin(sn.angle * 0.7) * 0.16;
          const vx = Math.cos(sn.angle) * 0.26;
          const vy = Math.cos(sn.angle * 0.7) * 0.16 * 0.7;

          sn.pos.set(gx, gy, sn.glassZ);
          sn.root.position.copy(sn.pos);

          glassFwd.set(vx, vy, 0).normalize();
          glassRight.crossVectors(glassUp, glassFwd).normalize();
          basisMat.makeBasis(glassRight, glassUp, glassFwd);
          sn.root.quaternion.setFromRotationMatrix(basisMat);
        }
      }

      // 5. Selection Halo Ring
      if (selectedId && getIndividualPosition(selectedId, selPos)) {
        selectionRing.visible = true;
        selectionRing.position.copy(selPos);
        selectionRing.scale.setScalar(1.0 + Math.sin(time * 3.8) * 0.08);
        selectionRing.rotation.x = Math.PI * 0.5;
        selectionRing.rotation.z = time * 0.8;
      } else {
        selectionRing.visible = false;
      }

      // 6. Pearling O2 Bubbles (more pearling when oxygen is high!)
      const activeAmbientCount = Math.min(28, Math.floor(12 + (eco.oxygen / 100) * 16));
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (i < activeAmbientCount && !b.active) {
          b.active = true;
          b.mesh.visible = true;
        }
        if (!b.active) continue;
        b.pos.y += b.speed * clampedDt;
        const wx = b.pos.x + Math.sin(time * 3.1 + b.wobblePhase) * b.wobbleAmp;
        const wz = b.pos.z + Math.cos(time * 2.6 + b.wobblePhase) * b.wobbleAmp;
        b.mesh.position.set(wx, b.pos.y, wz);

        const surfaceY = WATER_Y + waterWaveOffset(wx, wz, time);
        if (b.pos.y >= surfaceY - 0.02) {
          if (i < activeAmbientCount) {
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

      // 7. Sunlit Micro-Fauna Motes
      const posArr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const m = moteSeeds[i];
        posArr.setXYZ(
          i,
          m.bx + Math.sin(time * 0.42 * m.sp + m.ph) * 0.16,
          m.by + Math.cos(time * 0.36 * m.sp + m.ph * 1.4) * 0.1,
          m.bz + Math.sin(time * 0.31 * m.sp + m.ph * 0.8) * 0.16
        );
      }
      posArr.needsUpdate = true;
    },
  };
}
