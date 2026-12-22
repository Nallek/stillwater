import { critterArt } from './critterArt';
import { isCritter, volume } from '../game/critters';
import { getCatalogItem } from '../game/catalog';
import type { EcosystemEngine, EcosystemState } from '../game/ecosystem';
import { activeHabitat, Habitat, HABITATS, saveKey } from '../game/habitats';
import { TANK_TIERS } from '../scene/constants';
import { specimenPlate } from '../scene/freshwater';

// Miniature field illustrations. Reuse the specimen artwork painted for
// the actual fish. Generate these lazily, without a second WebGL context.
const prints = new Map<string,string>();
function miniature(h: Habitat) {
  const cached = prints.get(h.id);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width=630; canvas.height=234;
  const c = canvas.getContext('2d')!;
  c.scale(2,2);
  let seed=h.liters;
  const random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const tint=c.createLinearGradient(0,0,0,117);
  tint.addColorStop(0,h.light);tint.addColorStop(.4,h.tint);tint.addColorStop(1,'#134247');
  c.fillStyle=tint;c.fillRect(0,0,315,117);
  for(let i=0;i<8;i++) {
    const x=random()*365;
    c.fillStyle='#fffcdb20';c.beginPath();c.moveTo(x,0);c.lineTo(x+random()*28,0);
    c.lineTo(x-58,117);c.lineTo(x-83,117);c.fill();
  }
  if(h.sea){
    // Watercolour negative space between the two reef walls.
    const coral=(x:number,y:number,length:number,a:number,depth:number)=>{
      const u=x+length*Math.sin(a), v=y-length*Math.cos(a);
      c.lineWidth=2.3*depth;c.lineCap='round';
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x,y-length*.5,u,v);c.stroke();
      if(depth>1)for(const s of [-1,1])coral(u,v,length*(.59+.2*random()),a+s*(.21+.52*random()),depth-1);
    };
    for(let i=0;i<31;i++){
      const x=random()*315;
      c.strokeStyle=['#04374e92','#325483ac','#765386ae','#ed795aac','#651d56ac'][Math.floor(i/7)];
      coral(x,123,6+random()*26*Math.abs(x/158-1),random()*.8-.4,4);
    }
    c.fillStyle='#062c4ac0';
    for(let j=0;j<37;j++){
      const x=random()*315;
      c.beginPath();c.ellipse(x,121,17,random()*28,0,0,Math.PI*2);c.fill();
    }
  }else for(let layer=0;layer<3;layer++){
    c.fillStyle=['#21484446','#143f4766','#0e343cc4'][layer];
    for(let i=0;i<48;i++){
      const x=random()*315, y=117-(.16+Math.abs(x/158-1))*random()*(103-layer*24);
      const w=3+random()*10, lean=13*(random()-.5)+9*h.flow;
      c.beginPath();c.moveTo(x,118);
      c.bezierCurveTo(x-w,95,x+lean-w,y+8,x+lean,y);
      c.bezierCurveTo(x+lean+w,y+12,x+w,89,x,118);c.fill();
    }
    for(let i=0;i<20;i++){
      const x=random()*315;
      c.beginPath();c.ellipse(x,113,random()*22+4,random()*(6+15*Math.abs(x/158-1)),random()*.3,0,Math.PI*2);c.fill();
    }
  }
  for(let i=0;i<56;i++){
    const x=random()*315,y=random()*112;
    c.strokeStyle='#fffce894';c.lineWidth=.75;c.beginPath();c.arc(x,y,.5+random()**4*3,0,Math.PI*2);c.stroke();
  }
  for(let i=0;i<4200;i++){
    c.fillStyle=i%2?'#fff9df1b':'#0d24391a';c.fillRect(random()*315,random()*117,1,.7);
  }
  const url=canvas.toDataURL();
  prints.set(h.id,url);
  return url;
}

