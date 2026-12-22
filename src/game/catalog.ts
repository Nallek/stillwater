import { CritterId, critterItems, critters, isCritter, isOcean } from './critters';
import { Colony, Formation, reefItems } from './reef';
import { gardenItems, GardenPlant, GardenStone } from './garden';
import { FIELD_GUIDE, GuideId, guideEntries, isGuideFish } from './fieldGuide';

export type CatalogCategory = 'plants' | 'decor' | 'fauna';

export type PlantItemId = Colony | GardenPlant | 'vallisneria' | 'javaFern' | 'anubias' | 'mossCushion' | 'ludwigia' | 'frogbit';
export type DecorItemId = Formation | GardenStone
  | 'driftwood'
  | 'riverStone'
  | 'terracottaHide'
  | 'lavaRock'
  | 'almondLeaf'
  | 'amphora'
  | 'quartzPebbles';
export type FaunaItemId = CritterId | 'cleaner' | GuideId | 'rasbora' | 'shrimp' | 'snail' | 'blueShrimp' | 'danio' | 'corydoras' | 'gourami';
export type PlaceableItemId = PlantItemId | DecorItemId;
export type CatalogItemId = PlaceableItemId | FaunaItemId;

export interface CatalogItem {
  id: CatalogItemId;
  category: CatalogCategory;
  name: string;
  tagline: string;
  effectText: string;
  cost: number;
  maxCount: number;
  accentColor: string;
  /** Safe placement radius from glass walls */
  footprintRadius?: number;
  /** Places on water surface instead of sandbed */
  surfaceOnly?: boolean;
  unlockHint?: string;
  requires?: {
    minBiofilm?: number;
    minOxygen?: number;
    minHarmony?: number;
    minClarity?: number;
    minPlants?: number;
    minMoss?: number;
    minTotalPlaced?: number;
    minTankTier?: number;
  };
}

export const STARTER_CHOICES: Array<{
  id: PlaceableItemId;
  title: string;
  latin: string;
  blurb: string;
  badge: string;
  color: string;
}> = [
  {
    id: 'driftwood',
    title: 'Gnarled Driftwood',
    latin: 'Malaysian Spiderwood',
    blurb: 'Sculptural branch rich in biofilm & bacteria crevices—a beloved centerpiece for shrimp and fish.',
    badge: '+Biofilm · +Bacteria',
    color: '#9c663c',
  },
  {
    id: 'vallisneria',
    title: 'Vallisneria Ribbons',
    latin: 'Vallisneria spiralis',
    blurb: 'Fast-growing oxygenating tape-grass that sways in sunlit currents and shelters schooling fish.',
    badge: '+Oxygen · +Cover',
    color: '#5ca14c',
  },
  {
    id: 'lavaRock',
    title: 'Porous Lava Rock',
    latin: 'Volcanic Basalt',
    blurb: 'Vesicular volcanic stone that supercharges beneficial bacteria filtration and bioload capacity.',
    badge: '+Clarity · +Capacity',
    color: '#63534e',
  },
];

