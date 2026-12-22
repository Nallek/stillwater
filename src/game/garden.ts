import type { CatalogItem } from './catalog';

type Demand = 'low' | 'medium' | 'high';
function plant(name: string, latinName: string, role: string, botanicalNote: string,
  lightPreference: Demand, nutrientDemand: Demand, power: number, cost: number, color: string) {
  return { name, latinName, role, botanicalNote, lightPreference, nutrientDemand, power, cost, color };
}

export const GARDEN_PLANTS = {
  hairgrass: plant('Dwarf Hairgrass','Eleocharis pusilla','Meadow carpet',
    'Needle-thin tufts spread by runners to make a bright meadow. Plant a few along the front glass to see the shrimp graze among them.',
    'high','medium',1.15,14,'#95b936'),
  crypt: plant('Bronze Crypt','Cryptocoryne wendtii ‘Brown’','Rippling rosette',
    'A low rosette of crinkled bronze leaves. Shade brings out the contrast between the olive upper face and the russet undersides.',
    'low','medium',1.6,23,'#a75836'),
  fanwort: plant('Green Fanwort','Cabomba caroliniana','Feathery oxygenator',
    'Look closely at each tier. Pairs of fine fans catch the light above the stem and give small fish a place to shelter.',
    'high','high',2.25,31,'#609e36'),
  tigerLotus: plant('Red Tiger Lotus','Nymphaea lotus','Spotted lily',
    'Freckles of dark wine scatter across copper-red leaves. From above, look for the deep notch where the stalk joins each blade.',
    'high','high',2.05,45,'#b93442'),
  lace: plant('Madagascar Lace','Aponogeton madagascariensis','Living lattice',
    'Each leaf opens into a delicate network of green ribs. A bright patch of sand behind the plant makes the little windows easier to see.',
    'medium','high',1.95,49,'#347e69'),
};
export const GARDEN_STONES = {
  basalt: {name:'Basalt Spires', cost:29, color:'#47546a', bonus:2.4,
    detail:'A little cliff of jointed volcanic stone, with shelves for shrimp and a porous surface for the biofilter.'},
  stoneLamp: {name:'Snow Lantern', cost:37, color:'#b27336', bonus:1.6,
    detail:'A low garden lantern with an upswept roof and a warm, glowing lattice. Tiny grazers rest on its stone ledge.'},
  moonGate: {name:'Moon Gate', cost:54, color:'#ab563e', bonus:2,
    detail:'An open circular passage of carved stone with a vermilion rim. Turn it towards the front glass to watch the shoal swim through.'},
};
export type GardenPlant = keyof typeof GARDEN_PLANTS;
export type GardenStone = keyof typeof GARDEN_STONES;
export const gardenPlants = Object.keys(GARDEN_PLANTS) as GardenPlant[];
export const gardenStones = Object.keys(GARDEN_STONES) as GardenStone[];
export function isGardenPlant(id:string): id is GardenPlant { return Object.hasOwn(GARDEN_PLANTS,id); }
export function isGardenStone(id:string): id is GardenStone { return Object.hasOwn(GARDEN_STONES,id); }
export const gardenItems: CatalogItem[] = [
  ...gardenPlants.map(id => {
    const p=GARDEN_PLANTS[id];
    return { id, category:'plants' as const, name:p.name, tagline:p.latinName, cost:p.cost,
      maxCount:8, accentColor:p.color, footprintRadius:.24,
      effectText:p.role + ' · ' + p.lightPreference + ' light · +O₂' };
  }),
  ...gardenStones.map(id => {
    const d=GARDEN_STONES[id];
    return { id, category:'decor' as const, name:d.name, tagline:d.detail, cost:d.cost, maxCount:id==='basalt'?5:2,
      accentColor:d.color, footprintRadius:id==='moonGate'?.54:.26,
      effectText:'+' + d.bonus + ' capacity · ' + (id==='moonGate'?'Swim-through arch':id==='basalt'?'Grazing ledges':'Amber glow') };
  }),
];
