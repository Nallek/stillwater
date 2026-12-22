import { CritterId, critters, critterIds, isCritter, isOcean } from '../game/critters';
import { scales } from './pigment';
import { isResident } from './burrows';
import { forage, newRoutine } from './routines';
import { makeCritter, placeCritter, updateTide } from './tideLife';
import { activeHabitat } from '../game/habitats';
import * as THREE from 'three';
import { fishEyes,orbitSize,eyeProfile } from './eyes';
import { cornea } from './cornea';
import { bodies, bodyQuads } from './fishSculpts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FaunaItemId, emptyFaunaCounts, faunaLoad, grazerDemand, getCatalogItem, getEffectiveMaxCount } from '../game/catalog';
import { isReefFish, type ReefFish } from '../game/reef';
import { FIELD_GUIDE, GUIDE_IDS, GuideId, isGuideFish } from '../game/fieldGuide';
import { blades, forms, freshwaterMap, sculptFish, tailShape } from './freshwater';
import { EcosystemState, SECONDS_PER_TANK_DAY } from '../game/ecosystem';
import { AquascapeRig, TankColliders } from './aquascape';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt, tankSpec } from './constants';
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
  clearPreview: () => void;
  animateStudies: (time:number) => void;
  group: THREE.Group;
  addCreature: (
    species: FaunaItemId,
    opts?: Partial<SavedCreatureRecord> & { spawnNear?: THREE.Vector3 }
  ) => { id: string; name: string };
  exportCreatures: () => SavedCreatureRecord[];
  oceanSubjects: () => {speciesId:CritterId,id:string,activity:string}[];
  getFaunaCounts: () => Record<FaunaItemId, number>;
  dropFood: (x?: number, z?: number, count?: number) => void;
  spawnBubbleBurst: (x: number, y: number, z: number, count?: number) => void;
  notifyWaterAeration: (x?:number,z?:number) => void;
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
  ...Object.fromEntries(critterIds.map(id=>{
    const c=critters[id];
    return [id,{speciesName:c.name,latinName:c.latin,role:c.role,speciesNote:c.note}];
  })) as Record<CritterId,SpeciesProfile>,
  ...Object.fromEntries(GUIDE_IDS.map(id => {
    const f = FIELD_GUIDE[id];
    return [id, { speciesName: f.name, latinName: f.latin, role: f.zone + (f.company === 1 ? ' · Solitary' : f.company === 2 ? ' · Pair' : ' · Shoaler'), speciesNote: f.note }];
  })) as Record<GuideId, SpeciesProfile>,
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
  cleaner: {
    speciesName:'Scarlet Cleaner Shrimp',latinName:'Lysmata amboinensis',role:'Reef cleaner',
    speciesNote:'Snow-white antennae sweep over the reef. A pale line runs along the centre of the red saddle to the fan of the tail.',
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

const NAME_POOLS: Record<Exclude<SpeciesId, GuideId | CritterId>, Array<{ name: string; personality: string; favoriteThing: string }>> = {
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
  cleaner: [
    {name:'Linen',personality:'Careful Attendant',favoriteThing:'Coralline Rock'},
    {name:'Buttons',personality:'Busy Explorer',favoriteThing:'Tidal Arch'},
    {name:'Scampi',personality:'Tireless Cleaner',favoriteThing:'Coralline Rock'},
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
    { name: 'Buttercup', personality: 'Thoughtful Observer', favoriteThing: 'Spacious headroom' },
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
  if (species === 'shrimp' || species === 'blueShrimp' || species === 'cleaner') return 32 + Math.random() * 12;
  if (species === 'snail') return 36 + Math.random() * 14;
  return 56 + Math.random() * 18;
}

function swimHeight(id: SpeciesId, index: number) {
  const zone = isGuideFish(id) ? FIELD_GUIDE[id].zone : 'Midwater';
  if (zone === 'Sand' || id === 'corydoras') return .54;
  if (zone === 'Surface' || id === 'danio') return WATER_Y - .36;
  if (id === 'gourami') return WATER_Y - .48;
  const depth = zone === 'Upper' ? .75 : zone === 'Lower' ? .36 : .56;
  return .32 + (WATER_Y - .56) * (depth + (index % 3 - 1) * .085);
}

interface FishAgent extends IndividualMeta {
  speciesId:SwimmerId;
  routine:ReturnType<typeof newRoutine>;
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

const _shrimpTexCache: Partial<Record<'shrimp' | 'blueShrimp' | 'cleaner', THREE.CanvasTexture>> = {};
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

// Paint in the same profile coordinates as the Blender mesh. This keeps
// the lateral line level and the scales the same size down the peduncle.
function getFishBodyTexture(species: FishSpeciesId): THREE.CanvasTexture {
  const { length: L, height: H, gill, eye } = bodies[species];
  const cory = species === 'corydoras', danio = species === 'danio', honey = species === 'gourami';
  const [canvas, ctx] = makeCanvas(L*4, H*8);
  ctx.scale(4,4);
  ctx.translate(0,H);
  let seed = L;
  const rnd = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
  const gradient = ctx.createLinearGradient(0,-H*.82,0,H*.85);
  const spectrum = danio ? ['#534d56','#a7a69b','#e0ded0','#b5bfde','#bba3c3','#e7b5a3','#ffe7d2']
    : cory ? ['#3c3429','#766348','#aa9676','#c5b492','#968669','#dfcdb1','#fff0cf']
    : honey ? ['#ad6522','#df902a','#ffa62a','#ee8122','#e06616','#e57d1a','#f5b446']
    : ['#80341b','#b9480e','#f97f0e','#fa6908','#e34706','#fd7919','#ffc566'];
  spectrum.forEach((color,i) => gradient.addColorStop(i/6,color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0,-H,L,2*H);
  const wash = (x:number,y:number,w:number,h:number,color:string) => {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(w,h);
    const ink = ctx.createRadialGradient(0,0,0,0,0,1);
    ink.addColorStop(0,color);
    ink.addColorStop(1,color.slice(0,7)+'00');
    ctx.fillStyle = ink;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  };
  const stroke = (color:string,width:number,x:number,y:number,...curves:number[]) => {
    const span = curves[curves.length-2]-x;
    if (span>44 && x>0) {
      const fade=ctx.createLinearGradient(x,0,x+span,0);
      fade.addColorStop(0,color.slice(0,7)+'00');
      fade.addColorStop(.32,color);
      fade.addColorStop(1,color);
      ctx.strokeStyle=fade;
    } else ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x,y);
    for(let i=0;i<curves.length;i+=4) ctx.quadraticCurveTo(curves[i],curves[i+1],curves[i+2],curves[i+3]);
    ctx.stroke();
  };
  // The silvery abdominal lining ends well before the tail.
  wash(99,20,78,29, honey ? '#ffbd4244' : cory ? '#fffed9ba' : danio ? '#ffcbaad6' : '#ffac29a5');
  wash(gill+27,6,51,20, danio ? '#a19abe99' : cory ? '#60523899' : '#962015bb');
  if (cory) {
    stroke('#ecead091',5,0,8,42,-7,85,-6,166,-3,L,-5);
    stroke('#211d21',6.2,0,10,18,0,34,1,105,-3,L,0);
    stroke('#291e1ce6',2.5,69,24,120,24,182,13,202,10,222,5);
    wash(226,0,14,7,'#110f14ff');
    for(let i=0;i<21;i++) {
      const x=68+i*7.8+rnd()*.9;
      stroke('#46372c58',2.3,x,-4-rnd()*4,x+3,-13,x+10,-32);
      stroke('#ffffea52',1.2,x+2,-5,x+5,-12,x+12,-32);
      stroke('#fffed355',.7,x,4,x+2,12,x+8,24);
    }
  } else if (danio) {
    wash(202,4,150,20,'#749aefdf');
    wash(118,2,80,25,'#c784c2bb');
    stroke('#88c6f8c0',7,113,0,225,3,L,1);
    stroke('#ff825acc',3.6,136,0,256,0,L,-1);
    stroke('#fff3cdbb',1.6,141,-1,248,-1,L,-2);
  } else if (honey) {
    wash(196,1,130,16,'#a6320b80');
    wash(34,20,57,52,'#394036f0');
    wash(79,51,69,31,'#1d252bfa');
    wash(72,-27,43,28,'#ffce5bae');
  } else {
    wash(121,-20,97,21,'#ffb527cc');
    wash(220,0,63,19,'#ff993cca');
    stroke('#b13008b3',7,53,-10,95,-8,165,-2,222,1,L,0);
    stroke('#ffbf3fd4',2.2,75,-11,148,-6,L,-3);
    stroke('#7b1608aa',1.3,139,0,190,2,L,3);
    wash(253,1,19,12,'#b4210afa');
  }
  // Overlapping scale margins are strongest at grazing angles along the back.
  const pitch = cory ? 8 : honey ? 8.1 : danio ? 8.5 : 10.6;
  for(let row=-10;row<=10;row++) {
    for(let i=0;i<33;i++) {
      const x=gill+1+(i+(row&1)*.49)*pitch+rnd()*.6;
      const y=row*pitch*.76-2+3*Math.sin(x*.02)+rnd()*.55;
      if (x>L || Math.abs(y)>H || (cory && Math.abs(y)<5)) continue;
      const a = (0.06+rnd()*.2)*(y>9 ? .45 : 1)*(cory ? .45:1);
      ctx.globalAlpha = a;
      stroke('#3b1a12',.92,x,y-4,x+5,y,x,y+4);
      ctx.globalAlpha = a*(.65+rnd());
      stroke(danio?'#cefffc':'#ffe8a3',.45+rnd()*.85,x-1,y-4,x+1.3,y-2.5,x+1.7,y-.6);
      if (rnd()>.69) {
        ctx.fillStyle = '#fff8d6';
        ctx.fillRect(x,y-3,.45+rnd(),.4+rnd());
      }
    }
  }
  ctx.globalAlpha = 1;
  const jaw = cory ? 11 : danio ? -25 : -12;
  wash(eye[0],-eye[1],22,19,'#352626ab');
  wash(gill-9,2,16,20,danio?'#93265bdb':cory?'#80754edf':honey?'#917b55fa':'#bc1301fc');
  wash(gill-6,-9,12,11,danio||cory?'#a2dfefde':'#ffd29aa8');
  stroke('#46191750',1.5,gill-6,-18,gill+7,8,gill-11,19);
  stroke('#fff3ba62',1.1,gill-5,-18,gill+9,8,gill-10,20);
  stroke('#291319df',1.45,0,jaw,6,jaw+2,14,jaw+(cory?-1:5));
  stroke('#ffe6afcb',.8,0,jaw+1.6,6,jaw+4,13,jaw+(cory?.2:6));
  wash(12,jaw-3,2.2,1.6,'#411e18ff');
  // Break up the main washes with clusters of reflective guanine and pigment.
  for (let i=0;i<230;i++) {
    const x=rnd()*L, y=(rnd()-.5)*H*1.62;
    wash(x,y,2+rnd()*13,1+rnd()*7,rnd()<.6?'#33151823':'#ffe7a93b');
  }
  for (let i=0;i<2700;i++) {
    const x=rnd()*L, y=(rnd()-.5)*H*1.52;
    if (x>gill+6 && rnd()>.24 && (y>1 || y<-35)) continue;
    ctx.fillStyle = rnd()<.45 ? '#4a23183f': (cory||danio?'#c6ffff76':'#fff39276');
    ctx.beginPath();
    ctx.ellipse(x,y,.16+rnd()*.94,.11+rnd()*.48,rnd(),0,2*Math.PI);
    ctx.fill();
  }
  for(let i=0;i<11000;i++) {
    const x=rnd()*L,y=(rnd()*2-1)*H;
    ctx.fillStyle = rnd()<.6?'#291c192b':'#fff7cf36';
    ctx.fillRect(x,y,.17+rnd()*.54,.2+rnd()*.45);
  }
  return finalizeTexture(canvas);
}

function getFishFinTexture(species: FishSpeciesId): THREE.CanvasTexture {
  const [canvas,ctx] = makeCanvas(384,512);
  const honey=species==='gourami', ember=species==='rasbora';
  const tint = honey?'#ed770e':ember?'#e24806':species==='danio'?'#615678':'#5d5448';
  const grad = ctx.createLinearGradient(0,0,384,0);
  grad.addColorStop(0,tint+(honey?'fc':ember?'e8':'ac'));
  grad.addColorStop(.52,tint+(honey?'db':ember?'93':'67'));
  grad.addColorStop(.96,tint+(honey?'be':'48'));
  grad.addColorStop(1,tint+'0c');
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,384,512);
  // Branch twice along the membrane. The UVs follow the physical rays.
  const ray = (x:number, y:number, length:number, dy:number, w:number) => {
    for (let j=0;j<2;j++) {
      ctx.beginPath();
      ctx.moveTo(x,y+j*w*.8);
      ctx.quadraticCurveTo(x+length*.5,y+dy*.26+j*w*.8,x+length,y+dy+j*w*.8);
      ctx.strokeStyle=j?'#fff5cc85':honey?'#a7490790':ember?'#9b351fc0':'#332e2cc1';
      ctx.lineWidth=j?w*.64:w;
      ctx.stroke();
    }
  };
  for(let i=0;i<=16;i++) {
    const y=i*32;
    ray(0,y,193,0,4.2);
    for(let sign of [-1,1]) {
      ray(193,y,115,sign*6.8,2.8);
      for(let fork of [-1,1]) ray(308,y+sign*6.8,74,sign*3+fork*3,1.55);
    }
  }
  for (const edge of [0,507]) {
    ctx.fillStyle = honey?'#ffd73aee':ember?'#9f3b24b2':'#423229ad';
    ctx.fillRect(0,edge,384,5);
  }
  ctx.fillStyle=honey?'#ffdc42e0':'#ffecca69';
  ctx.fillRect(375,0,7,512);
  return finalizeTexture(canvas);
}

function getShrimpShellTexture(species: 'shrimp' | 'blueShrimp' | 'cleaner'): THREE.CanvasTexture {
  const cached = _shrimpTexCache[species];
  if (cached) return cached;

  const W = 128;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W * 2, H * 2);
  ctx.scale(2, 2);
  const isBlue = species === 'blueShrimp';

  // Top (dorsal ridge y=0) to translucent ventral margin (y=H)
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (isBlue) {
    grad.addColorStop(0.0, '#183f8f');
    grad.addColorStop(0.32, '#2a62c4');
    grad.addColorStop(0.68, '#134490');
    grad.addColorStop(1.0, '#245e9b');
  } else {
    grad.addColorStop(0.0, '#a81c16');
    grad.addColorStop(0.32, '#dc3424');
    grad.addColorStop(0.68, '#ae1116');
    grad.addColorStop(1.0, '#cf3830');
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

  // Overlapping abdominal plates, a pale racing stripe and shadow at each hinge.
  for (let plate = 0; plate < 6; plate++) {
    const x = 51 + plate * 12;
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = i ? '#fff3c43d' : (isBlue ? '#14295880' : '#88141899');
      ctx.lineWidth = i ? .5 : 1.1;
      ctx.beginPath();
      ctx.moveTo(x + i, 2);
      ctx.quadraticCurveTo(x - 8 + i, 64, x + 3 + i, H);
      ctx.stroke();
    }
  }
  ctx.fillStyle = isBlue ? '#87e2ff99' : '#ffc08399';
  ctx.fillRect(13, 0, 98, 4);
  for(let i=0;i<1400;i++) {
    const x=64+62*Math.sin(i*345.47),y=64+61*Math.cos(i*10.32);
    ctx.fillStyle=i%4===0?'#fff9ce71':isBlue?'#06153564':'#75011856';
    ctx.beginPath();
    ctx.ellipse(x,y,.12+i%6*.12,.22+i%8*.38,i*.03,0,Math.PI*2);
    ctx.fill();
  }
  if(species==='cleaner'){
    ctx.fillStyle='#f99c32';ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#df2014';ctx.fillRect(0,0,W,44);
    ctx.fillStyle='#fffce1';ctx.fillRect(0,0,W,9);
    for(let j=0;j<6;j++){
      ctx.fillStyle='#fcefab9c';ctx.fillRect(56+j*12,0,2,128);
      ctx.fillStyle='white';ctx.beginPath();ctx.arc(58+j*12,47,2.5,0,Math.PI*2);ctx.fill();
    }
    ctx.fillRect(116,0,5,85);
  }
  const tex = finalizeTexture(canvas, true);
  _shrimpTexCache[species] = tex;
  return tex;
}

function getSnailShellTexture(): THREE.CanvasTexture {
  if (_snailShellTexCache) return _snailShellTexCache;

  const W = 256;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W * 2, H * 2);
  ctx.scale(2, 2);

  // u=0 innermost older whorl (rich mahogany-caramel) -> u=1 outer aperture (warm honey-amber)
  const baseGrad = ctx.createLinearGradient(0, 0, W, 0);
  baseGrad.addColorStop(0.0, '#5a2b10');
  baseGrad.addColorStop(0.28, '#8a461a');
  baseGrad.addColorStop(0.62, '#b74412');
  baseGrad.addColorStop(0.88, '#ff9f27');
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
    const wave = Math.sin(x * 2.343) * 0.5 + 0.5;
    ctx.strokeStyle =
      x % 8 === 0
        ? `rgba(74, 34, 12, ${(0.18 + wave * 0.16).toFixed(3)})`
        : `rgba(255, 222, 162, ${(0.10 + wave * 0.12).toFixed(3)})`;
    ctx.lineWidth = .18 + wave*.48;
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

  for(let i=0;i<180;i++) {
    const x = W*(.28+.72*Math.sqrt(i/180));
    ctx.strokeStyle=i%3===0?'#8426103b':'#ffe7b02f';
    ctx.lineWidth=.18+(i%4)*.11;
    ctx.beginPath();
    ctx.moveTo(x,0);
    ctx.bezierCurveTo(x+2,35,x-2,90,x,H);
    ctx.stroke();
  }
  for(const y of [46,82]) {
    const seam=ctx.createLinearGradient(0,y-8,0,y+8);
    seam.addColorStop(0,'#210d0500');
    seam.addColorStop(.5,'#40180c9e');
    seam.addColorStop(1,'#210d0500');
    ctx.fillStyle=seam;
    ctx.fillRect(0,y-8,W,16);
  }
  ctx.fillStyle='#6b190c6e';
  ctx.fillRect(W-9,0,7,H);
  ctx.fillStyle='#ffd98b';
  ctx.fillRect(W-1.5,0,1.5,H);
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
  const [canvas, ctx] = makeCanvas(W * 2, H * 2);
  ctx.scale(2, 2);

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
function unpack16(base64: string) {
  const data = atob(base64);
  const result = new Int16Array(data.length/2);
  for (let i=0; i<result.length; i++) {
    result[i] = data.charCodeAt(2*i) | data.charCodeAt(2*i+1)<<8;
  }
  return result;
}

function buildFishBodyGeometry(species: FishSpeciesId) {
  const { length, nose, height, xyz } = bodies[species];
  const vertices = Float32Array.from(unpack16(xyz), v => v/100000);
  const uv = new Float32Array(vertices.length/3*2);
  for (let i=0; i<vertices.length/3; i++) {
    uv[2*i] = (nose-1000*vertices[3*i+2])/length;
    uv[2*i+1] = .5+500*vertices[3*i+1]/height;
  }
  const quad = unpack16(bodyQuads);
  const indices: number[] = [];
  for(let i=0; i<quad.length; i+=4) {
    const [a,b,c,d] = quad.subarray(i,i+4);
    indices.push(a,b,c,a,c,d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Individual eye sockets follow the curved skull, with one continuous
// cornea over the pupil and flecked iris. All details share one draw call.
const marineRadius:Record<ReefFish,number>={
  clown:.093,chromis:.08,gramma:.074,dart:.151,cardinal:.125,mandarin:.09,
  regal:.098,lemon:.125,copper:.118,flame:.1,wrasse:.068,anthias:.098,
};
type SwimmerId = FishSpeciesId | GuideId;
function buildEyes(species:SwimmerId, body:THREE.Mesh) {
  const { eye,nose }=isGuideFish(species) ? forms[species] : bodies[species];
  const iris = isGuideFish(species) ? forms[species].colors[4] : species==='rasbora'?'#ee9e21':species==='gourami'?'#b98246':'#bdb9a8';
  return fishEyes(species,body,Array.from(eye),nose,iris);
}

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
  const spineRings = 48;
  const radialSegs = 18;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Smooth arched caridean spine from head tip (s=0) through thorax & curved abdomen to tail base (s=1)
  const evalSpine = (s: number) => {
    // z runs from +0.088 (rostrum base) down to -0.136 (tail base)
    const z = THREE.MathUtils.lerp(0.088, -0.136, s);
    // The carapace slopes up to the rostrum. The pleura hang below the
    // first abdominal segments, then narrow sharply at the tail flexure.
    const stations = [
      [0,.067,.055,.005],[.075,.071,.042,.013],[.19,.073,.029,.019],
      [.32,.072,.022,.021],[.425,.066,.021,.020],[.51,.068,.018,.021],
      [.6,.071,.019,.021],[.69,.069,.024,.019],[.8,.059,.029,.013],
      [.92,.046,.027,.009],[1,.038,.026,.006],
    ];
    let i=0;
    while(i<stations.length-2 && s>stations[i+1][0]) i++;
    const left=stations[i],right=stations[i+1];
    const blend=(s-left[0])/(right[0]-left[0]);
    const coord=(axis:number)=>THREE.MathUtils.lerp(left[axis],right[axis],blend);
    const y=(coord(1)+coord(2))/2;
    const shell=s<.42?1:1-.032*Math.cos((s-.42)/.58*12*Math.PI);
    const rx=coord(3)*shell,ryTop=(coord(1)-y)*shell,ryBot=(y-coord(2))*shell;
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
      uvs.push(s, 0.5 + 0.5 * cosT);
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
  positions.push(0, 0.062, 0.091);
  uvs.push(0, 0.48);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(frontApex, j + 1, j);
  }

  // Smoothly closed tail base apex (-Z)
  const backApex = positions.length / 3;
  const lastRow = (spineRings - 1) * stride;
  positions.push(0, 0.031, -0.140);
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
  const turns = 3.55;
  const steps = 188;
  const radialSegs = 18;

  const rMin = 0.00095;
  const rMax = 0.0365;
  const aMin = 0.0011;
  const aMax = 0.0238;
  const totalAngle = turns * Math.PI * 2;
  // Aperture ends at bottom-front opening forward toward +Z right above the snail's neck
  const thetaEnd = -2.61;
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
    const rib = 1.0 + 0.0027 * Math.sin(t * turns * Math.PI * 2 * 18);
    const lipFlare = t > 0.986 ? 1.0 + Math.pow((t - 0.986) / 0.014, 2) * 0.06 : 1.0;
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
      const px = a * 0.91 * sinP;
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
  const numRings = 35;
  const radialSegs = 20;
  const zFront = 0.078;
  const zBack = -0.046;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const bodyCol = new THREE.Color('#b54425');
  const marginCol = new THREE.Color('#ffd79e');
  const headCol = new THREE.Color('#e06b42');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < numRings; i++) {
    const s = .008 + .972*(.5-.5*Math.cos(i*Math.PI/(numRings-1)));
    const z = THREE.MathUtils.lerp(zFront, zBack, s);

    // Snout fullness near front, broad mid-foot, gently tapered creeping tail
    const snoutLobe = Math.exp(-Math.pow((s - 0.14) / 0.14, 2));
    const midArch = Math.sin(Math.pow(s, 0.78) * Math.PI);
    const wave = 1 + .042*Math.sin(s*31) + .031*Math.sin(s*56);
    const mantle = Math.exp(-(((s-.409)/.214)**2));
    const rounding = Math.sqrt(Math.min(1,s/.066));

    const tailTaper = 1 - Math.pow(s, 3)*0.84;
    const halfW = (.010 + .015*midArch + .005*snoutLobe) * wave * tailTaper * rounding;
    const crestH = (.008 + .011*midArch + .014*snoutLobe + .038*mantle) * tailTaper * rounding;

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

      const neck = Math.max(0, y-.012);
      y += .006*(1-rounding);
      x *= 1-5*neck;
      const fold = Math.sin(s*53+sinT*7)*.00065;
      positions.push(x + fold*sinT, y, z + fold*cosT);

      // Subtle warm organic coloring: paler translucent creeping margin, slightly richer head/neck
      const marginMix = Math.max(0, 1 - (y - 0.001) / 0.012);
      tmpCol.copy(bodyCol).lerp(headCol, snoutLobe * 0.45).lerp(marginCol, marginMix * 0.65);
      tmpCol.multiplyScalar(.9+.13*Math.cos(s*47+sinT*6)+.11*Math.sin(sinT*35+i*49));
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
  positions.push(0, .007, zFront+.00025);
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
    [side * 0.022, 0.015, 0.030],
    [side * 0.037, 0.014, 0.043],
    [side * 0.052, 0.009, 0.054],
  ];
  const curve = new THREE.CatmullRomCurve3(pts.map(v=>new THREE.Vector3(...v)));
  return buildJointedLegGeometry(curve.getPoints(16).map(p=>[p.x,p.y,p.z]),
    Array.from({length:17},(_,i)=>.0021-.0018*i/16),6);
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
  roughness: 0.27,
  metalness: 0,
});

interface FishSpeciesAssets {
  finX:number;
  finY:number;
  finZ:number;
  bodyGeo: THREE.BufferGeometry;
  staticFinsGeo: THREE.BufferGeometry;
  leftFinGeo: THREE.BufferGeometry;
  rightFinGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  eyesGeo: THREE.BufferGeometry;
  bodyMats: THREE.MeshStandardMaterial[];
  finMats: THREE.MeshStandardMaterial[];
  tailMat?: THREE.MeshStandardMaterial;
  feelerMat?: THREE.MeshStandardMaterial;
  feelerSpecs?: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number] }>;
}

