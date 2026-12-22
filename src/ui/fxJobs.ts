// Фоновые анимации уровня (сборка 69). Модель меняется сразу, анимация её догоняет и ввод не блокирует. Одна задача —
// всё, что рисует один ход (полёт, слияние, доставка): её можно в любой момент довести до конца (finish), и экран
// окажется ровно таким, как модель. Каких полок касается задача — shelves: тронул такую полку — задача завершается.

import type Phaser from 'phaser';

export class FxJob {
  private tweens: Phaser.Tweens.Tween[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];
  private temps: Phaser.GameObjects.GameObject[] = [];
  private cues: (() => void)[] = [];
  over = false;

  /**
   * settle — поставить экран в конечное положение: зовётся ровно один раз, сама задача закончилась или её оборвали
   * (quiet — без эффектов и продолжений: отмена хода всё равно перерисует полки). ended — сообщить сцене.
   */
  constructor(
    private readonly scene: Phaser.Scene,
    readonly kind: 'shelf' | 'order',
    readonly shelves: Set<number>,
    private readonly settle: (quiet: boolean) => void,
    private readonly ended: (job: FxJob, natural: boolean) => void,
  ) {}

  tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
    if (!this.over) this.tweens.push(this.scene.tweens.add(cfg));
  }

  counter(cfg: Phaser.Types.Tweens.NumberTweenBuilderConfig) {
    if (!this.over) this.tweens.push(this.scene.tweens.addCounter(cfg));
  }

  after(ms: number, fn: () => void) {
    if (!this.over) this.timers.push(this.scene.time.delayedCall(ms, fn));
  }

  /**
   * Шаг, который должен случиться в любом случае (звук слияния, вспышка, деталь дошла до бланка): вовремя — когда позовут
   * вернувшуюся функцию, или при обрыве задачи — все оставшиеся шаги по порядку, в котором их объявили.
   */
  step(fn: () => void): () => void {
    const run = () => {
      const i = this.cues.indexOf(run);
      if (i < 0) return;
      this.cues.splice(i, 1);
      fn();
    };
    this.cues.push(run);
    return run;
  }

  /** Шаг (step) через ms. */
  cue(ms: number, fn: () => void) {
    this.after(ms, this.step(fn));
  }

  /** Временный объект задачи — исчезнет вместе с ней. */
  temp<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.temps.push(o);
    return o;
  }

  /** Отдать временный объект дальше (деталь, которая полетит в заказ уже в другой задаче). */
  release(o: Phaser.GameObjects.GameObject) {
    this.temps = this.temps.filter((x) => x !== o);
  }

  /** Анимация доиграла сама. */
  end() {
    this.close(true, false);
  }

  /** Мгновенно довести до конца. */
  finish(quiet = false) {
    this.close(false, quiet);
  }

  private close(natural: boolean, quiet: boolean) {
    if (this.over) return;
    // Сначала — эффекты, которые ещё не прозвучали: им нужны живые объекты задачи.
    if (!quiet) for (const c of this.cues.slice()) c();
    this.over = true;
    for (const t of this.tweens) t.remove();
    for (const t of this.timers) t.remove(false);
    this.settle(quiet);
    for (const o of this.temps) o.destroy();
    this.tweens = [];
    this.timers = [];
    this.temps = [];
    this.cues = [];
    this.ended(this, natural);
  }
}

/** Картинка детали на полке — что о ней нужно проверке. */
export interface SpriteLike {
  x: number;
  y: number;
  active: boolean;
  visible: boolean;
  texture: { key: string };
}

/**
 * Совпадают ли картинки на полках с моделью: число — всегда, место и вид — у полок, где сейчас ничего не движется
 * (resting); на полке — не больше одной анимации. Пустой список — всё сходится. Чистая функция: проверка в dev-сборке и в тестах.
 */
export function syncErrors(
  shelves: string[],
  cols: SpriteLike[][],
  o: { slot: (i: number, k: number) => { x: number; y: number }; key: (piece: string) => string; cap: (i: number) => number; resting: (i: number) => boolean; jobs: (i: number) => number; held: number | null },
): string[] {
  const out: string[] = [];
  if (cols.length !== shelves.length) out.push(`полок ${cols.length} вместо ${shelves.length}`);
  const seen = new Set<SpriteLike>();
  shelves.forEach((sh, i) => {
    const col = cols[i] ?? [];
    // Полку анимирует не больше одной задачи, а группу в руке — ни одна: иначе они тянут картинки в разные стороны.
    const n = o.jobs(i);
    if (n > (i === o.held ? 0 : 1)) out.push(`полка ${i}: анимаций ${n}${i === o.held ? ', а группа в руке' : ''}`);
    if (sh.length > o.cap(i)) out.push(`полка ${i}: ${sh.length} деталей при вместимости ${o.cap(i)}`);
    if (col.length !== sh.length) return void out.push(`полка ${i}: картинок ${col.length}, деталей ${sh.length}`);
    col.forEach((img, k) => {
      const at = `полка ${i}, место ${k}`;
      if (!img?.active) return void out.push(`${at}: картинки нет`);
      if (seen.has(img)) out.push(`${at}: одна картинка на двух местах`);
      seen.add(img);
      if (!o.resting(i)) return;
      const p = o.slot(i, k);
      if (Math.hypot(img.x - p.x, img.y - p.y) > 1.5) out.push(`${at}: картинка в ${Math.round(img.x)},${Math.round(img.y)} вместо ${Math.round(p.x)},${Math.round(p.y)}`);
      if (!img.visible) out.push(`${at}: картинка скрыта`);
      if (img.texture.key !== o.key(sh[k])) out.push(`${at}: нарисовано ${img.texture.key} вместо ${o.key(sh[k])}`);
    });
  });
  return out;
}
