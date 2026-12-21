import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createSoundscape } from './audio/soundscape';
import { CatalogItem, FaunaItemId, PlaceableItemId, getCatalogItem } from './game/catalog';
import { EcosystemState, PlacedItemRecord, createEcosystemEngine } from './game/ecosystem';
import { PlantSpeciesId, buildPlantSnapshot } from './game/plants';
import { createInkPipeline } from './post/inkPipeline';
import { createAquascape } from './scene/aquascape';
import { createCozyCat } from './scene/cat';
import {
  CAMERA_PRESETS,
  INNER_HALF_D,
  INNER_HALF_W,
  MOODS,
  MoodId,
  TankTier,
  WATER_Y,
  sandHeightAt,
  setTankDimensionsForTier,
} from './scene/constants';
import { SavedCreatureRecord, createCreatures } from './scene/creatures';
import { createDecorSystem } from './scene/decor';
import { WindowSceneId, createEnvironment } from './scene/environment';
import { showExhibit } from './scene/exhibit';
import { disposeSubtreeGeometries } from './scene/mergeUtils';
import { createOutsideWorld } from './scene/outsideWorld';
import { createTankGlass } from './scene/tank';
import { createWaterSystem } from './scene/water';
import { createHud } from './ui/hud';

const SAVE_KEY = 'stillwater_save_v1';

interface StillwaterSave {
  eco: Partial<EcosystemState>;
  creatures: SavedCreatureRecord[];
  mood?: MoodId;
  windowScene?: WindowSceneId;
}

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

// Renderer (optimized DPR cap + 1024 soft shadows updated every 2nd frame for smooth 60 FPS)
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Scene & Camera
const scene = new THREE.Scene();
scene.background = new THREE.Color(MOODS.afternoon.bgColor);
scene.fog = new THREE.Fog(MOODS.afternoon.fogColor, 16.0, 54.0);

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 90);
camera.position.copy(CAMERA_PRESETS.diorama.position);

const controls = new OrbitControls(camera, canvas);
controls.target.copy(CAMERA_PRESETS.diorama.target);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = true;
controls.panSpeed = 0.6;
controls.minDistance = 1.5;
controls.maxDistance = 8.4;
controls.minPolarAngle = 0.16;
controls.maxPolarAngle = Math.PI * 0.482;
controls.update();

// Lighting Rig
const sunLight = new THREE.DirectionalLight(MOODS.afternoon.sunColor, MOODS.afternoon.sunIntensity);
sunLight.position.set(...MOODS.afternoon.sunPos);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 1.0;
sunLight.shadow.camera.far = 18.0;
sunLight.shadow.camera.left = -4.2;
sunLight.shadow.camera.right = 4.2;
sunLight.shadow.camera.top = 4.2;
sunLight.shadow.camera.bottom = -4.2;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const hemiLight = new THREE.HemisphereLight(
  MOODS.afternoon.hemiSky,
  MOODS.afternoon.hemiGround,
  MOODS.afternoon.hemiIntensity
);
scene.add(hemiLight);

const fillLight = new THREE.DirectionalLight(MOODS.afternoon.fillColor, MOODS.afternoon.fillIntensity);
fillLight.position.set(-4.5, 2.8, 3.2);
scene.add(fillLight);

// World & Ecosystem
const soundscape = createSoundscape();
const eco = createEcosystemEngine();

const envRig = createEnvironment();
scene.add(envRig.group);

const outsideWorld = createOutsideWorld();
scene.add(outsideWorld.group);

const catRig = createCozyCat();
scene.add(catRig.group);
const catFishTarget = new THREE.Vector3();

const waterRig = createWaterSystem();
scene.add(waterRig.group);

const aquascapeRig = createAquascape(waterRig);
scene.add(aquascapeRig.group);

const decorRig = createDecorSystem(aquascapeRig, waterRig);
scene.add(decorRig.group);

let currentMood: MoodId = 'afternoon';
let currentWindowScene: WindowSceneId = 'garden';
let selectedCreatureId: string | null = null;
let selectedPlantId: PlantSpeciesId | null = null;
let selectedPlacedIndex: number | null = null;
let selectedDecorItem: CatalogItem | null = null;
let followSelected = false;
const followPos = new THREE.Vector3();

// Placeholder reference for toast notifications inside lifecycle callbacks
let notifyToast: (msg: string) => void = () => {};
let clearCardIfSelected: (id: string) => void = () => {};

const creaturesRig = createCreatures(aquascapeRig, waterRig, {
  onBirth(evt) {
    const msg = `${evt.parentName} welcomed ${evt.babyName} (${evt.speciesName}, Gen ${evt.generation})`;
    eco.onCreatureBirth(evt.speciesId, msg);
    soundscape.playChime();
    notifyToast(`✿ ${msg}!`);
    saveGameNow();
  },
  onPassed(evt) {
    const msg =
      evt.reason === 'age'
        ? `${evt.name} passed peacefully of old age (Gen ${evt.generation}, ${evt.ageDays}d)`
        : `${evt.name} passed from poor tank health`;
    eco.onCreaturePassed(evt.speciesId, evt.reason, msg);
    clearCardIfSelected(evt.id);
    if (evt.reason === 'age') {
      notifyToast(msg);
    } else {
      notifyToast(`${evt.name} passed from poor tank health — check your Water Test Strip`);
    }
    saveGameNow();
  },
});
scene.add(creaturesRig.group);

const tankRig = createTankGlass();
scene.add(tankRig.group);

const inkPipeline = createInkPipeline(renderer, window.innerWidth, window.innerHeight, dpr);

// ---------------------------------------------------------------------------
// Interactive Free 3D Placement & Orientation State
// ---------------------------------------------------------------------------
interface ActivePlacement {
  item: CatalogItem;
  isFreeStarter: boolean;
  movingOriginal?: { record: PlacedItemRecord; index: number };
  ghost: THREE.Group;
  x: number;
  z: number;
  rotY: number;
  footprint: number;
  surfaceOnly: boolean;
  valid: boolean;
}

