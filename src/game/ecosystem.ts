import { MoodId } from '../scene/constants';
import {
  CatalogItem,
  CatalogItemId,
  DecorItemId,
  FaunaItemId,
  PlaceableItemId,
  PlantItemId,
} from './catalog';

export interface PlacedItemRecord {
  id: PlaceableItemId;
  x: number;
  z: number;
  rotY: number;
}

export interface LifecycleSettings {
  agingEnabled: boolean;
  healthDeathEnabled: boolean;
}

export interface EcosystemState {
  hasStarted: boolean;
  dayCount: number; // In-game tank days (~1 day per 45 real seconds)
  vitality: number;
  vitalityRate: number;
  oxygen: number; // 0..100
  clarity: number; // 0..100
  algae: number; // 0..100 (Biofilm & micro-algae)
  nutrients: number; // 0..100
  harmony: number; // 0..100
  bioload: number;
  capacity: number;
  tankTier: 1 | 2;
  avgHappiness: number;
  birthsTotal: number;
  passingsTotal: number;
  settings: LifecycleSettings;
  counts: Record<CatalogItemId, number>;
  placedItems: PlacedItemRecord[];
  recentAeration: number;
  recentPolish: number;
}

export interface EcosystemEngine {
  state: EcosystemState;
  setMoodLight: (mood: MoodId) => void;
  setAvgHappiness: (avg: number) => void;
  markStarterPlaced: (item: PlacedItemRecord) => void;
  recordPlacedItem: (item: PlacedItemRecord) => void;
  syncFaunaCounts: (counts: Record<FaunaItemId, number>) => void;
  onActiveRipple: () => void;
  onActiveFeed: () => void;
  onActivePolish: () => { vitalityGain: number };
  onCreatureBirth: (species: FaunaItemId) => void;
  onCreaturePassed: (species: FaunaItemId, reason: 'age' | 'health') => void;
  canAfford: (item: CatalogItem) => boolean;
  isUnlocked: (item: CatalogItem) => boolean;
  canUpgradeTank: () => boolean;
  upgradeTank: () => boolean;
  spendForPlacement: (item: CatalogItem) => boolean;
  refundPlacement: (item: CatalogItem) => void;
  purchaseFauna: (item: CatalogItem) => boolean;
  update: (dt: number) => void;
  toSaveData: () => Partial<EcosystemState>;
  loadSaveData: (data: Partial<EcosystemState>) => void;
}

const LIGHT_BY_MOOD: Record<MoodId, number> = {
  morning: 0.88,
  afternoon: 1.0,
  golden: 0.78,
  lamp: 0.52,
};

export const SECONDS_PER_TANK_DAY = 45;

export function createEmptyCounts(): Record<CatalogItemId, number> {
  return {
    mossCushion: 0,
    vallisneria: 0,
    javaFern: 0,
    anubias: 0,
    ludwigia: 0,
    frogbit: 0,
    driftwood: 0,
    riverStone: 0,
    terracottaHide: 0,
    lavaRock: 0,
    almondLeaf: 0,
    amphora: 0,
    quartzPebbles: 0,
    rasbora: 0,
    shrimp: 0,
    snail: 0,
    blueShrimp: 0,
    danio: 0,
  };
}

