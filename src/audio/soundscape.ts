/**
 * Gentle procedural Web Audio soundscape for Stillwater.
 * Zero external audio assets — soft organic water plinks, glass shimmer,
 * water-refresh pours, and cozy botanical chimes synthesized on demand.
 */
export interface SoundscapeController {
  isEnabled: () => boolean;
  setEnabled: (on: boolean) => void;
  toggle: () => boolean;
  playRipple: () => void;
  playFeed: () => void;
  playPolish: () => void;
  playWaterChange: () => void;
  playPlace: () => void;
  playRemove: () => void;
  playChime: () => void;
}

const SOUND_PREF_KEY = 'stillwater_sound_v1';

export function createSoundscape(): SoundscapeController {
  let ctx: AudioContext | null = null;
  let enabled = true;

  try {
    const saved = window.localStorage.getItem(SOUND_PREF_KEY);
    if (saved === 'off') enabled = false;
  } catch {
    // ignore storage restrictions
  }

  function ensureContext(): AudioContext | null {
    if (!enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0
  ) {
    const ac = ensureContext();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.018, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function playWaterPourNoise(duration: number, volume: number) {
    const ac = ensureContext();
    if (!ac) return;
    const sampleCount = Math.floor(ac.sampleRate * duration);
    const buf = ac.createBuffer(1, sampleCount, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.65;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, ac.currentTime);
    filter.frequency.exponentialRampToValueAtTime(1150, ac.currentTime + duration * 0.55);
    filter.frequency.exponentialRampToValueAtTime(540, ac.currentTime + duration);
    filter.Q.value = 2.2;

    const gain = ac.createGain();
    const t0 = ac.currentTime;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  return {
    isEnabled: () => enabled,
    setEnabled(on: boolean) {
      enabled = on;
      try {
        window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'on' : 'off');
      } catch {
        // ignore
      }
      if (enabled) playTone(523.25, 659.25, 0.14, 0.06, 'sine');
    },
    toggle() {
      this.setEnabled(!enabled);
      return enabled;
    },
    playRipple() {
      const jitter = 0.92 + Math.random() * 0.18;
      playTone(420 * jitter, 760 * jitter, 0.16, 0.075, 'sine', 0);
      playTone(840 * jitter, 1120 * jitter, 0.1, 0.03, 'sine', 0.04);
    },
    playFeed() {
      const notes = [680, 790, 910];
      notes.forEach((f, i) => {
        const j = 0.95 + Math.random() * 0.1;
        playTone(f * j, f * 1.18 * j, 0.08, 0.045, 'sine', i * 0.055);
      });
    },
    playPolish() {
      // Soft shimmering glass wipe triad
      playTone(587.33, 620, 0.22, 0.045, 'triangle', 0);
      playTone(783.99, 820, 0.24, 0.045, 'triangle', 0.06);
      playTone(1046.5, 1080, 0.3, 0.04, 'sine', 0.12);
    },
    playWaterChange() {
      playWaterPourNoise(0.65, 0.065);
      playTone(390, 680, 0.15, 0.055, 'sine', 0.08);
      playTone(480, 820, 0.14, 0.05, 'sine', 0.22);
      playTone(540, 940, 0.16, 0.045, 'sine', 0.36);
    },
    playPlace() {
      // Warm sunken water plop
      playTone(210, 340, 0.16, 0.085, 'sine', 0);
      playTone(520, 680, 0.11, 0.035, 'triangle', 0.045);
    },
    playRemove() {
      playTone(380, 240, 0.14, 0.06, 'sine', 0);
    },
    playChime() {
      // Cozy botanical celesta arpeggio (births, upgrades, discoveries)
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, i) => {
        playTone(f, f, 0.42, 0.05, 'triangle', i * 0.075);
      });
    },
  };
}
