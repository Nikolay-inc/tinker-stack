# Чек-лист релиза Android (Google Play)

Этап 10А: закрытое тестирование, только Android. С этапа 11 — реклама AdMob и покупки (раздел «Этап 11» внизу). Устройство проекта — CLAUDE.md, раздел
«Мобильное приложение Android (этап 10А)». Почта поддержки — `severgamessupport@gmail.com` (`SUPPORT_EMAIL` в
`src/feedback.ts`), политика — https://nikolay-inc.github.io/legal/tinker-stack/privacy.html, условия использования —
https://nikolay-inc.github.io/legal/tinker-stack/terms.html — страницы на сайте студии (репозиторий `Nikolay-inc/nikolay-inc.github.io`, папка
`legal/tinker-stack/`): после правки `site/*.html` — `npm run legal:sync` и коммит с пушем в репозиторий сайта.

## Upload key (один раз)

Ключ подписи загрузок. Потерять нельзя: без него (или без сброса через поддержку Google) обновления не загрузить.

```bash
mkdir -p android/keystore
keytool -genkeypair -v -keystore android/keystore/tinkerstack-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

`keytool` — из JDK (`/opt/homebrew/opt/openjdk@21/bin/keytool` или Android Studio). Пароль придумать самому и
сохранить в менеджере паролей вместе с копией `.jks`. Затем файл `android/keystore.properties`:

```text
storeFile=keystore/tinkerstack-upload.jks
storePassword=<пароль хранилища>
keyAlias=upload
keyPassword=<пароль ключа>
```

Оба файла в `.gitignore` — проверить: `git check-ignore android/keystore.properties android/keystore/tinkerstack-upload.jks`
(должен напечатать оба пути).

## Перед каждой загрузкой

- `npm test`, `npm run verify`, `npm run build` — зелёные; `main` задеплоен (политика и ссылки из писем ведут в
  веб-версию).
- `npm run android:bundle` → `artifacts/android/tinkerstack-<версия>-<сборка>.aab`. Номер сборки (`versionCode`)
  поднимается сам; `versionName` — из `package.json` (новая версия — поднять там). Закоммитить `app-build.json`.
- `npm run android:check` — всё зелёное (targetSdk 36, «игра», нет AD_ID и BILLING, подпись, номер больше прошлого).
- Поставить release-сборку на телефон или эмулятор (`npm run android:bundle -- --apk`, `adb install`): запуск,
  заставка, уровень, «Назад», сворачивание, вход в аккаунт.

## Play Console (один раз)

1. **Создать приложение**: название «Tinker Stack: Workshop Puzzle» — по-английски на всех языках карточки (язык по умолчанию — русский), тип — игра,
   бесплатное; принять правила. Пакет задаётся первой загрузкой: `com.severgames.tinkerstack` — после неё не меняется.
2. **Play App Signing** — оставить включённым (Google хранит ключ приложения, наш `.jks` — только upload key).
3. **Содержание приложения** (Policy → App content):
   - Политика конфиденциальности: https://nikolay-inc.github.io/legal/tinker-stack/privacy.html
   - Статус продавца → условия использования: https://nikolay-inc.github.io/legal/tinker-stack/terms.html
     (исходник — `site/terms.html`, выкладка — `npm run legal:sync`; RU/EN/UK, в игре — Профиль → «Условия использования»)
   - Реклама: до этапа 11 — **нет**; с этапа 11 — **да**, рекламный ID используется (раздел «Этап 11» внизу).
   - Доступ к приложению: всё доступно без входа (аккаунт необязателен) — «Без ограничений».
   - Целевая аудитория: 13+ (не выбирать возраст до 13 — иначе нужна программа Families); привлекательность для
     детей — нет.
   - Рейтинг контента: анкета IARC — головоломка, насилия, азартных игр, общения игроков и покупок нет.
   - Новостное приложение — нет; правительственное — нет; финансовые функции — нет; медицинское — нет.
   - **Безопасность данных (Data safety)**:
     - Собираете или передаёте данные: **да**. Все данные шифруются при передаче: **да** (HTTPS, Supabase).
     - Можно запросить удаление: **да** — в игре (Профиль → аккаунт → «Удалить аккаунт») и по ссылке
       https://nikolay-inc.github.io/legal/tinker-stack/privacy.html#delete
     - Личная информация → **адрес электронной почты**: собирается, не передаётся третьим лицам; необязательно
       (только при создании аккаунта); цель — **управление аккаунтом**.
     - Личная информация → **ID пользователя** (ID игрока): собирается, не передаётся; обязательно, если есть
       аккаунт; цель — функциональность приложения, управление аккаунтом.
     - Активность в приложении → **другой пользовательский контент / действия в приложении** (прогресс: уровни,
       звёзды, валюта, мастерская, имя): собирается, не передаётся; необязательно; цель — функциональность приложения.
     - Не собираются: местоположение, финансовые данные, контакты, фото, файлы, история браузера, сведения об
       устройстве, рекламный ID, журналы сбоев, диагностика, аналитика.
     - Журнал событий игры остаётся на устройстве (уходит только в письме, которое игрок отправляет сам) — это не
       сбор данных.
4. **Карточка в Google Play** (Grow → Store presence → Main store listing): тексты — `docs/store/ru.md` (основной) и
   `docs/store/en.md` (перевод «английский (США)»); иконка 512×512 — `assets/icon-only.png` (уменьшить до 512);
   графика 1024×500; 2–8 скриншотов телефона 9:16 (уровень, трасса, мастерская, механика); категория — «Головоломки»;
   почта — `severgamessupport@gmail.com`; сайт — https://nikolay-inc.github.io/tinker-stack/
5. **Закрытое тестирование** (Test and release → Testing → Closed testing): создать трек, страны — все или нужные;
   **тестеры** — список адресов Google (или Google-группа); загрузить AAB из `artifacts/android/`, название
   выпуска — `<версия> (<сборка>)`, заметки — что проверить. Отправить на **проверку** (Publishing overview → Send for
   review; первая проверка — до нескольких дней).
6. После проверки — **ссылка для тестеров** на странице трека («Join on the web»). Отправить её с приглашением ниже.
7. Личный аккаунт разработчика, созданный после ноября 2023: для выхода в рабочую версию нужно не меньше
   **12 тестеров, 14 дней подряд** в закрытом тесте; потом — заявка на доступ к рабочей версии (Production).

## Приглашение тестерам

```text
Привет! Я делаю игру Tinker Stack — уютную головоломку про гараж: перекладываешь детали по полкам, четыре одинаковые
собираются в деталь крупнее, и так собираешь заказы. Сейчас идёт закрытый тест в Google Play, и мне очень нужна
твоя помощь.