let activePlacement: ActivePlacement | null = null;
const _ghostBox = new THREE.Box3();
const _paddedGhostBox = new THREE.Box3();

function boxesOverlapXZ(a: THREE.Box3, b: THREE.Box3): boolean {
  return a.min.x < b.max.x && a.max.x > b.min.x && a.min.z < b.max.z && a.max.z > b.min.z;
}

function checkOverlapWithExisting(ghostBox: THREE.Box3, surfaceOnly: boolean): boolean {
  _paddedGhostBox.copy(ghostBox);
  // Small clean margin so neighboring silhouettes never kiss or clip during sway/bobbing
  const pad = surfaceOnly ? 0.03 : 0.015;
  _paddedGhostBox.min.x -= pad;
  _paddedGhostBox.max.x += pad;
  _paddedGhostBox.min.z -= pad;
  _paddedGhostBox.max.z += pad;

  for (const placed of aquascapeRig.placedBoxes) {
    if (surfaceOnly === placed.surfaceOnly) {
      if (boxesOverlapXZ(_paddedGhostBox, placed.box)) return true;
    } else {
      // Surface Frogbit may float peacefully over low floor decor, but never clip tall stems/spires
      if (_paddedGhostBox.intersectsBox(placed.box)) return true;
    }
  }
  return false;
}

/**
 * Computes the EXACT rotated 3D world-space Box3 of the placement ghost's body mesh
 * and clamps (x, z) strictly inside all 4 inner glass walls — ZERO clipping at ANY angle!
 */
function syncGhostTransform() {
  if (!activePlacement) return;
  const ap = activePlacement;
  const wallMargin = ap.surfaceOnly || ap.item.category === 'plants' ? 0.085 : 0.055;
  const minBoundX = -INNER_HALF_W + wallMargin;
  const maxBoundX = INNER_HALF_W - wallMargin;
  const minBoundZ = -INNER_HALF_D + wallMargin;
  const maxBoundZ = INNER_HALF_D - wallMargin;

  // Initial position + exact rotated bounding-box clamp pass
  const y0 = ap.surfaceOnly ? WATER_Y + 0.008 : sandHeightAt(ap.x, ap.z);
  ap.ghost.position.set(ap.x, y0, ap.z);
  ap.ghost.rotation.y = ap.rotY;
  ap.ghost.updateMatrixWorld(true);

  const bodyObj = (ap.ghost.userData.bodyObj as THREE.Object3D | undefined) ?? ap.ghost;
  _ghostBox.setFromObject(bodyObj);

  if (_ghostBox.min.x < minBoundX) ap.x += minBoundX - _ghostBox.min.x;
  if (_ghostBox.max.x > maxBoundX) ap.x -= _ghostBox.max.x - maxBoundX;
  if (_ghostBox.min.z < minBoundZ) ap.z += minBoundZ - _ghostBox.min.z;
  if (_ghostBox.max.z > maxBoundZ) ap.z -= _ghostBox.max.z - maxBoundZ;

  // Final height & matrix update after clamping
  const y1 = ap.surfaceOnly ? WATER_Y + 0.008 : sandHeightAt(ap.x, ap.z);
  ap.ghost.position.set(ap.x, y1, ap.z);
  ap.ghost.rotation.y = ap.rotY;
  ap.ghost.updateMatrixWorld(true);
  _ghostBox.setFromObject(bodyObj);

  // Check exact 3D Box3 overlap against ALL placed plants & ornaments and tint ghost red if colliding
  const blocked = checkOverlapWithExisting(_ghostBox, ap.surfaceOnly);
  ap.valid = !blocked;
  const gMat = ap.ghost.userData.ghostMat as THREE.MeshStandardMaterial | undefined;
  const rMat = ap.ghost.userData.ringMat as THREE.MeshBasicMaterial | undefined;
  if (gMat) {
    gMat.color.set(blocked ? '#f5b8ae' : '#e8f5d8');
    gMat.emissive.set(blocked ? '#c93c28' : '#77b86a');
  }
  if (rMat) {
    rMat.color.set(blocked ? '#ff8a7a' : '#fff4c4');
  }
}

function beginPlacement(
  item: CatalogItem,
  isFreeStarter: boolean,
  movingOriginal?: { record: PlacedItemRecord; index: number }
) {
  cancelPlacement(true);
  const ghost = decorRig.createGhostPreview(item.id as PlaceableItemId);
  scene.add(ghost);

  const footprint = item.footprintRadius ?? 0.2;
  const surfaceOnly = Boolean(item.surfaceOnly);
  activePlacement = {
    item,
    isFreeStarter,
    movingOriginal,
    ghost,
    x: movingOriginal ? movingOriginal.record.x : 0,
    z: movingOriginal ? movingOriginal.record.z : 0,
    rotY: movingOriginal ? movingOriginal.record.rotY : 0,
    footprint,
    surfaceOnly,
    valid: true,
  };
  syncGhostTransform();
  controls.enableZoom = false; // Scroll wheel rotates the placement ghost while placing!
  hud.setPlacementMode(true, movingOriginal ? `Moving ${item.name}` : item.name);
  hud.showToast(`Move over the tank to position · Q/E or Scroll to rotate · Click to place`);
}

function releaseGhost(ghost: THREE.Group) {
  ghost.removeFromParent();
  disposeSubtreeGeometries(ghost);
  ghost.userData.ghostMat.dispose();
  ghost.userData.ringMat.dispose();
}

