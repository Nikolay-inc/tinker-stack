// npm run icons — иконка и заставка приложения из кода (этап 10А.3, по образцу Glowtrail). Рисунок —
// scripts/icon-art.ts: голова енота-механика в кепке, гаечный ключ, стальной стеллаж. SVG → PNG через sharp, дальше
// `capacitor-assets generate --android` нарежет размеры иконки; монохромный слой (тематические значки Android 13+)
// и значок заставки (SplashScreen API) — здесь же, их capacitor-assets не делает. Заодно — public/favicon.svg.
//
// Адаптивная иконка Android: фон (стеллаж) и передний слой (енот с ключом) в одном масштабе (ADAPTIVE_K), чтобы
// енот с ключом попадал в безопасный круг при любой маске, а края фона были продолжением той же сцены.

import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { BG, doc, head, rack, S, scaled, vignette, wrench } from './icon-art';

const OUT = 'assets';
// Слои показываются с отступом 16,7 % (ic_launcher.xml): безопасный круг 66 dp — радиус ~469 из 1024 слоя;
// дальняя точка енота с ключом — ~455 от центра, поэтому слои в натуральную величину.
const ADAPTIVE_K = 1;

const hero = (color = true) => (color ? `${wrench()}${head()}` : head(512, 560, 5, false));
const icon = doc(`${rack()}${hero()}${vignette}`);
const foreground = doc(scaled(ADAPTIVE_K, hero()));
const background = doc(`${scaled(ADAPTIVE_K, rack())}${vignette}`);
/** Монохромный слой: белый силуэт головы енота в кепке на прозрачном, там же, где передний слой. */
const monochrome = doc(scaled(ADAPTIVE_K, hero(false)));
/** Заставка 2732×2732 (для старого способа заставки): цвет игры, по центру — иконка. */
const splash = doc(`<rect x="-2000" y="-2000" width="6000" height="6000" fill="${BG}"/>${scaled(0.34, `${hero()}`)}`, 2732);

/** favicon: та же иконка в скруглённом квадрате. */
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
<defs>${doc('').replace(/^<svg[^>]*><defs>/, '').replace(/<\/defs><\/svg>$/, '')}<clipPath id="round"><rect width="${S}" height="${S}" rx="224"/></clipPath></defs>
<g clip-path="url(#round)">${rack()}${hero()}${vignette}</g>
</svg>`;

async function png(svg: string, file: string, flatten = false) {
  let img = sharp(Buffer.from(svg));
  if (flatten) img = img.flatten({ background: BG }).removeAlpha();
  await img.png().toFile(`${OUT}/${file}`);
  console.log('✓', `${OUT}/${file}`);
}

/**
 * Android-ресурсы, которых не делает capacitor-assets: монохромный слой (те же размеры и отступ, что у переднего
 * слоя — mipmap-anydpi-v26/ic_launcher.xml) и значок заставки SplashScreen API (Android 12+: 288 dp, видимая часть —
 * круг 192 dp) — вся иконка кругом.
 */
async function androidRes() {
  const RES = 'android/app/src/main/res';
  if (!existsSync(RES)) return;
  const dens: [string, number][] = [['ldpi', 0.75], ['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]];
  for (const [d, k] of dens) {
    mkdirSync(`${RES}/mipmap-${d}`, { recursive: true });
    await sharp(Buffer.from(monochrome)).resize(Math.round(108 * k)).png().toFile(`${RES}/mipmap-${d}/ic_launcher_monochrome.png`);
  }
  mkdirSync(`${RES}/drawable-xxxhdpi`, { recursive: true });
  const round = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><circle cx="${S / 2}" cy="${S / 2}" r="${S / 2}" fill="#fff"/></svg>`;
  const disc = await sharp(`${OUT}/icon-only.png`)
    .resize(192 * 4)
    .composite([{ input: await sharp(Buffer.from(round)).resize(192 * 4).png().toBuffer(), blend: 'dest-in' }])
    .png()
    .toBuffer();
  await sharp({ create: { width: 288 * 4, height: 288 * 4, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: disc, gravity: 'center' }])
    .png()
    .toFile(`${RES}/drawable-xxxhdpi/splash_icon.png`);
  console.log('✓', `${RES}: ic_launcher_monochrome, splash_icon`);
}

mkdirSync(`${OUT}/src`, { recursive: true });
writeFileSync(`${OUT}/src/icon.svg`, icon);
await png(icon, 'icon-only.png', true);
await png(foreground, 'icon-foreground.png');
await png(background, 'icon-background.png', true);
await png(splash, 'splash.png', true);
await png(splash, 'splash-dark.png', true);
await androidRes();
writeFileSync('public/favicon.svg', favicon);
console.log('✓ public/favicon.svg');
// Размеры иконки и старой заставки — capacitor-assets; он же переформатирует манифест — возвращаем наш как был.
const manifest = 'android/app/src/main/AndroidManifest.xml';
const keep = existsSync(manifest) ? readFileSync(manifest, 'utf8') : null;
execSync(`npx capacitor-assets generate --android --iconBackgroundColor '${BG}' --splashBackgroundColor '${BG}' --splashBackgroundColorDark '${BG}'`, { stdio: 'ignore' });
if (keep !== null) writeFileSync(manifest, keep);
console.log('✓ capacitor-assets: размеры для Android');
patchAdaptive();

/**
 * После capacitor-assets (он переписывает mipmap-anydpi-v26/ic_launcher*.xml и форматирование манифеста):
 * в адаптивную иконку — монохромный слой с тем же отступом, что у переднего.
 */
function patchAdaptive() {
  for (const f of ['ic_launcher', 'ic_launcher_round']) {
    const p = `android/app/src/main/res/mipmap-anydpi-v26/${f}.xml`;
    if (!existsSync(p)) continue;
    const s = readFileSync(p, 'utf8');
    if (s.includes('<monochrome>')) continue;
    writeFileSync(
      p,
      s.replace(
        '</adaptive-icon>',
        `    <!-- Тематические значки (Android 13+): белый силуэт енота в кепке, scripts/make-icons.ts. -->
    <monochrome>
        <inset android:drawable="@mipmap/ic_launcher_monochrome" android:inset="16.7%" />
    </monochrome>
</adaptive-icon>`,
      ),
    );
  }
  console.log('✓ ic_launcher.xml: монохромный слой');
}
