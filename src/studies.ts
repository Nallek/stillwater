// Specimen review at /models.html. Uses the actual rigs without touching saves.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { naturalHistory } from './game/naturalHistory';
import { seaTime } from './scene/pigment';
import { isCritter, isOcean } from './game/critters';
import { studyAngles } from './scene/tideLife';
import { reefFish, isMarine } from './game/reef';
import { gardenItems } from './game/garden';
import { GUIDE_IDS, GARDEN_FISH } from './game/fieldGuide';
import { CATALOG, CatalogItem } from './game/catalog';
import { createWaterSystem } from './scene/water';
import { createAquascape } from './scene/aquascape';
import { disposeSubtreeGeometries } from './scene/mergeUtils';
import { createDecorSystem } from './scene/decor';
import { createCreatures } from './scene/creatures';
import { createInkPipeline } from './post/inkPipeline';
import { createCozyCat, CatRig, CatActivity } from './scene/cat';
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
const names: Record<string, string> = {
  anubias: 'Anubias barteri var. nana', mossCushion: 'Taxiphyllum barbieri',
  javaFern: 'Microsorum pteropus', vallisneria: 'Vallisneria spiralis',
  frogbit: 'Limnobium laevigatum', ludwigia: 'Ludwigia repens'
};
const groups = {
  Sharks: CATALOG.filter(x=>['blacktip','hammerhead','whale'].includes(x.id)),
  Rays: CATALOG.filter(x=>['eagle','southern','ribbonRay'].includes(x.id)),
  Dens: CATALOG.filter(x=>['giantPacific','blueRing','greenMoray','zebraMoray','gardenEel'].includes(x.id)),
  Fish: CATALOG.filter(x => ['rasbora', 'danio', 'gourami', 'corydoras'].includes(x.id)),
  Shoals: CATALOG.filter(x => GUIDE_IDS.slice(0, 7).some(id => id === x.id)),
  Showpieces: CATALOG.filter(x => GUIDE_IDS.slice(7,14).some(id => id === x.id)),
  Rivers: CATALOG.filter(x => GARDEN_FISH.slice(0,5).some(id => id === x.id)),
  Jewels: CATALOG.filter(x => GARDEN_FISH.slice(5).some(id => id === x.id)),
  Gardens: gardenItems,
  Drifters: CATALOG.filter(x=>['pacific','pygmy','luna','lagoonJelly','nettle','cuttle'].includes(x.id)),
  Rockpool: CATALOG.filter(x=>['sally','boxer','batStar','blueStar','bunny','mantis'].includes(x.id)),
  Lagoon: CATALOG.filter(x=>reefFish.slice(0,6).some(id=>id===x.id)),
  Ocean: CATALOG.filter(x=>reefFish.slice(6).some(id=>id===x.id)),
  Corals: CATALOG.filter(x=>['staghorn','plate','brain','buttons','fan','torch'].includes(x.id)),
  Tidepool: CATALOG.filter(x=>['magnifica','bubbletip','clam','arch','rock','conch','cleaner'].includes(x.id)),
  Invertebrates: CATALOG.filter(x => ['shrimp', 'blueShrimp', 'snail'].includes(x.id)),
  Plants: CATALOG.filter(x => x.category === 'plants' && !gardenItems.includes(x) && !isMarine(x.id)),
  Hardscape: CATALOG.filter(x => x.category === 'decor' && !gardenItems.includes(x) && !isMarine(x.id)),
};
const groupButtons = new Map<CatalogItem[], HTMLButtonElement>();
const items: THREE.Object3D[] = [];
let potato: CatRig | undefined;
let portrait = false, flowing = false;
let closeEye:THREE.Vector3|undefined;
let eyeRange=.47;
const eyeSubjects = ['cuttle','giantPacific','greenMoray','gardenEel','hammerhead','ribbonRay','mantis','pacific','cardinal','wrasse','mandarin','panda','discus','betta','shark'];
const eyeList = eyeSubjects.map(id=>CATALOG.find(item=>item.id===id)!);
const studio = new THREE.Group();
let shelf: THREE.Mesh;
const focus = new THREE.Vector3();
const lastFocus = new THREE.Vector3();
const look = new THREE.Vector3();
let elapsed = 0, lastTime = 0;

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
  if (portrait) {
    const room = Math.max(.38, 1 - (header.offsetHeight + nav.offsetHeight + 82) / innerHeight);
    const range = Math.max(1.95 / room, 2.73 / camera.aspect) * 1.96;
    camera.position.set(-.68, .34, .75).setLength(range);
    orbit.target.set(0, 0, 0);
    orbit.update();
    invalidate();
    return;
  }
  if(closeEye) {
    // Aim at the actual lens, independent of the scale of the specimen.
    orbit.target.copy(closeEye);
    const d=eyeRange*Math.max(1,1/camera.aspect);
    camera.position.copy(closeEye).add(new THREE.Vector3(-.065*d,.08*d,d));
    orbit.update();
    invalidate();
    return;
  }
  const columns = Math.min(items.length, (items.length === 4 && camera.aspect > 2.25 || items.length >= 7 && camera.aspect > 1.2) ? 4 : camera.aspect < 1 || items.length === 4 ? 2 : 3);
  const rows = Math.ceil(items.length / columns);
  items.forEach((root, i) => {
    const n = Math.min(columns, items.length - columns * Math.floor(i / columns));
    root.position.set((i % columns - (n - 1) / 2) * 1.1, ((rows - 1) / 2 - Math.floor(i / columns)), 0);
  });
  orbit.target.set(0, 0, 0);
  const single = items.length === 1;
  const flat = !!items[0].userData.wide;
  const extent = single ? (items[0].userData.octopus ? .694 : flat ? .74 : 1.05) : rows * 1.015;
  caption.style.top = innerWidth<=1680 ? header.offsetTop+header.offsetHeight+6+'px' : '';
  const room = Math.max(.42, 1 - (header.offsetHeight + nav.offsetHeight + 70) / innerHeight);
  camera.position.set(0, 0, Math.max(extent / room, columns * 1.11 / camera.aspect) * 1.94);
  orbit.update();
  invalidate();
}

