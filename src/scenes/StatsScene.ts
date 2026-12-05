// Экран «Статистика»: сводка по уровням и кнопка «Скопировать» для плейтеста.

import Phaser from 'phaser';
import { LEVELS } from '../levels/index';
import { sfx } from '../audio';
import { Account } from '../cloud/account';
import { fmtTime, loadLog, resetAll, statsText, summarize } from '../storage';
import { addBackground, Button, text } from '../ui/draw';
import { isolateFromGame } from '../ui/domIsolation';
import { stretchLayout } from '../ui/viewport';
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
    addBackground(this);
    this.cameras.main.fadeIn(200, 34, 21, 13);

    new Button(this, 90, b.top + 100, { w: 120, h: 120, icon: 'back', onClick: () => this.back() });
    text(this, W / 2, b.top + 100, 'Статистика', 70, C.text, true, { w: W - 360 });

    const log = loadLog();
    const rows = summarize(log, LEVELS.length);
    const passed = rows.filter((r) => r.wins > 0).length;
    const totalMs = rows.reduce((s, r) => s + r.timeMs, 0);
    const attempts = rows.reduce((s, r) => s + r.attempts, 0);

    text(this, W / 2, 250, `Пройдено: ${passed} из ${LEVELS.length}`, 56);
    text(this, W / 2, 325, `Попыток: ${attempts}   Время: ${fmtTime(totalMs)}`, 40, C.textDim, false);

    // Таблица на бумажном листе.
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(W / 2 - 470 + 6, 400 + 12, 940, 900, 24);
    g.fillStyle(C.paper, 1);
    g.fillRoundedRect(W / 2 - 470, 400, 940, 900, 24);
    const header = 'Ур Попыт Побед Звёзды  Время Помощь';
    const lines = rows.map((r) => {
      const stars = r.wins ? '★'.repeat(r.bestStars) + '·'.repeat(3 - r.bestStars) : r.skipped ? 'проп.' : '···';
      const help = r.hints + r.extras + r.eased + r.magnets;
      return `${String(r.level).padStart(2)} ${String(r.attempts).padStart(5)} ${String(r.wins).padStart(5)} ${stars.padStart(6)} ${fmtTime(r.timeMs).padStart(6)} ${String(help || '·').padStart(6)}`;
    });
    this.add
      .text(W / 2, 440, [header, ...lines].join('\n'), {
        fontFamily: MONO,
        fontSize: '40px',
        color: C.ink,
        lineSpacing: 30,
      })
      .setOrigin(0.5, 0);
    text(this, W / 2, 1345, 'Помощь — подсказки, магнит, «+5 ходов» и облегчение', 30, C.textDim, false);

    const status = text(this, W / 2, b.bottom - 340, '', 38, C.textDim, false);
    new Button(this, W / 2, b.bottom - 450, {
      w: 640,
      h: 150,
      icon: 'copy',
      label: 'Скопировать',
      primary: true,
      onClick: async () => {
        const str = statsText(LEVELS.length, navigator.userAgent, Account.user ? 'аккаунт (облако)' : 'гость');
        const ok = await copyText(str);
        status.setText(ok ? 'Скопировано — отправь в чат плейтеста' : 'Не получилось — скопируй текст вручную');
        if (!ok) showTextFallback(str);
        sfx.tap();
      },
    });

    new Button(this, W / 2, b.bottom - 200, {
      w: 520,
      h: 110,
      icon: 'trash',
      label: 'Сбросить всё',
      fontSize: 38,
      onClick: () => {
        if (!this.confirmReset) {
          this.confirmReset = true;
          status.setText('Нажми ещё раз, чтобы стереть прогресс и статистику');
          return;
        }
        resetAll();
        this.scene.restart();
      },
    }).setAlpha(0.85);
  }

  private back() {
    sfx.tap();
    this.scene.start('Menu');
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
  btn.textContent = 'Закрыть';
  btn.style.cssText = 'font:bold 18px sans-serif;padding:14px;border:0;border-radius:12px;background:#ff9f43;';
  btn.onclick = () => wrap.remove();
  isolateFromGame(wrap);
  wrap.append(ta, btn);
  document.body.appendChild(wrap);
  ta.focus();
  ta.select();
}
