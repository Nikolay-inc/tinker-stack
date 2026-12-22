// Синтезированные звуки мастерской через WebAudio — без файлов.
// Деревянный стук (короткий фильтрованный шум), металлический звон слияния, колокольчик заказа.
//
// Звуки и музыка «гаражное радио» (src/audio/music.ts, этап 10.4) — на одном AudioContext. Жизнь контекста
// (фон, iOS 'interrupted'/'closed', возобновление по касанию) — src/audio/engine.ts (перенесено из Glowtrail).
// Слияние, доставка в бланк, звёзды и победа звучат в тональности настроения музыки (src/audio/notes.ts).

import { SaveService } from './save/SaveService';
import { loadProgress, setMutedSaved } from './storage';
import { music, type Mood } from './audio/music';
import { AudioEngine, type HoldReason } from './audio/engine';
import { jitter, midi, scaleNote, scaleUp, WIN_CHORDS } from './audio/notes';

let noiseBuf: AudioBuffer | null = null;
let bus: GainNode | null = null;

// Настройки читаем при каждом звуке (сохранение в памяти): в приложении оно может подгрузиться позже модуля.
const settings = () => loadProgress();

function makeContext(): AudioContext {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new Ctor();
}

/** Один AudioContext на звуки и музыку. */
const engine = new AudioEngine<AudioContext>(makeContext, {
  created(c) {
    // Общая громкость эффектов (окно «Звук и музыка», этап 9.1).
    bus = c.createGain();
    bus.connect(c.destination);
    noiseBuf = null;
  },
  running: () => startMusic(),
  unlock(c) {
    // iOS: короткий тихий буфер внутри жеста «будит» аудиосессию после прерывания.
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, 22050);
    s.connect(c.destination);
    s.start(0);
  },
});

/** Контекст для эффекта или null (звуки выключены, в фоне, контекст не играет). */
function ac(): AudioContext | null {
  const p = settings();
  if (p.muted || p.sfxVolume <= 0) return null;
  const c = engine.acquire();
  if (!c || !bus) return null;
  bus.gain.value = p.sfxVolume;
  return c;
}

/** Разброс высоты текущего звука (один на вызов — интервалы внутри звука не плывут). */
let jit = 1;

function tone(freq: number, dur = 0.15, type: OscillatorType = 'sine', vol = 0.18, delay = 0, slideTo?: number) {
  const a = ac();
  if (!a || !bus) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * jit, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo * jit, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
  osc.onended = () => gain.disconnect();
}

/** Короткий щелчок шума через полосовой фильтр — «тук» дерева или металла. */
function knock(freq: number, dur = 0.07, vol = 0.35, delay = 0, q = 4) {
  const a = ac();
  if (!a || !bus) return;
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
  src.connect(f).connect(g).connect(bus);
  src.start(t);
  src.stop(t + dur + 0.02);
  src.onended = () => g.disconnect();
}

/** Тональность звуков — как у музыки (настроение мира). */
const mood = (): Mood => music.getMood();

/** Обернуть звук: новый разброс высоты ±2 %. */
function fx<A extends unknown[]>(fn: (...a: A) => void) {
  return (...a: A) => {
    jit = jitter(Math.random());
    fn(...a);
  };
}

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
  /** Слияние: металлический звон и восходящее арпеджио в тональности радио; rank — уровень новой детали. */
  merge: fx((rank: number) => {
    const base = rank === 3 ? 2 : 0;
    knock(3200, 0.12, 0.25, 0, 8);
    [0, 2, 4].forEach((n, i) => tone(scaleUp(mood(), base + n + 1), 0.28, 'triangle', 0.13, 0.05 + i * 0.06));
    tone(scaleUp(mood(), base + 5) * 2, 0.5, 'sine', 0.05, 0.22);
    vibrate(rank === 3 ? [20, 30, 30] : 18);
  }),
  /** Деталь доставлена в заказ: звонок — квинта в тональности радио. */
  deliver: fx(() => {
    const f = scaleNote(mood(), 5, 1);
    tone(f, 0.5, 'sine', 0.12);
    tone(f * 1.5, 0.6, 'sine', 0.06, 0.06);
    knock(5000, 0.05, 0.1, 0, 10);
  }),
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
  win: fx(() => {
    WIN_CHORDS[mood()].forEach((n, i) => {
      tone(midi(n + 12), 0.35, 'triangle', 0.13, i * 0.08);
      tone(midi(n), 0.4, 'sine', 0.05, i * 0.08);
    });
  }),
  /** Репутация выросла: звезда долетела до шапки. */
  repPoint() {
    tone(scaleNote(mood(), 4, 1), 0.18, 'triangle', 0.1);
    knock(4200, 0.04, 0.1);
  },
  /** Новый уровень репутации: восходящий перебор и звон. */
  repUp: fx(() => {
    [0, 1, 2, 4, 5].forEach((d, i) => tone(scaleNote(mood(), d, 1), 0.3, 'triangle', 0.13, i * 0.09));
    knock(4600, 0.08, 0.16, 0.45, 5);
  }),
  lose() {
    tone(392, 0.25, 'sine', 0.12, 0, 330);
    tone(330, 0.35, 'sine', 0.12, 0.2, 262);
  },
  star: fx((i: number) => {
    tone(scaleNote(mood(), [2, 3, 5][Math.max(0, Math.min(2, i))], 1), 0.3, 'triangle', 0.14);
    knock(4000, 0.04, 0.1);
  }),
  tap() {
    knock(1800, 0.03, 0.2);
  },
};

