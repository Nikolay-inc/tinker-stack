// Плагин Vite (этап 10Б.1): модуль `virtual:art-manifest` — список картинок из public/art/ с размерами.
// Игра грузит только то, что реально лежит в папке: нет файла — эта часть остаётся графикой в коде (src/ui/art.ts).
// Образец экрана (preview_*) и описание (README) — не для игры.

import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const ID = 'virtual:art-manifest';
const RESOLVED = '\0' + ID;
const IMAGE = /\.(png|webp|jpe?g)$/i;
/** Не для игры: образец экрана и описание набора — в сборку не кладём. */
const NOT_GAME = /^(preview_.*|README\d*\.md)$/i;
/** Не для игры (10В.0): иконка приложения из Figma — исходник для `npm run icons`, не в список картинок и не в сборку. */
const NOT_GAME_DIRS = ['brand'];

/** Файлы картинок папки (рекурсивно): путь от папки через «/» и размер в байтах, по алфавиту. */
export function scanArt(dir: string): { p: string; b: number }[] {
  if (!existsSync(dir)) return [];
  const out: { p: string; b: number }[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (d !== dir || !NOT_GAME_DIRS.includes(name)) walk(full);
      }
      else if (IMAGE.test(name) && !NOT_GAME.test(name)) out.push({ p: relative(dir, full).split(sep).join('/'), b: st.size });
    }
  };
  walk(dir);
  return out;
}

/** Площадки дворов мастерской (10В.3): workshop/<район>/pads.json — центры площадок в долях картинки двора. */
export function scanPads(dir: string): Record<string, unknown> {
  const root = join(dir, 'workshop');
  if (!existsSync(root)) return {};
  const out: Record<string, unknown> = {};
  for (const d of readdirSync(root).sort()) {
    const f = join(root, d, 'pads.json');
    if (existsSync(f)) out[d] = JSON.parse(readFileSync(f, 'utf8'));
  }
  return out;
}

export function artManifest(dir = 'public/art'): Plugin {
  let outArt = '';
  return {
    configResolved: (c) => void (outArt = resolve(c.root, c.build.outDir, 'art')),
    // Vite копирует public/ целиком — убираем из сборки (и из APK) образец экрана и описание.
    closeBundle() {
      if (!existsSync(outArt)) return;
      for (const name of readdirSync(outArt)) if (NOT_GAME.test(name) || NOT_GAME_DIRS.includes(name)) rmSync(join(outArt, name), { recursive: true });
    },
    name: 'tinker-art-manifest',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(scanArt(dir))};\nexport const pads = ${JSON.stringify(scanPads(dir))};` : undefined),
    configureServer(server) {
      // Положили или убрали картинку во время npm run dev — список пересобирается, страница перезагружается.
      const refresh = (file: string) => {
        if (!file.includes(`${sep}public${sep}art${sep}`)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', refresh);
      server.watcher.on('unlink', refresh);
      // Площадки дворов (pads.json) входят в модуль — правка файла тоже его обновляет.
      server.watcher.on('change', (file) => file.endsWith('pads.json') && refresh(file));
    },
  };
}
