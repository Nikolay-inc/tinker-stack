// Редактор уровней — только для разработки: открывается по ?editor=1 при npm run dev (по образцу редактора Glowtrail).
// В сборку не попадает: main.ts подключает его через import.meta.env.DEV (Vite вырезает ветку).
//
// Расставить детали по полкам (палитра: 5 цветов × гайка/шестерёнка/колесо, ластик), задать заказ, лимит
// (минимум по решателю + запас), магнит и обучение; «Проверить решателем» — ошибки уровня, минимум ходов,
// с магнитом, ширина решений, старт, безопасное начало, соответствие месту плана и само решение по ходам;
// «Экспорт JSON» — готовый файл уровня (пороги звёзд и облегчение посчитаны) в буфер; «Загрузить» — уровень игры
// или вставленный JSON. Обычный HTML поверх игры; черновик хранится в localStorage.

import type Phaser from 'phaser';
import { analyzeLevel, fmtPaths } from '../core/difficulty';
import { easeSteps } from '../core/ease';
import { initialState, starThresholds } from '../core/game';
import { colorBalance, formatLevelJson, parseLevel, validateLevel, type LevelJson } from '../core/level';
import { parsePiece, pieceName } from '../core/pieces';
import { solve } from '../core/solver';
import { COLORS, CAPACITY, type Action, type Level, type Tutorial } from '../core/types';
import { CURVE, slotOf } from '../levels/curve';
import { LEVELS } from '../levels/index';
import { misfit } from '../levels/pickRules';
import { pieceKey } from '../ui/draw';

interface Draft {
  /** Номер места в плане (1–90): по нему — проверка плана и название-заготовка. */
  num: number;
  name: string;
  /** Полки снизу вверх, детали в записи JSON («r1»). */
  shelves: string[][];
  order: { piece: string; count: number }[];
  /** С лимитом ходов: лимит = минимум по решателю + запас. */
  limit: boolean;
  reserve: number;
  magnet: boolean;
  tutorial: Tutorial;
}

const STORE_KEY = 'tinker-stack.editor';
const RANK_RU = ['', 'гайка', 'шестерёнка', 'колесо'];
/** Цвет по роду: гайка и шестерёнка — «красная», колесо — «красное». */
const COLOR_RU: Record<string, [string, string]> = { r: ['красная', 'красное'], b: ['синяя', 'синее'], y: ['жёлтая', 'жёлтое'], g: ['зелёная', 'зелёное'], p: ['фиолетовая', 'фиолетовое'] };
const pieceRu = (c: string, r: number) => `${COLOR_RU[c][r === 3 ? 1 : 0]} ${RANK_RU[r]}`;
const ERASE = '×';

function emptyDraft(): Draft {
  return { num: 11, name: slotOf(11)!.name, shelves: [[], [], [], [], [], []], order: [{ piece: 'r2', count: 1 }], limit: true, reserve: 4, magnet: true, tutorial: null };
}

function fromJson(num: number, j: LevelJson): Draft {
  const level = parseLevel(num, j);
  const min = solve(initialState(level), { magnet: false });
  return {
    num,
    name: j.name,
    shelves: j.shelves.map((s) => s.slice()),
    order: Object.entries(j.order).map(([piece, count]) => ({ piece, count })),
    limit: j.moves !== null,
    reserve: j.moves !== null && min.solvable ? j.moves - min.minMoves : 4,
    magnet: j.magnet ?? true,
    tutorial: j.tutorial ?? null,
  };
}

function levelOf(d: Draft, moves: number | null = null): Level {
  return parseLevel(d.num, {
    name: d.name,
    shelves: d.shelves,
    order: Object.fromEntries(d.order.map((o) => [o.piece, o.count])),
    moves,
    stars: moves === null ? null : starThresholds(d.reserve),
    tutorial: d.tutorial,
    magnet: d.magnet,
  });
}

