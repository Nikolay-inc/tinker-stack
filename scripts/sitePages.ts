// Страницы сайта (этап 10А.3, по образцу Glowtrail): site/<имя>.html → <имя>.html в сборке рядом с игрой и в
// dev-сервере. privacy — политика конфиденциальности, terms — условия использования (декларация «Статус продавца»
// в Google Play, App Store). Почта поддержки записана в самих страницах (та же, что SUPPORT_EMAIL — сверяет тест).

import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

export const SITE_PAGES = ['privacy', 'terms'] as const;

export function sitePages(): Plugin {
  const render = (name: string) => readFileSync(`site/${name}.html`, 'utf8');
  return {
    name: 'site-pages',
    generateBundle() {
      for (const name of SITE_PAGES) this.emitFile({ type: 'asset', fileName: `${name}.html`, source: render(name) });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        const name = SITE_PAGES.find((n) => path.endsWith(`/${n}.html`));
        if (!name) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(render(name));
      });
    },
  };
}