function cancelPlacement(silent = false) {
  if (!activePlacement) return;
  releaseGhost(activePlacement.ghost);
  if (activePlacement.movingOriginal) {
    // Restore moved item to its previous spot cleanly
    const { record, index } = activePlacement.movingOriginal;
    eco.state.placedItems.splice(index, 0, record);
    eco.state.counts[record.id] += 1;
    decorRig.clearAndRebuild(eco.state.placedItems);
  } else if (!activePlacement.isFreeStarter) {
    eco.refundPlacement(activePlacement.item);
  }
  const wasStarter = activePlacement.isFreeStarter;
  const wasMoving = Boolean(activePlacement.movingOriginal);
  activePlacement = null;
  controls.enableZoom = true;
  hud.setPlacementMode(false);
  if (wasStarter && !eco.state.hasStarted) {
    setExhibit(true);
  } else if (!silent) {
    hud.showToast(wasMoving ? 'Move cancelled — restored to previous spot' : 'Placement cancelled');
  }
  hud.refreshEcosystem(eco);
}

function confirmPlacement() {
  if (!activePlacement) return;
  syncGhostTransform();
  if (!activePlacement.valid) {
    hud.showToast('Too close to another plant or ornament — move slightly to clear space');
    return;
  }
  const { item, isFreeStarter, movingOriginal, x, z, rotY } = activePlacement;
  releaseGhost(activePlacement.ghost);
  activePlacement = null;
  controls.enableZoom = true;

  const newIndex = eco.state.placedItems.length;
  const pos = decorRig.placeItemAt(item.id as PlaceableItemId, x, z, rotY, true, newIndex);
  const record: PlacedItemRecord = { id: item.id as PlaceableItemId, x, z, rotY };

  if (isFreeStarter) {
    eco.markStarterPlaced(record);
    hud.setStarterVisible(false);
    hud.showToast(`Placed ${item.name}! Biofilm & Vitality are beginning to grow.`);
  } else if (movingOriginal) {
    eco.recordPlacedItem(record);
    hud.showToast(`Moved ${item.name}!`);
  } else {
    eco.recordPlacedItem(record);
    hud.showToast(`Placed ${item.name}!`);
  }

  soundscape.playPlace();
  if (pos) {
    creaturesRig.spawnBubbleBurst(pos.x, Math.min(1.75, pos.y + 0.25), pos.z, 7);
    waterRig.triggerRipple(pos.x, pos.z, 0.8);
  }
  renderer.shadowMap.needsUpdate = true;
  hud.setPlacementMode(false);
  hud.refreshEcosystem(eco);
  saveGameNow();
}