const CSS = `
.tse{position:fixed;inset:0;z-index:50;overflow:auto;background:#1d130c;color:#f2e3b0;font:16px "Trebuchet MS",system-ui,sans-serif;padding:16px}
.tse h1{font:22px "Russo One",system-ui,sans-serif;margin:0 0 10px}
.tse h2{font-size:17px;margin:14px 0 6px;color:#ffb36b}
.tse .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}
.tse button,.tse select,.tse input{font:inherit;color:#f2e3b0;background:#3a2418;border:2px solid #6b4a32;border-radius:10px;padding:5px 9px}
.tse button{cursor:pointer}
.tse button.on{outline:3px solid #ffb36b}
.tse button.primary{background:#ff9f43;color:#2a1405;border-color:#ffc27a}
.tse input[type=number]{width:64px}
.tse input[type=checkbox]{width:auto}
.tse .wrap{display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start}
.tse .rack{background:#2b1a11;border-radius:14px;padding:8px;display:flex;flex-direction:column;gap:6px}
.tse .shelf{display:flex;gap:4px;align-items:center;border-bottom:6px solid #8a5a36;padding:2px 4px}
.tse .shelf .n{width:22px;color:#a08060;font-size:13px}
.tse .slot{width:54px;height:54px;border-radius:10px;border:2px dashed #5b4030;background:transparent;padding:0;display:flex;align-items:center;justify-content:center}
.tse .slot.full{border:2px solid transparent;background:#3a2418}
.tse .slot img,.tse .tool img{width:46px;height:46px;pointer-events:none}
.tse .tool{width:58px;height:58px;padding:2px;display:flex;align-items:center;justify-content:center}
.tse pre{background:#2b1a11;border-radius:12px;padding:10px;white-space:pre-wrap;max-width:640px;font:13px Menlo,monospace}
.tse textarea{width:min(640px,100%);height:160px;background:#2b1a11;color:#f2e3b0;border-radius:12px;border:2px solid #6b4a32;font:13px Menlo,monospace}
.tse .muted{color:#a08060;font-size:14px}
`;

