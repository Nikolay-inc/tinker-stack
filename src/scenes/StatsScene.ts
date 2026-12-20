// Экран «Статистика»: сводка по уровням и кнопка «Скопировать» для плейтеста.

import Phaser from 'phaser';
import { LEVELS } from '../levels/index';
import { sfx } from '../audio';
import { Account } from '../cloud/account';
import { fmtTime, loadLog, loadProgress, progressSummary, resetAll, statsText, summarize } from '../storage';
import { addBackground, Button, text } from '../ui/draw';
import { addLevelBackground } from '../ui/artLevel';
import { TAB_BG_DIM, TAB_BG_LIFT } from '../ui/meta';
import { steelWindows } from '../ui/steelPlate';
import { richText } from '../ui/currency';
import { isolateFromGame } from '../ui/domIsolation';
import { stretchLayout } from '../ui/viewport';
import { t } from '../i18n';
import { setFitted } from '../ui/UIText';

/** Строка статуса под кнопкой: длинный перевод — в 2 строки и мельче. */
const STATUS_FIT = { w: W - 120, lines: 2, size: 38, bold: false };
import { C, MONO, W } from '../ui/theme';

export class StatsScene extends Phaser.Scene {
  private confirmReset = false;

  constructor() {
    super('Stats');
  }

