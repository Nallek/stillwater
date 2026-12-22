import type { CatalogItem, PlaceableItemId } from './catalog';

type Zone = 'Surface' | 'Upper' | 'Midwater' | 'Lower' | 'Sand';
type Tier = 1 | 2 | 3;

function fish(name: string, latin: string, accent: string, zone: Zone, favorite: PlaceableItemId,
  company: number, tier: Tier, harmony: number, cost: number, load: number, scale: number, speed: number,
  names: string, activity: string, note: string) {
  return { name, latin, accent, zone, favorite, company, tier, harmony, cost, load, scale, speed,
    names: names.split(' '), activity, note };
}

// Game balance is in Stillwater units. Each fish's spatial preferences
// drive both the simulation and the care advice in its field card.
export const FIELD_GUIDE = {
  neon: fish('Neon Tetra', 'Paracheirodon innesi', '#149ed1', 'Midwater', 'javaFern',
    5, 1, 52, 18, .84, .85, 1.06, 'Volt Prism Lux Blink Ray Pixel',
    'Flashing blue as the shoal turns', 'A streak of blue runs from eye to tail. Look for the red that starts halfway along the flank.'),
  harlequin: fish('Harlequin Rasbora', 'Trigonostigma heteromorpha', '#cd663a', 'Midwater', 'driftwood',
    5, 1, 58, 24, 1.1, .98, .86, 'Patch Arrow Inky Wedge Jester Ember',
    'Weaving between the branches', 'A jet-black wedge cuts into a copper flank. The mark tapers almost to a point at the tail.'),
  galaxy: fish('Celestial Pearl Danio', 'Danio margaritatus', '#447891', 'Lower', 'mossCushion',
    4, 1, 60, 27, .76, .76, .91, 'Orbit Star Pollen Luna Opal Comet',
    'Dancing just above the moss', 'Cream spots dot a midnight-blue coat. A sudden turn reveals tiny red and black fans.'),
  killifish: fish('Clown Killifish', 'Epiplatys annulatus', '#edac3c', 'Surface', 'frogbit',
    4, 1, 63, 26, .72, .8, .65, 'Rocket Halo Fuse Flint Beam Glint',
    'Watching the surface for a morsel', 'Four dark saddles and a little flame of a tail are easy to spot through a gap in the floating leaves.'),
  cherryBarb: fish('Cherry Barb', 'Puntius titteya', '#cd3d2b', 'Lower', 'ludwigia',
    4, 2, 56, 32, 1.28, 1.04, .89, 'Rouge Fig Blossom Paprika Berry Jam',
    'Searching the thicket for crumbs', 'A broken ink line follows the length of this ruby fish. It turns almost black in the shade.'),
  platy: fish('Sunset Platy', 'Xiphophorus maculatus', '#ff902b', 'Upper', 'vallisneria',
    3, 2, 57, 30, 1.35, 1.05, .76, 'Mango Saffron Sunny Peach Sorbet',
    'Browsing along the grass tips', 'A round belly, a blunt nose and a fan tail frame a wash of apricot that deepens to vermilion.'),
  rummy: fish('Rummy-nose Tetra', 'Petitella bleheri', '#c84132', 'Midwater', 'almondLeaf',
    5, 2, 65, 35, 1.18, 1, 1.17, 'Rouge Flag Rally Dash Tango Red',
    'Following the striped tails ahead', 'Watch the red masks move together. Each clear forked tail carries black and white signal bars.'),
  panda: fish('Panda Cory', 'Hoplisoma panda', '#a49074', 'Sand', 'riverStone',
    3, 2, 65, 39, 1.17, 1, .68, 'Bamboo Mochi Domino Boots Pebble Mist',
    'Combing the sand with little barbels', 'Dark eye patches, a black dorsal sail and a spot at the tail mark this pale bottom explorer. Sifting improves clarity.'),
  skirt: fish('Black Skirt Tetra', 'Gymnocorymbus ternetzi', '#605574', 'Midwater', 'anubias',
    4, 2, 67, 36, 1.42, 1.08, .85, 'Tulle Veil Silk Smoky Ash Pewter',
    'Turning broadside in the shade', 'Two dark bands cross a high silver shoulder. The long anal fin opens like a pleated skirt.'),
  threadfin: fish('Threadfin Rainbowfish', 'Iriatherina werneri', '#b675a1', 'Upper', 'vallisneria',
    4, 2, 70, 42, .99, .99, .83, 'Ribbon Loom Iris Quill Lyre Glide',
    'Displaying trailing ink-black rays', 'The high first sail and trailing filaments of the second dorsal fin move in silhouette against the light.'),
  betta: fish('Koi Betta', 'Betta splendens', '#d14437', 'Surface', 'frogbit',
    1, 2, 72, 80, 2.2, 1.36, .44, 'Koi',
    'Pausing beneath floating leaves', 'Ink and scarlet patches break across ivory scales. This marbled centerpiece keeps a solitary surface territory.'),
  boesemani: fish('Boesemani Rainbowfish', 'Melanotaenia boesemani', '#347fba', 'Upper', 'javaFern',
    4, 3, 65, 58, 2.3, 1.51, 1.21, 'Indigo Copper Fjord Cobalt Dawn Lake',
    'Racing across the open channel', 'Steel blue gives way to a golden rear half. Two separate dorsal fins rise above the colour boundary.'),
  angel: fish('Silver Angelfish', 'Pterophyllum scalare', '#9c9f9e', 'Midwater', 'vallisneria',
    2, 3, 73, 85, 3.6, 1.72, .48, 'Nimbus Feather Kite Willow Mist',
    'Sailing between ribbons of grass', 'The tall triangular sails echo the vertical charcoal stripes. A pair of slender pelvic rays hangs beneath the chin.'),
  discus: fish('Turquoise Discus', 'Symphysodon aequifasciatus', '#299f9b', 'Lower', 'driftwood',
    3, 3, 79, 95, 4.1, 1.81, .42, 'Reef Lagoon Mirror Tide Azure Ripple',
    'Drifting in the shelter of roots', 'Fine turquoise lines wander across a rust-coloured disc. The dorsal and anal fins follow the curve of the body.'),
  guppy: fish('Mosaic Guppy', 'Poecilia reticulata', '#e15732', 'Upper', 'fanwort',
    3, 1, 52, 18, .74, .88, .85, 'Confetti Speck Poppy Sizzle Tilly Tango',
    'Fanning a mosaic tail', 'Watch the black lacework in the orange fan. A little flash of peacock blue marks the base of the tail.'),
  swordtail: fish('Green Swordtail', 'Xiphophorus hellerii', '#46a584', 'Upper', 'vallisneria',
    3, 2, 62, 42, 1.7, 1.25, 1.02, 'Sabre Fern Cedar Jade Lark Willow',
    'Tracing a long arc through the grass', 'The amber sword is an extension of the lower tail rays. A dark border outlines the tip when the fish turns.'),
  zebra: fish('Zebra Danio', 'Danio rerio', '#455491', 'Upper', 'basalt',
    5, 2, 58, 25, .94, .97, 1.32, 'Arrow Dash Flash Ripple Zip Bolt',
    'Racing the current', 'Alternating indigo and pale gold stripes continue out onto the forked tail. Watch the school turn together in the current.'),
  cloud: fish('White Cloud Minnow', 'Tanichthys albonubes', '#a23f46', 'Midwater', 'hairgrass',
    5, 1, 54, 21, .77, .9, 1.09, 'Flare Cirrus Summit Mist Silk Dew',
    'Gathering over the grass', 'A fine luminous ribbon runs from eye to tail. A black dot and a bright red flare mark its end.'),
  tiger: fish('Tiger Barb', 'Puntigrus tetrazona', '#c97c22', 'Midwater', 'crypt',
    6, 2, 66, 36, 1.32, 1.17, 1.13, 'Bumble Marmalade Saffron Stripe Toast Chai Bandit',
    'Chasing through the bronze leaves', 'Four black bars divide the golden flank. Follow the first through the eye and the last to the base of the tail.'),
  ram: fish('German Blue Ram', 'Mikrogeophagus ramirezi', '#30bccc', 'Lower', 'tigerLotus',
    2, 2, 72, 67, 1.7, 1.32, .57, 'Opal Jewel Lapis Dawn Pearl',
    'Inspecting a quiet patch of sand', 'An ink stripe crosses the red eye. Blue spangles run across the cheek, a dark flank patch and the soft edges of the fins.'),
  peacock: fish('Peacock Gudgeon', 'Tateurndina ocellicauda', '#7187c7', 'Lower', 'stoneLamp',
    2, 2, 67, 51, 1.25, 1.14, .54, 'Dapple Tanzanite Iris Finch Mist',
    'Peering around the stones', 'Broken scarlet lines cross a blue body above a golden belly. A large black eyespot sits just before the rounded tail.'),
  krib: fish('Kribensis', 'Pelvicachromis pulcher', '#bc3564', 'Lower', 'moonGate',
    2, 2, 70, 61, 1.94, 1.4, .66, 'Berry Mulberry Fig Plum Ruby',
    'Patrolling a sheltered passage', 'A deep raspberry patch blooms below the lateral stripe. Tiny gold-rimmed eyespots glint near the top of the tail.'),
  hatchet: fish('Marbled Hatchetfish', 'Carnegiella strigata', '#a88c5b', 'Surface', 'frogbit',
    5, 2, 69, 39, 1.02, 1.01, .83, 'Kite Cloud Parchment Pebble Breeze Sail',
    'Gliding under a gap in the canopy', 'The straight back rides just beneath the surface. Look below it for the deep, marbled keel and winglike pectoral fins.'),
  shark: fish('Red-tailed Black Shark', 'Epalzeorhynchos bicolor', '#953635', 'Sand', 'basalt',
    1, 3, 76, 99, 3.25, 1.67, .84, 'Cinder Coal Onyx',
    'Skimming the dark rock ledges', 'A high black sail and a forked scarlet tail belong to this territorial relative of the carps. Give it a stretch of riverbed to patrol alone.'),
};

