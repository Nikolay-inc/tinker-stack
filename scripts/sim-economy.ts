// npm run sim-economy — модель экономики на 90 уровней (src/core/economyModel.ts, по образцу Glowtrail): три профиля
// игрока (слабый 1,8★, средний 2,4★, сильный 2,9★), каждый без перепрохождений и с 15 мин перепрохождений в день.
// Печатает цены мастерской и прокачки (src/core/workshopData.ts), что куплено к концу каждой главы, сколько дней
// «добирать» после уровня 90. Падает (код 1), если не выполнены цели экономики (GOALS): средний без перепрохождений —
// ≥ 85% восстановленных и улучшенных построек района к концу главы, слабый — ≥ 75%; первая покупка ≤ 20 мин;
// пауза между покупками в первый час ≤ 8 мин; «хвост» среднего с 15 мин в день — 14–45 дней.
// Темп глав (PACE_GOALS): что готово на 10, 20 и 30 уровне главы. -- --proposal — то же с предложенными ценами болтов
// (PROPOSED_PRICES): нарушение темпа — ошибка; с текущими ценами, пока новые не приняты, — предупреждение.

import { adSpeedup, ALL_ADS_SPEEDUP, checkGoals, checkPace, EXTRA_MINUTES, GOALS, PROFILES, priceTable, progressDays, PROPOSED_PRICES, simulate, type ModelLevel, type SimResult } from '../src/core/economyModel';
import { AD_DEFAULTS } from '../src/monetization/rules';
import { PRICES, UPGRADE_ORDER, UPGRADE_PRICES } from '../src/core/workshopData';
import { CURVE } from '../src/levels/curve';
import { isChallenge } from '../src/levels/worlds';

const proposal = process.argv.includes('--proposal');
const prices = proposal ? PROPOSED_PRICES : PRICES;
const levels: ModelLevel[] = CURVE.map((s) => ({ num: s.num, target: s.target, challenge: isChallenge(s.num) }));
const NAMES = { weak: 'слабый', average: 'средний', strong: 'сильный' } as const;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const dd = (x: number | null) => (x === null ? '> 400' : String(x));
function table(head: string[], rows: (string | number)[][]) {
  const cells = rows.map((r) => r.map(String));
  const w = head.map((h, i) => Math.max(h.length, ...cells.map((r) => r[i].length)));
  console.log(head.map((h, i) => h.padEnd(w[i])).join(' | '));
  console.log(w.map((x) => '-'.repeat(x)).join('-|-'));
  for (const r of cells) console.log(r.map((v, i) => (i === 0 ? v.padEnd(w[i]) : v.padStart(w[i]))).join(' | '));
}

console.log('Цены мастерской (болты — постройки, монеты — дороги и украшения):\n');
table(
  ['Район', 'Восстановить', 'Улучшить', 'Тюнинг', 'Дороги', 'Украшения'],
  priceTable(prices).map((r) => [r.district, `${r.restore} болт.`, `${r.upgrade} болт.`, `${r.tuning} болт.`, `${r.roads} мон.`, `${r.decor} мон.`]),
);
console.log(`\nРепутация: каждые ${prices.repStep} ступеней построек и украшений — +${prices.repBolts} болтов.`);
console.log(`Прокачка: ${UPGRADE_ORDER.map((u) => `${u.id} ${u.level} — ${UPGRADE_PRICES[u.id][u.level - 1]}`).join(', ')} мон.; скины: ${PRICES.skins.join(', ')} мон., ${PRICES.skinBolts.join(', ')} болтов`);

const runs: SimResult[] = [];
for (const extra of [0, EXTRA_MINUTES]) for (const p of PROFILES) runs.push(simulate(levels, p, extra, prices));

console.log('\nК концу глав (доля восстановленных и улучшенных построек района главы, остаток монет / болтов):\n');
table(
  ['Профиль', '+мин/день', 'Глава 1', 'Глава 2', 'Глава 3', 'Дней на 90 уровней', 'Первая покупка', 'Пауза в 1-й час'],
  runs.map((r) => [
    NAMES[r.profile],
    r.extra,
    ...r.chapters.map((c) => `${pct(c.share)} (${c.coinsLeft}/${c.boltsLeft})`),
    r.chapters[2].day,
    `${Math.round(r.firstBuyAt ?? 0)} мин`,
    `${r.maxGapFirstHour} мин`,
  ]),
);

