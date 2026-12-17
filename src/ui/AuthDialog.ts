// Окна аккаунта поверх игры: вход, регистрация, «забыли пароль», новый пароль, управление аккаунтом.
// Это обычные HTML-формы (не Phaser): так работают менеджеры паролей, автозаполнение и клавиатура телефона.

import { Account, AccountError } from '../cloud/account';
import { isolateFromGame } from './domIsolation';
import { artMode } from './art';
import { FONT } from './theme';
import { t } from '../i18n';
import { PASSWORD_MIN, validateEmail, validatePassword, validatePasswordPair } from '../cloud/validate';

export type AuthMode = 'login' | 'register' | 'forgot' | 'recovery' | 'change' | 'account';

const STYLE_ID = 'ts-auth-style';
const CSS = `
.ts-auth { position: fixed; inset: 0; z-index: 20; display: flex; align-items: flex-start; justify-content: center;
  padding: max(24px, env(safe-area-inset-top)) 16px 16px; background: rgba(20, 12, 6, .8); overflow-y: auto;
  font-family: "Trebuchet MS", "Avenir Next", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; }
.ts-auth__card { position: relative; width: 100%; max-width: 380px; margin-top: 4vh; background: #3a2618; color: #fff4dc;
  border: 3px solid #7a5232; border-radius: 24px; padding: 22px 20px 20px; box-shadow: 0 10px 30px rgba(0,0,0,.45); }
.ts-auth h2 { margin: 0 0 14px; font-size: 24px; text-align: center; }
.ts-auth p { margin: 0 0 12px; font-size: 15px; line-height: 1.4; color: #e0c49c; text-align: center; }
.ts-auth__tabs { display: flex; gap: 6px; margin-bottom: 16px; background: #24170f; border-radius: 14px; padding: 4px; }
.ts-auth__tabs button { flex: 1; border: 0; border-radius: 11px; padding: 10px 0; font: inherit; font-size: 16px; font-weight: bold;
  background: transparent; color: #d1b48c; cursor: pointer; }
.ts-auth__tabs button[aria-selected="true"] { background: #6b4426; color: #fff4dc; }
.ts-auth label { display: block; font-size: 14px; color: #d1b48c; margin: 10px 0 6px; }
.ts-auth input { width: 100%; box-sizing: border-box; font: inherit; font-size: 17px; color: #fff4dc; background: #24170f;
  border: 2px solid #7a5232; border-radius: 14px; padding: 12px 14px; outline: none; }
.ts-auth input:focus { border-color: #ff9f43; }
.ts-auth__pw { position: relative; }
.ts-auth__pw input { padding-right: 92px; }
.ts-auth__show { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: 0; background: transparent;
  color: #d1b48c; font: inherit; font-size: 14px; padding: 8px; cursor: pointer; }
.ts-auth__btn { display: block; width: 100%; margin-top: 16px; border: 0; border-radius: 16px; padding: 14px; font: inherit;
  font-size: 18px; font-weight: bold; cursor: pointer; background: #ff9f43; color: #3a1d05; box-shadow: 0 4px 0 #c96a14; }
.ts-auth__btn:disabled { opacity: .6; cursor: default; }
.ts-auth__btn--ghost { background: #6b4426; color: #fff4dc; box-shadow: 0 4px 0 #3e2614; }
.ts-auth__btn--danger { background: #d9534f; color: #fff; box-shadow: 0 4px 0 #a33a37; }
.ts-auth__link { display: block; margin: 14px auto 0; border: 0; background: transparent; color: #d1b48c; font: inherit;
  font-size: 15px; text-decoration: underline; cursor: pointer; }
.ts-auth__msg { min-height: 20px; margin-top: 12px; font-size: 15px; text-align: center; }
.ts-auth__msg--error { color: #ff8a8a; }
.ts-auth__msg--ok { color: #8fe3a0; }
.ts-auth__close { position: absolute; right: 10px; top: 8px; border: 0; background: transparent; color: #d1b48c;
  font-size: 28px; line-height: 1; padding: 6px 10px; cursor: pointer; }
.ts-auth__hint { font-size: 13px; color: #b8956b; margin-top: 6px; }
.ts-auth__avatars { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
.ts-auth__avatars button { width: 72px; height: 72px; border-radius: 50%; border: 3px solid #8a6a40; background: #f3e3c3; padding: 0;
  cursor: pointer; overflow: hidden; }
.ts-auth__avatars button[aria-pressed="true"] { border-color: #ff9f43; box-shadow: 0 0 0 3px rgba(255,159,67,.45); }
.ts-auth__avatars img { width: 100%; height: 100%; display: block; }
.ts-auth__row { display: flex; gap: 10px; }
.ts-auth__row .ts-auth__btn { flex: 1; }
/* Низкий экран (375×667 и ниже): окно помещается без прокрутки — меньше отступов и шрифтов. */
@media (max-height: 700px) {
  .ts-auth { padding-top: max(10px, env(safe-area-inset-top)); }
  .ts-auth__card { margin-top: 0; padding: 14px 16px 12px; }
  .ts-auth h2 { margin-bottom: 8px; font-size: 20px; }
  .ts-auth p { margin-bottom: 8px; font-size: 14px; line-height: 1.3; }
  .ts-auth__tabs { margin-bottom: 8px; }
  .ts-auth__tabs button { padding: 8px 0; }
  .ts-auth label { margin: 6px 0 4px; }
  .ts-auth input { padding: 10px 12px; font-size: 16px; }
  .ts-auth__btn { margin-top: 10px; padding: 11px; font-size: 17px; }
  .ts-auth__link { margin-top: 8px; }
  .ts-auth__msg { min-height: 0; margin-top: 6px; }
  .ts-auth__hint { margin-top: 4px; }
}
`;