function vibrate(p: number | number[]) {
  if (settings().muted) return;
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
  return settings().muted;
}

export function setMuted(v: boolean) {
  setMutedSaved(v);
}

export const getSfxVolume = () => settings().sfxVolume;

export function setSfxVolume(v: number) {
  const level = Math.max(0, Math.min(1, v));
  if (bus) bus.gain.value = level;
  SaveService.update((d) => void (d.progress.sfxVolume = level));
}

// ---------------------------------------------------------------------------
// «Гаражное радио» (этап 10.4)

/** Музыка стартует только после первого касания (политика автозапуска браузеров и iOS) и если включена. */
let gestured = false;
export function startMusic() {
  const p = settings();
  if (!gestured || engine.held || !p.musicOn) return;
  const a = engine.ensure();
  if (!a) return;
  music.setLevel(p.musicVolume);
  music.start(a);
}

/** Звук выключен (приложение в фоне): музыка — пауза, контекст — suspend. */
export function suspendAudio(reason: HoldReason = 'background') {
  engine.hold(reason);
  music.stop(0.2);
}

/** Причина ушла: контекст продолжает (сразу, с повторами и при первом касании), музыка плавно возвращается. */
export function resumeAudio(reason: HoldReason = 'background') {
  engine.release(reason);
}

/**
 * Касания и клавиши: первое разрешает звук (запускаем радио), каждое следующее — шанс продолжить контекст,
 * если система его прервала. Свёрнутая вкладка или приложение — пауза (src/lifecycle.ts).
 */
export function initAudio() {
  const go = () => {
    gestured = true;
    engine.gesture();
    startMusic();
  };
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, go, { capture: true, passive: true });
}

export const isMusicOn = () => settings().musicOn;
export const getMusicVolume = () => settings().musicVolume;

export function setMusicOn(v: boolean) {
  SaveService.update((d) => void (d.progress.musicOn = v));
  if (v) startMusic();
  else music.stop(1);
}

export function setMusicVolume(v: number) {
  const level = Math.max(0, Math.min(1, v));
  SaveService.update((d) => void (d.progress.musicVolume = level));
  music.setLevel(level);
}

/** Победа — музыка мягко приглушается на 2 с. */
export function duckMusic(seconds = 2) {
  music.duck(seconds);
}

/** Настроение радио: смена — кроссфейд ~2,5 с с «перестройкой» эфира, то же настроение — ничего. */
export function setMusicMood(m: Mood) {
  music.setMood(m);
}

/** Настроение мира (трасса, уровни, сцены входа, район мастерской). */
export function worldMood(worldId: string): Mood {
  return worldId === 'scrapyard' || worldId === 'factory' ? worldId : 'garage';
}

/** Для отладки: состояние контекста и музыки. */
export function audioDebug() {
  const c = engine.context;
  return { state: c?.state ?? 'none', created: engine.created, held: engine.held, music: music.isPlaying, mood: music.getMood(), gestured };
}

if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__tinkerAudio = { debug: audioDebug, music, sfx };
