import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FaunaItemId } from '../game/catalog';
import { EcosystemState, SECONDS_PER_TANK_DAY } from '../game/ecosystem';
import { AquascapeRig, TankColliders } from './aquascape';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';
import { WaterRig, waterWaveOffset } from './water';

export type SpeciesId = FaunaItemId;
export type LifeStage = 'fry' | 'juvenile' | 'adult' | 'elder';

export interface SavedCreatureRecord {
  speciesId: SpeciesId;
  name: string;
  personality: string;
  favoriteThing: string;
  generation: number;
  ageDays: number;
  maxLifespanDays: number;
  health: number;
  happiness: number;
  satiety: number;
  breedReadiness: number;
}

export interface LifecycleCallbacks {
  onBirth?: (evt: {
    parentName: string;
    babyId: string;
    babyName: string;
    speciesId: SpeciesId;
    speciesName: string;
    generation: number;
  }) => void;
  onPassed?: (evt: {
    id: string;
    name: string;
    speciesId: SpeciesId;
    speciesName: string;
    generation: number;
    ageDays: number;
    reason: 'age' | 'health';
  }) => void;
}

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
  stage: LifeStage;
  generation: number;
  ageDays: number;
  maxLifespanDays: number;
  breedReadiness: number;
  health: number;
  happiness: number;
  satiety: number;
  preferences: PreferenceCheck[];
}

export interface CreaturesRig {
  group: THREE.Group;
  addCreature: (
    species: FaunaItemId,
    opts?: Partial<SavedCreatureRecord> & { spawnNear?: THREE.Vector3 }
  ) => { id: string; name: string };
  exportCreatures: () => SavedCreatureRecord[];
  getFaunaCounts: () => Record<FaunaItemId, number>;
  dropFood: (x?: number, z?: number, count?: number) => void;
  spawnBubbleBurst: (x: number, y: number, z: number, count?: number) => void;
  notifyWaterAeration: () => void;
  getPickables: () => THREE.Object3D[];
  getCreatureSnapshot: (id: string, eco: EcosystemState) => CreatureSnapshot | null;
  getCreaturePosition: (id: string, out: THREE.Vector3) => boolean;
  getFocusFishPosition: (out: THREE.Vector3) => boolean;
  setSelectedCreature: (id: string | null) => void;
  renameCreature: (id: string, newName: string) => boolean;
  feedNearCreature: (id: string) => boolean;
  onTankTierChanged: (tier: 1 | 2 | 3) => void;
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
    speciesName: 'Ember Tetra',
    latinName: 'Hyphessobrycon amandae',
    role: 'Mid-Water Schooler',
    speciesNote:
      'Peaceful Brazilian nano tetras with warm amber coloration that feel bravest in shoals of five or more, gliding between tall Vallisneria and cozy hides.',
  },
  danio: {
    speciesName: 'Pearl Danio',
    latinName: 'Danio albolineatus',
    role: 'Upper-Water Swimmer',
    speciesNote:
      'Shimmering rose-pearl Southeast Asian danios that dance near sunlit surface ripples and seek shelter beneath trailing Amazon Frogbit roots.',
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
  corydoras: {
    speciesName: 'Pygmy Corydoras',
    latinName: 'Corydoras pygmaeus',
    role: 'Sandbed Sifter & Shoaler',
    speciesNote:
      'Charming miniature South American catfish with delicate sensory barbels that gently sift sunlit sand, keeping the substrate aerated and spotless.',
  },
  gourami: {
    speciesName: 'Honey Gourami',
    latinName: 'Trichogaster chuna',
    role: 'Peaceful Centerpiece',
    speciesNote:
      'A gentle golden-apricot labyrinth fish that explores plants with trailing thread-like pelvic feelers and loves calm shade under floating Amazon Frogbit.',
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
  corydoras: [
    { name: 'Whiskers', personality: 'Sand Sifter', favoriteThing: 'Quartz pebbles & soft sunlit sand' },
    { name: 'Pippin', personality: 'Bouncy Hoverer', favoriteThing: 'Shoaling with fellow Pygmy Corys' },
    { name: 'Dottie', personality: 'Root Explorer', favoriteThing: 'Snuffling around gnarled driftwood' },
    { name: 'Sprout', personality: 'Cheerful Forager', favoriteThing: 'Sinking morsels on the sandbed' },
    { name: 'Bumble', personality: 'Mid-Water Cruiser', favoriteThing: 'Gentle afternoon currents' },
    { name: 'Puddles', personality: 'Curious Snuffler', favoriteThing: 'Smooth river cobbles' },
  ],
  gourami: [
    { name: 'Nectar', personality: 'Serene Sovereign', favoriteThing: 'Shaded Amazon Frogbit roots' },
    { name: 'Aurelia', personality: 'Gentle Explorer', favoriteThing: 'Tapping crimson Ludwigia leaves' },
    { name: 'Solstice', personality: 'Warm Sunbather', favoriteThing: 'Calm golden-hour sunbeams' },
    { name: 'Buttercup', personality: 'Thoughtful Observer', favoriteThing: 'Spacious 30L studio headroom' },
  ],
};

interface IndividualMeta {
  id: string;
  name: string;
  speciesId: SpeciesId;
  personality: string;
  favoriteThing: string;
  generation: number;
  ageDays: number;
  maxLifespanDays: number;
  breedReadiness: number;
  baseScale: number;
  health: number;
  happiness: number;
  satiety: number;
  activity: string;
  hitMesh: THREE.Mesh;
}

function getLifeStage(ageDays: number, maxLifespan: number): LifeStage {
  if (ageDays < 4) return 'fry';
  if (ageDays < 10) return 'juvenile';
  if (ageDays >= maxLifespan * 0.78) return 'elder';
  return 'adult';
}

function getGrowthScale(ageDays: number, baseScale: number): number {
  if (ageDays < 4) {
    return baseScale * THREE.MathUtils.lerp(0.52, 0.72, ageDays / 4);
  }
  if (ageDays < 10) {
    return baseScale * THREE.MathUtils.lerp(0.72, 1.0, (ageDays - 4) / 6);
  }
  return baseScale;
}

function randomLifespanDays(species: SpeciesId): number {
  if (species === 'shrimp' || species === 'blueShrimp') return 32 + Math.random() * 12;
  if (species === 'snail') return 36 + Math.random() * 14;
  return 56 + Math.random() * 18;
}

interface FishAgent extends IndividualMeta {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  feelers?: THREE.Object3D[];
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
  pos: THREE.Vector3;
  speed: number;
  wobblePhase: number;
  wobbleAmp: number;
  scale: number;
  renderScale: number;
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
const _sample = new THREE.Vector3();
const _fwd = new THREE.Vector3();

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

function pushSampleOutOfColliders(
  sample: THREE.Vector3,
  pos: THREE.Vector3,
  vel: THREE.Vector3 | null,
  radius: number,
  colliders: TankColliders,
  keepBelowSurface: boolean,
  includePlants: boolean,
  minFloorExtra = 0.02
): boolean {
  let hit = false;

  const checkCapsuleList = (list: TankColliders['capsules']) => {
    for (let i = 0; i < list.length; i++) {
      const cap = list[i];
      const minDist = cap.radius + radius;
      const ax = cap.a.x;
      const bx = cap.b.x;
      if (sample.x < (ax < bx ? ax : bx) - minDist || sample.x > (ax > bx ? ax : bx) + minDist) continue;
      const az = cap.a.z;
      const bz = cap.b.z;
      if (sample.z < (az < bz ? az : bz) - minDist || sample.z > (az > bz ? az : bz) + minDist) continue;
      const ay = cap.a.y;
      const by = cap.b.y;
      if (sample.y < (ay < by ? ay : by) - minDist || sample.y > (ay > by ? ay : by) + minDist) continue;

      closestPointOnSegment(sample, cap.a, cap.b, _closest);
      _push.subVectors(sample, _closest);
      const distSq = _push.lengthSq();
      if (distSq < minDist * minDist) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) _push.divideScalar(dist);
        else _push.set(0, 1, 0);
        const shift = minDist - dist;
        pos.addScaledVector(_push, shift);
        sample.addScaledVector(_push, shift);
        if (vel) {
          const vn = vel.dot(_push);
          if (vn < 0) vel.addScaledVector(_push, -vn * 1.15);
        }
      }
    }
  };

  checkCapsuleList(colliders.capsules);
  if (includePlants) {
    checkCapsuleList(colliders.plantCapsules);
  }

  const spList = colliders.spheres;
  for (let i = 0; i < spList.length; i++) {
    const sp = spList[i];
    const minDist = sp.radius + radius;
    const dx = sample.x - sp.center.x;
    if (dx > minDist || dx < -minDist) continue;
    const dz = sample.z - sp.center.z;
    if (dz > minDist || dz < -minDist) continue;
    const dy = sample.y - sp.center.y;
    if (dy > minDist || dy < -minDist) continue;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq < minDist * minDist) {
      hit = true;
      _push.set(dx, dy, dz);
      const dist = Math.sqrt(distSq);
      if (dist > 1e-5) _push.divideScalar(dist);
      else _push.set(0, 1, 0);
      const shift = minDist - dist;
      pos.addScaledVector(_push, shift);
      sample.addScaledVector(_push, shift);
      if (vel) {
        const vn = vel.dot(_push);
        if (vn < 0) vel.addScaledVector(_push, -vn * 1.15);
      }
    }
  }

  const maxX = INNER_HALF_W - radius - 0.035;
  const maxZ = INNER_HALF_D - radius - 0.035;
  if (sample.x > maxX) {
    const dx = maxX - sample.x;
    pos.x += dx;
    sample.x += dx;
    if (vel && vel.x > 0) vel.x *= -0.3;
    hit = true;
  } else if (sample.x < -maxX) {
    const dx = -maxX - sample.x;
    pos.x += dx;
    sample.x += dx;
    if (vel && vel.x < 0) vel.x *= -0.3;
    hit = true;
  }

  if (sample.z > maxZ) {
    const dz = maxZ - sample.z;
    pos.z += dz;
    sample.z += dz;
    if (vel && vel.z > 0) vel.z *= -0.3;
    hit = true;
  } else if (sample.z < -maxZ) {
    const dz = -maxZ - sample.z;
    pos.z += dz;
    sample.z += dz;
    if (vel && vel.z < 0) vel.z *= -0.3;
    hit = true;
  }

  const floorY = sandHeightAt(sample.x, sample.z) + radius + minFloorExtra;
  if (sample.y < floorY) {
    const dy = floorY - sample.y;
    pos.y += dy;
    sample.y += dy;
    if (vel && vel.y < 0) vel.y *= -0.25;
    hit = true;
  }

  if (keepBelowSurface) {
    const ceilY = WATER_Y - radius - 0.065;
    if (sample.y > ceilY) {
      const dy = ceilY - sample.y;
      pos.y += dy;
      sample.y += dy;
      if (vel && vel.y > 0) vel.y *= -0.25;
      hit = true;
    }
  }

  return hit;
}

function resolveHardscapeCollision(
  pos: THREE.Vector3,
  vel: THREE.Vector3 | null,
  radius: number,
  colliders: TankColliders,
  keepBelowSurface = true,
  includePlants = false
): boolean {
  let hit = false;
  for (let iter = 0; iter < 3; iter++) {
    _sample.copy(pos);
    if (pushSampleOutOfColliders(_sample, pos, vel, radius, colliders, keepBelowSurface, includePlants)) {
      hit = true;
    }
  }
  return hit;
}

/**
 * Multi-point elongated-body collision solver (nose, center, tail): guarantees neither
 * head, torso, nor tail of ANY fish or shrimp can ever clip through wood, stone, plants, or glass!
 */
function resolveElongatedCollision(
  pos: THREE.Vector3,
  vel: THREE.Vector3 | null,
  fwd: THREE.Vector3,
  noseOffset: number,
  tailOffset: number,
  bodyRadius: number,
  yOffset: number,
  colliders: TankColliders,
  keepBelowSurface = true,
  includePlants = true,
  minFloorExtra = 0.02
): boolean {
  let hit = false;
  const offsets = [0, noseOffset, -tailOffset];
  for (let iter = 0; iter < 3; iter++) {
    for (const off of offsets) {
      _sample.set(
        pos.x + fwd.x * off,
        pos.y + yOffset + fwd.y * off,
        pos.z + fwd.z * off
      );
      if (
        pushSampleOutOfColliders(
          _sample,
          pos,
          vel,
          bodyRadius,
          colliders,
          keepBelowSurface,
          includePlants,
          minFloorExtra
        )
      ) {
        hit = true;
      }
    }
  }
  return hit;
}

// ---------------------------------------------------------------------------
// Procedural Creature Textures & Organic Sculpting Helpers
// ---------------------------------------------------------------------------
type FishSpeciesId = 'rasbora' | 'danio' | 'corydoras' | 'gourami';

