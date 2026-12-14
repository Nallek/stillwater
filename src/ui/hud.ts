import { CATALOG, CatalogCategory, CatalogItem, PlaceableItemId, STARTER_CHOICES } from '../game/catalog';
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
  onSelectCatalogItem: (item: CatalogItem) => void;
  onRotatePlacement: (deltaRad: number) => void;
  onConfirmPlacement: () => void;
  onCancelPlacement: () => void;
  onUpgradeVessel: () => void;
  onCycleCamera: () => string;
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
  onCloseCreatureCard: () => void;
}

export interface HudController {
  refreshEcosystem: (eco: EcosystemEngine) => void;
  renderCreatureCard: (snap: CreatureSnapshot | null, isFollowing: boolean) => void;
  renderPlantCard: (snap: PlantSnapshot | null) => void;
  setStarterVisible: (visible: boolean) => void;
  setPlacementMode: (active: boolean, itemName?: string) => void;
  closeGrowDrawer: () => void;
  showToast: (msg: string) => void;
  setCameraLabel: (label: string) => void;
}

export function createHud(eco: EcosystemEngine, cb: HudCallbacks): HudController {
  let activeCategory: CatalogCategory = 'plants';
  let toastTimer: number | null = null;

  const ecoPill = document.getElementById('btn-eco-pill')!;
  const ecoPopover = document.getElementById('eco-popover')!;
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
  const toastEl = document.getElementById('toast-whisper')!;
  const camLabel = document.getElementById('cam-label')!;
  const toggleAging = document.getElementById('toggle-aging') as HTMLInputElement;
  const toggleHealthDeath = document.getElementById('toggle-health-death') as HTMLInputElement;

  // Populate Empty-Tank Starter Choice Cards
  starterOptions.innerHTML = '';
  for (const ch of STARTER_CHOICES) {
    const btn = document.createElement('button');
    btn.className = 'starter-option';
    btn.innerHTML = `
      <div class="starter-opt-head">
        <span class="grow-swatch" style="background:${ch.color}"></span>
        <span>${ch.title}</span>
      </div>
      <span class="starter-latin">${ch.latin}</span>
      <span class="starter-blurb">${ch.blurb}</span>
      <span class="starter-badge">${ch.badge}</span>
    `;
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

  styleBtn.addEventListener('click', () => {
    const hidden = stylePanel.classList.toggle('hidden');
    styleBtn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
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
    if (window.confirm('Start a fresh empty Stillwater tank? Your current tank will be cleared.')) {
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
      tabs.forEach((t) => t.classList.toggle('active', t === tab));
      renderGrowList();
    });
  });

  // Core tending dock buttons
  document.getElementById('btn-feed')?.addEventListener('click', () => cb.onFeed());
  document.getElementById('btn-ripple')?.addEventListener('click', () => cb.onRipple());
  document.getElementById('btn-polish')?.addEventListener('click', () => cb.onPolish());

  document.getElementById('btn-cycle-cam')?.addEventListener('click', () => {
    const label = cb.onCycleCamera();
    camLabel.textContent = label;
  });

  document.getElementById('btn-upgrade-vessel')?.addEventListener('click', () => cb.onUpgradeVessel());

  // Creature Field Card buttons
  document.getElementById('btn-close-card')?.addEventListener('click', () => cb.onCloseCreatureCard());
  followBtn.addEventListener('click', () => {
    const following = cb.onToggleFollow();
    followBtn.classList.toggle('active', following);
    followBtn.textContent = following ? 'Following' : 'Follow';
  });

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

  function renderGrowList() {
    const items = CATALOG.filter((it) => it.category === activeCategory);
    growList.innerHTML = '';

    for (const item of items) {
      const count = eco.state.counts[item.id];
      const maxed = count >= item.maxCount;
      const unlocked = eco.isUnlocked(item);
      const affordable = eco.canAfford(item);

      const row = document.createElement('div');
      row.className = `grow-row${unlocked ? '' : ' locked'}`;

      const left = document.createElement('div');
      left.className = 'grow-left';

      const swatch = document.createElement('span');
      swatch.className = 'grow-swatch';
      swatch.style.background = item.accentColor;

      const meta = document.createElement('div');
      meta.className = 'grow-meta';

      const nameEl = document.createElement('div');
      nameEl.className = 'grow-name';
      nameEl.innerHTML = `<span>${item.name}</span><span class="grow-count">${count}/${item.maxCount}</span>`;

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
  }

  function showToast(msg: string) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 3400);
  }

  let lastGrowRefresh = 0;

  return {
    showToast,
    closeGrowDrawer,
    setCameraLabel(label: string) {
      camLabel.textContent = label;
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
      (document.getElementById('hud-vitality')!).textContent = `${Math.floor(s.vitality)}`;
      (document.getElementById('hud-rate')!).textContent = `+${s.vitalityRate.toFixed(1)}/s`;
      (document.getElementById('hud-harmony')!).textContent = `${Math.round(s.harmony)}%`;
      (document.getElementById('hud-day')!).textContent = `Day ${Math.floor(s.dayCount)}`;
      (document.getElementById('eco-bioload')!).textContent = `${s.bioload.toFixed(1)} / ${s.capacity.toFixed(1)} cap`;
      (document.getElementById('eco-generations')!).textContent = `${s.tankTier === 2 ? '30L Studio' : '18L Cube'} · ${s.birthsTotal} born · ${s.passingsTotal} passed`;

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
          ? { text: 'Lush', cls: '' }
          : s.plantHealth >= 48
            ? { text: 'Stressed', cls: 'warn' }
            : { text: 'Overgrazed', cls: 'alert' }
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
      } else if (s.counts.blueShrimp === 0) {
        nextGoalEl.textContent = 'Next: Keep Clarity ≥ 76% + place Java Moss to unlock rare Blue Velvet Shrimp!';
      } else if (s.counts.danio === 0) {
        nextGoalEl.textContent = 'Next: Reach 72% Harmony + 3 plants to unlock shimmering Pearl Danios!';
      } else if (s.tankTier === 1) {
        nextGoalEl.textContent = 'Next: Reach 76% Harmony & ✦ 120 Vitality to expand into the 30L Studio Vessel!';
      } else {
        nextGoalEl.textContent = 'Thriving Studio Ecosystem! Keep fauna happy & well-fed to breed new generations.';
      }

      const upBox = document.getElementById('vessel-upgrade-box')!;
      const upBtn = document.getElementById('btn-upgrade-vessel') as HTMLButtonElement | null;
      if (s.tankTier === 2) {
        upBox.innerHTML = `<div class="upgrade-info"><strong>30L Studio Vessel Active</strong><span>Expanded filtration &amp; swimming comfort!</span></div>`;
      } else if (upBtn) {
        upBtn.disabled = !engine.canUpgradeTank();
        upBtn.classList.toggle('buy', engine.canUpgradeTank());
      }

      const now = performance.now();
      if (!growDrawer.classList.contains('hidden') && now - lastGrowRefresh > 450) {
        lastGrowRefresh = now;
        renderGrowList();
      }
    },
    renderCreatureCard(snap: CreatureSnapshot | null, isFollowing: boolean) {
      if (!snap) {
        creatureCard.classList.add('hidden');
        return;
      }
      creatureCard.classList.remove('hidden');
      followBtn.style.display = '';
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
          ? snap.speciesId === 'shrimp' || snap.speciesId === 'blueShrimp'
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
    renderPlantCard(snap: PlantSnapshot | null) {
      if (!snap) {
        creatureCard.classList.add('hidden');
        return;
      }
      creatureCard.classList.remove('hidden');
      followBtn.style.display = 'none';
      (document.getElementById('cc-bar1-label')!).textContent = 'Lushness';
      (document.getElementById('cc-bar2-label')!).textContent = 'Photosynthesis (O₂)';
      (document.getElementById('cc-bar3-label')!).textContent = 'Nutrient Uptake';
      (document.getElementById('cc-prefs-label')!).textContent = 'Botanical Needs';

      (document.getElementById('cc-name')!).textContent = snap.name;
      (document.getElementById('cc-personality')!).textContent = snap.role;
      (document.getElementById('cc-species')!).textContent = 'Aquatic Flora';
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
  };
}
