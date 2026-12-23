// npm run ui-check — проверка раскладки всех экранов и окон в headless Chrome (dev-сервер Vite, графика картинками).
//
// Для каждого экрана и окна (SCENARIOS), размера (414×896, 390×844, 375×667), языка (ru, en, uk) и безопасной зоны
// (59/34 как у iPhone с Dynamic Island, 48/34 — с вырезом, и без неё) проверяет:
// - текст не мельче 34 единиц макета (W = 1080);
// - текст целиком внутри своей плашки или карточки (самая маленькая плашка под ним, которая содержит его центр);
// - тексты не налезают друг на друга и на чужие кнопки, не обрезаны краем экрана;
// - зона нажатия кнопок не меньше 44 pt, и кнопку не перекрывает чужая зона нажатия;
// - HTML-окна (вход, имя): текст не мельче, ничего не вылезает за окно и экран;
// - всплывающее (тосты, облачка енота, подсказки — объекты с именем 'popup'): внутри безопасной зоны и не на шапке
//   экрана (scene.data 'headerBottom', сборка 67: на iPhone с Dynamic Island уходили под вырез).
// Игра открывается с фейковыми магазином и рекламой (?store=fake&ads=fake): окна покупок, «Спасибо за покупку»,
// тосты покупки и восстановления, магазин с купленным «Без рекламы».
// Печатает нарушения и выходит с кодом 1, если они есть.
//
// Ключи: --sizes 414x896,375x667  --langs ru,en  --safe on|off|both|all (on — 59/34, both — 59/34 и без зоны,
//        all — ещё 48/34)  --only track,ws_tools  --shots artifacts/ui-check
//        --url http://localhost:5174/ (свой dev-сервер; без ключа скрипт сам поднимает Vite на 5179 и гасит его)
// Нужен Google Chrome (/Applications/Google Chrome.app) и Node 20+ (запуск — через npm run, ключ --experimental-websocket).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : d;
};
const SIZES = arg('sizes', '414x896,390x844,375x667').split(',').map((s) => s.split('x').map(Number));
const LANGS = arg('langs', 'ru,en,uk').split(',');
const ISLAND = { label: 'safe 59/34', q: '59,34' };
const NOTCH = { label: 'safe 48/34', q: '48,34' };
const NONE = { label: 'без выреза', q: '' };
const SAFE = { on: [ISLAND], off: [NONE], both: [ISLAND, NONE], all: [ISLAND, NOTCH, NONE] }[arg('safe', 'both')];
const ONLY = arg('only', '') ? arg('only').split(',') : null;
const SHOTS = arg('shots', '');
const SHOT_SIZE = arg('shot-size', '414x896');
const SHOT_LANGS = arg('shot-langs', 'ru,en').split(',');
const SHOT_ONLY = arg('shot-only', '') ? arg('shot-only').split(',') : null;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Состояние игрока для проверки: середина игры (пройден «Гараж», открыта «Свалка», часть построек восстановлена),
// все подсказки знакомства уже показаны — иначе облачка енота закрывают окна.
const TIPS = ['tabs', 'currency', 'stars', 'tour_profile', 'tour_shop', 'ws_first', 'ws_tour', 'ws_decor2', 'ws_car', 'ws_tools', 'boost_magnet', 'boost_key', 'boost_shelf', 'hints_limit', 'world_scrapyard', 'world_factory', 'ws_scrapyard', 'ws_factory', 'shift', 'orders', 'tour_skins', 'ws_car_tune'];
const stars = {};
for (let i = 1; i <= 31; i++) stars[i] = i % 4 === 0 ? 2 : 3;
const SAVE = {
  version: 15,
  profile: { playerId: 'ui-check', tipsSeen: TIPS.concat(['rule_chain', 'rule_magnet', 'rule_rust', 'rule_box']), accountAsked: true, nameAsked: true, name: 'Механик', avatar: 1 },
  progress: { unlocked: 33, stars, attempts: Object.fromEntries(Object.keys(stars).map((k) => [k, 1])), lossStreak: {}, skipped: {} },
  economy: {
    coinsEarned: 640,
    coinsSpent: 0,
    workshop: {
      buildings: { workbench: 3, lift: 2, tyres: 1, welding: 1, press: 1 },
      roads: { 'garage:0': 1 },
      decor: { bought: { plant_pot: 2, plant_bush: 1, light_lamp: 3, flag_bunting_road: 1 }, legacy: [], placed: { garage: { 0: 'plant_pot', 3: 'light_lamp', 4: 'light_lamp', 22: 'plant_bush', 36: 'flag_bunting_road' } } },
      car: { garage: 3 },
      challenges: { earned: [], tuned: {}, roads: {} },
    },
    upgrades: { magnet: 1, shelf: 0, key: 0 },
  },
  log: [],
};

