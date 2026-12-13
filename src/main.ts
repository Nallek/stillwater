import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CatalogItem, FaunaItemId, PlaceableItemId, getCatalogItem } from './game/catalog';
import { EcosystemState, PlacedItemRecord, createEcosystemEngine } from './game/ecosystem';
import { PlantSpeciesId, buildPlantSnapshot } from './game/plants';
import { createInkPipeline } from './post/inkPipeline';
import { createAquascape } from './scene/aquascape';
import { CAMERA_PRESETS, INNER_HALF_D, INNER_HALF_W, MOODS, MoodId, WATER_Y, sandHeightAt } from './scene/constants';
import { SavedCreatureRecord, createCreatures } from './scene/creatures';
import { createDecorSystem } from './scene/decor';
import { createEnvironment } from './scene/environment';
import { createTankGlass } from './scene/tank';
import { createWaterSystem } from './scene/water';
import { createHud } from './ui/hud';

const SAVE_KEY = 'stillwater_save_v1';

interface StillwaterSave {
  eco: Partial<EcosystemState>;
  creatures: SavedCreatureRecord[];
  mood?: MoodId;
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
scene.fog = new THREE.Fog(MOODS.afternoon.fogColor, 9.5, 22.0);

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 45);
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
const eco = createEcosystemEngine();

const envRig = createEnvironment();
scene.add(envRig.group);

const waterRig = createWaterSystem();
scene.add(waterRig.group);

const aquascapeRig = createAquascape(waterRig);
scene.add(aquascapeRig.group);

const decorRig = createDecorSystem(aquascapeRig, waterRig);
scene.add(decorRig.group);

let currentMood: MoodId = 'afternoon';
let selectedCreatureId: string | null = null;
let selectedPlantId: PlantSpeciesId | null = null;
let followSelected = false;
const followPos = new THREE.Vector3();

// Placeholder reference for toast notifications inside lifecycle callbacks
let notifyToast: (msg: string) => void = () => {};
let clearCardIfSelected: (id: string) => void = () => {};