  create() {
    this.confirmReset = false;
    // Высокий экран: «Назад» и заголовок — к верху безопасной зоны, кнопки — к низу.
    const b = stretchLayout(this, 200);
    // Лист с таблицей почти во всю ширину — декору места нет (прячется).
    // Рисованная графика (10Б) — фон гаража, как у экранов с вкладками; иначе — стена в коде.
    if (!(steelWindows() && addLevelBackground(this, 'garage', TAB_BG_DIM, TAB_BG_LIFT))) addBackground(this, { field: () => ({ left: W / 2 - 480, right: W / 2 + 480 }) });
    this.cameras.main.fadeIn(200, 34, 21, 13);

    new Button(this, 90, b.top + 100, { w: 120, h: 120, icon: 'back', onClick: () => this.back() });
    text(this, W / 2, b.top + 100, t('btn_stats'), 70, C.text, true, { w: W - 360 });

    // Сводка (пройдено, звёзды, пропуски) — из прогресса; лог — для попыток, времени и таблицы плейтеста.
    const log = loadLog();
    const progress = loadProgress();
    const rows = summarize(log, LEVELS.length, progress);
    const sum = progressSummary(progress, LEVELS.length);
    const totalMs = rows.reduce((s, r) => s + r.timeMs, 0);
    const attempts = rows.reduce((s, r) => s + r.attempts, 0);

    text(this, W / 2, 230, t('stats_passed', { n: sum.passed, total: LEVELS.length }), 56, C.text, true, { w: W - 120 });
    richText(this, W / 2, 290, t('stats_stars', { n: sum.stars, total: sum.maxStars, skipped: sum.skipped }), 36, C.text, false, W - 120);
    text(this, W / 2, 345, t('stats_attempts', { n: attempts, time: fmtTime(totalMs) }), 40, C.textDim, false, { w: W - 120 });

    // Таблица на бумажном листе.
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(W / 2 - 470 + 6, 400 + 12, 940, 900, 24);
    g.fillStyle(C.paper, 1);
    g.fillRoundedRect(W / 2 - 470, 400, 940, 900, 24);
    const header = t('stats_header');
    const lines = rows.map((r) => {
      const stars = r.bestStars > 0 ? '★'.repeat(r.bestStars) + '·'.repeat(3 - r.bestStars) : r.skipped ? t('stats_skipped') : '···';
      const help = r.hints + r.extras + r.eased + r.magnets;
      return `${String(r.level).padStart(2)} ${String(r.attempts).padStart(5)} ${String(r.wins).padStart(5)} ${stars.padStart(6)} ${fmtTime(r.timeMs).padStart(6)} ${String(help || '·').padStart(6)}`;
    });
    // Заголовок — над таблицей; строки прокручиваются внутри листа (уровней больше, чем помещается) пальцем и колесом.
    const style = { fontFamily: MONO, fontSize: '40px', color: C.ink, lineSpacing: 30 };
    const head = this.add.text(W / 2, 430, header, style).setOrigin(0.5, 0);
    const body = this.add.text(W / 2, 500, lines.join('\n'), style).setOrigin(0.5, 0);
    // Длинный заголовок на другом языке — таблица целиком уменьшается под ширину листа.
    const k = Math.min(1, 900 / Math.max(head.width, body.width));
    head.setScale(k);
    body.setScale(k).setY(430 + head.height * k + 16);
    const top = body.y;
    const bottom = 1280;
    const mask = this.make.graphics({}, false);
    mask.fillRect(W / 2 - 470, top - 4, 940, bottom - top + 4);
    body.setMask(mask.createGeometryMask());
    // Прокручиваемая таблица: видна только внутри листа (ui-check не считает её налезание на соседей).
    body.setData('uiScroll', true);
    const minY = Math.min(top, bottom - body.height * k);
    const scrollTo = (y: number) => body.setY(Phaser.Math.Clamp(y, minY, top));
    let drag: { y: number; from: number } | null = null;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.worldY > top && p.worldY < bottom) drag = { y: p.worldY, from: body.y };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => drag && p.isDown && scrollTo(drag.from + p.worldY - drag.y));
    this.input.on('pointerup', () => (drag = null));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => scrollTo(body.y - dy));
    text(this, W / 2, 1350, t('stats_help_note'), 34, C.textDim, false, { w: W - 120, lines: 2 });

    const status = text(this, W / 2, b.bottom - 340, '', 38, C.textDim, false);
    new Button(this, W / 2, b.bottom - 450, {
      w: 640,
      h: 150,
      icon: 'copy',
      label: t('btn_copy'),
      primary: true,
      onClick: async () => {
        const str = statsText(LEVELS.length, navigator.userAgent, Account.user ? t('stats_account_cloud') : t('stats_guest'));
        const ok = await copyText(str);
        setFitted(status, ok ? t('stats_copied') : t('stats_copy_failed'), STATUS_FIT);
        if (!ok) showTextFallback(str);
        sfx.tap();
      },
    });

    new Button(this, W / 2, b.bottom - 200, {
      w: 520,
      h: 110,
      icon: 'trash',
      label: t('btn_reset'),
      fontSize: 38,
      onClick: () => {
        if (!this.confirmReset) {
          this.confirmReset = true;
          setFitted(status, t('stats_reset_confirm'), STATUS_FIT);
          return;
        }
        resetAll();
        this.scene.restart();
      },
    }).setAlpha(0.85);
  }

  private back() {
    sfx.tap();
    this.scene.start('Profile');
  }
}

async function copyText(str: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(str);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Если буфер обмена недоступен — показываем текст поверх игры, чтобы скопировать руками. */
function showTextFallback(str: string) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:0;background:rgba(20,12,6,.92);z-index:10;display:flex;flex-direction:column;padding:16px;gap:12px;';
  const ta = document.createElement('textarea');
  ta.value = str;
  ta.readOnly = true;
  ta.style.cssText = 'flex:1;font:12px monospace;background:#f6e7c6;color:#4a2f1d;border:0;border-radius:12px;padding:12px;';
  const btn = document.createElement('button');
  btn.textContent = t('close');
  btn.style.cssText = 'font:bold 18px sans-serif;padding:14px;border:0;border-radius:12px;background:#ff9f43;';
  btn.onclick = () => wrap.remove();
  isolateFromGame(wrap);
  wrap.append(ta, btn);
  document.body.appendChild(wrap);
  ta.focus();
  ta.select();
}