// ---------------------------------------------------------------------------
// Save & Restore Persistence
// ---------------------------------------------------------------------------
function saveGameNow() {
  if (!eco.state.hasStarted) return;
  try {
    const payload: StillwaterSave = {
      eco: eco.toSaveData(),
      creatures: creaturesRig.exportCreatures(),
      mood: currentMood,
      windowScene: currentWindowScene,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private-mode issues
  }
}

function applyTankTier(tier: TankTier, animateCamera: boolean) {
  const spec = setTankDimensionsForTier(tier);

  // 1. Physically rebuild sandbed, water volume/sunbeams, glass vessel & architectural gallery surround!
  aquascapeRig.rebuildForTier();
  waterRig.rebuildForTier();
  tankRig.setTier(tier);
  envRig.setTankTier(tier);

  // 2. Keep Potato's rug neatly clear of the expanded panoramic & full-wall glass without touching cat.ts!
  if (tier === 1) {
    catRig.group.position.set(0, 0, 0);
  } else if (tier === 2) {
    catRig.group.position.set(0.85, 0, 0.25);
  } else {
    catRig.group.position.set(0.45, 0, 1.32);
  }

  // 3. Re-seat all placed plants & ornaments on the expanded terrain/water surface & expand creature bounds!
  decorRig.clearAndRebuild(eco.state.placedItems);
  creaturesRig.onTankTierChanged(tier);

  // 4. Expand OrbitControls & Sun Shadow Camera frustum to cover the full 8.4m wall tank crisply!
  controls.maxDistance = spec.maxCamDist;
  frameVessel();
  sunLight.shadow.camera.left = -spec.shadowHalfExtent;
  sunLight.shadow.camera.right = spec.shadowHalfExtent;
  sunLight.shadow.camera.top = spec.shadowHalfExtent;
  sunLight.shadow.camera.bottom = -spec.shadowHalfExtent;
  sunLight.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate = true;

  // 5. Frame the breathtaking newly expanded vessel!
  const preset = CAMERA_PRESETS[CAM_CYCLE[camCycleIndex]?.key ?? 'diorama'] ?? CAMERA_PRESETS.diorama;
  if (animateCamera) {
    camCycleIndex = 0;
    followSelected = false;
    targetCamPos.copy(CAMERA_PRESETS.diorama.position);
    targetOrbit.copy(CAMERA_PRESETS.diorama.target);
    cameraLerpActive = true;
    hud.setCameraLabel('Diorama');
  } else {
    camera.position.copy(preset.position);
    controls.target.copy(preset.target);
    controls.update();
  }
}

function tryLoadSavedGame(): boolean {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as StillwaterSave;
    if (!parsed || !parsed.eco || !parsed.eco.hasStarted) return false;

    eco.loadSaveData(parsed.eco);
    // Apply saved tank tier dimensions BEFORE placing saved items so wider Tier 2/3 placements stay in bounds!
    setTankDimensionsForTier(eco.state.tankTier);
    aquascapeRig.rebuildForTier();
    waterRig.rebuildForTier();
    tankRig.setTier(eco.state.tankTier);
    envRig.setTankTier(eco.state.tankTier);
    if (Array.isArray(parsed.eco.placedItems)) {
      for (const rec of parsed.eco.placedItems) {
        // Re-clamp saved placements strictly inside glass walls AND resolve any legacy overlap!
        const tmpGhost = decorRig.createGhostPreview(rec.id);
        const surf = rec.id === 'frogbit';
        const meta = getCatalogItem(rec.id);
        const wm = surf || meta?.category === 'plants' ? 0.085 : 0.055;
        const bObj = (tmpGhost.userData.bodyObj as THREE.Object3D | undefined) ?? tmpGhost;

        const clampPos = (tx: number, tz: number) => {
          const y0 = surf ? WATER_Y + 0.008 : sandHeightAt(tx, tz);
          tmpGhost.position.set(tx, y0, tz);
          tmpGhost.rotation.y = rec.rotY;
          tmpGhost.updateMatrixWorld(true);
          _ghostBox.setFromObject(bObj);
          let nx = tx;
          let nz = tz;
          if (_ghostBox.min.x < -INNER_HALF_W + wm) nx += -INNER_HALF_W + wm - _ghostBox.min.x;
          if (_ghostBox.max.x > INNER_HALF_W - wm) nx -= _ghostBox.max.x - (INNER_HALF_W - wm);
          if (_ghostBox.min.z < -INNER_HALF_D + wm) nz += -INNER_HALF_D + wm - _ghostBox.min.z;
          if (_ghostBox.max.z > INNER_HALF_D - wm) nz -= _ghostBox.max.z - (INNER_HALF_D - wm);
          const y1 = surf ? WATER_Y + 0.008 : sandHeightAt(nx, nz);
          tmpGhost.position.set(nx, y1, nz);
          tmpGhost.updateMatrixWorld(true);
          _ghostBox.setFromObject(bObj);
          return { x: nx, z: nz };
        };

        let chosen = clampPos(rec.x, rec.z);
        if (checkOverlapWithExisting(_ghostBox, surf)) {
          // Spiral search for nearest clip-free location
          outer: for (let ring = 1; ring <= 8; ring++) {
            const rad = ring * 0.14;
            for (let a = 0; a < 12; a++) {
              const ang = (a / 12) * Math.PI * 2;
              const cand = clampPos(rec.x + Math.cos(ang) * rad, rec.z + Math.sin(ang) * rad);
              if (!checkOverlapWithExisting(_ghostBox, surf)) {
                chosen = cand;
                break outer;
              }
            }
          }
        }

        releaseGhost(tmpGhost);
        const cleanRec: PlacedItemRecord = { id: rec.id, x: chosen.x, z: chosen.z, rotY: rec.rotY };
        const idx = eco.state.placedItems.length;
        decorRig.placeItemAt(cleanRec.id, cleanRec.x, cleanRec.z, cleanRec.rotY, false, idx);
        eco.recordPlacedItem(cleanRec);
      }
    }
    if (Array.isArray(parsed.creatures)) {
      for (const cr of parsed.creatures) {
        creaturesRig.addCreature(cr.speciesId, cr);
      }
      eco.syncFaunaCounts(creaturesRig.getFaunaCounts());
    }
    if (parsed.mood && MOODS[parsed.mood]) {
      applyMood(parsed.mood);
    }
    if (parsed.windowScene) {
      applyWindowScene(parsed.windowScene, true);
    }
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Camera Presets & Moods
// ---------------------------------------------------------------------------
const CAM_CYCLE: Array<{ key: string; label: string }> = [
  { key: 'diorama', label: 'Diorama' },
  { key: 'room', label: 'Cozy Room' },
  { key: 'shrimp', label: 'Close-Up' },
  { key: 'fish', label: 'Mid-Water' },
  { key: 'top', label: 'Surface' },
];
let camCycleIndex = 0;
let cameraLerpActive = false;
const targetCamPos = new THREE.Vector3().copy(CAMERA_PRESETS.diorama.position);
const targetOrbit = new THREE.Vector3().copy(CAMERA_PRESETS.diorama.target);

function applyWindowScene(ws: WindowSceneId, silent = false) {
  currentWindowScene = ws;
  envRig.setWindowScene(ws);
  outsideWorld.setScene(ws);
  document.querySelectorAll<HTMLButtonElement>('.window-btn[data-window]').forEach((b) => {
    b.classList.toggle('active', b.dataset.window === ws);
  });
  if (!silent) {
    const names: Record<WindowSceneId, string> = {
      garden: 'Sunlit Garden outside the window',
      autumn: 'Autumn Maple courtyard outside',
      rain: 'Cozy Rainy Afternoon outside',
      twilight: 'Lantern Twilight dusk outside',
    };
    hud.showToast(names[ws]);
  }
}

function applyMood(moodId: MoodId) {
  currentMood = moodId;
  const m = MOODS[moodId];
  scene.background = new THREE.Color(m.bgColor);
  scene.fog = new THREE.Fog(m.fogColor, 16.0, 54.0);
  sunLight.color.set(m.sunColor);
  sunLight.intensity = m.sunIntensity;
  sunLight.position.set(...m.sunPos);
  hemiLight.color.set(m.hemiSky);
  hemiLight.groundColor.set(m.hemiGround);
  hemiLight.intensity = m.hemiIntensity;
  fillLight.color.set(m.fillColor);
  fillLight.intensity = m.fillIntensity;

  waterRig.setMood(m.waterTint, m.waterDeep, m.beamColor, m.causticColor);
  envRig.deskCausticUniforms.uColor.value.set(m.causticColor);
  envRig.lampLight.intensity = m.lampOn * 4.8;
  envRig.lampBulbMat.emissiveIntensity = 0.15 + m.lampOn * 2.4;

  eco.setMoodLight(moodId);
  inkPipeline.setParams({ warmth: m.warmth, inkColor: m.inkColor });
  renderer.shadowMap.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Minimalistic HUD Binding
// ---------------------------------------------------------------------------
const hud = createHud(eco, {
  onChooseStarter(id) {
    const item = getCatalogItem(id);
    if (!item) return;
    setExhibit(false);
    beginPlacement(item, true);
  },
  onFeed() {
    creaturesRig.dropFood((Math.random() - 0.5) * 0.65, (Math.random() - 0.5) * 0.65, 5);
    eco.onActiveFeed();
    soundscape.playFeed();
  },
  onRipple() {
    const rx = (Math.random() - 0.5) * 0.9;
    const rz = (Math.random() - 0.5) * 0.9;
    waterRig.triggerRipple(rx, rz, 1.15);
    creaturesRig.spawnBubbleBurst(rx, 1.55, rz, 6);
    creaturesRig.notifyWaterAeration();
    eco.onActiveRipple();
    soundscape.playRipple();
  },
  onPolish() {
    const res = eco.onActivePolish();
    tankRig.triggerPolishShimmer();
    waterRig.triggerRipple(0, 0.35, 0.7);
    creaturesRig.spawnBubbleBurst(0, 1.25, 0.4, 8);
    soundscape.playPolish();
    hud.showToast(`Polished the glass · Clarity boosted (+✦${res.vitalityGain})`);
  },
  onWaterChange() {
    const res = eco.onActiveWaterChange();
    waterRig.triggerRipple(-0.35, -0.2, 1.05);
    waterRig.triggerRipple(0.32, 0.25, 0.95);
    waterRig.triggerRipple(0.0, 0.0, 1.1);
    creaturesRig.spawnBubbleBurst(-0.2, 1.45, -0.1, 7);
    creaturesRig.spawnBubbleBurst(0.25, 1.4, 0.15, 7);
    creaturesRig.notifyWaterAeration();
    soundscape.playWaterChange();
    hud.showToast(`25% Fresh Water Refresh · Clarity & O₂ restored (+✦${res.vitalityGain})`);
  },
  onToggleSound() {
    const on = soundscape.toggle();
    hud.showToast(on ? 'Cozy water & chime sounds on' : 'Sound muted');
    return on;
  },
  onSelectCatalogItem(item) {
    if (item.category === 'fauna') {
      const wasFirstOfSpecies = eco.state.counts[item.id] === 0;
      if (!eco.purchaseFauna(item)) return;
      const welcomed = creaturesRig.addCreature(item.id as FaunaItemId);
      if (wasFirstOfSpecies) {
        eco.addJournalEntry('species', `Welcomed your first ${item.name} (${welcomed.name})!`);
        soundscape.playChime();
      } else {
        soundscape.playRipple();
      }
      selectedPlantId = null;
      selectedPlacedIndex = null;
      selectedDecorItem = null;
      selectedCreatureId = welcomed.id;
      followSelected = false;
      creaturesRig.setSelectedCreature(welcomed.id);
      hud.renderCreatureCard(creaturesRig.getCreatureSnapshot(welcomed.id, eco.state), false);
      hud.showToast(`Welcomed ${welcomed.name} (${item.name})!`);
      hud.refreshEcosystem(eco);
      saveGameNow();
    } else {
      // Plants & Ornaments enter interactive free 3D placement + rotation!
      if (!eco.spendForPlacement(item)) return;
      beginPlacement(item, false);
    }
  },
  onRotatePlacement(deltaRad) {
    if (!activePlacement) return;
    activePlacement.rotY += deltaRad;
    syncGhostTransform();
  },
  onConfirmPlacement() {
    confirmPlacement();
  },
  onCancelPlacement() {
    cancelPlacement();
  },
  onUpgradeVessel() {
    const next = eco.getNextUpgradeInfo();
    if (!next || !eco.upgradeTank()) return;
    applyTankTier(eco.state.tankTier, true);
    waterRig.triggerRipple(-INNER_HALF_W * 0.35, 0, 1.3);
    waterRig.triggerRipple(0, 0, 1.4);
    waterRig.triggerRipple(INNER_HALF_W * 0.35, 0, 1.3);
    creaturesRig.spawnBubbleBurst(0, WATER_Y * 0.6, 0, 16);
    soundscape.playChime();
    hud.showToast(`Expanded to the ${next.name}! ${next.bonusText}`);
    hud.refreshEcosystem(eco);
    saveGameNow();
  },
  onCycleCamera() {
    followSelected = false;
    camCycleIndex = (camCycleIndex + 1) % CAM_CYCLE.length;
    const entry = CAM_CYCLE[camCycleIndex];
    const preset = CAMERA_PRESETS[entry.key];
    targetCamPos.copy(preset.position);
    targetOrbit.copy(preset.target);
    cameraLerpActive = true;
    return entry.label;
  },
  onMoodChange(mood) {
    applyMood(mood);
    saveGameNow();
  },
  onWindowSceneChange(ws) {
    applyWindowScene(ws);
    saveGameNow();
  },
  onSelectCatPose(pose) {
    const msg = catRig.setPose(pose, true);
    hud.showToast(msg);
    renderer.shadowMap.needsUpdate = true;
  },
  onToggleCatAuto(enabled) {
    catRig.setAutoMode(enabled);
    hud.showToast(enabled ? 'Potato auto routine enabled' : 'Potato locked to selected pose');
  },
  onToggleAging(enabled) {
    eco.state.settings.agingEnabled = enabled;
    hud.showToast(enabled ? 'Natural Aging enabled' : 'Natural Aging paused (immortal elders)');
    saveGameNow();
  },
  onToggleHealthDeath(enabled) {
    eco.state.settings.healthDeathEnabled = enabled;
    hud.showToast(enabled ? 'Health Mortality enabled' : 'Relaxed mode: creatures will not pass from poor health');
    saveGameNow();
  },
  onNewTank() {
    window.localStorage.removeItem(SAVE_KEY);
    window.location.reload();
  },
  onInkStrength(val) {
    inkPipeline.setParams({ inkStrength: val });
    const edgeMat = tankRig.edgeLines.material as THREE.LineBasicMaterial;
    edgeMat.opacity = 0.12 + val * 0.52;
  },
  onInkWobble(val) {
    inkPipeline.setParams({ inkWobble: val });
  },
  onPaperGrain(val) {
    inkPipeline.setParams({ paperGrain: val });
  },
  onSunStrength(val) {
    waterRig.setSunStrength(val);
    envRig.deskCausticUniforms.uIntensity.value = val;
  },
  onToggleFollow() {
    if (!selectedCreatureId) return false;
    followSelected = !followSelected;
    if (followSelected) cameraLerpActive = false;
    return followSelected;
  },
  onRenameCreature(newName) {
    if (!selectedCreatureId) return;
    if (creaturesRig.renameCreature(selectedCreatureId, newName)) {
      hud.renderCreatureCard(creaturesRig.getCreatureSnapshot(selectedCreatureId, eco.state), followSelected);
      hud.showToast(`Renamed to ${newName}`);
      saveGameNow();
    }
  },
  onSpotFeedCreature() {
    if (!selectedCreatureId) return;
    if (creaturesRig.feedNearCreature(selectedCreatureId)) {
      eco.onActiveFeed();
      soundscape.playFeed();
      hud.showToast('Dropped a tasty treat right beside them!');
    }
  },
  onMovePlacedItem(placedIndex) {
    const rec = eco.state.placedItems[placedIndex];
    if (!rec) return;
    const item = getCatalogItem(rec.id);
    if (!item) return;

    // Close card & lift the piece out cleanly so its old box does not block placement
    selectedPlantId = null;
    selectedPlacedIndex = null;
    selectedDecorItem = null;
    hud.renderCreatureCard(null, false);

    const removed = eco.removePlacedItemAt(placedIndex, 0);
    if (!removed) return;
    decorRig.clearAndRebuild(eco.state.placedItems);
    beginPlacement(item, false, { record: removed, index: placedIndex });
  },
  onRemovePlacedItem(placedIndex) {
    if (eco.state.placedItems.length <= 1) {
      hud.showToast('Keep at least one piece in your tank — use Move to reposition it!');
      return;
    }
    const rec = eco.state.placedItems[placedIndex];
    if (!rec) return;
    const item = getCatalogItem(rec.id);
    const refund = item ? Math.round(item.cost * 0.8) : 0;

    eco.removePlacedItemAt(placedIndex, refund);
    decorRig.clearAndRebuild(eco.state.placedItems);
    selectedPlantId = null;
    selectedPlacedIndex = null;
    selectedDecorItem = null;
    hud.renderCreatureCard(null, false);
    soundscape.playRemove();
    renderer.shadowMap.needsUpdate = true;
    hud.showToast(
      refund > 0
        ? `Removed ${item?.name ?? 'item'} (+✦${refund} Vitality reclaimed)`
        : `Removed ${item?.name ?? 'item'}`
    );
    hud.refreshEcosystem(eco);
    saveGameNow();
  },
  onCloseCreatureCard() {
    selectedCreatureId = null;
    selectedPlantId = null;
    selectedPlacedIndex = null;
    selectedDecorItem = null;
    followSelected = false;
    creaturesRig.setSelectedCreature(null);
    hud.renderCreatureCard(null, false);
  },
});

notifyToast = (msg: string) => hud.showToast(msg);
clearCardIfSelected = (id: string) => {
  if (selectedCreatureId === id) {
    selectedCreatureId = null;
    followSelected = false;
    creaturesRig.setSelectedCreature(null);
    hud.renderCreatureCard(null, false);
  }
};

controls.addEventListener('start', () => {
  cameraLerpActive = false;
});

// ---------------------------------------------------------------------------
// Pointer & Keyboard Controls (Placement Ghost, Creature/Plant Inspection, Ripples)
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let downX = 0;
let downY = 0;
const keysDown = new Set<string>();

function setPointerRay(clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
}

function updatePlacementFromPointer(clientX: number, clientY: number) {
  if (!activePlacement) return;
  setPointerRay(clientX, clientY);
  const targetMesh = activePlacement.surfaceOnly ? waterRig.surfaceMesh : aquascapeRig.sandMesh;
  const hits = raycaster.intersectObject(targetMesh, false);
  if (hits.length > 0) {
    const pt = hits[0].point;
    activePlacement.x = pt.x;
    activePlacement.z = pt.z;
    syncGhostTransform();
  }
}

canvas.addEventListener('pointermove', (e) => {
  if (activePlacement) {
    updatePlacementFromPointer(e.clientX, e.clientY);
  }
});

canvas.addEventListener(
  'wheel',
  (e) => {
    if (activePlacement) {
      e.preventDefault();
      activePlacement.rotY += (e.deltaY > 0 ? 1 : -1) * 0.22;
      syncGhostTransform();
    }
  },
  { passive: false }
);

canvas.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});

canvas.addEventListener('pointerup', (e) => {
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved > 6) return;

  // If currently placing a plant or ornament, clicking on the tank places it right there!
  if (activePlacement) {
    updatePlacementFromPointer(e.clientX, e.clientY);
    confirmPlacement();
    return;
  }

  setPointerRay(e.clientX, e.clientY);

  if (exhibiting) {
    const hit = raycaster.intersectObject(waterRig.surfaceMesh, false)[0];
    if (hit) waterRig.triggerRipple(hit.point.x, hit.point.z);
    return;
  }

  // 1. Check creatures first
  const creatureHits = raycaster.intersectObjects(creaturesRig.getPickables(), false);
  if (creatureHits.length > 0) {
    const cid = creatureHits[0].object.userData.creatureId as string | undefined;
    if (cid) {
      selectedPlantId = null;
      selectedPlacedIndex = null;
      selectedDecorItem = null;
      selectedCreatureId = cid;
      followSelected = false;
      creaturesRig.setSelectedCreature(cid);
      hud.renderCreatureCard(creaturesRig.getCreatureSnapshot(cid, eco.state), false);
      return;
    }
  }

  // 2. Check aquatic plants for Botanical Field Cards (with Move / Remove)
  const plantHits = raycaster.intersectObjects(aquascapeRig.plantPickables, false);
  if (plantHits.length > 0) {
    const pid = plantHits[0].object.userData.plantId as PlantSpeciesId | undefined;
    const pIdx = plantHits[0].object.userData.placedIndex as number | undefined;
    if (pid) {
      const catId: PlaceableItemId = pid === 'moss' ? 'mossCushion' : pid;
      const item = getCatalogItem(catId);
      const refund = item ? Math.round(item.cost * 0.8) : 0;
      selectedCreatureId = null;
      selectedDecorItem = null;
      selectedPlantId = pid;
      selectedPlacedIndex = pIdx ?? null;
      followSelected = false;
      creaturesRig.setSelectedCreature(null);
      hud.renderPlantCard(buildPlantSnapshot(pid, eco.state, currentMood), selectedPlacedIndex, refund);
      return;
    }
  }

  // 2a. Check ALL placed ornaments & plants via bounding hitboxes for Move / Remove / Inspect!
  const placedHits = raycaster.intersectObjects(aquascapeRig.placedPickables, false);
  if (placedHits.length > 0) {
    const placedId = placedHits[0].object.userData.placedItemId as PlaceableItemId | undefined;
    const pIdx = placedHits[0].object.userData.placedIndex as number | undefined;
    if (placedId) {
      const item = getCatalogItem(placedId);
      const refund = item ? Math.round(item.cost * 0.8) : 0;
      selectedCreatureId = null;
      followSelected = false;
      creaturesRig.setSelectedCreature(null);
      selectedPlacedIndex = pIdx ?? null;
      const hitPlantId = placedHits[0].object.userData.plantId as PlantSpeciesId | undefined;
      if (hitPlantId) {
        selectedDecorItem = null;
        selectedPlantId = hitPlantId;
        hud.renderPlantCard(buildPlantSnapshot(hitPlantId, eco.state, currentMood), selectedPlacedIndex, refund);
      } else if (item) {
        selectedPlantId = null;
        selectedDecorItem = item;
        hud.renderDecorCard(item, selectedPlacedIndex, refund);
      }
      return;
    }
  }

  // 2b. Check Potato the cozy orange tabby cat!
  const catHits = raycaster.intersectObjects(catRig.pickables, false);
  if (catHits.length > 0) {
    const res = catRig.pet();
    hud.showToast(res.message);
    return;
  }

  // 3. Otherwise ripple water surface
  const waterHits = raycaster.intersectObject(waterRig.surfaceMesh, false);
  if (waterHits.length > 0) {
    const pt = waterHits[0].point;
    waterRig.triggerRipple(pt.x, pt.z, 1.0);
    creaturesRig.spawnBubbleBurst(pt.x, pt.y - 0.14, pt.z, 4);
    creaturesRig.notifyWaterAeration();
    eco.onActiveRipple();
    soundscape.playRipple();
    return;
  }

  // 4. Clicking empty desk dismisses any open Field Card
  if (selectedCreatureId || selectedPlantId || selectedDecorItem) {
    selectedCreatureId = null;
    selectedPlantId = null;
    selectedPlacedIndex = null;
    selectedDecorItem = null;
    followSelected = false;
    creaturesRig.setSelectedCreature(null);
    hud.renderCreatureCard(null, false);
  }
});