/**
 * Режим картинок (10В.5): те же окна в стиле игры — стальная панель panel_large, заголовок на красной ленте ribbon,
 * поля — утопленные ячейки slot, кнопки — button_yellow / button_steel, крестик — button_close, шрифт Russo One.
 * Картинки — из public/art/ui (BASE_URL: на Pages — /tinker-stack/, в приложении — ./).
 */
const ui = (name: string) => `url("${import.meta.env.BASE_URL}art/ui/${name}.webp")`;
const ART_CSS = `
.ts-art .ts-auth { font-family: ${FONT}; align-items: center; }
.ts-art .ts-auth__card { background: none; border: 0 solid transparent; border-radius: 0; box-shadow: none;
  border-image: ${ui('panel_large')} 56 56 50 50 fill / 30px 30px 27px 27px stretch; padding: 58px 38px 40px;
  margin-top: 34px; filter: drop-shadow(0 12px 24px rgba(0,0,0,.55)); }
.ts-art .ts-auth h2 { position: relative; margin: -86px -52px 14px; height: 58px; line-height: 54px; padding: 0 56px;
  border: 0 solid transparent; border-image: ${ui('ribbon')} 0 70 fill / 0 36px stretch; font-weight: normal;
  font-size: 25px; color: #fff4dc; text-shadow: 0 3px 3px #4a0d0d; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ts-art .ts-auth p { font-family: "Trebuchet MS", "Avenir Next", "Segoe UI", system-ui, sans-serif; color: #e8d3b0; }
.ts-art .ts-auth label { color: #f2d48a; font-size: 14px; }
.ts-art .ts-auth input { font-family: "Trebuchet MS", "Avenir Next", "Segoe UI", system-ui, sans-serif; background: none;
  border: 0 solid transparent; border-radius: 0; border-image: ${ui('slot')} 48 fill / 16px stretch; padding: 14px 16px; }
.ts-art .ts-auth input:focus { filter: drop-shadow(0 0 4px rgba(255,200,80,.85)); }
.ts-art .ts-auth input::placeholder { color: #9b8d7a; }
.ts-art .ts-auth__show { right: 24px; color: #f2d48a; }
.ts-art .ts-auth__pw input { padding-right: 110px; }
.ts-art .ts-auth__tabs { background: none; padding: 0; gap: 10px; }
.ts-art .ts-auth__tabs button, .ts-art .ts-auth__btn--ghost { background: none; border: 0 solid transparent; border-radius: 0;
  box-shadow: none; border-image: ${ui('button_steel')} 0 40 fill / 0 20px stretch; color: #fff; text-shadow: 0 2px 3px #1a1d20;
  font-weight: normal; }
.ts-art .ts-auth__tabs button { height: 48px; padding: 0 10px 4px; font-size: 15px; }
.ts-art .ts-auth__tabs button[aria-selected="true"], .ts-art .ts-auth__btn { background: none; border: 0 solid transparent;
  border-radius: 0; box-shadow: none; border-image: ${ui('button_yellow')} 0 40 fill / 0 20px stretch; color: #3a1d05;
  text-shadow: none; font-weight: normal; }
.ts-art .ts-auth__btn { height: 60px; padding: 0 12px 10px; font-size: 19px; }
.ts-art .ts-auth__btn:active { filter: brightness(.92); transform: translateY(2px); }
.ts-art .ts-auth__btn.ts-auth__btn--ghost { border-image: ${ui('button_steel')} 0 40 fill / 0 20px stretch; color: #fff;
  text-shadow: 0 2px 3px #1a1d20; }
.ts-art .ts-auth__btn.ts-auth__btn--danger { border-image: none; background: #b8443c; border-radius: 14px; box-shadow: inset 0 -6px 0 #7e2a24;
  color: #fff; padding-bottom: 6px; }
.ts-art .ts-auth__close { z-index: 2; right: -18px; top: -18px; width: 50px; height: 50px; padding: 0; font-size: 0; color: transparent;
  background: ${ui('button_close')} center / contain no-repeat; filter: drop-shadow(0 3px 4px rgba(0,0,0,.5)); }
.ts-art .ts-auth__link { color: #f2d48a; }
.ts-art .ts-auth__avatars button { border-color: #9aa0a6; background: #2b2f33; }
.ts-art .ts-auth__avatars img { object-fit: cover; }
.ts-art .ts-auth__avatars button[aria-pressed="true"] { border-color: #ffc233; box-shadow: 0 0 0 3px rgba(255,194,51,.5); }
@media (max-height: 700px) {
  .ts-art .ts-auth__card { padding: 50px 32px 34px; margin-top: 30px; }
  .ts-art .ts-auth h2 { margin: -76px -46px 10px; font-size: 22px; }
  .ts-art .ts-auth__btn { height: 54px; margin-top: 10px; }
  .ts-art .ts-auth__tabs button { height: 44px; }
}
`;

