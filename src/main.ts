import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createSoundscape } from './audio/soundscape';
import { CatalogItem, FaunaItemId, PlaceableItemId, getCatalogItem } from './game/catalog';
import { EcosystemState, PlacedItemRecord, createEcosystemEngine } from './game/ecosystem';
import { PlantSpeciesId, buildPlantSnapshot } from './game/plants';
import { createOpenWater } from './scene/ocean';
import { seaTime } from './scene/pigment';
import { isOcean, critters, volume, oceanStock } from './game/critters';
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

import { isMarine } from './game/reef';
import { activeHabitat, chooseHabitat, saveKey, Habitat } from './game/habitats';
import { setupCollection } from './ui/collection';
import { createPostcards } from './ui/postcards';
import { setupBook } from './ui/sketchbook';
import { grounds } from './game/sketchbook';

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
sunLight.shadow.bias = -0.00024;
sunLight.shadow.normalBias = .006;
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

const waterRig = createWaterSystem();
const envRig = createEnvironment(waterRig);
scene.add(envRig.group);

const outsideWorld = createOutsideWorld();
scene.add(outsideWorld.group);

const catRig = createCozyCat();
scene.add(catRig.group);
const catFishTarget = new THREE.Vector3();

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
let trackDetail = false, trackSand = false, trackSize=0;
function subjectSize(id?:string){
  return id&&isOcean(id)?critters[id].scale:0;
}
const followLens = new THREE.Vector3();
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
const horizon=createOpenWater();
scene.add(horizon.group);

const inkPipeline = createInkPipeline(renderer, window.innerWidth, window.innerHeight, dpr, waterRig);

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