1. Открой ссылку с телефона на Android (зайди в тот Google-аккаунт, который я добавил в тестеры): <ссылка>
2. Нажми «Стать тестером».
3. Там же нажми «Скачать в Google Play» и установи игру из Google Play, как обычное приложение.
4. Пожалуйста, не удаляй игру 14 дней и заходи в неё хотя бы иногда, пару раз в неделю, — Google засчитывает тест,
   только если тестеры остаются с игрой две недели.

Если что-то сломалось или непонятно — напиши мне или нажми в игре «Профиль» → «Написать в поддержку». Спасибо!
```

## Этап 11: реклама и покупки

Сделано в коде (этап 11.1): разрешения `AD_ID` и `BILLING`, ID приложения AdMob (`VITE_ADMOB_ANDROID_APP` в `.env.app`,
прежнее имя `ADMOB_ANDROID_APP_ID` тоже читается; без него — тестовый ID Google), `npm run android:check` требует их и
предупреждает про тестовые ID и ключ RevenueCat; при `VITE_ADMOB_TEST=0` — ошибки: в JS из AAB тестовые ID Google или
`test_…`, нет боевых блоков или `goog_…`, в собранном манифесте не боевой `APPLICATION_ID`;
политика `site/privacy.html` и тексты стора обновлены. Осталось сделать руками:

1. **AdMob** (apps.admob.com): приложение Android `com.severgames.tinkerstack`, блоки «С вознаграждением» и
   «Межстраничный»; ID приложения — `VITE_ADMOB_ANDROID_APP=ca-app-pub-…~…`, блоки — `VITE_ADMOB_ANDROID_REWARDED` и
   `VITE_ADMOB_ANDROID_INTERSTITIAL` в `.env.app`; для рабочей версии — `VITE_ADMOB_TEST=0` (до этого — тестовые
   объявления Google, их можно показывать в закрытом тесте). Сообщения о конфиденциальности → GDPR: создать форму
   согласия (UMP), иначе в ЕЭЗ рекламы не будет. `app-ads.txt` — на сайте разработчика из карточки стора.
2. **Play Console → Monetize → Products → In-app products**: `com.severgames.tinkerstack.noads`, `.starter` —
   непотребляемые (покупаются один раз); `.hints_10`, `.hints_30`, `.coins_s`, `.coins_l` — потребляемые. Цены —
   ориентир тестового магазина: 3,99 / 4,99 / 1,99 / 4,99 / 1,99 / 4,99 USD.
3. **RevenueCat**: проект, приложение Google Play (сервисный аккаунт Play — по их инструкции), товары с теми же ID,
   право `no_ads` — у `noads` и `starter`; публичный ключ `goog_…` — `VITE_REVENUECAT_ANDROID_KEY` в `.env.app`.
   Без ключа покупок в приложении нет (витрина «скоро», ни цен, ни «Восстановить»).
4. **Содержание приложения**: «Реклама» — **да**; рекламный ID — **используется** (цель — реклама). Data safety —
   добавить: «Идентификаторы устройства или другие идентификаторы» (рекламный ID) — собирается и передаётся (AdMob),
   цели — реклама, защита от мошенничества; «Покупки» → «История покупок» — собирается (RevenueCat), цель —
   функциональность приложения; «Сведения о приложении и его производительности» → «Диагностика» — передаётся
   (AdMob SDK); всё шифруется при передаче. Анкета IARC — заново: покупки — да, реклама — да.
5. Перед загрузкой — `npm run android:check`: предупреждения «Реклама и покупки» должны исчезнуть для рабочей версии.
6. Sentry и Firebase (этап 12) — тогда же в Data safety: журналы сбоев, диагностика, аналитика.

### Сборка 60 — боевая реклама и покупки (19.12.2026)

В `.env.app`: `VITE_ADMOB_TEST=0`, ID приложения и блоки AdMob, `VITE_REVENUECAT_ANDROID_KEY=goog_…` (ключ `test_…` — нет).
`npm run android:check` прошёл: `APPLICATION_ID` в манифесте боевой, в JS тестовых ID и `test_…` нет. Тестовые ID
Google в AAB остаются только в `classes.dex` — константы плагина `@capacitor-community/admob` (`AdOptions`), они
включаются лишь при `isTesting: true`, игра его не передаёт. Отладочная сборка на эмуляторе (Android 16, без Play):
форма согласия UMP Tinker Stack, ролик и межстраничная загружаются с боевых блоков (эмулятор — тестовое устройство,
объявление с пометкой «Test Ad»), «×2» в окне победы удваивает монеты. Покупки на эмуляторе без Google Play не
проверить (`BILLING_UNAVAILABLE`) — проверять на телефоне тестера лицензий из закрытого теста.

## iOS — TestFlight

Вне кода (уже сделано): App ID `com.severgames.tinkerstack` (In-App Purchase), команда R457T4MLSR; в App Store Connect —
приложение «Tinker Stack: Workshop Puzzle» (Apple ID 6849354771) и 6 покупок с теми же ID, что в Google Play; RevenueCat —
Tinker Stack iOS, entitlement `no_ads` = noads + starter; AdMob — iOS-приложение, блоки и сообщение GDPR.

Перед каждой загрузкой:

1. `npm run build:app` — номер сборки +1 (`app-build.json` и `CURRENT_PROJECT_VERSION` в `project.pbxproj`), веб-часть `--mode app`.
2. `npx cap sync ios`.
3. `npm run ios:check` — версия и номер, команда и подпись, Bundle ID, Info.plist (имя «Tinker Stack», `GADApplicationIdentifier`
   = `VITE_ADMOB_IOS_APP`, ATT на ru/en/uk, SKAdNetwork, шифрование, портрет, UIScene), PrivacyInfo.xcprivacy, иконка 1024 без
   прозрачности; в бандле `ios/App/App/public` — только боевые блоки iOS и ключ `appl_…`, без `ca-app-pub-3940256099942544` и `test_…`.
4. Архив и загрузка (Xcode с аккаунтом команды R457T4MLSR, автоматическая подпись):
   - `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath artifacts/ios/tinkerstack-<версия>-<сборка>.xcarchive -allowProvisioningUpdates archive`
   - `xcodebuild -exportArchive -archivePath artifacts/ios/tinkerstack-<версия>-<сборка>.xcarchive -exportOptionsPlist artifacts/ios/ExportOptions.plist -exportPath artifacts/ios/export -allowProvisioningUpdates`
     (`ExportOptions.plist`: `method` app-store-connect, `destination` upload, `teamID` R457T4MLSR, `signingStyle` automatic)
   - или Xcode → Product → Archive → Distribute App → App Store Connect → Upload.
   Предупреждения «Upload Symbols Failed» для GoogleMobileAds и UserMessagingPlatform — нормально (Google не отдаёт их dSYM).
5. После загрузки закоммитить `app-build.json` и `project.pbxproj`. Номер сборки общий с Android — растёт с каждой сборкой любой платформы.

### Сборка 62 — первая в TestFlight (19.12.2026)

- Загружена в App Store Connect (Upload succeeded). Боевые блоки AdMob iOS, ключ RevenueCat `appl_…`.
- Симулятор (iPhone, Release): запуск, форма GDPR (сообщение Tinker Stack), затем системный запрос ATT с нашим текстом;
  после согласия AdMob загрузил ролик с боевого блока; в магазине все 6 товаров с ценами из App Store. Покупки — не проверены
  (нужен sandbox-аккаунт на устройстве).
- Дальше в App Store Connect: дождаться обработки сборки, ответить на вопрос об экспортном шифровании (уже NO в Info.plist),
  добавить тестеров TestFlight; анкета App Privacy — по `ios/App/App/PrivacyInfo.xcprivacy` и `site/privacy.html`
  (отслеживание — да, реклама AdMob с IDFA при разрешении ATT).

### Сборка 63 — исправлен цикл перезагрузок на iOS (19.12.2026)

- В сборке 62 после 3 уровней «В меню» вело в круг «загрузка → чёрный экран → загрузка»: при входе на трассу WebView
  занимал ~1,1 ГБ (пик 1167 МБ, GPU-процесс — 881 МБ), iOS выгружал его, приложение перезагружалось в ту же трассу.
  Причина и исправление — CLAUDE.md, раздел «Мобильное приложение iOS», пункт «Память и цикл перезагрузок».
- Симулятор (Release): на трассе WebContent 390 МБ (пик 402), GPU 86 МБ (пик 166); 5 кругов трасса → мастерская →
  магазин → профиль → трасса → уровень → трасса — без вылета, память ровная (742 МБ, пик 776).
- Защита от цикла: если прошлый запуск умер на экране — игра открывает текущий уровень; второй раз подряд — без картинок.
- Android AAB 63 — те же исправления (`artifacts/android/tinkerstack-0.1.0-63.aab`).
- Проверить на телефоне: свежая установка из TestFlight → 3 уровня → «В меню» → мастерская → трасса, 5 кругов;
  и поверх сборки 62 со «застрявшим» сохранением — запуск должен сразу открыть трассу.

### Сборка 64 — версия 1.0.0 для App Store (20.12.2026)

- Версия приложения — 1.0.0 (как версия в App Store Connect): `package.json` → `MARKETING_VERSION` iOS и `versionName`
  Android. Номер сборки — общий счётчик (`app-build.json`). Загружена в App Store Connect (Upload succeeded).

### Сборка 65 (iOS) / 66 (Android), 1.0.0 — память мастерской (20.12.2026)

- В сборке 63 переход «трасса → мастерская» на iPhone выгружал WebView; после перезапуска защита от цикла открывала
  уровень, а со второго падения — игру без картинок. Причина и исправление — CLAUDE.md, «Память мастерской».
- Защита от цикла: после падения — обычная трасса с картинками; уровень — только если упала сама трасса; без картинок —
  только если дважды подряд упала загрузка картинок, и на один запуск.
- Симулятор (тестовая сборка, 10 кругов трасса → мастерская, 3 района → трасса → уровень → трасса): без перезапуска;
  пик WebContent 519 МБ (6 уровней пройдено) и 596 МБ (60 уровней, все районы в картинках).
- iOS 1.0.0 (65) загружена в App Store Connect; AAB `artifacts/android/tinkerstack-1.0.0-66.aab`.
- Проверить на iPhone 11 / SE: свежая установка → 6 уровней → трасса → мастерская → все районы → трасса → уровень, 10 кругов.

### Обновление 1.1.0 (сборка 69) — «Украшения 2.0»

**Собрано 23.12.2026:** iOS 1.1.0 (69) загружена в App Store Connect (Upload succeeded), AAB —
`artifacts/android/tinkerstack-1.1.0-69.aab`. `android:check` и `ios:check` пройдены. На телефоне не проверено. Товаров
премиума в сторах ещё нет — в этой сборке он скрыт; заведёте товары — появится в ней же, без новой сборки.

Нарисованы все 29 украшений. Премиум (6 штук) в приложении виден, только когда товар есть в сторе и RevenueCat: без шагов 1–4
сборка тоже рабочая — вкладок «Премиум» и «Украшения» в ней просто нет. Сборку делаем по слову заказчика — сначала он
смотрит веб-версию.

1. Создать 6 товаров, одинаковые ID в обоих сторах, **непотребляемые** (App Store — Non-Consumable, Google Play —
   одноразовый товар со способом покупки `base`):

   | ID | Цена | Название |
   | --- | --- | --- |
   | `com.severgames.tinkerstack.decor_lights_arch` | $0.99 | Арка из огоньков |
   | `com.severgames.tinkerstack.decor_retro_jukebox` | $0.99 | Музыкальный автомат |
   | `com.severgames.tinkerstack.decor_neon_arch` | $1.49 | Неоновая арка «TINKER STACK» |
   | `com.severgames.tinkerstack.decor_tyre_fountain` | $1.49 | Фонтан из покрышек |
   | `com.severgames.tinkerstack.decor_gold_car` | $1.99 | Золотой седан |
   | `com.severgames.tinkerstack.decor_rocket_garage` | $1.99 | Ракета-вывеска |

2. RevenueCat: импортировать товары в приложения iOS и Android. Entitlement **не нужен** (и к `no_ads` не привязывать):
   владение — по купленным ID, «Восстановить покупки» возвращает и украшения.
3. App Store Connect: новые покупки приложить к версии 1.1.0 (первая проверка — вместе со сборкой).
4. Условия использования изменились (премиум-украшения): `npm run legal:sync`, коммит и пуш сайта студии.
5. Следующая сборка: `npm run android:bundle` (номер +1), затем `npx cap sync ios` и архив iOS с тем же номером.