export const CATALOG: CatalogItem[] = [
  // ---- PLANTS (All freely placeable anywhere + rotatable!) ----
  {
    id: 'mossCushion',
    category: 'plants',
    name: 'Java Moss Cushion',
    tagline: 'Taxiphyllum barbieri velvet carpet',
    effectText: '+O₂ · +Biofilm · Shrimp breeding nursery',
    cost: 12,
    maxCount: 8,
    accentColor: '#6fa842',
    footprintRadius: 0.16,
  },
  {
    id: 'vallisneria',
    category: 'plants',
    name: 'Vallisneria Ribbons',
    tagline: 'Vallisneria spiralis swaying blades',
    effectText: '+O₂ · +Cover · Ember Tetras love it',
    cost: 15,
    maxCount: 8,
    accentColor: '#569948',
    footprintRadius: 0.18,
  },
  {
    id: 'javaFern',
    category: 'plants',
    name: 'Java Fern Tuft',
    tagline: 'Microsorum pteropus rhizome fronds',
    effectText: '+Nitrate uptake · Calms shy fish',
    cost: 18,
    maxCount: 6,
    accentColor: '#488246',
    footprintRadius: 0.2,
  },
  {
    id: 'anubias',
    category: 'plants',
    name: 'Anubias Nana',
    tagline: 'Anubias barteri var. nana epiphyte',
    effectText: '+Hardy O₂ · Glossy heart-leaf shelter',
    cost: 18,
    maxCount: 6,
    accentColor: '#3a753f',
    footprintRadius: 0.18,
  },
  {
    id: 'frogbit',
    category: 'plants',
    name: 'Amazon Frogbit',
    tagline: 'Limnobium laevigatum floating pads',
    effectText: '+Clarity · Surface shade · Danios love it',
    cost: 22,
    maxCount: 6,
    accentColor: '#73b050',
    footprintRadius: 0.2,
    surfaceOnly: true,
  },
  {
    id: 'ludwigia',
    category: 'plants',
    name: 'Red Ludwigia',
    tagline: 'Ludwigia repens rosy-crimson stem',
    effectText: '+Strong O₂ pearling · Vibrant color',
    cost: 28,
    maxCount: 6,
    accentColor: '#b84f44',
    footprintRadius: 0.18,
    unlockHint: 'Reach 55% Harmony',
    requires: { minHarmony: 55 },
  },

  // ---- DECORATIONS / ORNAMENTS (All freely placeable anywhere + rotatable!) ----
  {
    id: 'driftwood',
    category: 'decor',
    name: 'Gnarled Driftwood',
    tagline: 'Sculptural spiderwood branch',
    effectText: '+Biofilm · +Bacteria · Shrimp perch',
    cost: 22,
    maxCount: 3,
    accentColor: '#9c663c',
    footprintRadius: 0.36,
  },
  {
    id: 'riverStone',
    category: 'decor',
    name: 'River Cobble',
    tagline: 'Smooth sedimentary river boulder',
    effectText: '+Natural hardscape · Snails love it',
    cost: 10,
    maxCount: 8,
    accentColor: '#969084',
    footprintRadius: 0.2,
  },
  {
    id: 'almondLeaf',
    category: 'decor',
    name: 'Almond Botanical Leaf',
    tagline: 'Terminalia catappa dried leaf',
    effectText: '+Health tannins · Shrimp biofilm feast',
    cost: 14,
    maxCount: 5,
    accentColor: '#a66d3b',
    footprintRadius: 0.2,
  },
  {
    id: 'quartzPebbles',
    category: 'decor',
    name: 'Sunlit Quartz Pebbles',
    tagline: 'Water-worn milky quartz cluster',
    effectText: '+Grazing area · Snails love polishing',
    cost: 14,
    maxCount: 5,
    accentColor: '#c2b8a8',
    footprintRadius: 0.18,
  },
  {
    id: 'lavaRock',
    category: 'decor',
    name: 'Porous Lava Rock',
    tagline: 'Volcanic stone rich in good bacteria',
    effectText: '+Filtration · +3.0 Bioload capacity',
    cost: 24,
    maxCount: 4,
    accentColor: '#695853',
    footprintRadius: 0.24,
  },
  {
    id: 'terracottaHide',
    category: 'decor',
    name: 'Terracotta Hide',
    tagline: 'Hollow curved clay shelter',
    effectText: '+Shelter · Boosts shy fish & shrimp',
    cost: 24,
    maxCount: 3,
    accentColor: '#c46c47',
    footprintRadius: 0.22,
  },
  {
    id: 'amphora',
    category: 'decor',
    name: 'Mossy Clay Amphora',
    tagline: 'Miniature tipped earthenware jar',
    effectText: '+Landmark · Curious fish love it',
    cost: 34,
    maxCount: 2,
    accentColor: '#b87654',
    footprintRadius: 0.2,
    unlockHint: 'Reach 60% Harmony',
    requires: { minHarmony: 60 },
  },

  // ---- FAUNA (Unlocked naturally as the living ecosystem matures!) ----
  {
    id: 'snail',
    category: 'fauna',
    name: 'Honey Ramshorn Snail',
    tagline: 'Planorbella duryi · Glass & stone polisher',
    effectText: 'Eats biofilm · Starts nutrient cycle',
    cost: 12,
    maxCount: 6,
    accentColor: '#ba7239',
    unlockHint: 'Place your first plant or decor',
    requires: { minTotalPlaced: 1 },
  },
  {
    id: 'shrimp',
    category: 'fauna',
    name: 'Ruby Cherry Shrimp',
    tagline: 'Neocaridina davidi · Crimson gardener',
    effectText: 'Grazes algae & biofilm · Breeds in moss',
    cost: 18,
    maxCount: 10,
    accentColor: '#d93b28',
    unlockHint: 'Grow 14% Biofilm & place 1 item',
    requires: { minBiofilm: 14, minTotalPlaced: 1 },
  },
  {
    id: 'rasbora',
    category: 'fauna',
    name: 'Ember Tetra',
    tagline: 'Hyphessobrycon amandae · Warm nano shoaler',
    effectText: 'Thrives in shoals of 5+ · High Vitality',
    cost: 24,
    maxCount: 10,
    accentColor: '#e6993e',
    unlockHint: 'Reach 60% Oxygen & place 2 items',
    requires: { minOxygen: 60, minTotalPlaced: 2 },
  },
  {
    id: 'blueShrimp',
    category: 'fauna',
    name: 'Blue Velvet Shrimp',
    tagline: 'Neocaridina davidi · Sapphire color morph',
    effectText: 'Rare morph · Needs 76% Clarity & Java Moss',
    cost: 40,
    maxCount: 8,
    accentColor: '#3a72c4',
    unlockHint: 'Reach 76% Clarity & place Java Moss',
    requires: { minClarity: 76, minMoss: 1 },
  },
  {
    id: 'danio',
    category: 'fauna',
    name: 'Pearl Danio',
    tagline: 'Danio albolineatus · Shimmering upper swimmer',
    effectText: 'High Vitality · Loves Frogbit & high O₂',
    cost: 46,
    maxCount: 8,
    accentColor: '#c98bb0',
    unlockHint: 'Reach 72% Harmony & place 3 plants',
    requires: { minHarmony: 72, minPlants: 3 },
  },
  {
    id: 'corydoras',
    category: 'fauna',
    name: 'Pygmy Corydoras',
    tagline: 'Corydoras pygmaeus · Whiskered sand sifter',
    effectText: '+Clarity · Sifts sandbed · Loves stones & shoals',
    cost: 34,
    maxCount: 8,
    accentColor: '#9aa49e',
    unlockHint: 'Reach 66% Clarity & place 2 items',
    requires: { minClarity: 66, minTotalPlaced: 2 },
  },
  {
    id: 'gourami',
    category: 'fauna',
    name: 'Honey Gourami',
    tagline: 'Trichogaster chuna · Golden labyrinth centerpiece',
    effectText: '++Vitality · Peaceful ambassador · Loves Frogbit',
    cost: 68,
    maxCount: 4,
    accentColor: '#eba134',
    unlockHint: 'Expand to 90L Panoramic Studio, 76% Harmony & 3 plants',
    requires: { minTankTier: 2, minHarmony: 76, minPlants: 3 },
  },
];

