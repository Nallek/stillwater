import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createInkPipeline } from './post/inkPipeline';
import { createAquascape } from './scene/aquascape';
import { CAMERA_PRESETS, MOODS, MoodId } from './scene/constants';
import { createCreatures } from './scene/creatures';
import { createEnvironment } from './scene/environment';
import { createTankGlass } from './scene/tank';
import { createWaterSystem } from './scene/water';
import { bindLookDevControls } from './ui/controls';

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
let dpr = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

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
controls.minDistance = 1.65;
controls.maxDistance = 8.4;
controls.minPolarAngle = 0.18;
controls.maxPolarAngle = Math.PI * 0.482;
controls.update();

const sunLight = new THREE.DirectionalLight(MOODS.afternoon.sunColor, MOODS.afternoon.sunIntensity);
sunLight.position.set(...MOODS.afternoon.sunPos);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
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

const envRig = createEnvironment();
scene.add(envRig.group);

const waterRig = createWaterSystem();
scene.add(waterRig.group);

const aquascapeRig = createAquascape(waterRig);
scene.add(aquascapeRig.group);

const creaturesRig = createCreatures(aquascapeRig, waterRig);
scene.add(creaturesRig.group);

const tankRig = createTankGlass();
scene.add(tankRig.group);

const inkPipeline = createInkPipeline(renderer, window.innerWidth, window.innerHeight, dpr);

let cameraLerpActive = false;
const targetCamPos = new THREE.Vector3().copy(CAMERA_PRESETS.diorama.position);
const targetOrbit = new THREE.Vector3().copy(CAMERA_PRESETS.diorama.target);

function applyMood(moodId: MoodId) {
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

  inkPipeline.setParams({
    warmth: m.warmth,
    inkColor: m.inkColor,
  });
}

const uiApi = bindLookDevControls({
  onFeed() {
    creaturesRig.dropFood((Math.random() - 0.5) * 0.65, (Math.random() - 0.5) * 0.65, 5);
  },
  onRipple() {
    const rx = (Math.random() - 0.5) * 0.9;
    const rz = (Math.random() - 0.5) * 0.9;
    waterRig.triggerRipple(rx, rz, 1.15);
    creaturesRig.spawnBubbleBurst(rx, 1.55, rz, 6);
  },
  onCameraPreset(key) {
    const preset = CAMERA_PRESETS[key];
    if (!preset) return;
    targetCamPos.copy(preset.position);
    targetOrbit.copy(preset.target);
    cameraLerpActive = true;
  },
  onMoodChange(mood) {
    applyMood(mood);
  },
  onInkStrength(val) {
    inkPipeline.setParams({ inkStrength: val });
    const edgeMat = tankRig.edgeLines.material as THREE.LineBasicMaterial;
    edgeMat.opacity = 0.14 + val * 0.58;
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
});

controls.addEventListener('start', () => {
  if (cameraLerpActive) {
    cameraLerpActive = false;
    uiApi.clearActiveCameraPreset();
  }
});

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let downX = 0;
let downY = 0;

function raycastWater(clientX: number, clientY: number): THREE.Vector3 | null {
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(waterRig.surfaceMesh, false);
  return hits.length > 0 ? hits[0].point : null;
}

canvas.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});

canvas.addEventListener('pointerup', (e) => {
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved > 6) return;
  const pt = raycastWater(e.clientX, e.clientY);
  if (pt) {
    waterRig.triggerRipple(pt.x, pt.z, 1.0);
    creaturesRig.spawnBubbleBurst(pt.x, pt.y - 0.14, pt.z, 4);
  }
});

canvas.addEventListener('dblclick', (e) => {
  const pt = raycastWater(e.clientX, e.clientY);
  if (pt) {
    creaturesRig.dropFood(pt.x, pt.z, 5);
  } else {
    creaturesRig.dropFood(0.05, 0.05, 5);
  }
});

window.addEventListener('resize', () => {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  inkPipeline.resize(w, h, dpr);
});

applyMood('afternoon');
setTimeout(() => {
  waterRig.triggerRipple(0.12, -0.05, 0.85);
}, 350);

const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (cameraLerpActive) {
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
  creaturesRig.update(elapsed, dt);

  inkPipeline.render(scene, camera, elapsed);
}

animate();
