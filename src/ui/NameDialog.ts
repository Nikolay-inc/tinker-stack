// Окно «Как тебя зовут?» (этап 9.1, по образцу NameDialog Glowtrail): поле имени — настоящий <input> (на телефоне
// открывается клавиатура) и, при первом знакомстве, выбор енота — цвет комбинезона из открытых. HTML поверх игры,
// стили — общие с окном аккаунта (AuthDialog).

import { AVATARS, isAvatarUnlocked } from '../core/avatars';
import { t } from '../i18n';
import { defaultName, getProfile, NAME_MAX, ownedSkins, setAvatar, setName, skipName, totalStars } from '../profile';
import { el, ensureStyle, pauseGameInput, resumeGameInput } from './AuthDialog';
import { isolateFromGame } from './domIsolation';
import { avatarArt, drawFace } from './raccoon';
import { artUrlOf } from './art';

export interface NameDialogOptions {
  /** Показать выбор енота (первое знакомство). */
  withAvatars: boolean;
  /** Вторая кнопка: «Пропустить» при знакомстве, «Отмена» при смене имени. */
  secondary: 'skip' | 'cancel';
  onClose: () => void;
}

/** Голова енота картинкой (data URL) для HTML-кнопки. */
function faceUrl(id: number): string {
  // Режим картинок (10В.5): аватары 1–6 — картинки avatars/avatar_N, как в профиле.
  const art = avatarArt(id);
  const url = art ? artUrlOf(art) : null;
  if (url) return url;
  const c = document.createElement('canvas');
  c.width = c.height = 144;
  const ctx = c.getContext('2d');
  if (ctx) drawFace(ctx, 144, AVATARS[id]);
  return c.toDataURL();
}

export function showNameDialog(opts: NameDialogOptions) {
  ensureStyle();
  const profile = getProfile();
  let selected = profile.avatar;
  const root = el('div', { class: 'ts-auth', role: 'dialog', 'aria-modal': 'true' });
  const card = el('div', { class: 'ts-auth__card' });
  root.append(card);
  isolateFromGame(root);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.remove();
    setTimeout(resumeGameInput, 150);
    opts.onClose();
  };
  const input = el('input', { type: 'text', maxLength: NAME_MAX, placeholder: defaultName(), value: profile.name ?? '', autocomplete: 'off', 'aria-label': t('name_label') });
  input.style.textAlign = 'center';
  const done = () => {
    setName(input.value);
    if (opts.withAvatars) setAvatar(selected);
    close();
  };
  root.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') done();
    if (e.key === 'Escape') (opts.secondary === 'skip' ? skipName() : undefined, close());
  });
  root.addEventListener('keyup', (e) => e.stopPropagation());

  card.append(el('h2', { textContent: t(opts.withAvatars ? 'name_title_first' : 'name_title') }), input);
  if (opts.withAvatars) {
    const stars = totalStars();
    const row = el('div', { class: 'ts-auth__avatars' });
    const buttons = AVATARS.filter((a) => isAvatarUnlocked(a.id, stars, ownedSkins())).map((a) => {
      const b = el('button', { type: 'button', 'aria-label': t('avatar_n', { n: a.id + 1 }), 'aria-pressed': String(a.id === selected) }, el('img', { src: faceUrl(a.id), alt: '' }));
      b.addEventListener('click', () => {
        selected = a.id;
        buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      });
      return b;
    });
    row.append(...buttons);
    card.append(el('p', { textContent: t('name_pick_raccoon') }), row);
  }
  card.append(
    el(
      'div',
      { class: 'ts-auth__row' },
      el('button', {
        type: 'button',
        class: 'ts-auth__btn ts-auth__btn--ghost',
        textContent: t(opts.secondary === 'skip' ? 'skip' : 'cancel'),
        onclick: () => {
          if (opts.secondary === 'skip') skipName();
          close();
        },
      }),
      el('button', { type: 'button', class: 'ts-auth__btn', textContent: t('done'), onclick: done }),
    ),
  );
  document.body.appendChild(root);
  pauseGameInput();
  return close;
}