// Заставить двор района украшениями, у которых есть картинка, а постройки восстановить.
const FULL_YARD = `await (async (d) => {
  const D = await import('/src/core/decor.ts');
  const { ART_FILES } = await import('/src/ui/art.ts');
  const { BUILDINGS } = await import('/src/core/workshopData.ts');
  const ids = D.DECOR.map((x) => x.id).filter((id) => ART_FILES.some((f) => f.p === 'workshop/decor/' + id + '.webp'));
  SaveService.update((v) => {
    for (let i = 32; i <= 60; i++) v.progress.stars[i] = 2;
    v.progress.unlocked = 61;
    v.economy.orders.levelSeen = 99;
    v.economy.orders.tierSeen = 9;
    const w = v.economy.workshop;
    const placed = {};
    const used = {};
    for (let slot = 0; slot < 40; slot++) {
      const fit = ids.filter((id) => D.decorItem(id).fits[0] === (slot < 22 ? 'small' : slot < 36 ? 'large' : 'road'));
      const id = fit[slot % fit.length];
      placed[slot] = id;
      used[id] = (used[id] ?? 0) + 1;
    }
    w.decor = { bought: used, legacy: [], placed: { [d]: placed }, flipped: { [d]: Array.from({ length: 20 }, (_, i) => i * 2 + 1) } };
    BUILDINGS[d].forEach((id, i) => ((w.buildings[id] = 1 + (i % 3)), (w.flip[id] = i % 2 === 1)));
  });
})`;

