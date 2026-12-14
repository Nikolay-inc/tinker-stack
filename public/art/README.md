# Tinker Stack — графика «Ретро-гараж» (рисованный полуреализм)

Сгенерировано 14 декабря 2026 в Figma AI (модель gpt-image-2.5-flare), исходники — в Figma-файле
«Tinker Stack — графика (пробная партия)». Листы спрайтов нарезаны скриптом: фон убран, у каждого объекта
прозрачность, всё в WebP. Положить папку `assets/` в `public/art/` репозитория.

## Что внутри (96 файлов, 4,2 МБ)

| Папка | Файлы | Размер | Где в игре |
| --- | --- | --- | --- |
| `bg/` | `level_garage`, `level_scrapyard`, `level_factory` | 864×1536 | Фон уровня по миру. Центр спокойный — под стеллаж |
| `map/` | `track_garage`, `track_scrapyard`, `track_factory` | 864×1536 | Фон трассы по участкам. Дорога пустая — под кружки уровней |
| `pieces/` | `nut_*`, `gear_*`, `wheel_*` × red, blue, yellow, green, purple | до 256 px | Детали трёх рангов |
| `pieces/` | `nut_*_rust`, `gear_*_rust` | до 256 px | Ржавчина: цвет детали виден, ржавчина по краям |
| `pieces/` | `grease`, `crate_closed`, `crate_open`, `lock_closed`, `lock_open`, `paint_gun`, `conveyor`, `magnet` | до 256 px | Смазка, ящик с сюрпризом, замок на полке, покраска, конвейер, магнит |
| `rack/` | `shelf_steel`, `shelf_wood`, `post_steel_l/r`, `post_wood_l/r`, `crossbar_wood`, `tag_yellow`, `label_paper` | исходный | Стеллаж собирается из частей: полки и стойки растягиваются по длине |
| `props/` | `clipboard`, `speedometer`, `lamp`, `clock`, `calendar`, `pegboard`, `tool_chest`, `tires` | до 384 px | Бланк заказа, счётчик ходов, декор |
| `ui/` | `coin`, `bolt`, `star`, `star_empty`, `hint`, `wrench`, `undo`, `padlock`, `gift`, `parts_box` | до 192 px | Валюты, звёзды, кнопки, награда дня |
| `track/` | `box_locked`, `box_open`, `box_done`, `box_challenge`, `gate_closed`, `gate_open_boom`, `gate_open_pillar` | до 384 px | Боксы уровней на трассе и ворота между мирами |
| `cars/` | `sedan_wreck/restored`, `pickup_wreck/restored`, `racer_frame/restored` | до 768 px | Машина мечты каждого района: начало и финал |
| `raccoon/` | `idle`, `point`, `thumbs_up`, `cheer`, `think`, `surprised` | до 512 px | Енот-механик: трасса, подсказки, победа, обучение |
| `workshop/garage/` | `yard` + 10 построек | до 384 px | Район «Гараж» в мастерской, восстановленные постройки |

## Ещё в Figma, не вошло в архив

Лимит запросов Figma на плане Starter закончился раньше, чем я успел забрать эти картинки. Они лежат в том же файле —
экспорт вручную: выделить кадр → Export → PNG 1x.

- Гараж: 10 построек в состоянии «руины».
- Свалка: двор района, 10 построек целыми и 10 разрушенными.
- Завод: двор района, 10 построек целыми и 10 разрушенными.
- Клиенты: 5 портретов (дед, курьер, гонщица, фермер, сторож).
- Иконка приложения 1024×1024 и баннер для Google Play 1024×500.

## Стиль для новых картинок

Чтобы новые картинки совпадали с этими, начинать промпт так:

> Game asset sprite sheet on a plain flat light grey background, hand-painted semi-realistic style like premium casual
> mobile games, warm highlights, clean dark outlines so silhouettes read at small size, front-facing view, evenly
> spaced grid, no overlap, no cast shadows on the background. … No text, no letters, no numbers.

Для фонов: «Vertical mobile game background, hand-painted semi-realistic style like premium casual mobile games, warm
painterly evening light … The large central area is calm and uncluttered …».

## Проверить перед релизом

- В `box_done` внутри бокса машина похожа на классический Mini. Для карточки в сторе лучше перегенерировать с
  «fictional car, no brand resemblance».
- Кремовый седан с листа ворот похож на ВАЗ-2101 — в архив не вошёл.
