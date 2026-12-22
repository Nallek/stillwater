import { isMarine } from './reef';
import { CATALOG, CatalogItemId } from './catalog';
import { activeHabitat } from './habitats';
import type { EcosystemState } from './ecosystem';

export const subjects = CATALOG.filter(item => item.category !== 'decor')
  .sort((a,b) => Number(isMarine(a.id)) - Number(isMarine(b.id)));
export const grounds = [
  { name:'Original', color:'', needed:0 },
  { name:'Porcelain', color:'#fffceb', needed:0 },
  { name:'Volcanic', color:'#716b77', needed:0 },
  { name:'Rose quartz', color:'#f6afb1', needed:3 },
  { name:'Jade river', color:'#91cbac', needed:8 },
  { name:'Red canyon', color:'#d48259', needed:16 },
  { name:'Blue dusk', color:'#8497d1', needed:28 },
  { name:'Sunstone', color:'#ffcc67', needed:42 },
  { name:'Sea glass', color:'#56d9db', needed:50 },
  { name:'Pearl', color:'#f4deff', needed:64 },
  { name:'Papaya', color:'#ffb882', needed:70 },
  { name:'Moon jelly', color:'#98d9ff', needed:76 },
  { name:'Abalone', color:'#abd2c7', needed:81 },
  { name:'Black pearl', color:'#47536b', needed:subjects.length },
];

export const BOOK_KEY = 'stillwater_sketchbook_v1';
export type Observation = { day:number, tank:string, name:string };
export type Notebook = Partial<Record<CatalogItemId,Observation>>;
export function readBook(storage:Pick<Storage,'getItem'>): Notebook {
  const entries: Notebook = {};
  try {
    const saved = JSON.parse(storage.getItem(BOOK_KEY) ?? '{}');
    for(const {id} of subjects){
      const ob = saved?.[id];
      if (ob && Number.isFinite(ob.day) && typeof ob.tank==='string' && typeof ob.name==='string')
        entries[id] = ob;
    }
  } catch { /* A browser with storage disabled can still browse the field guide. */ }
  return entries;
}

// Read-modify-write on each discovery, so a second open aquarium can contribute
// sketches without clearing the first one. Never award a duplicate sighting.
export function recordSketch(storage: Pick<Storage,'getItem'|'setItem'>, state:EcosystemState,
  id:CatalogItemId, name:string) {
  const book=readBook(storage);
  if(!state.hasStarted || !state.counts[id] || !subjects.some(s=>s.id===id) || book[id]) return;
  book[id]={day:Math.floor(state.dayCount),tank:activeHabitat?.name ?? 'Home aquarium',name};
  storage.setItem(BOOK_KEY,JSON.stringify(book));
  const count=Object.keys(book).length;
  const unlock=grounds.find(g=>g.needed===count)?.name;
  state.vitality+=20;
  return {book,unlock,count};
}
