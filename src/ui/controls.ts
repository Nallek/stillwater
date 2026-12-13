import { MoodId } from '../scene/constants';

export interface ControlCallbacks {
  onFeed: () => void;
  onRipple: () => void;
  onCameraPreset: (presetKey: string) => void;
  onMoodChange: (mood: MoodId) => void;
  onInkStrength: (val: number) => void;
  onInkWobble: (val: number) => void;
  onPaperGrain: (val: number) => void;
  onSunStrength: (val: number) => void;
}

export function bindLookDevControls(cb: ControlCallbacks): {
  clearActiveCameraPreset: () => void;
} {
  const toggleBtn = document.getElementById('btn-toggle-panel') as HTMLButtonElement | null;
  const panel = document.getElementById('lookdev-panel') as HTMLElement | null;

  if (toggleBtn && panel) {
    if (window.innerWidth < 640) {
      panel.classList.add('hidden');
      toggleBtn.setAttribute('aria-expanded', 'false');
    }

    toggleBtn.addEventListener('click', () => {
      const hidden = panel.classList.toggle('hidden');
      toggleBtn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
    });
  }

  document.getElementById('btn-feed')?.addEventListener('click', () => cb.onFeed());
  document.getElementById('btn-ripple')?.addEventListener('click', () => cb.onRipple());

  const camBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.cam-btn'));
  camBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.cam;
      if (!key) return;
      camBtns.forEach((b) => b.classList.toggle('active', b === btn));
      cb.onCameraPreset(key);
    });
  });

  const moodBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.mood-btn'));
  moodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mood = btn.dataset.mood as MoodId | undefined;
      if (!mood) return;
      moodBtns.forEach((b) => b.classList.toggle('active', b === btn));
      document.body.classList.toggle('mood-lamp', mood === 'lamp');
      cb.onMoodChange(mood);
    });
  });

  const bindSlider = (id: string, outId: string, handler: (val: number) => void) => {
    const input = document.getElementById(id) as HTMLInputElement | null;
    const output = document.getElementById(outId) as HTMLOutputElement | null;
    if (!input) return;
    const update = () => {
      const v = parseFloat(input.value);
      if (output) output.textContent = `${Math.round(v * 100)}%`;
      handler(v);
    };
    input.addEventListener('input', update);
    update();
  };

  bindSlider('slider-ink', 'val-ink', cb.onInkStrength);
  bindSlider('slider-wobble', 'val-wobble', cb.onInkWobble);
  bindSlider('slider-grain', 'val-grain', cb.onPaperGrain);
  bindSlider('slider-sun', 'val-sun', cb.onSunStrength);

  return {
    clearActiveCameraPreset() {
      camBtns.forEach((b) => b.classList.remove('active'));
    },
  };
}