const fishAssetsCache: Partial<Record<SwimmerId, FishSpeciesAssets>> = {};
const sharedFishPupilMat = new THREE.MeshStandardMaterial({ color: '#0e0b0c', roughness: 0.06, metalness: 0.18 });

function getFishSpeciesAssets(species: SwimmerId): FishSpeciesAssets {
  const existing = fishAssetsCache[species];
  if (existing) return existing;

  const isDanio = species === 'danio';
  const isCory = species === 'corydoras' || species === 'panda';
  const isGourami = species === 'gourami';

  const fresh = isGuideFish(species);
  const bodyTex = fresh ? freshwaterMap(species, 'skin') : getFishBodyTexture(species);
  const finTex = fresh ? freshwaterMap(species, 'fin') : getFishFinTexture(species);

  const hueVariants = [-0.018, 0, 0.018];
  const {nose,gill,eye} = fresh ? forms[species] : bodies[species];
  const [width,height,,,hood]=eyeProfile(species);
  const orbit=orbitSize(species,eye[2]);
  const socket=new THREE.Vector4((nose-eye[0])*.001,eye[1]*.001,orbit*width,orbit*height*(1-.32*hood));
  const bodyMats = hueVariants.map((h) => {
    const tint = new THREE.Color('#ffffff').offsetHSL(h * 0.65, 0.02, h * 0.2);
    return scales(new THREE.MeshStandardMaterial({
      map: bodyTex,
      emissiveMap: bodyTex,
      emissive: fresh ? '#d6efff' : isDanio ? '#84bfff' : isCory ? '#b5e3ce' : '#ffab48',
      emissiveIntensity: 0.108,
      color: tint,
      roughness: isDanio ? 0.24 : isGourami ? 0.26 : 0.30,
      metalness: isDanio ? 0.16 : isGourami ? 0.14 : 0.08,
    }), (gill-nose)*.001, isReefFish(species)||isCory,socket);
  });
  const finMats = hueVariants.map((h) => {
    const tint = new THREE.Color('#ffffff').offsetHSL(h * 0.65, 0.02, h * 0.2);
    return new THREE.MeshStandardMaterial({
      map: finTex,
      emissive: '#fff0cb',
      emissiveMap: finTex,
      emissiveIntensity: 0.08,
      forceSinglePass: true,
      color: tint,
      roughness: 0.38,
      metalness: isDanio || isGourami ? 0.08 : 0.04,
      transparent: !isReefFish(species),
      opacity: isReefFish(species) ? 1 : .92,
      alphaTest: 0.03,
      depthWrite: isReefFish(species),
      side: THREE.DoubleSide,
    });
  });

  const bodyGeo = fresh ? sculptFish(species) : buildFishBodyGeometry(species);

  const surface = new THREE.Mesh(bodyGeo, bodyMats[0]);
  const eyesGeo = buildEyes(species,surface);
  const ray = new THREE.Raycaster();
  const staticFinParts: THREE.BufferGeometry[] = [];

  // The leading spine, soft rays and trailing corner have distinct profiles.
  // Root heights are sampled once from the exported dorsal and ventral ridges.
  function median(sign:number, from:number, to:number, edge:number[][]) {
    const count=24;
    const root:number[]=[];
    for(let i=0;i<=count;i++) {
      const z=(nose-THREE.MathUtils.lerp(from,to,i/count))*.001;
      ray.set(new THREE.Vector3(.0001,sign*.2,z),new THREE.Vector3(0,-sign,0));
      const hit=ray.intersectObject(surface,false)[0];
      root.push((hit?.point.y ?? 0)-sign*.003);
    }
    const rim=new THREE.CatmullRomCurve3(edge.map(([x,y])=>new THREE.Vector3(0,y*.001,(nose-x)*.001)));
    const blade=buildFinBladeGeometry(6,count,(u,v)=>{
      const outer=rim.getPoint(v);
      const z=(nose-THREE.MathUtils.lerp(from,to,v))*.001;
      return [.001*Math.sin(v*19)*u, THREE.MathUtils.lerp(root[Math.round(v*count)],outer.y,u),
        THREE.MathUtils.lerp(z,outer.z,u)+.002*Math.sin(u*Math.PI)];
    });
    staticFinParts.push(blade);
  }
  if (fresh) {
    for (const [sign,start,end,path] of blades[species]) median(sign,start,end,path);
  } else if(isGourami) {
    median(1,106,267,[[115,67],[140,71],[182,70],[238,67],[275,62],[289,59],[277,47],[265,32]]);
    median(-1,87,269,[[92,-57],[119,-69],[167,-72],[220,-71],[263,-66],[277,-57],[275,-40],[267,-26]]);
  } else if(isCory) {
    median(1,89,138,[[132,63],[138,64],[149,60],[156,51],[158,39],[152,27],[144,23]]);
    median(1,182,200,[[198,24],[205,24],[201,16],[200,12]]);
    median(-1,151,188,[[174,-34],[193,-30],[205,-21],[190,-13]]);
  } else if(isDanio) {
    median(1,174,230,[[194,49],[209,51],[226,46],[248,29],[250,20],[232,15]]);
    median(-1,162,236,[[178,-53],[196,-50],[221,-41],[250,-28],[239,-17]]);
  } else {
    median(1,126,162,[[155,73],[162,74],[171,68],[178,53],[182,37],[174,26]]);
    median(1,218,232,[[227,20],[238,21],[241,17],[232,12]]);
    median(-1,147,222,[[171,-56],[181,-53],[196,-40],[225,-25],[225,-17]]);
  }
  if (!isGourami && species !== 'angel') {
    const low = fresh ? forms[species].belly[4] * -.00083 : 0;
    const drop = species === 'betta' || species === 'discus' ? .054 : .022;
    for(const side of [-1,1]) {
      const h = low || (isDanio?-.026:isCory?-.023:-.034);
      staticFinParts.push(buildFinBladeGeometry(5,8,(u,v)=>[
        side*(.007+u*.016),h-u*(drop-.011*v), (isDanio?.019:.013)-u*(.027+.014*Math.sin(Math.PI*v))-.009*v
      ]));
    }
  }
  const staticFinsGeo=mergeGeometries(staticFinParts,false)!;
  staticFinParts.forEach(g=>g.dispose());

  const finY=species==='hatchet'?.009:isCory?-.017:-.009;
  const finZ=(nose-gill-5)*.001;
  ray.set(new THREE.Vector3(.1,finY,finZ),new THREE.Vector3(-1,0,0));
  const finX=(ray.intersectObject(surface,false)[0]?.point.x ?? .022)-.002;
  const makePectoralGeo = (side: number) =>
    buildFinBladeGeometry(6, 12, (u,v)=>{
      if (species === 'hatchet') {
        const span = .12 * (1 - .48*v);
        return [side*u*span, .017*u*(1-v), -.009*v - .048*u - .033*u*v];
      }
      const span=(isCory?.06:isGourami?.067:.051)*(.62+.38*Math.sqrt(1-(v*2-1)**2));
      return [side*(u*span*(isCory?.77:.36)+Math.sin(u*Math.PI)*.004),
        (v-.5)*(.004+u*(isCory?.011:.016))-u*(isCory?.011:.018),-u*span-.004*v];
    });
  const leftFinGeo=makePectoralGeo(-1),rightFinGeo=makePectoralGeo(1);
  const tailGeo = buildFinBladeGeometry(7,32,(u,v)=>{
    const t=v*2-1, a=Math.abs(t);
    if (fresh) {
      const [length,height] = tailShape(species,v);
      const root = forms[species].top[9] * .88;
      return [.002*Math.sin(4*t+u*3)*u, .001*THREE.MathUtils.lerp(t*root,height,u), .008-u*length*.001];
    }
    const lobe = isGourami ? .070-.007*a*a-.011*a**12 :
      isDanio ? .047+.034*a**1.3-.012*a**12 :
      isCory ? .037+.043*a**1.4-.016*a**12 :
      .035+.055*a**1.28-.015*a**12;
    const height=isGourami?.048:isDanio?.041:isCory?.033:.059;
    const y=t*THREE.MathUtils.lerp(isGourami?.021:.011,height,u);
    return [.0018*Math.sin(u*Math.PI)*t,y,.007-u*lobe];
  });

  let feelerMat: THREE.MeshStandardMaterial | undefined;
  let feelerSpecs: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number] }> | undefined;

  if (isGourami || species === 'angel') {
    feelerMat = new THREE.MeshStandardMaterial({
      color: species === 'angel' ? '#f6e3c3' : '#f5b842',
      roughness: 0.4,
      emissive: new THREE.Color('#6b3b06'),
      emissiveIntensity: 0.15,
    });
    feelerSpecs = [-1, 1].map((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.013, -0.048, -0.004),
        new THREE.Vector3(side * 0.023, -0.10, -0.014),
        new THREE.Vector3(side * 0.035, -0.15, -0.038),
      ]);
      return {
        geo: buildJointedLegGeometry(
          curve.getPoints(16).map(p => [p.x, p.y, p.z]),
          Array.from({length:17}, (_, i) => 0.0016 - i*0.000077), 6
        ),
        pos: [side * 0.008, -0.043, 0.069] as [number, number, number],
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
          new THREE.Vector3(side * (0.020 + pair * 0.009), -0.023 - pair * 0.004, 0.012 - pair * 0.017),
        ]);
        return new THREE.TubeGeometry(bCurve, 6, 0.0011, 5, false);
      });
      const merged = mergeGeometries(parts, false) ?? parts[0];
      for (const p of parts) p.dispose();
      return { geo: merged, pos: [side * 0.006, -0.012, 0.114] as [number, number, number] };
    });
  }

  let tailMat;
  if (fresh) {
    tailMat = finMats[1].clone();
    tailMat.map = tailMat.emissiveMap = freshwaterMap(species, 'tail');
  }
  const assets: FishSpeciesAssets = {
    tailMat,
    finX,finY,finZ,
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

function buildFishMesh(species: SwimmerId, hueShift: number, sizeScale: number, creatureId: string) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const isDanio = species === 'danio';
  const isCory = species === 'corydoras';
  const isGourami = species === 'gourami';

  const hitMesh = makeHitSphere(species === 'angel' ? .215 : isGourami ? 0.22 : 0.19, creatureId);
  root.add(hitMesh);

  const assets = getFishSpeciesAssets(species);
  const variantIdx = hueShift < -0.005 ? 0 : hueShift > 0.005 ? 2 : 1;
  const finMat = assets.finMats[variantIdx];
  // Put opaque, patterned reef fins into the depth pass too. Otherwise
  // the garden defocus filter behind the tank smears away their edges.
  const skipFinOutline = !isReefFish(species);

  const bodyMesh = new THREE.Mesh(assets.bodyGeo, assets.bodyMats[variantIdx]);
  bodyMesh.castShadow = true;
  bodyPivot.add(bodyMesh);

  // Unified vertex-colored eyes (1 draw call instead of 6!)
  const eyesMesh = new THREE.Mesh(assets.eyesGeo, cornea);
  eyesMesh.name='fishEyes';
  eyesMesh.userData.skipOutline = true;
  bodyPivot.add(eyesMesh);

  // Merged static fins (dorsal + anal + pelvics = 1 draw call!)
  const staticFins = new THREE.Mesh(assets.staticFinsGeo, finMat);
  staticFins.userData.skipOutline = skipFinOutline;
  bodyPivot.add(staticFins);

  // Animated pectoral fins
  const leftFin = new THREE.Mesh(assets.leftFinGeo, finMat);
  leftFin.position.set(-assets.finX,assets.finY,assets.finZ);
  leftFin.userData.skipOutline = skipFinOutline;
  bodyPivot.add(leftFin);

  const rightFin = new THREE.Mesh(assets.rightFinGeo, finMat);
  rightFin.position.set(assets.finX,assets.finY,assets.finZ);
  rightFin.userData.skipOutline = skipFinOutline;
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
  tailPivot.position.set(0, 0, isGuideFish(species) ? -.128 : isDanio ? -0.14 : isGourami ? -0.136 : isCory ? -0.112 : -0.122);
  bodyPivot.add(tailPivot);

  const tailMesh = new THREE.Mesh(assets.tailGeo, assets.tailMat ?? finMat);
  tailMesh.userData.skipOutline = skipFinOutline;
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

const shrimpAssetsCache: Partial<Record<'shrimp' | 'blueShrimp' | 'cleaner', ShrimpSpeciesAssets>> = {};

function getShrimpSpeciesAssets(species: 'shrimp' | 'blueShrimp' | 'cleaner'): ShrimpSpeciesAssets {
  const existing = shrimpAssetsCache[species];
  if (existing) return existing;

  const isBlue = species === 'blueShrimp';
  const shellTex = getShrimpShellTexture(species);

  const shellMat = new THREE.MeshStandardMaterial({
    map: shellTex,
    emissiveMap: shellTex,
    emissive: '#ffffff',
    emissiveIntensity: 0.16,
    color: '#ffffff',
    roughness: isBlue ? 0.36 : 0.40,
    metalness: isBlue ? 0.12 : 0.06,
  });

  const translucentMat = new THREE.MeshStandardMaterial({
    color: species==='cleaner'?'#ffe89a':isBlue ? '#6fb5f7' : '#f46e50',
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
  const rostrumGeo = new THREE.ConeGeometry(0.0065, 0.051, 8);
  rostrumGeo.scale(0.52, 1.0, 1.0);
  rostrumGeo.rotateX(Math.PI * 0.44);
  rostrumGeo.translate(0, 0.065, 0.097);

  const makeTailBladeGeo = (width: number, length: number, pointed: boolean) =>
    buildFinBladeGeometry(6, 5, (u, v) => {
      const s = (v - 0.5) * 2;
      const wFactor = pointed ? 1.0 - u * 0.72 : Math.sin(u * Math.PI * 0.78 + 0.25);
      const x = s * width * wFactor;
      const y = Math.sin(u * Math.PI) * 0.003 + u*s*s*0.006;
      const z = -u * length * (1 - 0.16*s*s);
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
  mergedTail.rotateX(-0.36);
  mergedTail.translate(0, 0.032, -0.131);

  const rNon = rostrumGeo.index ? rostrumGeo.toNonIndexed() : rostrumGeo;
  const tNon = mergedTail.index ? mergedTail.toNonIndexed() : mergedTail;
  if (rNon.attributes.uv && !tNon.attributes.uv) rNon.deleteAttribute('uv');
  if (tNon.attributes.uv && !rNon.attributes.uv) tNon.deleteAttribute('uv');
  const appendGeo = mergeGeometries([rNon, tNon], false) ?? mergedTail;
  rostrumGeo.dispose();
  mergedTail.dispose();

  const shEyePair = colorizeGeo(mergeTwoSides(new THREE.SphereGeometry(0.0052, 12, 8).scale(
    species==='cleaner'?1.25:1, species==='blueShrimp'?1.13:.94, species==='cleaner'?1.47:1.09
  ), .013, .065, .074), species==='blueShrimp'?'#21173d':species==='cleaner'?'#1e1828':'#211110');
  const eyesGeo = shEyePair;

  const antMat = new THREE.MeshBasicMaterial({
    color: species==='cleaner'?'#fffdf4':isBlue ? '#659ecb' : '#cf6f49',
    transparent: true,
    opacity: 0.84,
  });
  const makeAntennaGeo = (side: number) => {
    const primaryCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.012, 0.011, 0.03),
      new THREE.Vector3(side * 0.037, 0.027, 0.067),
      new THREE.Vector3(side * 0.063, 0.034, 0.111),
      new THREE.Vector3(side * 0.086, 0.019, 0.173),
    ]);
    const shortCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.012, 0.003, 0.026),
      new THREE.Vector3(side * 0.021, -.003, 0.057),
      new THREE.Vector3(side * 0.029, -.030, 0.087),
    ]);
    const thread = (curve: THREE.CatmullRomCurve3, n: number, r: number) =>
      buildJointedLegGeometry(curve.getPoints(n).map(p => [p.x, p.y, p.z]),
        Array.from({ length: n + 1 }, (_, i) => r*(1 - 0.78*i/n)), 5);
    const g1 = thread(primaryCurve, 18, 0.00094);
    const g2 = thread(shortCurve, 10, 0.0008);
    if(species==='cleaner'){
      g1.scale(1.72,2.4,1.5);
      g2.scale(2.6,1.25,1.52);
      g2.rotateX(-.65);
    }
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
          [side * 0.010, 0.047, 0.061],
          [side * 0.020, 0.030, 0.082],
          [side * 0.013, 0.014, 0.074],
          [side * 0.012, 0.007, 0.071],
        ],
        [0.0023, 0.0019, 0.002, 0.0008],
        4
      )
    );
  }
  for (let i = 0; i < 4; i++) {
    const zHip = 0.048 - i * 0.016;
    const zFoot = zHip + (1.25 - i) * 0.015;
    const reachOut = 0.034 + (i === 1 || i === 2 ? 0.005 : 0);
    for (const side of [-1, 1]) {
      legGeos.push(
        buildJointedLegGeometry(
          [
            [side * 0.015, 0.041, zHip],
            [side * .021, .018, zHip+.006],
            [side * reachOut, .026, .31*zHip+.69*zFoot+.002],
            [side * (reachOut-.003), .011, zFoot-.004],
            [side * (reachOut-.006), .001, zFoot],
          ],
          [0.00175, 0.00133, 0.00115, 0.00082, 0.00036],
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
    const ySw = 0.034 + i * 0.002;
    for (const side of [-1, 1]) {
      const g = buildFinBladeGeometry(5, 3, (u, v) => {
        const w = 0.0065 * Math.sin(0.34 + u*2.7);
        return [side * w * 0.5, -u * 0.022, -u * 0.019 + (v-0.5)*2*w];
      });
      g.rotateZ(side * 0.16);
      g.translate(side * 0.008, ySw, zSw);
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

function buildShrimpMesh(species: 'shrimp' | 'blueShrimp' | 'cleaner', scale: number, creatureId: string) {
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
  antL.position.set(-0.006, 0.060, 0.085);
  antL.userData.skipOutline = true;
  root.add(antL);

  const antR = new THREE.Mesh(assets.antRGeo, assets.antMat);
  antR.position.set(0.006, 0.060, 0.085);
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
  const footGeo=buildSnailFootGeometry();
  footGeo.scale(1,1.06,.91);
  const footMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, metalness: .02 });
  const probe = new THREE.Raycaster(new THREE.Vector3(.09,.018,.058), new THREE.Vector3(-1,0,0));
  const eyeX = probe.intersectObject(new THREE.Mesh(footGeo,footMat),false)[0]?.point.x ?? .018;
  cachedSnailAssets = {
    footGeo,
    shellGeo: buildRamshornShellGeometry(),
    eyeLGeo: buildTaperingTentacleGeometry(-1),
    eyeRGeo: buildTaperingTentacleGeometry(1),
    eyeDotsGeo: mergeTwoSides(new THREE.SphereGeometry(0.00225, 10, 8), eyeX, .018, .058),
    footMat,
    tentacleMat: new THREE.MeshStandardMaterial({ color: '#de6948', roughness: 0.58 }),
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
  root.add(foot);

  const shell = new THREE.Mesh(a.shellGeo, a.shellMat);
  shell.scale.set(1.31,1.54,1.48);
  shell.position.set(0, 0.055, -0.028);
  shell.rotation.set(-0.105, Math.PI, 0.035);
  root.add(shell);

  const eyeL = new THREE.Mesh(a.eyeLGeo, a.tentacleMat);
  eyeL.position.set(-0.012, 0.019, 0.057);
  eyeL.userData.skipOutline = true;
  root.add(eyeL);

  const eyeR = new THREE.Mesh(a.eyeRGeo, a.tentacleMat);
  eyeR.position.set(0.012, 0.019, 0.057);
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
  const tide: Array<IndividualMeta & ReturnType<typeof makeCritter>> = [];

  const nameIndex = emptyFaunaCounts();
  const shoals = new Map<SpeciesId, { sum: THREE.Vector3; count: number }>();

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
    new THREE.RingGeometry(0.123, 0.138, 48),
    new THREE.MeshBasicMaterial({
      color: '#fff2be',
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
    })
  );
  selectionRing.visible = false;
  selectionRing.renderOrder = 20;
  selectionRing.userData.skipOutline = true;
  group.add(selectionRing);
  let selectedId: string | null = null;

  function nextIdentity(species: SpeciesId) {
    const pool = isCritter(species) ? critters[species].names.map((name,i)=>({
      name, personality:['Inquisitive','Dreamy','Patient','Bold'][i%4]+' '+critters[species].role,
      favoriteThing:getCatalogItem(critters[species].favorite)!.name,
    })) : isGuideFish(species) ? FIELD_GUIDE[species].names.map((name,i) => ({
      name, personality: ['Bold', 'Dreamy', 'Curious', 'Gentle', 'Watchful', 'Playful'][i % 6] + ' ' + FIELD_GUIDE[species].zone + ' Explorer',
      favoriteThing: getCatalogItem(FIELD_GUIDE[species].favorite)!.name,
    })) : NAME_POOLS[species];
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

    if (isCritter(species)) {
      const rig=makeCritter(species,tide.length);
      const info=critters[species];
      const baseScale=(species==='gardenEel'&&activeHabitat&&!activeHabitat.ocean?.67:info.scale)*(.94+(tide.length%3)*.044);
      const hitMesh=makeHitSphere(rig.radius,identity.id);
      if(rig.floor) hitMesh.scale.y=rig.above*.71;
      if(info.gait==='octopus')hitMesh.scale.set(.62,.38,.62);
      if(info.gait==='shark')hitMesh.scale.set(.32,.24,1.05);
      if(info.gait==='ray')hitMesh.scale.set(species==='eagle'?.8:species==='southern'?.56:.42,.18,.44);
      if(info.gait==='moray')hitMesh.scale.set(.237,.261,1.03);
      if(info.gait==='hitch')hitMesh.scale.set(.135,.326,.163);
      hitMesh.position.y=rig.floor?rig.above*.36:0;
      rig.root.scale.setScalar(getGrowthScale(ageDays,baseScale));
      rig.root.add(hitMesh);
      const c={...rig,id:identity.id,name,personality,favoriteThing,generation,ageDays,maxLifespanDays,
        health,happiness,satiety,breedReadiness,baseScale,hitMesh,activity:info.activity};
      placeCritter(c,tide,aquascape,opts?.spawnNear);
      tide.push(c);
      pickables.push(hitMesh);
      group.add(rig.root);
      spawnBubbleBurst(c.pos.x,c.pos.y,c.pos.z,4);
      return {id:identity.id,name};
    }
    if (species !== 'shrimp' && species !== 'blueShrimp' && species !== 'cleaner' && species !== 'snail') {
      const guide = isGuideFish(species) ? FIELD_GUIDE[species] : undefined;
      const idx = fishes.length;
      const hueShift = ((idx % 5) - 2) * 0.012;
      const baseScale =
        (guide?.scale ?? (species === 'gourami' ? 1.18 : species === 'danio' ? 0.94 : species === 'corydoras' ? 0.86 : 0.9)) +
        (idx % 3) * 0.06;
      const built = buildFishMesh(species, hueShift, getGrowthScale(ageDays, baseScale), identity.id);
      pickables.push(built.hitMesh);

      const defaultY = swimHeight(species, idx);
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
            : guide ? guide.activity : species === 'danio'
              ? 'Gliding beneath the sunlit surface'
              : species === 'corydoras'
                ? 'Sifting sunlit sand with wiggling barbels'
                : species === 'gourami'
                  ? 'Exploring leaves with trailing feelers'
                  : 'Schooling calmly in mid-water',
        ...built,
        pos: startPos,
        vel: new THREE.Vector3(Math.cos(idx * 2.1) * 0.18, 0, Math.sin(idx * 2.1) * 0.18),
        radius: (species === 'angel' ? .18 : species === 'discus' || species === 'swordtail' || species === 'hatchet' ? .145 : species === 'gourami' ? .13 : .11) * baseScale,
        phase: idx * 1.43,
        swimPhase: idx * 1.9,
        speedScale:
          (guide?.speed ?? (species === 'gourami' ? 0.56 : species === 'corydoras' ? 0.78 : species === 'danio' ? 0.96 : 0.84)) +
          (idx % 4) * 0.05,
        preferredY: defaultY,
        routine:newRoutine(),
        nearbyFriends: fishes.length,
      });
      spawnBubbleBurst(startPos.x, startPos.y, startPos.z, 4);
      return { id: identity.id, name };
    }

    if (species === 'shrimp' || species === 'blueShrimp' || species === 'cleaner') {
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

      const baseScale = (species==='cleaner'?1.24:.94) + (idx % 2) * 0.12;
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
        activity: species==='cleaner'?'Inspecting a ledge':ageDays < 4 ? 'Tiny shrimplet grazing biofilm!' : 'Grazing velvet moss & biofilm',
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
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vN;
      void main() {
        vN = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vN;
      void main() {
        vec3 n = normalize(vN);
        float rim = 1.0 - smoothstep(0.08, 0.78, abs(n.z));
        float glint = smoothstep(0.88, 0.99, dot(n, normalize(vec3(-0.5,0.6,0.6))));
        vec3 tint = mix(vec3(0.20,0.62,0.70), vec3(1.0,0.98,0.82), 0.5 + 0.5*n.y);
        gl_FragColor = vec4(tint + 1.6*glint, min(1.0, 0.08 + 0.72*rim + glint));
      }`,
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
  const [disc, brush] = makeCanvas(32, 32);
  const wash = brush.createRadialGradient(16,16,0,16,16,16);
  wash.addColorStop(0, '#ffffff');
  wash.addColorStop(0.26, '#ffffffb0');
  wash.addColorStop(1, '#ffffff00');
  brush.fillStyle = wash;
  brush.fillRect(0, 0, 32, 32);
  const moteMat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(disc),
    color: '#fff6d6',
    size: 0.065,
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
    const visitor=tide.find(x=>x.id===id);
    if(visitor){out.copy(visitor.pos);return true;}
    const sn = snails.find((x) => x.id === id);
    if (sn) {
      out.copy(sn.pos);
      return true;
    }
    return false;
  }

  function evaluateFishTargetHappiness(fish: FishAgent, eco: EcosystemState): number {
    const sameSpeciesCount = shoals.get(fish.speciesId)?.count ?? 1;
    const hasHide = eco.counts.terracottaHide > 0 || eco.counts.amphora > 0;
    const hasSurfaceCover = eco.counts.frogbit > 0;
    const hasSpace = eco.bioload <= eco.capacity;

    let score = 52;
    if (isGuideFish(fish.speciesId)) {
      const f = FIELD_GUIDE[fish.speciesId];
      score += sameSpeciesCount >= f.company ? 15 : 3;
      score += eco.counts[f.favorite] ? 14 : 2;
      score += eco.oxygen >= 70 ? 7 : 1;
    } else if (fish.speciesId === 'rasbora') {
      score += sameSpeciesCount >= 5 ? 16 : 7;
      score += hasHide ? 10 : 3;
      score += eco.counts.vallisneria + eco.counts.javaFern > 0 ? 8 : 3;
    } else if (fish.speciesId === 'corydoras') {
      // Pygmy Corydoras loves smooth stones/quartz, shoal companions, and clean sand!
      score += sameSpeciesCount >= 3 ? 16 : 7;
      score += eco.counts.quartzPebbles + eco.counts.riverStone > 0 ? 11 : 4;
      score += eco.clarity >= 72 ? 9 : 4;
    } else if (fish.speciesId === 'gourami') {
      // Honey Gourami loves Amazon Frogbit overhead shade, Red Ludwigia/lush plants, and calm space!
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
    if(sh.speciesId==='cleaner')return Math.min(100,score+(eco.counts.rock+eco.counts.arch>0?23:6)+eco.clarity*.19);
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
    const c=tide.find(a=>a.id===id);
    if(c){
      const info=critters[c.speciesId];
      const favourite=getCatalogItem(info.favorite)!.name;
      const flow=info.flow<1?'Gentle':info.flow>1.5?'Surge':'Rolling';
      return {
        id,name:c.name,speciesId:c.speciesId,...SPECIES_PROFILES[c.speciesId],
        personality:c.personality,favoriteThing:c.favoriteThing,activity:c.activity,
        stage:getLifeStage(c.ageDays,c.maxLifespanDays),generation:c.generation,
        ageDays:Math.floor(c.ageDays),maxLifespanDays:Math.round(c.maxLifespanDays),
        breedReadiness:Math.round(c.breedReadiness),health:Math.round(c.health),
        happiness:Math.round(c.happiness),satiety:Math.round(c.satiety),
        preferences:[
          {label:favourite,status:eco.counts[info.favorite]?'thriving':'wants',
            detail:eco.counts[info.favorite]?'Favourite habitat present':'Add one from Grow'},
          {label:flow+' flow',status:Math.abs(info.flow-eco.current)<.48?'thriving':'neutral',
            detail:'Set the reef current in Style & Rules'},
          {label:'Salinity · '+eco.salinity.toFixed(1)+' ppt',status:eco.salinity>36.5?'wants':'thriving',
            detail:'Refresh tops up evaporated water'},
        ],
      };
    }
    const fish = fishes.find((x) => x.id === id);
    if (fish) {
      const prof = SPECIES_PROFILES[fish.speciesId];
      const sameCount = fishes.filter((x) => x.speciesId === fish.speciesId).length;
      const hasHide = eco.counts.terracottaHide > 0 || eco.counts.amphora > 0;
      const guide = isGuideFish(fish.speciesId) ? FIELD_GUIDE[fish.speciesId] : null;
      const prefs: PreferenceCheck[] = guide ? [
        {
          label: guide.company === 1 ? 'Solitary territory' : (guide.company===2?'Pair':'Shoal') + ' · ' + sameCount + '/' + guide.company,
          status: sameCount >= guide.company ? 'thriving' : 'wants',
          detail: guide.company === 1 ? 'One per aquarium' : sameCount >= guide.company ? 'In good company' : 'Welcome more of the same species',
        },
        { label: getCatalogItem(guide.favorite)!.name, status: eco.counts[guide.favorite] ? 'thriving' : 'wants',
          detail: eco.counts[guide.favorite] ? 'Favourite habitat present' : 'Add a favourite place to explore' },
        { label: 'Oxygen · ' + Math.round(eco.oxygen) + '%', status: eco.oxygen >= 70 ? 'thriving' : 'wants',
          detail: activeHabitat?.sea?'Keep oxygen above 70% with reef flow or ripples':'Keep oxygen above 70% with plants or ripples' },
      ] : fish.speciesId === 'rasbora'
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
                    ? `${tankSpec(eco.tankTier).shortName} — comfortable glide room`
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
                    detail: eco.tankTier >= 2 ? tankSpec(eco.tankTier).shortName + ' — serene centerpiece territory' : 'Prefers a Studio or larger aquarium',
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
      const prefs: PreferenceCheck[] = sh.speciesId==='cleaner'?[
        {label:'Cleaning station',status:eco.counts.rock+eco.counts.arch?'thriving':'wants',detail:'Add Coralline Rock or a Tidal Arch for a place to perch.'},
        {label:'Reef clarity',status:eco.clarity>75?'thriving':'wants',detail:'Polish the glass to clear the view.'},
        {label:'Salt balance',status:eco.salinity<=36.5?'thriving':'wants',detail:eco.salinity.toFixed(1)+' ppt · Refresh restores the reef.'},
      ]:[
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
  const heading = new THREE.Quaternion();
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
    return [...fishes.map(pack), ...shrimps.map(pack), ...snails.map(pack), ...tide.map(pack)];
  }

  function getFaunaCounts(): Record<FaunaItemId, number> {
    const counts = emptyFaunaCounts();
    for (const f of fishes) counts[f.speciesId] += 1;
    for (const sh of shrimps) counts[sh.speciesId] += 1;
    for (const animal of tide) counts[animal.speciesId]++;
    for (const sn of snails) counts[sn.speciesId] += 1;
    return counts;
  }

  function findMetaById(id: string): (IndividualMeta & { pos: THREE.Vector3 }) | undefined {
    return (
      fishes.find((x) => x.id === id) ??
      shrimps.find((x) => x.id === id) ??
      snails.find((x) => x.id === id) ??
      tide.find(x=>x.id===id)
    );
  }

  return {
    group,
    addCreature,
    oceanSubjects(){
      return tide.filter((a,i)=>a.root.visible&&(isOcean(a.speciesId)||a.speciesId==='gardenEel')&&i===tide.findIndex(b=>b.root.visible&&a.speciesId===b.speciesId));
    },
    animateStudies(time) {
      for(const animal of tide)animal.animate(time);
    },
    clearPreview() {
      // The meshes reuse the species caches. Remove only their scene instances.
      for (const animal of tide) animal.dispose?.();
      for (const list of [fishes, shrimps, snails, tide]) {
        for (const animal of list) group.remove(animal.root);
        list.length = 0;
      }
      pickables.length = 0;
      selectedId = null;
      selectionRing.visible = false;
      for (const fp of foods) { fp.active = false; fp.mesh.visible = false; }
      for (const id of Object.keys(nameIndex) as SpeciesId[]) nameIndex[id] = 0;
      bubbles.forEach((b, i) => {
        b.active = false;
        bubbleInst.setMatrixAt(i, _zeroMat);
      });
      bubbleInst.instanceMatrix.needsUpdate = true;
    },
    exportCreatures,
    getFaunaCounts,
    dropFood,
    spawnBubbleBurst,
    notifyWaterAeration(x=0,z=0) {
      for(const animal of tide){
        if(!animal.initialized||!isResident(animal.speciesId))continue;
        const d=Math.hypot(animal.home.x-x,animal.home.z-z);
        if(d<1.88)animal.alarm=1.95-.36*d+.3*Math.cos(animal.phase);
      }
      for (const f of fishes) {
        const dist=Math.hypot(f.pos.x-x,f.pos.z-z);
        if(dist<1.48&&WATER_Y-f.pos.y<1.17){
          const dart=.23*(1-dist/1.48)/Math.max(.1,dist);
          f.vel.x+=dart*(f.pos.x-x);
          f.vel.z+=dart*(f.pos.z-z);
          f.vel.y-=.144;
        }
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
      if(tide.length){out.copy(tide[0].pos);return true;}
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
      // Give the chosen resident the first morsel at its own depth.
      // The two extras drift down normally and can be shared.
      meta.satiety=Math.min(100,meta.satiety+28);
      meta.happiness=Math.min(100,meta.happiness+5);
      spawnBubbleBurst(meta.pos.x,meta.pos.y,meta.pos.z,3);
      const visitor=tide.find(c=>c.id===id);
      if(visitor)visitor.feeding=1.25;
      dropFood(meta.pos.x, meta.pos.z, 2);
      return true;
    },
    getAverageHappiness() {
      const totalCount = fishes.length + shrimps.length + snails.length + tide.length;
      if (totalCount === 0) return 80;
      let sum = 0;
      for (const f of fishes) sum += f.happiness;
      for (const sh of shrimps) sum += sh.happiness;
      for (const c of tide) sum += c.happiness;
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

          if (activeHabitat) f.pos.x = THREE.MathUtils.clamp(f.pos.x + (activeHabitat.flow - .65)*clampedDt*.055,
            -INNER_HALF_W+.08,INNER_HALF_W-.08);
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

      if(tide.length)updateTide(tide,aquascape,foods,eco,clampedDt,fishes);

      // 2. Update Fish (Solid Collisions + Silky Smooth Accumulated Fins!)
      // Each species follows its own centre of mass through the water column.
      for (const school of shoals.values()) { school.count = 0; school.sum.setScalar(0); }
      for (const f of fishes) {
        let school = shoals.get(f.speciesId);
        if (!school) shoals.set(f.speciesId, school = { sum: new THREE.Vector3(), count: 0 });
        school.sum.add(f.pos);
        school.count++;
      }
      for (const school of shoals.values()) if (school.count) school.sum.divideScalar(school.count);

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
          fish.routine.pitch=0;
          fish.activity = 'Closing in on a morsel';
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
          const habit=fish.routine;
          forage(habit,fish.speciesId,fish.pos,tmpVec,aquascape,time,fish.phase,eco.current,fish.preferredY,fish.baseScale);
          steer.addScaledVector(tmpVec.sub(fish.pos),habit.drive);
          steer.addScaledVector(fish.vel,-habit.drag);
          if(habit.company){
            const school=shoals.get(fish.speciesId)!;
            tmpVec.subVectors(school.sum,fish.pos);
            steer.addScaledVector(tmpVec,habit.company);
          }

          let friends = 0;
          for (let j = 0; j < fishes.length; j++) {
            if (i === j) continue;
            const other = fishes[j];
            const dist = fish.pos.distanceTo(other.pos);
            if (dist < 1.15 && fish.speciesId === other.speciesId) friends++;
            if (dist < 0.34 && dist > 0.001) {
              tmpVec.subVectors(fish.pos, other.pos).normalize();
              steer.addScaledVector(tmpVec, (0.34 - dist) * 2.4);
            }
            if (dist < 0.72 && other.speciesId === fish.speciesId) {
              steer.addScaledVector(other.vel,habit.company*.65);
            }
          }
          fish.nearbyFriends = friends;

          fish.activity=habit.activity||(friends>=2?'Turning with the shoal':'Exploring open water');
        }

        // Move small reef fish clear of the oncoming head and sweeping
        // tail, without treating the empty water above a ray as a solid.
        if(activeHabitat?.ocean)for(const other of tide){
          const kind=critters[other.speciesId].gait;
          if(kind!=='shark'&&kind!=='ray'&&kind!=='moray')continue;
          const scale=other.root.scale.x;
          const ray=kind==='ray';
          if(kind==='moray'&&other.initialized){
            _push.subVectors(fish.pos,other.home);
            const dir=_closest.set(0,0,1).applyQuaternion(other.root.quaternion);
            const u=THREE.MathUtils.clamp(_push.dot(dir),-1.26*scale,.24*scale);
            _push.addScaledVector(dir,-u);
            _push.y-=.32*scale;
            const d=_push.length();
            const clearance=.95*scale+fish.radius;
            if(d<clearance&&d>.0001)steer.addScaledVector(_push,(clearance-d)*8.5/d);
          }
          if(fish.pos.distanceToSquared(other.pos)>(scale*1.63+.76)**2)continue;
          _push.subVectors(fish.pos,other.pos);
          const dir=_closest.set(0,0,1).applyQuaternion(other.root.quaternion);
          const along=THREE.MathUtils.clamp(_push.dot(dir),-.79*scale,(ray?.32:1.13)*scale);
          _push.addScaledVector(dir,-along);
          const dist=_push.length();
          const avoid=scale*(ray?.56:.31)+fish.radius+.42;
          if(dist<avoid&&dist>.0001)steer.addScaledVector(_push,(avoid-dist)*6.7/dist);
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
        const minY = sandHeightAt(fish.pos.x, fish.pos.z) + (fish.speciesId === 'corydoras' || fish.speciesId === 'panda' || fish.speciesId === 'mandarin' || fish.speciesId === 'ram' ? 0.14 : 0.30);
        const maxY = WATER_Y - (fish.speciesId==='gourami'||fish.speciesId==='betta'?.138:.212);
        if (fish.pos.y < minY) steer.y += 2.1;
        if (fish.pos.y > maxY) steer.y -= 2.1;

        fish.vel.addScaledVector(steer, clampedDt);

        const speedMod = nearestFood
          ? 1.45
          : fish.routine.pace*(.93+.07*Math.sin(time*.55+fish.phase*1.7));
        const maxSpeed = 0.38 * fish.speedScale * speedMod;
        const minSpeed = .035 * fish.speedScale * speedMod;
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
          (fish.speciesId==='cardinal' || fish.speciesId==='anthias' ? .263 : fish.speciesId === 'swordtail' ? .28 : fish.speciesId === 'guppy' ? .235 : .215) * fSc,
          (isReefFish(fish.speciesId) ? marineRadius[fish.speciesId] : fish.speciesId === 'angel' || fish.speciesId === 'discus' ? .131 :
            fish.speciesId === 'betta' || fish.speciesId === 'skirt' || fish.speciesId === 'threadfin' || fish.speciesId === 'ram' ||
            fish.speciesId === 'hatchet' || fish.speciesId === 'tiger' || fish.speciesId === 'shark' ? .105 :
            fish.speciesId === 'gourami' ? .078 : .068) * fSc,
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
          // Maintain a level keel while turning at low horizontal speed.
          const pitchLimit = .41 * Math.hypot(tmpVec.x,tmpVec.z);
          tmpVec.y = THREE.MathUtils.clamp(tmpVec.y, -pitchLimit, pitchLimit);
          if (tmpVec.lengthSq()<1e-7) tmpVec.set(0,0,1).applyQuaternion(fish.root.quaternion);
          lookTarget.copy(fish.pos).add(tmpVec);
          basisMat.lookAt(lookTarget, fish.pos, THREE.Object3D.DEFAULT_UP);
          const targetQuat = heading.setFromRotationMatrix(basisMat);
          fish.root.quaternion.slerp(targetQuat, Math.min(1, clampedDt * 5.2));
        }

        const fSc = getGrowthScale(fish.ageDays, fish.baseScale);
        _fwd.set(0, 0, 1).applyQuaternion(fish.root.quaternion).normalize();
        resolveElongatedCollision(
          fish.pos,
          fish.vel,
          _fwd,
          0.145 * fSc,
          (fish.speciesId==='cardinal' || fish.speciesId==='anthias' ? .263 : fish.speciesId === 'swordtail' ? .28 : fish.speciesId === 'guppy' ? .235 : .215) * fSc,
          (isReefFish(fish.speciesId) ? marineRadius[fish.speciesId] : fish.speciesId === 'angel' || fish.speciesId === 'discus' ? .131 :
            fish.speciesId === 'betta' || fish.speciesId === 'skirt' || fish.speciesId === 'threadfin' || fish.speciesId === 'ram' ||
            fish.speciesId === 'hatchet' || fish.speciesId === 'tiger' || fish.speciesId === 'shark' ? .105 :
            fish.speciesId === 'gourami' ? .078 : .068) * fSc,
          0,
          colliders,
          true,
          true,
          0.03
        );
        // Long pelvic feelers trail below a gourami's belly, beyond the
        // three axial collision samples. Keep their tips off the substrate.
        if (fish.speciesId === 'angel') {
          for (const sign of [-1,1]) {
            _sample.set(0,.175*sign,-.038).multiplyScalar(fSc).applyQuaternion(fish.root.quaternion).add(fish.pos);
            pushSampleOutOfColliders(_sample,fish.pos,fish.vel,.052*fSc,colliders,true,true,.015);
          }
        }
        if (fish.speciesId==='gourami' || fish.speciesId==='angel') {
          _sample.set(0,-.163,.006).multiplyScalar(fSc).applyQuaternion(fish.root.quaternion).add(fish.pos);
          pushSampleOutOfColliders(_sample,fish.pos,fish.vel,.037*fSc,colliders,true,true,.01);
        }
        fish.root.position.copy(fish.pos);

        const speed = fish.vel.length();
        fish.swimPhase += clampedDt * (2.1 + 2.6 * fish.speedScale + speed * 7.2);
        const wig = Math.sin(fish.swimPhase);

        fish.tailPivot.rotation.y = wig * (.066 + Math.min(.273,speed*.74));
        fish.bodyPivot.rotation.x=THREE.MathUtils.damp(fish.bodyPivot.rotation.x,fish.routine.pitch,8,clampedDt);
        fish.bodyPivot.rotation.y = Math.sin(fish.swimPhase-1.22)*(.028+speed*.05);
        const scull = Math.sin(fish.swimPhase*.68+.62)*(.232-.118*speed);
        fish.leftFin.rotation.y = scull;
        fish.rightFin.rotation.y = -scull;
        fish.leftFin.rotation.z = Math.sin(fish.swimPhase * 0.68) * 0.18;
        fish.rightFin.rotation.z = -Math.sin(fish.swimPhase * 0.68) * 0.18;
        if (fish.feelers) {
          const isCory = fish.speciesId === 'corydoras' || fish.speciesId === 'panda';
          for (let fi = 0; fi < fish.feelers.length; fi++) {
            const fl = fish.feelers[fi];
            if (isCory) {
              // Adorable rapid barbel wiggle as Pygmy Cory sifts the sand!
              fl.rotation.x = Math.sin(time * 9.5 + fish.phase + fi * 1.4) * 0.16;
              fl.rotation.y = Math.cos(time * 7.2 + fish.phase + fi) * 0.12;
            } else {
              // Graceful languid trailing sweep of Honey Gourami pelvic feelers!
              fl.rotation.x = .31 + speed*.48 + Math.sin(time * 2.4 + fish.phase + fi * 1.7) * .24;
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
        const cleaner=sh.speciesId==='cleaner';
        const client=cleaner&&fishes.find(f=>f.pos.distanceToSquared(sh.pos)<.46);
        sh.antL.rotation.y = Math.sin(time * (client?6.1:2.2) + sh.phase) * (client?.29:.15);
        sh.antR.rotation.y = -Math.sin(time * (client?5.5:2) + sh.phase + .8) * (client?.26:.15);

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
          sh.activity = cleaner?(client?'Waving antennae at a passing fish':'Waiting at a cleaning station'):
            sh.ageDays < 4 ? 'Tiny shrimplet grazing velvet moss!' : 'Grazing velvet moss & biofilm';
          sh.timer -= clampedDt*(cleaner?(client?0:.18):1);
          sh.legPhase += clampedDt * 11.5;
          sh.legsGroup.position.y = Math.sin(sh.legPhase) * 0.0025;

          const anchor = perches[sh.currentPerch % perches.length];
          const nudgeX = Math.sin(time * 0.55 + sh.phase) * 0.014;
          const nudgeZ = Math.cos(time * 0.48 + sh.phase) * 0.012;
          if(client){
            const target=Math.atan2(client.pos.x-sh.pos.x,client.pos.z-sh.pos.z);
            sh.yaw+=Math.atan2(Math.sin(target-sh.yaw),Math.cos(target-sh.yaw))*clampedDt*2.74;
          }
          const curYaw = sh.yaw + Math.sin(time * 0.38 + sh.phase) * (client?.027:.24);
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
          sh.activity = sh.speciesId==='cleaner'?'Heading to a new cleaning station':'Swim-hopping to a fresh moss patch';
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
        const rasp=(.5+.5*Math.sin(time*.73+sn.angle*2))**3;
        sn.angle += sn.speed * clampedDt * (.18+.81*(1-rasp));
        sn.activity=rasp>.53?'Rasping a patch of biofilm':sn.mode==='stone'?'Grazing along a stone':'Gliding across the inside of the glass';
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

      let reservedLoad = eco.bioload;
      // In the planted aquariums leave a reserve of food for the existing
      // grazing colony. Account for siblings queued in the same frame.
      let grazingRoom = activeHabitat ? eco.grazingRoom : Infinity;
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
            tide.find(a=>a.id===c.id)?.dispose?.();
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
          const demand = grazerDemand(c.speciesId);
          const hasCapacity = demand <= grazingRoom && reservedLoad + faunaLoad(c.speciesId) <= eco.capacity + .0001 &&
            sameSpeciesCount < speciesMaxCount(c.speciesId);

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
              reservedLoad += faunaLoad(c.speciesId);
              grazingRoom -= demand;
              spTotal[c.speciesId] = sameSpeciesCount + 1;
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

      const maxCapForSpecies = (sp: SpeciesId) => getEffectiveMaxCount(getCatalogItem(sp)!, eco.tankTier);
      if (eco.hasStarted) {
        stepLifecycle(fishes, maxCapForSpecies);
        stepLifecycle(shrimps, maxCapForSpecies);
        stepLifecycle(snails, maxCapForSpecies);
        if(tide.length)stepLifecycle(tide,maxCapForSpecies);
      }

      // 5. Selection Halo Ring
      if (selectedId && getIndividualPosition(selectedId, selPos)) {
        selectionRing.visible = true;
        selectionRing.position.copy(selPos);
        const animal = tide.find(c => c.id === selectedId);
        const size = animal ? (animal.radius * animal.root.scale.x + .038) / .123 : 1;
        selectionRing.scale.setScalar(size * (1 + Math.sin(time * 3.8) * .04));
        selectionRing.rotation.x = animal?.glass ? 0 : Math.PI * .5;
        if (animal && !animal.glass) {
          selectionRing.position.y += animal.floor ? .029 : -animal.below * animal.root.scale.x * .86;
        }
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
      moteMat.opacity = eco.hasStarted ? Math.min(0.62, 0.25 + (eco.algae / 100) * 0.4) : 0.42;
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
        f.preferredY = swimHeight(f.speciesId, i);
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
