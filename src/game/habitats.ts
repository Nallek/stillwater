import type { FaunaItemId, PlaceableItemId } from './catalog';
import type { GuideId } from './fieldGuide';
import type { PlacedItemRecord } from './ecosystem';
import type { MoodId, TankTier } from '../scene/constants';
import type { WindowSceneId } from '../scene/environment';

export interface Habitat {
  id: string;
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
  hero: GuideId;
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
];

// Each home owns a save. The original aquarium retains its existing key.
export const HOME_KEY = 'stillwater_save_v1';
export const saveKey = (h?: Habitat) => h ? HOME_KEY + '_' + h.id : HOME_KEY;
export let activeHabitat: Habitat | undefined;
export function chooseHabitat(id: string | null) {
  activeHabitat = HABITATS.find(h => h.id === id);
  return activeHabitat;
}
