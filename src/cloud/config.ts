// Настройки Supabase берутся из переменных окружения сборки (.env / .env.production).
// Если их нет — облачные функции выключены, игра работает как раньше (только локальное сохранение).

import { isNative, WEB_URL } from '../platform';

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';

export function cloudConfigured(): boolean {
  return SUPABASE_URL.startsWith('https://') && SUPABASE_ANON_KEY.length > 20;
}

/** Куда вернуть игрока по ссылке из письма (подтверждение почты, сброс пароля). */
export function redirectUrl(): string {
  // В приложении страница — файл внутри APK: ссылки из писем (подтверждение, сброс пароля) ведут в веб-версию.
  if (isNative()) return WEB_URL;
  if (typeof location === 'undefined') return '';
  return `${location.origin}${import.meta.env.BASE_URL}`;
}