function saved(h?: Habitat): Partial<EcosystemState> | undefined {
  try {
    const raw=localStorage.getItem(saveKey(h));
    return raw ? JSON.parse(raw)?.eco : undefined;
  } catch { return; }
}

export function setupCollection(eco: EcosystemEngine, switchTo: (h?: Habitat)=>void) {
  const panel = document.querySelector<HTMLDialogElement>('#collection')!;
  const shelf = document.getElementById('tank-shelf')!;
  let selectedSet='ocean';
  const controls=Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-set]'));
  function showSet(id:string) {
    selectedSet=id;
    for (const button of controls) button.setAttribute('aria-pressed',String(button.dataset.set===id));
    for (const card of shelf.querySelectorAll<HTMLButtonElement>('[data-bank]'))
      card.hidden=id!=='all' && card.dataset.bank!==id;
    shelf.dataset.view=id;
  }
  for(const button of controls)button.addEventListener('click',()=>showSet(button.dataset.set!));
  function open() {
    shelf.replaceChildren();
    let awards = 0;
    const wild=HABITATS.slice(6).filter(h=>!h.sea);
    const sea=HABITATS.filter(h=>h.sea);
    const bank=(h:Habitat)=>h.ocean?'ocean':h.sea?'sea':wild.includes(h)?'wild':'classic';
    for (const h of [undefined,...sea,...wild,...HABITATS.slice(0,6)]) {
      const current = h === activeHabitat;
      const state = current ? eco.state : saved(h);
      const started = !!state?.hasStarted;
      if (state?.habitatComplete && h) awards++;
      const status = current ? 'Open' : started ? 'Day ' + Math.floor(state.dayCount ?? 1) : h ? 'Explore' : 'Start';
      const card=document.createElement('button');
      card.className=h?'habitat-card':'home-card';
      card.setAttribute('aria-current',String(current));
      const label=h?.name ?? 'Home aquarium';
      const info = h ? volume(h.liters) + ' · ' + h.type : TANK_TIERS[state?.tankTier ?? 1].name + ' · ' + (started ? 'Day '+Math.floor(state.dayCount ?? 1) : 'Build from scratch');
      if(h){
        card.dataset.bank=bank(h);
        const scene = document.createElement('span');
        scene.className='miniature';
        scene.style.backgroundImage='url('+miniature(h)+')';
        const fish = document.createElement('img');
        if(isCritter(h.hero)){
          fish.src=critterArt(h.hero);
          fish.className='sea-portrait';
        } else fish.src=specimenPlate(h.hero);
        fish.alt='';
        scene.append(fish);
        card.append(scene);
      }
      const detail = document.createElement('span');
      detail.className='habitat-info';
      detail.innerHTML = '<strong>'+label+'</strong><small>'+info+'</small>';
      if(h){
        const feature = document.createElement('span');
        feature.textContent = getCatalogItem(h.hero)!.name + (state?.habitatComplete ? ' · ★ Goal complete' : '');
        detail.append(feature);
        card.title=h.description;
      }
      const tag = document.createElement('span');
      tag.className='habitat-tag';
      tag.textContent=status;
      card.append(detail,tag);
      card.addEventListener('click',()=>{
        panel.close();
        if(!current) switchTo(h);
      });
      shelf.append(card);
    }
    document.getElementById('habitat-awards')!.textContent='★ ' + awards + ' / ' + HABITATS.length + ' habitat goals';
    if(activeHabitat && selectedSet!=='all') selectedSet=bank(activeHabitat);
    showSet(selectedSet);
    panel.showModal();
    panel.scrollTop=0;
  }
  for(const id of ['btn-tanks','browse-tanks']) document.getElementById(id)!.addEventListener('click',open);
  document.getElementById('close-collection')!.addEventListener('click',()=>panel.close());
  panel.addEventListener('click',e=>{
    if(e.target!==panel)return;
    const b=panel.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)panel.close();
  });
}
