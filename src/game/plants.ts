import { Colony, colonyCard, isColony } from './reef';
import { GardenPlant, GARDEN_PLANTS } from './garden';
import { MoodId } from '../scene/constants';
import { EcosystemState } from './ecosystem';
import { PreferenceCheck } from '../scene/creatures';

export type PlantSpeciesId = Colony | GardenPlant
  | 'vallisneria'
  | 'javaFern'
  | 'anubias'
  | 'moss'
  | 'frogbit'
  | 'ludwigia';

export interface PlantSnapshot {
  id: PlantSpeciesId;
  name: string;
  latinName: string;
  role: string;
  botanicalNote: string;
  activity: string;
  lushness: number; // 0..100
  photosynthesis: number; // 0..100
  nutrientUptake: number; // 0..100
  preferences: PreferenceCheck[];
}

interface PlantProfile {
  name: string;
  latinName: string;
  role: string;
  botanicalNote: string;
  lightPreference: 'low' | 'medium' | 'high';
  nutrientDemand: 'low' | 'medium' | 'high';
}

const PLANT_PROFILES: Record<Exclude<PlantSpeciesId,Colony>, PlantProfile> = {
  ...GARDEN_PLANTS,
  vallisneria: {
    name: 'Vallisneria',
    latinName: 'Vallisneria spiralis',
    role: 'Tall Background Oxygenator',
    botanicalNote:
      'A fast-spreading freshwater tape-grass that propagates via creeping stolons, oxygenating the water column and sheltering schooling Ember Tetras.',
    lightPreference: 'medium',
    nutrientDemand: 'medium',
  },
  javaFern: {
    name: 'Java Fern',
    latinName: 'Microsorum pteropus',
    role: 'Rhizome Shade Fern',
    botanicalNote:
      'An epiphyte native to Southeast Asian streams that anchors its creeping rhizome to wood and stone, thriving even in gentle dappled light.',
    lightPreference: 'low',
    nutrientDemand: 'low',
  },
  anubias: {
    name: 'Anubias Nana',
    latinName: 'Anubias barteri var. nana',
    role: 'Slow-Growing Epiphyte',
    botanicalNote:
      'A hardy West African river plant with thick, waxy heart-shaped leaves that resist nibbling and slowly scrub excess nitrates from the water.',
    lightPreference: 'low',
    nutrientDemand: 'low',
  },
  moss: {
    name: 'Java Moss',
    latinName: 'Taxiphyllum barbieri',
    role: 'Biofilm & Nursery Carpet',
    botanicalNote:
      'A lush feathery aquatic bryophyte that clings to driftwood, trapping micro-organisms and growing rich biofilm that dwarf shrimp graze nonstop.',
    lightPreference: 'low',
    nutrientDemand: 'low',
  },
  frogbit: {
    name: 'Amazon Frogbit',
    latinName: 'Limnobium laevigatum',
    role: 'Floating Nutrient Sponge',
    botanicalNote:
      'A buoyant South American floating plant with velvety trailing root curtains that rapidly absorb dissolved nitrates and give Pearl Danios cozy overhead shade.',
    lightPreference: 'high',
    nutrientDemand: 'high',
  },
  ludwigia: {
    name: 'Red Ludwigia',
    latinName: 'Ludwigia repens',
    role: 'High-O₂ Crimson Stem',
    botanicalNote:
      'A vibrant stem plant whose upper leaves blush deep rosy-crimson under bright sunlight while releasing visible streams of pearling oxygen bubbles.',
    lightPreference: 'high',
    nutrientDemand: 'high',
  },
};

const LIGHT_SCORE: Record<MoodId, number> = {
  morning: 84,
  afternoon: 96,
  golden: 74,
  lamp: 52,
};