function clearDisplay() {
  for (const old of items) if (old.userData.placeable) disposeSubtreeGeometries(old);
  closeEye=undefined;
  items.length = 0;
  models.clear();
  animals.clearPreview();
  decor.clearAndRebuild([]);
  nav.replaceChildren();
  caption.textContent = '';
  for (const b of header.querySelectorAll('button.active')) {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  }
}

function display(list: CatalogItem[], study=false) {
  clearDisplay();
  portrait = false;
  const natural=list.some(item=>item.category==='fauna');
  pipeline.setParams({inkStrength:natural?.09:.32,inkWobble:natural?.04:.23,paperGrain:natural?.05:.19,warmth:natural?.05:.32});
  flowing = list.some(item => isCritter(item.id) || ['magnifica','bubbletip','torch'].includes(item.id));
  lastTime = 0;
  caption.textContent = list.length === 1
    ? names[list[0].id] ?? list[0].tagline.split(' · ')[0] : '';
  for (const [group, trigger] of groupButtons) {
    const active = !study && group.includes(list[0]);
    trigger.classList.toggle('active', active);
    trigger.setAttribute('aria-pressed', String(active));
    if (active) {
      nav.replaceChildren();
      for (const item of group) button(item.name, nav, () => display([item]));
    }
  }
  if(study){
    eyesTab.setAttribute('aria-pressed','true');
    eyesTab.classList.add('active');
    for(const subject of eyeList)button(subject.name,nav,()=>display([subject],true));
  }
  for (const item of list) {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    if (item.category === 'fauna') {
      animals.addCreature(item.id as Parameters<typeof animals.addCreature>[0]);
      const animal = animals.group.children.at(-1)!;
      animal.position.set(0, 0, 0);
      animal.rotation.set(0, -Math.PI * 0.5, 0);
      if(isCritter(item.id)){
        if(isOcean(item.id))animal.scale.setScalar(1);
        const [tilt,yaw]=studyAngles(item.id);
        animal.rotation.y=yaw;
        pivot.rotation.x=tilt;
      }
      pivot.add(animal);
    } else {
      root.userData.placeable = true;
      pivot.add(decor.createPlaceableModel(item.id as Parameters<typeof decor.createPlaceableModel>[0]));
      pivot.rotation.x = item.id === 'clam' ? .88 : item.id === 'buttons' ? .69 :
        item.id === 'magnifica' || item.id === 'bubbletip' ? .43 : item.id === 'frogbit' ? .95 : item.id === 'almondLeaf' ? 1.1 : item.category === 'decor' ? .37 : .22;
      pivot.rotation.y = item.id === 'terracottaHide' ? -.96 : item.id === 'amphora' ? .76 : .28;
    }
    const bounds = new THREE.Box3();
    pivot.updateMatrixWorld(true);
    pivot.traverse(m => {
      if (m instanceof THREE.Mesh && m.material.visible) bounds.expandByObject(m, true);
    });
    const size = bounds.getSize(new THREE.Vector3());
    root.userData.wide = size.y < size.x * .57;
    root.userData.octopus=item.id==='giantPacific'||item.id==='blueRing';
    pivot.position.copy(bounds.getCenter(new THREE.Vector3())).negate();
    root.add(pivot);
    const reach=item.id==='giantPacific'||item.id==='blueRing'?1.86:0;
    root.scale.setScalar(0.95 / Math.max(size.x, size.y, size.z, reach, .01));
    models.add(root);
    if(study){
      root.updateMatrixWorld(true);
      eyeRange=item.id==='cuttle'?.88:item.id==='mantis'?.79:item.id==='pacific'?.65:.48;
      const eye=root.getObjectByName('fishEyes') as THREE.Mesh | undefined;
      const stalk=root.getObjectByName('leftEye');
      const subject=pivot.children[0];
      if(subject.userData.focus){
        closeEye=subject.localToWorld(new THREE.Vector3().fromArray(subject.userData.focus));
        eyeRange=item.id==='gardenEel'?.52:item.id==='giantPacific'?.51:item.id==='hammerhead'?.72:.53;
      }else if(eye){
        const p=eye.geometry.attributes.position;
        closeEye=eye.localToWorld(new THREE.Vector3(p.getX(0),p.getY(0),p.getZ(0)));
      }else if(stalk)closeEye=stalk.getWorldPosition(new THREE.Vector3());
      else if(item.id==='cuttle') closeEye=pivot.children[0].localToWorld(new THREE.Vector3(.146,.039,.129));
    }
    items.push(root);
  }
  for (const b of document.querySelectorAll('nav button')) {
    b.classList.toggle('active', list.length === 1 && b.textContent === list[0].name);
  }
  fit();
}
for (const [name, group] of Object.entries(groups)) {
  groupButtons.set(group, button(name, header, () => display(group)));
}
const eyesTab=button('Eyes',header,()=>display([eyeList[0]],true));
const guide=document.querySelector<HTMLDialogElement>('#habits')!;
const search=guide.querySelector<HTMLInputElement>('#habit-search')!;
const results=guide.querySelector('#habit-list')!;
const count=guide.querySelector('#habit-count')!;
const entries=CATALOG.filter(item=>Object.hasOwn(naturalHistory,item.id))
  .sort((a,b)=>a.name.localeCompare(b.name));