canvas.addEventListener('dblclick', (e) => {
  if (activePlacement || !eco.state.hasStarted) return;
  setPointerRay(e.clientX, e.clientY);
  const waterHits = raycaster.intersectObject(waterRig.surfaceMesh, false);
  if (waterHits.length > 0) {
    const pt = waterHits[0].point;
    creaturesRig.dropFood(pt.x, pt.z, 5);
  } else {
    creaturesRig.dropFood(0.05, 0.05, 5);
  }
  eco.onActiveFeed();
  soundscape.playFeed();
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keysDown.add(k);
  if (activePlacement) {
    if (k === 'r') {
      activePlacement.rotY += Math.PI / 4;
      syncGhostTransform();
    } else if (k === 'enter') {
      confirmPlacement();
    } else if (k === 'escape') {
      cancelPlacement();
    }
    return;
  }
  if (k === 'escape' && (selectedCreatureId || selectedPlantId || selectedDecorItem)) {
    selectedCreatureId = null;
    selectedPlantId = null;
    selectedPlacedIndex = null;
    selectedDecorItem = null;
    followSelected = false;
    creaturesRig.setSelectedCreature(null);
    hud.renderCreatureCard(null, false);
  }
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.key.toLowerCase());
});

let exhibiting = false;

function setExhibit(show: boolean) {
  exhibiting = show;
  document.body.classList.toggle('exhibiting', show);
  if (show) {
    showExhibit(decorRig, creaturesRig);
  } else {
    creaturesRig.clearPreview();
    decorRig.clearAndRebuild([]);
  }
  hud.setStarterVisible(show);
  renderer.shadowMap.needsUpdate = true;
  frameVessel();
}