export function createEcosystemEngine(): EcosystemEngine {
  let lightFactor = 1.0;

  const state: EcosystemState = {
    hasStarted: false,
    dayCount: 1,
    vitality: 20, // Cozy starting reserve once you place your free first spark!
    vitalityRate: 0.25,
    oxygen: 52, // Clean fresh unplanted water
    clarity: 84, // Fresh clear water
    algae: 8, // Barely any biofilm yet — grows once sunlight + first spark are in!
    nutrients: 14, // Low nutrients until biofilm & clean-up crew start cycling
    harmony: 48,
    bioload: 0,
    capacity: 10,
    tankTier: 1,
    avgHappiness: 82,
    birthsTotal: 0,
    passingsTotal: 0,
    settings: {
      agingEnabled: true,
      healthDeathEnabled: true,
    },
    counts: createEmptyCounts(),
    placedItems: [],
    recentAeration: 0.15,
    recentPolish: 0.2,
  };

  function totalPlants(): number {
    return (
      state.counts.mossCushion +
      state.counts.vallisneria +
      state.counts.javaFern +
      state.counts.anubias +
      state.counts.ludwigia +
      state.counts.frogbit
    );
  }

  function totalPlaced(): number {
    return state.placedItems.length;
  }

  function totalFauna(): number {
    return (
      state.counts.rasbora +
      state.counts.danio +
      state.counts.shrimp +
      state.counts.blueShrimp +
      state.counts.snail
    );
  }

  function recalcCapacityAndBioload() {
    const baseCap = state.tankTier === 1 ? 10 : 22;
    const lavaBonus = state.counts.lavaRock * 3.0;
    const woodBonus = state.counts.driftwood * 1.4;
    const plantBonus = totalPlants() * 0.9;
    state.capacity = Math.round((baseCap + lavaBonus + woodBonus + plantBonus) * 10) / 10;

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
    if (!state.hasStarted) return false;
    if (!item.requires) return true;
    const r = item.requires;
    if (r.minTotalPlaced !== undefined && totalPlaced() < r.minTotalPlaced) return false;
    if (r.minBiofilm !== undefined && state.algae < r.minBiofilm) return false;
    if (r.minOxygen !== undefined && state.oxygen < r.minOxygen) return false;
    if (r.minHarmony !== undefined && state.harmony < r.minHarmony) return false;
    if (r.minClarity !== undefined && state.clarity < r.minClarity) return false;
    if (r.minPlants !== undefined && totalPlants() < r.minPlants) return false;
    if (r.minMoss !== undefined && state.counts.mossCushion < r.minMoss) return false;
    return true;
  }

  function canAfford(item: CatalogItem): boolean {
    if (state.counts[item.id] >= item.maxCount) return false;
    if (!isUnlocked(item)) return false;
    if (item.category === 'fauna') {
      const addedLoad = item.id === 'danio' ? 1.35 : item.id === 'rasbora' ? 1.15 : 0.45;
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
    markStarterPlaced(item: PlacedItemRecord) {
      state.hasStarted = true;
      state.placedItems.push(item);
      state.counts[item.id] += 1;
      // Kickstart gentle biofilm & oxygen so the tank wakes up right away!
      state.algae = Math.max(state.algae, 14);
      state.oxygen = Math.max(state.oxygen, 60);
      recalcCapacityAndBioload();
    },
    recordPlacedItem(item: PlacedItemRecord) {
      state.placedItems.push(item);
      state.counts[item.id] += 1;
      recalcCapacityAndBioload();
    },
    syncFaunaCounts(counts: Record<FaunaItemId, number>) {
      state.counts.rasbora = counts.rasbora;
      state.counts.danio = counts.danio;
      state.counts.shrimp = counts.shrimp;
      state.counts.blueShrimp = counts.blueShrimp;
      state.counts.snail = counts.snail;
      recalcCapacityAndBioload();
    },
    onActiveRipple() {
      state.recentAeration = Math.min(1.0, state.recentAeration + 0.35);
      state.oxygen = Math.min(100, state.oxygen + 5.5);
      state.vitality += 1.2;
    },
    onActiveFeed() {
      state.nutrients = Math.min(100, state.nutrients + 5.0);
      state.vitality += 0.8;
    },
    onActivePolish() {
      state.recentPolish = 1.0;
      state.clarity = Math.min(100, state.clarity + 8.5);
      state.algae = Math.max(10, state.algae - 5.5);
      const vitalityGain = 2.0;
      state.vitality += vitalityGain;
      return { vitalityGain };
    },
    onCreatureBirth(species: FaunaItemId) {
      state.birthsTotal += 1;
      state.counts[species] += 1;
      state.vitality += 6; // Joyful ecological milestone bonus!
      recalcCapacityAndBioload();
    },
    onCreaturePassed(species: FaunaItemId, reason: 'age' | 'health') {
      state.passingsTotal += 1;
      state.counts[species] = Math.max(0, state.counts[species] - 1);
      // Organic decomposition briefly bumps nutrients slightly
      state.nutrients = Math.min(100, state.nutrients + (reason === 'health' ? 8 : 4));
      recalcCapacityAndBioload();
    },
    isUnlocked,
    canAfford,
    canUpgradeTank() {
      return state.hasStarted && state.tankTier === 1 && state.vitality >= 120 && state.harmony >= 76;
    },
    upgradeTank() {
      if (!this.canUpgradeTank()) return false;
      state.vitality -= 120;
      state.tankTier = 2;
      recalcCapacityAndBioload();
      return true;
    },
    spendForPlacement(item: CatalogItem): boolean {
      if (!canAfford(item)) return false;
      state.vitality -= item.cost;
      return true;
    },
    refundPlacement(item: CatalogItem) {
      state.vitality += item.cost;
    },
    purchaseFauna(item: CatalogItem): boolean {
      if (!canAfford(item)) return false;
      state.vitality -= item.cost;
      state.counts[item.id] += 1;
      recalcCapacityAndBioload();
      return true;
    },
    update(dt: number) {
      const clampedDt = Math.min(dt, 0.1);
      recalcCapacityAndBioload();

      if (state.hasStarted) {
        state.dayCount += clampedDt / SECONDS_PER_TANK_DAY;
      }

      state.recentAeration = Math.max(0, state.recentAeration - clampedDt * 0.042);
      state.recentPolish = Math.max(0, state.recentPolish - clampedDt * 0.028);

      const plantPower =
        state.counts.vallisneria * 1.8 +
        state.counts.javaFern * 1.6 +
        state.counts.anubias * 1.5 +
        state.counts.mossCushion * 1.4 +
        state.counts.ludwigia * 2.2 +
        state.counts.frogbit * 1.6;

      const grazerPower =
        state.counts.shrimp * 1.35 +
        state.counts.blueShrimp * 1.5 +
        state.counts.snail * 1.65;

      const bioFilterPower =
        1.2 +
        state.counts.lavaRock * 2.8 +
        state.counts.driftwood * 1.6 +
        state.counts.almondLeaf * 0.9 +
        state.counts.riverStone * 0.4;

      // 1. Oxygen: surface gas exchange + photosynthesis + ripples vs fauna respiration
      const targetO2 = Math.min(
        100,
        Math.max(
          22,
          50 + plantPower * 5.2 * lightFactor + state.recentAeration * 22 - state.bioload * 2.6
        )
      );
      state.oxygen += (targetO2 - state.oxygen) * clampedDt * 0.35;

      // 2. Nutrients: biofilm turnover + fauna waste vs plant absorption
      const organicBase = state.hasStarted ? 16 + state.counts.driftwood * 5 + state.counts.almondLeaf * 4 : 10;
      const targetNutrients = Math.min(
        95,
        Math.max(12, organicBase + state.bioload * 6.0 - plantPower * 1.6 - state.counts.frogbit * 3.5)
      );
      state.nutrients += (targetNutrients - state.nutrients) * clampedDt * 0.24;

      // 3. Biofilm & Micro-Algae: grows from sunlight + wood/stone surfaces + nutrients vs grazers
      const surfaceSeed = state.hasStarted ? 10 + state.counts.driftwood * 6 + state.counts.mossCushion * 4 + totalPlaced() * 1.5 : 4;
      const targetAlgae = Math.min(
        92,
        Math.max(
          8,
          surfaceSeed + lightFactor * 14 + Math.max(0, state.nutrients - 32) * 0.55 - grazerPower * 2.4
        )
      );
      state.algae += (targetAlgae - state.algae) * clampedDt * 0.22;

      // 4. Water Clarity: Bio-filtration + polish + frogbit vs excess algae & overload
      const overloadPenalty = Math.max(0, state.bioload - state.capacity) * 9.5;
      const algaePenalty = Math.max(0, state.algae - 44) * 0.72;
      const targetClarity = Math.min(
        100,
        Math.max(
          24,
          66 + bioFilterPower * 4.2 + state.counts.frogbit * 4.5 + state.recentPolish * 14 - overloadPenalty - algaePenalty
        )
      );
      state.clarity += (targetClarity - state.clarity) * clampedDt * 0.32;

      // 5. Ecological Harmony (0..100)
      const o2Score = Math.min(1, state.oxygen / 78);
      const clarityScore = Math.min(1, state.clarity / 84);
      const algaeBalance = 1 - Math.min(1, Math.abs(state.algae - 26) / 54);
      const happyScore = totalFauna() > 0 ? Math.min(1, state.avgHappiness / 90) : 0.72;
      const livingFactor = state.hasStarted ? Math.min(1, 0.55 + totalPlaced() * 0.12 + totalFauna() * 0.08) : 0.45;
      const targetHarmony = Math.round(
        (o2Score * 0.26 + clarityScore * 0.28 + algaeBalance * 0.18 + happyScore * 0.28) * livingFactor * 100
      );
      state.harmony += (targetHarmony - state.harmony) * clampedDt * 0.45;

      // 6. Living Vitality generation — scaled by real living flora, fauna & Harmony
      if (!state.hasStarted) {
        state.vitalityRate = 0;
        return;
      }
      const faunaOutput =
        state.counts.rasbora * 0.32 +
        state.counts.shrimp * 0.24 +
        state.counts.snail * 0.2 +
        state.counts.blueShrimp * 0.52 +
        state.counts.danio * 0.6;
      const plantOutput = totalPlants() * 0.18 + state.counts.driftwood * 0.14 + state.counts.lavaRock * 0.12;
      const harmonyMult = 0.5 + (state.harmony / 100) * 1.15;
      state.vitalityRate = (0.32 + faunaOutput + plantOutput) * harmonyMult;
      state.vitality += state.vitalityRate * clampedDt;
    },
    toSaveData() {
      return {
        hasStarted: state.hasStarted,
        dayCount: state.dayCount,
        vitality: state.vitality,
        oxygen: state.oxygen,
        clarity: state.clarity,
        algae: state.algae,
        nutrients: state.nutrients,
        harmony: state.harmony,
        tankTier: state.tankTier,
        birthsTotal: state.birthsTotal,
        passingsTotal: state.passingsTotal,
        settings: { ...state.settings },
        placedItems: state.placedItems.map((p) => ({ ...p })),
      };
    },
    loadSaveData(data: Partial<EcosystemState>) {
      if (data.hasStarted !== undefined) state.hasStarted = data.hasStarted;
      if (data.dayCount !== undefined) state.dayCount = data.dayCount;
      if (data.vitality !== undefined) state.vitality = data.vitality;
      if (data.oxygen !== undefined) state.oxygen = data.oxygen;
      if (data.clarity !== undefined) state.clarity = data.clarity;
      if (data.algae !== undefined) state.algae = data.algae;
      if (data.nutrients !== undefined) state.nutrients = data.nutrients;
      if (data.harmony !== undefined) state.harmony = data.harmony;
      if (data.tankTier === 1 || data.tankTier === 2) state.tankTier = data.tankTier;
      if (data.birthsTotal !== undefined) state.birthsTotal = data.birthsTotal;
      if (data.passingsTotal !== undefined) state.passingsTotal = data.passingsTotal;
      if (data.settings) {
        state.settings.agingEnabled = data.settings.agingEnabled ?? true;
        state.settings.healthDeathEnabled = data.settings.healthDeathEnabled ?? true;
      }
      recalcCapacityAndBioload();
    },
  };
}

export type { PlantItemId, DecorItemId, FaunaItemId, PlaceableItemId };