function filterGuide(){
  const q=search.value.trim().toLowerCase().split(/\s+/)
    .map(word=>word.replace(/octopuses$/,'octopus').replace(/ies$/,'y').replace(/s$/,'').replace(/ing$/,''));
  results.replaceChildren();
  for(const item of entries){
    const note=naturalHistory[item.id as keyof typeof naturalHistory];
    const alias=item.id.endsWith('Moray')?'moray eel':item.id==='gardenEel'?'eel':item.id==='cuttle'?'cuttlefish':'';
    const words=(item.name+' '+item.tagline+' '+alias+' '+note).toLowerCase().split(/[^a-z0-9]+/);
    if(!q.every(term=>words.some(word=>word.startsWith(term))))continue;
    const row=button('',results,()=>{guide.close();display([item]);});
    row.style.setProperty('--swatch',item.accentColor);
    const name=document.createElement('b'),arrow=document.createElement('i'),text=document.createElement('span');
    name.textContent=item.name;
    arrow.textContent='↗';
    arrow.setAttribute('aria-hidden','true');
    text.textContent=note;
    row.append(name,arrow,text);
  }
  count.textContent=results.childElementCount+' of '+entries.length;
  if(!results.childElementCount){
    const empty=document.createElement('p');
    empty.textContent='No matches. Try a name or a shorter word.';
    results.appendChild(empty);
  }
  guide.scrollTop=0;
}
function openGuide(){
  filterGuide();
  guide.showModal();
  search.select();
}
guide.querySelector('button')!.addEventListener('click',()=>guide.close());
search.addEventListener('input',filterGuide);
button('Behaviour',header,openGuide);
const poseLabels: Record<CatActivity, string> = {
  watching: 'Watch fish', sleeping: 'Nap', rolled: 'Belly up',
  windowsill: 'Windowsill', strolling: 'Stroll', standing: 'Stand',
};
const poseButtons = new Map<CatActivity, HTMLButtonElement>();
const catTab = button('Potato', header, showPotato);
function showPotato() {
  pipeline.setParams({inkStrength:.45,inkWobble:.35,paperGrain:.28,warmth:.18});
  clearDisplay();
  portrait = true;
  flowing = false;
  catTab.classList.add('active');
  catTab.setAttribute('aria-pressed', 'true');
  if (!potato) {
    potato = createCozyCat();
    potato.setAutoMode(false);
    studio.add(potato.group);
    shelf = new THREE.Mesh(new THREE.BoxGeometry(2.42, .105, .84),
      new THREE.MeshStandardMaterial({ color: 0x995832 }));
    shelf.position.set(2.83, 1.177, -2.978);
    studio.add(shelf);
  }
  models.add(studio);
  lastTime = 0;
  poseButtons.clear();
  for (const pose of Object.keys(poseLabels) as CatActivity[]) {
    poseButtons.set(pose, button(poseLabels[pose], nav, () => potato!.setPose(pose)));
  }
  button('Pet', nav, () => potato!.pet());
  fit();
}