export function buildPlantSnapshot(
  id: PlantSpeciesId,
  eco: EcosystemState,
  mood: MoodId
): PlantSnapshot {
  const light = LIGHT_SCORE[mood] ?? 85;
  if(isColony(id))return colonyCard(id,eco,light);
  const prof = PLANT_PROFILES[id];
  const clarityMult = 0.65 + (eco.clarity / 100) * 0.35;

  // Photosynthesis responds directly to live Lighting Mood + Water Clarity!
  let photo = light * clarityMult;
  if (prof.lightPreference === 'low') {
    photo = Math.min(98, photo * 1.08 + 8);
  } else if (prof.lightPreference === 'high' && mood === 'lamp') {
    photo *= 0.82;
  }
  photo = Math.round(Math.min(100, Math.max(25, photo)));

  // Nutrient uptake responds to dissolved nutrients produced by fauna!
  const nutSweet =
    prof.nutrientDemand === 'high'
      ? Math.min(100, 42 + eco.nutrients * 0.95)
      : Math.min(100, 56 + eco.nutrients * 0.68);
  const nutrientUptake = Math.round(nutSweet);

  // Lushness / Health reflects true tank plantHealth (affected by overgrazing, algae & nutrients!)
  const lushness = Math.round(
    Math.min(100, Math.max(15, eco.plantHealth * 0.62 + photo * 0.22 + nutrientUptake * 0.16))
  );

  const overgrazed = eco.grazingPressure > 1.05;
  const activity = overgrazed
    ? 'Being nibbled by hungry shrimp & snails — needs recovery!'
    : eco.algae >= 52
      ? 'Shaded by algae bloom — photosynthesis slowed'
      : photo >= 84
        ? 'Pearling shimmering O₂ bubbles in bright light!'
        : photo >= 68
          ? 'Photosynthesizing steadily & absorbing nitrates'
          : 'Resting calmly in gentle evening light';

  const lightStatus: PreferenceCheck['status'] =
    prof.lightPreference === 'high'
      ? light >= 82
        ? 'thriving'
        : light >= 68
          ? 'neutral'
          : 'wants'
      : light >= 50
        ? 'thriving'
        : 'neutral';

  const nutStatus: PreferenceCheck['status'] =
    eco.nutrients >= 32
      ? 'thriving'
      : eco.nutrients >= 20
        ? 'neutral'
        : 'wants';

  const algaeStatus: PreferenceCheck['status'] =
    eco.algae <= 40 ? 'thriving' : eco.algae <= 58 ? 'neutral' : 'wants';

  const preferences: PreferenceCheck[] = [
    {
      label:
        prof.lightPreference === 'high'
          ? 'Bright Sunlight'
          : prof.lightPreference === 'medium'
            ? 'Moderate Sunlight'
            : 'Gentle Dappled Light',
      status: lightStatus,
      detail:
        lightStatus === 'thriving'
          ? 'Optimal light for lush growth & O₂ pearling'
          : 'Try Morning or Afternoon sun in Style for peak growth',
    },
    {
      label: 'Natural Fish Nutrients',
      status: nutStatus,
      detail:
        nutStatus === 'thriving'
          ? `${Math.round(eco.nutrients)}% dissolved nitrates fueling fresh shoots`
          : 'Feed fish or welcome more fauna to enrich plant nutrients',
    },
    {
      label: 'Grazing Balance',
      status: eco.grazingPressure > 1.05 ? 'wants' : eco.grazingPressure > 0.8 ? 'neutral' : 'thriving',
      detail:
        eco.grazingPressure > 1.05
          ? 'Overgrazed! Too many shrimp/snails eating shoots — drop Feed or plant more moss'
          : 'Grazers are gently cleaning leaves without harming growth',
    },
    {
      label: 'Clean Leaf Surfaces',
      status: algaeStatus,
      detail:
        algaeStatus === 'thriving'
          ? 'Biofilm & algae are kept cleanly in check!'
          : 'Algae bloom is shading leaves — add grazers or polish glass',
    },
  ];

  return {
    id,
    name: prof.name,
    latinName: prof.latinName,
    role: prof.role,
    botanicalNote: prof.botanicalNote,
    activity,
    lushness,
    photosynthesis: photo,
    nutrientUptake,
    preferences,
  };
}
