import type { CatalogItem } from './catalog';
import type { Colony, Formation } from './reef';

export type Gait = 'drift' | 'hitch' | 'scuttle' | 'creep' | 'hover';
function animal(name:string, latin:string, color:string, gait:Gait, role:string,
  favorite:Colony|Formation, cost:number, load:number, scale:number, flow:number,
  names:string, activity:string, note:string) {
  return {name,latin,color,gait,role,favorite,cost,load,scale,flow,names:names.split(' '),activity,note};
}

// Dimensions, behaviour and stocking are tuned to the scale of the game.
export const critters = {
  pacific: animal('Pacific Seahorse','Hippocampus ingens','#ee9834','hitch','Seahorse','fan',46,1.5,1,.85,
    'Ginger Wisp Miel Chai','Sculling beside a sea fan',
    'A rippling fin on the back keeps this horse upright. Follow the broken gold ridges down the belly to the tightly wound tip of its tail.'),
  pygmy: animal('Pygmy Seahorse','Hippocampus bargibanti','#e07196','hitch','Camouflage specialist','fan',42,.68,.63,.85,
    'Pip Fleck Bud Clover','Rocking among the branches',
    'The short snout and raspberry bumps make this tiny seahorse look like a spray of coral buds. Look for two little eyes searching in different directions.'),
  luna: animal('Moon Jelly','Aurelia spp.','#97d8fc','drift','Jellyfish','clam',32,.93,1,.85,
    'Halo Mist Chiffon Pearl','Pulsing through the blue',
    'Four pale horseshoes show through the transparent bell. A short fringe rims the disc and four soft oral arms trail beneath it.'),
  lagoonJelly: animal('Spotted Lagoon Jelly','Mastigias papua','#30b8d2','drift','Jellyfish','buttons',38,1.1,.9,1.25,
    'Speck Dew Spritz Soda','Coasting on a slow pulse',
    'The high dome is dusted with white spots. Watch the little clubs beneath the frilled arms swing after the bell contracts.'),
  nettle: animal('Black Sea Nettle','Chrysaora achlyos','#ac577f','drift','Jellyfish','plate',59,1.8,1.05,.85,
    'Ember Velvet Mulberry','Trailing ribbons through open water',
    'A dark plum bell gives way to long fine threads and four billowing oral arms. Each new pulse sends a wave along the ribbons.'),
  batStar: animal('Bat Star','Patiria miniata','#ea6549','creep','Sea star','rock',23,.7,1,1.25,
    'Persimmon Rusty Maple','Feeling the sand with tiny tube feet',
    'A web of tissue joins the broad arms. A light-sensitive spot at each tip helps the star sense changes in brightness.'),
  blueStar: animal('Blue Sea Star','Linckia laevigata','#337df4','creep','Sea star','brain',27,.74,1,1.25,
    'Indigo Inky Cielo','Tracing the edge of the reef',
    'Long rounded arms taper out from a tiny central disc. Look closely for rows of tiny pale pores in the cobalt skin.'),
  sally: animal('Sally Lightfoot Crab','Grapsus grapsus','#ed582f','scuttle','Rock crab','rock',37,1.3,1,1.85,
    'Zest Copper Salsa','Sidestepping across the sand',
    'Eight walking legs fold underneath the striped orange shell. Look for the flashes of turquoise between the scarlet claws.'),
  boxer: animal('Pom-pom Crab','Lybia tessellata','#f493ab','scuttle','Boxer crab','bubbletip',34,.87,.8,1.25,
    'Mittens Skipper Pom','Waving two tiny anemones',
    'Each claw holds a living anemone. The soft pink tufts sway above a little shell patterned with dark-edged tiles.'),
  bunny: animal('Sea Bunny','Jorunna parva','#ead4bd','creep','Nudibranch','conch',24,.42,.78,.85,
    'Mochi Sesame Puff','Reading scent trails in the sand',
    'The fuzzy ears are a pair of scent organs called rhinophores. The little flower at the back is a plume of gills.'),
  cuttle: animal('Flamboyant Cuttlefish','Metasepia pfefferi','#da4071','hover','Cuttlefish','plate',65,2.25,1,.85,
    'Confetti','Sending ripples down its mantle',
    'Look for a W-shaped pupil under the raised brow. Ruffled fins run down both sides and the pink-tipped arms curl together in front.'),
  mantis: animal('Peacock Mantis Shrimp','Odontodactylus scyllarus','#0da898','hover','Stomatopod','arch',58,1.95,.95,1.25,
    'Kaleidoscope','Scanning the reef with swivelling eyes',
    'Each striped compound eye turns on its own stalk. Beneath the head, two striking clubs fold back against the chest.'),
};
export type CritterId = keyof typeof critters;
export const critterIds = Object.keys(critters) as CritterId[];
export function isCritter(id:string):id is CritterId { return Object.hasOwn(critters,id); }

export const critterItems: CatalogItem[] = critterIds.map(id=>{
  const c=critters[id];
  const single=id==='mantis'||id==='cuttle';
  const flow=c.flow>1.5?'Surge':c.flow<1?'Gentle':'Rolling';
  return {id, category:'fauna', name:c.name, tagline:c.latin+' · '+c.role,
    effectText:c.role+' · '+flow+' flow'+(single?' · Solitary':''),
    accentColor:c.color, cost:c.cost, maxCount:single?1:4,
    requires:{minTankTier:2, minHarmony:60}, unlockHint:'Saltwater · 60% Harmony'};
});
