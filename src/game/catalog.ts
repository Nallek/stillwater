export type CatalogCategory = 'plants' | 'decor' | 'fauna';

export type PlantItemId = 'vallisneria' | 'javaFern' | 'mossCushion' | 'ludwigia' | 'frogbit';
export type DecorItemId = 'terracottaHide' | 'lavaRock' | 'almondLeaf' | 'amphora' | 'quartzPebbles';
export type FaunaItemId = 'rasbora' | 'shrimp' | 'snail' | 'blueShrimp' | 'danio';
export type CatalogItemId = PlantItemId | DecorItemId | FaunaItemId;

export interface CatalogItem {
  id: CatalogItemId;
  category: CatalogCategory;
  name: string;
  tagline: string;
  effectText: string;
  cost: number;
  maxCount: number;
  accentColor: string;
  unlockHint?: string;
  requires?: {
    minHarmony?: number;
    minClarity?: number;
    minPlants?: number;
    minMoss?: number;
  };
}

export const CATALOG: CatalogItem[] = [
  // ---- PLANTS ----
  {
    id: 'mossCushion',
    category: 'plants',
    name: 'Driftwood Moss',
    tagline: 'Velvety emerald grazing cushion',
    effectText: '+O₂ · +Biofilm · Shrimp adore it',
    cost: 16,
    maxCount: 4,
    accentColor: '#6fa842',
  },
  {
    id: 'vallisneria',
    category: 'plants',
    name: 'Vallisneria Ribbons',
    tagline: 'Tall swaying background blades',
    effectText: '+O₂ · +Cover · Rasboras love it',
    cost: 22,
    maxCount: 4,
    accentColor: '#569948',
  },
  {
    id: 'javaFern',
    category: 'plants',
    name: 'Java Fern Tuft',
    tagline: 'Arching pinnate fronds for shade',
    effectText: '+Nitrate uptake · Calms shy fish',
    cost: 26,
    maxCount: 4,
    accentColor: '#488246',
  },
  {
    id: 'ludwigia',
    category: 'plants',
    name: 'Red Ludwigia',
    tagline: 'Sunlit rosy-crimson stem plant',
    effectText: '+Strong O₂ pearling · Vibrant color',
    cost: 34,
    maxCount: 4,
    accentColor: '#b84f44',
    unlockHint: 'Reach 60% Harmony',
    requires: { minHarmony: 60 },
  },
  {
    id: 'frogbit',
    category: 'plants',
    name: 'Floating Frogbit',
    tagline: 'Surface lily pads with dangling roots',
    effectText: '+Clarity · Shades water · Danios love it',
    cost: 28,
    maxCount: 3,
    accentColor: '#73b050',
  },

  // ---- DECORATIONS ----
  {
    id: 'terracottaHide',
    category: 'decor',
    name: 'Terracotta Hide',
    tagline: 'Cozy half-buried clay shelter',
    effectText: '+Shelter · Boosts shy fish & shrimp',
    cost: 30,
    maxCount: 2,
    accentColor: '#c46c47',
  },
  {
    id: 'lavaRock',
    category: 'decor',
    name: 'Porous Lava Rock',
    tagline: 'Volcanic stone rich in good bacteria',
    effectText: '+Filtration · +25% Bioload capacity',
    cost: 32,
    maxCount: 3,
    accentColor: '#695853',
  },
  {
    id: 'almondLeaf',
    category: 'decor',
    name: 'Almond Botanical Leaf',
    tagline: 'Soothing tannin-rich curled leaf',
    effectText: '+Health · Shrimp grazing feast',
    cost: 20,
    maxCount: 3,
    accentColor: '#a66d3b',
  },
  {
    id: 'amphora',
    category: 'decor',
    name: 'Mossy Clay Amphora',
    tagline: 'Miniature tipped earthenware jar',
    effectText: '+Landmark · Curious fish love it',
    cost: 42,
    maxCount: 1,
    accentColor: '#b87654',
    unlockHint: 'Reach 65% Harmony',
    requires: { minHarmony: 65 },
  },
  {
    id: 'quartzPebbles',
    category: 'decor',
    name: 'Sunlit Quartz Pebbles',
    tagline: 'Smooth pale river stones',
    effectText: '+Grazing area · Snails love polishing',
    cost: 18,
    maxCount: 3,
    accentColor: '#b8aea0',
  },

  // ---- FAUNA ----
  {
    id: 'rasbora',
    category: 'fauna',
    name: 'Ember Honey Rasbora',
    tagline: 'Warm golden mid-water schooler',
    effectText: 'Thrives in shoals of 5+ · +Vitality',
    cost: 28,
    maxCount: 9,
    accentColor: '#e6993e',
  },
  {
    id: 'shrimp',
    category: 'fauna',
    name: 'Ruby Cherry Shrimp',
    tagline: 'Tireless crimson moss gardener',
    effectText: 'Eats algae · Loves moss & almond leaves',
    cost: 24,
    maxCount: 8,
    accentColor: '#d93b28',
  },
  {
    id: 'snail',
    category: 'fauna',
    name: 'Honey Ramshorn Snail',
    tagline: 'Peaceful glass & stone polisher',
    effectText: 'Keeps glass clear · Recycles waste',
    cost: 18,
    maxCount: 4,
    accentColor: '#ba7239',
  },
  {
    id: 'blueShrimp',
    category: 'fauna',
    name: 'Blue Velvet Shrimp',
    tagline: 'Rare sapphire-blue Neocaridina morph',
    effectText: 'High Vitality · Needs 78% Clarity & moss',
    cost: 48,
    maxCount: 5,
    accentColor: '#3a72c4',
    unlockHint: 'Reach 78% Clarity & add Driftwood Moss',
    requires: { minClarity: 78, minMoss: 1 },
  },
  {
    id: 'danio',
    category: 'fauna',
    name: 'Pearl Mist Danio',
    tagline: 'Iridescent rose-pearl upper schooler',
    effectText: 'High Vitality · Loves Floating Frogbit & O₂',
    cost: 55,
    maxCount: 6,
    accentColor: '#c98bb0',
    unlockHint: 'Reach 75% Harmony & 2 added plants',
    requires: { minHarmony: 75, minPlants: 2 },
  },
];

export function getCatalogItem(id: CatalogItemId): CatalogItem | undefined {
  return CATALOG.find((item) => item.id === id);
}
