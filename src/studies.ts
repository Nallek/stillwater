// Specimen review at /models.html. Uses the actual rigs without touching saves.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CATALOG, CatalogItem } from './game/catalog';
import { createWaterSystem } from './scene/water';
import { createAquascape } from './scene/aquascape';
import { disposeSubtreeGeometries } from './scene/mergeUtils';
import { createDecorSystem } from './scene/decor';
import { createCreatures } from './scene/creatures';
import { createInkPipeline } from './post/inkPipeline';
import { MOODS } from './scene/constants';

const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x234b49);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.005, 50);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
const pipeline = createInkPipeline(renderer, innerWidth, innerHeight, 1);
const mood = MOODS.afternoon;
const sun = new THREE.DirectionalLight(mood.sunColor, mood.sunIntensity);
sun.position.set(...mood.sunPos);
const fill = new THREE.DirectionalLight(mood.fillColor, mood.fillIntensity);
fill.position.set(-4.5, 2.8, 3.2);
scene.add(sun, fill, new THREE.HemisphereLight(mood.hemiSky, mood.hemiGround, mood.hemiIntensity));
const water = createWaterSystem();
const bed = createAquascape(water);
const decor = createDecorSystem(bed, water);
const animals = createCreatures(bed, water);
const models = new THREE.Group();
scene.add(models);
const header = document.querySelector('header')!;
const nav = document.querySelector('nav')!;
const caption = document.querySelector('figcaption')!;
const names:Record<string,string> = {
  anubias:'Anubias barteri var. nana', mossCushion:'Taxiphyllum barbieri',
  javaFern:'Microsorum pteropus', vallisneria:'Vallisneria spiralis',
  frogbit:'Limnobium laevigatum', ludwigia:'Ludwigia repens'
};
const options = CATALOG.filter(item => item.category !== 'decor');
const items: THREE.Object3D[] = [];

function button(text: string, parent: Element, callback: () => void) {
  const b = document.createElement('button');
  b.textContent = text;
  b.addEventListener('click', callback);
  parent.appendChild(b);
  return b;
}

function fit() {
  const dpr = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  pipeline.resize(innerWidth, innerHeight, dpr);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const columns = Math.min(items.length, items.length===4 && camera.aspect>2.25 ? 4 : camera.aspect < 1 || items.length===4 ? 2 : 3);
  const rows = Math.ceil(items.length / columns);
  items.forEach((root,i) => {
    const n = Math.min(columns, items.length - columns*Math.floor(i / columns));
    root.position.set((i%columns - (n-1)/2)*1.1, ((rows-1)/2 - Math.floor(i/columns)), 0);
  });
  orbit.target.set(0,0,0);
  const single = items.length===1;
  const flat = !!items[0].userData.wide;
  const extent = single ? (flat ? .74 : 1.05) : rows*.97;
  const room = Math.max(.42, 1-(header.offsetHeight+nav.offsetHeight+70)/innerHeight);
  camera.position.set(0,0,Math.max(extent/room,columns*1.11/camera.aspect)*1.94);
  orbit.update();
  invalidate();
}

function display(list: CatalogItem[]) {
  for (const old of items) if (old.userData.plant) disposeSubtreeGeometries(old);
  caption.textContent = list.length===1
    ? names[list[0].id] ?? list[0].tagline.split(' · ')[0] : '';
  models.clear();
  items.length = 0;
  animals.clearPreview();
  decor.clearAndRebuild([]);
  for (const [i, item] of list.entries()) {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    if (item.category === 'fauna') {
      animals.addCreature(item.id as Parameters<typeof animals.addCreature>[0]);
      const animal = animals.group.children.at(-1)!;
      animal.position.set(0,0,0);
      animal.rotation.set(0, -Math.PI*0.5, 0);
      pivot.add(animal);
    } else {
      root.userData.plant = true;
      pivot.add(decor.createPlantModel(item.id as Parameters<typeof decor.createPlantModel>[0],i));
      pivot.rotation.x = item.id === 'frogbit' ? 0.95 : 0.22;
      pivot.rotation.y = 0.28;
    }
    const bounds = new THREE.Box3();
    pivot.updateMatrixWorld(true);
    pivot.traverse(m => {
      if (m instanceof THREE.Mesh && m.material.visible) bounds.expandByObject(m, true);
    });
    const size = bounds.getSize(new THREE.Vector3());
    root.userData.wide = size.y < size.x*.57;
    pivot.position.copy(bounds.getCenter(new THREE.Vector3())).negate();
    root.add(pivot);
    root.scale.setScalar(0.95 / Math.max(size.x, size.y, size.z, 0.01));
    models.add(root);
    items.push(root);
  }
  for (const b of document.querySelectorAll('nav button')) {
    b.classList.toggle('active', list.length === 1 && b.textContent === list[0].name);
  }
  fit();
}
button('Fish',header,()=>display(options.filter(x=>['rasbora','danio','gourami','corydoras'].includes(x.id))));
button('Invertebrates',header,()=>display(options.filter(x=>['shrimp','blueShrimp','snail'].includes(x.id))));
button('Plants',header,()=>display(options.filter(x=>x.category==='plants')));
button('Reset view',header,fit);
button('Background',header,()=>{
  const bg = scene.background as THREE.Color;
  bg.setHex(bg.getHex()===0x234b49 ? 0xe5dfc9 : 0x234b49);
  invalidate();
});
for (const item of options) button(item.name,nav,()=>display([item]));
window.addEventListener('resize',fit);
// Only draw during a change, including the damping frames after a drag.
let pending = false;
function invalidate(){
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    orbit.update();
    pipeline.render(scene,camera,0);
  });
}
orbit.addEventListener('change', invalidate);
display(options.filter(x=>['rasbora','danio','gourami','corydoras'].includes(x.id)));