CATALOG.push(...gardenItems, ...reefItems);
CATALOG.push(...guideEntries(CATALOG), ...critterItems);

export const FAUNA_IDS = CATALOG.filter(item => item.category === 'fauna').map(item => item.id as FaunaItemId);
export function emptyFaunaCounts() {
  return Object.fromEntries(FAUNA_IDS.map(id => [id, 0])) as Record<FaunaItemId, number>;
}
const originalLoad = { cleaner:.7, rasbora: 1.15, danio: 1.35, corydoras: .9, gourami: 1.85, shrimp: .45, blueShrimp: .5, snail: .4 };
const originalYield = { cleaner:.42, rasbora: .32, danio: .6, corydoras: .44, gourami: 1.05, shrimp: .24, blueShrimp: .52, snail: .2 };
export function grazerDemand(id: FaunaItemId) {
  return id === 'shrimp' ? 1.45 : id === 'blueShrimp' ? 1.6 : id === 'snail' ? 1.55 : 0;
}
export function faunaLoad(id: FaunaItemId) {
  return isCritter(id) ? critters[id].load : isGuideFish(id) ? FIELD_GUIDE[id].load : originalLoad[id];
}
export function faunaVitality(id: FaunaItemId) {
  return isCritter(id) ? critters[id].cost*.013 : isGuideFish(id) ? FIELD_GUIDE[id].cost * .013 : originalYield[id];
}

export function getCatalogItem(id: CatalogItemId): CatalogItem | undefined {
  return CATALOG.find((item) => item.id === id);
}

export function getEffectiveMaxCount(item: CatalogItem, tankTier: 1 | 2 | 3): number {
  if (isOcean(item.id)) return item.maxCount;
  if (isCritter(item.id) && item.maxCount === 1) return 1;
  if (isGuideFish(item.id) && FIELD_GUIDE[item.id].company === 1) return 1;
  if (tankTier === 3) return Math.round(item.maxCount * 3);
  if (tankTier === 2) return Math.round(item.maxCount * 1.75);
  return item.maxCount;
}
