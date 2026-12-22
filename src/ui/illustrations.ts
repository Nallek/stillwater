import type { CatalogItemId } from '../game/catalog';
import { isGuideFish } from '../game/fieldGuide';
import { isGardenPlant, isGardenStone, GardenPlant, GardenStone } from '../game/garden';
import { specimenPlate } from '../scene/freshwater';

const prints = new Map<string,string>();
function gardenPrint(id:GardenPlant|GardenStone) {
  let url = prints.get(id);
  if (url) return url;
  const repeat=(n:number,draw:(i:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('');
  let body='';
  if (id==='moonGate') {
    body='<rect x="14" y="79" width="72" height="10" fill="#444351"/><circle cx="50" cy="47" r="36" stroke="#323b4f" stroke-width="14"/><circle cx="50" cy="47" r="36" stroke="#b44927" stroke-width="6"/><circle cx="50" cy="47" r="36" stroke="#ffd884" stroke-width="3" stroke-dasharray="3 14.4"/>';
  } else if (id==='stoneLamp') {
    body='<path fill="#65675f" d="M23 90L33 55H67L77 90H67Q50 59 33 90Z"/><path fill="#ffb732" d="M31 35H69V60H31Z"/><path stroke-width="4" d="M31 34V60M69 34V60M50 34V61M20 61H80"/><path fill="#616664" d="M8 36Q32 32 50 9Q64 30 92 36L79 41H21Z"/><circle fill="#b7b093" cx="50" cy="12" r="6"/>';
  } else if(id==='basalt'){
    body=repeat(5,i=>{const x=i*16+1,y=[50,21,9,37,49][i];return '<g transform="translate('+x+','+y+')"><path d="M2 4L13 9L22 4V'+(83-y)+'l-8 4-12-5Z" fill="#575b72"/><path d="M2 4L12 0L22 4L13 10Z" fill="#a9b7a2"/><path d="M13 9V'+(87-y)+'" stroke="#313345"/></g>'});
  } else if(id==='hairgrass'){
    body=repeat(26,i=>'<path stroke="'+(i%2?'#93a933':'#40802d')+'" stroke-width="3" d="M'+(16+i*2.6)+' 87q'+(10*Math.cos(i))+' -36 '+(20*Math.sin(i))+' '+(-35-i*41%46)+'"/>');
  } else if(id==='fanwort'){
    body=repeat(3,i=>'<g transform="translate(50 90) rotate('+(i-1)*23+')"><path d="M0 0V-71"/>'+
      repeat(6,j=>'<g transform="translate(0 '+(-7-j*11)+')" stroke="'+(j%2?'#508431':'#97b736')+'" stroke-width="2">'+
      repeat(12,k=>'<path d="M0 0l'+(16*Math.cos(.286*k))+' '+(-7-11*Math.sin(.286*k))+'"/>')+'</g>')+'</g>');
  } else {
    body=repeat(7,i=>{
      const leaf=id==='tigerLotus'
        ? '<path fill="'+(i%2?'#932938':'#e05836')+'" d="M0 -42C-39 -24 -23 -87 0 -82C24 -89 28 -28 5 -38Z"/>'+repeat(9,j=>'<circle fill="#6b1629" stroke="none" cx="'+(Math.sin(j*7)*12)+'" cy="'+(-51-j*7%25)+'" r="2"/>')
        : '<path fill="'+(id==='lace'?'#9bbf66':i%2?'#844326':'#a88546')+'" d="M0 -9Q-20 -54 0 -86Q20 -57 0 -9Z"/>'+repeat(7,j=>'<path stroke-width=".85" d="M-8 '+(-27-j*7)+'l8 3 8-3"/>');
      return '<g transform="translate(50 92) rotate('+((i-3)*17)+') scale('+(1-Math.abs(i-3)*.13)+')">'+leaf+'<path stroke="#536430" d="M0 0L0 -81"/></g>';
    });
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g fill="none" stroke="#493a27" stroke-linecap="round" stroke-width="2">'+body+'</g></svg>';
  url='data:image/svg+xml,'+encodeURIComponent(svg);
  prints.set(id,url);
  return url;
}

// Single illustrated plate shared by the starter, index, shop and field cards.
const plate: Partial<Record<CatalogItemId, number>> = {
  driftwood: 0, vallisneria: 1, lavaRock: 2, mossCushion: 3, javaFern: 4,
  anubias: 5, frogbit: 6, ludwigia: 7, riverStone: 8, almondLeaf: 9,
  quartzPebbles: 10, terracottaHide: 11, amphora: 12, snail: 13, shrimp: 14,
  rasbora: 15, blueShrimp: 16, danio: 17, corydoras: 18, gourami: 19,
};

export function illustrate(el: HTMLElement, id: CatalogItemId) {
  if (el.dataset.specimen === id) return;
  el.dataset.specimen = id;
  el.setAttribute('aria-hidden','true');
  if (isGuideFish(id) || isGardenPlant(id) || isGardenStone(id)) {
    const url=isGuideFish(id)?specimenPlate(id):gardenPrint(id);
    el.style.background = 'center / contain no-repeat url("' + url + '")';
    return;
  }
  el.style.removeProperty('background');
  const index = plate[id]!;
  // Rows on the painted plate have slightly different baselines.
  const row = Math.floor(index / 5);
  el.style.backgroundPosition = `${(index % 5)*25}% ${[0.7, 34.5, 68.5, 99.5][row]}%`;
}