/** Стили окон поверх игры (аккаунт, имя) — общие; в режиме картинок — ещё стиль игры (класс ts-art у html). */
export function ensureStyle() {
  document.documentElement.classList.toggle('ts-art', artMode().mode === 'art');
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS + ART_CSS;
  document.head.appendChild(s);
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & Record<string, unknown> = {}, ...children: (Node | string)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('aria-') || k === 'autocomplete' || k === 'inputmode' || k === 'role') e.setAttribute(k, String(v));
    else (e as unknown as Record<string, unknown>)[k] = v;
  }
  e.append(...children);
  return e;
}

function passwordField(id: string, label: string, autocomplete: string) {
  const input = el('input', { id, type: 'password', autocomplete: autocomplete as AutoFill, required: true, minLength: PASSWORD_MIN, maxLength: 72 });
  const show = el('button', { type: 'button', class: 'ts-auth__show', textContent: t('pw_show') });
  show.addEventListener('click', () => {
    const hidden = input.type === 'password';
    input.type = hidden ? 'text' : 'password';
    show.textContent = hidden ? t('pw_hide') : t('pw_show');
  });
  return { input, node: el('div', {}, el('label', { htmlFor: id, textContent: label }), el('div', { class: 'ts-auth__pw' }, input, show)) };
}

let current: { close: () => void } | null = null;

/**
 * Phaser слушает нажатия на всём окне и считает клик вне холста нажатием в игре — поэтому окно
 * изолировано от игры (isolateFromGame), а на время показа ввод игры выключается (хуки ставит main.ts).
 */
let gameInput: { pause: () => void; resume: () => void } | null = null;

export function setGameInputHooks(hooks: { pause: () => void; resume: () => void }) {
  gameInput = hooks;
}

/** Выключить / включить ввод игры на время своего HTML-окна (окно имени). */
export const pauseGameInput = () => gameInput?.pause();
export const resumeGameInput = () => gameInput?.resume();


/**
 * Открывает окно аккаунта. onClose вызывается при закрытии (после входа/выхода — чтобы экран обновился).
 * Повторный вызов заменяет открытое окно.
 */
export interface AuthDialogOptions {
  onClose?: () => void;
  email?: string;
  message?: { text: string; ok?: boolean };
  /** Заголовок и текст вместо обычных (например, «Сохрани прогресс» после первой победы). */
  intro?: { title: string; text: string };
  /** Показать ссылку «Не сейчас» под формой. */
  later?: boolean;
}

