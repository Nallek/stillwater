import { MoodId } from '../scene/constants';
import { CatalogItem, CatalogItemId, DecorItemId, FaunaItemId, PlantItemId } from './catalog';

export interface EcosystemState {
  vitality: number; // Living Vitality earned from a thriving balanced tank
  vitalityRate: number; // Vitality / sec
  oxygen: number; // 0..100
  clarity: number; // 0..100
  algae: number; // 0..100 (sweet spot ~18..42 feeds shrimp/snails without clouding!)
  nutrients: number; // 0..100 (sweet spot ~25..65 feeds lush plants!)
  harmony: number; // 0..100 overall ecological equilibrium
  bioload: number;
  capacity: number;
  tankTier: 1 | 2; // 1 = 18L Nano Cube, 2 = 30L Panoramic Studio (bonus capacity!)
  avgHappiness: number;
  counts: Record<CatalogItemId, number>;
  recentAeration: number; // 0..1 boost from active ripples
  recentPolish: number; // 0..1 boost from active glass care
}

export interface EcosystemEngine {
  state: EcosystemState;
  setMoodLight: (mood: MoodId) => void;
  setAvgHappiness: (avg: number) => void;
  onActiveRipple: () => void;
  onActiveFeed: () => void;
  onActivePolish: () => { vitalityGain: number };
  canAfford: (item: CatalogItem) => boolean;
  isUnlocked: (item: CatalogItem) => boolean;
  canUpgradeTank: () => boolean;
  upgradeTank: () => boolean;
  purchaseItem: (item: CatalogItem) => boolean;
  update: (dt: number) => void;
}

const LIGHT_BY_MOOD: Record<MoodId, number> = {
  morning: 0.88,
  afternoon: 1.0,
  golden: 0.78,
  lamp: 0.52,
};