function checkOverlapWithExisting(ghostBox: THREE.Box3, surfaceOnly: boolean, previous = aquascapeRig.placedBoxes.length): boolean {
  // The rear of a reef rises high enough that branch tips can breach
  // the water even when the footprint and sides fit.
  if (activeHabitat?.sea && ghostBox.max.y > WATER_Y - .015) return true;
  _paddedGhostBox.copy(ghostBox);
  // Small clean margin so neighboring silhouettes never kiss or clip during sway/bobbing
  const pad = surfaceOnly ? 0.03 : 0.015;
  _paddedGhostBox.min.x -= pad;
  _paddedGhostBox.max.x += pad;
  _paddedGhostBox.min.z -= pad;
  _paddedGhostBox.max.z += pad;

  for (let i=0; i<previous; i++) {
    const placed = aquascapeRig.placedBoxes[i];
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
  controls.enableRotate = !matchMedia('(pointer: coarse)').matches;
  hud.setPlacementMode(true, movingOriginal ? `Moving ${item.name}` : item.name);
  hud.showToast(matchMedia('(pointer: coarse)').matches
    ? 'Drag over the tank to position · Tap the arrows to rotate · Tap Place to confirm'
    : 'Move over the tank to position · Q/E or Scroll to rotate · Click to place');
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
  controls.enableRotate = true;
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
    hud.showToast(activeHabitat?.sea
      ? _ghostBox.max.y > WATER_Y - .015 ? 'Too tall here. Try lower sand.' : 'Leave a little more space for the reef.'
      : 'Too close to another plant or ornament — move slightly to clear space');
    return;
  }
  const { item, isFreeStarter, movingOriginal, x, z, rotY } = activePlacement;
  releaseGhost(activePlacement.ghost);
  activePlacement = null;
  controls.enableZoom = true;
  controls.enableRotate = true;

  const newIndex = eco.state.placedItems.length;
  const pos = decorRig.placeItemAt(item.id as PlaceableItemId, x, z, rotY, true, newIndex);
  const record: PlacedItemRecord = { id: item.id as PlaceableItemId, x, z, rotY };

  if (isFreeStarter) {
    eco.markStarterPlaced(record);
    refreshGrounds();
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
// Do not commit a temporary debit or a lifted piece during a move.
let resetting = false;
function saveGameNow() {
  if (resetting || activePlacement || !eco.state.hasStarted) return true;
  try {
    const payload: StillwaterSave = {
      eco: eco.toSaveData(),
      creatures: creaturesRig.exportCreatures(),
      mood: currentMood,
      windowScene: currentWindowScene,
    };
    window.localStorage.setItem(saveKey(activeHabitat), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function applyTankTier(tier: TankTier, animateCamera: boolean, layoutRestored = false) {
  const spec = setTankDimensionsForTier(tier);

  // 1. Physically rebuild sandbed, water volume/sunbeams, glass vessel & architectural gallery surround!
  aquascapeRig.rebuildForTier();
  aquascapeRig.setGround(grounds.find(g=>g.name===eco.state.ground)?.color);
  waterRig.rebuildForTier();
  tankRig.setTier(tier);
  const gallery=!!activeHabitat?.ocean;
  horizon.fit();
  envRig.group.visible=outsideWorld.group.visible=catRig.group.visible=!gallery;
  if(!gallery){
    envRig.setTankTier(tier);
    catRig.setTier(tier);
  }
  sunLight.shadow.camera.far=gallery?58:18;

  // 3. Re-seat all placed plants & ornaments on the expanded terrain/water surface & expand creature bounds!
  if (!layoutRestored) decorRig.clearAndRebuild(eco.state.placedItems);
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
    const raw = window.localStorage.getItem(saveKey(activeHabitat));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as StillwaterSave;
    if (!parsed || !parsed.eco || !parsed.eco.hasStarted) return false;

    if (activeHabitat) parsed.eco.tankTier = activeHabitat.tier;
    eco.loadSaveData(parsed.eco);
    // Apply saved tank tier dimensions BEFORE placing saved items so wider Tier 2/3 placements stay in bounds!
    setTankDimensionsForTier(eco.state.tankTier);
    const items = Array.isArray(parsed.eco.placedItems) ? parsed.eco.placedItems.filter(p=>
      p && getCatalogItem(p.id) && getCatalogItem(p.id)!.category!=='fauna' && isMarine(p.id)===!!activeHabitat?.sea) : [];
    // The real builds already recorded exact bounds before batching. Reuse
    // them to validate the save in placement order, without a second model
    // and a third build of every fern, stone and piece of driftwood.
    decorRig.clearAndRebuild(items);
    const fits = aquascapeRig.placedBoxes.length === items.length &&
      aquascapeRig.placedBoxes.every(({ bounds, surfaceOnly }, i) => {
        const margin = surfaceOnly || getCatalogItem(items[i].id)?.category === 'plants' ? .085 : .055;
        return bounds.min.x >= -INNER_HALF_W + margin && bounds.max.x <= INNER_HALF_W - margin &&
          bounds.min.z >= -INNER_HALF_D + margin && bounds.max.z <= INNER_HALF_D - margin &&
          !checkOverlapWithExisting(bounds, surfaceOnly, i);
      });
    if (fits) {
      for (const rec of items) eco.recordPlacedItem(rec);
    } else {
      decorRig.clearAndRebuild([]);
      for (const rec of items) {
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

        const fits = !checkOverlapWithExisting(_ghostBox, surf);
        releaseGhost(tmpGhost);
        if (!fits) {
          if (meta) {
            eco.refundPlacement(meta);
            eco.addJournalEntry('milestone', meta.name + ' no longer fits. Its full cost was returned.');
          }
          continue;
        }
        const cleanRec: PlacedItemRecord = { id: rec.id, x: chosen.x, z: chosen.z, rotY: rec.rotY };
        const idx = eco.state.placedItems.length;
        decorRig.placeItemAt(cleanRec.id, cleanRec.x, cleanRec.z, cleanRec.rotY, false, idx);
        eco.recordPlacedItem(cleanRec);
      }
    }
    if (Array.isArray(parsed.creatures)) {
      for (const cr of parsed.creatures) {
        if (getCatalogItem(cr.speciesId)?.category === 'fauna' && isMarine(cr.speciesId)===!!activeHabitat?.sea &&
          (!isOcean(cr.speciesId) || (activeHabitat?.liters??0)>=oceanStock[cr.speciesId][0])) creaturesRig.addCreature(cr.speciesId, cr);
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
let driftTime=0, drifting=false;
const driftButton=document.getElementById('reef-drift')!;
function setDrift(on:boolean){
  drifting=on;
  driftButton.setAttribute('aria-pressed',String(on));
  if(!on)return;
  followSelected=cameraLerpActive=false;
  driftTime=0;
  camCycleIndex=CAM_CYCLE.length-1;
  hud.setCameraLabel('Reef drift');
  document.getElementById('style-panel')!.classList.add('hidden');
  document.getElementById('btn-toggle-style')!.setAttribute('aria-expanded','false');
}
driftButton.addEventListener('click',()=>{
  if(!activeHabitat?.sea||activePlacement)return;
  setDrift(!drifting);
  if(!drifting)hud.setCameraLabel('Detail');
});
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
  document.body.classList.toggle('mood-lamp', moodId === 'lamp');
  document.querySelectorAll<HTMLButtonElement>('.mood-btn[data-mood]').forEach(b => b.classList.toggle('active', b.dataset.mood === moodId));
  const m = MOODS[moodId];
  const blue=!!activeHabitat?.sea && eco.state.actinic;
  const gallery=!!activeHabitat?.ocean;
  scene.background = new THREE.Color(gallery?'#051224':m.bgColor);
  scene.fog = gallery?null:new THREE.Fog(m.fogColor, 16.0, 54.0);
  sunLight.color.set(m.sunColor);
  sunLight.intensity = m.sunIntensity;
  sunLight.position.set(...m.sunPos);
  hemiLight.color.set(m.hemiSky);
  hemiLight.groundColor.set(m.hemiGround);
  hemiLight.intensity = m.hemiIntensity;
  fillLight.color.set(m.fillColor);
  fillLight.intensity = m.fillIntensity;

  // Blue hour uses an independent reef lamp. Retain the selected window
  // and room mood so switching it off gets back to the original scene.
  if(blue){
    sunLight.intensity*=.44;
    hemiLight.color.lerp(new THREE.Color('#87a4ff'),.66);
    fillLight.color.set('#779cff');
  }
  if(gallery){
    sunLight.position.normalize().multiplyScalar(26);
    sunLight.color.lerp(new THREE.Color('#dbf8ff'),.68);
    hemiLight.groundColor.set('#39616c');
    hemiLight.color.lerp(new THREE.Color('#70cdff'),.55);
    fillLight.color.lerp(new THREE.Color('#aaeaff'),.61);
  }
  const caustics=waterRig.causticUniforms;
  caustics.uReefLight.value=blue?1:0;
  caustics.uSurge.value.y=activeHabitat?.sea?eco.state.current:1;
  waterRig.setMood(blue?'#56a1ff':m.waterTint,blue?'#161589':m.waterDeep,
    blue?'#768fff':m.beamColor,blue?'#75acff':m.causticColor,m.sunPos);
  tankRig.setLighting(m.beamColor,m.lampOn,blue);
  envRig.lampLight.intensity = m.lampOn * 6.1;
  envRig.lampBulbMat.emissiveIntensity = 0.15 + m.lampOn * 2.4;

  eco.setMoodLight(moodId);
  inkPipeline.setParams({ warmth: blue?.025:activeHabitat?.sea?m.warmth*.45:m.warmth, inkColor:activeHabitat?.sea?'#1d1643':m.inkColor });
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
    creaturesRig.notifyWaterAeration(rx,rz);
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
    hud.showToast(activeHabitat?.sea?'Reef refreshed · Salt restored to 35 ppt · +✦1.5':`25% Fresh Water Refresh · Clarity & O₂ restored (+✦${res.vitalityGain})`);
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
      // Keep the adoption list open for building a shoal. On narrow screens
      // the selected resident's field card appears when the drawer closes.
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
    setDrift(false);
    followSelected = false;
    camCycleIndex = (camCycleIndex + 1) % CAM_CYCLE.length;
    const entry = CAM_CYCLE[camCycleIndex];
    const preset = CAMERA_PRESETS[entry.key];
    targetCamPos.copy(preset.position);
    targetOrbit.copy(preset.target);
    cameraLerpActive = true;
    return entry.label;
  },
  onReefChange(flow) {
    if(!activeHabitat?.sea)return;
    if(flow===undefined)eco.state.actinic=!eco.state.actinic;
    else eco.state.current=flow;
    applyMood(currentMood);
    hud.refreshEcosystem(eco);
    saveGameNow();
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
    window.localStorage.removeItem(saveKey(activeHabitat));
    resetting = true;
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
  },
  onToggleFollow() {
    if (!selectedCreatureId) return false;
    followSelected = !followSelected;
    if (followSelected) {
      cameraLerpActive=false;
      trackDetail=true;
      const id=creaturesRig.getCreatureSnapshot(selectedCreatureId,eco.state)?.speciesId;
      trackSize=subjectSize(id);
      if(trackSize)creaturesRig.setSelectedCreature(null);
      trackSand=!!id && ['giantPacific','blueRing','eagle','southern','ribbonRay','sally','boxer','blueStar','batStar','bunny','corydoras','panda'].includes(id);
      camCycleIndex=CAM_CYCLE.length-1;
      hud.setCameraLabel('Detail');
    }
    if(!followSelected)creaturesRig.setSelectedCreature(selectedCreatureId);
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

// A field-card-free tracking camera for the ocean halls. Follow one
// individual per species. The player can orbit it and resume with the arrows.
let diving=false,diveLocked=false;
let subject:ReturnType<typeof creaturesRig.oceanSubjects>[number]|undefined;
const diveName=document.getElementById('dive-name')!,diveLatin=document.getElementById('dive-latin')!;
function surface(){
  diving=false;
  subject=undefined;
  document.body.classList.remove('diving');
  camCycleIndex=0;
  cameraLerpActive=true;
  targetCamPos.copy(CAMERA_PRESETS.diorama.position);
  targetOrbit.copy(CAMERA_PRESETS.diorama.target);
  hud.setCameraLabel('Diorama');
}
function dive(by=1){
  if(!activeHabitat?.ocean||activePlacement)return;
  const roster=creaturesRig.oceanSubjects();
  if(!roster.length){
    if(diving)surface();
    hud.showToast('Adopt an ocean resident in Grow to dive.');
    return;
  }
  const index=roster.findIndex(a=>a.speciesId===subject?.speciesId);
  const next=index<0?0:(index+by+roster.length)%roster.length;
  subject=roster[next];
  if(!isOcean(subject.speciesId)&&subject.speciesId!=='gardenEel')return;
  const info=critters[subject.speciesId];
  diveName.textContent=info.name;
  diveLatin.title=info.latin;
  diveLatin.textContent=subject.activity;
  document.body.classList.add('diving');
  diveLocked=diving=true;
  cameraLerpActive=followSelected=false;
  setDrift(false);
  creaturesRig.setSelectedCreature(null);
}
document.getElementById('enter-dive')!.addEventListener('click',()=>dive());
document.getElementById('prev-dive')!.addEventListener('click',()=>dive(-1));
document.getElementById('next-dive')!.addEventListener('click',()=>dive());
document.getElementById('exit-dive')!.addEventListener('click',surface);

controls.addEventListener('start', () => {
  diveLocked=false;
  trackDetail=false;
  if(drifting){setDrift(false);hud.setCameraLabel('Detail');}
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
const studio = createPostcards(canvas,eco.state,()=>{
  if(activePlacement) {
    hud.showToast('Finish placing your piece before taking a postcard.');
    return false;
  }
  followSelected=cameraLerpActive=false;
  creaturesRig.setSelectedCreature(null);
  return true;
},()=>creaturesRig.setSelectedCreature(selectedCreatureId));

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
  if(studio.active||diving)return;
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved > 6) return;

  // If currently placing a plant or ornament, clicking on the tank places it right there!
  if (activePlacement) {
    updatePlacementFromPointer(e.clientX, e.clientY);
    if (e.pointerType !== 'touch') confirmPlacement();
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
  const catHits = catRig.group.visible?raycaster.intersectObjects(catRig.pickables, false):[];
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
    creaturesRig.notifyWaterAeration(pt.x,pt.z);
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
  if (studio.active || activePlacement || !eco.state.hasStarted) return;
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
  if (document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if(diving){
    if(k==='escape')surface();
    if(k==='arrowleft'||k==='arrowright')dive(k==='arrowright'?1:-1);
    return;
  }
  if (k==='p' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
    if(studio.active)studio.close(); else studio.open();
    return;
  }
  if(studio.active){
    if(k==='escape')studio.close();
    return;
  }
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

// Switching homes leaves the original save key and room upgrade path intact.
// Only the open tank advances. Models and the WebGL context stay resident.
function openAquarium(h?: Habitat) {
  setDrift(false);
  chooseHabitat(h?.id ?? null);
  document.body.classList.toggle('marine',!!h?.sea);
  if(document.body.classList.contains('ocean')!==!!h?.ocean){
    // Keep the player's ink settings when returning to the original aquariums.
    for(const [key,value] of [['ink','.095'],['grain','.06'],['wobble','.04']]){
      const slider=document.getElementById('slider-'+key) as HTMLInputElement;
      if(h?.ocean)slider.dataset.room=slider.value; else slider.dataset.ocean=slider.value;
      slider.value=h?.ocean?slider.dataset.ocean??value:slider.dataset.room??slider.defaultValue;
      slider.dispatchEvent(new Event('input'));
    }
  }
  document.body.classList.toggle('ocean',!!h?.ocean);
  selectedCreatureId = selectedPlantId = selectedPlacedIndex = selectedDecorItem = null;
  followSelected = cameraLerpActive = false;
  camCycleIndex = 0;
  hud.setCameraLabel('Diorama');
  hud.closeGrowDrawer();
  for (const id of ['style-panel','journal-panel','eco-popover']) document.getElementById(id)?.classList.add('hidden');
  document.getElementById('btn-toggle-style')?.setAttribute('aria-expanded','false');
  hud.renderCreatureCard(null, false);
  creaturesRig.clearPreview();
  decorRig.clearAndRebuild([]);
  Object.assign(eco.state, createEcosystemEngine().state);
  setTankDimensionsForTier(h?.tier ?? 1);
  applyMood(h?.mood ?? 'afternoon');
  applyWindowScene(h?.window ?? 'garden', true);
  const loaded = tryLoadSavedGame();
  if (!loaded && h) {
    eco.loadSaveData({ hasStarted:true, tankTier:h.tier, oxygen:88, algae:23, nutrients:30, clarity:92,
      bioMaturity:75, vitality:85, harmony:82, plantHealth:96 });
    for (const item of h.planting) eco.recordPlacedItem({...item});
    eco.addJournalEntry('milestone',h.name + ' · ' + h.description);
  }
  exhibiting = !loaded && !h;
  document.body.classList.toggle('exhibiting',exhibiting);
  applyTankTier(eco.state.tankTier, false, loaded);
  if (!loaded && h) {
    for (const [id, count] of Object.entries(h.residents)) {
      for (let n=0; n<count; n++) creaturesRig.addCreature(id as FaunaItemId);
    }
    eco.syncFaunaCounts(creaturesRig.getFaunaCounts());
    saveGameNow();
  }
  if (exhibiting) showExhibit(decorRig, creaturesRig);
  refreshGrounds();
  hud.setStarterVisible(exhibiting);
  hud.refreshEcosystem(eco);
  const label = h ? h.name + ' · ' + volume(h.liters) : 'Stillwater';
  document.title = label + ' — Living Aquarium';
  document.getElementById('btn-new-tank')!.textContent = h ? 'Reset this habitat' : 'New Empty Tank';
  document.getElementById('tank-label')!.textContent = h?.name ?? 'Tanks';
  waterRig.triggerRipple(.12,-.05,.85);
  if (loaded || h) hud.showToast(label + ' · Day ' + Math.floor(eco.state.dayCount));
}

function switchAquarium(h?: Habitat) {
  if (activePlacement) cancelPlacement(true);
  if (!saveGameNow()) {
    hud.showToast('Storage is full or disabled. Your current aquarium is still open.');
    return;
  }
  const url = new URL(location.href);
  if (h) url.searchParams.set('tank',h.id);
  else url.searchParams.delete('tank');
  history.replaceState(null, '', url);
  openAquarium(h);
  soundscape.playChime();
}

// Let the field guide find tiny swimmers or a plant hidden behind hardscape.
// Use the live identity and placement index so all field-card actions still work.
function locate(item:CatalogItem) {
  setDrift(false);
  if(activePlacement || !eco.state.hasStarted || !eco.state.counts[item.id]) return false;
  hud.closeGrowDrawer();
  for(const id of ['journal-panel','eco-popover','style-panel'])document.getElementById(id)?.classList.add('hidden');
  document.getElementById('btn-toggle-style')?.setAttribute('aria-expanded','false');
  selectedCreatureId = selectedPlantId = selectedPlacedIndex = selectedDecorItem = null;
  followSelected=false;
  creaturesRig.setSelectedCreature(null);
  if(item.category==='fauna'){
    const snapshot=creaturesRig.getPickables()
      .map(m=>creaturesRig.getCreatureSnapshot(m.userData.creatureId,eco.state))
      .find(s=>s?.speciesId===item.id);
    if(!snapshot || !creaturesRig.getCreaturePosition(snapshot.id,targetOrbit))return false;
    selectedCreatureId=snapshot.id;
    creaturesRig.setSelectedCreature(snapshot.id);
    hud.renderCreatureCard(snapshot,false);
  }else{
    const index=eco.state.placedItems.findIndex(p=>p.id===item.id);
    if(index<0)return false;
    selectedPlacedIndex=index;
    selectedPlantId=(item.id==='mossCushion'?'moss':item.id) as PlantSpeciesId;
    aquascapeRig.placedBoxes[index].bounds.getCenter(targetOrbit);
    hud.renderPlantCard(buildPlantSnapshot(selectedPlantId,eco.state,currentMood),index,Math.round(item.cost*.8));
  }
  const distance = subjectSize(item.id)?Math.max(1.9,subjectSize(item.id)*2.96):Math.max(1.68, INNER_HALF_D + 1.08 - targetOrbit.z);
  targetCamPos.set(targetOrbit.x-.44,targetOrbit.y+.46,targetOrbit.z+distance);
  // Leave space for the field card in the lower half on portrait screens.
  if(camera.aspect<.88)targetOrbit.y-=Math.min(1, distance*.27);
  camCycleIndex=CAM_CYCLE.length-1;
  hud.setCameraLabel('Detail');
  cameraLerpActive=true;
  return true;
}

const refreshGrounds=setupBook(eco,{
  toast:hud.showToast, save:saveGameNow, chime:()=>soundscape.playChime(),
  paint:aquascapeRig.setGround, switchTo:switchAquarium, locate,
});
const requested = chooseHabitat(new URLSearchParams(location.search).get('tank'));
openAquarium(requested);
hud.setSoundEnabled(soundscape.isEnabled());
setupCollection(eco,switchAquarium);
window.addEventListener('pagehide',saveGameNow);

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
  const delta = clock.getDelta();
  const dt = studio.paused ? 0 : Math.min(delta, 0.05);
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

  if (eco.state.hasStarted && !studio.paused) {
    eco.setAvgHappiness(creaturesRig.getAverageHappiness());
    eco.update(dt);
    if (activeHabitat && !eco.state.habitatComplete && !activePlacement && eco.state.harmony >= 80) {
      const [id,count] = activeHabitat.goal;
      if (eco.state.counts[id] >= count) {
        eco.state.habitatComplete = true;
        eco.state.vitality += 100;
        const msg = activeHabitat.name + ' · Habitat goal complete! +100 Vitality';
        eco.addJournalEntry('milestone',msg);
        hud.showToast(msg);
        soundscape.playChime();
        saveGameNow();
      }
    }
  }

  if (drifting && (activePlacement||followSelected)){
    setDrift(false);hud.setCameraLabel('Detail');
  }
  if(diving&&subject&&(isOcean(subject.speciesId)||subject.speciesId==='gardenEel')){
    if(!creaturesRig.getCreaturePosition(subject.id,followPos))dive();
    else {
      const info=critters[subject.speciesId],s=info.scale;
      if(diveLatin.textContent!==subject.activity)diveLatin.textContent=subject.activity;
      const ray=info.gait==='ray',oct=info.gait==='octopus';
      if(oct)followPos.y+=s*.231;
      const landscape=camera.aspect>1;
      const colony=subject.speciesId==='gardenEel',den=info.gait==='moray';
      if(colony)followPos.y=Math.max(.45,sandHeightAt(followPos.x,followPos.z)+.39*s);
      const distance=colony?(landscape?1.93:2.48):den?(landscape?1.53:1.84)*s:Math.max(1.41,s*(oct?landscape?2.06:2.34:landscape?2.64:2.92));
      const pitch=ray?.615:oct?.36:colony?.28:den?.14:.064;
      const step=1-Math.exp(-dt*4.65);
      if(diveLocked){
        const bearing=.29*Math.sin(elapsed*.235);
        followLens.set(followPos.x+distance*Math.sin(bearing),followPos.y+distance*pitch,
          followPos.z+distance*Math.cos(bearing));
        camera.position.lerp(followLens,step);
      }else camera.position.add(followLens.subVectors(followPos,controls.target).multiplyScalar(step));
      controls.target.lerp(followPos,step);
    }
  }else if(drifting){
    // The lens glides along the outside of the front pane. Leave the
    // controls free so one touch or wheel movement can take over.
    driftTime+=dt;
    const angle=driftTime*.107, x=INNER_HALF_W*.63*Math.sin(angle);
    const y=.46*WATER_Y+.18*Math.sin(angle*1.4);
    targetOrbit.set(x,y,-.21);
    targetCamPos.set(x+.71*Math.cos(angle),y+.32+.16*Math.cos(angle*1.15),INNER_HALF_D+1.18+.24*Math.cos(angle*.77));
    const step=1-Math.exp(-dt*2.35);
    camera.position.lerp(targetCamPos,step);
    controls.target.lerp(targetOrbit,step);
  }else if (followSelected && selectedCreatureId && creaturesRig.getCreaturePosition(selectedCreatureId, followPos)) {
    const t = 1 - Math.exp(-dt * 4.2);
    // Track from outside the front glass. A manual orbit or pinch releases
    // the lens but keeps the subject in focus. Use a steeper angle for stars.
    if(trackDetail){
      const distance=trackSize?Math.max(1.9,trackSize*2.96):Math.max(1.56,INNER_HALF_D+.7-followPos.z);
      followLens.set(followPos.x-.21,followPos.y+(trackSand?Math.max(.84,trackSize*1.42):.19),followPos.z+distance);
      if(camera.aspect<.88)followPos.y-=Math.min(trackSize?distance:1.35,distance*(trackSize ? trackSand?.626:.466 : trackSand?.435:.335));
      camera.position.lerp(followLens,1-Math.exp(-dt*3.1));
    }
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

  if (!studio.paused) {
    seaTime.value=elapsed;
    if(!activeHabitat?.ocean){
      envRig.update(elapsed);
      outsideWorld.update(elapsed, dt);
    }
    // Subtle green algae tint & warm golden-amber botanical tea tannin tint from Almond Leaves
    waterRig.setAlgaeTint(Math.max(0, (eco.state.algae - 46) / 50));
    waterRig.setTanninTint(Math.min(0.34, (activeHabitat?.tannin ?? 0) + eco.state.counts.almondLeaf * 0.085));
    waterRig.update(elapsed, dt);
    tankRig.setBiofilmHaze(Math.max(0, (eco.state.algae - 38) / 48));
    tankRig.update(dt);
    aquascapeRig.update(elapsed);
    decorRig.update(elapsed, eco.state.plantHealth);
    creaturesRig.update(elapsed, dt, eco.state);
    const hasCatTarget = creaturesRig.getFocusFishPosition(catFishTarget);
    if(catRig.group.visible)catRig.update(elapsed, dt, hasCatTarget ? catFishTarget : null);
  }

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
  studio.afterRender();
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
  perfStats.creatures = creaturesRig.getPickables().length;
  perfStats.framesMeasured += 1;
}

animate();