/** Таблица темпа: восстановлено / ★★ / ★★★ из 10, этап машины из 8, остаток болтов — на 10, 20 и 30 уровне главы. */
function paceTable(rs: SimResult[]) {
  const at = (v: number | null) => (v === null || v === Infinity ? 'позже' : `ур. ${v}`);
  table(
    ['Профиль, глава', 'Сразу', 'Уровень 10', 'Уровень 20', 'Уровень 30', 'Восстановлено', 'Машина', 'Все ★★', 'Все ★★★'],
    rs.flatMap((r) => r.pace.map((p) => [`${NAMES[r.profile]}, ${p.chapter}`, p.startAffordable, ...p.shots.slice(1).map((s) => `${s.restored}/${s.upgraded}/${s.tuned} м${s.car} ост.${s.boltsLeft}`), at(p.restoredAt), at(p.carAt), at(p.upgradedAt), at(p.tunedAt)])),
  );
}
console.log('\nТемп глав без перепрохождений (восстановлено/★★/★★★ из 10, м — этап машины из 8, остаток болтов):\n');
paceTable(runs.filter((r) => r.extra === 0));
if (process.argv.includes('--old-car')) {
  console.log('\nТо же по старому правилу машины (только число восстановленных):\n');
  paceTable(PROFILES.map((p) => simulate(levels, p, 0, prices, { carRule: 'count' })));
}
console.log('\nМонеты к концу глав (участки дорог из 36, украшения из 120, прокачка из 6):\n');
table(
  ['Профиль', '+мин/день', 'Глава 1', 'Глава 2', 'Глава 3'],
  runs.map((r) => [NAMES[r.profile], r.extra, ...r.chapters.map((c) => `${c.coinGoods.roads} / ${c.coinGoods.decor} / ${c.coinGoods.upgrades}`)]),
);

console.log('\n«Хвост» — дней после уровня 90 (только перепрохождения) до вехи; 0 — уже к концу игры:\n');
table(
  ['Профиль', '+мин/день', 'Тюнинг всех', 'Все дороги', 'Украшения', 'Прокачка', 'Скины', 'Хвост', 'Монет всего', 'Болтов всего'],
  runs.map((r) => [NAMES[r.profile], r.extra, dd(r.milestones.tuning), dd(r.milestones.roads), dd(r.milestones.decor), dd(r.milestones.upgrades), dd(r.milestones.skins), r.extra ? dd(r.tailDays) : '—', r.coinsTotal, r.boltsTotal]),
);

// «Смотрит все ролики» (этап 11.1): удваивает монеты первых побед дня (до rewarded_double_daily) — тот же игрок без роликов.
console.log(`\n«Смотрит все ролики»: ×2 монеты за ролик в окне победы — до ${AD_DEFAULTS.rewarded_double_daily} в день; подсказка и «+5 ходов» монет не дают. Дни до «куплено всё за монеты» (90 уровней + хвост); цель среднего с ${EXTRA_MINUTES} мин — быстрее на ${ALL_ADS_SPEEDUP.min}–${ALL_ADS_SPEEDUP.max} %:\n`);
const adsRuns = PROFILES.map((p) => ({ p, free: runs.find((r) => r.profile === p.id && r.extra === EXTRA_MINUTES)!, ads: simulate(levels, p, EXTRA_MINUTES, prices, { ads: true }) }));
table(
  ['Профиль', 'Без роликов', 'С роликами', 'Быстрее', 'Хвост с роликами', 'Монет всего'],
  adsRuns.map((x) => {
    const sp = adSpeedup(x.free, x.ads);
    return [NAMES[x.p.id], dd(progressDays(x.free)), dd(progressDays(x.ads)), sp === null ? '—' : `${Math.round(sp)} %`, dd(x.ads.tailDays), x.ads.coinsTotal];
  }),
);

const problems = checkGoals(runs);
const avgAds = adsRuns.find((x) => x.p.id === 'average')!;
const speed = adSpeedup(avgAds.free, avgAds.ads);
if (speed === null || speed < ALL_ADS_SPEEDUP.min || speed > ALL_ADS_SPEEDUP.max) problems.push(`«смотрит все ролики» (средний, ${EXTRA_MINUTES} мин): быстрее на ${speed === null ? '—' : Math.round(speed)} % (нужно ${ALL_ADS_SPEEDUP.min}–${ALL_ADS_SPEEDUP.max} %)`);
const pace = checkPace(runs.find((r) => r.profile === 'average' && r.extra === 0)!, runs.find((r) => r.profile === 'average' && r.extra === EXTRA_MINUTES)!);
if (proposal) problems.push(...pace.map((x) => `темп — ${x}`));
else if (pace.length) console.log(`\n! Темп глав слишком быстрый (предупреждение, пока не приняты новые цены: npm run sim-economy -- --proposal):\n${pace.map((x) => `  - ${x}`).join('\n')}`);
if (problems.length) {
  console.error(`\n✗ Цели экономики не выполнены:\n${problems.map((x) => `  - ${x}`).join('\n')}`);
  process.exit(1);
}
const avg0 = runs.find((r) => r.profile === 'average' && r.extra === 0)!;
const avg15 = runs.find((r) => r.profile === 'average' && r.extra === EXTRA_MINUTES)!;
console.log(
  `\n✓ Цели экономики выполнены: средний без перепрохождений — ${avg0.chapters.map((c) => pct(c.share)).join('/')} построек (нужно ≥ ${pct(GOALS.averageShare)}), первая покупка на ${Math.round(avg0.firstBuyAt!)} мин; «хвост» среднего с ${EXTRA_MINUTES} мин — ${avg15.tailDays} дн. (нужно ${GOALS.tail[0]}–${GOALS.tail[1]}); уровни не блокируются.`,
);
