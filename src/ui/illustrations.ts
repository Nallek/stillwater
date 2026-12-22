import { critterArt } from './critterArt';
import { isCritter } from '../game/critters';
import type { CatalogItemId } from '../game/catalog';
import { isMarine } from '../game/reef';
import { isGuideFish } from '../game/fieldGuide';
import { isGardenPlant, isGardenStone } from '../game/garden';
import { specimenPlate } from '../scene/freshwater';

const prints = new Map<string,string>();
function gardenPrint(id:CatalogItemId) {
  let url = prints.get(id);
  if (url) return url;
  const repeat=(n:number,draw:(i:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('');
  let body='';
  if (id==='magnifica'||id==='bubbletip'||id==='torch'){
    const rose=id==='bubbletip';
    body='<path fill="#874465" d="M26 90 34 62 20 45H80L66 67 74 90Z"/>'+repeat(25,i=>{
      const x=i*17%82+9,y=12+(i*19)%35+Math.abs(50-x)*.25;
      const tint=rose?i%2?'#ed376c':'#ff8851':id==='torch'?'#f6a929':i%2?'#61b45f':'#bad742';
      const d='M'+(38+x*.28)+' 69 Q'+(x+Math.sin(i*4)*18)+' 53 '+x+' '+y;
      return '<path stroke="#593658" stroke-width="6" d="'+d+'"/><path stroke-width="4" stroke="'+tint+'" d="'+d+'"/><circle stroke-width="1" fill="'+(rose?tint:'#d9ffd5')+'" cx="'+x+'" cy="'+y+'" r="'+(rose?4.8:2.7)+'"/>';
    });
  }else if(id==='staghorn'||id==='fan'){
    body=repeat(11,i=>{
      const x=8+i*8,y=11+Math.abs(i-5)*4+Math.cos(i*5)*7;
      const d='M50 89 Q'+x+' 65 '+x+' '+y+'m0 25l-8 -13m9 2 7 -8';
      return '<path d="'+d+'" stroke="#432f64" stroke-width="7"/><path stroke-width="4" d="'+d+'" stroke="'+(id==='fan'?'#d76db0':'#729eee')+'"/>';
    });
  }else if(id==='plate'){
    body=repeat(6,i=>'<ellipse cx="'+(50+Math.sin(i*2.4)*15)+'" cy="'+(78-i*12)+'" rx="'+(33-i)+'" ry="11" fill="#e55532" stroke="#ffbc6d"/>');
  }else if(id==='brain'){
    body='<ellipse cx="50" cy="56" rx="43" ry="33" fill="#165466"/>'+repeat(10,i=>
      '<path d="M'+(17+i*7)+' '+(29+Math.abs(5-i)*3)+'q-9 8 0 14t0 14t0 13" stroke-width="4" stroke="#74f4a2"/>');
  }else if(id==='buttons'){
    body=repeat(15,i=>'<g transform="translate('+(18+i%5*16)+' '+(32+Math.floor(i/5)*17+Math.sin(i)*6)+')"><circle fill="#934369" r="12"/><circle fill="#ffd532" r="8" stroke="#6cfdb2" stroke-width="3" stroke-dasharray="2 2"/><circle fill="#7d241b" r="3"/></g>');
  }else if(id==='clam'){
    body='<path fill="#ffe0b9" d="M6 45Q47 136 94 45Z"/><path fill="#3557d2" stroke="#14385c" stroke-width="3" d="M5 40 Q14 12 24 32Q31 8 49 28Q65 7 72 32Q86 15 95 40Q84 68 75 50Q61 73 48 50Q30 74 25 52Q10 70 5 40Z"/>'+repeat(24,i=>'<circle stroke="none" fill="aqua" cx="'+(14+i*31%72)+'" cy="'+(33+i*11%17)+'" r="2"/>');
  }else if(id==='arch'||id==='rock'){
    body=repeat(13,i=>{
      const a=i*Math.PI/12,arch=id==='arch';
      return '<circle fill="'+(i%3?'#946988':'#cb7191')+'" cx="'+(arch?50+33*Math.cos(a):50+Math.sin(i*9)*22)+'" cy="'+(arch?74-48*Math.sin(a):54+Math.sin(i*5)*13)+'" r="'+(arch?13:20)+'"/>';
    });
  }else if(id==='conch'){
    body='<path fill="#f6d6a8" d="M7 66 29 46 34 33 44 38 63 12 68 28 85 23 82 38 96 49Q93 73 56 77Z"/><ellipse fill="#ea795d" cx="65" cy="59" rx="23" ry="11"/><path d="M25 51 33 69M34 41 48 73M52 35 60 47"/>';
  }else if(id==='cleaner'){
    body='<path d="M9 70Q32 35 74 51L88 63 69 62Q37 56 9 70Z" fill="#e43427"/><path stroke="white" stroke-width="4" d="M15 66Q38 43 75 54"/><path stroke="#ab6238" d="M15 65 4 37M36 61 29 75M44 61 39 75M54 61 48 72M75 55Q89 21 48 14M75 55Q108 34 89 14"/><circle fill="#142632" cx="71" cy="55" r="4"/>';
  }else if (id==='moonGate') {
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
  if (isMarine(id) || isGuideFish(id) || isGardenPlant(id) || isGardenStone(id)) {
    const url=isCritter(id)?critterArt(id):isGuideFish(id)?specimenPlate(id):gardenPrint(id);
    el.style.background = 'center / contain no-repeat url("' + url + '")';
    return;
  }
  el.style.removeProperty('background');
  const index = plate[id]!;
  // Rows on the painted plate have slightly different baselines.
  const row = Math.floor(index / 5);
  el.style.backgroundPosition = `${(index % 5)*25}% ${[0.7, 34.5, 68.5, 99.5][row]}%`;
}