export function createEcosystemEngine(): EcosystemEngine {
  let lightFactor = 1.0;

  const state: EcosystemState = {
    vitality: 32, // Enough to immediately experiment with a plant, decor, or friend!
    vitalityRate: 0.8,
    oxygen: 76,
    clarity: 78,
    algae: 26,
    nutrients: 40,
    harmony: 72,
    bioload: 5.5,
    capacity: 12,
    tankTier: 1,
    avgHappiness: 84,
    recentAeration: 0.35,
    recentPolish: 0.3,
    counts: {
      // Base starter aquascape already has driftwood, stones & starter flora;
      // these track *added* flora/decor and *living* fauna counts!
      mossCushion: 0,
      vallisneria: 0,
      javaFern: 0,
      ludwigia: 0,
      frogbit: 0,
      terracottaHide: 0,
      lavaRock: 0,
      almondLeaf: 0,
      amphora: 0,
      quartzPebbles: 0,
      // Starter animals living in the tank at launch:
      rasbora: 4,
      shrimp: 3,
      snail: 2,
      blueShrimp: 0,
      danio: 0,
    },
  };

  function totalAddedPlants(): number {
    return (
      state.counts.mossCushion +
      state.counts.vallisneria +
      state.counts.javaFern +
      state.counts.ludwigia +
      state.counts.frogbit
    );
  }

  function recalcCapacityAndBioload() {
    const baseCap = state.tankTier === 1 ? 12 : 22;
    const lavaBonus = state.counts.lavaRock * 3.0;
    const plantBonus = totalAddedPlants() * 0.9;
    state.capacity = Math.round((baseCap + lavaBonus + plantBonus) * 10) / 10;

    state.bioload =
      Math.round(
        (state.counts.rasbora * 1.15 +
          state.counts.danio * 1.35 +
          state.counts.shrimp * 0.45 +
          state.counts.blueShrimp * 0.5 +
          state.counts.snail * 0.4) *
          10
      ) / 10;
  }

  function isUnlocked(item: CatalogItem): boolean {
    if (!item.requires) return true;
    if (item.requires.minHarmony !== undefined && state.harmony < item.requires.minHarmony) return false;
    if (item.requires.minClarity !== undefined && state.clarity < item.requires.minClarity) return false;
    if (item.requires.minPlants !== undefined && totalAddedPlants() < item.requires.minPlants) return false;
    if (item.requires.minMoss !== undefined && state.counts.mossCushion < item.requires.minMoss) return false;
    return true;
  }

  function canAfford(item: CatalogItem): boolean {
    if (state.counts[item.id] >= item.maxCount) return false;
    if (!isUnlocked(item)) return false;
    if (item.category === 'fauna') {
      const addedLoad =
        item.id === 'danio' ? 1.35 : item.id === 'rasbora' ? 1.15 : 0.45;
      if (state.bioload + addedLoad > state.capacity + 0.05) return false;
    }
    return state.vitality >= item.cost;
  }

  recalcCapacityAndBioload();

  return {
    state,
    setMoodLight(mood: MoodId) {
      lightFactor = LIGHT_BY_MOOD[mood] ?? 0.9;
    },
    setAvgHappiness(avg: number) {
      state.avgHappiness = avg;
    },
    onActiveRipple() {
      state.recentAeration = Math.min(1.0, state.recentAeration + 0.35);
      state.oxygen = Math.min(100, state.oxygen + 5.5);
      state.vitality += 1.2;
    },
    onActiveFeed() {
      state.nutrients = Math.min(100, state.nutrients + 4.5);
      state.vitality += 1.0;
    },
    onActivePolish() {
      state.recentPolish = 1.0;
      state.clarity = Math.min(100, state.clarity + 8.5);
      state.algae = Math.max(12, state.algae - 6.0);
      const vitalityGain = 2.0;
      state.vitality += vitalityGain;
      return { vitalityGain };
    },
    isUnlocked,
    canAfford,
    canUpgradeTank() {
      return state.tankTier === 1 && state.vitality >= 120 && state.harmony >= 78;
    },
    upgradeTank() {
      if (!this.canUpgradeTank()) return false;
      state.vitality -= 120;
      state.tankTier = 2;
      recalcCapacityAndBioload();
      return true;
    },
    purchaseItem(item: CatalogItem): boolean {
      if (!canAfford(item)) return false;
      state.vitality -= item.cost;
      state.counts[item.id] += 1;
      recalcCapacityAndBioload();
      return true;
    },
    update(dt: number) {
      const clampedDt = Math.min(dt, 0.1);
      recalcCapacityAndBioload();

      state.recentAeration = Math.max(0, state.recentAeration - clampedDt * 0.045);
      state.recentPolish = Math.max(0, state.recentPolish - clampedDt * 0.03);

      const plantPower =
        4.2 +
        state.counts.vallisneria * 1.4 +
        state.counts.javaFern * 1.3 +
        state.counts.mossCushion * 1.0 +
        state.counts.ludwigia * 1.9 +
        state.counts.frogbit * 1.2;

      const grazerPower =
        state.counts.shrimp * 1.35 +
        state.counts.blueShrimp * 1.5 +
        state.counts.snail * 1.6;

      const bioFilterPower = 3.2 + state.counts.lavaRock * 2.4 + state.counts.almondLeaf * 0.8;

      // 1. Oxygen equilibrium: Photosynthesis + Active Aeration vs Fauna respiration
      const targetO2 = Math.min(
        100,
        Math.max(
          28,
          56 + plantPower * 4.2 * lightFactor + state.recentAeration * 18 - state.bioload * 2.4
        )
      );
      state.oxygen += (targetO2 - state.oxygen) * clampedDt * 0.35;

      // 2. Nutrient equilibrium: Fauna waste vs Plant & Frogbit absorption
      const targetNutrients = Math.min(
        95,
        Math.max(15, 36 + state.bioload * 5.2 - plantPower * 2.1 - state.counts.frogbit * 4.5)
      );
      state.nutrients += (targetNutrients - state.nutrients) * clampedDt * 0.22;

      // 3. Biofilm/Algae equilibrium: Light + Excess Nutrients vs Shrimp/Snail grazing
      const targetAlgae = Math.min(
        92,
        Math.max(12, 22 + lightFactor * 16 + Math.max(0, state.nutrients - 45) * 0.55 - grazerPower * 2.2)
      );
      state.algae += (targetAlgae - state.algae) * clampedDt * 0.2;

      // 4. Water Clarity: Bio-filtration + Polish + Plants vs Excess Algae & Overload
      const overloadPenalty = Math.max(0, state.bioload - state.capacity) * 8.0;
      const algaePenalty = Math.max(0, state.algae - 42) * 0.7;
      const targetClarity = Math.min(
        100,
        Math.max(
          30,
          62 + bioFilterPower * 3.8 + state.counts.frogbit * 4 + state.recentPolish * 12 - overloadPenalty - algaePenalty
        )
      );
      state.clarity += (targetClarity - state.clarity) * clampedDt * 0.32;

      // 5. Ecological Harmony (0..100): Balance across O2, Clarity, Algae sweet-spot, and Animal Happiness
      const o2Score = Math.min(1, state.oxygen / 80);
      const clarityScore = Math.min(1, state.clarity / 85);
      const algaeBalance = 1 - Math.min(1, Math.abs(state.algae - 28) / 55);
      const happyScore = Math.min(1, state.avgHappiness / 92);
      const targetHarmony = Math.round(
        (o2Score * 0.25 + clarityScore * 0.28 + algaeBalance * 0.17 + happyScore * 0.3) * 100
      );
      state.harmony += (targetHarmony - state.harmony) * clampedDt * 0.45;

      // 6. Living Vitality generation — fueled directly by living species & Ecological Harmony!
      const faunaOutput =
        state.counts.rasbora * 0.26 +
        state.counts.shrimp * 0.2 +
        state.counts.snail * 0.16 +
        state.counts.blueShrimp * 0.48 +
        state.counts.danio * 0.56;
      const plantOutput = totalAddedPlants() * 0.12;
      const harmonyMult = 0.45 + (state.harmony / 100) * 1.15;
      state.vitalityRate = (0.35 + faunaOutput + plantOutput) * harmonyMult;
      state.vitality += state.vitalityRate * clampedDt;
    },
  };
}

export type { PlantItemId, DecorItemId, FaunaItemId };
