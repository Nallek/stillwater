import { colonies, colonyIds, formations, formationIds, isMarine, flowScore } from './reef';
import { gardenPlants, gardenStones, GARDEN_PLANTS, GARDEN_STONES } from './garden';
import { isOcean, oceanStock } from './critters';
import { activeHabitat } from './habitats';
import { MoodId, tankSpec } from '../scene/constants';
import {
  CATALOG, CatalogItem,
  CatalogItemId,
  DecorItemId,
  FaunaItemId,
  PlaceableItemId,
  PlantItemId,
  getEffectiveMaxCount, FAUNA_IDS, faunaLoad, faunaVitality, grazerDemand,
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
  kind: 'salinity' | 'overgrazing' | 'algaeBloom' | 'lowOxygen' | 'crowded' | 'lowNutrients';
  title: string;
  advice: string;
}

export interface JournalEntry {
  day: number;
  kind: 'milestone' | 'birth' | 'passing' | 'upgrade' | 'species';
  text: string;
}

export interface EcosystemState {
  hasStarted: boolean;
  salinity: number;
  current: number;
  actinic: boolean;
  dayCount: number; // In-game tank days (~1 day per 45 real seconds)
  vitality: number;
  vitalityRate: number;
  oxygen: number; // 0..100
  clarity: number; // 0..100
  algae: number; // 0..100 (Biofilm & micro-algae)
  nutrients: number; // 0..100
  plantHealth: number; // 0..100 (drops under overgrazing, algae smothering, or nutrient starvation!)
  bioMaturity: number; // 0..100 (Nitrogen cycle beneficial bacteria maturity!)
  grazingPressure: number;
  grazingRoom: number; // ratio of grazer demand / available biofilm & plant food ( > 1.0 = overgrazing!)
  imbalance: ImbalanceAlert | null;
  harmony: number; // 0..100
  bioload: number;
  capacity: number;
  tankTier: 1 | 2 | 3;
  avgHappiness: number;
  habitatComplete?: boolean;
  ground?: string;
  birthsTotal: number;
  passingsTotal: number;
  settings: LifecycleSettings;
  counts: Record<CatalogItemId, number>;
  placedItems: PlacedItemRecord[];
  journal: JournalEntry[];
  recentAeration: number;
  recentPolish: number;
  recentFeeding: number; // Supplemental food easing overgrazing pressure!
  recentWaterChange: number;
}

export interface EcosystemEngine {
  state: EcosystemState;
  setMoodLight: (mood: MoodId) => void;
  setAvgHappiness: (avg: number) => void;
  markStarterPlaced: (item: PlacedItemRecord) => void;
  recordPlacedItem: (item: PlacedItemRecord) => void;
  removePlacedItemAt: (index: number, refundAmount: number) => PlacedItemRecord | null;
  updatePlacedItemAt: (index: number, x: number, z: number, rotY: number) => void;
  syncFaunaCounts: (counts: Record<FaunaItemId, number>) => void;
  addJournalEntry: (kind: JournalEntry['kind'], text: string) => void;
  onActiveRipple: () => void;
  onActiveFeed: () => void;
  onActivePolish: () => { vitalityGain: number };
  onActiveWaterChange: () => { vitalityGain: number };
  onCreatureBirth: (species: FaunaItemId, label?: string) => void;
  onCreaturePassed: (species: FaunaItemId, reason: 'age' | 'health', label?: string) => void;
  canAfford: (item: CatalogItem) => boolean;
  isUnlocked: (item: CatalogItem) => boolean;
  getNextUpgradeInfo: () => { tier: 2 | 3; name: string; cost: number; minHarmony: number; bonusText: string } | null;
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
  return Object.fromEntries(CATALOG.map(item=>[item.id,0])) as Record<CatalogItemId,number>;
}