function renderPotato(now: number) {
  if (!potato) return;
  const dt = lastTime ? Math.min((now - lastTime) * .001, .05) : 0;
  elapsed += dt;
  look.set(.16, 1.1 + .51 * Math.cos(elapsed * 1.11), .9 * Math.sin(elapsed * .66));
  potato.update(elapsed, dt, look);
  const root = potato.pickables[0].parent!;
  shelf.visible = root.position.z < -.48;
  focus.copy(root.position).add(potato.pickables[0].position);
  focus.z -= .12;
  focus.y += .045;
  if (!lastTime) lastFocus.copy(focus);
  lastFocus.lerp(focus, 1 - Math.exp(-dt * 11));
  studio.position.copy(lastFocus).negate();
  const pose = potato.getActivity();
  for (const [key, b] of poseButtons) {
    if (b.classList.contains('active') === (key === pose)) continue;
    b.classList.toggle('active', key === pose);
    b.setAttribute('aria-pressed', String(key === pose));
  }
  lastTime = now;
}

button('Reset view', header, fit);
button('Background', header, () => {
  const bg = scene.background as THREE.Color;
  bg.setHex(bg.getHex() === 0x234b49 ? 0xe5dfc9 : 0x234b49);
  invalidate();
});
window.addEventListener('resize', fit);
// Only draw during a change, including the damping frames after a drag.
let pending = false;
function invalidate() {
  if (pending) return;
  pending = true;
  requestAnimationFrame((now) => {
    pending = false;
    orbit.update();
    if (portrait) renderPotato(now);
    if (flowing) {
      const dt = lastTime ? Math.min((now - lastTime) * .001, .05) : 0;
      elapsed += dt;
      lastTime = now;
      water.update(elapsed, dt);
      seaTime.value=elapsed;
      animals.animateStudies(elapsed);
    }
    pipeline.render(scene, camera, elapsed);
    if (portrait || flowing) invalidate();
  });
}
orbit.addEventListener('change', invalidate);
const subject = location.hash.slice(1);
if (subject.toLowerCase() === 'potato') showPotato();
else if(subject.toLowerCase()==='habits'){display(groups.Fish);openGuide();}
else if (subject.toLowerCase()==='eyes') display([eyeList[0]],true);
else if (subject && CATALOG.some(item => item.id === subject)) display(CATALOG.filter(item => item.id === subject));
else display(Object.entries(groups).find(([name]) => name.toLowerCase() === subject.toLowerCase())?.[1] ?? groups.Fish);
