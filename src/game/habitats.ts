import type { FaunaItemId, PlaceableItemId } from './catalog';
import type { CritterId } from './critters';
import type { GuideId } from './fieldGuide';
import type { PlacedItemRecord } from './ecosystem';
import type { MoodId, TankTier } from '../scene/constants';
import type { WindowSceneId } from '../scene/environment';

export interface Habitat {
  id: string;
  sea?: boolean;
  ocean?: boolean;
  name: string;
  type: string;
  tier: TankTier;
  liters: number;
  width: number;
  height: number;
  depth: number;
  baseCap: number;
  mood: MoodId;
  window: WindowSceneId;
  tint: string;
  sand: string;
  wood: string;
  metal: string;
  light: string;
  flow: number;
  tannin: number;
  hero: GuideId | CritterId;
  residents: Partial<Record<FaunaItemId, number>>;
  planting: PlacedItemRecord[];
  goal: [PlaceableItemId, number];
  description: string;
}

// The two banks are planted by hand. A dot reserves swimming or building
// space. Keep placements in tank coordinates so move and undo use them too.
const key: Record<string, PlaceableItemId> = {
  v:'vallisneria', j:'javaFern', l:'ludwigia', a:'anubias', m:'mossCushion',
  r:'riverStone', b:'lavaRock', q:'quartzPebbles', p:'amphora', t:'terracottaHide',
  f:'frogbit', d:'driftwood', h:'almondLeaf',
  M:'magnifica', B:'bubbletip', S:'staghorn', P:'plate', F:'fan', D:'brain',
  Z:'buttons', C:'clam', T:'torch', R:'rock', A:'arch', H:'conch',
  g:'hairgrass', c:'crypt', n:'fanwort', s:'stoneLamp', k:'basalt', o:'moonGate', u:'tigerLotus', w:'lace',
};
function layout(w: number, rows: string[], details: [string,number,number,number][]): PlacedItemRecord[] {
  const items: PlacedItemRecord[] = [];
  rows.forEach((row, j) => {
    for (let i=0; i<row.length; i++) {
      const id = key[row[i]];
      if (id) items.push({ id, x:(i/(row.length-1)-.5)*w, z:[-.735,.038,.739][j], rotY:(i*3+j)%4*.026 });
    }
  });
  for (const [symbol,x,z,rotY] of details) items.push({id:key[symbol],x,z,rotY});
  return items;
}

// Reef shelves sit farther apart than the freshwater beds. Keep an open
// foreground channel for the player and let the rock arch span two cells.
function shelf(rows:string[],archX?:number) {
  const items:PlacedItemRecord[]=[];
  rows.forEach((row,j)=>{
    for(let i=0;i<row.length;i++){
      const id=key[row[i]];
      if(id)items.push({id, x:(i-(row.length-1)/2)*1.04+.061*Math.sin(j*7+i*4),
        z:(j-1)*.962+.051*Math.cos(i*5+j),rotY:.156*Math.sin(i*3+j*7)});
    }
  });
  if(archX!==undefined)items.push({id:'arch',x:archX,z:.015,rotY:.065});
  return items;
}

// The strait has two open channels either side of the host anemone.
// Give the wider moving colonies clearance all the way out to full surge.
const strait: PlacedItemRecord[] = [
  { id: key.P, x: -3.14, z: -0.94, rotY: 0.09 },
  { id: key.F, x: -2.19, z: -0.84, rotY: -0.33 },
  { id: key.S, x: -1.04, z: -0.97, rotY: 0.07 },
  { id: key.P, x: -0.08, z: -0.93, rotY: -0.15 },
  { id: key.S, x: 1.02, z: -0.99, rotY: 0.1 },
  { id: key.F, x: 2.01, z: -0.89, rotY: 0.33 },
  { id: key.T, x: 3.15, z: -0.97, rotY: -0.05 },
  { id: key.T, x: -3.12, z: -0.01, rotY: 0.06 },
  { id: key.B, x: -2.06, z: 0.04, rotY: -0.08 },
  { id: key.M, x: 0.03, z: 0.03, rotY: 0.016 },
  { id: key.R, x: 1.89, z: 0.04, rotY: -0.25 },
  { id: key.P, x: 3.08, z: 0.03, rotY: 0.02 },
  { id: key.D, x: -3.16, z: 0.98, rotY: -0.04 },
  { id: key.C, x: -1.97, z: 1, rotY: 0.35 },
  { id: key.Z, x: -0.24, z: 1.01, rotY: 0.15 },
  { id: key.H, x: 1.69, z: 0.93, rotY: 0.24 },
  { id: key.B, x: 3.03, z: 0.972, rotY: 0 },
];

