// Синтезированные звуки мастерской через WebAudio — без файлов.
// Деревянный стук (короткий фильтрованный шум), металлический звон слияния, колокольчик заказа.

import { SaveService } from './save/SaveService';
import { loadProgress, setMutedSaved } from './storage';

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let master: GainNode | null = null;
let muted = loadProgress().muted;
let sfxVolume = loadProgress().sfxVolume;

/** Общая громкость эффектов (окно «Звук и музыка», этап 9.1). */
function out(a: AudioContext): AudioNode {
  if (!master) {
    master = a.createGain();
    master.connect(a.destination);
  }
  master.gain.value = sfxVolume;
  return master;
}

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur = 0.15, type: OscillatorType = 'sine', vol = 0.18, delay = 0, slideTo?: number) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(out(a));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Короткий щелчок шума через полосовой фильтр — «тук» дерева или металла. */
function knock(freq: number, dur = 0.07, vol = 0.35, delay = 0, q = 4) {
  const a = ac();
  if (!a) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 0.3, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + delay;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out(a));
  src.start(t);
  src.stop(t + dur + 0.02);
}

// Пентатоника — любые ноты подряд звучат приятно.
const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
const note = (i: number) => SCALE[Math.max(0, Math.min(SCALE.length - 1, i))];

export const sfx = {
  /** Взяли детали с полки. */
  pick() {
    tone(520, 0.08, 'sine', 0.1, 0, 760);
    knock(2200, 0.03, 0.12);
    vibrate(6);
  },
  /** Деталь легла на полку; n — какая по счёту в группе (тон чуть выше). */
  place(n = 0) {
    knock(900 + n * 160, 0.06, 0.4, 0, 3);
    tone(220 + n * 30, 0.07, 'triangle', 0.08);
  },
  drop() {
    tone(700, 0.08, 'sine', 0.08, 0, 480);
  },
  invalid() {
    knock(300, 0.09, 0.4, 0, 2);
    tone(150, 0.14, 'square', 0.05);
    vibrate([10, 40, 10]);
  },
  /** Слияние: металлический звон и восходящее арпеджио; rank — уровень новой детали. */
  merge(rank: number) {
    const base = rank === 3 ? 3 : 0;
    knock(3200, 0.12, 0.25, 0, 8);
    [0, 2, 4].forEach((n, i) => tone(note(base + n), 0.28, 'triangle', 0.13, 0.05 + i * 0.06));
    tone(note(base + 7) * 2, 0.5, 'sine', 0.05, 0.22);
    vibrate(rank === 3 ? [20, 30, 30] : 18);
  },
  /** Деталь доставлена в заказ. */
  deliver() {
    tone(1318.5, 0.5, 'sine', 0.12);
    tone(1975.5, 0.6, 'sine', 0.06, 0.06);
    knock(5000, 0.05, 0.1, 0, 10);
  },
  magnet() {
    tone(160, 0.35, 'sawtooth', 0.04, 0, 900);
    tone(240, 0.35, 'sine', 0.08, 0.02, 1200);
  },
  /** Ящик открылся: стук крышки и короткий «сюрприз». */
  box() {
    knock(900, 0.05, 0.3, 0, 8);
    knock(1500, 0.04, 0.2, 0.05, 8);
    tone(784, 0.14, 'triangle', 0.08, 0.1);
    tone(1174.66, 0.22, 'triangle', 0.08, 0.17);
  },
  /** Бланк собран — следующий (этап 8.3): шелест бумаги и короткий звонок. */
  form() {
    knock(600, 0.08, 0.15, 0, 3);
    tone(880, 0.12, 'triangle', 0.07, 0.08);
    tone(1318.5, 0.2, 'triangle', 0.07, 0.16);
  },
  /** Покрасочная камера (этап 10.2): пшик краскопульта и короткий светлый тон. */
  paint() {
    knock(5200, 0.16, 0.22, 0, 1.2);
    knock(3800, 0.12, 0.12, 0.05, 1.5);
    tone(988, 0.16, 'triangle', 0.06, 0.12, 1318.5);
  },
  /** Замок открылся: щелчок дужки и звон цепи. */
  unlock() {
    knock(1800, 0.04, 0.3, 0, 8);
    [0.1, 0.16, 0.22].forEach((d, i) => tone(1318.5 + i * 220, 0.12, 'triangle', 0.06, d));
    tone(1568, 0.3, 'triangle', 0.08, 0.3);
  },
  /** Ключ: трещотка, ржавчина сорвана. */
  key() {
    [0, 0.06, 0.12, 0.18].forEach((d) => knock(2600, 0.03, 0.25, d, 6));
    tone(1046.5, 0.3, 'triangle', 0.1, 0.24);
  },
  undo() {
    tone(660, 0.12, 'sine', 0.1, 0, 440);
  },
  hint() {
    tone(880, 0.12, 'sine', 0.08);
    tone(1174.66, 0.18, 'sine', 0.08, 0.08);
  },
  win() {
    [0, 2, 4, 5, 7, 9].forEach((n, i) => tone(note(n), 0.35, 'triangle', 0.13, i * 0.08));
  },
  lose() {
    tone(392, 0.25, 'sine', 0.12, 0, 330);
    tone(330, 0.35, 'sine', 0.12, 0.2, 262);
  },
  star(i: number) {
    tone(note(4 + i * 2), 0.3, 'triangle', 0.14);
    knock(4000, 0.04, 0.1);
  },
  tap() {
    knock(1800, 0.03, 0.2);
  },
};

function vibrate(p: number | number[]) {
  if (muted) return;
  // До первого касания браузер блокирует вибрацию и пишет предупреждение в консоль.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (!ua || !ua.hasBeenActive) return;
  try {
    navigator.vibrate?.(p);
  } catch {
    /* нет вибрации */
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(v: boolean) {
  muted = v;
  setMutedSaved(v);
}

export const getSfxVolume = () => sfxVolume;

export function setSfxVolume(v: number) {
  sfxVolume = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = sfxVolume;
  SaveService.update((d) => void (d.progress.sfxVolume = sfxVolume));
}

// Музыка «гаражное радио» появится на этапе 10.4; пока окно звука хранит её выключатель и громкость.
export const isMusicOn = () => SaveService.load().progress.musicOn;
export const getMusicVolume = () => SaveService.load().progress.musicVolume;
export function setMusicOn(v: boolean) {
  SaveService.update((d) => void (d.progress.musicOn = v));
}
export function setMusicVolume(v: number) {
  SaveService.update((d) => void (d.progress.musicVolume = Math.max(0, Math.min(1, v))));
}
