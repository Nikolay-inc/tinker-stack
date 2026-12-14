// «Гаражное радио» (этап 10.4) — генеративная музыка на WebAudio, без файлов, по образцу NightMusic Glowtrail
// (src/audio/music.ts там): тёплый лоу-фай как будто из старого приёмника на верстаке.
//
// Слои:
// - клавиши (электропиано: синус и тихий обертон на октаву выше) — аккорды с лёгким «перебором», общий тремоло;
// - бас на долях, мягкий бит (бочка, щётка, хэт с «качем»), редкие ноты мелодии по пентатонике;
// - эфир: шорох (шум через полосовой фильтр) и потрескивание (щелчки — автоматизация громкости, узлы не создаются);
// - гул (гудение лампы в «Гараже», ровный пульс станков на «Заводе»);
// - редкие звуки мастерской издалека: звон ключа, трещотка, пшик воздуха, молоток; на «Свалке» — цепь крана
//   и скрип, на «Заводе» — пресс, пар и лязг.
// Всё, кроме эфира, идёт через «радио»: срез низов и верхов — звук тёплый и чуть приглушённый.
//
// Настроения (`setMood`): «garage» — фа мажор, 72 уд/мин, аккорд на такт; «scrapyard» — пыльный ми минор,
// медленнее (62), щётки вместо малого, больше треска, цепи и скрип; «factory» — ля минор, ровный бит 84 без
// «кача», пульсирующий гул станков, пресс и пар. Смена — кроссфейд за MOOD_FADE: звучащие голоса затухают,
// уже запланированные (бит на будущие доли) снимаются сразу, эфир на миг шумит громче — радио перестраивают
// на другую волну.
//
// Узлы: шины, фильтры, эфир, гул и ревербератор создаются один раз; аккорды, бас, удары, ноты и звуки
// мастерской — «голоса»: создаются на время звучания и отключаются по `onended` (счётчик liveNodes, тест
// tests/music.test.ts). Планировщик работает «на шаг вперёд» по часам AudioContext: tick() раскладывает
// события на LOOKAHEAD секунд вперёд.

export type Mood = 'garage' | 'scrapyard' | 'factory';

/** Громкость музыки при громкости «Музыка» 100 % (доля от полной). */
export const MUSIC_VOLUME = 0.5;
/** Длительность кроссфейда между настроениями, с. */
export const MOOD_FADE = 2.5;
const FADE_IN = 3;
const LOOKAHEAD = 1.5;
/** Шагов (восьмых) в такте. */
const STEPS = 8;

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export type ShopSound = 'clink' | 'ratchet' | 'hiss' | 'hammer' | 'chain' | 'creak' | 'press' | 'steam' | 'clank';

interface Chord {
  /** Басовая нота (MIDI). */
  bass: number;
  /** Ноты клавиш (MIDI). */
  notes: number[];
}

interface MoodSpec {
  chords: Chord[];
  bpm: number;
  /** Тактов на аккорд. */
  bars: number;
  /** Клавиши: громкость ноты, срез фильтра (Гц). */
  keys: { vol: number; cutoff: number };
  /** Бас: на каких восьмых такта, громкость. */
  bass: { steps: number[]; vol: number };
  /** Бит: узор восьмых (1 — удар), громкость каждого, «кач» (0 — ровно, 1 — тройная доля), окраска малого (Гц). */
  beat: { kick: number[]; snare: number[]; hat: number[]; vol: [number, number, number]; swing: number; snareFreq: number };
  /** Мелодия: ноты (MIDI), вероятность ноты на восьмой. */
  lead: { notes: number[]; chance: number };
  /** Эфир: громкость шороха, центр полосы (Гц), средний промежуток между щелчками (с). */
  air: { vol: number; freq: number; crackle: number };
  /** Гул: частота (Гц), громкость, частота пульса (0 — ровный) и его глубина. */
  hum: { freq: number; vol: number; pulse: number; depth: number };
  /** Срез «радио» (Гц): меньше — глуше. */
  radio: number;
  /** Звуки мастерской и пауза между ними: min + случайная до range (с). */
  shop: { kinds: ShopSound[]; min: number; range: number };
}