// A deep semicircle of corals leaves open water across the front and
// generous sand between the two spurs. All pieces remain individually editable.
function reefArc(width:number,depth:number,rows:string[]){
  const planting:PlacedItemRecord[]=[];
  rows.forEach((row,j)=>{
    for(let i=0;i<row.length;i++){
      if(!key[row[i]])continue;
      const f=i/(row.length-1)-.5;
      planting.push({id:key[row[i]],x:f*(width-1.66)+.085*Math.cos(i*5+j),
        z:-depth*.5+.84+j*1.12+f*f*.57+.062*Math.sin(i*6+j*1.5),rotY:.16*Math.cos(11*i+j)});
    }
  });
  return planting;
}

export const HABITATS: Habitat[] = [
  {
    id:'lantern', name:'Moss Lantern', type:'Planted column', tier:1,
    liters:28, width:2.36, height:2.96, depth:2.4, baseCap:13,
    mood:'morning', window:'rain', tint:'#63bea2', sand:'#ac9977', wood:'#70957d', metal:'#ffc16e', light:'#f9ffd2',
    flow:.5, tannin:.02, hero:'killifish',
    residents:{killifish:4,galaxy:4,blueShrimp:2},
    planting:layout(1.43,['vjv','atb','m.r'],[['f',-.6,.3,.2],['f',.53,-.1,0]]),
    goal:['mossCushion',2], description:'Grow a moss bed for the tiny residents beneath the floating leaves.',
  },
  {
    id:'sunset', name:'Sunset Reach', type:'Shallow lagoon', tier:2,
    liters:64, width:4.4, height:2.14, depth:2.42, baseCap:22,
    mood:'golden', window:'autumn', tint:'#e7c472', sand:'#fff6c9', wood:'#ffdcae', metal:'#ff9267', light:'#ffcc91',
    flow:.8, tannin:.01, hero:'platy',
    residents:{platy:3,cherryBarb:5,shrimp:3},
    planting:layout(3.26,['vljav','b.trj','.m.q.'],[['f',-1.4,.2,.2]]),
    goal:['ludwigia',3], description:'Plant a crimson thicket for cherry barbs in the last light of the day.',
  },
  {
    id:'tea', name:'Tea Garden', type:'Blackwater', tier:2,
    liters:100, width:4.25, height:2.87, depth:2.5, baseCap:30,
    mood:'afternoon', window:'rain', tint:'#c98342', sand:'#946448', wood:'#99523c', metal:'#f39e52', light:'#ffba72',
    flow:.45, tannin:.23, hero:'neon',
    residents:{neon:7,harlequin:5,snail:1},
    planting:layout(3.15,['vvjal','b...a','.h.qm'],[['d',-.58,.069,.01],['f',1.45,0,.33],['f',.46,.54,0]]),
    goal:['almondLeaf',3], description:'Layer fallen leaves under the shoal to deepen the amber water.',
  },
  {
    id:'lotus', name:'Lotus House', type:'High garden', tier:2,
    liters:145, width:3.65, height:3.64, depth:2.5, baseCap:35,
    mood:'morning', window:'garden', tint:'#68c9c8', sand:'#ffdfc7', wood:'#bc655c', metal:'#ffcd87', light:'#fff3f5',
    flow:.28, tannin:0, hero:'betta',
    residents:{betta:1,panda:4,shrimp:2},
    planting:layout(2.58,['lvlj','at.j','r.qm'],[['f',-.91,0,0],['f',.95,-.16,.19]]),
    goal:['frogbit',4], description:'Make a floating canopy for the betta and leave open sand for the pandas.',
  },
  {
    id:'rapids', name:'Rainfall Run', type:'Long river', tier:3,
    liters:320, width:8.36, height:2.67, depth:2.55, baseCap:51,
    mood:'afternoon', window:'garden', tint:'#58bcda', sand:'#8894a0', wood:'#729ca3', metal:'#b1cbcb', light:'#c3f9ff',
    flow:1.85, tannin:0, hero:'boesemani',
    residents:{boesemani:4,threadfin:5,rummy:6,corydoras:3,blueShrimp:3},
    planting:layout(7.16,['vvjlavjlvv','jb..rb...j','mr.q..r.qm'],[['d',-1.76,.068,.02],['d',2,.068,Math.PI]]),
    goal:['riverStone',5], description:'Build a sheltered bank of cobbles beside the fast open channel.',
  },
  {
    id:'moon', name:'Moonwater Hall', type:'Deep gallery', tier:3,
    liters:540, width:8.4, height:4.32, depth:2.55, baseCap:74,
    mood:'lamp', window:'twilight', tint:'#7089da', sand:'#a9aec8', wood:'#625078', metal:'#edbb78', light:'#c8d4ff',
    flow:.62, tannin:.06, hero:'discus',
    residents:{angel:3,discus:4,skirt:6,snail:2},
    planting:layout(7.12,['vvljvjlvvj','j..ap.b..l','b.m.q.m..a'],
      [['d',-2.28,.079,.02],['d',2.28,.079,Math.PI-.02],['f',-2.7,-.5,0],['f',-1.65,.08,0],['f',2.5,-.24,.23]]),
    goal:['vallisneria',7], description:'Raise a curtain of ribbon grass for the silver angels to sail through.',
  },
  {
    id:'orchard', name:'Ruby Orchard', type:'Lily garden', tier:2,
    liters:78, width:4.25, height:2.55, depth:2.5, baseCap:23,
    mood:'morning', window:'garden', tint:'#55b79a', sand:'#efce99', wood:'#995443', metal:'#f2b957', light:'#fff0cc',
    flow:.54, tannin:.025, hero:'guppy',
    residents:{guppy:6,swordtail:3,shrimp:3},
    planting:layout(3.1,['vnuln','c.s.a','g.q.g'],[
      ['f',1.19,.39,.18],['j',-.91,.08,1.57],['m',-.87,.793,.1]]),
    goal:['tigerLotus',3], description:'Frame the lantern with two more spotted red lilies for the mosaic guppies.',
  },
  {
    id:'court', name:'Crane Court', type:'Courtyard aquarium', tier:2,
    liters:124, width:4.48, height:3, depth:2.55, baseCap:33,
    mood:'golden', window:'autumn', tint:'#c99256', sand:'#ffe3bc', wood:'#863327', metal:'#e0a043', light:'#ffdb93',
    flow:.6, tannin:.01, hero:'ram',
    residents:{ram:2,hatchet:5,peacock:2,snail:2},
    planting:layout(3.34,['wunlv','s.o.c','gr..g'],[
      ['f',-1.12,.29,.12],['f',.96,.135,.34],['j',1.015,.004,.085],['m',1.045,.695,.02],['a',-1.03,-.025,.015]]),
    goal:['hairgrass',4], description:'Finish the grass path through the Moon Gate and leave the lantern visible.',
  },
  {
    id:'summit', name:'Cloud Pass', type:'Terraced stream', tier:3,
    liters:260, width:7.26, height:2.67, depth:2.55, baseCap:45,
    mood:'afternoon', window:'rain', tint:'#76b0c6', sand:'#9faeaf', wood:'#44655e', metal:'#adcdcc', light:'#d7fbff',
    flow:2.1, tannin:0, hero:'cloud',
    residents:{cloud:8,zebra:6,blueShrimp:3},
    planting:layout(6.13,['wknvjvkw','kg.r.b.r','m.g..g.m'],[
      ['f',.22,-.26,.1],['j',-1.37,.02,.37],['l',2.4,.046,.21],['m',-2.34,.775,.2],['q',2.18,.81,.2]]),
    goal:['basalt',5], description:'Set two new basalt outcrops along the stream for the striped danios.',
  },
  {
    id:'forge', name:'Ember Gorge', type:'Volcanic ravine', tier:3,
    liters:398, width:8.28, height:3.64, depth:2.55, baseCap:63,
    mood:'lamp', window:'twilight', tint:'#9c788e', sand:'#82737b', wood:'#482637', metal:'#eb7948', light:'#ffafa0',
    flow:1.17, tannin:.044, hero:'shark',
    residents:{shark:1,krib:2,tiger:8,snail:2},
    planting:layout(7.1,['nlkvwnvklw','bc.s..c.kb','g.r..m..ag'],[
      ['o',0,.014,.14],['f',2.35,.15,.49],['v',-1.936,-.025,.086],['j',1.969,-.016,-.032],
      ['a',-2.85,.66,.05],['r',2.03,.75,.026]]),
    goal:['crypt',4], description:'Grow two bronze rosettes in the shadow of the spires for the tiger barbs.',
  },
  {
    id:'pelagic',name:'Celestial Passage',sea:true,ocean:true,type:'Open ocean',tier:3,
    liters:24000000,width:21.8,height:9.15,depth:11.8,baseCap:144,
    mood:'afternoon',window:'twilight',tint:'#083d74',sand:'#9caabd',wood:'#12202d',metal:'#9c8561',light:'#75edff',
    flow:1.25,tannin:0,hero:'whale',residents:{whale:1,eagle:2,blacktip:2,chromis:9,anthias:6},
    planting:reefArc(21.8,11.8,['SFPRST...F..PSRFSP','PDBZC........BSFDZ','TC.R..........ZHP.','D...............BP']),
    goal:['fan',6],description:'Raise two new fans along the channel. Follow Atlas as the white spots on her back pass through the sunbeams.',
  },
  {
    id:'pass',name:'Hammerhead Pass',sea:true,ocean:true,type:'Outer reef',tier:3,
    liters:2800000,width:17.6,height:7.9,depth:9.8,baseCap:111,
    mood:'morning',window:'garden',tint:'#044769',sand:'#c9c1aa',wood:'#152832',metal:'#a67a48',light:'#a6eaff',
    flow:1.25,tannin:0,hero:'hammerhead',residents:{hammerhead:2,blacktip:3,regal:1,chromis:8},
    planting:reefArc(17.6,9.8,['FSPT.RFS.PTFSPF','SCBD...Z..HRBS.','PR............S','T.............D']),
    goal:['staghorn',8],description:'Extend the reef with two more staghorns. Look down from above to see the scalloped front of the hammerheads.',
  },
  {
    id:'shoals',name:'Silk Shoals',sea:true,ocean:true,type:'Sand flats',tier:3,
    liters:320000,width:14.8,height:6.4,depth:8.4,baseCap:95,
    mood:'morning',window:'garden',tint:'#077f8e',sand:'#e6d6b0',wood:'#122b34',metal:'#b18f64',light:'#b8fcf7',
    flow:1.25,tannin:0,hero:'eagle',residents:{eagle:2,southern:2,ribbonRay:3,anthias:6,gardenEel:5},
    planting:reefArc(14.8,8.4,['FSB.RTP..FSP','DCZ......TCR','H..........B']),
    goal:['clam',4],description:'Set two new clams on the sand flats. Track a spotted eagle ray from the front glass to see the full sweep of its wings.',
  },
  {
    id:'arches',name:'Serpent Arches',sea:true,ocean:true,type:'Moray grotto',tier:3,
    liters:48000,width:11.8,height:5.48,depth:6.95,baseCap:78,
    mood:'golden',window:'autumn',tint:'#113c50',sand:'#bda788',wood:'#282135',metal:'#cf9564',light:'#ffdeb0',
    flow:.85,tannin:0,hero:'greenMoray',residents:{greenMoray:1,zebraMoray:2,cardinal:6,gramma:1},
    planting:reefArc(11.8,6.95,['FSFTRBFSF','P.A..A.BC','TH.....ZT']),
    goal:['rock',4],description:'Place two more pieces of live rock beside the arches. Watch the morays breathe at the mouths of their dens.',
  },
  {
    id:'inkwell',name:'The Inkwell',sea:true,ocean:true,type:'Octopus den',tier:3,
    liters:12000,width:9.36,height:4.65,depth:6.2,baseCap:66,
    mood:'afternoon',window:'rain',tint:'#0e5262',sand:'#ac9b83',wood:'#2e222b',metal:'#caa57e',light:'#ffc999',
    flow:.85,tannin:0,hero:'giantPacific',residents:{giantPacific:1,blueRing:2,cardinal:5,blueStar:1},
    planting:reefArc(9.36,6.2,['FTPFSBF','RZ.A.RD','C.....H']),
    goal:['brain',3],description:'Add two brain corals around the den. Watch the big octopus breathe while the little blue rings weave through the foreground.',
  },
  {
    id:'meadow',name:'Whispering Sands',sea:true,ocean:true,type:'Garden eel colony',tier:3,
    liters:18000,width:9.94,height:4.16,depth:5.84,baseCap:68,
    mood:'morning',window:'garden',tint:'#075676',sand:'#dfbf89',wood:'#473330',metal:'#bc8b56',light:'#96efff',
    flow:1.25,tannin:0,hero:'gardenEel',residents:{gardenEel:12,dart:2,chromis:5,wrasse:1},
    planting:reefArc(9.94,5.84,['SFRPDZFTS','RC.....ZR','H.......C']),
    goal:['fan',4],description:'Plant two more sea fans. Tap Ripple to send the spotted eels into their burrows, then watch them rise one by one.',
  },
  {
    id:'silk',name:'Moonlit Silk',sea:true,type:'Jellyfish garden',tier:2,
    liters:260,width:6.55,height:3.84,depth:3.26,baseCap:32,
    mood:'lamp',window:'twilight',tint:'#384dc9',sand:'#6278ab',wood:'#263568',metal:'#d9acfe',light:'#82c9ff',
    flow:.85,tannin:0,hero:'luna',residents:{luna:5,nettle:2,lagoonJelly:4},
    planting:shelf(['TP..PT','DC..CD','Z....Z']),
    goal:['clam',4],description:'Set two more clams into the sand. Leave open water for the jellies to follow their slow circular current.',
  },
  {
    id:'ribbon',name:'Ribbon Garden',sea:true,type:'Seahorse grove',tier:2,
    liters:185,width:5.56,height:3.18,depth:3.27,baseCap:26,
    mood:'morning',window:'garden',tint:'#15bcb5',sand:'#fff1c4',wood:'#34665c',metal:'#ffcd77',light:'#baffea',
    flow:.85,tannin:0,hero:'pacific',residents:{pacific:3,pygmy:4,bunny:2,cleaner:2},
    planting:shelf(['FSFTF','RZ.BD','H...C']),
    goal:['fan',5],description:'Grow the sea fan grove by two fans and watch the tiny pink seahorses hover beside them.',
  },
  {
    id:'tide',name:'Citrus Pools',sea:true,type:'Rock pool',tier:2,
    liters:150,width:6.54,height:2.69,depth:3.28,baseCap:34,
    mood:'golden',window:'autumn',tint:'#34c6c3',sand:'#ffdaad',wood:'#b45a42',metal:'#ffb557',light:'#fff3b2',
    flow:1.25,tannin:0,hero:'sally',residents:{sally:2,boxer:3,blueStar:2,batStar:2,bunny:2,chromis:5},
    planting:shelf(['PTRBPT','DZ..RD','......']),
    goal:['conch',2],description:'Lay two painted conches by the rock pools. Follow the scuttling crabs and look for the eyespots at the tips of the bat stars.',
  },
  {
    id:'prism',name:'Prism Grotto',sea:true,type:'Reef cavern',tier:3,
    liters:485,width:7.86,height:3.72,depth:3.31,baseCap:52,
    mood:'afternoon',window:'rain',tint:'#2976c3',sand:'#d5c5ec',wood:'#303b5d',metal:'#f39b7e',light:'#77f4ff',
    flow:1.25,tannin:0,hero:'cuttle',residents:{cuttle:1,mantis:1,blueStar:2,batStar:1,gramma:1,anthias:5},
    planting:shelf(['SFPRSPF','TB..ZDR','C.....H'],-.52),
    goal:['plate',4],description:'Build two new sunset ledges. Look for the W-shaped pupils of the cuttlefish and the rotating eyes of the mantis shrimp.',
  },
  {
    id:'lagoon',name:'Clownfish Cove',sea:true,type:'Saltwater lagoon',tier:2,
    liters:156,width:5.46,height:2.89,depth:3.19,baseCap:26,
    mood:'morning',window:'garden',tint:'#10dccf',sand:'#fff7cf',wood:'#44868c',metal:'#ffd879',light:'#95faff',
    flow:1.25,tannin:0,hero:'clown',residents:{clown:2,chromis:6,dart:2,cleaner:2},
    planting:shelf(['FSPST','RBM.D','Z.H.C']),
    goal:['buttons',3],description:'Plant two more Sunburst Zoanthids along the sand. Watch the clownfish return to their green host.',
  },
  {
    id:'atoll',name:'Opal Atoll',sea:true,type:'Saltwater arch reef',tier:2,
    liters:212,width:6.5,height:3.23,depth:3.22,baseCap:35,
    mood:'golden',window:'autumn',tint:'#46caea',sand:'#ffdeb9',wood:'#623a65',metal:'#ffc076',light:'#adeeff',
    flow:.85,tannin:0,hero:'gramma',residents:{gramma:1,mandarin:1,cardinal:2,chromis:5,cleaner:2},
    planting:shelf(['SFTPSF','RB..TD','CZ..HR'],0),
    goal:['clam',3],description:'Nestle two more electric clams in the clear sand below the arch. Look for the dragonet on the bottom.',
  },
  {
    id:'shelf',name:'Sapphire Shelf',sea:true,type:'Saltwater barrier reef',tier:3,
    liters:540,width:8.62,height:3.65,depth:3.25,baseCap:57,
    mood:'afternoon',window:'rain',tint:'#007cfd',sand:'#d8eef4',wood:'#214778',metal:'#8ce4e9',light:'#72ddff',
    flow:1.85,tannin:0,hero:'regal',residents:{regal:1,lemon:1,anthias:6,chromis:6,wrasse:1,cleaner:2},
    planting:shelf(['SFSPTSFP','PR..BSDR','Z.C..H.Z'], -1.04),
    goal:['staghorn',6],description:'Extend the blue thicket with two branching colonies. Leave a lane for two tangs to cross the crest.',
  },
  {
    id:'dusk',name:'Lantern Strait',sea:true,type:'Saltwater twilight reef',tier:3,
    liters:420,width:7.58,height:3.88,depth:3.25,baseCap:52,
    mood:'lamp',window:'twilight',tint:'#395bea',sand:'#aba7cc',wood:'#252555',metal:'#e29d8d',light:'#6776ff',
    flow:1.25,tannin:0,hero:'copper',residents:{copper:1,flame:1,cardinal:2,anthias:5,clown:2,cleaner:2},
    planting:strait,
    goal:['torch',4],description:'Add two Golden Torches to light the strait. Try blue hour in Style & Rules to see the fluorescent tips.',
  },
];

// Each home owns a save. The original aquarium retains its existing key.
export const HOME_KEY = 'stillwater_save_v1';
export const saveKey = (h?: Habitat) => h ? HOME_KEY + '_' + h.id : HOME_KEY;
export let activeHabitat: Habitat | undefined;
export function chooseHabitat(id: string | null) {
  activeHabitat = HABITATS.find(h => h.id === id);
  return activeHabitat;
}
