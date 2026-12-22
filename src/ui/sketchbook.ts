import { isCritter, critters } from '../game/critters';
import { isMarine, isColony } from '../game/reef';
import { CatalogItem, CatalogItemId, FaunaItemId, getCatalogItem } from '../game/catalog';
import { FIELD_GUIDE, isGuideFish } from '../game/fieldGuide';
import { Habitat, HABITATS, activeHabitat } from '../game/habitats';
import { grounds, subjects, recordSketch, readBook, Notebook, BOOK_KEY } from '../game/sketchbook';
import { buildPlantSnapshot, PlantSpeciesId } from '../game/plants';
import type { EcosystemEngine } from '../game/ecosystem';
import { illustrate } from './illustrations';

const el = (id:string)=>document.getElementById(id)!;
let entries:Notebook={};
function load() {
  try { entries=readBook(localStorage); } catch { entries={}; }
}
export function sketchAction(id:CatalogItemId){
  const button=el('sketch');
  button.hidden=getCatalogItem(id)?.category==='decor';
  if(button.dataset.subject===id)return;
  button.dataset.subject=id;
  button.textContent=entries[id]?'✓ Sketched':'✎ Sketch';
  button.title=entries[id]?'See this page in your sketchbook':'Sketch this species for 20 Vitality';
}
export function setupBook(eco:EcosystemEngine, actions:{
  toast:(s:string)=>void; save:()=>void; chime:()=>void; paint:(color:string)=>void;
  switchTo:(h:Habitat)=>void; locate:(item:CatalogItem)=>boolean;
}) {
  const dialog=el('sketchbook') as HTMLDialogElement;
  const collection=el('collection') as HTMLDialogElement;
  const grid=el('book-grid'),page=el('book-page');
  const filters=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-list]'));
  let selected=subjects[0];
  let filter='all';
  const count=()=>Object.keys(entries).length;
  function refreshGrounds(){
    const n=count(), area=el('grounds');
    const next=grounds.find(g=>g.needed>n);
    el('book-count').textContent=n+' / '+subjects.length+' sketched →';
    const hint=next?'Next finish · '+next.name+' at '+next.needed:'All sand finishes unlocked';
    el('book-reward').textContent=n+' / '+subjects.length+'   ·   '+hint;
    const progress=el('book-progress') as HTMLProgressElement;
    progress.max=subjects.length;
    progress.value=n;
    area.replaceChildren();
    for(const g of grounds){
      const button=document.createElement('button');
      button.disabled=n<g.needed || !eco.state.hasStarted;
      button.setAttribute('aria-pressed',String(eco.state.ground===g.name));
      button.setAttribute('aria-label',g.name);
      button.style.backgroundColor=g.color||activeHabitat?.sand||'#eed8af';
      button.title=g.name+(n<g.needed?' · '+g.needed+' sketches':'');
      button.textContent=n<g.needed?String(g.needed):g.name===eco.state.ground?'✓':'';
      button.addEventListener('click',()=>{
        eco.state.ground=g.name;
        actions.paint(g.color);
        actions.save();
        refreshGrounds();
      });
      area.append(button);
    }
    el('ground-note').textContent=eco.state.hasStarted?eco.state.ground+' · '+hint:'Start a tank to change its sand.';
  }
  function showPage(){
    const {id,name,tagline,effectText,category}=selected;
    const ob=entries[id];
    const here=eco.state.hasStarted && eco.state.counts[id]>0;
    const start=HABITATS.find(h=>h!==activeHabitat && (category==='fauna'
      ? h.residents[id as FaunaItemId] : h.planting.some(p=>p.id===id)));
    const plant=category==='plants'?buildPlantSnapshot((id==='mossCushion'?'moss':id) as PlantSpeciesId,eco.state,'afternoon'):null;
    const fish=isGuideFish(id)?FIELD_GUIDE[id]:null;
    page.innerHTML='<div class="book-plate"><span></span><i></i></div><h3></h3><em></em><p></p><small></small><div class="book-actions"></div>';
    illustrate(page.querySelector('span')!,id);
    page.querySelector('i')!.textContent=ob?'✓ Sketched':'No. '+String(subjects.indexOf(selected)+1).padStart(2,'0');
    page.querySelector('h3')!.textContent=name;
    page.querySelector('em')!.textContent=plant?.latinName??fish?.latin??tagline.split(' · ')[0];
    page.querySelector('p')!.textContent=isCritter(id)?critters[id].note:fish?.note??plant?.botanicalNote??effectText;
    page.querySelector('small')!.textContent=ob?[ob.name,ob.tank,'Day '+ob.day].filter(Boolean).join(' · '):
      here?'View this resident and select Sketch on its field card to earn ✦ 20.':
      start?'Found in the original layout of '+start.name+'.':'Find it in Grow → '+(isColony(id)?'Living reef':category==='plants'?'Plants':'Fauna')+'. '+(selected.unlockHint??'');
    const row=page.querySelector('.book-actions')!;
    if(here || start){
      const button=document.createElement('button');
      button.textContent=here?'Find in tank':'Visit '+start!.name;
      button.className='mini-btn buy';
      button.addEventListener('click',()=>{
        dialog.close();
        if(here){
          if(!actions.locate(selected)) actions.toast('Finish your current placement first.');
        } else if(start)actions.switchTo(start);
      });
      row.append(button);
    }
    const link=document.createElement('a');
    link.textContent='3D study ↗';
    link.href='./models.html#'+id;
    link.target='_blank';link.rel='noopener';
    row.append(link);
  }
  function draw(){
    const list=subjects.filter(s=>filter==='here'?eco.state.hasStarted&&eco.state.counts[s.id]>0:
      filter==='reef'?isMarine(s.id):filter==='flora'?s.category==='plants'&&!isMarine(s.id):filter==='done'?entries[s.id]:filter==='missing'?!entries[s.id]:true);
    for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.list===filter));
    if(!list.includes(selected) && list.length) selected=list[0];
    grid.replaceChildren();
    if(!list.length){
      page.replaceChildren();
      grid.textContent=filter==='done'?'Select a resident in your aquarium and tap Sketch on its field card.':
        filter==='here'?'Start a tank or visit a planted aquarium first.':'You have sketched every species!';
      return;
    }
    for(const item of list){
      const button=document.createElement('button');
      const art=document.createElement('span');
      illustrate(art,item.id);
      button.append(art,document.createTextNode(item.name));
      button.classList.toggle('recorded',!!entries[item.id]);
      button.setAttribute('aria-current',String(item===selected));
      button.addEventListener('click',()=>{
        grid.querySelector('[aria-current=true]')?.removeAttribute('aria-current');
        button.setAttribute('aria-current','true');
        selected=item;showPage();
      });
      grid.append(button);
    }
    showPage();
    grid.scrollTop=0;
  }
  function open(id?:CatalogItemId){
    load();
    if(collection.open)collection.close();
    el('journal-panel').classList.add('hidden');
    filter=id?'done':eco.state.hasStarted?'here':'all';
    selected=subjects.find(s=>s.id===id)??subjects.find(s=>eco.state.counts[s.id]&&!entries[s.id])??subjects[0];
    refreshGrounds();
    draw();
    dialog.showModal();
    grid.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
  }
  for(const id of ['shelf-book','open-book'])el(id).addEventListener('click',()=>open());
  for(const b of filters)b.addEventListener('click',()=>{ filter=b.dataset.list!;draw(); });
  el('close-book').addEventListener('click',()=>dialog.close());
  el('sketch').addEventListener('click',()=>{
    const button=el('sketch');
    const id=button.dataset.subject as CatalogItemId;
    if(!id || !eco.state.counts[id]) return;
    if(entries[id])return open(id);
    try {
      const item=getCatalogItem(id)!;
      const result=recordSketch(localStorage,eco.state,id,item.category==='fauna'?el('cc-name').textContent??'':'');
      if(!result) return open(id);
      entries=result.book;
      const msg='Sketched '+item.name+' · +20 Vitality'+(result.unlock?' · '+result.unlock+' sand unlocked':'');
      eco.addJournalEntry('milestone',msg);
      delete button.dataset.subject;
      sketchAction(id);
      actions.save();
      refreshGrounds();
      actions.toast(msg);
      actions.chime();
    } catch { actions.toast('This browser could not save the sketch. Check its storage settings.'); }
  });
  window.addEventListener('storage',e=>{
    if(e.key!==BOOK_KEY)return;
    load();refreshGrounds();
    const id=el('sketch').dataset.subject as CatalogItemId;
    delete el('sketch').dataset.subject;
    if(id)sketchAction(id);
    if(dialog.open)draw();
  });
  load();
  return refreshGrounds;
}
