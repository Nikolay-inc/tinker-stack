import { describe, expect, it } from 'vitest';
import { GarageRadio, MOOD_FADE, type Mood } from '../src/audio/music';

/** Минимальный поддельный AudioContext: узлы, параметры, буферы; часы двигаем вручную. */
class FakeParam {
  value = 0;
  events: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) {
    this.events.push(['set', v, t]);
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.events.push(['lin', v, t]);
    return this;
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.events.push(['exp', v, t]);
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

class FakeNode {
  connected = 0;
  connect() {
    this.connected++;
    return this;
  }
  disconnect() {
    this.connected = 0;
  }
}

class FakeSource extends FakeNode {
  frequency = new FakeParam();
  detune = new FakeParam();
  type = 'sine';
  buffer: unknown = null;
  loop = false;
  stopAt = Infinity;
  onended: (() => void) | null = null;
  start() {}
  stop(t: number) {
    this.stopAt = t;
  }
}

class FakeCtx {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  destination = new FakeNode();
  sources: FakeSource[] = [];
  /** Все созданные источники и узлы громкости (для проверок частот и кроссфейда). */
  created: FakeSource[] = [];
  gains: { gain: FakeParam }[] = [];
  createGain() {
    const g = Object.assign(new FakeNode(), { gain: new FakeParam() });
    this.gains.push(g);
    return g;
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), { type: '', frequency: new FakeParam(), Q: new FakeParam() });
  }
  createConvolver() {
    return Object.assign(new FakeNode(), { buffer: null });
  }
  createOscillator() {
    const s = new FakeSource();
    this.sources.push(s);
    this.created.push(s);
    return s;
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  createBuffer(channels: number, len: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(len));
    return { getChannelData: (c: number) => data[c] };
  }
  /** Сдвинуть часы: доигравшие источники вызывают onended (как в браузере). */
  advance(dt: number) {
    this.currentTime += dt;
    this.sources = this.sources.filter((s) => {
      if (s.stopAt <= this.currentTime) {
        s.onended?.();
        return false;
      }
      return true;
    });
  }
}

