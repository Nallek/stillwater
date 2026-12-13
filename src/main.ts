import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DecorItemId, FaunaItemId, PlantItemId } from './game/catalog';
import { createEcosystemEngine } from './game/ecosystem';
import { PlantSpeciesId, buildPlantSnapshot } from './game/plants';
import { createInkPipeline } from './post/inkPipeline';
import { createAquascape } from './scene/aquascape';
import { CAMERA_PRESETS, MOODS, MoodId } from './scene/constants';
import { createCreatures } from './scene/creatures';
import { createDecorSystem } from './scene/decor';
import { createEnvironment } from './scene/environment';
import { createTankGlass } from './scene/tank';
import { createWaterSystem } from './scene/water';
import { createHud } from './ui/hud';

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

// Renderer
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

// Ecosystem Simulation + 3D World Layers
const eco = createEcosystemEngine();

const envRig = createEnvironment();
scene.add(envRig.group);

const waterRig = createWaterSystem();
scene.add(waterRig.group);

const aquascapeRig = createAquascape(waterRig);
scene.add(aquascapeRig.group);

const decorRig = createDecorSystem(aquascapeRig, waterRig);
scene.add(decorRig.group);

const creaturesRig = createCreatures(aquascapeRig, waterRig);
scene.add(creaturesRig.group);

const tankRig = createTankGlass();
scene.add(tankRig.group);

// Hand-drawn Ink + Cozy Painted Diorama Pipeline
const inkPipeline = createInkPipeline(renderer, window.innerWidth, window.innerHeight, dpr);

// Camera Presets & Individual Follow Mode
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

let currentMood: MoodId = 'afternoon';
let selectedCreatureId: string | null = null;
let selectedPlantId: PlantSpeciesId | null = null;
let followSelected = false;
const followPos = new THREE.Vector3();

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
}

// Wire Minimalistic Sketchbook HUD
const hud = createHud(eco, {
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
  onBuyItem(item) {
    const prevCount = eco.state.counts[item.id];
    if (!eco.purchaseItem(item)) return;

    if (item.category === 'plants') {
      const pos = decorRig.placePlant(item.id as PlantItemId, prevCount);
      if (pos) {
        creaturesRig.spawnBubbleBurst(pos.x, Math.min(1.7, pos.y + 0.25), pos.z, 6);
        waterRig.triggerRipple(pos.x, pos.z, 0.65);
      }
      hud.showToast(`Planted ${item.name}!`);
    } else if (item.category === 'decor') {
      const pos = decorRig.placeDecor(item.id as DecorItemId, prevCount);
      if (pos) {
        creaturesRig.spawnBubbleBurst(pos.x, pos.y + 0.18, pos.z, 6);
        waterRig.triggerRipple(pos.x, pos.z, 0.8);
      }
      hud.showToast(`Placed ${item.name} in the tank!`);
    } else {
      const welcomed = creaturesRig.addCreature(item.id as FaunaItemId);
      selectedPlantId = null;
      selectedCreatureId = welcomed.id;
      followSelected = false;
      creaturesRig.setSelectedCreature(welcomed.id);
      hud.renderCreatureCard(creaturesRig.getCreatureSnapshot(welcomed.id, eco.state), false);
      hud.showToast(`Welcomed ${welcomed.name} (${item.name})!`);
    }
    hud.refreshEcosystem(eco);
  },
  onUpgradeVessel() {
    if (!eco.upgradeTank()) return;
    waterRig.triggerRipple(0, 0, 1.2);
    creaturesRig.spawnBubbleBurst(0, 1.1, 0, 12);
    hud.showToast('Expanded to the 30L Studio Vessel · Higher bioload & happy swimmers!');
    hud.refreshEcosystem(eco);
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

controls.addEventListener('start', () => {
  cameraLerpActive = false;
});

// Raycasting: Click ANY creature to inspect its Field Card; click water surface to ripple!
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let downX = 0;
let downY = 0;

function setPointerRay(clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
}

canvas.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});

canvas.addEventListener('pointerup', (e) => {
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved > 6) return;

  setPointerRay(e.clientX, e.clientY);

  // 1. Check creatures first (generous hit-spheres make even moving fish easy to click!)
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

  // 2. Check aquatic plants for clickable Botanical Field Cards!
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

  // 3. Otherwise check water surface for tactile ripples + aeration!
  const waterHits = raycaster.intersectObject(waterRig.surfaceMesh, false);
  if (waterHits.length > 0) {
    const pt = waterHits[0].point;
    waterRig.triggerRipple(pt.x, pt.z, 1.0);
    creaturesRig.spawnBubbleBurst(pt.x, pt.y - 0.14, pt.z, 4);
    creaturesRig.notifyWaterAeration();
    eco.onActiveRipple();
    return;
  }

  // 4. Clicking empty desk gently dismisses any open Field Card
  if (selectedCreatureId || selectedPlantId) {
    selectedCreatureId = null;
    selectedPlantId = null;
    followSelected = false;
    creaturesRig.setSelectedCreature(null);
    hud.renderCreatureCard(null, false);
  }
});

canvas.addEventListener('dblclick', (e) => {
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
  if (e.key === 'Escape' && (selectedCreatureId || selectedPlantId)) {
    selectedCreatureId = null;
    selectedPlantId = null;
    followSelected = false;
    creaturesRig.setSelectedCreature(null);
    hud.renderCreatureCard(null, false);
  }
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

// Initialize default mood & subtle welcome whisper
applyMood('afternoon');
setTimeout(() => {
  waterRig.triggerRipple(0.12, -0.05, 0.85);
  hud.showToast('Click any creature or plant to inspect its field card');
}, 400);

// Animation & Ecosystem Loop
const clock = new THREE.Clock();
let elapsed = 0;
let hudTickAccum = 0;
let frameIndex = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  frameIndex += 1;
  // Refresh soft shadow map every 2nd frame (halves shadow-pass GPU cost with silky smooth shadows!)
  if (frameIndex % 2 === 0) {
    renderer.shadowMap.needsUpdate = true;
  }

  // Step coupled ecosystem simulation
  eco.setAvgHappiness(creaturesRig.getAverageHappiness());
  eco.update(dt);

  // Camera smooth preset or individual follow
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

  // Refresh HUD & open Creature Field Card ~4x/sec (lightweight DOM updates!)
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

  inkPipeline.render(scene, camera, elapsed);
}

animate();
