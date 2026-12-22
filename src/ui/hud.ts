import { isCritter, isOcean, oceanStock } from '../game/critters';
import { isMarine, isColony, isReefFish } from '../game/reef';
import { FIELD_GUIDE } from '../game/fieldGuide';
import { gardenPlants } from '../game/garden';
import { activeHabitat } from '../game/habitats';
import { tankSpec } from '../scene/constants';
import { faunaLoad, getCatalogItem as itemInfo, FaunaItemId } from '../game/catalog';
import { GARDEN_FISH } from '../game/fieldGuide';
import { sketchAction } from './sketchbook';
import { illustrate } from './illustrations';
import { CATALOG, CatalogCategory, CatalogItem, PlaceableItemId, STARTER_CHOICES, getEffectiveMaxCount } from '../game/catalog';
import { EcosystemEngine } from '../game/ecosystem';
import { PlantSnapshot } from '../game/plants';
import { CatActivity } from '../scene/cat';
import { MoodId } from '../scene/constants';
import { CreatureSnapshot } from '../scene/creatures';
import { WindowSceneId } from '../scene/environment';

export interface HudCallbacks {
  onChooseStarter: (id: PlaceableItemId) => void;
  onFeed: () => void;
  onRipple: () => void;
  onPolish: () => void;
  onWaterChange: () => void;
  onSelectCatalogItem: (item: CatalogItem) => void;
  onRotatePlacement: (deltaRad: number) => void;
  onConfirmPlacement: () => void;
  onCancelPlacement: () => void;
  onUpgradeVessel: () => void;
  onToggleSound: () => boolean;
  onCycleCamera: () => string;
  onReefChange: (flow?:number)=>void;
  onMoodChange: (mood: MoodId) => void;
  onWindowSceneChange: (scene: WindowSceneId) => void;
  onSelectCatPose: (pose: CatActivity) => void;
  onToggleCatAuto: (enabled: boolean) => void;
  onToggleAging: (enabled: boolean) => void;
  onToggleHealthDeath: (enabled: boolean) => void;
  onNewTank: () => void;
  onInkStrength: (val: number) => void;
  onInkWobble: (val: number) => void;
  onPaperGrain: (val: number) => void;
  onSunStrength: (val: number) => void;
  onToggleFollow: () => boolean;
  onRenameCreature: (newName: string) => void;
  onSpotFeedCreature: () => void;
  onMovePlacedItem: (placedIndex: number) => void;
  onRemovePlacedItem: (placedIndex: number) => void;
  onCloseCreatureCard: () => void;
}

export interface HudController {
  refreshEcosystem: (eco: EcosystemEngine) => void;
  renderCreatureCard: (snap: CreatureSnapshot | null, isFollowing: boolean) => void;
  renderPlantCard: (snap: PlantSnapshot | null, placedIndex?: number | null, refundCost?: number) => void;
  renderDecorCard: (item: CatalogItem | null, placedIndex?: number | null, refundCost?: number) => void;
  setStarterVisible: (visible: boolean) => void;
  setPlacementMode: (active: boolean, itemName?: string) => void;
  setSoundEnabled: (enabled: boolean) => void;
  closeGrowDrawer: () => void;
  showToast: (msg: string) => void;
  setCameraLabel: (label: string) => void;
}