export function openAuthDialog(mode: AuthMode, opts: AuthDialogOptions = {}) {
  ensureStyle();
  current?.close();
  const root = el('div', { class: 'ts-auth', role: 'dialog', 'aria-modal': 'true' });
  const card = el('div', { class: 'ts-auth__card' });
  root.append(card);
  // Клавиши из формы не должны доходить до игры (Enter в меню запускает уровень).
  root.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
  });
  root.addEventListener('keyup', (e) => e.stopPropagation());
  isolateFromGame(root);
  // Закрываем по затемнению на 'click' — последнем событии нажатия. Если закрыть раньше
  // (на pointerdown), остаток того же нажатия (mousedown/click) попадёт уже в игру.
  root.addEventListener('click', (e) => {
    if (e.target === root) close();
  });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.remove();
    current = null;
    // Ввод игры — чуть позже: на телефоне после касания ещё приходят эмулированные клики мыши.
    setTimeout(() => {
      if (!current) gameInput?.resume();
    }, 150);
    opts.onClose?.();
  };
  current = { close };

  const render = (m: AuthMode, email = opts.email ?? '', message?: { text: string; ok?: boolean }) => {
    card.replaceChildren();
    card.append(el('button', { type: 'button', class: 'ts-auth__close', 'aria-label': t('close'), textContent: '×', onclick: close }));
    const msg = el('div', { class: 'ts-auth__msg', role: 'status' });
    const say = (text: string, ok = false) => {
      msg.textContent = text;
      msg.className = `ts-auth__msg ${ok ? 'ts-auth__msg--ok' : 'ts-auth__msg--error'}`;
    };
    if (message) say(message.text, message.ok);

    if (!Account.configured) {
      card.append(
        el('h2', { textContent: t('account') }),
        el('p', { textContent: t('auth_no_server') }),
        el('button', { type: 'button', class: 'ts-auth__btn ts-auth__btn--ghost', textContent: t('ok'), onclick: close }),
      );
      return;
    }

    // Обёртка для кнопок отправки: блокируем повторное нажатие, показываем ошибку.
    const run = async (btn: HTMLButtonElement, fn: () => Promise<void>) => {
      btn.disabled = true;
      say('');
      try {
        await fn();
      } catch (e) {
        say(e instanceof AccountError ? e.message : t('e_generic'));
      } finally {
        btn.disabled = false;
      }
    };

    if (m === 'login' || m === 'register') {
      const tabs = el(
        'div',
        { class: 'ts-auth__tabs', role: 'tablist' },
        el('button', { type: 'button', role: 'tab', 'aria-selected': String(m === 'login'), textContent: t('auth_login_tab'), onclick: () => render('login', emailIn.value) }),
        el('button', { type: 'button', role: 'tab', 'aria-selected': String(m === 'register'), textContent: t('auth_register_tab'), onclick: () => render('register', emailIn.value) }),
      );
      const emailIn = el('input', { id: 'ts-email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true, value: email, maxLength: 254 });
      const pw = passwordField('ts-pw', t('auth_password'), m === 'login' ? 'current-password' : 'new-password');
      const pw2 = m === 'register' ? passwordField('ts-pw2', t('auth_password_again'), 'new-password') : null;
      const submit = el('button', { type: 'submit', class: 'ts-auth__btn', textContent: m === 'login' ? t('login') : t('auth_register') });
      const form = el('form', { noValidate: true }, el('label', { htmlFor: 'ts-email', textContent: 'Email' }), emailIn, pw.node);
      if (pw2) form.append(pw2.node, el('div', { class: 'ts-auth__hint', textContent: t('auth_pw_min', { n: PASSWORD_MIN }) }));
      form.append(submit, msg);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const err = validateEmail(emailIn.value) ?? (pw2 ? validatePasswordPair(pw.input.value, pw2.input.value) : validatePassword(pw.input.value));
        if (err) return say(err);
        void run(submit, async () => {
          if (m === 'login') {
            await Account.signIn(emailIn.value, pw.input.value);
            close();
          } else {
            const res = await Account.signUp(emailIn.value, pw.input.value);
            if (res === 'signed_in') close();
            else render('login', emailIn.value, { text: t('auth_mail_sent', { email: emailIn.value.trim() }), ok: true });
          }
        });
      });
      if (opts.intro) card.append(el('h2', { textContent: opts.intro.title }), el('p', { textContent: opts.intro.text }));
      else {
        card.append(el('h2', { textContent: m === 'login' ? t('auth_login_tab') : t('auth_register_tab') }));
        if (m === 'register') card.append(el('p', { textContent: t('auth_register_note') }));
      }
      card.append(tabs, form);
      if (m === 'login') card.append(el('button', { type: 'button', class: 'ts-auth__link', textContent: t('auth_forgot'), onclick: () => render('forgot', emailIn.value) }));
      if (opts.later) card.append(el('button', { type: 'button', class: 'ts-auth__link', textContent: t('auth_not_now'), onclick: close }));
      return;
    }

    if (m === 'forgot') {
      const emailIn = el('input', { id: 'ts-email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true, value: email });
      const submit = el('button', { type: 'submit', class: 'ts-auth__btn', textContent: t('auth_send_link') });
      const form = el('form', { noValidate: true }, el('label', { htmlFor: 'ts-email', textContent: 'Email' }), emailIn, submit, msg);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const err = validateEmail(emailIn.value);
        if (err) return say(err);
        void run(submit, async () => {
          await Account.requestPasswordReset(emailIn.value);
          say(t('auth_reset_sent'), true);
        });
      });
      card.append(
        el('h2', { textContent: t('auth_new_password') }),
        el('p', { textContent: t('auth_reset_note') }),
        form,
        el('button', { type: 'button', class: 'ts-auth__link', textContent: t('auth_back_login'), onclick: () => render('login', emailIn.value) }),
      );
      return;
    }

    if (m === 'recovery' || m === 'change') {
      const pw = passwordField('ts-pw', t('auth_new_password'), 'new-password');
      const pw2 = passwordField('ts-pw2', t('auth_again'), 'new-password');
      const submit = el('button', { type: 'submit', class: 'ts-auth__btn', textContent: t('auth_save_password') });
      // Скрытое поле email помогает менеджеру паролей понять, к какому аккаунту пароль.
      const hiddenEmail = el('input', { type: 'email', autocomplete: 'username', value: Account.user?.email ?? '', hidden: true });
      const form = el('form', { noValidate: true }, hiddenEmail, pw.node, pw2.node, el('div', { class: 'ts-auth__hint', textContent: t('auth_pw_min', { n: PASSWORD_MIN }) }), submit, msg);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const err = validatePasswordPair(pw.input.value, pw2.input.value);
        if (err) return say(err);
        void run(submit, async () => {
          await Account.updatePassword(pw.input.value);
          render('account', '', { text: t('auth_pw_updated'), ok: true });
        });
      });
      card.append(el('h2', { textContent: m === 'recovery' ? t('auth_set_new_password') : t('auth_change_password') }), form);
      return;
    }

    // m === 'account'
    if (!Account.user) return render('login');
    const status: Record<string, string> = {
      synced: t('sync_synced'),
      syncing: t('sync_syncing'),
      offline: t('sync_offline'),
      off: '',
    };
    const logout = el('button', { type: 'button', class: 'ts-auth__btn ts-auth__btn--ghost', textContent: t('auth_logout') });
    logout.addEventListener('click', () =>
      void run(logout, async () => {
        await Account.signOut();
        close();
      }),
    );
    card.append(
      el('h2', { textContent: t('account') }),
      el('p', { textContent: t('auth_logged_as', { email: Account.user.email ?? t('auth_player') }) }),
      ...(status[Account.syncStatus] ? [el('p', { textContent: status[Account.syncStatus] })] : []),
      el('button', { type: 'button', class: 'ts-auth__btn ts-auth__btn--ghost', textContent: t('auth_change_password'), onclick: () => render('change') }),
      logout,
      el('button', { type: 'button', class: 'ts-auth__link', textContent: t('auth_delete'), onclick: () => renderDelete() }),
      msg,
    );
  };

  const renderDelete = () => {
    card.replaceChildren();
    const msg = el('div', { class: 'ts-auth__msg ts-auth__msg--error', role: 'status' });
    const confirmBtn = el('button', { type: 'button', class: 'ts-auth__btn ts-auth__btn--danger', textContent: t('auth_delete_forever') });
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      try {
        await Account.deleteAccount();
        close();
      } catch (e) {
        msg.textContent = e instanceof AccountError ? e.message : t('auth_delete_failed');
        confirmBtn.disabled = false;
      }
    });
    card.append(
      el('button', { type: 'button', class: 'ts-auth__close', 'aria-label': t('close'), textContent: '×', onclick: close }),
      el('h2', { textContent: t('auth_delete_q') }),
      el('p', { textContent: t('auth_delete_text', { email: Account.user?.email ?? '' }) }),
      confirmBtn,
      el('button', { type: 'button', class: 'ts-auth__btn ts-auth__btn--ghost', textContent: t('auth_keep'), onclick: () => render('account') }),
      msg,
    );
  };

  render(mode, opts.email, opts.message);
  document.body.appendChild(root);
  gameInput?.pause();
  return close;
}

export function isAuthDialogOpen() {
  return current !== null;
}
