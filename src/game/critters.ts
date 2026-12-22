import type { CatalogItem } from './catalog';
import type { Colony, Formation } from './reef';

export type Gait = 'burrow' | 'drift' | 'hitch' | 'scuttle' | 'creep' | 'hover' | 'octopus' | 'moray' | 'ray' | 'shark';
function animal(name:string, latin:string, color:string, gait:Gait, role:string,
  favorite:Colony|Formation, cost:number, load:number, scale:number, flow:number,
  names:string, activity:string, note:string) {
  return {name,latin,color,gait,role,favorite,cost,load,scale,flow,names:names.split(' '),activity,note};
}

// Dimensions, behaviour and stocking are tuned to the scale of the game.
export const oceanStock = {
  whale:[24000000,1], hammerhead:[2800000,2], blacktip:[2800000,3],
  eagle:[320000,2], southern:[320000,2], ribbonRay:[320000,3],
  giantPacific:[12000,1], blueRing:[12000,2], greenMoray:[48000,1], zebraMoray:[48000,2],
} as const;
export type OceanId=keyof typeof oceanStock;
export function isOcean(id:string):id is OceanId {return Object.hasOwn(oceanStock,id);}
export function volume(liters:number){
  return liters.toLocaleString('en-US')+' L';
}

export const critters = {
  whale: animal('Whale Shark','Rhincodon typus','#385f76','shark','Filter feeder','plate',215,24,3.12,1.25,
    'Atlas','Sifting plankton on a long circuit',
    'A broad mouth spans the front of the head. Study the constellation of white spots between the pale vertical bars and the long ridges along the flanks.'),
  hammerhead: animal('Scalloped Hammerhead','Sphyrna lewini','#527274','shark','Open water','fan',128,11,1.81,1.25,
    'Compass North','Banking around the reef',
    'The leading edge of the wide head undulates between the eyes. Watch the long upper tail lobe as the shark turns.'),
  blacktip: animal('Blacktip Reef Shark','Carcharhinus melanopterus','#977c61','shark','Reef cruiser','staghorn',96,7,1.23,1.25,
    'Flint Kite Arrow','Patrolling the reef margin',
    'A pale band separates the dark tip of the first dorsal fin from the warm grey back. Count five gill openings ahead of the pectoral fin.'),
  eagle: animal('Spotted Eagle Ray','Aetobatus narinari','#355069','ray','Open water','arch',110,7,1.45,1.25,
    'Skye Alto','Soaring on broad wingbeats',
    'The spotted wings sweep past a long thread of a tail. The head projects beyond the wing roots and ends in a duckbill snout.'),
  southern: animal('Southern Stingray','Hypanus americanus','#776855','ray','Sand flats','conch',82,5,1.32,1.25,
    'Dune Silt','Gliding over pale sand',
    'Scan the midline of the diamond-shaped disc for a row of small thorns. The paired openings immediately behind the eyes are spiracles.'),
  ribbonRay: animal('Bluespotted Ribbontail Ray','Taeniura lymma','#cb9953','ray','Lagoon floor','clam',71,3,.98,1.25,
    'Cobalt Dot Iris','Rippling the edges of its disc',
    'Cobalt spots cover the oval disc and two blue stripes continue down the tail. Turn the model over to find five pairs of gill slits.'),
  giantPacific: animal('Giant Pacific Octopus','Enteroctopus dofleini','#b04f2b','octopus','Rocky den','arch',94,6,1.44,.85,
    'Ember','Feeling along the sand with eight arms',
    'The skin rises in tiny peaks called papillae. Follow the paired rows of suckers into a curling tip or watch the mantle expand above the collar.'),
  blueRing: animal('Greater Blue-ringed Octopus','Hapalochlaena lunulata','#e39b36','octopus','Reef crevices','rock',65,2,.57,.85,
    'Indigo Cirrus','Probing a crevice',
    'Look closely at the dark borders of the little blue rings. The eye has a narrow horizontal pupil and a raised rim of skin.'),
  gardenEel: animal('Spotted Garden Eel','Heteroconger hassi','#d3bb84','burrow','Plankton picker','rock',27,.74,1.05,1.25,
    'Sesame Pepper Freckle Soba Speckle Dot Miso Chia Lark Rice Pip Bean','Leaning into the current',
    'Each eel keeps its tail in its own burrow. Watch the colony reach for passing plankton. When a fish swims low overhead, the nearest eels vanish into the sand and slowly reappear.'),
  greenMoray: animal('Green Moray','Gymnothorax funebris','#88933b','moray','Reef crevices','arch',84,5,1.38,.85,
    'Olive','Pumping water across its gills',
    'This ambush hunter rests in a rocky den. The rhythmic gape moves water across the gills. A continuous dorsal fin follows the body as a bending wave travels back from the head.'),
  zebraMoray: animal('Zebra Moray','Gymnomuraena zebra','#613625','moray','Rocky den','rock',79,4,1.04,.85,
    'Clove Anise','Watching from a crevice',
    'Zebra morays spend much of the day under cover and investigate passing prey from a rocky den. Look for small tubular nostrils at the blunt snout. Thin ivory bands wrap all the way around the dark body.'),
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
  const ocean=isOcean(id)?oceanStock[id]:undefined;
  const single=ocean?ocean[1]===1:id==='mantis'||id==='cuttle';
  const flow=c.flow>1.5?'Surge':c.flow<1?'Gentle':'Rolling';
  return {id, category:'fauna', name:c.name, tagline:c.latin+' · '+c.role,
    effectText:c.role+' · '+flow+' flow'+(single?' · Solitary':''),
    accentColor:c.color, cost:c.cost, maxCount:ocean?ocean[1]:single?1:4,
    requires:{minTankTier:ocean?3:2, minHarmony:60},
    unlockHint:ocean?volume(ocean[0])+' ocean · 60% Harmony':'Saltwater · 60% Harmony'};
});