function frameVessel() {
  // Keep the glass and its plinth in frame on tall phones as well as broad monitors.
  const ratio = [0, 1.04, 1.32, 1.6][eco.state.tankTier];
  const vertical = 36 + (exhibiting ? 4 : 0);
  const fov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(vertical / 2)) * Math.max(1, ratio / camera.aspect));
  camera.fov = Math.min(96, THREE.MathUtils.radToDeg(fov));
  camera.setViewOffset(window.innerWidth, window.innerHeight, 0,
    exhibiting ? Math.min(62, window.innerHeight * 0.062) : 0, window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', () => {
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  frameVessel();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  inkPipeline.resize(w, h, dpr);
});

// Initialize Mood & Load Save or Fresh Empty Tank!
applyMood('afternoon');
const loaded = tryLoadSavedGame();
applyTankTier(eco.state.tankTier, false);
hud.setSoundEnabled(soundscape.isEnabled());
if (!loaded) setExhibit(true);
else hud.setStarterVisible(false);
hud.refreshEcosystem(eco);

setTimeout(() => {
  waterRig.triggerRipple(0.12, -0.05, 0.85);
  if (loaded) {
    hud.showToast(`Welcome back · Day ${Math.floor(eco.state.dayCount)} of your Stillwater tank`);
  }
}, 380);