export function createHud(eco: EcosystemEngine, cb: HudCallbacks): HudController {
  let activeCategory: CatalogCategory = 'plants';
  let toastTimer: number | null = null;

  const ecoPill = document.getElementById('btn-eco-pill')!;
  const ecoPopover = document.getElementById('eco-popover')!;
  const journalBtn = document.getElementById('btn-journal')!;
  const journalPanel = document.getElementById('journal-panel')!;
  const soundBtn = document.getElementById('btn-sound')!;
  const soundLabel = document.getElementById('sound-label')!;
  const styleBtn = document.getElementById('btn-toggle-style')!;
  const stylePanel = document.getElementById('style-panel')!;
  const growBtn = document.getElementById('btn-grow')!;
  const growDrawer = document.getElementById('grow-drawer')!;
  const growList = document.getElementById('grow-list')!;
  const actionDock = document.getElementById('action-dock')!;
  const starterCard = document.getElementById('starter-card')!;
  const starterOptions = document.getElementById('starter-options')!;
  const placementBar = document.getElementById('placement-bar')!;
  const placementName = document.getElementById('placement-name')!;
  const creatureCard = document.getElementById('creature-card')!;
  const followBtn = document.getElementById('btn-follow-creature')!;
  const ccActions = document.getElementById('cc-actions')!;
  const ccBars = document.getElementById('cc-bars')!;
  const spotFeedBtn = document.getElementById('btn-spot-feed')!;
  const renameBtn = document.getElementById('btn-rename-creature')!;
  const movePlacedBtn = document.getElementById('btn-move-placed')!;
  const removePlacedBtn = document.getElementById('btn-remove-placed')!;
  const toastEl = document.getElementById('toast-whisper')!;
  const camLabel = document.getElementById('cam-label')!;
  const toggleAging = document.getElementById('toggle-aging') as HTMLInputElement;
  const toggleHealthDeath = document.getElementById('toggle-health-death') as HTMLInputElement;

  let activePlacedCardIndex: number | null = null;
  let activeCreatureName = '';

  const fieldArt = document.getElementById('field-art')!;
  function showSpecimen(id:CatalogItem['id']) {
    if(fieldArt.dataset.specimen!==id)creatureCard.scrollTop=0;
    sketchAction(id);
    illustrate(fieldArt,id);
  }
  illustrate(document.getElementById('brand-art')!, 'rasbora');
  // Populate the starter choice cards.
  starterOptions.innerHTML = '';
  for (const ch of STARTER_CHOICES) {
    const btn = document.createElement('button');
    btn.className = 'starter-option';
    btn.title = ch.latin + ' · ' + ch.blurb;
    btn.innerHTML = `
      <span class="specimen"></span>
      <span class="starter-copy">
        <span class="starter-opt-head">${ch.title}</span>
        <span class="starter-badge">${ch.badge}</span>
      </span>
      <span aria-hidden="true" class="pick-arrow">›</span>
    `;
    illustrate(btn.querySelector('span')!, ch.id);
    btn.addEventListener('click', () => cb.onChooseStarter(ch.id));
    starterOptions.append(btn);
  }

  // Placement controls
  document.getElementById('btn-rot-left')?.addEventListener('click', () => cb.onRotatePlacement(-Math.PI / 6));
  document.getElementById('btn-rot-right')?.addEventListener('click', () => cb.onRotatePlacement(Math.PI / 6));
  document.getElementById('btn-place-confirm')?.addEventListener('click', () => cb.onConfirmPlacement());
  document.getElementById('btn-place-cancel')?.addEventListener('click', () => cb.onCancelPlacement());

  // Popover toggles
  ecoPill.addEventListener('click', () => {
    ecoPopover.classList.toggle('hidden');
  });

  journalBtn.addEventListener('click', () => {
    const hidden = journalPanel.classList.toggle('hidden');
    if (!hidden) {
      stylePanel.classList.add('hidden');
      styleBtn.setAttribute('aria-expanded', 'false');
      renderJournal(eco);
    }
  });

  soundBtn.addEventListener('click', () => {
    const on = cb.onToggleSound();
    soundLabel.textContent = on ? 'Sound' : 'Muted';
    soundBtn.classList.toggle('muted', !on);
  });

  styleBtn.addEventListener('click', () => {
    const hidden = stylePanel.classList.toggle('hidden');
    styleBtn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
    if (!hidden) journalPanel.classList.add('hidden');
  });

  growBtn.addEventListener('click', () => {
    const hidden = growDrawer.classList.toggle('hidden');
    growBtn.classList.toggle('active', !hidden);
    if (!hidden) renderGrowList();
  });

  function closeGrowDrawer() {
    growDrawer.classList.add('hidden');
    growBtn.classList.remove('active');
  }

  document.getElementById('btn-close-grow')?.addEventListener('click', closeGrowDrawer);

  // Lifecycle rule toggles
  toggleAging.checked = eco.state.settings.agingEnabled;
  toggleHealthDeath.checked = eco.state.settings.healthDeathEnabled;
  toggleAging.addEventListener('change', () => cb.onToggleAging(toggleAging.checked));
  toggleHealthDeath.addEventListener('change', () => cb.onToggleHealthDeath(toggleHealthDeath.checked));

  document.getElementById('btn-new-tank')?.addEventListener('click', () => {
    if (window.confirm(activeHabitat ? 'Restore ' + activeHabitat.name + ' to its original layout? Only this habitat will be reset.' : 'Start a fresh empty Stillwater tank? Your current tank will be cleared.')) {
      cb.onNewTank();
    }
  });

  // Grow category tabs
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.grow-tab'));
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const cat = tab.dataset.cat as CatalogCategory | undefined;
      if (!cat) return;
      activeCategory = cat;
      growList.scrollTop = 0;
      tabs.forEach((t) => t.classList.toggle('active', t === tab));
      renderGrowList();
    });
  });

  // Core tending dock buttons
  document.getElementById('btn-feed')?.addEventListener('click', () => cb.onFeed());
  document.getElementById('btn-ripple')?.addEventListener('click', () => cb.onRipple());
  document.getElementById('btn-polish')?.addEventListener('click', () => cb.onPolish());
  document.getElementById('btn-water-change')?.addEventListener('click', () => cb.onWaterChange());

  document.getElementById('btn-cycle-cam')?.addEventListener('click', () => {
    const label = cb.onCycleCamera();
    camLabel.textContent = label;
  });

  document.getElementById('btn-upgrade-vessel')?.addEventListener('click', () => cb.onUpgradeVessel());

  // Creature / Aquascape Field Card buttons
  document.getElementById('btn-close-card')?.addEventListener('click', () => cb.onCloseCreatureCard());
  followBtn.addEventListener('click', () => {
    const following = cb.onToggleFollow();
    followBtn.classList.toggle('active', following);
    followBtn.textContent = following ? 'Following' : 'Follow';
  });
  spotFeedBtn.addEventListener('click', () => cb.onSpotFeedCreature());
  renameBtn.addEventListener('click', () => {
    const next = window.prompt('Rename this creature:', activeCreatureName);
    if (next && next.trim()) {
      cb.onRenameCreature(next.trim());
    }
  });
  movePlacedBtn.addEventListener('click', () => {
    if (activePlacedCardIndex !== null) {
      cb.onMovePlacedItem(activePlacedCardIndex);
    }
  });
  removePlacedBtn.addEventListener('click', () => {
    if (activePlacedCardIndex !== null) {
      cb.onRemovePlacedItem(activePlacedCardIndex);
    }
  });

  const blueButton=document.getElementById('reef-blue')!;
  const flows=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-flow]'));
  blueButton.addEventListener('click',()=>cb.onReefChange());
  for(const b of flows)b.addEventListener('click',()=>cb.onReefChange(Number(b.dataset.flow)));

  // Lighting moods
  const moodBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.mood-btn[data-mood]'));
  moodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mood = btn.dataset.mood as MoodId | undefined;
      if (!mood) return;
      moodBtns.forEach((b) => b.classList.toggle('active', b === btn));
      document.body.classList.toggle('mood-lamp', mood === 'lamp');
      cb.onMoodChange(mood);
    });
  });

  // Switchable cozy outdoor window scenes
  const winBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.window-btn[data-window]'));
  winBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const ws = btn.dataset.window as WindowSceneId | undefined;
      if (!ws) return;
      winBtns.forEach((b) => b.classList.toggle('active', b === btn));
      cb.onWindowSceneChange(ws);
    });
  });

  // Potato pose selector (smooth transitions + manual/auto test toggle)
  const catPoseBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.cat-pose-btn[data-pose]'));
  const catAutoToggle = document.getElementById('toggle-cat-auto') as HTMLInputElement | null;
  catPoseBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pose = btn.dataset.pose as CatActivity | undefined;
      if (!pose) return;
      catPoseBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (catAutoToggle) catAutoToggle.checked = false;
      cb.onSelectCatPose(pose);
    });
  });
  catAutoToggle?.addEventListener('change', () => {
    cb.onToggleCatAuto(catAutoToggle.checked);
  });

  // Look-Dev sliders
  const bindSlider = (id: string, outId: string, fn: (v: number) => void) => {
    const input = document.getElementById(id) as HTMLInputElement | null;
    const out = document.getElementById(outId) as HTMLOutputElement | null;
    if (!input) return;
    const sync = () => {
      const val = parseFloat(input.value);
      if (out) out.textContent = `${Math.round(val * 100)}%`;
      fn(val);
    };
    input.addEventListener('input', sync);
    sync();
  };
  bindSlider('slider-ink', 'val-ink', cb.onInkStrength);
  bindSlider('slider-wobble', 'val-wobble', cb.onInkWobble);
  bindSlider('slider-grain', 'val-grain', cb.onPaperGrain);
  bindSlider('slider-sun', 'val-sun', cb.onSunStrength);

  const filters = document.getElementById('fauna-filters')!;
  const goal = document.getElementById('grow-goal')!;
  let filter = 'all';
  let lastRows = '';
  const buttons = Array.from(filters.querySelectorAll('button'));
  for (const button of buttons) button.addEventListener('click', () => {
    filter = button.dataset.filter!;
    buttons.forEach(b => b.setAttribute('aria-pressed',String(b === button)));
    growList.scrollTop = 0;
    renderGrowList();
  });

  function renderGrowList() {
    const s = eco.state;
    goal.hidden = !activeHabitat;
    if (activeHabitat) {
      const [id, target] = activeHabitat.goal;
      goal.textContent = s.habitatComplete ? '★ ' + activeHabitat.name + ' goal complete' :
        '☆ ' + itemInfo(id)!.name + ' ' + s.counts[id] + '/' + target + ' · 80% Harmony · ✦ 100';
    }
    if (!activeHabitat?.sea && filter === 'critters') {
      filter='all';
      buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.filter === filter)));
    }
    filters.hidden = activeCategory !== 'fauna';
    const items = CATALOG.filter(it => {
      if (isMarine(it.id)!==!!activeHabitat?.sea)return false;
      if (isOcean(it.id) && (activeHabitat?.liters??0)<oceanStock[it.id][0])return false;
      if (it.category !== activeCategory) return false;
      if (it.category !== 'fauna') return true;
      if (filter === 'available') return eco.canAfford(it);
      if (filter === 'critters') return isCritter(it.id);
      if (filter === 'new') return activeHabitat?.sea ? isReefFish(it.id) && FIELD_GUIDE[it.id].company>2 : GARDEN_FISH.some(id => id === it.id);
      if (filter === 'residents') return s.counts[it.id] > 0;
      return true;
    });
    // Leave the actual buttons in place between purchases. Rebuilding on every
    // HUD tick would interrupt keyboard focus, taps and scrolling on phones.
    const key = [activeCategory,filter,s.tankTier,s.capacity,s.bioload,
      ...items.map(it => [it.id,s.counts[it.id],eco.isUnlocked(it),eco.canAfford(it)].join('/'))].join('|');
    if (lastRows === key) return;
    lastRows = key;
    const scroll = growList.scrollTop;
    growList.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'grow-empty';
      empty.textContent = filter === 'residents' ? 'Your first resident is waiting in All.' :
        'No adoptions available yet. Check All for care requirements.';
      growList.append(empty);
    }

    for (const item of items) {
      const count = eco.state.counts[item.id];
      const maxForTier = getEffectiveMaxCount(item, eco.state.tankTier);
      const maxed = count >= maxForTier;
      const unlocked = eco.isUnlocked(item);
      const affordable = eco.canAfford(item);

      const row = document.createElement('div');
      row.className = `grow-row${unlocked ? '' : ' locked'}`;

      const left = document.createElement('div');
      left.className = 'grow-left';

      const swatch = document.createElement('span');
      illustrate(swatch, item.id);

      const meta = document.createElement('div');
      meta.className = 'grow-meta';

      const nameEl = document.createElement('div');
      nameEl.className = 'grow-name';
      nameEl.innerHTML = `<span>${item.name}</span><span class="grow-count">${count}/${maxForTier}</span>`;

      const subEl = document.createElement('div');
      subEl.className = 'grow-sub';
      subEl.textContent = unlocked ? item.effectText : `Unlock: ${item.unlockHint ?? 'Thrive further'}`;

      meta.append(nameEl, subEl);
      left.append(swatch, meta);

      const btn = document.createElement('button');
      btn.className = `mini-btn${affordable ? ' buy' : ''}`;
      if (maxed) {
        btn.textContent = 'Full';
        btn.disabled = true;
      } else if (!unlocked) {
        btn.textContent = 'Locked';
        btn.disabled = true;
      } else if (item.category === 'fauna' && eco.state.bioload + faunaLoad(item.id as FaunaItemId) > eco.state.capacity + .0001) {
        btn.textContent = 'At capacity';
        btn.disabled = true;
      } else {
        btn.textContent = item.category === 'fauna' ? `✦ ${item.cost}` : `Place · ✦ ${item.cost}`;
        btn.disabled = !affordable;
        btn.addEventListener('click', () => {
          cb.onSelectCatalogItem(item);
          renderGrowList();
        });
      }

      row.append(left, btn);
      growList.append(row);
    }
    growList.scrollTop = scroll;
  }

  function showToast(msg: string) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 3400);
  }

  function renderJournal(engine: EcosystemEngine) {
    const faunaItems = CATALOG.filter((it) => it.category === 'fauna' && isMarine(it.id)===!!activeHabitat?.sea);
    faunaItems.sort((a,b)=>Number(engine.state.counts[b.id]>0)-Number(engine.state.counts[a.id]>0));
    const grid = document.getElementById('journal-species-grid');
    const countBadge = document.getElementById('journal-species-count');
    const entriesEl = document.getElementById('journal-entries');
    if (!grid || !countBadge || !entriesEl) return;

    let discovered = 0;
    grid.innerHTML = '';
    for (const f of faunaItems) {
      const cnt = engine.state.counts[f.id] || 0;
      const unlocked = engine.isUnlocked(f);
      if (cnt > 0) discovered += 1;
      const chip = document.createElement('div');
      chip.className = `species-chip${cnt > 0 ? '' : ' undiscovered'}`;
      chip.title = cnt > 0 ? `${f.name} · ${f.effectText}` : f.unlockHint ?? 'Explore & grow to unlock';
      chip.innerHTML = `
        <span class="specimen"></span>
        <span>${cnt > 0 || unlocked ? f.name : '???'}</span>
        <span class="sp-count">${cnt > 0 ? `×${cnt}` : unlocked ? 'Ready' : 'Locked'}</span>
      `;
      illustrate(chip.querySelector('span')!, f.id);
      grid.append(chip);
    }
    countBadge.textContent = `${discovered} / ${faunaItems.length} Species`;

    entriesEl.innerHTML = '';
    if (engine.state.journal.length === 0) {
      entriesEl.innerHTML = `<div class="journal-empty">Place your first living spark to begin recording your Stillwater chronicle.</div>`;
      return;
    }
    for (const entry of engine.state.journal.slice(0, 18)) {
      const row = document.createElement('div');
      row.className = 'journal-entry';
      const day=document.createElement('span');
      day.className='journal-day';
      day.textContent='D'+entry.day;
      const message=document.createElement('span');
      message.textContent=entry.text;
      row.append(day,message);
      entriesEl.append(row);
    }
  }

  let lastGrowRefresh = 0;
  let lastJournalRefresh = 0;
  let menuHabitat:string|undefined;
  const waterButton=document.getElementById('btn-water-change')!;
  const freshHint=waterButton.title;

  return {
    showToast,
    closeGrowDrawer,
    setCameraLabel(label: string) {
      camLabel.textContent = label;
    },
    setSoundEnabled(enabled: boolean) {
      soundLabel.textContent = enabled ? 'Sound' : 'Muted';
      soundBtn.classList.toggle('muted', !enabled);
    },
    setStarterVisible(visible: boolean) {
      starterCard.classList.toggle('hidden', !visible);
      actionDock.classList.toggle('hidden', visible);
    },
    setPlacementMode(active: boolean, itemName?: string) {
      placementBar.classList.toggle('hidden', !active);
      actionDock.classList.toggle('hidden', active || !eco.state.hasStarted);
      if (active) {
        starterCard.classList.add('hidden');
        closeGrowDrawer();
        placementName.textContent = `Placing ${itemName ?? 'Item'}`;
      }
    },
    refreshEcosystem(engine: EcosystemEngine) {
      const s = engine.state;
      if(menuHabitat!==activeHabitat?.id){
        menuHabitat=activeHabitat?.id;
        filter='all';
        buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));
        activeCategory='plants';
        tabs.forEach(t=>t.classList.toggle('active',t.dataset.cat==='plants'));
        growList.scrollTop=0;
        waterButton.title=activeHabitat?.sea?'Top up evaporated water and refresh the reef':freshHint;
        document.getElementById('btn-grow')!.title=activeHabitat?.sea?'Place living reef and rockwork or adopt marine life':'Place plants, ornaments, and adopt fauna';
      }
      if(activeHabitat?.sea){
        const salt=s.salinity.toFixed(1)+' ppt';
        document.getElementById('salt-value')!.textContent=salt;
        document.getElementById('salt-care')!.textContent=s.salinity>36.5?'Concentrated salt · Tap Refresh now.':'Evaporation raises salinity. Refresh tops up to 35 ppt.';
        document.getElementById('reef-reading')!.textContent=salt+(s.salinity>36.5?' · Tap Refresh':' · Salinity stable');
        blueButton.setAttribute('aria-pressed',String(s.actinic));
        for(const b of flows)b.setAttribute('aria-pressed',String(Number(b.dataset.flow)===s.current));
      }
      (document.getElementById('hud-vitality')!).textContent = `${Math.floor(s.vitality)}`;
      (document.getElementById('hud-rate')!).textContent = `+${s.vitalityRate.toFixed(1)}/s`;
      (document.getElementById('hud-harmony')!).textContent = `${Math.round(s.harmony)}%`;
      (document.getElementById('hud-day')!).textContent = `Day ${Math.floor(s.dayCount)}`;
      (document.getElementById('eco-bioload')!).textContent = `${s.bioload.toFixed(1)} / ${s.capacity.toFixed(1)} cap`;
      const tierLabel = tankSpec(s.tankTier).shortName;
      (document.getElementById('eco-generations')!).textContent = `${tierLabel} · ${s.birthsTotal} born · ${s.passingsTotal} passed`;

      toggleAging.checked = s.settings.agingEnabled;
      toggleHealthDeath.checked = s.settings.healthDeathEnabled;

      const setBar = (
        barId: string,
        valId: string,
        tagId: string,
        v: number,
        status: { text: string; cls: '' | 'warn' | 'alert' }
      ) => {
        const rounded = Math.round(v);
        const b = document.getElementById(barId);
        const o = document.getElementById(valId);
        const t = document.getElementById(tagId);
        if (b) b.style.width = `${Math.min(100, Math.max(0, rounded))}%`;
        if (o) o.textContent = `${rounded}%`;
        if (t) {
          t.textContent = status.text;
          t.className = `status-tag${status.cls ? ' ' + status.cls : ''}`;
        }
      };

      setBar(
        'bar-o2',
        'val-o2',
        'tag-o2',
        s.oxygen,
        s.oxygen >= 68
          ? { text: 'Optimal', cls: '' }
          : s.oxygen >= 50
            ? { text: 'Fair', cls: 'warn' }
            : { text: 'Low', cls: 'alert' }
      );
      setBar(
        'bar-clarity',
        'val-clarity',
        'tag-clarity',
        s.clarity,
        s.clarity >= 74
          ? { text: 'Crystal', cls: '' }
          : s.clarity >= 52
            ? { text: 'Hazy', cls: 'warn' }
            : { text: 'Cloudy', cls: 'alert' }
      );
      setBar(
        'bar-algae',
        'val-algae',
        'tag-algae',
        s.algae,
        s.algae >= 15 && s.algae <= 43
          ? { text: 'Sweet Spot', cls: '' }
          : s.algae < 15
            ? { text: 'Sparse', cls: 'warn' }
            : { text: 'Bloom', cls: 'alert' }
      );
      setBar(
        'bar-nutrients',
        'val-nutrients',
        'tag-nutrients',
        s.nutrients,
        s.nutrients >= 25 && s.nutrients <= 67
          ? { text: 'Balanced', cls: '' }
          : s.nutrients < 25
            ? { text: 'Low', cls: 'warn' }
            : { text: 'Rich', cls: 'warn' }
      );
      setBar(
        'bar-plant-health',
        'val-plant-health',
        'tag-plant-health',
        s.plantHealth,
        s.plantHealth >= 72
          ? { text: activeHabitat?.sea?'Thriving':'Lush', cls: '' }
          : s.plantHealth >= 48
            ? { text: 'Stressed', cls: 'warn' }
            : { text: activeHabitat?.sea?'Fading':'Overgrazed', cls: 'alert' }
      );
      setBar(
        'bar-maturity',
        'val-maturity',
        'tag-maturity',
        s.bioMaturity,
        s.bioMaturity >= 65
          ? { text: 'Mature', cls: '' }
          : s.bioMaturity >= 35
            ? { text: 'Developing', cls: 'warn' }
            : { text: 'Cycling', cls: 'warn' }
      );

      // Active ecological imbalance warning banner & top-pill alert indicator
      const imbalanceEl = document.getElementById('eco-imbalance')!;
      const alertDot = document.getElementById('hud-alert-dot')!;
      if (s.imbalance) {
        imbalanceEl.classList.remove('hidden');
        imbalanceEl.innerHTML = `<strong>⚠ ${s.imbalance.title}</strong><span>${s.imbalance.advice}</span>`;
        alertDot.classList.remove('hidden');
        alertDot.title = s.imbalance.title;
      } else {
        imbalanceEl.classList.add('hidden');
        alertDot.classList.add('hidden');
      }

      // Clear plain-English Next Ecological Milestone guidance
      const nextGoalEl = document.getElementById('eco-next-goal')!;
      const totalPlants =
        gardenPlants.reduce((n,id)=>n+s.counts[id],0) +
        s.counts.mossCushion +
        s.counts.vallisneria +
        s.counts.javaFern +
        s.counts.anubias +
        s.counts.ludwigia +
        s.counts.frogbit;
      if (!s.hasStarted) {
        nextGoalEl.textContent = 'Next: Choose your first living spark to start the ecosystem.';
      } else if (s.counts.snail + s.counts.shrimp === 0) {
        nextGoalEl.textContent = 'Next: Open ✿ Grow → Fauna to add a Snail or Cherry Shrimp to graze biofilm & start the nutrient cycle!';
      } else if (s.counts.rasbora === 0) {
        nextGoalEl.textContent =
          s.oxygen < 60 || s.placedItems.length < 2
            ? 'Next: Plant Vallisneria/Moss (2+ items) & Ripple water to reach 60% O₂ and unlock Ember Tetras!'
            : 'Next: Ember Tetras are unlocked! Open ✿ Grow → Fauna to welcome your first fish.';
      } else if (s.counts.corydoras === 0) {
        nextGoalEl.textContent = 'Next: Keep Clarity ≥ 66% to unlock whiskered Pygmy Corydoras bottom-sifters!';
      } else if (s.counts.blueShrimp === 0) {
        nextGoalEl.textContent = 'Next: Keep Clarity ≥ 76% + place Java Moss to unlock rare Blue Velvet Shrimp!';
      } else if (s.counts.danio === 0) {
        nextGoalEl.textContent =
          totalPlants < 3
            ? 'Next: Plant 3+ aquatic plants & reach 72% Harmony to unlock shimmering Pearl Danios!'
            : 'Next: Reach 72% Harmony to unlock shimmering Pearl Danios!';
      } else if (s.tankTier === 1) {
        nextGoalEl.textContent = 'Next: Reach 76% Harmony & ✦ 120 Vitality to expand into the 90L Panoramic Studio Tank!';
      } else if (s.counts.gourami === 0) {
        nextGoalEl.textContent = 'Next: Keep 76% Harmony + 3+ plants in your 90L Panoramic Tank to welcome a golden Honey Gourami!';
      } else if (s.tankTier === 2) {
        nextGoalEl.textContent = 'Next: Reach 84% Harmony & ✦ 260 Vitality to build the colossal 450L Living Wall Gallery!';
      } else {
        nextGoalEl.textContent = 'Colossal 450L Living Wall Gallery! Sculpt a lush wall-spanning paradise & raise thriving schools.';
      }

      if (activeHabitat) {
        const [id,needed] = activeHabitat.goal;
        nextGoalEl.textContent = s.habitatComplete ? activeHabitat.name + ' · Habitat goal complete' :
          'Goal · ' + itemInfo(id)!.name + ' (' + s.counts[id] + '/' + needed + ') and 80% Harmony for ✦ 100';
      }
      const upTitle = document.getElementById('upgrade-title');
      const upDesc = document.getElementById('upgrade-desc');
      const upBtn = document.getElementById('btn-upgrade-vessel') as HTMLButtonElement | null;
      const nextUpgrade = engine.getNextUpgradeInfo();
      if (activeHabitat) {
        if (upTitle) upTitle.textContent = activeHabitat.name + ' · ' + activeHabitat.type;
        if (upDesc) upDesc.textContent = activeHabitat.description;
        if (upBtn) upBtn.style.display = 'none';
      } else if (!nextUpgrade) {
        if (upTitle) upTitle.textContent = '450L Living Wall Gallery Active';
        if (upDesc) upDesc.textContent = 'Full-wall 8.4m walnut & brass gallery aquarium with 3× capacity & twin lily pipes!';
        if (upBtn) {
          upBtn.style.display = 'none';
        }
      } else {
        if (upTitle) upTitle.textContent = `Expand to ${nextUpgrade.name}`;
        if (upDesc) upDesc.textContent = `Needs ${nextUpgrade.minHarmony}% Harmony · ✦ ${nextUpgrade.cost} · ${nextUpgrade.bonusText}`;
        if (upBtn) {
          upBtn.style.display = '';
          upBtn.disabled = !engine.canUpgradeTank();
          upBtn.classList.toggle('buy', engine.canUpgradeTank());
        }
      }

      const now = performance.now();
      if (!growDrawer.classList.contains('hidden') && now - lastGrowRefresh > 450) {
        lastGrowRefresh = now;
        renderGrowList();
      }
      if (!journalPanel.classList.contains('hidden') && now - lastJournalRefresh > 450) {
        lastJournalRefresh = now;
        renderJournal(engine);
      }
    },
    renderCreatureCard(snap: CreatureSnapshot | null, isFollowing: boolean) {
      if (!snap) {
        creatureCard.classList.add('hidden');
        activePlacedCardIndex = null;
        return;
      }
      activePlacedCardIndex = null;
      activeCreatureName = snap.name;
      showSpecimen(snap.speciesId);
      creatureCard.classList.remove('hidden');
      followBtn.style.display = '';
      ccBars.classList.remove('hidden');
      ccActions.classList.remove('hidden');
      spotFeedBtn.style.display = '';
      renameBtn.style.display = '';
      movePlacedBtn.style.display = 'none';
      removePlacedBtn.style.display = 'none';
      (document.getElementById('cc-bar1-label')!).textContent = 'Health';
      (document.getElementById('cc-bar2-label')!).textContent = 'Happiness';
      (document.getElementById('cc-bar3-label')!).textContent = 'Appetite';
      (document.getElementById('cc-prefs-label')!).textContent = 'Habitat & Likes';

      (document.getElementById('cc-name')!).textContent = snap.name;
      (document.getElementById('cc-personality')!).textContent = snap.personality;
      (document.getElementById('cc-species')!).textContent = snap.speciesName;
      (document.getElementById('cc-latin')!).textContent = snap.latinName;

      const stageLabel =
        snap.stage === 'fry'
          ? isCritter(snap.speciesId) ? 'Hatchling' : snap.speciesId === 'shrimp' || snap.speciesId === 'blueShrimp'||snap.speciesId==='cleaner'
            ? 'Shrimplet'
            : snap.speciesId === 'snail'
              ? 'Baby Snail'
              : 'Fry'
          : snap.stage.charAt(0).toUpperCase() + snap.stage.slice(1);
      const breedTxt =
        snap.stage === 'adult' && snap.breedReadiness > 5
          ? ` · Breeding ${snap.breedReadiness}%`
          : '';
      (document.getElementById('cc-lifecycle')!).textContent = `Gen ${snap.generation} · ${stageLabel} · Age ${snap.ageDays}/${snap.maxLifespanDays}d${breedTxt}`;

      (document.getElementById('cc-note')!).textContent = snap.speciesNote;
      (document.getElementById('cc-activity')!).textContent = `Currently: ${snap.activity}`;

      (document.getElementById('cc-health-val')!).textContent = `${snap.health}%`;
      (document.getElementById('cc-health-bar')!).style.width = `${snap.health}%`;
      (document.getElementById('cc-happy-val')!).textContent = `${snap.happiness}%`;
      (document.getElementById('cc-happy-bar')!).style.width = `${snap.happiness}%`;
      (document.getElementById('cc-sat-val')!).textContent = `${snap.satiety}%`;
      (document.getElementById('cc-sat-bar')!).style.width = `${snap.satiety}%`;

      followBtn.classList.toggle('active', isFollowing);
      followBtn.textContent = isFollowing ? 'Following' : 'Follow';

      const prefsEl = document.getElementById('cc-prefs')!;
      prefsEl.innerHTML = '';
      for (const p of snap.preferences) {
        const sym = p.status === 'thriving' ? '✓' : p.status === 'neutral' ? '~' : '!';
        const item = document.createElement('div');
        item.className = `pref-item ${p.status}`;
        item.innerHTML = `
          <span class="pref-dot">${sym}</span>
          <div class="pref-text">
            <strong>${p.label}</strong>
            <span>${p.detail}</span>
          </div>
        `;
        prefsEl.append(item);
      }
    },
    renderPlantCard(snap: PlantSnapshot | null, placedIndex: number | null = null, refundCost = 0) {
      if (!snap) {
        creatureCard.classList.add('hidden');
        activePlacedCardIndex = null;
        return;
      }
      showSpecimen(snap.id === 'moss' ? 'mossCushion' : snap.id);
      activePlacedCardIndex = placedIndex;
      creatureCard.classList.remove('hidden');
      followBtn.style.display = 'none';
      ccBars.classList.remove('hidden');
      if (placedIndex !== null) {
        ccActions.classList.remove('hidden');
        spotFeedBtn.style.display = 'none';
        renameBtn.style.display = 'none';
        movePlacedBtn.style.display = '';
        removePlacedBtn.style.display = '';
        removePlacedBtn.textContent = refundCost > 0 ? `× Remove (+✦${refundCost})` : '× Remove';
      } else {
        ccActions.classList.add('hidden');
      }
      const reef=isColony(snap.id);
      (document.getElementById('cc-bar1-label')!).textContent = reef?'Condition':'Lushness';
      (document.getElementById('cc-bar2-label')!).textContent = reef?'Light exposure':'Photosynthesis (O₂)';
      (document.getElementById('cc-bar3-label')!).textContent = reef?'Flow match':'Nutrient Uptake';
      (document.getElementById('cc-prefs-label')!).textContent = reef?'Reef Conditions':'Botanical Needs';

      (document.getElementById('cc-name')!).textContent = snap.name;
      (document.getElementById('cc-personality')!).textContent = snap.role;
      (document.getElementById('cc-species')!).textContent = reef?'Living Reef':'Aquatic Flora';
      (document.getElementById('cc-latin')!).textContent = snap.latinName;
      (document.getElementById('cc-lifecycle')!).textContent = '';
      (document.getElementById('cc-note')!).textContent = snap.botanicalNote;
      (document.getElementById('cc-activity')!).textContent = `Status: ${snap.activity}`;

      (document.getElementById('cc-health-val')!).textContent = `${snap.lushness}%`;
      (document.getElementById('cc-health-bar')!).style.width = `${snap.lushness}%`;
      (document.getElementById('cc-happy-val')!).textContent = `${snap.photosynthesis}%`;
      (document.getElementById('cc-happy-bar')!).style.width = `${snap.photosynthesis}%`;
      (document.getElementById('cc-sat-val')!).textContent = `${snap.nutrientUptake}%`;
      (document.getElementById('cc-sat-bar')!).style.width = `${snap.nutrientUptake}%`;

      const prefsEl = document.getElementById('cc-prefs')!;
      prefsEl.innerHTML = '';
      for (const p of snap.preferences) {
        const sym = p.status === 'thriving' ? '✓' : p.status === 'neutral' ? '~' : '!';
        const item = document.createElement('div');
        item.className = `pref-item ${p.status}`;
        item.innerHTML = `
          <span class="pref-dot">${sym}</span>
          <div class="pref-text">
            <strong>${p.label}</strong>
            <span>${p.detail}</span>
          </div>
        `;
        prefsEl.append(item);
      }
    },
    renderDecorCard(item: CatalogItem | null, placedIndex: number | null = null, refundCost = 0) {
      if (!item) {
        creatureCard.classList.add('hidden');
        activePlacedCardIndex = null;
        return;
      }
      showSpecimen(item.id);
      activePlacedCardIndex = placedIndex;
      creatureCard.classList.remove('hidden');
      followBtn.style.display = 'none';
      ccBars.classList.add('hidden');
      if (placedIndex !== null) {
        ccActions.classList.remove('hidden');
        spotFeedBtn.style.display = 'none';
        renameBtn.style.display = 'none';
        movePlacedBtn.style.display = '';
        removePlacedBtn.style.display = '';
        removePlacedBtn.textContent = refundCost > 0 ? `× Remove (+✦${refundCost})` : '× Remove';
      } else {
        ccActions.classList.add('hidden');
      }

      (document.getElementById('cc-name')!).textContent = item.name;
      (document.getElementById('cc-personality')!).textContent = 'Hardscape & Decor';
      (document.getElementById('cc-species')!).textContent = 'Aquascape Piece';
      (document.getElementById('cc-latin')!).textContent = '';
      (document.getElementById('cc-lifecycle')!).textContent = '';
      (document.getElementById('cc-note')!).textContent = item.tagline;
      (document.getElementById('cc-activity')!).textContent = `Ecological Role: ${item.effectText}`;
      (document.getElementById('cc-prefs-label')!).textContent = 'Aquascape Tips';

      const prefsEl = document.getElementById('cc-prefs')!;
      prefsEl.innerHTML = `
        <div class="pref-item thriving">
          <span class="pref-dot">✓</span>
          <div class="pref-text">
            <strong>Solid 3D Habitat</strong>
            <span>Creatures steer cleanly around it, rest atop it, and build beneficial biofilm on its surfaces.</span>
          </div>
        </div>
        <div class="pref-item neutral">
          <span class="pref-dot">✥</span>
          <div class="pref-text">
            <strong>Free Rearrangement</strong>
            <span>Click Move to reposition or rotate freely with Q/E or Scroll, or Remove to reclaim Vitality.</span>
          </div>
        </div>
      `;
    },
  };
}