const MOODS: Record<Mood, MoodSpec> = {
  garage: {
    chords: [
      { bass: 41, notes: [57, 60, 64, 67] }, // Fmaj9 (A C E G)
      { bass: 38, notes: [53, 57, 60, 64] }, // Dm9 (F A C E)
      { bass: 43, notes: [58, 62, 65, 69] }, // Gm9 (B♭ D F A)
      { bass: 36, notes: [58, 62, 64, 67] }, // C9 (B♭ D E G)
    ],
    bpm: 72,
    bars: 1,
    keys: { vol: 0.03, cutoff: 1800 },
    bass: { steps: [0, 3, 4], vol: 0.07 },
    beat: { kick: [1, 0, 0, 1, 1, 0, 0, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1], vol: [0.11, 0.03, 0.011], swing: 0.6, snareFreq: 1800 },
    lead: { notes: [72, 74, 77, 79, 81, 84], chance: 0.1 },
    air: { vol: 0.006, freq: 2600, crackle: 0.5 },
    hum: { freq: 50, vol: 0.008, pulse: 0, depth: 0 },
    radio: 3600,
    shop: { kinds: ['clink', 'ratchet', 'hiss', 'hammer'], min: 14, range: 16 },
  },
  scrapyard: {
    chords: [
      { bass: 40, notes: [55, 59, 62, 66] }, // Em9 (G B D F♯)
      { bass: 36, notes: [55, 59, 60, 64] }, // Cmaj7 (G B C E)
      { bass: 45, notes: [55, 59, 60, 64] }, // Am9 (G B C E)
      { bass: 47, notes: [57, 59, 62, 64] }, // B7sus4 (A B D E)
    ],
    bpm: 62,
    bars: 2,
    keys: { vol: 0.028, cutoff: 1400 },
    bass: { steps: [0, 4], vol: 0.065 },
    beat: { kick: [1, 0, 0, 0, 1, 0, 0, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [1, 0, 1, 0, 1, 0, 1, 1], vol: [0.08, 0.022, 0.008], swing: 0.75, snareFreq: 1200 },
    lead: { notes: [74, 76, 79, 81, 83], chance: 0.06 },
    air: { vol: 0.011, freq: 1500, crackle: 0.22 },
    hum: { freq: 0, vol: 0, pulse: 0, depth: 0 },
    radio: 2700,
    shop: { kinds: ['chain', 'creak', 'clink'], min: 12, range: 14 },
  },
  factory: {
    chords: [
      { bass: 45, notes: [60, 64, 67, 71] }, // Am9 (C E G B)
      { bass: 41, notes: [57, 60, 64, 71] }, // Fmaj7♯11 (A C E B)
      { bass: 38, notes: [53, 57, 60, 64] }, // Dm9 (F A C E)
      { bass: 40, notes: [57, 59, 62, 64] }, // E7sus4 (A B D E)
    ],
    bpm: 84,
    bars: 2,
    keys: { vol: 0.026, cutoff: 2200 },
    bass: { steps: [0, 2, 4, 6], vol: 0.06 },
    beat: { kick: [1, 0, 1, 0, 1, 0, 1, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1], vol: [0.08, 0.02, 0.01], swing: 0, snareFreq: 3200 },
    lead: { notes: [69, 72, 74, 76, 79], chance: 0.08 },
    air: { vol: 0.005, freq: 3200, crackle: 0.9 },
    hum: { freq: 55, vol: 0.016, pulse: 1.4, depth: 0.012 },
    radio: 4200,
    shop: { kinds: ['press', 'steam', 'clank'], min: 10, range: 12 },
  },
};

/** Временный голос: общий узел затухания для кроссфейда, источники и прочие узлы. */
interface Voice {
  fade: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  at: number;
  end: number;
  fading: boolean;
}

type Ctx = BaseAudioContext;

export class GarageRadio {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private duckGain: GainNode | null = null;
  /** Вход «радио» (срез низов и верхов) — сюда идут клавиши, бас, бит. */
  private dry: GainNode | null = null;
  private radioLp: BiquadFilterNode | null = null;
  private reverbSend: GainNode | null = null;
  /** Клавиши: общий тремоло. */
  private keysBus: GainNode | null = null;
  /** Звуки мастерской: «издалека» (больше ревербератора). */
  private farBus: GainNode | null = null;
  private airGain: GainNode | null = null;
  private airBp: BiquadFilterNode | null = null;
  private crackleGain: GainNode | null = null;
  private humOscs: OscillatorNode[] = [];
  private humGain: GainNode | null = null;
  private humLfo: OscillatorNode | null = null;
  private humDepth: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = new Set<Voice>();
  private mood: Mood = 'garage';
  private playing = false;
  private nextStep = 0;
  private step = 0;
  private bar = 0;
  private chordIndex = -1;
  private nextCrackle = 0;
  private nextShop = 0;
  /** Атака (с) первого аккорда после смены настроения — входит вместе с затуханием старого. */
  private transitionAttack = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private rand: () => number;
  /** Сколько временных узлов сейчас живы — для проверки утечек. */
  liveNodes = 0;
  /** Всего постоянных узлов графа (создаются один раз). */
  persistentNodes = 0;
  /** Сколько звуков мастерской запланировано и каких — для теста. */
  shopLog: ShopSound[] = [];
  /** Сколько аккордов запланировано — для теста темпа. */
  chordCount = 0;
  /** Громкость из настроек (0–1), множитель к MUSIC_VOLUME. */
  private level = 1;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
  }

  get isPlaying() {
    return this.playing;
  }

  /** Построить постоянную часть графа (один раз на AudioContext). Начальные уровни слоёв — по настроению. */
  private build(ctx: Ctx) {
    this.ctx = ctx;
    const spec = MOODS[this.mood];
    const node = <T extends AudioNode>(n: T) => {
      this.persistentNodes++;
      return n;
    };
    this.noise = this.noiseBuffer(ctx, 2);
    this.master = node(ctx.createGain());
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.duckGain = node(ctx.createGain());
    this.duckGain.connect(this.master);
    // «Радио»: срез низов и верхов — тёплый, чуть приглушённый звук приёмника.
    const hp = node(ctx.createBiquadFilter());
    hp.type = 'highpass';
    hp.frequency.value = 90;
    this.radioLp = node(ctx.createBiquadFilter());
    this.radioLp.type = 'lowpass';
    this.radioLp.frequency.value = spec.radio;
    this.radioLp.Q.value = 0.6;
    hp.connect(this.radioLp);
    this.radioLp.connect(this.duckGain);
    this.dry = node(ctx.createGain());
    this.dry.connect(hp);
    // Ревербератор — небольшая комната (импульс 1,8 с).
    const conv = node(ctx.createConvolver());
    conv.buffer = this.impulse(ctx, 1.8);
    const wet = node(ctx.createGain());
    wet.gain.value = 0.35;
    conv.connect(wet);
    wet.connect(hp);
    this.reverbSend = node(ctx.createGain());
    this.reverbSend.connect(conv);
    // Клавиши: общий тремоло 4,2 Гц.
    this.keysBus = node(ctx.createGain());
    this.keysBus.gain.value = 0.85;
    this.keysBus.connect(this.dry);
    this.keysBus.connect(this.reverbSend);
    const trem = node(ctx.createOscillator());
    trem.frequency.value = 4.2;
    const tremDepth = node(ctx.createGain());
    tremDepth.gain.value = 0.12;
    trem.connect(tremDepth);
    tremDepth.connect(this.keysBus.gain);
    trem.start();
    // Звуки мастерской — издалека: тише сухого и сильнее в ревербератор.
    this.farBus = node(ctx.createGain());
    this.farBus.gain.value = 0.6;
    this.farBus.connect(this.dry);
    const farSend = node(ctx.createGain());
    farSend.gain.value = 1.4;
    this.farBus.connect(farSend);
    farSend.connect(this.reverbSend);
    // Эфир: шорох — шум через полосу, медленно плавает; мимо «радио» (это и есть радио).
    const air = node(ctx.createBufferSource());
    air.buffer = this.noise;
    air.loop = true;
    this.airBp = node(ctx.createBiquadFilter());
    this.airBp.type = 'bandpass';
    this.airBp.frequency.value = spec.air.freq;
    this.airBp.Q.value = 0.6;
    this.airGain = node(ctx.createGain());
    this.airGain.gain.value = spec.air.vol;
    air.connect(this.airBp);
    this.airBp.connect(this.airGain);
    this.airGain.connect(this.duckGain);
    const drift = node(ctx.createOscillator());
    drift.frequency.value = 0.06;
    const driftDepth = node(ctx.createGain());
    driftDepth.gain.value = 600;
    drift.connect(driftDepth);
    driftDepth.connect(this.airBp.frequency);
    // Потрескивание: тот же шум выше 3 кГц, щелчки — автоматизация громкости.
    const crackleHp = node(ctx.createBiquadFilter());
    crackleHp.type = 'highpass';
    crackleHp.frequency.value = 3000;
    this.crackleGain = node(ctx.createGain());
    this.crackleGain.gain.value = 0;
    air.connect(crackleHp);
    crackleHp.connect(this.crackleGain);
    this.crackleGain.connect(this.duckGain);
    air.start();
    drift.start();
    // Гул: основной тон и октава, громкость пульсирует (станки) или стоит ровно (лампа).
    this.humGain = node(ctx.createGain());
    this.humGain.gain.value = spec.hum.vol;
    this.humGain.connect(this.dry);
    for (const ratio of [1, 2]) {
      const o = node(ctx.createOscillator());
      o.type = 'sine';
      o.frequency.value = (spec.hum.freq || 50) * ratio;
      o.connect(this.humGain);
      o.start();
      this.humOscs.push(o);
    }
    this.humLfo = node(ctx.createOscillator());
    this.humLfo.frequency.value = spec.hum.pulse || 1;
    this.humDepth = node(ctx.createGain());
    this.humDepth.gain.value = spec.hum.depth;
    this.humLfo.connect(this.humDepth);
    this.humDepth.connect(this.humGain.gain);
    this.humLfo.start();
  }

  private noiseBuffer(ctx: Ctx, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = this.rand() * 2 - 1;
    return b;
  }

  private impulse(ctx: Ctx, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (this.rand() * 2 - 1) * Math.pow(1 - i / len, 4);
    }
    return b;
  }

  /** Новый голос: узел затухания (для кроссфейда) подключён к шине `to`. */
  private openVoice(at: number, end: number, to: AudioNode, reverb = false): Voice {
    const fade = this.ctx!.createGain();
    fade.connect(to);
    if (reverb) fade.connect(this.reverbSend!);
    return { fade, sources: [], nodes: [], at, end, fading: false };
  }

  /** Запустить голос: считаем узлы, источники играют [at, end], после последнего `onended` всё отключаем. */
  private playVoice(v: Voice) {
    const total = v.sources.length + v.nodes.length + 1;
    this.liveNodes += total;
    this.voices.add(v);
    let left = v.sources.length;
    for (const s of v.sources) {
      s.onended = () => {
        s.disconnect();
        if (--left > 0) return;
        for (const n of v.nodes) n.disconnect();
        v.fade.disconnect();
        // Голос старого (сброшенного) графа уже не считается.
        if (this.voices.delete(v)) this.liveNodes -= total;
      };
      s.start(v.at);
      s.stop(v.end);
    }
  }

  private osc(v: Voice, type: OscillatorType, freq: number, to: AudioNode): OscillatorNode {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(to);
    v.sources.push(o);
    return o;
  }

  private gain(v: Voice, to: AudioNode): GainNode {
    const g = this.ctx!.createGain();
    g.gain.value = 0;
    g.connect(to);
    v.nodes.push(g);
    return g;
  }

  private filter(v: Voice, type: BiquadFilterType, freq: number, q: number, to: AudioNode): BiquadFilterNode {
    const f = this.ctx!.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(to);
    v.nodes.push(f);
    return f;
  }

  private noiseSrc(v: Voice, to: AudioNode): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.connect(to);
    v.sources.push(s);
    return s;
  }

  /** Огибающая: тишина → пик за `attack` → `sustain`·пик к `decayAt` → тишина к `end`. */
  private env(p: AudioParam, at: number, peak: number, attack: number, end: number, sustain = 1, decayAt = 0) {
    p.setValueAtTime(0.0001, at);
    p.exponentialRampToValueAtTime(peak, at + attack);
    if (sustain < 1 && decayAt > at + attack && decayAt < end) p.exponentialRampToValueAtTime(peak * sustain, decayAt);
    p.exponentialRampToValueAtTime(0.0001, end);
  }

  /** Аккорд электропиано: каждая нота — синус и тихий обертон на октаву выше, лёгкий перебор снизу вверх. */
  private keys(at: number, notes: number[], dur: number, attack: number) {
    const spec = MOODS[this.mood].keys;
    const v = this.openVoice(at, at + dur + 0.1, this.keysBus!);
    const lp = this.filter(v, 'lowpass', spec.cutoff, 0.5, v.fade);
    notes.forEach((n, i) => {
      const t = at + i * 0.018;
      const g = this.gain(v, lp);
      const f = midi(n);
      const det = (this.rand() - 0.5) * 14;
      this.osc(v, 'sine', f, g).detune.value = det;
      this.env(g.gain, t, spec.vol, Math.max(0.02, attack), at + dur, 0.4, t + Math.max(0.02, attack) + 1.2);
      const g2 = this.gain(v, lp);
      this.osc(v, 'sine', f * 2, g2).detune.value = det;
      this.env(g2.gain, t, spec.vol * 0.25, Math.max(0.01, attack * 0.5), t + Math.max(0.6, attack + 0.3));
    });
    this.playVoice(v);
  }

  /** Нота мелодии — то же электропиано, одна нота. */
  private lead(at: number, note: number, dur: number) {
    const spec = MOODS[this.mood].keys;
    const v = this.openVoice(at, at + dur + 0.05, this.keysBus!);
    const g = this.gain(v, v.fade);
    this.osc(v, 'sine', midi(note), g);
    this.env(g.gain, at, spec.vol * 0.9, 0.015, at + dur, 0.35, at + 0.5);
    const g2 = this.gain(v, v.fade);
    this.osc(v, 'triangle', midi(note) * 2, g2);
    this.env(g2.gain, at, spec.vol * 0.15, 0.01, at + 0.4);
    this.playVoice(v);
  }

  private bassNote(at: number, note: number, dur: number) {
    const v = this.openVoice(at, at + dur + 0.05, this.dry!);
    const g = this.gain(v, v.fade);
    this.osc(v, 'sine', midi(note), g);
    this.env(g.gain, at, MOODS[this.mood].bass.vol, 0.03, at + dur, 0.6, at + 0.3);
    // Лёгкий призвук на октаву выше — бас слышен и в маленьком динамике телефона.
    const g2 = this.gain(v, v.fade);
    this.osc(v, 'triangle', midi(note) * 2, g2);
    this.env(g2.gain, at, MOODS[this.mood].bass.vol * 0.25, 0.02, at + dur * 0.6);
    this.playVoice(v);
  }

  private kick(at: number, vol: number) {
    const v = this.openVoice(at, at + 0.3, this.dry!);
    const g = this.gain(v, v.fade);
    const o = this.osc(v, 'sine', 110, g);
    o.frequency.setValueAtTime(110, at);
    o.frequency.exponentialRampToValueAtTime(42, at + 0.14);
    this.env(g.gain, at, vol, 0.005, at + 0.28);
    this.playVoice(v);
  }

  /** Малый (щётка) — шум через полосу; на «Заводе» полоса выше — металлический лязг. */
  private snare(at: number, vol: number, freq: number) {
    const v = this.openVoice(at, at + 0.25, this.dry!, true);
    const g = this.gain(v, v.fade);
    this.noiseSrc(v, this.filter(v, 'bandpass', freq, 0.9, g));
    this.env(g.gain, at, vol, 0.006, at + 0.2);
    this.playVoice(v);
  }

  private hat(at: number, vol: number) {
    const v = this.openVoice(at, at + 0.08, this.dry!);
    const g = this.gain(v, v.fade);
    this.noiseSrc(v, this.filter(v, 'highpass', 7000, 0.7, g));
    this.env(g.gain, at, vol, 0.003, at + 0.06);
    this.playVoice(v);
  }

  /** Серия щелчков громкости (трещотка, цепь, молоток): `times` — смещения, `vols` — громкости, `len` — длина щелчка. */
  private clicks(p: AudioParam, at: number, times: number[], vols: number[], len: number) {
    p.setValueAtTime(0, at);
    times.forEach((dt, i) => {
      const t = at + dt;
      p.setValueAtTime(vols[i], t);
      p.exponentialRampToValueAtTime(0.0001, t + len);
      p.setValueAtTime(0, t + len + 0.001);
    });
  }

  /** Звук мастерской издалека. */
  private shop(at: number, kind: ShopSound) {
    this.shopLog.push(kind);
    const far = this.farBus!;
    const r = this.rand;
    const ping = (v: Voice, f: number, vol: number, decay: number, t = at) => {
      const g = this.gain(v, v.fade);
      this.osc(v, 'sine', f, g);
      this.env(g.gain, t, vol, 0.003, t + decay);
    };
    let v: Voice;
    switch (kind) {
      case 'clink': // гаечный ключ упал на бетон: два неровных звона
      case 'clank': {
        const base = kind === 'clink' ? 2300 + r() * 300 : 1150 + r() * 150;
        v = this.openVoice(at, at + 1, far);
        ping(v, base, 0.025, 0.8);
        ping(v, base * 1.53, 0.012, 0.45);
        if (kind === 'clank') ping(v, base * 0.5, 0.02, 0.3);
        ping(v, base * 1.07, 0.012, 0.5, at + 0.16 + r() * 0.08); // отскок
        break;
      }
      case 'ratchet':
      case 'chain':
      case 'hammer': {
        const n = kind === 'hammer' ? 2 + Math.floor(r() * 2) : kind === 'ratchet' ? 6 + Math.floor(r() * 4) : 10 + Math.floor(r() * 6);
        const times: number[] = [];
        let t = 0;
        for (let i = 0; i < n; i++) {
          times.push(t);
          t += kind === 'hammer' ? 0.32 + r() * 0.06 : kind === 'ratchet' ? 0.045 : 0.02 + r() * 0.05;
        }
        const vols = times.map(() => (kind === 'chain' ? 0.02 + r() * 0.03 : kind === 'hammer' ? 0.06 : 0.035));
        const len = kind === 'hammer' ? 0.08 : 0.018;
        v = this.openVoice(at, at + t + 0.15, far);
        const g = this.gain(v, v.fade);
        const freq = kind === 'hammer' ? 850 : kind === 'ratchet' ? 3000 : 4200;
        this.noiseSrc(v, this.filter(v, 'bandpass', freq, kind === 'hammer' ? 3 : 5, g));
        this.clicks(g.gain, at, times, vols, len);
        break;
      }
      case 'hiss': // пневмопистолет
      case 'steam': {
        const dur = kind === 'hiss' ? 0.8 : 1.6;
        v = this.openVoice(at, at + dur + 0.05, far);
        const g = this.gain(v, v.fade);
        this.noiseSrc(v, this.filter(v, kind === 'hiss' ? 'bandpass' : 'highpass', kind === 'hiss' ? 6000 : 4000, 0.8, g));
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.02, at + 0.12);
        g.gain.setValueAtTime(0.02, at + dur * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        break;
      }
      case 'creak': {
        // Стрела крана поворачивается: пила, медленно ползущая вверх, через узкую полосу.
        v = this.openVoice(at, at + 1.1, far);
        const g = this.gain(v, v.fade);
        const o = this.osc(v, 'sawtooth', 90, this.filter(v, 'bandpass', 700, 6, g));
        o.frequency.setValueAtTime(85 + r() * 20, at);
        o.frequency.linearRampToValueAtTime(125 + r() * 30, at + 0.95);
        this.env(g.gain, at, 0.014, 0.15, at + 1);
        break;
      }
      case 'press': {
        // Пресс: глухой удар и короткий выдох.
        v = this.openVoice(at, at + 0.6, far);
        const g = this.gain(v, v.fade);
        const o = this.osc(v, 'sine', 72, g);
        o.frequency.setValueAtTime(72, at);
        o.frequency.exponentialRampToValueAtTime(38, at + 0.3);
        this.env(g.gain, at, 0.09, 0.006, at + 0.45);
        const gn = this.gain(v, v.fade);
        this.noiseSrc(v, this.filter(v, 'bandpass', 320, 1.2, gn));
        this.env(gn.gain, at, 0.03, 0.005, at + 0.2);
        break;
      }
    }
    this.playVoice(v);
  }

  /** Щелчок эфира: короткий импульс громкости шума выше 3 кГц (узлы не создаются). */
  private crackle(at: number) {
    const g = this.crackleGain!.gain;
    g.setValueAtTime(0.004 + this.rand() * 0.012, at);
    g.exponentialRampToValueAtTime(0.0001, at + 0.006 + this.rand() * 0.01);
    g.setValueAtTime(0, at + 0.02);
  }

  private stepDur(m: MoodSpec) {
    return 60 / m.bpm / 2;
  }

  /** Разложить события на LOOKAHEAD секунд вперёд от текущего времени контекста. */
  tick() {
    const ctx = this.ctx;
    if (!ctx || !this.playing || ctx.state !== 'running') return;
    const until = ctx.currentTime + LOOKAHEAD;
    const m = MOODS[this.mood];
    const sd = this.stepDur(m);
    while (this.nextStep < until) {
      const s = this.step;
      // «Кач»: вторая восьмая каждой доли чуть запаздывает.
      const at = this.nextStep + (s % 2 ? m.beat.swing * sd * 0.33 : 0);
      if (s === 0 && this.bar % m.bars === 0) {
        this.chordIndex = (this.chordIndex + 1) % m.chords.length;
        const attack = this.transitionAttack || 0.02;
        this.transitionAttack = 0;
        this.keys(at, m.chords[this.chordIndex].notes, m.bars * STEPS * sd + 0.6, attack);
        this.chordCount++;
      }
      const chord = m.chords[Math.max(0, this.chordIndex)];
      if (m.bass.steps.includes(s)) {
        const next = m.bass.steps.find((x) => x > s) ?? STEPS;
        this.bassNote(at, chord.bass, (next - s) * sd * 0.9);
      }
      const [kv, sv, hv] = m.beat.vol;
      if (m.beat.kick[s]) this.kick(at, kv);
      if (m.beat.snare[s]) this.snare(at, sv, m.beat.snareFreq);
      if (m.beat.hat[s]) this.hat(at, hv * (s % 2 ? 0.7 : 1));
      if (this.rand() < m.lead.chance) this.lead(at, m.lead.notes[Math.floor(this.rand() * m.lead.notes.length)], sd * (2 + Math.floor(this.rand() * 3)));
      this.nextStep += sd;
      this.step = (s + 1) % STEPS;
      if (this.step === 0) this.bar++;
    }
    while (this.nextCrackle < until) {
      this.crackle(this.nextCrackle);
      this.nextCrackle += 0.04 + this.rand() * m.air.crackle * 2;
    }
    while (this.nextShop < until) {
      this.shop(this.nextShop, m.shop.kinds[Math.floor(this.rand() * m.shop.kinds.length)]);
      this.nextShop += m.shop.min + this.rand() * m.shop.range;
    }
  }

  /** Запустить (или продолжить): эфир «настраивается», музыка плавно появляется за 3 с. Звать после касания. */
  start(ctx: Ctx, interval = true) {
    // Новый контекст (старый закрыла система — iOS после сворачивания): граф старого мёртв, строим заново.
    if (this.ctx !== ctx) {
      this.reset();
      this.build(ctx);
    }
    if (this.playing) return;
    this.playing = true;
    const now = ctx.currentTime;
    this.nextStep = Math.max(this.nextStep, now + 0.1);
    this.nextCrackle = Math.max(this.nextCrackle, now + 0.2);
    this.nextShop = Math.max(this.nextShop, now + 5 + this.rand() * 6);
    const g = this.master!.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(MUSIC_VOLUME * this.level, now + FADE_IN);
    this.tuneAir(now);
    this.tick();
    if (interval && !this.timer) this.timer = setInterval(() => this.tick(), 250);
  }

  /** Шорох эфира на миг громче и возвращается — радио ловит волну. */
  private tuneAir(now: number) {
    const spec = MOODS[this.mood].air;
    const p = this.airGain!.gain;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(spec.vol * 4, now + 0.5);
    p.linearRampToValueAtTime(spec.vol, now + MOOD_FADE);
  }

  /** Остановить с затуханием (сворачивание, выключение музыки). Граф остаётся — продолжим без новых постоянных узлов. */
  stop(fade = 0.6) {
    if (!this.ctx || !this.playing) return;
    this.playing = false;
    const now = this.ctx.currentTime;
    const g = this.master!.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + fade);
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Забыть граф (контекст закрыт): таймер, голоса, счётчики, расписание — с нуля. Настроение и громкость остаются. */
  reset() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.playing = false;
    this.ctx = null;
    this.master = this.duckGain = this.dry = this.reverbSend = this.keysBus = this.farBus = null;
    this.radioLp = this.airBp = null;
    this.airGain = this.crackleGain = this.humGain = this.humDepth = null;
    this.humLfo = null;
    this.humOscs = [];
    this.noise = null;
    this.voices.clear();
    this.liveNodes = 0;
    this.persistentNodes = 0;
    this.nextStep = this.nextCrackle = this.nextShop = 0;
    this.step = this.bar = 0;
    this.chordIndex = -1;
    this.transitionAttack = 0;
  }

  /** Громкость из настроек (0–1): плавно за 0,15 с, если музыка играет. */
  setLevel(v: number) {
    this.level = Math.max(0, Math.min(1, v));
    if (!this.ctx || !this.playing || !this.master) return;
    const now = this.ctx.currentTime;
    const g = this.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(MUSIC_VOLUME * this.level, now + 0.15);
  }

  getLevel() {
    return this.level;
  }

  /** На экране победы музыка мягко приглушается. */
  duck(seconds = 2) {
    if (!this.ctx || !this.duckGain) return;
    const now = this.ctx.currentTime;
    const g = this.duckGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.3, now + 0.3);
    g.setValueAtTime(0.3, now + seconds);
    g.linearRampToValueAtTime(1, now + seconds + 1.2);
  }

  /** Плавно (за MOOD_FADE) довести параметр от текущего значения до нового — без скачка и щелчка. */
  private glide(p: AudioParam, value: number, now: number) {
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(value, now + MOOD_FADE);
  }

  /**
   * Настроение мира: «garage», «scrapyard», «factory». Кроссфейд за MOOD_FADE: фильтры, эфир и гул плавно
   * меняются, звучащие голоса затухают, запланированные на будущее снимаются, бит и аккорды нового настроения
   * начинаются сразу (первый аккорд — с атакой длиной в кроссфейд), эфир на миг шумит — радио перестраивают.
   * Повторный вызов с тем же настроением ничего не делает.
   */
  setMood(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    this.chordIndex = -1;
    this.step = this.bar = 0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const spec = MOODS[mood];
    this.glide(this.radioLp!.frequency, spec.radio, now);
    this.glide(this.airBp!.frequency, spec.air.freq, now);
    this.glide(this.humGain!.gain, spec.hum.vol, now);
    this.glide(this.humDepth!.gain, spec.hum.depth, now);
    if (spec.hum.freq) this.humOscs.forEach((o, i) => this.glide(o.frequency, spec.hum.freq * (i + 1), now));
    if (spec.hum.pulse) this.glide(this.humLfo!.frequency, spec.hum.pulse, now);
    this.tuneAir(now);
    const stopAt = now + MOOD_FADE + 0.05;
    for (const v of this.voices) {
      if (v.fading) continue;
      v.fading = true;
      // Ещё не зазвучавшие голоса (бит и аккорды на будущие доли) снимаем сразу — два ритма не наложатся.
      if (v.at > now + 0.02) {
        v.end = v.at + 0.01;
        for (const s of v.sources) s.stop(v.end);
        continue;
      }
      v.fade.gain.setValueAtTime(1, now);
      v.fade.gain.linearRampToValueAtTime(0, now + MOOD_FADE);
      if (stopAt < v.end) {
        v.end = stopAt;
        for (const s of v.sources) s.stop(stopAt);
      }
    }
    this.nextStep = now + 0.05;
    this.transitionAttack = MOOD_FADE * 0.6;
    this.nextShop = now + spec.shop.min * 0.5 + this.rand() * spec.shop.range * 0.5;
    this.tick();
  }

  getMood() {
    return this.mood;
  }
}

export const music = new GarageRadio();
