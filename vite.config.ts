/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Версия — из package.json, сборка — число коммитов (растёт с каждым коммитом в main; без git — 0).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
let build = 0;
try {
  build = Number(execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()) || 0;
} catch {
  /* нет git — сборка 0 */
}

export default defineConfig(({ command, isPreview }) => ({
  // На GitHub Pages игра живёт по адресу /tinker-stack/; dev-сервер — в корне, vite preview — как на Pages.
  base: command === 'build' || isPreview ? '/tinker-stack/' : '/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: build,
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Тесты по всем уровням (решатель, безопасное начало, облегчение) с ростом числа уровней идут дольше 5 с.
    testTimeout: 60_000,
    // Между тестами — пауза в цикле событий: иначе длинные синхронные тесты одного файла
    // не дают воркеру ответить vitest (Timeout calling "onTaskUpdate").
    setupFiles: ['tests/setup.ts'],
  },
}));
