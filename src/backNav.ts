// Кнопка и жест «Назад» на Android (@capacitor/app backButton, predictive back — enableOnBackInvokedCallback).
// Перенесено из Glowtrail (этап 10А.2):
// 1) открыто окно — закрыть его (HTML-окно аккаунта или имени, карточки правил, окно Modal — сверху вниз);
// 2) экран — вернуться на трассу (с уровня — как кнопка «Меню», со вкладок — на трассу, из статистики — в профиль);
// 3) на трассе — спросить «Выйти из игры?».
// Окна регистрируются сами (Modal — в конструкторе), решение по сценам — чистая функция backAction (тест).

/** Окна, которые закрывает «Назад»: последнее открытое — первым. */
const stack: (() => void)[] = [];

/** Зарегистрировать окно: close вызывается по «Назад». Возвращает функцию снятия (при закрытии окна). */
export function pushBack(close: () => void): () => void {
  stack.push(close);
  return () => {
    const i = stack.lastIndexOf(close);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Закрыть верхнее окно; false — окон нет. */
export function popBack(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top();
  return true;
}

export const openWindows = () => stack.length;

export type BackAction =
  | { kind: 'html' } // HTML-окно поверх игры (аккаунт, имя)
  | { kind: 'window' } // окно Modal
  | { kind: 'rules' } // карточки правил поверх уровня
  | { kind: 'ignore' } // загрузка и сцены въезда в мир — ждём их окончания (их пропускают тапом)
  | { kind: 'level' } // уровень → на трассу (GameScene, APP_BACK)
  | { kind: 'exit' } // трасса → «Выйти из игры?»
  | { kind: 'go'; scene: string };

/** Сцены, где «Назад» ничего не делает. */
const IGNORE = ['Boot', 'Preload', 'ScrapyardIntro', 'FactoryIntro'];

/** Что делать по «Назад»: active — ключи активных сцен, windows — открытых окон, html — открыто HTML-окно. */
export function backAction(active: string[], windows: number, html: boolean): BackAction {
  if (html) return { kind: 'html' };
  if (active.includes('Rules')) return { kind: 'rules' };
  if (windows > 0) return { kind: 'window' };
  if (active.some((k) => IGNORE.includes(k))) return { kind: 'ignore' };
  if (active.includes('Game')) return { kind: 'level' };
  if (active.includes('Menu')) return { kind: 'exit' };
  if (active.includes('Stats')) return { kind: 'go', scene: 'Profile' };
  return { kind: 'go', scene: 'Menu' }; // мастерская, магазин, профиль
}