export const GARDEN_FISH = ['guppy','swordtail','zebra','cloud','tiger','ram','peacock','krib','hatchet','shark'] as const;
export type GuideId = keyof typeof FIELD_GUIDE;
export const GUIDE_IDS = Object.keys(FIELD_GUIDE) as GuideId[];
export function isGuideFish(id: string): id is GuideId {
  return Object.hasOwn(FIELD_GUIDE, id);
}

export function guideEntries(plants: CatalogItem[]): CatalogItem[] {
  return GUIDE_IDS.map(id => {
    const f = FIELD_GUIDE[id];
    const favorite = plants.find(p => p.id === f.favorite)!.name;
    const social = f.company === 1 ? 'Solitary' : 'Group of ' + f.company + '+';
    const tier = ['', '', 'Studio or larger · ', 'Gallery · '][f.tier];
    return {
      id, category: 'fauna', name: f.name, accentColor: f.accent, cost: f.cost,
      tagline: f.latin + ' · ' + f.zone, effectText: social + ' · ' + f.zone + ' · ' + favorite,
      requires: { minTankTier: f.tier, minHarmony: f.harmony, minTotalPlaced: 1 },
      unlockHint: tier + f.harmony + '% Harmony · 1 item',
      maxCount: f.company === 1 ? 1 : f.company + 3,
    };
  });
}
