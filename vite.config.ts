/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { artManifest } from './scripts/artPlugin';

// Версия — из package.json, сборка — число коммитов (растёт с каждым коммитом в main; без git — 0).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
let build = 0;
try {
  build = Number(execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()) || 0;
} catch {
  /* нет git — сборка 0 */
}

/**
 * Страница политики конфиденциальности (этап 10А.3, по образцу Glowtrail): site/privacy.html → privacy.html в сборке
 * и в dev-сервере. Почта поддержки записана в самой странице (та же, что SUPPORT_EMAIL в src/feedback.ts — сверяет тест).
 */
function privacyPage(): Plugin {
  const render = () => readFileSync('site/privacy.html', 'utf8');
  return {
    name: 'privacy-page',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'privacy.html', source: render() });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split('?')[0].endsWith('/privacy.html')) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(render());
      });
    },
  };
}

// Приложение (npm run build:app, режим app): номер сборки — versionCode из app-build.json (scripts/app-version.ts).
const appBuild = existsSync('app-build.json') ? (JSON.parse(readFileSync('app-build.json', 'utf8')) as { build: number }).build : 0;

export default defineConfig(({ command, isPreview, mode }) => ({
  // На GitHub Pages игра живёт по адресу /tinker-stack/; dev-сервер — в корне, vite preview — как на Pages.
  // Приложение (Capacitor, режим app): относительные пути — файлы лежат внутри APK.
  base: mode === 'app' ? './' : command === 'build' || isPreview ? '/tinker-stack/' : '/',
  // Список картинок public/art/ для загрузки (этап 10Б.1, src/ui/art.ts).
  // Страница конфиденциальности (этап 10А.3) — в сборку как privacy.html.
  plugins: [artManifest(), privacyPage()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: mode === 'app' ? appBuild : build,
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