const creaturesRig = createCreatures(aquascapeRig, waterRig, {
  onBirth(evt) {
    eco.onCreatureBirth(evt.speciesId);
    notifyToast(`✿ ${evt.parentName} welcomed ${evt.babyName} (${evt.speciesName}, Gen ${evt.generation})!`);
    saveGameNow();
  },
  onPassed(evt) {
    eco.onCreaturePassed(evt.speciesId, evt.reason);
    clearCardIfSelected(evt.id);
    if (evt.reason === 'age') {
      notifyToast(`${evt.name} passed peacefully of old age (Gen ${evt.generation}, ${evt.ageDays}d)`);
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
  ghost: THREE.Group;
  x: number;
  z: number;
  rotY: number;
  footprint: number;
  surfaceOnly: boolean;
}

let activePlacement: ActivePlacement | null = null;

function clampPlacementXZ(x: number, z: number, footprint: number): [number, number] {
  const maxX = Math.max(0.1, INNER_HALF_W - footprint);
  const maxZ = Math.max(0.1, INNER_HALF_D - footprint);
  return [THREE.MathUtils.clamp(x, -maxX, maxX), THREE.MathUtils.clamp(z, -maxZ, maxZ)];
}

function syncGhostTransform() {
  if (!activePlacement) return;
  const { ghost, x, z, rotY, surfaceOnly } = activePlacement;
  const y = surfaceOnly ? WATER_Y + 0.008 : sandHeightAt(x, z);
  ghost.position.set(x, y, z);
  ghost.rotation.y = rotY;
}

function beginPlacement(item: CatalogItem, isFreeStarter: boolean) {
  cancelPlacement(true);
  const ghost = decorRig.createGhostPreview(item.id as PlaceableItemId);
  scene.add(ghost);

  const footprint = item.footprintRadius ?? 0.2;
  const surfaceOnly = Boolean(item.surfaceOnly);
  activePlacement = {
    item,
    isFreeStarter,
    ghost,
    x: 0,
    z: 0,
    rotY: 0,
    footprint,
    surfaceOnly,
  };
  syncGhostTransform();
  controls.enableZoom = false; // Scroll wheel rotates the placement ghost while placing!
  hud.setPlacementMode(true, item.name);
  hud.showToast(`Move over the tank to position · Q/E or Scroll to rotate · Click to place`);
}

function cancelPlacement(silent = false) {
  if (!activePlacement) return;
  scene.remove(activePlacement.ghost);
  if (!activePlacement.isFreeStarter) {
    eco.refundPlacement(activePlacement.item);
  }
  const wasStarter = activePlacement.isFreeStarter;
  activePlacement = null;
  controls.enableZoom = true;
  hud.setPlacementMode(false);
  if (wasStarter && !eco.state.hasStarted) {
    hud.setStarterVisible(true);
  } else if (!silent) {
    hud.showToast('Placement cancelled');
  }
  hud.refreshEcosystem(eco);
}

function confirmPlacement() {
  if (!activePlacement) return;
  const { item, isFreeStarter, x, z, rotY } = activePlacement;
  scene.remove(activePlacement.ghost);
  activePlacement = null;
  controls.enableZoom = true;

  const pos = decorRig.placeItemAt(item.id as PlaceableItemId, x, z, rotY, true);
  const record: PlacedItemRecord = { id: item.id as PlaceableItemId, x, z, rotY };

  if (isFreeStarter) {
    eco.markStarterPlaced(record);
    hud.setStarterVisible(false);
    hud.showToast(`Placed ${item.name}! Biofilm & Vitality are beginning to grow.`);
  } else {
    eco.recordPlacedItem(record);
    hud.showToast(`Placed ${item.name}!`);
  }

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
  try {
    const payload: StillwaterSave = {
      eco: eco.toSaveData(),
      creatures: creaturesRig.exportCreatures(),
      mood: currentMood,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private-mode issues
  }
}

function tryLoadSavedGame(): boolean {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as StillwaterSave;
    if (!parsed || !parsed.eco || !parsed.eco.hasStarted) return false;

    eco.loadSaveData(parsed.eco);
    if (Array.isArray(parsed.eco.placedItems)) {
      for (const rec of parsed.eco.placedItems) {
        decorRig.placeItemAt(rec.id, rec.x, rec.z, rec.rotY, false);
        eco.recordPlacedItem(rec);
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
  { key: 'shrimp', label: 'Close-Up' },
  { key: 'fish', label: 'Mid-Water' },
  { key: 'top', label: 'Surface' },
];
let camCycleIndex = 0;
let cameraLerpActive = false;
const targetCamPos = new THREE.Vector3().copy(CAMERA_PRESETS.diorama.position);
const targetOrbit = new THREE.Vector3().copy(CAMERA_PRESETS.diorama.target);

function applyMood(moodId: MoodId) {
  currentMood = moodId;
  const m = MOODS[moodId];
  scene.background = new THREE.Color(m.bgColor);
  scene.fog = new THREE.Fog(m.fogColor, 9.5, 22.0);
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
    beginPlacement(item, true);
  },
  onFeed() {
    creaturesRig.dropFood((Math.random() - 0.5) * 0.65, (Math.random() - 0.5) * 0.65, 5);
    eco.onActiveFeed();
  },
  onRipple() {
    const rx = (Math.random() - 0.5) * 0.9;
    const rz = (Math.random() - 0.5) * 0.9;
    waterRig.triggerRipple(rx, rz, 1.15);
    creaturesRig.spawnBubbleBurst(rx, 1.55, rz, 6);
    creaturesRig.notifyWaterAeration();
    eco.onActiveRipple();
  },
  onPolish() {
    const res = eco.onActivePolish();
    waterRig.triggerRipple(0, 0.35, 0.7);
    creaturesRig.spawnBubbleBurst(0, 1.25, 0.4, 8);
    hud.showToast(`Polished the glass · Clarity boosted (+✦${res.vitalityGain})`);
  },
  onSelectCatalogItem(item) {
    if (item.category === 'fauna') {
      if (!eco.purchaseFauna(item)) return;
      const welcomed = creaturesRig.addCreature(item.id as FaunaItemId);
      selectedPlantId = null;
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
    if (!eco.upgradeTank()) return;
    waterRig.triggerRipple(0, 0, 1.2);
    creaturesRig.spawnBubbleBurst(0, 1.1, 0, 12);
    hud.showToast('Expanded to the 30L Studio Vessel · Higher bioload & happy swimmers!');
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
  onCloseCreatureCard() {
    selectedCreatureId = null;
    selectedPlantId = null;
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
    const [cx, cz] = clampPlacementXZ(pt.x, pt.z, activePlacement.footprint);
    activePlacement.x = cx;
    activePlacement.z = cz;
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

  // 1. Check creatures first
  const creatureHits = raycaster.intersectObjects(creaturesRig.getPickables(), false);
  if (creatureHits.length > 0) {
    const cid = creatureHits[0].object.userData.creatureId as string | undefined;
    if (cid) {
      selectedPlantId = null;
      selectedCreatureId = cid;
      followSelected = false;
      creaturesRig.setSelectedCreature(cid);
      hud.renderCreatureCard(creaturesRig.getCreatureSnapshot(cid, eco.state), false);
      return;
    }
  }

  // 2. Check aquatic plants for Botanical Field Cards
  const plantHits = raycaster.intersectObjects(aquascapeRig.plantPickables, false);
  if (plantHits.length > 0) {
    const pid = plantHits[0].object.userData.plantId as PlantSpeciesId | undefined;
    if (pid) {
      selectedCreatureId = null;
      selectedPlantId = pid;
      followSelected = false;
      creaturesRig.setSelectedCreature(null);
      hud.renderPlantCard(buildPlantSnapshot(pid, eco.state, currentMood));
      return;
    }
  }

  // 3. Otherwise ripple water surface
  const waterHits = raycaster.intersectObject(waterRig.surfaceMesh, false);
  if (waterHits.length > 0) {
    const pt = waterHits[0].point;
    waterRig.triggerRipple(pt.x, pt.z, 1.0);
    creaturesRig.spawnBubbleBurst(pt.x, pt.y - 0.14, pt.z, 4);
    creaturesRig.notifyWaterAeration();
    eco.onActiveRipple();
    return;
  }

  // 4. Clicking empty desk dismisses any open Field Card
  if (selectedCreatureId || selectedPlantId) {
    selectedCreatureId = null;
    selectedPlantId = null;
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
  if (k === 'escape' && (selectedCreatureId || selectedPlantId)) {
    selectedCreatureId = null;
    selectedPlantId = null;
    followSelected = false;
    creaturesRig.setSelectedCreature(null);
    hud.renderCreatureCard(null, false);
  }
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.key.toLowerCase());
});

window.addEventListener('resize', () => {
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  inkPipeline.resize(w, h, dpr);
});

// Initialize Mood & Load Save or Fresh Empty Tank!
applyMood('afternoon');
const loaded = tryLoadSavedGame();
hud.setStarterVisible(!loaded);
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

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  frameIndex += 1;

  if (frameIndex % 2 === 0) {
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

  eco.setAvgHappiness(creaturesRig.getAverageHappiness());
  eco.update(dt);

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
  waterRig.update(elapsed, dt);
  aquascapeRig.update(elapsed);
  decorRig.update(elapsed);
  creaturesRig.update(elapsed, dt, eco.state);

  hudTickAccum += dt;
  if (hudTickAccum >= 0.25) {
    hudTickAccum = 0;
    hud.refreshEcosystem(eco);
    if (selectedCreatureId) {
      hud.renderCreatureCard(
        creaturesRig.getCreatureSnapshot(selectedCreatureId, eco.state),
        followSelected
      );
    } else if (selectedPlantId) {
      hud.renderPlantCard(buildPlantSnapshot(selectedPlantId, eco.state, currentMood));
    }
  }

  // Periodic background auto-save every 10 seconds once started
  saveAccum += dt;
  if (saveAccum >= 10 && eco.state.hasStarted) {
    saveAccum = 0;
    saveGameNow();
  }

  inkPipeline.render(scene, camera, elapsed);
}

animate();
