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

export interface ImbalanceAlert {
  kind: 'overgrazing' | 'algaeBloom' | 'lowOxygen' | 'crowded' | 'lowNutrients';
  title: string;
  advice: string;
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
  plantHealth: number; // 0..100 (drops under overgrazing, algae smothering, or nutrient starvation!)
  grazingPressure: number; // ratio of grazer demand / available biofilm & plant food ( > 1.0 = overgrazing!)
  imbalance: ImbalanceAlert | null;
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
  recentFeeding: number; // Supplemental food easing overgrazing pressure!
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
    plantHealth: 90,
    grazingPressure: 0,
    imbalance: null,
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
    recentFeeding: 0.0,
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
      state.recentFeeding = Math.min(1.0, state.recentFeeding + 0.45);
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
      state.recentFeeding = Math.max(0, state.recentFeeding - clampedDt * 0.032);

      const rawPlantPower =
        state.counts.vallisneria * 1.8 +
        state.counts.javaFern * 1.6 +
        state.counts.anubias * 1.5 +
        state.counts.mossCushion * 1.4 +
        state.counts.ludwigia * 2.2 +
        state.counts.frogbit * 1.6;

      // Healthy plants produce full O2 & filtration; overgrazed/stunted plants produce much less!
      const plantVitalityMult = 0.35 + (state.plantHealth / 100) * 0.65;
      const plantPower = rawPlantPower * plantVitalityMult;

      const grazerPower =
        state.counts.shrimp * 1.45 +
        state.counts.blueShrimp * 1.6 +
        state.counts.snail * 1.55;

      const bioFilterPower =
        1.2 +
        state.counts.lavaRock * 2.8 +
        state.counts.driftwood * 1.6 +
        state.counts.almondLeaf * 0.9 +
        state.counts.riverStone * 0.4;

      // Grazing Carrying Capacity: biofilm surfaces + plants + botanical leaves + supplemental feeding!
      const grazingSupply =
        1.2 +
        state.counts.driftwood * 2.4 +
        state.counts.mossCushion * 2.2 +
        state.counts.almondLeaf * 2.0 +
        rawPlantPower * 0.72 +
        state.counts.riverStone * 0.6 +
        state.counts.quartzPebbles * 0.6 +
        state.recentFeeding * 4.5 +
        Math.max(0, state.algae - 12) * 0.14;

      state.grazingPressure = grazerPower > 0 ? grazerPower / Math.max(1.0, grazingSupply) : 0;

      // 1. Biofilm & Micro-Algae: light + surfaces + nutrients vs. heavy grazer demand (can crash to 0%!)
      const surfaceSeed = state.hasStarted
        ? 9 + state.counts.driftwood * 6 + state.counts.mossCushion * 4 + totalPlaced() * 1.5
        : 4;
      const targetAlgae = Math.min(
        95,
        Math.max(
          2,
          surfaceSeed +
            lightFactor * 15 +
            Math.max(0, state.nutrients - 30) * 0.62 -
            grazerPower * 3.3
        )
      );
      state.algae += (targetAlgae - state.algae) * clampedDt * 0.28;

      // 2. Plant Health (0..100): drops when hungry grazers outpace biofilm & nibble shoots,
      // or when heavy algae blooms smother leaves, or when nutrients are starved!
      const overgrazingRate = Math.max(0, state.grazingPressure - 1.0) * 3.8 + (state.algae < 11 && grazerPower > 2.5 ? 1.4 : 0);
      const smotherRate = Math.max(0, state.algae - 58) * 0.08;
      const nutrientStarve = totalPlants() >= 3 && state.nutrients < 16 ? 0.55 : 0;
      const totalPlantDamage = overgrazingRate + smotherRate + nutrientStarve;

      if (totalPlantDamage > 0.05 && totalPlants() > 0) {
        state.plantHealth = Math.max(15, state.plantHealth - totalPlantDamage * clampedDt);
      } else {
        const targetPH = Math.min(100, 74 + lightFactor * 14 + Math.min(12, state.nutrients * 0.35));
        state.plantHealth += (targetPH - state.plantHealth) * clampedDt * 0.25;
      }

      // 3. Oxygen: surface gas exchange + healthy plant photosynthesis + ripples vs fauna respiration
      const targetO2 = Math.min(
        100,
        Math.max(
          20,
          50 + plantPower * 5.2 * lightFactor + state.recentAeration * 22 - state.bioload * 2.7
        )
      );
      state.oxygen += (targetO2 - state.oxygen) * clampedDt * 0.35;