// Экраны и окна (п. 13 задания). open — код в странице: s — сцена, imp — import модуля из dev-сервера,
// t — переводы. html — окно HTML поверх игры (проверяется DOM).
const SCENARIOS = [
  { name: 'track', scene: 'Menu' },
  { name: 'daily', scene: 'Menu', open: `(await imp('/src/ui/dailyPanel.ts')).showDaily(s, () => {})` },
  { name: 'shift', scene: 'Menu', open: `(await imp('/src/ui/shiftPanel.ts')).showShiftPanel(s, { onGo() {} })` },
  { name: 'exit', scene: 'Menu', open: `(await imp('/src/ui/exitDialog.ts')).showExitDialog(s)` },
  { name: 'ws_garage', scene: 'Workshop', data: { district: 'garage' } },
  { name: 'ws_scrapyard', scene: 'Workshop', data: { district: 'scrapyard' } },
  { name: 'ws_factory', scene: 'Workshop', data: { district: 'factory' } },
  { name: 'ws_edit', scene: 'Workshop', data: { district: 'garage', edit: true } },
  { name: 'ws_building', scene: 'Workshop', data: { district: 'garage' }, open: `s.openBuilding('lift')` },
  { name: 'ws_building_ruin', scene: 'Workshop', data: { district: 'garage' }, open: `s.openBuilding('compressor')` },
  { name: 'ws_car', scene: 'Workshop', data: { district: 'garage' }, open: `s.openCar()` },
  { name: 'ws_tools', scene: 'Workshop', data: { district: 'garage' }, open: `s.openTools()` },
  { name: 'ws_orders', scene: 'Workshop', data: { district: 'garage' }, open: `const { SaveService } = await imp('/src/save/SaveService.ts'); (await imp('/src/orders.ts')).ordersNow(); SaveService.update((d) => { const q = d.economy.orders.daily; if (q[0]) q[0].progress = q[0].target; if (q[1]) { q[1].progress = q[1].target; q[1].claimed = true; } }); s.openOrders()` },
  // Украшения 2.0: каталог (все вкладки, «Заменить»), выбор места (малое, большое, над дорогой), меню поставленного,
  // премиум: окно, покупка, «уже ваше», вкладка магазина; двор «Завода» открыт, все места проверяет PLACES_CHECK.
  ...['all', 'premium', 'green', 'light', 'flags', 'retro'].map((tab) => ({ name: `decor_${tab}`, scene: 'Workshop', data: { district: 'garage', edit: true }, open: `(await imp('/src/ui/decorPanels.ts')).showDecorCatalog(s, { tab: '${tab}' })` })),
  { name: 'decor_scrolled', scene: 'Workshop', data: { district: 'garage', edit: true }, open: `(await imp('/src/ui/decorPanels.ts')).showDecorCatalog(s, { tab: 'all', scroll: -700 })` },
  { name: 'decor_replace', scene: 'Workshop', data: { district: 'garage', edit: true }, open: `(await imp('/src/ui/decorPanels.ts')).showDecorCatalog(s, { tab: 'all', slot: 22 })` },
  ...['light_fire_barrel', 'plant_flower_car', 'flag_banner_road'].map((id) => ({ name: `decor_place_${id}`, scene: 'Workshop', data: { district: 'garage', edit: true }, open: `s.startPlacing('${id}')` })),
  { name: 'decor_menu', scene: 'Workshop', data: { district: 'garage', edit: true }, open: `s.openDecorMenu(22)` },
  // Двор заставлен украшениями (каждое второе развёрнуто, постройки через одну — тоже): сам двор и «Украсить» с кнопками разворота.
  ...['garage', 'scrapyard', 'factory'].flatMap((d) => [false, true].map((edit) => ({ name: `decor_full_${d}${edit ? '_edit' : ''}`, scene: 'Workshop', data: { district: d, edit }, prep: `${FULL_YARD}('${d}')`, open: `s.scrollTo(s.mapY + ${edit ? 0 : 1300})` }))),
  { name: 'decor_noplace', scene: 'Workshop', data: { district: 'garage', edit: true }, open: `(await imp('/src/ui/meta.ts')).toast(s, t('decor_no_place'))` },
  { name: 'decor_buy', scene: 'Workshop', data: { district: 'garage', edit: true }, open: `(await imp('/src/ui/decorPanels.ts')).showPremiumDecor(s, 'prem_neon_arch')` },
  { name: 'decor_thanks', scene: 'Shop', data: { tab: 'decor' }, open: `(await imp('/src/ui/storeUi.ts')).showThanks(s, 'decor_neon_arch')` },
  { name: 'decor_restored', scene: 'Shop', data: { tab: 'decor' }, prep: `localStorage.setItem('tinker-stack.teststore', JSON.stringify({ users: { $anon: [{ key: 'decor_gold_car', txId: 'ui-check-3' }] } }))`, open: `window.confirm = () => true; await (await imp('/src/ui/storeUi.ts')).purchase(s, 'decor_gold_car')` },
  { name: 'shop_decor', scene: 'Shop', data: { tab: 'decor' }, prep: `SaveService.update((d) => void (d.economy.shop.decor = ['prem_gold_car']))` },
  { name: 'tour_decor', scene: 'Workshop', data: { district: 'garage' }, prep: `SaveService.update((d) => void (d.profile.tipsSeen = d.profile.tipsSeen.filter((x) => x !== 'ws_decor2')))`, open: `s.toggleEdit()`, wait: 1200 },
  { name: 'ws_factory_open', scene: 'Workshop', data: { district: 'factory' }, prep: `SaveService.update((d) => { for (let i = 32; i <= 60; i++) d.progress.stars[i] = 2; d.progress.unlocked = 61; })` },
  { name: 'ws_road', scene: 'Workshop', data: { district: 'garage' }, open: `s.openRoad()` },
  { name: 'ws_need_more', scene: 'Workshop', data: { district: 'garage' }, open: `(await imp('/src/ui/notEnough.ts')).showNotEnough(s, 'bolts', 12)` },
  { name: 'ws_rep', scene: 'Workshop', data: { district: 'garage' }, open: `(await imp('/src/ui/workshopPanels.ts')).showReputation(s)` },
  { name: 'ws_rep_up', scene: 'Workshop', data: { district: 'garage' }, open: `(await imp('/src/ui/ordersPanel.ts')).showRepUp(s, { level: 7, bolts: 6, tier: null }, () => {})` },
  { name: 'ws_rep_tier', scene: 'Workshop', data: { district: 'garage' }, open: `(await imp('/src/ui/ordersPanel.ts')).showRepUp(s, { level: 12, bolts: 21, tier: 2 }, () => {})` },
  // Мастерская 1.1.0: этап машины ждёт постройку на ★★★ (цель, окна машины и постройки), новый район — окно, кнопка
  // района, цель и значок «новое» на вкладке; переключатель с закрытым районом — в каждом сценарии ws_*.
  { name: 'ws_car_tune', scene: 'Workshop', data: { district: 'garage' }, prep: `SaveService.update((d) => { d.economy.workshop.buildings = { ...d.economy.workshop.buildings, compressor: 1, racks: 1, 'paint-corner': 1 }; d.economy.workshop.car.garage = 4 })`, open: `s.openCar()` },
  { name: 'ws_goal_tune', scene: 'Workshop', data: { district: 'garage' }, prep: `SaveService.update((d) => { d.economy.workshop.buildings = { ...d.economy.workshop.buildings, compressor: 1, racks: 1, 'paint-corner': 1 }; d.economy.workshop.car.garage = 4 })` },
  { name: 'ws_building_tune', scene: 'Workshop', data: { district: 'garage' }, prep: `SaveService.update((d) => { d.economy.workshop.buildings = { ...d.economy.workshop.buildings, compressor: 1, racks: 1, 'paint-corner': 1 }; d.economy.workshop.car.garage = 4 })`, open: `s.goBuilding('paint-corner')`, wait: 1200 },
  { name: 'tour_car_tune', scene: 'Workshop', data: { district: 'garage' }, prep: `SaveService.update((d) => { d.economy.workshop.buildings = { ...d.economy.workshop.buildings, compressor: 1, racks: 1, 'paint-corner': 1 }; d.economy.workshop.car.garage = 4; d.profile.tipsSeen = d.profile.tipsSeen.filter((x) => x !== 'ws_car_tune') })`, wait: 1800 },
  { name: 'district_scrapyard', scene: 'Menu', open: `(await imp('/src/ui/districtPanel.ts')).showNewDistrict(s, 'scrapyard', { onGo() {} })`, wait: 1500 },
  { name: 'district_factory', scene: 'Menu', open: `(await imp('/src/ui/districtPanel.ts')).showNewDistrict(s, 'factory', { onGo() {} })`, wait: 1500 },
  { name: 'ws_new_district', scene: 'Workshop', data: { district: 'garage' }, prep: `SaveService.update((d) => void (d.profile.tipsSeen = d.profile.tipsSeen.filter((x) => x !== 'ws_scrapyard').concat(['open_scrapyard'])))` },
  { name: 'track_new_district', scene: 'Menu', prep: `SaveService.update((d) => void (d.profile.tipsSeen = d.profile.tipsSeen.filter((x) => x !== 'ws_scrapyard').concat(['open_scrapyard'])))` },
  { name: 'shop', scene: 'Shop', data: { tab: 'purchases' } },
  { name: 'shop_skins', scene: 'Shop', data: { tab: 'skins' } },
  { name: 'profile', scene: 'Profile' },
  { name: 'stats', scene: 'Stats' },
  { name: 'howto', scene: 'Profile', open: `s.scene.launch('Rules', { cards: ['merge', 'chain', 'magnet'], from: 'Profile' })`, top: 'Rules' },
  { name: 'level_start', scene: 'Game', data: { levelIndex: 11 } },
  { name: 'level', scene: 'Game', data: { levelIndex: 11, retry: true } },
  { name: 'level_win', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.reward = { coins: 25, bolts: 6, kind: 'first' }; s.showWin(3)` },
  { name: 'level_win2', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.reward = { coins: 125, bolts: 0, kind: 'first' }; s.showWin(2)` },
  { name: 'level_win_flat', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.raccoonPose = () => null; s.reward = { coins: 25, bolts: 6, kind: 'first' }; s.showWin(3)` },
  { name: 'level_almost', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.showAlmost('moves')` },
  { name: 'level_lose', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.showAlmost('stuck')` },
  { name: 'level_nohints', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.showBuyHint()` },
  { name: 'level_restart', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.state = { ...s.state, moves: 1 }; s.restartLevel()` },
  // Покупки (фейковый магазин): стартовый набор из магазина, после победы и после «Почти!», «Докупить монеты»,
  // «Спасибо за покупку», магазин с купленным «Без рекламы», тосты покупки и восстановления.
  { name: 'starter_shop', scene: 'Shop', data: { tab: 'purchases' }, open: `(await imp('/src/ui/storeUi.ts')).showStarterOffer(s, 'shop')` },
  { name: 'starter_win', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.reward = { coins: 25, bolts: 6, kind: 'first' }; s.showWin(3); await new Promise((r) => setTimeout(r, 900)); (await imp('/src/ui/storeUi.ts')).showStarterOffer(s, 'win')` },
  { name: 'starter_almost', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.showAlmost('moves'); await new Promise((r) => setTimeout(r, 900)); (await imp('/src/ui/storeUi.ts')).showStarterOffer(s, 'almost')` },
  { name: 'buy_coins', scene: 'Workshop', data: { district: 'garage' }, open: `(await imp('/src/ui/storeUi.ts')).showBuyCoins(s)` },
  { name: 'thanks_starter', scene: 'Shop', data: { tab: 'purchases' }, open: `(await imp('/src/ui/storeUi.ts')).showThanks(s, 'starter')` },
  { name: 'thanks_coins', scene: 'Shop', data: { tab: 'purchases' }, open: `(await imp('/src/ui/storeUi.ts')).showThanks(s, 'coins_l')` },
  { name: 'shop_noads', scene: 'Shop', data: { tab: 'purchases' }, prep: `SaveService.update((d) => void (d.economy.shop = { ...d.economy.shop, noAds: true }))` },
  { name: 'toast_restored', scene: 'Shop', data: { tab: 'purchases' }, prep: `localStorage.setItem('tinker-stack.teststore', JSON.stringify({ users: { $anon: [{ key: 'noads', txId: 'ui-check-1' }] } }))`, open: `window.confirm = () => true; await (await imp('/src/ui/storeUi.ts')).purchase(s, 'noads')` },
  { name: 'toast_restore', scene: 'Shop', data: { tab: 'purchases' }, prep: `localStorage.setItem('tinker-stack.teststore', JSON.stringify({ users: { $anon: [{ key: 'starter', txId: 'ui-check-2' }] } }))`, open: `await (await imp('/src/ui/storeUi.ts')).restoreWithToast(s)` },
  { name: 'toast_profile', scene: 'Profile', open: `(await imp('/src/ui/meta.ts')).toast(s, t('profile_support_copied'))` },
  { name: 'toast_track', scene: 'Menu', open: `(await imp('/src/ui/meta.ts')).toast(s, t('restore_done'))` },
  { name: 'toast_level', scene: 'Game', data: { levelIndex: 11, retry: true }, open: `s.showToast(t('rust_stuck'))` },
  // Облачка знакомства (подсказки к имени, звуку, статистике; магазин, скины) — первый показ.
  { name: 'tour_profile', scene: 'Profile', prep: `SaveService.update((d) => void (d.profile.tipsSeen = d.profile.tipsSeen.filter((x) => x !== 'tour_profile')))`, wait: 1800 },
  { name: 'tour_shop', scene: 'Shop', data: { tab: 'purchases' }, prep: `SaveService.update((d) => void (d.profile.tipsSeen = d.profile.tipsSeen.filter((x) => x !== 'tour_shop')))`, wait: 1800 },
  { name: 'tour_skins', scene: 'Shop', data: { tab: 'skins' }, prep: `SaveService.update((d) => void (d.profile.tipsSeen = d.profile.tipsSeen.filter((x) => x !== 'tour_skins')))`, wait: 1800 },
  { name: 'auth_login', scene: 'Profile', html: true, open: `(await imp('/src/ui/AuthDialog.ts')).openAuthDialog('login')` },
  { name: 'auth_register', scene: 'Profile', html: true, open: `(await imp('/src/ui/AuthDialog.ts')).openAuthDialog('register')` },
  { name: 'auth_prompt', scene: 'Profile', html: true, open: `(await imp('/src/ui/AuthDialog.ts')).openAuthDialog('register', { intro: { title: t('prompt_title'), text: t('prompt_text') }, later: true })` },
  { name: 'name', scene: 'Profile', html: true, open: `(await imp('/src/ui/NameDialog.ts')).showNameDialog({ withAvatars: true, secondary: 'skip', onClose() {} })` },
].filter((s) => !ONLY || ONLY.includes(s.name));

// Проверка в странице: обходит сцены в порядке отрисовки и собирает нарушения.
const PAGE_CHECK = String.raw`(() => {
  const g = window.__tinkerGame;
  const out = [];
  const css = g.scale.displaySize.width / g.scale.gameSize.width;
  // Рамка плашки (в её собственных единицах): текст должен быть внутри неё, а не на рамке.
  const INSET = { panel_large: 34, panel_small: 18, pill: 6, slot: 8, button_yellow: 4, button_yellow_pressed: 4, button_steel: 4, button_round: 4, ribbon: 8, tab_active: 4, tab_idle: 4, badge: 2, bubble: 16, progress_frame: 0, tabbar: 0 };
  const plateName = (o) => (o.type === 'NineSlice' || o.type === 'Image') && typeof o.texture?.key === 'string' && o.texture.key.startsWith('art:ui/') ? o.texture.key.slice(7) : null;
  const isButton = (o) => o.constructor?.name === 'Button';
  const scaleOf = (o) => { const m = o.getWorldTransformMatrix(); return Math.hypot(m.a, m.b); };
  const shown = (o) => { for (let p = o; p; p = p.parentContainer) if (p.visible === false || (p.alpha ?? 1) < 0.05) return false; return true; };
  const masked = (o) => { for (let p = o; p; p = p.parentContainer) if (p.mask) return true; return false; };
  // Всплывающее (тост, облачко) лежит поверх экрана со своей плашкой: его налезание на экран под ним — не ошибка.
  const popupOf = (o) => { for (let p = o; p; p = p.parentContainer) if (p.name === 'popup') return p; return null; };
  const scroll = (o) => { for (let p = o; p; p = p.parentContainer) if (p.getData?.('uiScroll')) return true; return false; };
  const inside = (a, b, e = 0.5) => a.x >= b.x - e && a.y >= b.y - e && a.x + a.w <= b.x + b.w + e && a.y + a.h <= b.y + b.h + e;
  const cross = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const has = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  const rectOf = (o) => { const b = o.getBounds(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const hitRect = (o) => {
    const ha = o.input?.hitArea;
    if (!ha || ha.width == null) return rectOf(o);
    const m = o.getWorldTransformMatrix();
    const x0 = ha.x - (o.displayOriginX || 0), y0 = ha.y - (o.displayOriginY || 0);
    const pts = [[x0, y0], [x0 + ha.width, y0], [x0, y0 + ha.height], [x0 + ha.width, y0 + ha.height]].map(([x, y]) => [m.a * x + m.c * y + m.tx, m.b * x + m.d * y + m.ty]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  };
  // Нажимается ли объект в точке на самом деле (у карточек каталога зона обрезана видимой частью списка).
  const hits = (o, x, y) => {
    const p = o.getWorldTransformMatrix().applyInverse(x, y);
    return !!o.input.hitAreaCallback(o.input.hitArea, p.x + (o.displayOriginX || 0), p.y + (o.displayOriginY || 0), o);
  };
  const buttonLabel = (b) => { const t = b.list?.find((c) => c.type === 'Text' && c.text?.trim()); return t ? '«' + t.text.replace(/\n/g, ' ') + '»' : 'кнопка без подписи'; };
  const name = (o) => o.type === 'Text' ? '«' + o.text.replace(/\n/g, ' ').slice(0, 40) + '»' : isButton(o) ? buttonLabel(o) : (plateName(o) || o.type);
  // Все объекты в порядке отрисовки: сцены снизу вверх, в сцене — по глубине, в контейнере — по списку.
  const items = [];
  const scenes = g.scene.scenes.filter((s) => s.sys.isActive() && s.sys.isVisible());
  for (const sc of scenes) {
    const cam = sc.cameras.main;
    const walk = (list) => { for (const o of list) { if (!shown(o)) continue; items.push({ o, sc, cam }); if (o.list) walk(o.list); } };
    walk(sc.children.list.slice().sort((a, b) => a.depth - b.depth));
  }
  // Окно поверх экрана: всё до последнего затемнения во весь экран — фон, его не проверяем.
  let from = 0;
  items.forEach((it, i) => {
    const o = it.o;
    if (!o.input?.enabled) return;
    const r = hitRect(o), v = it.cam.worldView;
    if (r.w >= v.width * 0.95 && r.h >= v.height * 0.95) from = i;
  });
  const front = items.slice(from);
  const texts = [], plates = [], buttons = [], zones = [];
  front.forEach((it, i) => {
    const o = it.o;
    if (o.type === 'Text' && o.text.trim()) {
      const s = scaleOf(o);
      const fs = parseFloat(o.style.fontSize) * s;
      const r = rectOf(o);
      const lines = Math.max(1, o.getWrappedText ? o.getWrappedText().length : o.text.split('\n').length);
      const lh = r.h / lines;
      const iy = Math.min(lh * 0.22, fs * 0.25);
      const ix = Math.min(r.w * 0.1, ((o.padding?.left ?? 0) + 1) * s);
      texts.push({ ...it, i, fs, r, ink: { x: r.x + ix, y: r.y + iy, w: Math.max(1, r.w - 2 * ix), h: Math.max(1, r.h - 2 * iy) } });
    }
    const pn = plateName(o);
    if (pn && !['tabbar', 'progress_fill'].includes(pn)) plates.push({ ...it, i, name: pn, r: rectOf(o), inset: (INSET[pn] ?? 4) * scaleOf(o) });
    if (isButton(o) && o.input?.enabled) {
      // r — зона нажатия (размер и перекрытие), vis — сама плашка кнопки (налезание текста).
      const r = hitRect(o);
      const vis = rectOf(o);
      buttons.push({ ...it, i, r, vis });
      plates.push({ ...it, i, name: 'button', r: vis, inset: 2 });
    }
    if (o.input?.enabled) zones.push({ ...it, i, r: hitRect(o) });
  });
  const add = (o, msg) => out.push(o.sc.scene.key + ': ' + msg);
  const isIn = (child, parent) => { for (let p = child; p; p = p.parentContainer) if (p === parent) return true; return false; };
  for (const t of texts) {
    if (t.fs < 33.5) add(t, name(t.o) + ' — шрифт ' + t.fs.toFixed(0) + ' < 34');
    if (t.o.text.includes('…')) add(t, name(t.o) + ' — обрезан многоточием');
    if (/\p{Ll}-\n\p{Ll}/u.test((t.o.getWrappedText?.() ?? [t.o.text]).join('\n'))) add(t, name(t.o) + ' — слово разорвано переносом');
    const v = t.cam.worldView;
    const view = { x: v.x, y: v.y, w: v.width, h: v.height };
    if (!masked(t.o) && !scroll(t.o) && cross(t.ink, view) > 0 && !inside(t.ink, view, 1)) add(t, name(t.o) + ' — обрезан краем экрана');
    // Своя плашка: самая маленькая из нарисованных раньше, в которой центр текста.
    const cx = t.ink.x + t.ink.w / 2, cy = t.ink.y + t.ink.h / 2;
    const mine = plates.filter((p) => p.i < t.i && p.sc === t.sc && popupOf(p.o) === popupOf(t.o) && has(p.r, cx, cy) && !(p.r.w >= view.w * 0.95 && p.r.h >= view.h * 0.95)).sort((a, b) => a.r.w * a.r.h - b.r.w * b.r.h)[0];
    if (mine) {
      const e = Math.min(mine.inset, mine.r.w / 4, mine.r.h / 4);
      const inner = { x: mine.r.x + e, y: mine.r.y + e, w: mine.r.w - 2 * e, h: mine.r.h - 2 * e };
      if (!inside(t.ink, inner, 1)) add(t, name(t.o) + ' — вылезает за плашку ' + mine.name);
    }
  }
  for (let a = 0; a < texts.length; a++)
    for (let b = a + 1; b < texts.length; b++) {
      const A = texts[a], B = texts[b];
      if (A.sc !== B.sc || scroll(A.o) || scroll(B.o) || popupOf(A.o) !== popupOf(B.o)) continue;
      if (A.o.text === B.o.text && Math.abs(A.r.x - B.r.x) < 8 && Math.abs(A.r.y - B.r.y) < 8) continue;
      if (cross(A.ink, B.ink) > 6) add(A, name(A.o) + ' налезает на ' + name(B.o));
    }
  for (const t of texts)
    for (const b of buttons) {
      if (b.sc !== t.sc || isIn(t.o, b.o) || scroll(t.o) || popupOf(t.o) !== popupOf(b.o)) continue;
      if (cross(t.ink, b.vis) > 6 && !has(b.vis, t.ink.x + t.ink.w / 2, t.ink.y + t.ink.h / 2)) add(t, name(t.o) + ' налезает на кнопку ' + buttonLabel(b.o));
      else if (has(b.vis, t.ink.x + t.ink.w / 2, t.ink.y + t.ink.h / 2) && t.i > b.i) add(t, name(t.o) + ' лежит на кнопке ' + buttonLabel(b.o));
    }
  // Всплывающее: внутри безопасной зоны (её задаёт ?safe=верх,низ в CSS px) и ниже шапки экрана.
  const sq = (new URLSearchParams(location.search).get('safe') || '0,0').split(',').map(Number);
  for (const it of items) {
    if (it.o.name !== 'popup') continue;
    const r = rectOf(it.o), v = it.cam.worldView, k = css * it.cam.zoom;
    const top = v.y + (sq[0] || 0) / k, bottom = v.y + v.height - (sq[1] || 0) / k;
    const what = 'всплывающее ' + (it.o.list?.map((c) => c.type === 'Text' ? '«' + c.text.slice(0, 30) + '»' : '').find(Boolean) || it.o.type === 'Text' && '«' + it.o.text.slice(0, 30) + '»' || '');
    if (r.y < top - 1) add(it, what + ' — под вырезом сверху (' + Math.round(top - r.y) + ')');
    if (r.y + r.h > bottom + 1) add(it, what + ' — под полоской «домой» (' + Math.round(r.y + r.h - bottom) + ')');
    const head = it.sc.data?.get('headerBottom');
    if (head != null && r.y < head - 1 && r.y + r.h > top) add(it, what + ' — на шапке экрана (' + Math.round(head - r.y) + ')');
  }
  for (const b of buttons) {
    const v = b.cam.worldView;
    const view = { x: v.x, y: v.y, w: v.width, h: v.height };
    if (!cross(b.r, view)) continue;
    const pt = Math.min(b.r.w, b.r.h) * b.cam.zoom * css;
    if (pt < 43.5) add(b, 'кнопка ' + buttonLabel(b.o) + ' — зона нажатия ' + Math.round(b.r.w * b.cam.zoom * css) + '×' + Math.round(b.r.h * b.cam.zoom * css) + ' pt');
    const cx = b.r.x + b.r.w / 2, cy = b.r.y + b.r.h / 2;
    const top = zones.filter((z) => z.i > b.i && z.sc === b.sc && has(z.r, cx, cy) && hits(z.o, cx, cy) && !isIn(z.o, b.o) && !isIn(b.o, z.o)).pop();
    if (top) add(b, 'кнопку ' + buttonLabel(b.o) + ' перекрывает ' + name(top.o));
  }
  return [...new Set(out)];
})()`;

// Мастерская: ни одно из 40 мест украшений не заходит на постройки, их бирки, значок машины и друг на друга, и каждое
// можно прокруткой вывести из-под шапки и нижних кнопок.
const PLACES_CHECK = String.raw`(async () => {
  const s = window.__tinkerGame.scene.getScene('Workshop');
  if (!s.sys.isActive() || s.editMode || s.modal || !s.districtShown()) return [];
  const { placeRect, carBadgeRect } = await import('/src/ui/workshopLayout.ts');
  const out = [];
  const world = (r) => ({ x: s.mapX + r.x0 * s.mapS, y: s.mapY + r.y0 * s.mapS, w: (r.x1 - r.x0) * s.mapS, h: (r.y1 - r.y0) * s.mapS });
  const cross = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
  const all = s.Y.places.map((p) => world(placeRect(p, s.Y.decorK)));
  if (all.length < 40) out.push('Workshop: мест украшений ' + all.length + ' < 40');
  const solid = s.map.list.filter((o) => /^(building|tag):/.test(o.name)).map((o) => {
    // Бирка следующей постройки пульсирует — берём её размер в покое.
    const b = o.getBounds(), k = o.name.startsWith('tag:') ? 1 / o.scale : 1;
    return { n: o.name, x: b.centerX - (b.width * k) / 2, y: b.centerY - (b.height * k) / 2, w: b.width * k, h: b.height * k };
  });
  if (solid.length < 20) out.push('Workshop: построек и бирок ' + solid.length + ' < 20');
  solid.push({ n: 'значок машины', ...world(carBadgeRect(s.Y.carBadge)) });
  const v = s.cameras.main.worldView;
  s.editMode = true;
  const a = s.mapArea(), bottom = s.marksBottom();
  s.editMode = false;
  all.forEach((r, i) => {
    for (const o of solid) if (cross(r, o)) out.push('Workshop: место ' + i + ' на ' + o.n);
    all.forEach((q, j) => j > i && cross(r, q) && out.push('Workshop: места ' + i + ' и ' + j + ' налезают'));
    if (r.x < v.x - 1 || r.x + r.w > v.x + v.width + 1) out.push('Workshop: место ' + i + ' за краем экрана');
    // Прокрутка от a.minY до a.maxY: низ места — над кнопками, верх — под шапкой.
    if (r.y + r.h - s.mapY + a.minY > bottom + 1) out.push('Workshop: место ' + i + ' не выходит из-под кнопок');
    if (r.y - s.mapY + a.maxY < s.rows.bottom - 1) out.push('Workshop: место ' + i + ' не выходит из-под шапки');
  });
  return out;
})()`;

// HTML-окна поверх игры: текст не мельче 34 единиц, ничего не вылезает за окно и экран.
const DOM_CHECK = String.raw`(() => {
  const out = [];
  const min = (34 * innerWidth) / 1080 - 0.3;
  const box = [...document.body.children].filter((e) => e.id !== 'game' && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
  const vw = { l: 0, t: 0, r: innerWidth, b: innerHeight };
  for (const root of box)
    for (const el of root.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const label = (el.textContent || el.placeholder || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
      // Шрифт 0 — текст спрятан (значок картинкой, подпись для экранного диктора).
      if ((own || el.tagName === 'INPUT') && parseFloat(cs.fontSize) > 0 && parseFloat(cs.fontSize) < min) out.push('HTML «' + label + '» — шрифт ' + cs.fontSize + ' < ' + min.toFixed(1) + 'px');
      if (r.left < vw.l - 1 || r.top < vw.t - 1 || r.right > vw.r + 1 || r.bottom > vw.b + 1) out.push('HTML «' + label + '» — за краем экрана');
      if (own && el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible') out.push('HTML «' + label + '» — текст не влезает по ширине');
    }
  return [...new Set(out)];
})()`;

// ---------- Chrome и dev-сервер ----------
let server = null;
let url = arg('url', '');
if (!url) {
  url = 'http://localhost:5179/';
  server = spawn('npx', ['vite', '--port', '5179', '--strictPort'], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 100; i++) {
    await sleep(300);
    try {
      if ((await fetch(url)).ok) break;
    } catch {}
  }
}
const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=/tmp/ui-check-${Date.now()}-${port}`, '--no-first-run', '--use-angle=metal', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const stop = () => {
  try {
    chrome.kill();
  } catch {}
  if (server)
    try {
      process.kill(-server.pid);
    } catch {}
};
process.on('exit', stop);
process.on('SIGINT', () => process.exit(130));

let ws;
for (let i = 0; i < 100 && !ws; i++) {
  await sleep(200);
  try {
    const p = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    if (p) ws = new WebSocket(p.webSocketDebuggerUrl);
  } catch {}
}
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const pending = new Map();
const pageErrors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
  if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') pageErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 200));
};
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++seq;
    pending.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
await send('Page.enable');
await send('Runtime.enable');
// Экран компьютера погас или окно перекрыто — Chrome считает вкладку скрытой и останавливает кадры: игра замирает.
await send('Emulation.setFocusEmulationEnabled', { enabled: true });

const quiet = async (ms = 900) => {
  // Ждём, пока закончатся появления окон (tweens) и загрузка картинок.
  await sleep(250);
  for (let t = 0; t < ms * 4; t += 150) {
    const busy = await ev(`(() => { const g = window.__tinkerGame; return g.scene.scenes.some((s) => s.sys.isActive() && (s.tweens.getTweens().some((tw) => !(tw.loop === -1 || tw.data?.some((d) => d.repeat === -1)) && !tw.targets?.some((o) => o?.name === 'popup' || o?.parentContainer?.getData?.('fx')) && !tw.isPaused() && tw.totalProgress < 1) || s.load.isLoading())); })()`);
    if (!busy && t >= ms) return;
    await sleep(150);
  }
};

const report = new Map();
let total = 0;
for (const [w, h] of SIZES)
  for (const lang of LANGS)
    for (const safe of SAFE) {
      const cfg = `${w}×${h} ${lang} ${safe.label}`;
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url });
      await sleep(400);
      await ev(`localStorage.clear(); localStorage.setItem('tinker-stack.save', ${JSON.stringify(JSON.stringify(SAVE))}); true`);
      await send('Page.navigate', { url: `${url}?lang=${lang}&store=fake&ads=fake${safe.q ? `&safe=${safe.q}` : ''}` });
      for (let i = 0; i < 120; i++) {
        await sleep(250);
        const ok = await ev(`!!window.__tinkerGame?.scene.getScenes(true).some((s) => s.scene.key === 'Menu')`).catch(() => false);
        if (ok) break;
      }
      await quiet(1500);
      for (const sc of SCENARIOS) {
        pageErrors.length = 0;
        const data = JSON.stringify(sc.data ?? {});
        // Каждый сценарий — с одного и того же сохранения (prep может его поменять) и пустым тестовым магазином.
        await ev(`(async () => { const { SaveService } = await import('/src/save/SaveService.ts'); localStorage.removeItem('tinker-stack.teststore'); SaveService.replace(${JSON.stringify(SAVE)}); ${sc.prep ?? ''}; return true; })()`);
        await ev(`(() => { document.querySelectorAll('body > *:not(#game)').forEach((e) => e.remove()); const g = window.__tinkerGame; const on = g.scene.getScenes(true); /* как в игре: прежняя сцена закрывается раньше, чем стартует новая */ const a = on.find((s) => s.scene.key === '${sc.scene}') ?? on[0]; for (const s of on) if (s !== a) s.scene.stop(); a.scene.start('${sc.scene}', ${data}); return true; })()`);
        // Сцена с картинками сначала догружает их (preload) — на загруженном компьютере это дольше паузы ниже.
        for (let i = 0; i < 200 && !(await ev(`window.__tinkerGame.scene.isActive('${sc.scene}')`)); i++) await sleep(150);
        await quiet(sc.scene === 'Game' ? 1600 : 1000);
        if (sc.open) {
          await ev(`(async () => { const s = window.__tinkerGame.scene.getScene('${sc.scene}'); const imp = (p) => import(p); const { t } = await import('/src/i18n/index.ts'); ${sc.open}; return true; })()`);
          await quiet(sc.html ? 400 : 1200);
        }
        if (sc.wait) await quiet(sc.wait);
        const found = (await ev(sc.html ? DOM_CHECK : PAGE_CHECK)).concat(sc.scene === 'Workshop' ? await ev(PLACES_CHECK) : []).concat(pageErrors.map((e) => 'ошибка в консоли: ' + e));
        if (SHOTS && `${w}x${h}` === SHOT_SIZE && safe === SAFE[0] && SHOT_LANGS.includes(lang) && (!SHOT_ONLY || SHOT_ONLY.includes(sc.name))) {
          const dir = join(SHOTS, lang);
          mkdirSync(dir, { recursive: true });
          const r = await send('Page.captureScreenshot', { format: 'png' });
          writeFileSync(join(dir, `${sc.name}.png`), Buffer.from(r.result.data, 'base64'));
        }
        for (const f of found) {
          const k = `${sc.name}: ${f}`;
          if (!report.has(k)) report.set(k, []);
          report.get(k).push(cfg);
          total++;
        }
        process.stdout.write(found.length ? 'x' : '.');
      }
      process.stdout.write(` ${cfg}\n`);
    }

console.log('');
if (report.size) {
  for (const [k, cfgs] of [...report.entries()].sort()) console.log(`✗ ${k}  [${cfgs.length === SIZES.length * LANGS.length * SAFE.length ? 'везде' : cfgs.join('; ')}]`);
  console.log(`\nНарушений раскладки: ${report.size} (${total} с учётом размеров и языков)`);
  stop();
  process.exit(1);
}
console.log('Раскладка в порядке ✓');
stop();
process.exit(0);