const _fishBodyTexCache: Partial<Record<FishSpeciesId, THREE.CanvasTexture>> = {};
const _fishFinTexCache: Partial<Record<FishSpeciesId, THREE.CanvasTexture>> = {};
const _shrimpTexCache: Partial<Record<'shrimp' | 'blueShrimp', THREE.CanvasTexture>> = {};
let _snailShellTexCache: THREE.CanvasTexture | null = null;
let _foodTexCache: THREE.CanvasTexture | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function getFishBodyTexture(species: FishSpeciesId): THREE.CanvasTexture {
  const cached = _fishBodyTexCache[species];
  if (cached) return cached;

  const W = 256;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);
  const isDanio = species === 'danio';
  const isCory = species === 'corydoras';
  const isGourami = species === 'gourami';

  // Vertical dorsal (y=0) to creamy belly (y=H) base shading
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  if (isDanio) {
    baseGrad.addColorStop(0.0, '#8f6490');
    baseGrad.addColorStop(0.22, '#be8bb4');
    baseGrad.addColorStop(0.46, '#dfb1cf');
    baseGrad.addColorStop(0.72, '#f2d9e9');
    baseGrad.addColorStop(1.0, '#fbf5f9');
  } else if (isCory) {
    baseGrad.addColorStop(0.0, '#787e70');
    baseGrad.addColorStop(0.24, '#adb4a6');
    baseGrad.addColorStop(0.48, '#d9dfd5');
    baseGrad.addColorStop(0.76, '#eef0ea');
    baseGrad.addColorStop(1.0, '#fbfaf4');
  } else if (isGourami) {
    baseGrad.addColorStop(0.0, '#d8821c');
    baseGrad.addColorStop(0.22, '#f2ad35');
    baseGrad.addColorStop(0.50, '#f9c754');
    baseGrad.addColorStop(0.78, '#fde08c');
    baseGrad.addColorStop(1.0, '#fff2c2');
  } else {
    baseGrad.addColorStop(0.0, '#b9551e');
    baseGrad.addColorStop(0.24, '#e38534');
    baseGrad.addColorStop(0.50, '#f3ae54');
    baseGrad.addColorStop(0.76, '#fbd699');
    baseGrad.addColorStop(1.0, '#fff3d6');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle dorsal-to-tail translucent warmth
  const tailGlow = ctx.createLinearGradient(0, 0, W, 0);
  if (isDanio) {
    tailGlow.addColorStop(0.0, 'rgba(255, 240, 248, 0.14)');
    tailGlow.addColorStop(0.6, 'rgba(255, 224, 242, 0.0)');
    tailGlow.addColorStop(1.0, 'rgba(244, 174, 206, 0.28)');
  } else if (isCory) {
    tailGlow.addColorStop(0.0, 'rgba(240, 246, 236, 0.12)');
    tailGlow.addColorStop(0.65, 'rgba(210, 218, 206, 0.0)');
    tailGlow.addColorStop(1.0, 'rgba(130, 142, 132, 0.22)');
  } else if (isGourami) {
    tailGlow.addColorStop(0.0, 'rgba(255, 224, 130, 0.22)');
    tailGlow.addColorStop(0.5, 'rgba(248, 172, 54, 0.0)');
    tailGlow.addColorStop(1.0, 'rgba(232, 118, 30, 0.34)');
  } else {
    tailGlow.addColorStop(0.0, 'rgba(255, 232, 190, 0.12)');
    tailGlow.addColorStop(0.55, 'rgba(245, 130, 56, 0.0)');
    tailGlow.addColorStop(1.0, 'rgba(214, 72, 34, 0.28)');
  }
  ctx.fillStyle = tailGlow;
  ctx.fillRect(0, 0, W, H);

  // Soft cheek / operculum blush
  const blush = ctx.createRadialGradient(W * 0.24, H * 0.56, 2, W * 0.24, H * 0.56, W * 0.11);
  if (isDanio) {
    blush.addColorStop(0, 'rgba(245, 168, 198, 0.45)');
    blush.addColorStop(1, 'rgba(245, 168, 198, 0.0)');
  } else if (isCory) {
    blush.addColorStop(0, 'rgba(215, 228, 216, 0.46)');
    blush.addColorStop(1, 'rgba(215, 228, 216, 0.0)');
  } else if (isGourami) {
    blush.addColorStop(0, 'rgba(245, 132, 42, 0.44)');
    blush.addColorStop(1, 'rgba(245, 132, 42, 0.0)');
  } else {
    blush.addColorStop(0, 'rgba(238, 108, 76, 0.48)');
    blush.addColorStop(1, 'rgba(238, 108, 76, 0.0)');
  }
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, W, H);

  // Lateral shimmer line & signature species markings
  if (isDanio) {
    const stripeGrad = ctx.createLinearGradient(W * 0.26, 0, W * 0.98, 0);
    stripeGrad.addColorStop(0.0, 'rgba(138, 206, 244, 0.0)');
    stripeGrad.addColorStop(0.18, 'rgba(138, 206, 244, 0.85)');
    stripeGrad.addColorStop(0.75, 'rgba(168, 224, 252, 0.92)');
    stripeGrad.addColorStop(1.0, 'rgba(128, 196, 240, 0.55)');
    ctx.strokeStyle = stripeGrad;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W * 0.27, H * 0.50);
    ctx.quadraticCurveTo(W * 0.62, H * 0.47, W * 0.97, H * 0.50);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 222, 236, 0.58)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W * 0.30, H * 0.41);
    ctx.quadraticCurveTo(W * 0.62, H * 0.39, W * 0.95, H * 0.43);
    ctx.stroke();
  } else if (isCory) {
    // Signature Pygmy Corydoras bold ink-charcoal lateral stripe from snout through eye to caudal diamond!
    ctx.strokeStyle = 'rgba(42, 46, 48, 0.86)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W * 0.08, H * 0.53);
    ctx.quadraticCurveTo(W * 0.52, H * 0.49, W * 0.94, H * 0.51);
    ctx.stroke();

    // Crisp silver-cream highlight band immediately above stripe
    ctx.strokeStyle = 'rgba(250, 252, 245, 0.72)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(W * 0.16, H * 0.42);
    ctx.quadraticCurveTo(W * 0.54, H * 0.39, W * 0.90, H * 0.43);
    ctx.stroke();

    // Cute diamond tail-base spot + subtle lower belly dash
    ctx.fillStyle = 'rgba(34, 38, 40, 0.88)';
    ctx.beginPath();
    ctx.ellipse(W * 0.92, H * 0.51, 9, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(66, 70, 68, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W * 0.48, H * 0.72);
    ctx.quadraticCurveTo(W * 0.68, H * 0.70, W * 0.84, H * 0.66);
    ctx.stroke();
  } else if (isGourami) {
    // Glowing lemon-yellow dorsal crest highlight + warm apricot pearl sheen along flanks
    const crestGrad = ctx.createLinearGradient(0, 0, 0, H * 0.28);
    crestGrad.addColorStop(0.0, 'rgba(255, 244, 162, 0.82)');
    crestGrad.addColorStop(1.0, 'rgba(255, 224, 118, 0.0)');
    ctx.fillStyle = crestGrad;
    ctx.fillRect(W * 0.18, 0, W * 0.72, H * 0.28);

    const midSheen = ctx.createLinearGradient(W * 0.20, 0, W * 0.95, 0);
    midSheen.addColorStop(0.0, 'rgba(255, 236, 168, 0.0)');
    midSheen.addColorStop(0.35, 'rgba(255, 232, 146, 0.54)');
    midSheen.addColorStop(0.8, 'rgba(255, 198, 92, 0.48)');
    midSheen.addColorStop(1.0, 'rgba(244, 146, 48, 0.18)');
    ctx.strokeStyle = midSheen;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(W * 0.22, H * 0.48);
    ctx.quadraticCurveTo(W * 0.58, H * 0.44, W * 0.94, H * 0.49);
    ctx.stroke();
  } else {
    // Signature Ember Tetra warm ember wedge + golden lateral shimmer
    ctx.save();
    const wedgeGrad = ctx.createLinearGradient(W * 0.46, H * 0.44, W * 0.96, H * 0.52);
    wedgeGrad.addColorStop(0.0, 'rgba(116, 42, 20, 0.58)');
    wedgeGrad.addColorStop(0.55, 'rgba(138, 52, 22, 0.66)');
    wedgeGrad.addColorStop(1.0, 'rgba(110, 36, 18, 0.44)');
    ctx.fillStyle = wedgeGrad;
    ctx.beginPath();
    ctx.moveTo(W * 0.46, H * 0.40);
    ctx.quadraticCurveTo(W * 0.72, H * 0.45, W * 0.96, H * 0.49);
    ctx.lineTo(W * 0.96, H * 0.54);
    ctx.quadraticCurveTo(W * 0.70, H * 0.56, W * 0.49, H * 0.63);
    ctx.quadraticCurveTo(W * 0.44, H * 0.51, W * 0.46, H * 0.40);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const shimmerGrad = ctx.createLinearGradient(W * 0.26, 0, W * 0.96, 0);
    shimmerGrad.addColorStop(0.0, 'rgba(255, 232, 165, 0.0)');
    shimmerGrad.addColorStop(0.25, 'rgba(255, 226, 146, 0.68)');
    shimmerGrad.addColorStop(0.85, 'rgba(255, 198, 114, 0.55)');
    shimmerGrad.addColorStop(1.0, 'rgba(255, 185, 96, 0.15)');
    ctx.strokeStyle = shimmerGrad;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(W * 0.26, H * 0.45);
    ctx.quadraticCurveTo(W * 0.60, H * 0.41, W * 0.94, H * 0.47);
    ctx.stroke();
  }

  // Subtle translucent iridescent overlapping scales along flanks
  const scaleCols = 17;
  const scaleRows = 8;
  const xStart = W * 0.29;
  const xSpan = W * 0.64;
  const yStart = H * 0.14;
  const ySpan = H * 0.68;
  for (let row = 0; row < scaleRows; row++) {
    const sy = yStart + (row / (scaleRows - 1)) * ySpan;
    const rowAlpha = 1 - Math.abs((row / (scaleRows - 1)) - 0.42) * 1.15;
    if (rowAlpha <= 0.08) continue;
    const stagger = (row % 2) * (xSpan / scaleCols) * 0.5;
    for (let col = 0; col < scaleCols; col++) {
      const sx = xStart + (col / scaleCols) * xSpan + stagger;
      const r = 6.2 * (1 - (col / scaleCols) * 0.28);
      ctx.beginPath();
      ctx.arc(sx, sy, r, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.strokeStyle = isDanio
        ? `rgba(255, 250, 255, ${(0.22 * rowAlpha).toFixed(3)})`
        : `rgba(255, 240, 198, ${(0.21 * rowAlpha).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sx + 0.9, sy + 0.6, r, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.strokeStyle = isDanio
        ? `rgba(118, 86, 132, ${(0.11 * rowAlpha).toFixed(3)})`
        : `rgba(148, 66, 22, ${(0.12 * rowAlpha).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
  }

  // Delicate operculum (gill cover) curve + silvery highlight rim
  ctx.lineCap = 'round';
  ctx.strokeStyle = isDanio ? 'rgba(255, 250, 255, 0.52)' : 'rgba(255, 236, 194, 0.48)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(W * 0.245, H * 0.24);
  ctx.quadraticCurveTo(W * 0.305, H * 0.50, W * 0.235, H * 0.77);
  ctx.stroke();

  ctx.strokeStyle = isDanio ? 'rgba(104, 70, 108, 0.42)' : 'rgba(134, 58, 22, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(W * 0.255, H * 0.24);
  ctx.quadraticCurveTo(W * 0.315, H * 0.50, W * 0.245, H * 0.77);
  ctx.stroke();

  // Subtle sculpted mouth contour crease near snout tip
  ctx.strokeStyle = isDanio ? 'rgba(110, 74, 104, 0.40)' : 'rgba(140, 66, 26, 0.42)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(W * 0.012, H * 0.49);
  ctx.quadraticCurveTo(W * 0.045, H * 0.54, W * 0.072, H * 0.53);
  ctx.stroke();

  const tex = finalizeTexture(canvas, true);
  _fishBodyTexCache[species] = tex;
  return tex;
}

function getFishFinTexture(species: FishSpeciesId): THREE.CanvasTexture {
  const cached = _fishFinTexCache[species];
  if (cached) return cached;

  const W = 128;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);
  const isDanio = species === 'danio';
  const isCory = species === 'corydoras';
  const isGourami = species === 'gourami';

  ctx.clearRect(0, 0, W, H);

  // Translucent base-to-outer-edge feathering gradient (u=0 root -> u=1 tip)
  const memGrad = ctx.createLinearGradient(0, 0, W, 0);
  if (isDanio) {
    memGrad.addColorStop(0.0, 'rgba(232, 174, 210, 0.90)');
    memGrad.addColorStop(0.38, 'rgba(242, 204, 228, 0.68)');
    memGrad.addColorStop(0.76, 'rgba(210, 232, 252, 0.42)');
    memGrad.addColorStop(0.94, 'rgba(235, 244, 255, 0.14)');
    memGrad.addColorStop(1.0, 'rgba(245, 250, 255, 0.0)');
  } else if (isCory) {
    memGrad.addColorStop(0.0, 'rgba(204, 210, 198, 0.85)');
    memGrad.addColorStop(0.40, 'rgba(226, 230, 222, 0.60)');
    memGrad.addColorStop(0.78, 'rgba(240, 242, 235, 0.34)');
    memGrad.addColorStop(0.95, 'rgba(248, 248, 242, 0.12)');
    memGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  } else if (isGourami) {
    memGrad.addColorStop(0.0, 'rgba(244, 168, 42, 0.94)');
    memGrad.addColorStop(0.42, 'rgba(252, 204, 82, 0.78)');
    memGrad.addColorStop(0.78, 'rgba(255, 226, 134, 0.50)');
    memGrad.addColorStop(0.95, 'rgba(255, 240, 184, 0.18)');
    memGrad.addColorStop(1.0, 'rgba(255, 248, 216, 0.0)');
  } else {
    memGrad.addColorStop(0.0, 'rgba(242, 148, 66, 0.92)');
    memGrad.addColorStop(0.36, 'rgba(248, 178, 92, 0.72)');
    memGrad.addColorStop(0.76, 'rgba(254, 214, 146, 0.44)');
    memGrad.addColorStop(0.94, 'rgba(255, 232, 186, 0.14)');
    memGrad.addColorStop(1.0, 'rgba(255, 240, 210, 0.0)');
  }
  ctx.fillStyle = memGrad;
  ctx.fillRect(0, 0, W, H);

  // Delicate radiating fin rays with soft fine branching near outer third
  const rayCount = 15;
  for (let i = 0; i < rayCount; i++) {
    const t = (i + 0.5) / rayCount;
    const y0 = H * (0.08 + t * 0.84);
    const y1 = H * (0.04 + t * 0.92);
    const ym = (y0 + y1) * 0.5 + (t - 0.5) * 4;

    const rayGrad = ctx.createLinearGradient(0, y0, W * 0.95, y1);
    if (isDanio) {
      rayGrad.addColorStop(0.0, 'rgba(255, 236, 246, 0.78)');
      rayGrad.addColorStop(0.65, 'rgba(220, 238, 255, 0.56)');
      rayGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    } else {
      rayGrad.addColorStop(0.0, 'rgba(255, 218, 152, 0.80)');
      rayGrad.addColorStop(0.65, 'rgba(255, 234, 184, 0.58)');
      rayGrad.addColorStop(1.0, 'rgba(255, 244, 214, 0.0)');
    }

    ctx.strokeStyle = rayGrad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.quadraticCurveTo(W * 0.48, ym, W * 0.96, y1);
    ctx.stroke();

    // Subtle warm shadow beside each ray for depth
    ctx.strokeStyle = isDanio ? 'rgba(156, 108, 148, 0.18)' : 'rgba(182, 86, 30, 0.20)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, y0 + 1.4);
    ctx.quadraticCurveTo(W * 0.48, ym + 1.4, W * 0.90, y1 + 1.4);
    ctx.stroke();
  }

  // Soft vertical alpha feathering along leading/trailing edges (v=0 and v=1)
  ctx.globalCompositeOperation = 'destination-in';
  const vMask = ctx.createLinearGradient(0, 0, 0, H);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  vMask.addColorStop(0.07, 'rgba(255,255,255,0.92)');
  vMask.addColorStop(0.5, 'rgba(255,255,255,1.0)');
  vMask.addColorStop(0.93, 'rgba(255,255,255,0.92)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  const tex = finalizeTexture(canvas, true);
  _fishFinTexCache[species] = tex;
  return tex;
}

function getShrimpShellTexture(species: 'shrimp' | 'blueShrimp'): THREE.CanvasTexture {
  const cached = _shrimpTexCache[species];
  if (cached) return cached;

  const W = 128;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);
  const isBlue = species === 'blueShrimp';

  // Top (dorsal ridge y=0) to translucent ventral margin (y=H)
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (isBlue) {
    grad.addColorStop(0.0, '#183f8f');
    grad.addColorStop(0.32, '#2a62c4');
    grad.addColorStop(0.68, '#4f92e6');
    grad.addColorStop(1.0, '#8bc4fa');
  } else {
    grad.addColorStop(0.0, '#a81c16');
    grad.addColorStop(0.32, '#dc3424');
    grad.addColorStop(0.68, '#f05e42');
    grad.addColorStop(1.0, '#ff997a');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle dorsal saddle highlight sheen
  const saddle = ctx.createRadialGradient(W * 0.56, H * 0.16, 4, W * 0.56, H * 0.22, W * 0.34);
  if (isBlue) {
    saddle.addColorStop(0, 'rgba(130, 200, 255, 0.42)');
    saddle.addColorStop(1, 'rgba(130, 200, 255, 0.0)');
  } else {
    saddle.addColorStop(0, 'rgba(255, 198, 128, 0.44)');
    saddle.addColorStop(1, 'rgba(255, 198, 128, 0.0)');
  }
  ctx.fillStyle = saddle;
  ctx.fillRect(0, 0, W, H);

  // Delicate translucent chitinous micro-speckling
  for (let i = 0; i < 65; i++) {
    const sx = ((i * 53) % 120) + 4;
    const sy = ((i * 37) % 104) + 12;
    const r = 1.0 + (i % 3) * 0.65;
    ctx.fillStyle = isBlue
      ? i % 2 === 0
        ? 'rgba(170, 222, 255, 0.18)'
        : 'rgba(12, 34, 84, 0.18)'
      : i % 2 === 0
        ? 'rgba(255, 212, 168, 0.18)'
        : 'rgba(128, 16, 12, 0.16)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeTexture(canvas, true);
  _shrimpTexCache[species] = tex;
  return tex;
}

function getSnailShellTexture(): THREE.CanvasTexture {
  if (_snailShellTexCache) return _snailShellTexCache;

  const W = 256;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);

  // u=0 innermost older whorl (rich mahogany-caramel) -> u=1 outer aperture (warm honey-amber)
  const baseGrad = ctx.createLinearGradient(0, 0, W, 0);
  baseGrad.addColorStop(0.0, '#5a2b10');
  baseGrad.addColorStop(0.28, '#8a461a');
  baseGrad.addColorStop(0.62, '#bc6c2c');
  baseGrad.addColorStop(0.88, '#d98f44');
  baseGrad.addColorStop(1.0, '#e5a75e');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Warm spiral banding across cross-section (v=0 outer rim, v=0.5 inner suture, v=1 outer rim)
  const bandGrad = ctx.createLinearGradient(0, 0, 0, H);
  bandGrad.addColorStop(0.0, 'rgba(255, 220, 152, 0.24)');
  bandGrad.addColorStop(0.20, 'rgba(120, 56, 18, 0.26)');
  bandGrad.addColorStop(0.36, 'rgba(255, 206, 134, 0.12)');
  bandGrad.addColorStop(0.50, 'rgba(54, 22, 8, 0.68)'); // Darker spiral suture seam
  bandGrad.addColorStop(0.64, 'rgba(255, 206, 134, 0.12)');
  bandGrad.addColorStop(0.80, 'rgba(120, 56, 18, 0.26)');
  bandGrad.addColorStop(1.0, 'rgba(255, 220, 152, 0.24)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 0, W, H);

  // Concentric growth-rib striations along spiral growth
  for (let x = 2; x < W; x += 4) {
    const wave = Math.sin(x * 0.29) * 0.5 + 0.5;
    ctx.strokeStyle =
      x % 8 === 0
        ? `rgba(74, 34, 12, ${(0.18 + wave * 0.16).toFixed(3)})`
        : `rgba(255, 222, 162, ${(0.10 + wave * 0.12).toFixed(3)})`;
    ctx.lineWidth = x % 12 === 0 ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 1.5, H);
    ctx.stroke();
  }

  // Subtle warm translucent caramel mottling (classic honey ramshorn spots)
  for (let i = 0; i < 36; i++) {
    const mx = ((i * 71) % (W - 24)) + 16;
    const my = ((i * 43) % (H - 20)) + 10;
    const rx = 3 + (i % 4) * 1.4;
    const ry = 2 + (i % 3) * 1.1;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 42, 14, 0.16)' : 'rgba(255, 214, 148, 0.15)';
    ctx.beginPath();
    ctx.ellipse(mx, my, rx, ry, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeTexture(canvas, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  _snailShellTexCache = tex;
  return tex;
}

function getFoodMorselTexture(): THREE.CanvasTexture {
  if (_foodTexCache) return _foodTexCache;

  const W = 64;
  const H = 64;
  const [canvas, ctx] = makeCanvas(W, H);

  const grad = ctx.createRadialGradient(W * 0.42, H * 0.42, 4, W * 0.5, H * 0.5, W * 0.55);
  grad.addColorStop(0.0, '#e6a34a');
  grad.addColorStop(0.65, '#c47528');
  grad.addColorStop(1.0, '#8a4a16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 42; i++) {
    const x = (i * 29) % W;
    const y = (i * 47) % H;
    const r = 1.2 + (i % 3) * 0.9;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(84, 118, 56, 0.45)' // subtle spirulina fleck
        : i % 2 === 0
          ? 'rgba(255, 216, 146, 0.35)'
          : 'rgba(104, 52, 16, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeTexture(canvas, true);
  _foodTexCache = tex;
  return tex;
}

// Sculpted anatomical fish torso tuned per species (fusiform tetra/danio, flat-bellied corydoras, deep oval gourami!)
function buildFishBodyGeometry(species: FishSpeciesId): THREE.BufferGeometry {
  const isDanio = species === 'danio';
  const isCory = species === 'corydoras';
  const isGourami = species === 'gourami';
  const numRings = 13;
  const radialSegs = 12;
  const zFront = isDanio ? 0.154 : isGourami ? 0.148 : isCory ? 0.118 : 0.136;
  const zBack = isDanio ? -0.142 : isGourami ? -0.140 : isCory ? -0.114 : -0.124;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const profile = (s: number) => {
    const cheek = Math.exp(-Math.pow((s - 0.24) / 0.14, 2));
    const midBulge = Math.sin(Math.pow(s, isCory ? 0.62 : 0.72) * Math.PI);
    const tailFloor = (isGourami ? 0.28 : 0.24) * Math.pow(s, 1.5);

    const maxW = isDanio ? 0.044 : isGourami ? 0.038 : isCory ? 0.056 : 0.049;
    const maxTop = isDanio ? 0.056 : isGourami ? 0.088 : isCory ? 0.068 : 0.066;
    const maxBot = isDanio ? 0.052 : isGourami ? 0.092 : isCory ? 0.044 : 0.062;

    const widthEnv = Math.max(0.08, midBulge * 0.92 + cheek * (isCory ? 0.24 : 0.16) + tailFloor * 0.32);
    const topEnv = Math.max(0.10, Math.sin(Math.pow(s, isCory ? 0.64 : 0.78) * Math.PI) * 0.94 + tailFloor * 0.72);
    const botEnv = Math.max(0.10, Math.sin(Math.pow(s, isCory ? 0.56 : 0.65) * Math.PI) * 0.96 + cheek * 0.06 + tailFloor * 0.68);

    const rx = maxW * widthEnv;
    const ryTop = maxTop * topEnv;
    const ryBot = maxBot * botEnv;
    const yCenter = isCory
      ? -0.010 * Math.pow(1 - s, 1.8) // Gently sloped bottom-feeder snout!
      : (isDanio ? 0.008 : 0.004) * Math.pow(1 - s, 2.2) - 0.003 * Math.sin(s * Math.PI);
    return { rx, ryTop, ryBot, yCenter };
  };

  for (let i = 0; i < numRings; i++) {
    // Keep inner rings away from exact 0/1 poles so caps are always non-degenerate
    const s = 0.025 + (i / (numRings - 1)) * 0.95;
    const z = THREE.MathUtils.lerp(zFront, zBack, s);
    const { rx, ryTop, ryBot, yCenter } = profile(s);

    // Subtle mouth lip indentation right near the snout tip
    const mouthPinch = s < 0.09 ? Math.exp(-Math.pow((s - 0.03) / 0.035, 2)) : 0;

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Subtle dorsal spine ridge pinch along upper back
      const dorsalPinch = cosT > 0.55 ? 1.0 - Math.pow((cosT - 0.55) / 0.45, 2) * 0.22 : 1.0;
      // Slight rounded belly keel softness
      const ventralFull = cosT < -0.25 ? 1.0 + Math.abs(cosT + 0.25) * 0.08 : 1.0;
      const x = rx * sinT * dorsalPinch * ventralFull;
      const y = yCenter + (cosT >= 0 ? ryTop : ryBot) * cosT;
      const zOff = mouthPinch * (-0.0035 * Math.exp(-Math.pow(cosT + 0.08, 2) * 14));

      positions.push(x, y, z + zOff);
      // Both flanks map cleanly to side-profile fish texture: u=s (nose->tail), v=0 (belly)->1 (dorsal)
      uvs.push(s, 0.5 + 0.5 * cosT);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < numRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  // Closed rounded nose apex (+Z)
  const noseIdx = positions.length / 3;
  const noseY = isDanio ? 0.009 : 0.004;
  positions.push(0, noseY, zFront + 0.002);
  uvs.push(0.0, 0.52);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(noseIdx, j + 1, j);
  }

  // Closed caudal peduncle apex (-Z)
  const tailIdx = positions.length / 3;
  const lastRow = (numRings - 1) * stride;
  positions.push(0, 0, zBack - 0.003);
  uvs.push(1.0, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(tailIdx, lastRow + j, lastRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Parametric UV-mapped translucent fin blade (u: root->tip, v: leading->trailing edge)
function buildFinBladeGeometry(
  segU: number,
  segV: number,
  evalPoint: (u: number, v: number) => [number, number, number]
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const [x, y, z] = evalPoint(u, v);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Unified, watertight, anatomically sculpted Caridean Shrimp Body (carapace + 6 overlapping
// arched pleon segments along a natural curved spine). Seam placed on underside belly with
// welded normals so there is ZERO forehead crease and ZERO hollow gaps!
function buildShrimpBodyGeometry(): THREE.BufferGeometry {
  const spineRings = 26;
  const radialSegs = 12;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Smooth arched caridean spine from head tip (s=0) through thorax & curved abdomen to tail base (s=1)
  const evalSpine = (s: number) => {
    // z runs from +0.088 (rostrum base) down to -0.136 (tail base)
    const z = THREE.MathUtils.lerp(0.088, -0.136, s);
    // Natural arched back: thorax sits ~0.048, crests gently at 2nd-3rd abdominal segment ~0.055, curves down to 0.015
    const y =
      s < 0.42
        ? 0.047 + Math.sin((s / 0.42) * Math.PI * 0.5) * 0.008
        : 0.055 - Math.pow((s - 0.42) / 0.58, 1.65) * 0.040;

    // Cross-section envelope: tapers smoothly to nose, full carapace, gentle narrowing along arched abdomen
    let rx: number;
    let ryTop: number;
    let ryBot: number;
    if (s < 0.44) {
      const u = s / 0.44;
      const env = Math.sin(Math.pow(u, 0.58) * Math.PI * 0.56 + 0.16);
      rx = 0.029 * env;
      ryTop = 0.031 * env;
      ryBot = 0.023 * env;
    } else {
      const u = (s - 0.44) / 0.56; // 0 -> 1 along 6 abdominal segments
      const taper = 1.0 - Math.pow(u, 1.15) * 0.64;
      // Subtle 6-segment overlapping tergite scallops along the abdomen!
      const segWave = Math.sin(u * 6.0 * Math.PI * 2.0 - Math.PI * 0.5) * 0.055;
      const sc = Math.max(0.28, taper + segWave * (1.0 - u * 0.3));
      rx = 0.0275 * sc;
      ryTop = 0.0295 * sc;
      ryBot = 0.020 * sc;
    }

    return { y, z, rx, ryTop, ryBot };
  };

  for (let i = 0; i < spineRings; i++) {
    const s = 0.02 + (i / (spineRings - 1)) * 0.96;
    const { y: yMid, z, rx, ryTop, ryBot } = evalSpine(s);
    // Tangent pitch so rings stay roughly perpendicular to the curving tail
    const sPrev = Math.max(0, s - 0.02);
    const sNext = Math.min(1, s + 0.02);
    const pPrev = evalSpine(sPrev);
    const pNext = evalSpine(sNext);
    const dz = pNext.z - pPrev.z;
    const dy = pNext.y - pPrev.y;
    const pitch = Math.atan2(dy, -dz); // tilt downward along tail arch
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    for (let j = 0; j <= radialSegs; j++) {
      // Start seam at theta = PI (underside belly) so dorsal back & forehead are 100% seamless!
      const theta = Math.PI + (j / radialSegs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta); // +1 = top dorsal back, -1 = underside belly

      const cheekFlare = s < 0.44 && cosT < 0.15 && cosT > -0.65 ? 1.08 : 1.0;
      const lx = rx * sinT * cheekFlare;
      const ly = (cosT >= 0 ? ryTop : ryBot) * cosT;

      // Rotate local (ly) perpendicular to spine curve
      const wy = yMid + ly * cosP;
      const wz = z + ly * sinP;

      positions.push(lx, wy, wz);
      uvs.push(s, 0.5 - 0.5 * cosT);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < spineRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  // Smoothly closed nose apex (+Z)
  const frontApex = positions.length / 3;
  positions.push(0, 0.049, 0.091);
  uvs.push(0, 0.48);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(frontApex, j + 1, j);
  }

  // Smoothly closed tail base apex (-Z)
  const backApex = positions.length / 3;
  const lastRow = (spineRings - 1) * stride;
  positions.push(0, 0.014, -0.140);
  uvs.push(1, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(backApex, lastRow + j, lastRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld/average normals along the belly seam (j=0 and j=radialSegs) for 100% smooth shading
  const norm = geo.attributes.normal;
  for (let i = 0; i < spineRings; i++) {
    const i0 = i * stride;
    const i1 = i * stride + radialSegs;
    const nx = norm.getX(i0) + norm.getX(i1);
    const ny = norm.getY(i0) + norm.getY(i1);
    const nz = norm.getZ(i0) + norm.getZ(i1);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
  return geo;
}

// Two-segment jointed slender walking leg, pincer arm, or tapering tentacle (twist-free parallel transport)
function buildJointedLegGeometry(
  pts: Array<[number, number, number]>,
  radii: number[],
  radialSegs = 4
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const alt = new THREE.Vector3(1, 0, 0);
  const pVecs = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const tangent = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const prevN1 = new THREE.Vector3();

  for (let i = 0; i < pVecs.length; i++) {
    if (i === 0) tangent.subVectors(pVecs[1], pVecs[0]);
    else if (i === pVecs.length - 1) tangent.subVectors(pVecs[i], pVecs[i - 1]);
    else tangent.subVectors(pVecs[i + 1], pVecs[i - 1]);
    if (tangent.lengthSq() < 1e-10) tangent.set(0, -1, 0);
    else tangent.normalize();

    if (i === 0) {
      const ref = Math.abs(tangent.dot(up)) > 0.9 ? alt : up;
      n1.crossVectors(tangent, ref).normalize();
    } else {
      // Parallel-transport previous normal onto plane perpendicular to new tangent
      n1.copy(prevN1).addScaledVector(tangent, -prevN1.dot(tangent));
      if (n1.lengthSq() < 1e-8) {
        const ref = Math.abs(tangent.dot(up)) > 0.9 ? alt : up;
        n1.crossVectors(tangent, ref);
      }
      n1.normalize();
    }
    prevN1.copy(n1);
    n2.crossVectors(tangent, n1).normalize();

    const r = radii[i];
    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const c = Math.cos(phi) * r;
      const s = Math.sin(phi) * r;
      positions.push(
        pVecs[i].x + n1.x * c + n2.x * s,
        pVecs[i].y + n1.y * c + n2.y * s,
        pVecs[i].z + n1.z * c + n2.z * s
      );
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < pVecs.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      // Outward-facing winding: (d - a) x (b - a) = n2 x T = +n1
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// True procedural logarithmic planispiral coiled Ramshorn snail shell (~2.4 turns, concentric growth ribs)
function buildRamshornShellGeometry(): THREE.BufferGeometry {
  const turns = 2.4;
  const steps = 32;
  const radialSegs = 8;

  const rMin = 0.0046;
  const rMax = 0.0365;
  const aMin = 0.0032;
  const aMax = 0.0218;
  const totalAngle = turns * Math.PI * 2;
  // Aperture ends at bottom-front opening forward toward +Z right above the snail's neck
  const thetaEnd = -Math.PI * 0.5 + 0.14;
  const thetaStart = thetaEnd - totalAngle;
  const lnRatioR = Math.log(rMax / rMin);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let startTy = 0;
  let startTz = 1;
  let endTy = 0;
  let endTz = 1;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = thetaStart + t * totalAngle;
    const R = rMin * Math.pow(rMax / rMin, t);
    // Subtle concentric growth-rib ripples + gentle aperture lip flare at outer opening
    const rib = 1.0 + 0.028 * Math.sin(t * turns * Math.PI * 2 * 14);
    const lipFlare = t > 0.92 ? 1.0 + Math.pow((t - 0.92) / 0.08, 2) * 0.11 : 1.0;
    const a = aMin * Math.pow(aMax / aMin, t) * rib * lipFlare;

    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const cy = R * sinT;
    const cz = R * cosT;

    // Exact smooth tangent in the Y-Z spiral plane
    const dRdTheta = (R * lnRatioR) / totalAngle;
    let ty = dRdTheta * sinT + R * cosT;
    let tz = dRdTheta * cosT - R * sinT;
    const tLen = Math.hypot(ty, tz) || 1;
    ty /= tLen;
    tz /= tLen;
    if (i === 0) {
      startTy = ty;
      startTz = tz;
    } else if (i === steps) {
      endTy = ty;
      endTz = tz;
    }

    // Outward normal in Y-Z plane: N = (0, -tz, ty), Binormal B = (+1, 0, 0)
    const ny = -tz;
    const nz = ty;

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // Slightly discoidal laterally compressed whorl cross-section
      const px = a * 0.84 * sinP;
      const py = cy + a * cosP * ny;
      const pz = cz + a * cosP * nz;
      positions.push(px, py, pz);
      uvs.push(t, j / radialSegs);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  // Close tiny inner apex cap cleanly along -T0
  const apexIdx = positions.length / 3;
  const apexY = rMin * Math.sin(thetaStart) - startTy * 0.0016;
  const apexZ = rMin * Math.cos(thetaStart) - startTz * 0.0016;
  positions.push(0, apexY, apexZ);
  uvs.push(0, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(apexIdx, j + 1, j);
  }

  // Recessed aperture throat cap along -Tend so shell mouth looks hollow & finished
  const endRow = steps * stride;
  const mouthIdx = positions.length / 3;
  positions.push(
    0,
    rMax * Math.sin(thetaEnd) - endTy * 0.009,
    rMax * Math.cos(thetaEnd) - endTz * 0.009
  );
  uvs.push(0.2, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(mouthIdx, endRow + j, endRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted fleshy snail muscular foot with flat y=0.001 sole, wavy creeping margin, and rounded snout
function buildSnailFootGeometry(): THREE.BufferGeometry {
  const numRings = 9;
  const radialSegs = 9;
  const zFront = 0.074;
  const zBack = -0.068;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const bodyCol = new THREE.Color('#e9cfa8');
  const marginCol = new THREE.Color('#f7e6c9');
  const headCol = new THREE.Color('#d8b68c');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < numRings; i++) {
    const s = 0.03 + (i / (numRings - 1)) * 0.94;
    const z = THREE.MathUtils.lerp(zFront, zBack, s);

    // Snout fullness near front, broad mid-foot, gently tapered creeping tail
    const snoutLobe = Math.exp(-Math.pow((s - 0.14) / 0.14, 2));
    const midArch = Math.sin(Math.pow(s, 0.78) * Math.PI);
    const wave = 1.0 + 0.08 * Math.sin(s * Math.PI * 5.0);

    const halfW = (0.015 + 0.022 * midArch + 0.008 * snoutLobe) * wave;
    const crestH = 0.011 + 0.017 * midArch + 0.007 * snoutLobe;

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      let x: number;
      let y: number;
      if (cosT >= -0.15) {
        // Upper fleshy body & flared creeping margin
        const uNorm = (cosT + 0.15) / 1.15; // 0 at margin -> 1 at dorsal crest
        const flare = 1.0 + (1.0 - uNorm) * 0.18;
        x = halfW * sinT * flare;
        y = 0.0012 + crestH * Math.pow(uNorm, 0.76);
      } else {
        // Strictly flat creeping sole sitting flush at y = 0.001
        const soleT = Math.max(0, (cosT + 1.0) / 0.85);
        x = halfW * 1.14 * Math.sign(sinT || 1) * Math.pow(soleT, 0.72);
        y = 0.001;
      }

      positions.push(x, y, z);

      // Subtle warm organic coloring: paler translucent creeping margin, slightly richer head/neck
      const marginMix = Math.max(0, 1 - (y - 0.001) / 0.012);
      tmpCol.copy(bodyCol).lerp(headCol, snoutLobe * 0.45).lerp(marginCol, marginMix * 0.65);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < numRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  // Cute rounded snout tip (+Z)
  const snoutIdx = positions.length / 3;
  positions.push(0, 0.0085, zFront + 0.003);
  colors.push(headCol.r, headCol.g, headCol.b);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(snoutIdx, j + 1, j);
  }

  // Tapered creeping tail tip (-Z)
  const tailIdx = positions.length / 3;
  const lastRow = (numRings - 1) * stride;
  positions.push(0, 0.003, zBack - 0.005);
  colors.push(marginCol.r, marginCol.g, marginCol.b);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(tailIdx, lastRow + j, lastRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Gracefully tapering curved cephalic tentacle for Ramshorn snail
function buildTaperingTentacleGeometry(side: number): THREE.BufferGeometry {
  const pts: Array<[number, number, number]> = [
    [0, 0, 0],
    [side * 0.008, 0.009, 0.015],
    [side * 0.017, 0.018, 0.030],
    [side * 0.025, 0.023, 0.044],
    [side * 0.030, 0.024, 0.055],
  ];
  const radii = [0.0046, 0.0036, 0.0026, 0.0017, 0.0009];
  return buildJointedLegGeometry(pts, radii, 4);
}

// Organic irregular fish-food flake/granule geometry
function buildFoodMorselGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.021, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const crinkle =
      1.0 +
      0.22 * Math.sin(x * 165 + y * 90) +
      0.16 * Math.cos(z * 140 - x * 110);
    pos.setXYZ(i, x * 1.15 * crinkle, y * 0.52 * crinkle, z * 0.96 * crinkle);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Creature Mesh Builders (Shared Cached Geometries & Merged Sub-Parts for 60 FPS!)
// ---------------------------------------------------------------------------
const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
const sharedHitGeo = new THREE.SphereGeometry(1, 8, 8);

function makeHitSphere(radius: number, creatureId: string): THREE.Mesh {
  const mesh = new THREE.Mesh(sharedHitGeo, sharedHitMat);
  mesh.scale.setScalar(radius);
  mesh.userData.creatureId = creatureId;
  mesh.userData.skipOutline = true;
  return mesh;
}

function mergeTwoSides(
  geo: THREE.BufferGeometry,
  xOff: number,
  yOff: number,
  zOff: number
): THREE.BufferGeometry {
  const gL = geo.clone();
  gL.translate(-xOff, yOff, zOff);
  const gR = geo.clone();
  gR.translate(xOff, yOff, zOff);
  const merged = mergeGeometries([gL, gR], false);
  gL.dispose();
  gR.dispose();
  geo.dispose();
  return merged ?? geo;
}

function colorizeGeo(src: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  if (g.attributes.uv) g.deleteAttribute('uv');
  const col = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  src.dispose();
  return g;
}

const sharedVertexEyeMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.14,
  metalness: 0.24,
});

interface FishSpeciesAssets {
  bodyGeo: THREE.BufferGeometry;
  staticFinsGeo: THREE.BufferGeometry;
  leftFinGeo: THREE.BufferGeometry;
  rightFinGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  eyesGeo: THREE.BufferGeometry;
  bodyMats: THREE.MeshStandardMaterial[];
  finMats: THREE.MeshStandardMaterial[];
  feelerMat?: THREE.MeshStandardMaterial;
  feelerSpecs?: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number] }>;
}

const fishAssetsCache: Partial<Record<FishSpeciesId, FishSpeciesAssets>> = {};
const sharedFishPupilMat = new THREE.MeshStandardMaterial({ color: '#0e0b0c', roughness: 0.06, metalness: 0.18 });

function getFishSpeciesAssets(species: FishSpeciesId): FishSpeciesAssets {
  const existing = fishAssetsCache[species];
  if (existing) return existing;

  const isDanio = species === 'danio';
  const isCory = species === 'corydoras';
  const isGourami = species === 'gourami';

  const bodyTex = getFishBodyTexture(species);
  const finTex = getFishFinTexture(species);

  const hueVariants = [-0.018, 0, 0.018];
  const bodyMats = hueVariants.map((h) => {
    const tint = new THREE.Color('#ffffff').offsetHSL(h * 0.65, 0.02, h * 0.2);
    return new THREE.MeshStandardMaterial({
      map: bodyTex,
      color: tint,
      roughness: isDanio ? 0.24 : isGourami ? 0.26 : 0.30,
      metalness: isDanio ? 0.16 : isGourami ? 0.14 : 0.08,
    });
  });
  const finMats = hueVariants.map((h) => {
    const tint = new THREE.Color('#ffffff').offsetHSL(h * 0.65, 0.02, h * 0.2);
    return new THREE.MeshStandardMaterial({
      map: finTex,
      color: tint,
      roughness: 0.38,
      metalness: isDanio || isGourami ? 0.08 : 0.04,
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.03,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  });

  const bodyGeo = buildFishBodyGeometry(species);

  const irisHex = isDanio ? '#dde8f5' : isCory ? '#d4d8cf' : isGourami ? '#f5cf6e' : '#e8b354';
  const irisGeo = new THREE.SphereGeometry(isCory ? 0.019 : 0.0172, 8, 6);
  irisGeo.scale(0.68, 1.0, 1.0);
  const pupilGeo = new THREE.SphereGeometry(isCory ? 0.0124 : 0.0112, 7, 5);
  pupilGeo.scale(0.65, 1.0, 1.0);
  const dotGeo = new THREE.SphereGeometry(0.0040, 5, 4);

  const eyeX = isDanio ? 0.031 : isGourami ? 0.028 : isCory ? 0.035 : 0.034;
  const eyeY = isDanio ? 0.015 : isGourami ? 0.018 : isCory ? 0.017 : 0.014;
  const eyeZ = isDanio ? 0.100 : isGourami ? 0.095 : isCory ? 0.072 : 0.086;

  // Collapse all 6 eye meshes (left/right iris + pupil + specular catchlight) into 1 single draw call!
  const irisPair = colorizeGeo(mergeTwoSides(irisGeo, eyeX, eyeY, eyeZ), irisHex);
  const pupilPair = colorizeGeo(mergeTwoSides(pupilGeo, eyeX + 0.0062, eyeY + 0.0005, eyeZ + 0.0018), '#0e0b0c');
  const catchPair = colorizeGeo(mergeTwoSides(dotGeo, eyeX + 0.0112, eyeY + 0.0055, eyeZ + 0.0052), '#ffffff');
  const eyesGeo = mergeGeometries([irisPair, pupilPair, catchPair], false) ?? irisPair;
  irisPair.dispose();
  pupilPair.dispose();
  catchPair.dispose();

  // Merge all static bodyPivot fins (dorsal + anal + pelvic pair) into 1 single draw call!
  const staticFinParts: THREE.BufferGeometry[] = [];
  const dorsalGeo = buildFinBladeGeometry(5, 5, (u, v) => {
    const rootZ = isGourami
      ? THREE.MathUtils.lerp(0.024, -0.098, v)
      : isCory
        ? THREE.MathUtils.lerp(0.046, -0.028, v)
        : THREE.MathUtils.lerp(0.022, -0.044, v);
    const rootY = (isDanio ? 0.046 : isGourami ? 0.076 : isCory ? 0.058 : 0.055) - v * (isGourami ? 0.022 : 0.012);
    const finH = (isDanio ? 0.056 : isGourami ? 0.068 : isCory ? 0.078 : 0.068) * Math.sin(Math.pow(v, isGourami ? 0.48 : 0.62) * Math.PI * 0.88 + 0.18);
    const sweepBack = -u * (isGourami ? 0.058 + v * 0.024 : 0.042 + v * 0.018);
    const tipCurve = Math.sin(u * Math.PI) * 0.006;
    const x = Math.sin(u * Math.PI * 0.8) * (v - 0.5) * 0.003;
    return [x, rootY + u * finH + tipCurve, rootZ + sweepBack];
  });
  staticFinParts.push(dorsalGeo);

  const analGeo = buildFinBladeGeometry(4, 4, (u, v) => {
    const rootZ = isGourami
      ? THREE.MathUtils.lerp(0.028, -0.108, v)
      : THREE.MathUtils.lerp(-0.026, -0.082, v);
    const rootY = -(isDanio ? 0.038 : isGourami ? 0.072 : isCory ? 0.032 : 0.044) + v * (isGourami ? 0.026 : 0.014);
    const finDrop = (isDanio ? 0.038 : isGourami ? 0.062 : 0.042) * Math.sin(Math.pow(v, 0.55) * Math.PI * 0.85 + 0.22);
    const sweepBack = -u * (isGourami ? 0.044 + v * 0.018 : 0.028 + v * 0.012);
    return [0, rootY - u * finDrop, rootZ + sweepBack];
  });
  staticFinParts.push(analGeo);

  if (!isGourami) {
    for (const side of [-1, 1]) {
      const pelvicGeo = buildFinBladeGeometry(3, 2, (u, v) => {
        const x = side * (0.006 + u * 0.022 + (v - 0.5) * 0.008 * u);
        const y = -u * 0.026 - (v - 0.5) * 0.006 * u;
        const z = -u * 0.030 - v * 0.012;
        return [x, y, z];
      });
      pelvicGeo.translate(side * 0.011, isDanio ? -0.042 : isCory ? -0.036 : -0.048, 0.002);
      staticFinParts.push(pelvicGeo);
    }
  }
  const staticFinsGeo = mergeGeometries(staticFinParts, false) ?? dorsalGeo;
  for (const g of staticFinParts) g.dispose();

  const makePectoralGeo = (side: number) =>
    buildFinBladeGeometry(4, 3, (u, v) => {
      const span = isCory ? 0.064 : isGourami ? 0.062 : 0.056;
      const spread = (v - 0.35) * (0.010 + u * 0.034);
      const x = side * (u * span * 0.72 + Math.sin(u * Math.PI) * 0.007);
      const y = -u * 0.016 - spread * 0.55;
      const z = -u * span * 0.72 - spread * 0.25;
      return [x, y, z];
    });
  const leftFinGeo = makePectoralGeo(-1);
  const rightFinGeo = makePectoralGeo(1);

  const tailGeo = buildFinBladeGeometry(5, 8, (u, v) => {
    const s = (v - 0.5) * 2;
    const absS = Math.abs(s);
    const lobeReach = isGourami
      ? 0.104 * (0.94 - 0.22 * absS * absS)
      : (isDanio ? 0.132 : isCory ? 0.114 : 0.122) * (0.46 + 0.58 * Math.pow(absS, 1.35) - 0.10 * Math.pow(absS, 4));
    const rootHalfH = isGourami ? 0.026 : 0.015;
    const tipHalfH = isDanio ? 0.076 : isGourami ? 0.068 : isCory ? 0.066 : 0.078;
    const y = s * THREE.MathUtils.lerp(rootHalfH, tipHalfH, Math.pow(u, 0.82));
    const z = 0.006 - u * lobeReach;
    const x = Math.sin(u * Math.PI) * s * 0.003;
    return [x, y, z];
  });

  let feelerMat: THREE.MeshStandardMaterial | undefined;
  let feelerSpecs: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number] }> | undefined;

  if (isGourami) {
    feelerMat = new THREE.MeshStandardMaterial({
      color: '#f5b842',
      roughness: 0.4,
      emissive: new THREE.Color('#6b3b06'),
      emissiveIntensity: 0.15,
    });
    feelerSpecs = [-1, 1].map((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.016, -0.048, -0.032),
        new THREE.Vector3(side * 0.026, -0.078, -0.098),
        new THREE.Vector3(side * 0.018, -0.088, -0.165),
      ]);
      return {
        geo: new THREE.TubeGeometry(curve, 10, 0.0032, 5, false),
        pos: [side * 0.008, -0.068, 0.026] as [number, number, number],
      };
    });
  } else if (isCory) {
    feelerMat = new THREE.MeshStandardMaterial({ color: '#c4c9bc', roughness: 0.55 });
    // Merge left pair & right pair of barbels (2 feeler meshes instead of 4!)
    feelerSpecs = [-1, 1].map((side) => {
      const parts = [0, 1].map((pair) => {
        const bCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * pair * 0.005, 0, -pair * 0.008),
          new THREE.Vector3(side * (0.014 + pair * 0.013), -0.012 - pair * 0.005, 0.016 - pair * 0.014),
          new THREE.Vector3(side * (0.024 + pair * 0.017), -0.026 - pair * 0.004, 0.022 - pair * 0.018),
        ]);
        return new THREE.TubeGeometry(bCurve, 6, 0.0024, 4, false);
      });
      const merged = mergeGeometries(parts, false) ?? parts[0];
      for (const p of parts) p.dispose();
      return { geo: merged, pos: [side * 0.008, -0.020, 0.104] as [number, number, number] };
    });
  }

  const assets: FishSpeciesAssets = {
    bodyGeo,
    staticFinsGeo,
    leftFinGeo,
    rightFinGeo,
    tailGeo,
    eyesGeo,
    bodyMats,
    finMats,
    feelerMat,
    feelerSpecs,
  };
  fishAssetsCache[species] = assets;
  return assets;
}

function buildFishMesh(species: FishSpeciesId, hueShift: number, sizeScale: number, creatureId: string) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const isDanio = species === 'danio';
  const isCory = species === 'corydoras';
  const isGourami = species === 'gourami';

  const hitMesh = makeHitSphere(isGourami ? 0.22 : 0.19, creatureId);
  root.add(hitMesh);

  const assets = getFishSpeciesAssets(species);
  const variantIdx = hueShift < -0.005 ? 0 : hueShift > 0.005 ? 2 : 1;
  const finMat = assets.finMats[variantIdx];

  const bodyMesh = new THREE.Mesh(assets.bodyGeo, assets.bodyMats[variantIdx]);
  bodyMesh.castShadow = true;
  bodyPivot.add(bodyMesh);

  // Unified vertex-colored eyes (1 draw call instead of 6!)
  const eyesMesh = new THREE.Mesh(assets.eyesGeo, sharedVertexEyeMat);
  eyesMesh.userData.skipOutline = true;
  bodyPivot.add(eyesMesh);

  // Merged static fins (dorsal + anal + pelvics = 1 draw call!)
  const staticFins = new THREE.Mesh(assets.staticFinsGeo, finMat);
  staticFins.userData.skipOutline = true;
  bodyPivot.add(staticFins);

  // Animated pectoral fins
  const leftFin = new THREE.Mesh(assets.leftFinGeo, finMat);
  leftFin.position.set(isDanio ? -0.036 : isGourami ? -0.032 : -0.042, isCory ? -0.024 : -0.016, isDanio ? 0.038 : 0.032);
  leftFin.userData.skipOutline = true;
  bodyPivot.add(leftFin);

  const rightFin = new THREE.Mesh(assets.rightFinGeo, finMat);
  rightFin.position.set(isDanio ? 0.036 : isGourami ? 0.032 : 0.042, isCory ? -0.024 : -0.016, isDanio ? 0.038 : 0.032);
  rightFin.userData.skipOutline = true;
  bodyPivot.add(rightFin);

  const feelers: THREE.Object3D[] = [];
  if (assets.feelerSpecs && assets.feelerMat) {
    for (const fs of assets.feelerSpecs) {
      const fm = new THREE.Mesh(fs.geo, assets.feelerMat);
      fm.position.set(fs.pos[0], fs.pos[1], fs.pos[2]);
      fm.userData.skipOutline = true;
      bodyPivot.add(fm);
      feelers.push(fm);
    }
  }

  // Animated articulated caudal fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, isDanio ? -0.14 : isGourami ? -0.136 : isCory ? -0.112 : -0.122);
  bodyPivot.add(tailPivot);

  const tailMesh = new THREE.Mesh(assets.tailGeo, finMat);
  tailMesh.userData.skipOutline = true;
  tailPivot.add(tailMesh);

  root.scale.setScalar(sizeScale);
  return { root, bodyPivot, tailPivot, leftFin, rightFin, feelers: feelers.length > 0 ? feelers : undefined, hitMesh };
}

interface ShrimpSpeciesAssets {
  bodyGeo: THREE.BufferGeometry;
  appendGeo: THREE.BufferGeometry;
  eyesGeo: THREE.BufferGeometry;
  antLGeo: THREE.BufferGeometry;
  antRGeo: THREE.BufferGeometry;
  legsGeo: THREE.BufferGeometry;
  swimsGeo: THREE.BufferGeometry;
  shellMat: THREE.MeshStandardMaterial;
  translucentMat: THREE.MeshStandardMaterial;
  swimmeretMat: THREE.MeshStandardMaterial;
  antMat: THREE.MeshBasicMaterial;
}

const shrimpAssetsCache: Partial<Record<'shrimp' | 'blueShrimp', ShrimpSpeciesAssets>> = {};

function getShrimpSpeciesAssets(species: 'shrimp' | 'blueShrimp'): ShrimpSpeciesAssets {
  const existing = shrimpAssetsCache[species];
  if (existing) return existing;

  const isBlue = species === 'blueShrimp';
  const shellTex = getShrimpShellTexture(species);

  const shellMat = new THREE.MeshStandardMaterial({
    map: shellTex,
    color: '#ffffff',
    emissive: new THREE.Color(isBlue ? '#0d295c' : '#581008'),
    emissiveIntensity: 0.28,
    roughness: isBlue ? 0.20 : 0.24,
    metalness: isBlue ? 0.12 : 0.06,
  });

  const translucentMat = new THREE.MeshStandardMaterial({
    color: isBlue ? '#6fb5f7' : '#f46e50',
    emissive: new THREE.Color(isBlue ? '#14386e' : '#5e140a'),
    emissiveIntensity: 0.22,
    roughness: 0.26,
    metalness: isBlue ? 0.08 : 0.04,
    transparent: true,
    opacity: 0.80,
    side: THREE.DoubleSide,
  });

  const swimmeretMat = new THREE.MeshStandardMaterial({
    color: isBlue ? '#90c8fa' : '#f8967a',
    roughness: 0.34,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const bodyGeo = buildShrimpBodyGeometry();

  // Merge rostrum + 5-blade fanned tail into 1 draw call!
  const rostrumGeo = new THREE.ConeGeometry(0.010, 0.044, 6);
  rostrumGeo.scale(0.52, 1.0, 1.0);
  rostrumGeo.rotateX(Math.PI * 0.45);
  rostrumGeo.translate(0, 0.053, 0.100);

  const makeTailBladeGeo = (width: number, length: number, pointed: boolean) =>
    buildFinBladeGeometry(2, 2, (u, v) => {
      const s = (v - 0.5) * 2;
      const wFactor = pointed ? 1.0 - u * 0.72 : Math.sin(u * Math.PI * 0.78 + 0.25);
      const x = s * width * wFactor;
      const y = Math.sin(u * Math.PI) * 0.002;
      const z = -u * length;
      return [x, y, z];
    });

  const tailGeos: THREE.BufferGeometry[] = [];
  const telsonGeo = makeTailBladeGeo(0.0065, 0.036, true);
  telsonGeo.translate(0, 0.002, 0);
  tailGeos.push(telsonGeo);
  const uropodSpecs = [
    { yaw: -0.34, len: 0.038, w: 0.0095, roll: 0.08 },
    { yaw: 0.34, len: 0.038, w: 0.0095, roll: -0.08 },
    { yaw: -0.68, len: 0.036, w: 0.0105, roll: 0.16 },
    { yaw: 0.68, len: 0.036, w: 0.0105, roll: -0.16 },
  ];
  for (const u of uropodSpecs) {
    const g = makeTailBladeGeo(u.w, u.len, false);
    g.rotateZ(u.roll);
    g.rotateY(u.yaw);
    tailGeos.push(g);
  }
  const mergedTail = mergeGeometries(tailGeos, false)!;
  for (const g of tailGeos) g.dispose();
  mergedTail.rotateX(-0.42);
  mergedTail.translate(0, 0.013, -0.138);

  const rNon = rostrumGeo.index ? rostrumGeo.toNonIndexed() : rostrumGeo;
  const tNon = mergedTail.index ? mergedTail.toNonIndexed() : mergedTail;
  if (rNon.attributes.uv && !tNon.attributes.uv) rNon.deleteAttribute('uv');
  if (tNon.attributes.uv && !rNon.attributes.uv) tNon.deleteAttribute('uv');
  const appendGeo = mergeGeometries([rNon, tNon], false) ?? mergedTail;
  rostrumGeo.dispose();
  mergedTail.dispose();

  const shEyePair = colorizeGeo(mergeTwoSides(new THREE.SphereGeometry(0.0076, 6, 5), 0.020, 0.056, 0.078), '#110f10');
  const shGlintPair = colorizeGeo(mergeTwoSides(new THREE.SphereGeometry(0.0021, 4, 3), 0.024, 0.060, 0.083), '#ffffff');
  const eyesGeo = mergeGeometries([shEyePair, shGlintPair], false) ?? shEyePair;
  shEyePair.dispose();
  shGlintPair.dispose();

  const antMat = new THREE.MeshBasicMaterial({
    color: isBlue ? '#e8f5ff' : '#fff4e6',
    transparent: true,
    opacity: 0.84,
  });
  const makeAntennaGeo = (side: number) => {
    const primaryCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.024, 0.022, 0.032),
      new THREE.Vector3(side * 0.046, 0.044, -0.018),
      new THREE.Vector3(side * 0.056, 0.046, -0.095),
      new THREE.Vector3(side * 0.048, 0.036, -0.165),
    ]);
    const shortCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.001, 0.002),
      new THREE.Vector3(side * 0.012, 0.012, 0.028),
      new THREE.Vector3(side * 0.022, 0.016, 0.052),
    ]);
    const g1 = new THREE.TubeGeometry(primaryCurve, 10, 0.0019, 4, false);
    const g2 = new THREE.TubeGeometry(shortCurve, 5, 0.0013, 3, false);
    const merged = mergeGeometries([g1, g2], false) ?? g1;
    g1.dispose();
    g2.dispose();
    return merged;
  };
  const antLGeo = makeAntennaGeo(-1);
  const antRGeo = makeAntennaGeo(1);

  const legGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    legGeos.push(
      buildJointedLegGeometry(
        [
          [side * 0.018, 0.034, 0.060],
          [side * 0.024, 0.020, 0.082],
          [side * 0.011, 0.010, 0.098],
          [side * 0.006, 0.008, 0.106],
        ],
        [0.003, 0.0025, 0.0028, 0.0012],
        4
      )
    );
  }
  for (let i = 0; i < 4; i++) {
    const zHip = 0.048 - i * 0.02;
    const zFoot = zHip + (1.5 - i) * 0.009;
    const reachOut = 0.034 + (i === 1 || i === 2 ? 0.005 : 0);
    for (const side of [-1, 1]) {
      legGeos.push(
        buildJointedLegGeometry(
          [
            [side * 0.021, 0.033, zHip],
            [side * reachOut, 0.024, (zHip + zFoot) * 0.5 + 0.004],
            [side * (reachOut - 0.006), 0.002, zFoot],
          ],
          [0.0026, 0.0021, 0.0011],
          4
        )
      );
    }
  }
  const legsGeo = mergeGeometries(legGeos, false)!;
  for (const g of legGeos) g.dispose();

  const swimGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const zSw = -0.026 - i * 0.02;
    const ySw = 0.03 - i * 0.0045;
    for (const side of [-1, 1]) {
      const g = buildFinBladeGeometry(2, 1, (u, v) => {
        const w = 0.0045 * (1 - u * 0.35);
        return [(v - 0.5) * 2 * w, -u * 0.019, -u * 0.01];
      });
      g.rotateZ(side * 0.16);
      g.translate(side * 0.012, ySw, zSw);
      swimGeos.push(g);
    }
  }
  const swimsGeo = mergeGeometries(swimGeos, false)!;
  for (const g of swimGeos) g.dispose();

  const assets: ShrimpSpeciesAssets = {
    bodyGeo,
    appendGeo,
    eyesGeo,
    antLGeo,
    antRGeo,
    legsGeo,
    swimsGeo,
    shellMat,
    translucentMat,
    swimmeretMat,
    antMat,
  };
  shrimpAssetsCache[species] = assets;
  return assets;
}

function buildShrimpMesh(species: 'shrimp' | 'blueShrimp', scale: number, creatureId: string) {
  const root = new THREE.Group();
  const hitMesh = makeHitSphere(0.17, creatureId);
  hitMesh.position.y = 0.04;
  root.add(hitMesh);

  const assets = getShrimpSpeciesAssets(species);

  const bodyMesh = new THREE.Mesh(assets.bodyGeo, assets.shellMat);
  root.add(bodyMesh);

  const appendMesh = new THREE.Mesh(assets.appendGeo, assets.translucentMat);
  appendMesh.userData.skipOutline = true;
  root.add(appendMesh);

  const eyeMesh = new THREE.Mesh(assets.eyesGeo, sharedVertexEyeMat);
  eyeMesh.userData.skipOutline = true;
  root.add(eyeMesh);

  const antL = new THREE.Mesh(assets.antLGeo, assets.antMat);
  antL.position.set(-0.010, 0.052, 0.086);
  antL.userData.skipOutline = true;
  root.add(antL);

  const antR = new THREE.Mesh(assets.antRGeo, assets.antMat);
  antR.position.set(0.010, 0.052, 0.086);
  antR.userData.skipOutline = true;
  root.add(antR);

  const legsGroup = new THREE.Group();
  root.add(legsGroup);

  const legsMesh = new THREE.Mesh(assets.legsGeo, assets.translucentMat);
  legsMesh.userData.skipOutline = true;
  legsGroup.add(legsMesh);

  const swimMesh = new THREE.Mesh(assets.swimsGeo, assets.swimmeretMat);
  swimMesh.userData.skipOutline = true;
  legsGroup.add(swimMesh);

  root.scale.setScalar(scale);
  return { root, legsGroup, antL, antR, hitMesh };
}

interface SnailAssets {
  footGeo: THREE.BufferGeometry;
  mantleGeo: THREE.BufferGeometry;
  shellGeo: THREE.BufferGeometry;
  eyeLGeo: THREE.BufferGeometry;
  eyeRGeo: THREE.BufferGeometry;
  eyeDotsGeo: THREE.BufferGeometry;
  footMat: THREE.MeshStandardMaterial;
  tentacleMat: THREE.MeshStandardMaterial;
  shellMat: THREE.MeshStandardMaterial;
  eyeDotMat: THREE.MeshStandardMaterial;
}

let cachedSnailAssets: SnailAssets | null = null;

function getSnailAssets(): SnailAssets {
  if (cachedSnailAssets) return cachedSnailAssets;
  const mantleGeo = new THREE.SphereGeometry(0.024, 8, 6);
  mantleGeo.scale(0.92, 0.85, 1.15);
  mantleGeo.translate(0, 0.028, 0.002);

  cachedSnailAssets = {
    footGeo: buildSnailFootGeometry(),
    mantleGeo,
    shellGeo: buildRamshornShellGeometry(),
    eyeLGeo: buildTaperingTentacleGeometry(-1),
    eyeRGeo: buildTaperingTentacleGeometry(1),
    eyeDotsGeo: mergeTwoSides(new THREE.SphereGeometry(0.0034, 5, 4), 0.008, 0.0205, 0.050),
    footMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 }),
    tentacleMat: new THREE.MeshStandardMaterial({ color: '#e6caa0', roughness: 0.58 }),
    shellMat: new THREE.MeshStandardMaterial({
      map: getSnailShellTexture(),
      color: '#ffffff',
      roughness: 0.28,
      metalness: 0.05,
    }),
    eyeDotMat: sharedFishPupilMat,
  };
  return cachedSnailAssets;
}

function buildSnailMesh(scale: number, creatureId: string) {
  const root = new THREE.Group();
  const hitMesh = makeHitSphere(0.16, creatureId);
  hitMesh.position.y = 0.045;
  root.add(hitMesh);

  const a = getSnailAssets();

  const foot = new THREE.Mesh(a.footGeo, a.footMat);
  foot.scale.set(0.95, 1.05, 0.78);
  root.add(foot);

  const mantle = new THREE.Mesh(a.mantleGeo, a.tentacleMat);
  mantle.userData.skipOutline = true;
  root.add(mantle);

  const shell = new THREE.Mesh(a.shellGeo, a.shellMat);
  shell.scale.setScalar(1.46);
  shell.position.set(0, 0.056, -0.016);
  shell.rotation.set(-0.22, 0, 0.08);
  root.add(shell);

  const eyeL = new THREE.Mesh(a.eyeLGeo, a.tentacleMat);
  eyeL.position.set(-0.010, 0.017, 0.048);
  eyeL.userData.skipOutline = true;
  root.add(eyeL);

  const eyeR = new THREE.Mesh(a.eyeRGeo, a.tentacleMat);
  eyeR.position.set(0.010, 0.017, 0.048);
  eyeR.userData.skipOutline = true;
  root.add(eyeR);

  const dots = new THREE.Mesh(a.eyeDotsGeo, a.eyeDotMat);
  dots.userData.skipOutline = true;
  root.add(dots);

  root.scale.setScalar(scale);
  return { root, eyeL, eyeR, hitMesh };
}

// ---------------------------------------------------------------------------
// Main Dynamic Creature Manager
// ---------------------------------------------------------------------------
export function createCreatures(
  aquascape: AquascapeRig,
  waterRig: WaterRig,
  lifecycleCb: LifecycleCallbacks = {}
): CreaturesRig {
  const group = new THREE.Group();
  const colliders = aquascape.colliders;
  const pickables: THREE.Object3D[] = [];

  const fishes: FishAgent[] = [];
  const shrimps: ShrimpAgent[] = [];
  const snails: SnailAgent[] = [];

  const nameIndex: Record<SpeciesId, number> = {
    rasbora: 0,
    danio: 0,
    corydoras: 0,
    gourami: 0,
    shrimp: 0,
    blueShrimp: 0,
    snail: 0,
  };

  function removePickable(hitMesh: THREE.Mesh) {
    const idx = pickables.indexOf(hitMesh);
    if (idx !== -1) pickables.splice(idx, 1);
  }

  // Fallback sandbed perches when a shrimp enters a tank that has no driftwood/moss yet
  function fallbackSandPerch(idx: number): THREE.Vector3 {
    const ang = idx * 1.9 + 0.4;
    const rad = 0.25 + (idx % 3) * 0.22;
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    return new THREE.Vector3(sx, sandHeightAt(sx, sz) + 0.014, sz);
  }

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

  function addCreature(
    species: FaunaItemId,
    opts?: Partial<SavedCreatureRecord> & { spawnNear?: THREE.Vector3 }
  ): { id: string; name: string } {
    const identity = nextIdentity(species);
    const name = opts?.name ?? identity.name;
    const personality = opts?.personality ?? identity.personality;
    const favoriteThing = opts?.favoriteThing ?? identity.favoriteThing;
    const generation = opts?.generation ?? 1;
    const ageDays = opts?.ageDays ?? 11; // Adopted individuals arrive as young adults; bred babies start at 0!
    const maxLifespanDays = opts?.maxLifespanDays ?? randomLifespanDays(species);
    const health = opts?.health ?? 94;
    const happiness = opts?.happiness ?? 84;
    const satiety = opts?.satiety ?? 74;
    const breedReadiness = opts?.breedReadiness ?? 0;

    if (species === 'rasbora' || species === 'danio' || species === 'corydoras' || species === 'gourami') {
      const idx = fishes.length;
      const hueShift = ((idx % 5) - 2) * 0.012;
      const baseScale =
        (species === 'gourami' ? 1.18 : species === 'danio' ? 0.94 : species === 'corydoras' ? 0.86 : 0.9) +
        (idx % 3) * 0.06;
      const built = buildFishMesh(species, hueShift, getGrowthScale(ageDays, baseScale), identity.id);
      pickables.push(built.hitMesh);

      const defaultY =
        species === 'danio'
          ? WATER_Y - 0.36
          : species === 'gourami'
            ? WATER_Y - 0.48
            : species === 'corydoras'
              ? 0.56
              : Math.max(0.85, WATER_Y * 0.58 + (idx % 3 - 1) * 0.24);
      const startPos = opts?.spawnNear
        ? opts.spawnNear.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.16, 0.06, (Math.random() - 0.5) * 0.16))
        : new THREE.Vector3((Math.random() - 0.5) * (INNER_HALF_W * 1.45), defaultY, (Math.random() - 0.5) * (INNER_HALF_D * 1.35));
      resolveHardscapeCollision(startPos, null, 0.145, colliders, true, true);
      built.root.position.copy(startPos);
      group.add(built.root);

      fishes.push({
        id: identity.id,
        name,
        speciesId: species,
        personality,
        favoriteThing,
        generation,
        ageDays,
        maxLifespanDays,
        breedReadiness,
        baseScale,
        health,
        happiness,
        satiety,
        activity:
          ageDays < 4
            ? 'Exploring the tank as tiny fry!'
            : species === 'danio'
              ? 'Gliding beneath the sunlit surface'
              : species === 'corydoras'
                ? 'Sifting sunlit sand with wiggling barbels'
                : species === 'gourami'
                  ? 'Exploring leaves with trailing feelers'
                  : 'Schooling calmly in mid-water',
        ...built,
        pos: startPos,
        vel: new THREE.Vector3(Math.cos(idx * 2.1) * 0.18, 0, Math.sin(idx * 2.1) * 0.18),
        radius: (species === 'gourami' ? 0.13 : 0.11) * baseScale,
        phase: idx * 1.43,
        swimPhase: idx * 1.9,
        speedScale:
          (species === 'gourami' ? 0.56 : species === 'corydoras' ? 0.78 : species === 'danio' ? 0.96 : 0.84) +
          (idx % 4) * 0.05,
        preferredY:
          species === 'danio'
            ? WATER_Y - 0.36
            : species === 'gourami'
              ? WATER_Y - 0.48
              : species === 'corydoras'
                ? 0.54
                : Math.max(0.95, WATER_Y * 0.58 + ((idx % 3) - 1) * 0.22),
        nearbyFriends: fishes.length,
      });
      spawnBubbleBurst(startPos.x, startPos.y, startPos.z, 4);
      return { id: identity.id, name };
    }

    if (species === 'shrimp' || species === 'blueShrimp') {
      const idx = shrimps.length;
      const perches = aquascape.shrimpPerches;
      let perchIdx = 0;
      let p: THREE.Vector3;

      if (perches.length > 0) {
        const occupied = new Set(shrimps.map((s) => s.currentPerch));
        perchIdx = idx % perches.length;
        for (let k = 0; k < perches.length; k++) {
          if (!occupied.has(k)) {
            perchIdx = k;
            break;
          }
        }
        p = opts?.spawnNear ? opts.spawnNear.clone() : perches[perchIdx].clone();
      } else {
        p = opts?.spawnNear ? opts.spawnNear.clone() : fallbackSandPerch(idx);
      }

      const baseScale = 0.94 + (idx % 2) * 0.12;
      const built = buildShrimpMesh(species, getGrowthScale(ageDays, baseScale), identity.id);
      pickables.push(built.hitMesh);
      built.root.position.copy(p);
      group.add(built.root);

      shrimps.push({
        id: identity.id,
        name,
        speciesId: species,
        personality,
        favoriteThing,
        generation,
        ageDays,
        maxLifespanDays,
        breedReadiness,
        baseScale,
        health,
        happiness,
        satiety,
        activity: ageDays < 4 ? 'Tiny shrimplet grazing biofilm!' : 'Grazing velvet moss & biofilm',
        ...built,
        pos: p,
        radius: 0.085,
        currentPerch: perchIdx,
        targetPerch: perches.length > 0 ? (perchIdx + 1) % perches.length : 0,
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
      return { id: identity.id, name };
    }

    // Snail
    const idx = snails.length;
    const useStone = idx % 2 === 0 && aquascape.stonePerches.length > 0;
    const baseScale = useStone ? 1.0 : 0.88;
    const built = buildSnailMesh(getGrowthScale(ageDays, baseScale), identity.id);
    pickables.push(built.hitMesh);
    group.add(built.root);

    if (useStone) {
      const stoneCenter = aquascape.stonePerches[Math.floor(idx / 2) % aquascape.stonePerches.length].clone();
      snails.push({
        id: identity.id,
        name,
        speciesId: 'snail',
        personality,
        favoriteThing,
        generation,
        ageDays,
        maxLifespanDays,
        breedReadiness,
        baseScale,
        health,
        happiness,
        satiety,
        activity: 'Polishing a sunlit river stone',
        ...built,
        pos: stoneCenter.clone(),
        radius: 0.075,
        center: stoneCenter,
        stoneRadius: 0.072,
        angle: idx * 1.4 + 0.5,
        speed: 0.11,
        mode: 'stone',
        glassZ: 0,
      });
    } else {
      const glassZ = INNER_HALF_D - 0.008;
      const offsetX = (idx % 3 - 1) * 0.36 + 0.15;
      const initPos = new THREE.Vector3(offsetX, 0.72 + (idx % 2) * 0.18, glassZ);
      snails.push({
        id: identity.id,
        name,
        speciesId: 'snail',
        personality,
        favoriteThing,
        generation,
        ageDays,
        maxLifespanDays,
        breedReadiness,
        baseScale,
        health,
        happiness,
        satiety,
        activity: 'Gliding across the inside of the glass',
        ...built,
        pos: initPos,
        radius: 0.07,
        center: initPos.clone(),
        stoneRadius: 0.16,
        angle: idx * 1.7 + 0.2,
        speed: 0.08,
        mode: 'glass',
        glassZ,
      });
    }
    return { id: identity.id, name };
  }

  // Bubbles (1 single InstancedMesh draw call!), motes & food pellets
  const bubbles: BubbleParticle[] = [];
  const bubbleCount = 56;
  const bubbleGeo = new THREE.SphereGeometry(0.02, 8, 6);
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.56,
    emissive: new THREE.Color('#e2f7f5'),
    emissiveIntensity: 0.28,
  });
  const bubbleInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
  bubbleInst.userData.skipOutline = true;
  group.add(bubbleInst);
  const _bubbleDummy = new THREE.Object3D();
  const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const _diffuserOriginL = new THREE.Vector3(
    -INNER_HALF_W + 0.16,
    sandHeightAt(-INNER_HALF_W + 0.16, -INNER_HALF_D + 0.18) + 0.18,
    -INNER_HALF_D + 0.18
  );
  const _diffuserOriginR = new THREE.Vector3(
    INNER_HALF_W - 0.16,
    sandHeightAt(INNER_HALF_W - 0.16, -INNER_HALF_D + 0.18) + 0.18,
    -INNER_HALF_D + 0.18
  );

  const pearlPoints = aquascape.plantPearlPoints;
  for (let i = 0; i < bubbleCount; i++) {
    const pos = new THREE.Vector3(0, 0.8, 0);
    const sc = 0.45 + Math.random() * 0.8;
    bubbleInst.setMatrixAt(i, _zeroMat);

    bubbles.push({
      pos,
      speed: 0.22 + Math.random() * 0.2,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 0.015 + Math.random() * 0.022,
      scale: sc,
      renderScale: sc,
      active: false,
    });
  }
  bubbleInst.instanceMatrix.needsUpdate = true;

  const moteCount = 72;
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
  const foodGeo = buildFoodMorselGeometry();
  const foodMat = new THREE.MeshStandardMaterial({
    map: getFoodMorselTexture(),
    color: '#f2c184',
    emissive: new THREE.Color('#6b3b10'),
    emissiveIntensity: 0.18,
    roughness: 0.72,
  });
  for (let i = 0; i < 28; i++) {
    const mesh = new THREE.Mesh(foodGeo, foodMat);
    mesh.userData.skipOutline = true;
    const sx = 0.85 + (i % 4) * 0.12;
    const sy = 0.70 + ((i + 1) % 3) * 0.24;
    const sz = 0.88 + ((i + 2) % 4) * 0.10;
    mesh.scale.set(sx, sy, sz);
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
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      if (!b.active) {
        b.active = true;
        b.pos.set(x + (Math.random() - 0.5) * 0.14, y, z + (Math.random() - 0.5) * 0.14);
        b.speed = 0.26 + Math.random() * 0.22;
        b.scale = 0.4 + Math.random() * 0.65;
        b.renderScale = b.scale;
        _bubbleDummy.position.copy(b.pos);
        _bubbleDummy.scale.setScalar(b.renderScale);
        _bubbleDummy.updateMatrix();
        bubbleInst.setMatrixAt(i, _bubbleDummy.matrix);
        spawned++;
        if (spawned >= count) break;
      }
    }
    if (spawned > 0) bubbleInst.instanceMatrix.needsUpdate = true;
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

  // Starts empty on a fresh tank! (Saved creatures are restored by main.ts)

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
    } else if (fish.speciesId === 'corydoras') {
      // Pygmy Corydoras loves smooth stones/quartz, shoal companions, and clean sand!
      score += sameSpeciesCount >= 3 ? 16 : 7;
      score += eco.counts.quartzPebbles + eco.counts.riverStone > 0 ? 11 : 4;
      score += eco.clarity >= 72 ? 9 : 4;
    } else if (fish.speciesId === 'gourami') {
      // Honey Gourami loves Amazon Frogbit overhead shade, Red Ludwigia/lush plants, and 30L+ calm space!
      score += hasSurfaceCover ? 14 : 4;
      score += eco.counts.ludwigia + eco.counts.vallisneria + eco.counts.anubias >= 3 ? 12 : 4;
      score += eco.tankTier >= 2 ? 10 : 3;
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
    let score = 58;
    score += eco.counts.mossCushion + eco.counts.driftwood > 0 ? 14 : 4;
    score += eco.counts.almondLeaf > 0 ? 12 : 3;
    score += eco.clarity >= 78 ? 10 : 4;
    score += eco.counts.terracottaHide > 0 ? 6 : 0;
    if (eco.grazingPressure > 1.05) {
      score -= Math.min(34, (eco.grazingPressure - 1.0) * 32);
    }
    if (sh.speciesId === 'blueShrimp' && eco.clarity < 75) score -= 12;
    return THREE.MathUtils.clamp(score, 18, 100);
  }

  function evaluateSnailTargetHappiness(eco: EcosystemState): number {
    let score = 66;
    score += eco.counts.quartzPebbles + eco.counts.riverStone > 0 ? 12 : 5;
    score += eco.algae >= 15 && eco.algae <= 45 ? 12 : 4;
    score += eco.clarity >= 70 ? 8 : 3;
    if (eco.grazingPressure > 1.05) {
      score -= Math.min(30, (eco.grazingPressure - 1.0) * 28);
    }
    return THREE.MathUtils.clamp(score, 20, 100);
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
                label: `Schooling (${sameCount}/5+ Ember Tetras)`,
                status: sameCount >= 5 ? 'thriving' : 'wants',
                detail: sameCount >= 5 ? 'Feels brave in a cozy shoal!' : 'Add 1 more Ember Tetra to complete a 5-fish shoal',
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
          : fish.speciesId === 'corydoras'
            ? [
                {
                  label: `Corydoras Shoal (${sameCount}/3+)`,
                  status: sameCount >= 3 ? 'thriving' : 'wants',
                  detail: sameCount >= 3 ? 'Sifting sand together playfully!' : 'Add 3+ Pygmy Corys for a confident bottom shoal',
                },
                {
                  label: 'Smooth Sand & Stones',
                  status: eco.counts.quartzPebbles + eco.counts.riverStone > 0 ? 'thriving' : 'neutral',
                  detail:
                    eco.counts.quartzPebbles + eco.counts.riverStone > 0
                      ? 'Loves snuffling around river cobbles & quartz'
                      : 'Place Quartz Pebbles or River Cobbles to explore',
                },
                {
                  label: 'Clean Substrate & Clarity',
                  status: eco.clarity >= 72 ? 'thriving' : 'neutral',
                  detail: eco.clarity >= 72 ? 'Sparkling clean sandbed for delicate barbels' : 'Polish glass or refresh water for extra clarity',
                },
                {
                  label: 'Well-Fed',
                  status: fish.satiety >= 55 ? 'thriving' : 'wants',
                  detail: fish.satiety >= 55 ? 'Happily sifting sunken morsels' : 'Drop sinking food morsels!',
                },
              ]
            : fish.speciesId === 'gourami'
              ? [
                  {
                    label: 'Floating Frogbit Canopy',
                    status: eco.counts.frogbit > 0 ? 'thriving' : 'wants',
                    detail: eco.counts.frogbit > 0 ? 'Resting serenely beneath floating roots!' : 'Add Amazon Frogbit for overhead canopy shade',
                  },
                  {
                    label: 'Lush Botanical Foliage',
                    status: eco.counts.ludwigia + eco.counts.vallisneria + eco.counts.anubias >= 3 ? 'thriving' : 'wants',
                    detail: 'Loves feeling tall stems & broad leaves with its pelvic threads',
                  },
                  {
                    label: 'Spacious Studio Vessel',
                    status: eco.tankTier >= 2 ? 'thriving' : 'neutral',
                    detail: eco.tankTier >= 3 ? '55L Gallery — royal calm headroom' : eco.tankTier === 2 ? '30L Studio — serene centerpiece territory' : 'Prefers 30L+ Studio Vessel',
                  },
                  {
                    label: 'Well-Fed',
                    status: fish.satiety >= 55 ? 'thriving' : 'wants',
                    detail: fish.satiety >= 55 ? 'Glowing golden-apricot hues!' : 'Drop food morsels for a golden glow',
                  },
                ]
              : [
              {
                label: 'Amazon Frogbit Shade',
                status: eco.counts.frogbit > 0 ? 'thriving' : 'wants',
                detail: eco.counts.frogbit > 0 ? 'Loves dancing beneath trailing roots!' : 'Add Amazon Frogbit for surface shade',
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
        stage: getLifeStage(fish.ageDays, fish.maxLifespanDays),
        generation: fish.generation,
        ageDays: Math.floor(fish.ageDays),
        maxLifespanDays: Math.round(fish.maxLifespanDays),
        breedReadiness: Math.round(fish.breedReadiness),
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
          label: 'Java Moss & Driftwood',
          status: eco.counts.mossCushion + eco.counts.driftwood > 0 ? 'thriving' : 'wants',
          detail:
            eco.counts.mossCushion + eco.counts.driftwood > 0
              ? 'Abundant velvet moss & biofilm pastures!'
              : 'Place Java Moss or Driftwood for grazing & breeding',
        },
        {
          label: 'Indian Almond Leaf',
          status: eco.counts.almondLeaf > 0 ? 'thriving' : 'wants',
          detail: eco.counts.almondLeaf > 0 ? 'Soothing tannins & biofilm feast!' : 'Loves botanical Almond Leaves on the sand',
        },
        {
          label: 'Biofilm & Grazing Supply',
          status: eco.grazingPressure > 1.05 ? 'wants' : eco.algae >= 15 ? 'thriving' : 'neutral',
          detail:
            eco.grazingPressure > 1.05
              ? 'Overgrazed! Too many grazers — drop Feed or add more moss/plants'
              : 'Plentiful biofilm to graze without stressing plants',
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
        stage: getLifeStage(sh.ageDays, sh.maxLifespanDays),
        generation: sh.generation,
        ageDays: Math.floor(sh.ageDays),
        maxLifespanDays: Math.round(sh.maxLifespanDays),
        breedReadiness: Math.round(sh.breedReadiness),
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
          status: eco.counts.quartzPebbles + eco.counts.riverStone > 0 ? 'thriving' : 'neutral',
          detail:
            eco.counts.quartzPebbles + eco.counts.riverStone > 0
              ? 'Loves polishing the sunlit stones!'
              : 'Place River Cobbles or Quartz Pebbles for extra grazing',
        },
        {
          label: 'Healthy Biofilm Grazing',
          status: eco.grazingPressure > 1.05 ? 'wants' : eco.algae >= 15 ? 'thriving' : 'neutral',
          detail:
            eco.grazingPressure > 1.05
              ? 'Biofilm depleted by overgrazing — hungry snails may nibble plants!'
              : 'Steady micro-algae keeps shell glossy & strong',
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
        stage: getLifeStage(sn.ageDays, sn.maxLifespanDays),
        generation: sn.generation,
        ageDays: Math.floor(sn.ageDays),
        maxLifespanDays: Math.round(sn.maxLifespanDays),
        breedReadiness: Math.round(sn.breedReadiness),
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

  function exportCreatures(): SavedCreatureRecord[] {
    const pack = (m: IndividualMeta): SavedCreatureRecord => ({
      speciesId: m.speciesId,
      name: m.name,
      personality: m.personality,
      favoriteThing: m.favoriteThing,
      generation: m.generation,
      ageDays: m.ageDays,
      maxLifespanDays: m.maxLifespanDays,
      health: m.health,
      happiness: m.happiness,
      satiety: m.satiety,
      breedReadiness: m.breedReadiness,
    });
    return [...fishes.map(pack), ...shrimps.map(pack), ...snails.map(pack)];
  }

  function getFaunaCounts(): Record<FaunaItemId, number> {
    const counts: Record<FaunaItemId, number> = {
      rasbora: 0,
      danio: 0,
      corydoras: 0,
      gourami: 0,
      shrimp: 0,
      blueShrimp: 0,
      snail: 0,
    };
    for (const f of fishes) counts[f.speciesId] += 1;
    for (const sh of shrimps) counts[sh.speciesId] += 1;
    for (const sn of snails) counts[sn.speciesId] += 1;
    return counts;
  }

  function findMetaById(id: string): (IndividualMeta & { pos: THREE.Vector3 }) | undefined {
    return (
      fishes.find((x) => x.id === id) ??
      shrimps.find((x) => x.id === id) ??
      snails.find((x) => x.id === id)
    );
  }

  return {
    group,
    addCreature,
    exportCreatures,
    getFaunaCounts,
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
    getFocusFishPosition(out: THREE.Vector3) {
      if (fishes.length > 0) {
        // Pick the fish closest to the front-right glass so the cat tracks a visible swimmer!
        let best = fishes[0];
        let bestScore = -1e9;
        for (const f of fishes) {
          const score = f.pos.x * 0.8 + f.pos.z * 0.6;
          if (score > bestScore) {
            bestScore = score;
            best = f;
          }
        }
        out.copy(best.pos);
        return true;
      }
      if (shrimps.length > 0) {
        out.copy(shrimps[0].pos);
        return true;
      }
      return false;
    },
    setSelectedCreature(id: string | null) {
      selectedId = id;
      selectionRing.visible = id !== null;
    },
    renameCreature(id: string, newName: string): boolean {
      const trimmed = newName.trim().slice(0, 24);
      if (!trimmed) return false;
      const meta = findMetaById(id);
      if (!meta) return false;
      meta.name = trimmed;
      return true;
    },
    feedNearCreature(id: string): boolean {
      const meta = findMetaById(id);
      if (!meta) return false;
      dropFood(meta.pos.x, meta.pos.z, 3);
      return true;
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
          const isCory = fish.speciesId === 'corydoras';
          const isGourami = fish.speciesId === 'gourami';
          const orbitGoal = tmpVec.set(
            Math.sin(time * (isGourami ? 0.18 : 0.28) + fish.phase * 0.55) * (isCory ? 0.78 : 0.68) + 0.08,
            isCory
              ? sandHeightAt(fish.pos.x, fish.pos.z) + 0.16 + Math.abs(Math.sin(time * 0.34 + fish.phase)) * 0.32
              : fish.preferredY + Math.sin(time * (isGourami ? 0.24 : 0.36) + fish.phase) * (isGourami ? 0.14 : 0.2),
            Math.cos(time * (isGourami ? 0.16 : 0.24) + fish.phase * 0.45) * (isCory ? 0.66 : 0.58)
          );
          steer.addScaledVector(orbitGoal.sub(fish.pos), 0.34);

          if (!isGourami) {
            tmpVec.subVectors(schoolCenter, fish.pos);
            steer.addScaledVector(tmpVec, isCory ? 0.12 : 0.2);
          }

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
            if (dist < 0.72 && other.speciesId === fish.speciesId) {
              steer.addScaledVector(other.vel, 0.18);
            }
          }
          fish.nearbyFriends = friends;

          const slowGlide = Math.sin(time * 0.6 + fish.phase * 1.9);
          fish.activity = isCory
            ? slowGlide < -0.25
              ? 'Sifting sunlit sand with wiggling barbels'
              : 'Hovering playfully over the sandbed'
            : isGourami
              ? slowGlide < -0.3
                ? 'Testing leaves with golden feelers'
                : 'Gliding serenely beneath floating shade'
              : slowGlide < -0.55
                ? 'Hovering curiously in a sunbeam'
                : friends >= 3
                  ? 'Schooling calmly with companions'
                  : 'Exploring near the tall plants';
        }

        // Proactive soft steering away from driftwood capsules, stones, AND plant stems/Frogbit roots!
        for (const cap of colliders.capsules) {
          closestPointOnSegment(fish.pos, cap.a, cap.b, _closest);
          _push.subVectors(fish.pos, _closest);
          const dist = _push.length();
          const avoidDist = cap.radius + fish.radius + 0.22;
          if (dist < avoidDist && dist > 1e-4) {
            steer.addScaledVector(_push.divideScalar(dist), (avoidDist - dist) * 4.6);
          }
        }
        for (const cap of colliders.plantCapsules) {
          closestPointOnSegment(fish.pos, cap.a, cap.b, _closest);
          _push.subVectors(fish.pos, _closest);
          const dist = _push.length();
          const avoidDist = cap.radius + fish.radius + 0.16;
          if (dist < avoidDist && dist > 1e-4) {
            steer.addScaledVector(_push.divideScalar(dist), (avoidDist - dist) * 3.6);
          }
        }
        for (const sp of colliders.spheres) {
          _push.subVectors(fish.pos, sp.center);
          const dist = _push.length();
          const avoidDist = sp.radius + fish.radius + 0.18;
          if (dist < avoidDist && dist > 1e-4) {
            steer.addScaledVector(_push.divideScalar(dist), (avoidDist - dist) * 4.2);
          }
        }

        const wallMargin = 0.34;
        if (fish.pos.x > INNER_HALF_W - wallMargin) steer.x -= 1.8;
        if (fish.pos.x < -INNER_HALF_W + wallMargin) steer.x += 1.8;
        if (fish.pos.z > INNER_HALF_D - wallMargin) steer.z -= 1.8;
        if (fish.pos.z < -INNER_HALF_D + wallMargin) steer.z += 1.8;
        const minY = sandHeightAt(fish.pos.x, fish.pos.z) + (fish.speciesId === 'corydoras' ? 0.14 : 0.30);
        const maxY = WATER_Y - 0.24;
        if (fish.pos.y < minY) steer.y += 2.1;
        if (fish.pos.y > maxY) steer.y -= 2.1;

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
        const fSc = getGrowthScale(fish.ageDays, fish.baseScale);
        _fwd.copy(fish.vel);
        if (_fwd.lengthSq() > 1e-5) _fwd.normalize();
        else _fwd.set(0, 0, 1);
        resolveElongatedCollision(
          fish.pos,
          fish.vel,
          _fwd,
          0.145 * fSc,
          0.215 * fSc,
          0.068 * fSc,
          0,
          colliders,
          true,
          true,
          0.03
        );

        const targetHap = evaluateFishTargetHappiness(fish, eco);
        fish.happiness = THREE.MathUtils.lerp(fish.happiness, targetHap, clampedDt * 0.4);
        const targetHealth = Math.min(100, 72 + (eco.clarity + eco.oxygen) * 0.14 + (eco.counts.almondLeaf > 0 ? 4 : 0));
        fish.health = THREE.MathUtils.lerp(fish.health, targetHealth, clampedDt * 0.25);
      }

      // 2b. Solid Creature-to-Creature Separation (zero nose/tail overlaps!)
      for (let i = 0; i < fishes.length; i++) {
        for (let j = i + 1; j < fishes.length; j++) {
          const a = fishes[i];
          const b = fishes[j];
          _push.subVectors(b.pos, a.pos);
          const distSq = _push.lengthSq();
          const minDist = a.radius + b.radius + 0.11;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-4) _push.divideScalar(dist);
            else _push.set(1, 0, 0);
            const overlap = (minDist - dist) * 0.5;
            a.pos.addScaledVector(_push, -overlap);
            b.pos.addScaledVector(_push, overlap);
            a.vel.addScaledVector(_push, -0.05);
            b.vel.addScaledVector(_push, 0.05);
          }
        }
        const f = fishes[i];
        for (const sh of shrimps) {
          _push.subVectors(f.pos, sh.pos);
          const distSq = _push.lengthSq();
          const minDist = f.radius + sh.radius + 0.085;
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
          const minDist = f.radius + sn.radius + 0.08;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-4) _push.divideScalar(dist);
            else _push.set(0, 1, 0);
            f.pos.copy(sn.pos).addScaledVector(_push, minDist);
          }
        }
      }

      // Apply Fish Transforms + Final Post-Separation Hardscape & Glass Guarantee!
      for (const fish of fishes) {
        if (fish.vel.lengthSq() > 0.0004) {
          tmpVec.copy(fish.vel);
          tmpVec.y = THREE.MathUtils.clamp(tmpVec.y, -0.22, 0.22);
          lookTarget.copy(fish.pos).add(tmpVec);
          basisMat.lookAt(lookTarget, fish.pos, THREE.Object3D.DEFAULT_UP);
          const targetQuat = new THREE.Quaternion().setFromRotationMatrix(basisMat);
          fish.root.quaternion.slerp(targetQuat, Math.min(1, clampedDt * 5.2));
        }

        const fSc = getGrowthScale(fish.ageDays, fish.baseScale);
        _fwd.set(0, 0, 1).applyQuaternion(fish.root.quaternion).normalize();
        resolveElongatedCollision(
          fish.pos,
          fish.vel,
          _fwd,
          0.145 * fSc,
          0.215 * fSc,
          0.068 * fSc,
          0,
          colliders,
          true,
          true,
          0.03
        );
        fish.root.position.copy(fish.pos);

        const speed = fish.vel.length();
        fish.swimPhase += clampedDt * (4.2 + speed * 7.2);
        const wig = Math.sin(fish.swimPhase);

        fish.tailPivot.rotation.y = wig * (0.19 + speed * 0.34);
        fish.bodyPivot.rotation.y = -wig * 0.045;
        fish.leftFin.rotation.z = Math.sin(fish.swimPhase * 0.68) * 0.18;
        fish.rightFin.rotation.z = -Math.sin(fish.swimPhase * 0.68) * 0.18;
        if (fish.feelers) {
          const isCory = fish.speciesId === 'corydoras';
          for (let fi = 0; fi < fish.feelers.length; fi++) {
            const fl = fish.feelers[fi];
            if (isCory) {
              // Adorable rapid barbel wiggle as Pygmy Cory sifts the sand!
              fl.rotation.x = Math.sin(time * 9.5 + fish.phase + fi * 1.4) * 0.16;
              fl.rotation.y = Math.cos(time * 7.2 + fish.phase + fi) * 0.12;
            } else {
              // Graceful languid trailing sweep of Honey Gourami pelvic feelers!
              fl.rotation.x = Math.sin(time * 2.4 + fish.phase + fi * 1.7) * 0.24;
              fl.rotation.z = (fi === 0 ? -1 : 1) * (0.08 + Math.sin(time * 1.7 + fish.phase) * 0.12);
            }
          }
        }
      }

      // 3. Update Shrimp (Multi-Point Nose-to-Tail Collision + Shrimp Separation — ZERO Wood/Tail Clipping!)
      const perches = aquascape.shrimpPerches;
      for (let i = 0; i < shrimps.length; i++) {
        const sh = shrimps[i];
        const shSc = getGrowthScale(sh.ageDays, sh.baseScale);
        sh.antL.rotation.y = Math.sin(time * 2.2 + sh.phase) * 0.15;
        sh.antR.rotation.y = -Math.sin(time * 2.0 + sh.phase + 0.8) * 0.15;

        sh.happiness = THREE.MathUtils.lerp(sh.happiness, evaluateShrimpTargetHappiness(sh, eco), clampedDt * 0.4);
        const grazerFoodTarget =
          eco.grazingPressure > 1.05
            ? Math.max(12, 48 - (eco.grazingPressure - 1.0) * 34 + eco.recentFeeding * 45)
            : Math.min(98, 46 + eco.algae * 1.15 + eco.recentFeeding * 28);
        sh.satiety = THREE.MathUtils.lerp(sh.satiety, grazerFoodTarget, clampedDt * 0.35);

        if (perches.length === 0) {
          sh.activity = 'Foraging biofilm across the sand';
          sh.legPhase += clampedDt * 11.0;
          sh.legsGroup.position.y = Math.sin(sh.legPhase) * 0.0025;
          const base = fallbackSandPerch(i);
          const nx = base.x + Math.sin(time * 0.35 + sh.phase) * 0.08;
          const nz = base.z + Math.cos(time * 0.31 + sh.phase) * 0.08;
          const curYaw = sh.yaw + Math.sin(time * 0.35 + sh.phase) * 0.35;
          sh.pos.set(nx, sandHeightAt(nx, nz) + 0.008, nz);
          _fwd.set(Math.sin(curYaw), 0, Math.cos(curYaw));
          resolveElongatedCollision(
            sh.pos,
            null,
            _fwd,
            0.095 * shSc,
            0.175 * shSc,
            0.042 * shSc,
            0.042 * shSc,
            colliders,
            true,
            true,
            0.002
          );
          sh.root.position.copy(sh.pos);
          sh.root.rotation.set(0, curYaw, 0);
        } else if (sh.mode === 'graze') {
          sh.activity =
            sh.ageDays < 4 ? 'Tiny shrimplet grazing velvet moss!' : 'Grazing velvet moss & biofilm';
          sh.timer -= clampedDt;
          sh.legPhase += clampedDt * 11.5;
          sh.legsGroup.position.y = Math.sin(sh.legPhase) * 0.0025;

          const anchor = perches[sh.currentPerch % perches.length];
          const nudgeX = Math.sin(time * 0.55 + sh.phase) * 0.014;
          const nudgeZ = Math.cos(time * 0.48 + sh.phase) * 0.012;
          const curYaw = sh.yaw + Math.sin(time * 0.38 + sh.phase) * 0.24;
          sh.pos.set(anchor.x + nudgeX, anchor.y, anchor.z + nudgeZ);

          // Multi-point nose/body/tail guarantee: if head or tail ever touches wood/stone/glass, push cleanly clear!
          _fwd.set(Math.sin(curYaw), 0, Math.cos(curYaw));
          const grazedClip = resolveElongatedCollision(
            sh.pos,
            null,
            _fwd,
            0.095 * shSc,
            0.178 * shSc,
            0.044 * shSc,
            0.042 * shSc,
            colliders,
            true,
            false,
            0.002
          );
          if (grazedClip) {
            sh.yaw += clampedDt * 1.4; // Smoothly turn away from any nearby branch!
          }
          sh.root.position.copy(sh.pos);
          sh.root.rotation.set(0, curYaw, 0);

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
          sh.pos.y += Math.sin(t * Math.PI) * 0.34;

          _fwd.set(Math.sin(sh.yaw), 0, Math.cos(sh.yaw));
          resolveElongatedCollision(
            sh.pos,
            null,
            _fwd,
            0.095 * shSc,
            0.178 * shSc,
            0.048 * shSc,
            0.042 * shSc,
            colliders,
            true,
            t > 0.1 && t < 0.9,
            0.004
          );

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

      // 3b. Solid Shrimp-to-Shrimp Separation (never overlap on sand or mid-hop!)
      for (let i = 0; i < shrimps.length; i++) {
        for (let j = i + 1; j < shrimps.length; j++) {
          const a = shrimps[i];
          const b = shrimps[j];
          _push.subVectors(b.pos, a.pos);
          const distSq = _push.lengthSq();
          const minDist = 0.20;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-4) _push.divideScalar(dist);
            else _push.set(1, 0, 0);
            const overlap = (minDist - dist) * 0.5;
            a.pos.x -= _push.x * overlap;
            a.pos.z -= _push.z * overlap;
            b.pos.x += _push.x * overlap;
            b.pos.z += _push.z * overlap;
            a.root.position.copy(a.pos);
            b.root.position.copy(b.pos);
          }
        }
      }

      // 4. Update Snails (Glass snail strictly clamped inside glass + stone snail cleanly seated!)
      for (const sn of snails) {
        sn.angle += sn.speed * clampedDt;
        sn.eyeL.rotation.z = 0.25 + Math.sin(time * 1.8) * 0.1;
        sn.eyeR.rotation.z = -0.25 - Math.sin(time * 1.7 + 0.6) * 0.1;
        sn.happiness = THREE.MathUtils.lerp(sn.happiness, evaluateSnailTargetHappiness(eco), clampedDt * 0.4);
        const snailFoodTarget =
          eco.grazingPressure > 1.05
            ? Math.max(14, 52 - (eco.grazingPressure - 1.0) * 32 + eco.recentFeeding * 42)
            : Math.min(98, 50 + eco.algae * 1.1 + eco.recentFeeding * 24);
        sn.satiety = THREE.MathUtils.lerp(sn.satiety, snailFoodTarget, clampedDt * 0.35);

        if (sn.mode === 'stone') {
          const sx = sn.center.x + Math.cos(sn.angle) * sn.stoneRadius;
          const sz = sn.center.z + Math.sin(sn.angle) * sn.stoneRadius;
          sn.pos.set(sx, sn.center.y + 0.002, sz);
          sn.root.position.copy(sn.pos);
          const headingYaw = Math.atan2(-Math.sin(sn.angle), Math.cos(sn.angle));
          sn.root.rotation.set(0, headingYaw, 0);
        } else {
          const rawGx = sn.center.x + Math.sin(sn.angle) * 0.24;
          const gx = THREE.MathUtils.clamp(rawGx, -INNER_HALF_W + 0.16, INNER_HALF_W - 0.16);
          const minGy = sandHeightAt(gx, sn.glassZ) + 0.16;
          const maxGy = WATER_Y - 0.16;
          const gy = THREE.MathUtils.clamp(sn.center.y + Math.sin(sn.angle * 0.7) * 0.16, minGy, maxGy);
          const vx = Math.cos(sn.angle) * 0.24;
          const vy = Math.cos(sn.angle * 0.7) * 0.16 * 0.7;

          sn.pos.set(gx, gy, sn.glassZ);
          sn.root.position.copy(sn.pos);

          glassFwd.set(vx, vy, 0).normalize();
          glassRight.crossVectors(glassUp, glassFwd).normalize();
          basisMat.makeBasis(glassRight, glassUp, glassFwd);
          sn.root.quaternion.setFromRotationMatrix(basisMat);
        }
      }

      // 4a. Solid Snail-to-Snail Separation
      for (let i = 0; i < snails.length; i++) {
        for (let j = i + 1; j < snails.length; j++) {
          const a = snails[i];
          const b = snails[j];
          if (a.mode !== b.mode) continue;
          const dist = a.pos.distanceTo(b.pos);
          if (dist < 0.14) {
            b.angle += 0.25 * clampedDt;
          }
        }
      }

      // 4b. Individual Lifecycle Pass: Aging, Growth Scaling, Breeding & Toggleable Mortality!
      const dayStep = clampedDt / SECONDS_PER_TANK_DAY;
      const severeStress =
        eco.clarity < 42 || eco.oxygen < 40 || eco.bioload > eco.capacity + 1.8;

      const stepLifecycle = <T extends IndividualMeta & { root: THREE.Group; pos: THREE.Vector3 }>(
        list: T[],
        speciesMaxCount: (sp: SpeciesId) => number
      ) => {
        const newbornQueue: Array<{ species: SpeciesId; parentName: string; gen: number; pos: THREE.Vector3 }> = [];

        // O(N) pre-pass for species counts & adult counts (eliminates O(N^2) per-frame .filter() allocations!)
        const spTotal: Partial<Record<SpeciesId, number>> = {};
        const spAdults: Partial<Record<SpeciesId, number>> = {};
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          spTotal[item.speciesId] = (spTotal[item.speciesId] ?? 0) + 1;
          const st = getLifeStage(item.ageDays, item.maxLifespanDays);
          if (st === 'adult' || st === 'elder') {
            spAdults[item.speciesId] = (spAdults[item.speciesId] ?? 0) + 1;
          }
        }

        for (let idx = list.length - 1; idx >= 0; idx--) {
          const c = list[idx];
          c.ageDays += dayStep;

          // Smooth visible growth from miniature Fry/Shrimplet -> Juvenile -> full Adult!
          c.root.scale.setScalar(getGrowthScale(c.ageDays, c.baseScale));

          // Health reacts realistically to severe tank stress / starvation vs thriving care
          const hungryStress = c.satiety < 19;
          if (severeStress || hungryStress) {
            const decay = (severeStress ? 1.15 : 0) + (hungryStress ? 0.55 : 0);
            c.health = Math.max(0, c.health - decay * clampedDt);
          } else {
            const targetH = Math.min(100, 74 + (eco.clarity + eco.oxygen) * 0.13 + (eco.counts.almondLeaf > 0 ? 4 : 0));
            c.health = THREE.MathUtils.lerp(c.health, targetH, clampedDt * 0.22);
          }

          // Toggleable Mortality (Unhealthy Death + Natural Old Age)
          let deathReason: 'age' | 'health' | null = null;
          if (eco.settings.healthDeathEnabled && c.health <= 0.5) {
            deathReason = 'health';
          } else if (eco.settings.agingEnabled && c.ageDays >= c.maxLifespanDays) {
            deathReason = 'age';
          }

          if (deathReason) {
            group.remove(c.root);
            removePickable(c.hitMesh);
            if (selectedId === c.id) {
              selectedId = null;
              selectionRing.visible = false;
            }
            list.splice(idx, 1);
            lifecycleCb.onPassed?.({
              id: c.id,
              name: c.name,
              speciesId: c.speciesId,
              speciesName: SPECIES_PROFILES[c.speciesId].speciesName,
              generation: c.generation,
              ageDays: Math.floor(c.ageDays),
              reason: deathReason,
            });
            continue;
          }

          // Breeding Readiness when Adult, healthy, happy, well-fed, partnered & tank has room!
          const stage = getLifeStage(c.ageDays, c.maxLifespanDays);
          const sameSpeciesCount = spTotal[c.speciesId] ?? 0;
          const adultPeers = spAdults[c.speciesId] ?? 0;
          const hasPartner = c.speciesId === 'snail' ? adultPeers >= 1 : adultPeers >= 2;
          const hasCapacity =
            eco.bioload +
              (c.speciesId === 'gourami'
                ? 1.8
                : c.speciesId === 'rasbora' || c.speciesId === 'danio'
                  ? 1.2
                  : c.speciesId === 'corydoras'
                    ? 0.9
                    : 0.45) <=
              eco.capacity && sameSpeciesCount < speciesMaxCount(c.speciesId);

          if (
            stage === 'adult' &&
            c.health >= 76 &&
            c.happiness >= 76 &&
            c.satiety >= 55 &&
            hasPartner &&
            hasCapacity
          ) {
            c.breedReadiness = Math.min(100, c.breedReadiness + clampedDt * 1.45);
            if (c.breedReadiness >= 100) {
              c.breedReadiness = 0;
              newbornQueue.push({
                species: c.speciesId,
                parentName: c.name,
                gen: c.generation + 1,
                pos: c.pos.clone(),
              });
            }
          } else {
            c.breedReadiness = Math.max(0, c.breedReadiness - clampedDt * 0.4);
          }
        }

        for (const nb of newbornQueue) {
          const baby = addCreature(nb.species, {
            ageDays: 0,
            generation: nb.gen,
            health: 96,
            happiness: 90,
            satiety: 85,
            spawnNear: nb.pos,
          });
          lifecycleCb.onBirth?.({
            parentName: nb.parentName,
            babyId: baby.id,
            babyName: baby.name,
            speciesId: nb.species,
            speciesName: SPECIES_PROFILES[nb.species].speciesName,
            generation: nb.gen,
          });
        }
      };

      const tierMult = eco.tankTier === 3 ? 3 : eco.tankTier === 2 ? 1.75 : 1;
      const maxCapForSpecies = (sp: SpeciesId) =>
        Math.round(
          (sp === 'gourami' ? 4 : sp === 'snail' ? 6 : sp === 'danio' || sp === 'blueShrimp' || sp === 'corydoras' ? 8 : 10) *
            tierMult
        );
      stepLifecycle(fishes, maxCapForSpecies);
      stepLifecycle(shrimps, maxCapForSpecies);
      stepLifecycle(snails, maxCapForSpecies);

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

      // 6. Pearling O2 Bubbles + Tier 2 (Left) & Tier 3 (Twin Left+Right) Micro-Bubbler Diffuser Streams!
      const hasDiffuser = eco.tankTier >= 2;
      const twinDiffuser = eco.tankTier >= 3;
      const plantPearlActive =
        pearlPoints.length === 0
          ? 0
          : Math.min(34, Math.floor((6 + (eco.oxygen / 100) * 20) * (0.45 + (eco.plantHealth / 100) * 0.65)));
      const diffuserCount = twinDiffuser ? 18 : hasDiffuser ? 9 : 0;
      const activeAmbientCount = Math.min(bubbles.length - 6, plantPearlActive + diffuserCount);

      let anyBubbleDirty = false;
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        const isDiffuserSlot = hasDiffuser && i < diffuserCount;
        const diffSrc = twinDiffuser && i >= diffuserCount * 0.5 ? _diffuserOriginR : _diffuserOriginL;
        if (i < activeAmbientCount && !b.active) {
          if (isDiffuserSlot) {
            b.active = true;
            b.renderScale = 0.38 + (i % 3) * 0.12;
            b.pos.set(
              diffSrc.x + (Math.random() - 0.5) * 0.04,
              THREE.MathUtils.lerp(diffSrc.y, WATER_Y - 0.08, (i % 9) / 9),
              diffSrc.z + (Math.random() - 0.5) * 0.04
            );
          } else if (pearlPoints.length > 0) {
            const src = pearlPoints[(i - diffuserCount) % pearlPoints.length];
            b.active = true;
            b.renderScale = b.scale;
            b.pos.set(
              src.x + (Math.random() - 0.5) * 0.08,
              THREE.MathUtils.lerp(src.y, WATER_Y - 0.08, Math.random()),
              src.z + (Math.random() - 0.5) * 0.08
            );
          }
        }
        if (!b.active) continue;
        anyBubbleDirty = true;
        b.pos.y += b.speed * (isDiffuserSlot ? 1.35 : 1.0) * clampedDt;
        const wx = b.pos.x + Math.sin(time * 3.1 + b.wobblePhase) * b.wobbleAmp * (isDiffuserSlot ? 0.55 : 1.0);
        const wz = b.pos.z + Math.cos(time * 2.6 + b.wobblePhase) * b.wobbleAmp * (isDiffuserSlot ? 0.55 : 1.0);

        const surfaceY = WATER_Y + waterWaveOffset(wx, wz, time);
        if (b.pos.y >= surfaceY - 0.02) {
          if (isDiffuserSlot) {
            b.pos.set(
              diffSrc.x + (Math.random() - 0.5) * 0.035,
              diffSrc.y,
              diffSrc.z + (Math.random() - 0.5) * 0.035
            );
          } else if (i < activeAmbientCount && pearlPoints.length > 0) {
            const src = pearlPoints[Math.floor(Math.random() * pearlPoints.length)];
            b.pos.set(
              src.x + (Math.random() - 0.5) * 0.08,
              src.y,
              src.z + (Math.random() - 0.5) * 0.08
            );
          } else {
            b.active = false;
            bubbleInst.setMatrixAt(i, _zeroMat);
            continue;
          }
        }

        _bubbleDummy.position.set(wx, b.pos.y, wz);
        _bubbleDummy.scale.setScalar(b.renderScale);
        _bubbleDummy.updateMatrix();
        bubbleInst.setMatrixAt(i, _bubbleDummy.matrix);
      }
      if (anyBubbleDirty) bubbleInst.instanceMatrix.needsUpdate = true;

      // 7. Sunlit Micro-Fauna Motes (density subtly mirrors biofilm/life!)
      moteMat.opacity = eco.hasStarted ? Math.min(0.62, 0.25 + (eco.algae / 100) * 0.4) : 0.14;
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
    onTankTierChanged(tier: 1 | 2 | 3) {
      // Sync diffuser positions to new vessel corners
      _diffuserOriginL.set(
        -INNER_HALF_W + 0.16,
        sandHeightAt(-INNER_HALF_W + 0.16, -INNER_HALF_D + 0.18) + 0.18,
        -INNER_HALF_D + 0.18
      );
      _diffuserOriginR.set(
        INNER_HALF_W - 0.16,
        sandHeightAt(INNER_HALF_W - 0.16, -INNER_HALF_D + 0.18) + 0.18,
        -INNER_HALF_D + 0.18
      );
      // Reset active diffuser bubbles so they immediately rise from the new glass corners
      for (let i = 0; i < bubbles.length; i++) {
        bubbles[i].active = false;
        bubbleInst.setMatrixAt(i, _zeroMat);
      }
      bubbleInst.instanceMatrix.needsUpdate = true;

      // Re-distribute sunlit micro-fauna motes across the full expanded volume!
      for (let i = 0; i < moteCount; i++) {
        moteSeeds[i].bx = (Math.random() - 0.5) * (INNER_HALF_W * 1.78);
        moteSeeds[i].by = 0.48 + Math.random() * Math.max(0.8, WATER_Y - 0.62);
        moteSeeds[i].bz = (Math.random() - 0.5) * (INNER_HALF_D * 1.72);
      }

      // Scale fish preferred cruising heights so they explore the full height of the 90L & 450L tanks!
      for (let i = 0; i < fishes.length; i++) {
        const f = fishes[i];
        f.preferredY =
          f.speciesId === 'danio'
            ? WATER_Y - 0.36
            : f.speciesId === 'gourami'
              ? WATER_Y - 0.48
              : f.speciesId === 'corydoras'
                ? 0.54
                : Math.max(0.95, WATER_Y * (tier === 3 ? 0.55 : 0.62) + ((i % 3) - 1) * (tier === 3 ? 0.42 : 0.22));
      }

      // Keep glass-polishing snails seated flush on the newly expanded front glass pane!
      for (const sn of snails) {
        if (sn.mode === 'glass') {
          sn.glassZ = INNER_HALF_D - 0.008;
          sn.pos.z = sn.glassZ;
        }
      }
    },
  };
}