      // 4. Nutrients: biofilm turnover + fauna waste vs plant absorption
      const organicBase = state.hasStarted ? 16 + state.counts.driftwood * 5 + state.counts.almondLeaf * 4 : 10;
      const targetNutrients = Math.min(
        95,
        Math.max(10, organicBase + state.bioload * 6.0 - plantPower * 1.7 - state.counts.frogbit * 3.5)
      );
      state.nutrients += (targetNutrients - state.nutrients) * clampedDt * 0.24;

      // 5. Water Clarity: Bio-filtration + polish + frogbit vs excess algae & overload
      const overloadPenalty = Math.max(0, state.bioload - state.capacity) * 9.5;
      const algaePenalty = Math.max(0, state.algae - 44) * 0.78;
      const targetClarity = Math.min(
        100,
        Math.max(
          20,
          66 + bioFilterPower * 4.2 + state.counts.frogbit * 4.5 + state.recentPolish * 14 - overloadPenalty - algaePenalty
        )
      );
      state.clarity += (targetClarity - state.clarity) * clampedDt * 0.32;

      // 6. Active Imbalance Diagnosis (surfaces clear cause-and-effect to the player!)
      if (!state.hasStarted) {
        state.imbalance = null;
      } else if (state.grazingPressure > 1.05 || (state.algae < 12 && grazerPower >= 3.0)) {
        state.imbalance = {
          kind: 'overgrazing',
          title: 'Overgrazing — Biofilm Depleted',
          advice:
            'Too many shrimp/snails for available biofilm! Hungry grazers are nibbling plant shoots. Drop Feed, or add Java Moss, Driftwood & Almond Leaves.',
        };
      } else if (state.bioload > state.capacity + 0.5) {
        state.imbalance = {
          kind: 'crowded',
          title: 'Bioload Overloaded',
          advice: 'Too much animal waste for current filtration! Add Porous Lava Rock, more plants, or expand to the 30L Vessel.',
        };
      } else if (state.algae >= 52) {
        state.imbalance = {
          kind: 'algaeBloom',
          title: 'Algae Bloom',
          advice: 'Light & nutrients are outpacing grazers, clouding the water. Polish glass, add Snails/Shrimp, or plant Amazon Frogbit.',
        };
      } else if (state.oxygen < 48 && totalFauna() > 0) {
        state.imbalance = {
          kind: 'lowOxygen',
          title: 'Low Dissolved Oxygen',
          advice: 'Fish & shrimp are running short on O₂! Ripple the water surface or plant Vallisneria / Red Ludwigia.',
        };
      } else if (totalPlants() >= 3 && state.nutrients < 16) {
        state.imbalance = {
          kind: 'lowNutrients',
          title: 'Low Plant Nutrients',
          advice: 'Your lush plants have used up dissolved nutrients. Feed the tank or welcome a few more animals.',
        };
      } else {
        state.imbalance = null;
      }

      // 7. Ecological Harmony (0..100)
      const o2Score = Math.min(1, state.oxygen / 78);
      const clarityScore = Math.min(1, state.clarity / 84);
      const algaeBalance = 1 - Math.min(1, Math.abs(state.algae - 26) / 52);
      const plantScore = totalPlants() > 0 ? state.plantHealth / 100 : 0.78;
      const happyScore = totalFauna() > 0 ? Math.min(1, state.avgHappiness / 90) : 0.72;
      const livingFactor = state.hasStarted ? Math.min(1, 0.55 + totalPlaced() * 0.12 + totalFauna() * 0.08) : 0.45;
      const targetHarmony = Math.round(
        (o2Score * 0.22 + clarityScore * 0.24 + algaeBalance * 0.16 + plantScore * 0.14 + happyScore * 0.24) *
          livingFactor *
          100
      );
      state.harmony += (targetHarmony - state.harmony) * clampedDt * 0.45;

      // 8. Living Vitality generation — scaled by real living flora, fauna & Harmony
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
      const plantOutput = totalPlants() * 0.18 * plantVitalityMult + state.counts.driftwood * 0.14 + state.counts.lavaRock * 0.12;
      const harmonyMult = 0.45 + (state.harmony / 100) * 1.15;
      state.vitalityRate = (0.3 + faunaOutput + plantOutput) * harmonyMult;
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
        plantHealth: state.plantHealth,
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
      if (data.plantHealth !== undefined) state.plantHealth = data.plantHealth;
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