export function createEcosystemEngine(): EcosystemEngine {
  let lightFactor = 1.0;

  const state: EcosystemState = {
    hasStarted: false,
    salinity: 35,
    current: activeHabitat?.flow ?? 1,
    actinic: activeHabitat?.id === 'dusk' || activeHabitat?.id === 'silk',
    dayCount: 1,
    vitality: 20, // Cozy starting reserve once you place your free first spark!
    vitalityRate: 0.25,
    oxygen: 52, // Clean fresh unplanted water
    clarity: 84, // Fresh clear water
    algae: 8, // Barely any biofilm yet — grows once sunlight + first spark are in!
    nutrients: 14, // Low nutrients until biofilm & clean-up crew start cycling
    plantHealth: 90,
    bioMaturity: 18, // Beneficial nitrifying bacteria colonizes wood, stone & sand over time!
    grazingPressure: 0,
    grazingRoom: 0,
    imbalance: null,
    harmony: 48,
    bioload: 0,
    capacity: 10,
    tankTier: 1,
    avgHappiness: 82,
    habitatComplete: false,
    ground: 'Original',
    birthsTotal: 0,
    passingsTotal: 0,
    settings: {
      agingEnabled: true,
      healthDeathEnabled: true,
    },
    counts: createEmptyCounts(),
    placedItems: [],
    journal: [],
    recentAeration: 0.15,
    recentPolish: 0.2,
    recentFeeding: 0.0,
    recentWaterChange: 0.0,
  };

  function totalPlants(): number {
    if(activeHabitat?.sea)return colonyIds.reduce((n,id)=>n+state.counts[id],0);
    return (
      gardenPlants.reduce((n,id)=>n+state.counts[id],0) +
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
    return FAUNA_IDS.reduce((sum, id) => sum + state.counts[id], 0);
  }

  function addJournalEntry(kind: JournalEntry['kind'], text: string) {
    state.journal.unshift({ day: Math.max(1, Math.floor(state.dayCount)), kind, text });
    if (state.journal.length > 32) state.journal.length = 32;
  }

  function recalcCapacityAndBioload() {
    const baseCap = tankSpec(state.tankTier).baseCap;
    const lavaBonus = formationIds.reduce((n,id)=>n+state.counts[id]*formations[id].bonus,0) + state.counts.lavaRock * 3.0 +
      gardenStones.reduce((n,id)=>n+state.counts[id]*GARDEN_STONES[id].bonus,0);
    const woodBonus = state.counts.driftwood * 1.4;
    const plantBonus = totalPlants() * 0.9;
    const maturityBonus = (state.bioMaturity / 100) * 2.5;
    state.capacity = Math.round((baseCap + lavaBonus + woodBonus + plantBonus + maturityBonus) * 10) / 10;

    const load = FAUNA_IDS.reduce((sum, id) => sum + state.counts[id] * faunaLoad(id), 0);
    state.bioload = Math.round(load * 100) / 100;
  }

  function isUnlocked(item: CatalogItem): boolean {
    if (isMarine(item.id) !== !!activeHabitat?.sea) return false;
    if (isOcean(item.id) && (activeHabitat?.liters ?? 0) < oceanStock[item.id][0]) return false;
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
    if (r.minTankTier !== undefined && state.tankTier < r.minTankTier) return false;
    return true;
  }

  function canAfford(item: CatalogItem): boolean {
    if (state.counts[item.id] >= getEffectiveMaxCount(item, state.tankTier)) return false;
    if (!isUnlocked(item)) return false;
    if (item.category === 'fauna') {
      if (state.bioload + faunaLoad(item.id as FaunaItemId) > state.capacity + .0001) return false;
    }
    return state.vitality >= item.cost;
  }

  function getNextUpgradeInfo() {
    if (activeHabitat) return null;
    if (state.tankTier === 1) {
      return {
        tier: 2 as const,
        name: '90L Panoramic Studio',
        cost: 120,
        minHarmony: 76,
        bonusText: 'Nearly 2× wider panoramic tank, twin brass lamps & unlocks Honey Gourami',
      };
    }
    if (state.tankTier === 2) {
      return {
        tier: 3 as const,
        name: '450L Living Wall Gallery',
        cost: 260,
        minHarmony: 84,
        bonusText: 'Colossal full-wall walnut & brass gallery aquarium with 3× species/plant limits!',
      };
    }
    return null;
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
      addJournalEntry('milestone', `Placed first living spark to awaken your Stillwater tank.`);
      recalcCapacityAndBioload();
    },
    recordPlacedItem(item: PlacedItemRecord) {
      state.placedItems.push(item);
      state.counts[item.id] += 1;
      recalcCapacityAndBioload();
    },
    removePlacedItemAt(index: number, refundAmount: number) {
      if (index < 0 || index >= state.placedItems.length) return null;
      const [removed] = state.placedItems.splice(index, 1);
      state.counts[removed.id] = Math.max(0, state.counts[removed.id] - 1);
      state.vitality += refundAmount;
      recalcCapacityAndBioload();
      return removed;
    },
    updatePlacedItemAt(index: number, x: number, z: number, rotY: number) {
      if (index < 0 || index >= state.placedItems.length) return;
      state.placedItems[index].x = x;
      state.placedItems[index].z = z;
      state.placedItems[index].rotY = rotY;
    },
    syncFaunaCounts(counts: Record<FaunaItemId, number>) {
      for (const id of FAUNA_IDS) state.counts[id] = counts[id];
      recalcCapacityAndBioload();
    },
    addJournalEntry,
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
    onActiveWaterChange() {
      state.recentWaterChange = 1.0;
      if(activeHabitat?.sea)state.salinity=35;
      state.clarity = Math.min(100, state.clarity + 12.0);
      state.oxygen = Math.min(100, state.oxygen + 5.0);
      // 25% gentle fresh-water dilution reduces excess algae blooms & high nutrient spikes
      if (state.nutrients > 26) state.nutrients = Math.max(22, state.nutrients * 0.78);
      if (state.algae > 24) state.algae = Math.max(16, state.algae * 0.80);
      const vitalityGain = 1.5;
      state.vitality += vitalityGain;
      return { vitalityGain };
    },
    onCreatureBirth(species: FaunaItemId, label?: string) {
      state.birthsTotal += 1;
      state.counts[species] += 1;
      state.vitality += 6; // Joyful ecological milestone bonus!
      if (label) addJournalEntry('birth', label);
      recalcCapacityAndBioload();
    },
    onCreaturePassed(species: FaunaItemId, reason: 'age' | 'health', label?: string) {
      state.passingsTotal += 1;
      state.counts[species] = Math.max(0, state.counts[species] - 1);
      // Organic decomposition briefly bumps nutrients slightly
      state.nutrients = Math.min(100, state.nutrients + (reason === 'health' ? 8 : 4));
      if (label) addJournalEntry('passing', label);
      recalcCapacityAndBioload();
    },
    isUnlocked,
    canAfford,
    getNextUpgradeInfo,
    canUpgradeTank() {
      const next = getNextUpgradeInfo();
      if (!next || !state.hasStarted) return false;
      return state.vitality >= next.cost && state.harmony >= next.minHarmony;
    },
    upgradeTank() {
      const next = getNextUpgradeInfo();
      if (!next || !this.canUpgradeTank()) return false;
      state.vitality -= next.cost;
      state.tankTier = next.tier;
      addJournalEntry('upgrade', `Expanded into the ${next.name}!`);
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
      state.recentWaterChange = Math.max(0, state.recentWaterChange - clampedDt * 0.024);

      // Beneficial Nitrogen-Cycle Bacteria Maturity grows steadily on porous surfaces & plants!
      if (state.hasStarted) {
        const surfaceSeedRate =
          0.16 +
          state.counts.lavaRock * 0.28 +
          state.counts.driftwood * 0.16 +
          state.counts.almondLeaf * 0.10 +
          totalPlants() * 0.06 +
          (state.tankTier >= 2 ? 0.14 : 0);
        state.bioMaturity = Math.min(100, state.bioMaturity + surfaceSeedRate * clampedDt);
      }

      // The closed reef circulates water through a surface skimmer. Only
      // open aquariums evaporate. Refresh combines a top-up and water change.
      const sea=activeHabitat?.sea;
      let filtration=0, symbiosis=0;
      if(sea){
        if(state.hasStarted)state.salinity=Math.min(38,state.salinity+clampedDt*.0038);
        for(const id of formationIds)filtration+=state.counts[id]*formations[id].bonus;
        for(const id of colonyIds)symbiosis+=state.counts[id]*colonies[id].power*flowScore(id,state.current)/100;
      }
      const rawPlantPower = symbiosis +
        gardenPlants.reduce((n,id)=>n+state.counts[id]*GARDEN_PLANTS[id].power,0) +
        state.counts.vallisneria * 1.8 +
        state.counts.javaFern * 1.6 +
        state.counts.anubias * 1.5 +
        state.counts.mossCushion * 1.4 +
        state.counts.ludwigia * 2.2 +
        state.counts.frogbit * 1.6;

      // Healthy plants produce full O2 & filtration; overgrazed/stunted plants produce much less!
      const plantVitalityMult = 0.35 + (state.plantHealth / 100) * 0.65;
      const plantPower = rawPlantPower * plantVitalityMult;

      const grazerPower = state.counts.cleaner*.64+state.counts.lemon*1.04 +
        state.counts.shrimp * grazerDemand('shrimp') +
        state.counts.blueShrimp * grazerDemand('blueShrimp') +
        state.counts.snail * grazerDemand('snail');

      const bioFilterPower = filtration*.7 +
        1.2 +
        state.counts.lavaRock * 2.8 +
        state.counts.driftwood * 1.6 +
        state.counts.almondLeaf * 0.9 +
        state.counts.riverStone * 0.4 +
        gardenStones.reduce((n,id)=>n+state.counts[id]*GARDEN_STONES[id].bonus*.65,0);

      // Grazing Carrying Capacity: biofilm surfaces + plants + botanical leaves + supplemental feeding!
      const grazingSupply =
        1.2 +
        state.counts.driftwood * 2.4 +
        state.counts.mossCushion * 2.2 +
        state.counts.almondLeaf * 2.0 +
        rawPlantPower * 0.72 +
        (state.counts.riverStone + state.counts.hairgrass + state.counts.basalt + state.counts.stoneLamp) * 0.6 +
        state.counts.quartzPebbles * 0.6 +
        state.recentFeeding * 4.5 +
        Math.max(0, state.algae - 12) * 0.14;

      state.grazingRoom = Math.max(0, grazingSupply * .8 - grazerPower);
      state.grazingPressure = grazerPower > 0 ? grazerPower / Math.max(1.0, grazingSupply) : 0;

      // 1. Biofilm & Micro-Algae: light + surfaces + nutrients vs. heavy grazer demand (can crash to 0%!)
      // Scale concentrations by available water and glass area in the planted
      // habitats. The original progression keeps its established balance.
      const dilution = activeHabitat ? Math.sqrt(activeHabitat.liters / 28) : 1;
      const surfaceSeed = state.hasStarted
        ? 9 + (state.counts.driftwood * 6 + state.counts.mossCushion * 4 + totalPlaced() * 1.5) / dilution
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
      const totalPlantDamage = (sea?Math.max(0,state.salinity-36.5)*.28:0) + overgrazingRate + smotherRate + nutrientStarve;

      if (totalPlantDamage > 0.05 && totalPlants() > 0) {
        state.plantHealth = Math.max(15, state.plantHealth - totalPlantDamage * clampedDt);
      } else {
        const targetPH = Math.min(100, 74 + lightFactor * 14 + Math.min(12, state.nutrients * 0.35));
        state.plantHealth += (targetPH - state.plantHealth) * clampedDt * 0.25;
      }

      // 3. Oxygen: surface gas exchange + healthy plant photosynthesis + Tier 2/3 diffuser + ripples vs fauna respiration
      const tierO2Bonus = state.tankTier === 3 ? 11 : state.tankTier === 2 ? 6.5 : 0;
      const effectiveLight = state.tankTier >= 2 ? Math.max(lightFactor, 0.88) : lightFactor;
      const exchange = sea ? 17+state.current*6 : activeHabitat ? (activeHabitat.flow - 1) * 6 : 0;
      // Public exhibits have larger circulation loops than the home gallery.
      const respiration = state.bioload * 2.7 * (activeHabitat?.ocean ? 65 / activeHabitat.baseCap : 1);
      const targetO2 = Math.min(
        100,
        Math.max(
          20,
          50 + exchange + tierO2Bonus + plantPower * 5.2 * effectiveLight + state.recentAeration * 22 - respiration
        )
      );
      state.oxygen += (targetO2 - state.oxygen) * clampedDt * 0.35;

      // 4. Nutrients: biofilm turnover + fauna waste vs plant absorption
      const organicBase = state.hasStarted ? 16 + (state.counts.driftwood * 5 + state.counts.almondLeaf * 4) / dilution : 10;
      const targetNutrients = Math.min(
        95,
        Math.max(10, organicBase + (state.bioload * (sea?4.65:6.0) - plantPower * 1.7 - state.counts.frogbit * 3.5) / dilution)
      );
      state.nutrients += (targetNutrients - state.nutrients) * clampedDt * 0.24;

      // 5. Water Clarity: Bio-filtration + bacteria maturity + Pygmy Corydoras sand sifting + lily pipe + polish vs algae/overload
      const overloadPenalty = Math.max(0, state.bioload - state.capacity) * 9.5;
      const algaePenalty = Math.max(0, state.algae - 44) * 0.78;
      const coryBonus = (state.counts.corydoras + state.counts.panda) * 1.65;
      const tierClarityBonus = state.tankTier === 3 ? 9 : state.tankTier === 2 ? 4 : 0;
      const maturityClarity = (state.bioMaturity / 100) * 6.5;
      const targetClarity = Math.min(
        100,
        Math.max(
          20,
          64 +
            bioFilterPower * 4.0 +
            maturityClarity +
            coryBonus +
            tierClarityBonus +
            state.counts.frogbit * 4.5 +
            state.recentPolish * 14 +
            state.recentWaterChange * 10 -
            overloadPenalty -
            algaePenalty
        )
      );
      state.clarity += (targetClarity - state.clarity) * clampedDt * 0.32;

      // 6. Active Imbalance Diagnosis (surfaces clear cause-and-effect to the player!)
      if (!state.hasStarted) {
        state.imbalance = null;
      } else if (sea && state.salinity>36.5){
        state.imbalance={kind:'salinity',title:'Evaporation · concentrated salt',advice:'Tap Refresh to top up and bring the reef back to 35 ppt.'};
      } else if (state.grazingPressure > 1.05 || (state.algae < 12 && grazerPower >= 3.0)) {
        state.imbalance = {
          kind: 'overgrazing',
          title: 'Overgrazing — Biofilm Depleted',
          advice: sea?'Feed the cleaning crew or extend the living reef.':
            'Too many shrimp/snails for available biofilm! Hungry grazers are nibbling plant shoots. Drop Feed, or add Java Moss, Driftwood & Almond Leaves.',
        };
      } else if (state.bioload > state.capacity + 0.5) {
        state.imbalance = {
          kind: 'crowded',
          title: 'Bioload Overloaded',
          advice: sea?'Add Coralline Rock to increase reef filtration.':'Too much animal waste for current filtration! Add Porous Lava Rock or more plants to improve filtration.',
        };
      } else if (state.algae >= 52) {
        state.imbalance = {
          kind: 'algaeBloom',
          title: 'Algae Bloom',
          advice: sea?'Polish the glass, refresh the reef or add Sunburst Zoanthids.':'Light & nutrients are outpacing grazers, clouding the water. Polish glass, add Snails/Shrimp, or plant Amazon Frogbit.',
        };
      } else if (state.oxygen < 48 && totalFauna() > 0) {
        state.imbalance = {
          kind: 'lowOxygen',
          title: 'Low Dissolved Oxygen',
          advice: sea?'Ripple the surface or increase reef flow in Style & Rules.':'Fish & shrimp are running short on O₂! Ripple the water surface or plant Vallisneria / Red Ludwigia.',
        };
      } else if (totalPlants() >= 3 && state.nutrients < 16) {
        state.imbalance = {
          kind: 'lowNutrients',
          title: sea?'Low Reef Nutrients':'Low Plant Nutrients',
          advice: sea?'Feed the reef or add a few more fish.':'Your lush plants have used up dissolved nutrients. Feed the tank or welcome a few more animals.',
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
      const faunaOutput = FAUNA_IDS.reduce((sum, id) => sum + state.counts[id] * faunaVitality(id), 0);
      const plantOutput = totalPlants() * 0.18 * plantVitalityMult + state.counts.driftwood * 0.14 + state.counts.lavaRock * 0.12;
      const harmonyMult = 0.45 + (state.harmony / 100) * 1.15;
      state.vitalityRate = (0.3 + faunaOutput + plantOutput) * harmonyMult;
      state.vitality += state.vitalityRate * clampedDt;
    },
    toSaveData() {
      return {
        hasStarted: state.hasStarted,
        ...(activeHabitat?.sea ? {salinity:state.salinity,current:state.current,actinic:state.actinic}:{}),
        dayCount: state.dayCount,
        vitality: state.vitality,
        oxygen: state.oxygen,
        clarity: state.clarity,
        algae: state.algae,
        nutrients: state.nutrients,
        plantHealth: state.plantHealth,
        bioMaturity: state.bioMaturity,
        harmony: state.harmony,
        tankTier: state.tankTier,
        habitatComplete: state.habitatComplete,
        ground: state.ground,
        birthsTotal: state.birthsTotal,
        passingsTotal: state.passingsTotal,
        settings: { ...state.settings },
        placedItems: state.placedItems.map((p) => ({ ...p })),
        journal: state.journal.slice(0, 32),
      };
    },
    loadSaveData(data: Partial<EcosystemState>) {
      if(activeHabitat?.sea){
        if(Number.isFinite(data.salinity))state.salinity=Math.max(35,Math.min(38,data.salinity!));
        if([.85,1.25,1.85].includes(data.current!))state.current=data.current!;
        if(typeof data.actinic==='boolean')state.actinic=data.actinic;
      }
      if (data.hasStarted !== undefined) state.hasStarted = data.hasStarted;
      if (data.dayCount !== undefined) state.dayCount = data.dayCount;
      if (data.vitality !== undefined) state.vitality = data.vitality;
      if (data.oxygen !== undefined) state.oxygen = data.oxygen;
      if (data.clarity !== undefined) state.clarity = data.clarity;
      if (data.algae !== undefined) state.algae = data.algae;
      if (data.nutrients !== undefined) state.nutrients = data.nutrients;
      if (data.plantHealth !== undefined) state.plantHealth = data.plantHealth;
      if (data.bioMaturity !== undefined) state.bioMaturity = data.bioMaturity;
      if (data.harmony !== undefined) state.harmony = data.harmony;
      if (data.tankTier === 1 || data.tankTier === 2 || data.tankTier === 3) state.tankTier = data.tankTier;
      state.habitatComplete = !!data.habitatComplete;
      state.ground = data.ground ?? 'Original';
      if (data.birthsTotal !== undefined) state.birthsTotal = data.birthsTotal;
      if (data.passingsTotal !== undefined) state.passingsTotal = data.passingsTotal;
      if (Array.isArray(data.journal)) state.journal = data.journal.slice(0, 32);
      if (data.settings) {
        state.settings.agingEnabled = data.settings.agingEnabled ?? true;
        state.settings.healthDeathEnabled = data.settings.healthDeathEnabled ?? true;
      }
      recalcCapacityAndBioload();
    },
  };
}

export type { PlantItemId, DecorItemId, FaunaItemId, PlaceableItemId };