// Animation & Ecosystem Loop
const clock = new THREE.Clock();
let elapsed = 0;
let hudTickAccum = 0;
let saveAccum = 0;
let frameIndex = 0;

// Lightweight rolling performance telemetry for stress testing (zero GC overhead)
const perfStats = {
  fps: 60,
  frameMs: 16.6,
  updateMs: 0,
  renderMs: 0,
  callsPerFrame: 0,
  trianglesPerFrame: 0,
  geometries: 0,
  textures: 0,
  placedItems: 0,
  creatures: 0,
  framesMeasured: 0,
};
(window as unknown as { __STILLWATER_PERF__?: typeof perfStats }).__STILLWATER_PERF__ = perfStats;
let lastFrameStamp = performance.now();

function animate() {
  requestAnimationFrame(animate);
  const frameStart = performance.now();
  const frameDeltaMs = frameStart - lastFrameStamp;
  lastFrameStamp = frameStart;
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  frameIndex += 1;

  if (frameIndex % 3 === 0) {
    renderer.shadowMap.needsUpdate = true;
  }

  // Smooth continuous Q/E rotation while placing an ornament or plant
  if (activePlacement) {
    if (keysDown.has('q')) {
      activePlacement.rotY -= dt * 2.2;
      syncGhostTransform();
    }
    if (keysDown.has('e')) {
      activePlacement.rotY += dt * 2.2;
      syncGhostTransform();
    }
  }

  if (eco.state.hasStarted) {
    eco.setAvgHappiness(creaturesRig.getAverageHappiness());
    eco.update(dt);
  }

  if (followSelected && selectedCreatureId && creaturesRig.getCreaturePosition(selectedCreatureId, followPos)) {
    const t = 1 - Math.exp(-dt * 4.2);
    controls.target.lerp(followPos, t);
  } else if (cameraLerpActive) {
    const t = 1 - Math.exp(-dt * 4.8);
    camera.position.lerp(targetCamPos, t);
    controls.target.lerp(targetOrbit, t);
    if (
      camera.position.distanceTo(targetCamPos) < 0.015 &&
      controls.target.distanceTo(targetOrbit) < 0.015
    ) {
      cameraLerpActive = false;
    }
  }

  controls.update();

  envRig.deskCausticUniforms.uTime.value = elapsed;
  envRig.update(elapsed);
  outsideWorld.update(elapsed, dt);
  // Subtle green algae tint & warm golden-amber botanical tea tannin tint from Almond Leaves
  waterRig.setAlgaeTint(Math.max(0, (eco.state.algae - 46) / 50));
  waterRig.setTanninTint(Math.min(0.34, eco.state.counts.almondLeaf * 0.085));
  waterRig.update(elapsed, dt);
  tankRig.setBiofilmHaze(Math.max(0, (eco.state.algae - 38) / 48));
  tankRig.update(dt);
  aquascapeRig.update(elapsed);
  decorRig.update(elapsed, eco.state.plantHealth);
  creaturesRig.update(elapsed, dt, eco.state);
  const hasCatTarget = creaturesRig.getFocusFishPosition(catFishTarget);
  catRig.update(elapsed, dt, hasCatTarget ? catFishTarget : null);

  hudTickAccum += dt;
  if (hudTickAccum >= 0.25) {
    hudTickAccum = 0;
    hud.refreshEcosystem(eco);
    const activeCatPose = catRig.getActivity();
    document.querySelectorAll<HTMLButtonElement>('.cat-pose-btn[data-pose]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pose === activeCatPose);
    });
    if (selectedCreatureId) {
      hud.renderCreatureCard(
        creaturesRig.getCreatureSnapshot(selectedCreatureId, eco.state),
        followSelected
      );
    } else if (selectedPlantId) {
      const catId: PlaceableItemId = selectedPlantId === 'moss' ? 'mossCushion' : selectedPlantId;
      const item = getCatalogItem(catId);
      const refund = item ? Math.round(item.cost * 0.8) : 0;
      hud.renderPlantCard(buildPlantSnapshot(selectedPlantId, eco.state, currentMood), selectedPlacedIndex, refund);
    }
  }

  // Periodic background auto-save every 10 seconds once started
  saveAccum += dt;
  if (saveAccum >= 10 && eco.state.hasStarted) {
    saveAccum = 0;
    saveGameNow();
  }

  const renderStart = performance.now();
  renderer.info.autoReset = false;
  renderer.info.reset();
  inkPipeline.render(scene, camera, elapsed);
  const renderEnd = performance.now();

  const alpha = 0.08;
  if (frameDeltaMs > 0 && frameDeltaMs < 1000) {
    perfStats.frameMs = perfStats.frameMs * (1 - alpha) + frameDeltaMs * alpha;
    perfStats.fps = 1000 / Math.max(1, perfStats.frameMs);
  }
  perfStats.updateMs = perfStats.updateMs * (1 - alpha) + (renderStart - frameStart) * alpha;
  perfStats.renderMs = perfStats.renderMs * (1 - alpha) + (renderEnd - renderStart) * alpha;
  perfStats.callsPerFrame = renderer.info.render.calls;
  perfStats.trianglesPerFrame = renderer.info.render.triangles;
  perfStats.geometries = renderer.info.memory.geometries;
  perfStats.textures = renderer.info.memory.textures;
  perfStats.placedItems = eco.state.placedItems.length;
  const fc = creaturesRig.getFaunaCounts();
  perfStats.creatures = fc.rasbora + fc.danio + fc.corydoras + fc.gourami + fc.shrimp + fc.blueShrimp + fc.snail;
  perfStats.framesMeasured += 1;
}

animate();