let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Прогнать музыку `seconds` секунд шагами по 0,5 с; `each(t)` — после каждого шага. */
function run(ctx: FakeCtx, m: GarageRadio, seconds: number, each?: (t: number) => void) {
  for (let t = 0; t < seconds; t += 0.5) {
    ctx.advance(0.5);
    m.tick();
    each?.(t);
  }
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function radio(mood: Mood) {
  const ctx = new FakeCtx();
  const m = new GarageRadio(rand);
  m.setMood(mood); // до первого запуска — граф сразу строится в этом настроении
  m.start(ctx as unknown as BaseAudioContext, false);
  return { ctx, m };
}

describe('«гаражное радио» (этап 10.4)', () => {
  it.each([
    ['garage', 30, 42, ['clink', 'ratchet', 'hiss', 'hammer']],
    ['scrapyard', 13, 18, ['chain', 'creak', 'clink']],
    ['factory', 18, 24, ['press', 'steam', 'clank']],
  ] as const)('%s: 10 минут — узлы не растут, темп аккордов, свои звуки мастерской', (mood, minChords, maxChords, kinds) => {
    const { ctx, m } = radio(mood);
    expect(m.getMood()).toBe(mood);
    const persistent = m.persistentNodes;
    const samples: number[] = [];
    let chords120 = 0;
    run(ctx, m, 600, (t) => {
      if (t === 119.5) chords120 = m.chordCount;
      if (t > 60 && t % 30 === 0) samples.push(m.liveNodes);
    });
    expect(m.persistentNodes).toBe(persistent);
    // Звучат аккорд, бас, несколько ударов и нот — узлов немного и их число не растёт.
    expect(Math.max(...samples)).toBeLessThan(150);
    expect(avg(samples.slice(-5))).toBeLessThan(avg(samples.slice(0, 5)) * 1.6 + 20);
    // Аккорд — раз в такт (Гараж, 72 уд/мин — 3,3 с) или в два такта (Свалка — 7,7 с, Завод — 5,7 с).
    expect(chords120).toBeGreaterThanOrEqual(minChords);
    expect(chords120).toBeLessThanOrEqual(maxChords);
    // Звуки мастерской — редкие (раз в 10–30 с) и свои у каждого мира.
    expect(m.shopLog.length).toBeGreaterThanOrEqual(600 / 32);
    expect(m.shopLog.length).toBeLessThanOrEqual(600 / 9);
    expect(new Set(m.shopLog)).toEqual(new Set(kinds));
    m.stop();
    run(ctx, m, 30);
    expect(m.liveNodes).toBe(0);
  });

  it('смена волны — кроссфейд ~2,5 с: звучащее затухает, запланированное снимается, эфир шумит; та же волна — ничего', () => {
    const { ctx, m } = radio('garage');
    run(ctx, m, 30);
    const t0 = ctx.currentTime;
    const alive = ctx.sources.slice();
    const sounding = alive.filter((s) => s.stopAt > t0 + 0.5);
    expect(sounding.length).toBeGreaterThan(0);
    const before = new Map(alive.map((s) => [s, s.stopAt]));
    m.setMood('factory');
    expect(m.getMood()).toBe('factory');
    // Ничто из старой волны не звучит дольше кроссфейда.
    for (const [s] of before) if (s.stopAt !== Infinity) expect(s.stopAt).toBeLessThanOrEqual(t0 + MOOD_FADE + 0.1);
    // Узлы затухания звучащих голосов: от 1 к 0 за MOOD_FADE.
    const fades = ctx.gains.filter((g) => g.gain.events.some(([k, v, t]) => k === 'lin' && v === 0 && t === t0 + MOOD_FADE));
    expect(fades.length).toBeGreaterThan(0);
    for (const g of fades) expect(g.gain.events).toEqual([['set', 1, t0], ['lin', 0, t0 + MOOD_FADE]]);
    // Эфир на миг громче (радио перестраивают) и возвращается к уровню Завода.
    const air = ctx.gains.find((g) => g.gain.events.some(([k, v, t]) => k === 'lin' && v === 0.005 && t === t0 + MOOD_FADE));
    expect(air?.gain.events.slice(-2)).toEqual([['lin', 0.02, t0 + 0.5], ['lin', 0.005, t0 + MOOD_FADE]]);
    // Новый бит и аккорд начинаются сразу.
    expect(ctx.created.filter((s) => !before.has(s) && s.stopAt > t0 + 1).length).toBeGreaterThan(4);
    // Повторный вызов с той же волной — ни новых узлов, ни новых событий.
    const created = ctx.created.length;
    const events = ctx.gains.reduce((n, g) => n + g.gain.events.length, 0);
    m.setMood('factory');
    expect(ctx.created.length).toBe(created);
    expect(ctx.gains.reduce((n, g) => n + g.gain.events.length, 0)).toBe(events);
  });

  it('10 минут переключений гараж ↔ свалка ↔ завод (и быстрых туда-обратно) — узлы не растут', () => {
    const { ctx, m } = radio('garage');
    const persistent = m.persistentNodes;
    const cycle: Mood[] = ['scrapyard', 'garage', 'factory', 'scrapyard', 'factory', 'garage'];
    let i = 0;
    const samples: number[] = [];
    run(ctx, m, 600, (t) => {
      if (t % 20 === 0) m.setMood(cycle[i++ % cycle.length]);
      if (t % 50 === 10) {
        const back = m.getMood();
        m.setMood(back === 'factory' ? 'garage' : 'factory');
        m.setMood(back);
      }
      if (t > 60 && t % 30 === 5) samples.push(m.liveNodes);
    });
    expect(m.persistentNodes).toBe(persistent);
    expect(Math.max(...samples)).toBeLessThan(200);
    expect(avg(samples.slice(-5))).toBeLessThan(avg(samples.slice(0, 5)) * 1.6 + 20);
    m.stop();
    run(ctx, m, 30);
    expect(m.liveNodes).toBe(0);
  });

  it('пауза и продолжение — без новых постоянных узлов, на паузе ничего не планируется', () => {
    const { ctx, m } = radio('garage');
    const persistent = m.persistentNodes;
    m.stop();
    const created = ctx.created.length;
    run(ctx, m, 10);
    expect(ctx.created.length).toBe(created);
    m.start(ctx as unknown as BaseAudioContext, false);
    expect(m.isPlaying).toBe(true);
    expect(m.persistentNodes).toBe(persistent);
  });
});