export function startEditor(game: Phaser.Game) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.className = 'tse';
  document.body.appendChild(root);

  let draft: Draft = emptyDraft();
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) draft = { ...emptyDraft(), ...(JSON.parse(saved) as Draft) };
  } catch {
    /* черновика нет */
  }
  let tool = 'r1';
  let report = '';
  let loadOpen = false;

  const save = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(draft));
    } catch {
      /* без сохранения */
    }
  };
  const icons = new Map<string, string>();
  const icon = (p: string) => {
    if (!icons.has(p)) icons.set(p, game.textures.getBase64(pieceKey(parsePiece(p))));
    return icons.get(p)!;
  };
  const el = <T extends HTMLElement = HTMLElement>(tag: string, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): T => {
    const e = Object.assign(document.createElement(tag), props) as T;
    e.append(...kids);
    return e;
  };
  const btn = (label: string, onClick: () => void, cls = '') => el('button', { className: cls, onclick: onClick, textContent: label });
  const update = (f: () => void) => {
    f();
    save();
    render();
  };

  /** Тап по месту полки: пустое — положить выбранную деталь в конец полки, занятое — заменить или стереть ластиком. */
  function tapSlot(shelf: number, i: number) {
    update(() => {
      const s = draft.shelves[shelf];
      if (i < s.length) {
        if (tool === ERASE) s.splice(i, 1);
        else s[i] = tool;
      } else if (tool !== ERASE && s.length < CAPACITY) s.push(tool);
      report = '';
    });
  }

  function check() {
    const t0 = performance.now();
    const out: string[] = [];
    let level: Level;
    try {
      level = levelOf(draft);
    } catch (e) {
      report = `Ошибка: ${(e as Error).message}`;
      return render();
    }
    const errs = validateLevel({ ...level, stars: null, moves: null });
    if (errs.length) out.push('Ошибки уровня:', ...errs.map((x) => `  ✗ ${x}`), '');
    out.push('Баланс по цветам (гаек, шестерёнок, колёс на старте → в заказе шестерёнок, колёс):');
    for (const b of colorBalance(level)) out.push(`  ${b.color}: ${b.start.join(', ')} → ${b.order.join(', ')}`);
    const plain = solve(initialState(level), { magnet: false });
    if (!plain.solvable) {
      out.push('', plain.capped ? '✗ Решатель упёрся в лимит перебора' : '✗ НЕ РЕШАЕТСЯ');
      report = out.join('\n');
      return render();
    }
    const moves = draft.limit ? plain.minMoves + draft.reserve : null;
    const m = analyzeLevel(levelOf(draft, moves), { safeDepth: slotOf(draft.num)?.safe ?? 2 })!;
    const stars = moves === null ? null : starThresholds(draft.reserve);
    out.push(
      '',
      `Минимум ходов: ${m.minMoves}${draft.magnet ? `, с магнитом ${m.magnetMin}` : ''}`,
      `Лимит: ${moves ?? 'без лимита'}${stars ? ` (запас ${draft.reserve}, звёзды 2★ от ${stars.two}, 3★ от ${stars.three} оставшихся ходов)` : ''}`,
      `Решений (кратчайших): ${fmtPaths(m.paths)}`,
      `На старте ходов: ${m.firstMoves}, не портят уровень: ${m.goodFirst}`,
      `Безопасное начало: ${m.safeMoves} хода (проверено до ${slotOf(draft.num)?.safe ?? 2})`,
      `Состояний: ${m.states}, ${Math.round(performance.now() - t0)} мс`,
    );
    const slot = slotOf(draft.num);
    if (slot) {
      const why = misfit(slot, { id: '', level: { moves, stars, magnet: draft.magnet, order: Object.fromEntries(draft.order.map((o) => [o.piece, o.count])), shelves: draft.shelves }, metrics: m }, null);
      out.push('', `План, место ${slot.num} (${slot.name}, ${slot.role}): цель ${slot.target} ходов, полок ${slot.shelves.join('–')}, цветов ${slot.colors.join('–')}, позиций ${slot.positions.join('–')}, запас ${slot.reserve?.join('–') ?? '∞'}`);
      out.push(why ? `  ✗ не подходит: ${why}` : '  ✓ подходит месту плана');
    }
    out.push('', 'Решение (полки снизу вверх, с 1):', '  ' + plain.path.map(moveText).join(', '));
    report = out.join('\n');
    render();
  }

  const moveText = (a: Action) =>
    a.kind === 'move' ? `${a.from + 1}→${a.to + 1}` : a.kind === 'magnet' ? `магнит ${a.shelf + 1}` : a.kind === 'key' ? `ключ ${a.shelf + 1}` : a.kind === 'stash' ? `${a.from + 1}→запас` : `запас→${a.to + 1}`;

  function fullJson(): string {
    const level = levelOf(draft);
    const errs = validateLevel({ ...level, stars: null, moves: null });
    if (errs.length) throw new Error(errs.join('; '));
    const plain = solve(initialState(level), { magnet: false });
    if (!plain.solvable) throw new Error('уровень не решается');
    const moves = draft.limit ? plain.minMoves + draft.reserve : null;
    const json: LevelJson = {
      name: draft.name,
      moves,
      stars: moves === null ? null : starThresholds(draft.reserve),
      tutorial: draft.tutorial,
      magnet: draft.magnet,
      intro: slotOf(draft.num)?.intro ?? [],
      order: Object.fromEntries(draft.order.map((o) => [o.piece, o.count])),
      shelves: draft.shelves,
    };
    const steps = easeSteps(levelOf(draft, moves), slotOf(draft.num)?.role === 'tutorial');
    json.ease = steps.map((e) => ({ shelves: e.shelves.map((s) => s.map(pieceName)), moves: e.moves, minMoves: e.minMoves }));
    return formatLevelJson(json) + '\n';
  }

  async function exportJson() {
    try {
      const json = fullJson();
      const w = Math.floor((draft.num - 1) / 30);
      const file = `src/levels/${['garage', 'scrapyard', 'factory'][w]}/${String(draft.num - w * 30).padStart(2, '0')}.json`;
      try {
        await navigator.clipboard.writeText(json);
        report = `JSON скопирован в буфер ✓\nПоложи его в ${file}, добавь название level.${draft.num} в src/i18n/*.json, затем npm run verify.`;
      } catch {
        report = `Не удалось скопировать — выдели текст ниже и положи в ${file}:\n\n${json}`;
      }
    } catch (e) {
      report = `Ошибка: ${(e as Error).message}`;
    }
    render();
  }

  function load(text: string) {
    update(() => {
      try {
        const j = JSON.parse(text) as LevelJson;
        draft = fromJson(draft.num, j);
        report = 'Загружено ✓';
        loadOpen = false;
      } catch (e) {
        report = `Не удалось разобрать JSON: ${(e as Error).message}`;
      }
    });
  }

  function loadLevel(num: number) {
    const l = LEVELS.find((x) => x.id === num);
    if (!l) return;
    const j: LevelJson = {
      name: l.name,
      shelves: l.shelves.map((s) => s.map(pieceName)),
      order: Object.fromEntries(l.order.map((o) => [pieceName(o.piece), o.count])),
      moves: l.moves,
      stars: l.stars,
      tutorial: l.tutorial,
      magnet: l.magnet,
    };
    update(() => {
      draft = fromJson(num, j);
      report = `Загружен уровень ${num} ✓`;
      loadOpen = false;
    });
  }

  function render() {
    root.replaceChildren();
    root.append(el('h1', { textContent: 'Редактор уровней Tinker Stack' }));
    root.append(el('div', { className: 'muted', textContent: 'Только при npm run dev. Полки снизу вверх; детали стоят слева направо, крайняя правая группа — «верх». Тап по пустому месту — положить деталь, по детали — заменить (ластиком — убрать).' }));

    // Место в плане, название, полки, лимит, магнит, обучение.
    const numSel = el<HTMLSelectElement>('select', { onchange: () => update(() => ((draft.num = Number(numSel.value)), (draft.name = slotOf(draft.num)!.name))) });
    for (const s of CURVE) numSel.append(el('option', { value: String(s.num), textContent: `${s.num}. ${s.name}`, selected: s.num === draft.num }));
    const name = el<HTMLInputElement>('input', { value: draft.name, oninput: () => ((draft.name = name.value), save()) });
    const shelvesSel = el<HTMLSelectElement>('select', {
      onchange: () =>
        update(() => {
          const n = Number(shelvesSel.value);
          draft.shelves = Array.from({ length: n }, (_, i) => draft.shelves[i] ?? []);
        }),
    });
    for (let n = 3; n <= 8; n++) shelvesSel.append(el('option', { value: String(n), textContent: `${n} полок`, selected: n === draft.shelves.length }));
    root.append(el('div', { className: 'row' }, 'Место в плане ', numSel, ' название ', name, shelvesSel));

    const limit = el<HTMLInputElement>('input', { type: 'checkbox', checked: draft.limit, onchange: () => update(() => (draft.limit = limit.checked)) });
    const reserve = el<HTMLInputElement>('input', { type: 'number', min: '0', max: '9', value: String(draft.reserve), disabled: !draft.limit, onchange: () => update(() => (draft.reserve = Math.max(0, Number(reserve.value) || 0))) });
    const magnet = el<HTMLInputElement>('input', { type: 'checkbox', checked: draft.magnet, onchange: () => update(() => (draft.magnet = magnet.checked)) });
    const tut = el<HTMLSelectElement>('select', { onchange: () => update(() => (draft.tutorial = (tut.value || null) as Tutorial)) });
    for (const [v, t] of [['', 'без обучения'], ['moves', 'рука ведёт ходы'], ['magnet', 'рука учит магниту']]) tut.append(el('option', { value: v, textContent: t, selected: (draft.tutorial ?? '') === v }));
    root.append(el('div', { className: 'row' }, el('label', {}, limit, ' лимит ходов = минимум + запас '), reserve, el('label', {}, magnet, ' магнит'), tut));

    // Палитра.
    root.append(el('h2', { textContent: 'Детали' }));
    const pal = el('div', { className: 'row' });
    for (const c of COLORS)
      for (const r of [1, 2, 3]) {
        const p = `${c}${r}`;
        const b = el('button', { className: `tool${tool === p ? ' on' : ''}`, title: pieceRu(c, r), onclick: () => ((tool = p), render()) });
        b.append(el('img', { src: icon(p), alt: p }));
        pal.append(b);
      }
    // Смазка (этап 10.1): джокер-гайка и джокер-шестерёнка.
    for (const p of ['o1', 'o2']) {
      const b = el('button', { className: `tool${tool === p ? ' on' : ''}`, title: `смазка (${RANK_RU[Number(p[1])]})`, onclick: () => ((tool = p), render()) });
      b.append(el('img', { src: icon(p), alt: p }));
      pal.append(b);
    }
    pal.append(el('button', { className: `tool${tool === ERASE ? ' on' : ''}`, textContent: '🧽', title: 'Ластик', onclick: () => ((tool = ERASE), render()) }));
    root.append(pal);

    // Стеллаж: верхняя полка сверху, как в игре.
    const wrap = el('div', { className: 'wrap' });
    const rack = el('div', { className: 'rack' });
    for (let si = draft.shelves.length - 1; si >= 0; si--) {
      const s = draft.shelves[si];
      const row = el('div', { className: 'shelf' }, el('span', { className: 'n', textContent: String(si + 1) }));
      for (let i = 0; i < CAPACITY; i++) {
        const slot = el('button', { className: `slot${i < s.length ? ' full' : ''}`, onclick: () => tapSlot(si, i) });
        if (i < s.length) slot.append(el('img', { src: icon(s[i]), alt: s[i] }));
        row.append(slot);
      }
      rack.append(row);
    }
    wrap.append(rack);

    // Заказ.
    const orderBox = el('div', {}, el('h2', { textContent: 'Заказ' }));
    draft.order.forEach((o, k) => {
      const sel = el<HTMLSelectElement>('select', { onchange: () => update(() => (o.piece = sel.value)) });
      for (const c of COLORS) for (const r of [2, 3]) sel.append(el('option', { value: `${c}${r}`, textContent: pieceRu(c, r), selected: o.piece === `${c}${r}` }));
      const cnt = el<HTMLInputElement>('input', { type: 'number', min: '1', max: '4', value: String(o.count), onchange: () => update(() => (o.count = Math.max(1, Number(cnt.value) || 1))) });
      orderBox.append(el('div', { className: 'row' }, el('img', { src: icon(o.piece), alt: o.piece, width: 34, height: 34 }), sel, ' × ', cnt, btn('убрать', () => update(() => draft.order.splice(k, 1)))));
    });
    if (draft.order.length < 5) orderBox.append(btn('+ позиция заказа', () => update(() => draft.order.push({ piece: 'b2', count: 1 }))));
    wrap.append(orderBox);
    root.append(wrap);

    // Действия.
    const act = el('div', { className: 'row' });
    act.append(
      btn('Проверить решателем', check, 'primary'),
      btn('Экспорт JSON', () => void exportJson()),
      btn('Загрузить', () => ((loadOpen = !loadOpen), render())),
      btn('Очистить полки', () => update(() => ((draft.shelves = draft.shelves.map(() => [])), (report = '')))),
    );
    root.append(act);
    if (loadOpen) {
      const lvSel = el<HTMLSelectElement>('select', {});
      for (const l of LEVELS) lvSel.append(el('option', { value: String(l.id), textContent: `${l.id}. ${l.name}` }));
      const ta = el<HTMLTextAreaElement>('textarea', { placeholder: 'Или вставь JSON уровня сюда' });
      root.append(el('div', { className: 'row' }, 'Уровень игры: ', lvSel, btn('Открыть', () => loadLevel(Number(lvSel.value)))));
      root.append(ta, el('div', { className: 'row' }, btn('Загрузить JSON', () => load(ta.value))));
    }
    if (report) root.append(el('pre', { textContent: report }));
  }

  render();
}
