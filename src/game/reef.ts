import { isCritter } from './critters';
import type { CatalogItem } from './catalog';
import type { EcosystemState } from './ecosystem';
import type { PlantSnapshot } from './plants';

export const reefFish = ['clown','chromis','gramma','dart','cardinal','mandarin','regal','lemon','copper','flame','wrasse','anthias'] as const;
export type ReefFish = typeof reefFish[number];
export const isReefFish=(id:string):id is ReefFish=>(reefFish as readonly string[]).includes(id);

// Stationary animals use the placement and inspection tools, while mobile
// residents use the animal simulation. All species share the sketchbook.
function resident(name:string, latin:string, role:string, color:string, cost:number,
  power:number, current:number, note:string){
  return {name,latin,role,color,cost,power,current,note};
}
export const colonies={
  magnifica: resident('Magnificent Anemone','Heteractis magnifica','Host anemone','#a3de48',48,1.6,1.25,
    'Look for the violet column beneath the long lime tentacles. Watch the clownfish return after a trip across the lagoon.'),
  bubbletip: resident('Rose Bubble-tip','Entacmaea quadricolor','Bulb-tipped anemone','#fb6e7e',39,1.4,.82,
    'Each arm swells just below its tip. Rose and tangerine give way to sea green near the mouth.'),
  staghorn: resident('Azure Staghorn','Acropora spp.','Branching coral','#6b91fa',40,1.95,1.8,
    'Look for the pale growing ends. Small branches form a thicket with little pockets of shelter for the chromis.'),
  plate: resident('Sunset Montipora','Montipora capricornis','Plating coral','#f47036',35,1.65,1.45,
    'Fine raised rims trace the scalloped edge of every shelf. Look down from above to see how the plates overlap.'),
  fan: resident('Violet Sea Fan','Gorgonia ventalina','Gorgonian coral','#ca6acc',41,1.25,1.9,
    'Branches fork and rejoin in a lacework fan. A whole colony of small polyps lives along the purple net.'),
  brain: resident('Maze Coral','Platygyra spp.','Boulder coral','#39d2a1',28,1.42,1.18,
    'Turquoise ridges separate winding golden valleys. Follow a single turn until it meets another fold.'),
  buttons: resident('Sunburst Zoanthids','Zoanthus spp.','Button polyps','#ea8d31',18,1.15,.98,
    'Each tiny disc has a ring of lashes around a bright mouth. A low living mat links the polyps together.'),
  clam: resident('Electric Giant Clam','Tridacna maxima','Reef bivalve','#4772eb',38,1.3,1.05,
    'A fluted shell frames a mantle freckled with electric blue. Look for the two siphon openings among the spots.'),
  torch: resident('Golden Torch','Euphyllia glabrescens','Long-polyp coral','#f3bd31',37,1.45,.83,
    'Dark stalks split into heads of flowing gold. A tiny pearl of mint caps every long tentacle.'),
};
export type Colony = keyof typeof colonies;
export const colonyIds=Object.keys(colonies) as Colony[];
export const isColony=(id:string):id is Colony=>Object.hasOwn(colonies,id);
export const formations={
  rock:{name:'Coralline Rock',color:'#9a627f',cost:21,bonus:3.2,note:'Porous reef stone with pink crusts. A filtering surface and a cleaning station for shrimp.'},
  arch:{name:'Tidal Arch',color:'#957882',cost:55,bonus:4.5,note:'A limestone arch with an open swim-through and little coralline ledges.'},
  conch:{name:'Painted Conch',color:'#f4ae8a',cost:14,bonus:1,note:'An empty spiral shell with a rose lip and porcelain spines.'},
};
export type Formation=keyof typeof formations;
export const formationIds=Object.keys(formations) as Formation[];
export const isFormation=(id:string):id is Formation=>Object.hasOwn(formations,id);
export const isMarine=(id:string)=>isCritter(id)||isReefFish(id)||id==='cleaner'||isColony(id)||isFormation(id);

export const reefItems:CatalogItem[]=[
  ...colonyIds.map(id=>{
    const p=colonies[id];
    return {id,category:'plants' as const,name:p.name,tagline:p.latin,cost:p.cost,maxCount:8,
      accentColor:p.color,footprintRadius:.38,effectText:p.role+' · '+(p.current>1.4?'Surge':p.current<1?'Gentle':'Rolling')+' flow'};
  }),
  ...formationIds.map(id=>{
    const r=formations[id];
    return {id,category:'decor' as const,name:r.name,tagline:r.note,cost:r.cost,maxCount:5,
      accentColor:r.color,footprintRadius:id==='arch'?.69:.36,effectText:'+'+r.bonus+' capacity · Biological filtration'};
  }),
  {id:'cleaner',category:'fauna',name:'Scarlet Cleaner Shrimp',tagline:'Lysmata amboinensis · Reef ledge',
    cost:27,maxCount:4,accentColor:'#db4636',effectText:'Cleaning station · Coralline Rock'},
];

export function flowScore(id:Colony, flow:number){
  return Math.round(100-Math.min(58,Math.abs(flow-colonies[id].current)*39));
}

export function colonyCard(id:Colony, s:EcosystemState, light:number):PlantSnapshot{
  const c=colonies[id];
  const flow=flowScore(id,s.current);
  const salt=Math.round(Math.max(0,100-(s.salinity-35)*24));
  const exposure=Math.min(100,Math.round(Math.max(75,light)*s.clarity/95));
  return {
    id,name:c.name,latinName:c.latin,role:c.role,botanicalNote:c.note,
    activity:salt<60?'Drawing in as salt concentrates':flow<70?'Sheltering from uneven flow':
      s.actinic?'Glowing under blue reef lights':id==='clam'?'Filtering water through the open mantle':
      id==='magnifica'||id==='bubbletip'?'Waving tentacles in the tide':'Polyps open in the current',
    lushness:Math.round(s.plantHealth*.52+salt*.16+flow*.2+exposure*.12),
    photosynthesis:exposure,nutrientUptake:flow,
    preferences:[
      {label:'Reef current',status:flow>84?'thriving':flow>68?'neutral':'wants',
        detail:'Favours '+(c.current>1.4?'surge':c.current<1?'gentle':'rolling')+' flow. Adjust in Style & Rules.'},
      {label:'Salt balance',status:salt>65?'thriving':'wants',detail:s.salinity.toFixed(1)+' ppt · Refresh restores the 35 ppt game target.'},
      {label:'Light through water',status:exposure>=70?'thriving':'wants',detail:'Keep glass polished for the algae living inside the tissue.'},
    ],
  };
}
