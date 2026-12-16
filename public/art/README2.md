# Tinker Stack — вторая партия графики (этап 10В)

Распаковать поверх `public/art/` (папки `cars`, `track`, `ui`, `avatars` дополняются, старые файлы не трогаются). Все картинки — WebP с прозрачностью, кроме земли трассы.

## Что внутри

- **avatars/** — `avatar_1.webp` 256×255, `avatar_2.webp` 256×254, `avatar_3.webp` 255×256, `avatar_4.webp` 256×256, `avatar_5.webp` 255×256, `avatar_6.webp` 256×256
- **cars/** — `pickup_stage_1.webp` 384×247, `pickup_stage_2.webp` 384×247, `pickup_stage_3.webp` 384×247, `pickup_stage_4.webp` 384×247, `pickup_stage_5.webp` 384×247, `pickup_stage_6.webp` 384×247, `pickup_stage_7.webp` 384×247, `pickup_stage_8.webp` 384×247, `racer_stage_1.webp` 384×209, `racer_stage_2.webp` 384×209, `racer_stage_3.webp` 384×209, `racer_stage_4.webp` 384×209, `racer_stage_5.webp` 384×209, `racer_stage_6.webp` 384×209, `racer_stage_7.webp` 384×209, `racer_stage_8.webp` 384×209
- **track/decor/factory/** — `bollards.webp` 374×215, `chimney.webp` 186×356, `crates.webp` 346×293, `floodlight.webp` 191×368, `forklift.webp` 368×309, `gantry.webp` 384×294, `hall_1.webp` 384×261, `hall_2.webp` 384×254, `pipes.webp` 373×253, `tree.webp` 285×355, `wagon.webp` 384×221, `water_tower.webp` 246×356
- **track/decor/garage/** — `barrels.webp` 280×277, `bench.webp` 370×275, `bush.webp` 331×238, `garage_green.webp` 384×302, `garage_grey.webp` 384×303, `garage_red.webp` 384×303, `lamp.webp` 231×346, `pallet.webp` 321×259, `sign.webp` 229×323, `tires.webp` 304×270, `tree_1.webp` 384×343, `tree_2.webp` 317×343
- **track/decor/scrapyard/** — `barrels.webp` 279×303, `bathtub.webp` 384×285, `container.webp` 384×308, `crane.webp` 384×341, `dry_bush.webp` 365×293, `fence.webp` 359×299, `floodlight.webp` 190×338, `scrap_pile.webp` 384×252, `tires.webp` 257×288, `trailer.webp` 373×303, `wreck_1.webp` 384×228, `wreck_2.webp` 384×206
- **track/** — `ground_factory.webp` 657×768, `ground_garage.webp` 768×703, `ground_scrapyard.webp` 768×721
- **ui/** — `badge.webp` 160×161, `bubble.webp` 572×278, `button_close.webp` 218×221, `button_round.webp` 220×222, `button_steel.webp` 494×193, `button_yellow.webp` 512×194, `button_yellow_pressed.webp` 512×183, `panel_large.webp` 768×415, `panel_small.webp` 535×426, `pill.webp` 471×187, `progress_fill.webp` 768×50, `progress_frame.webp` 768×73, `ribbon.webp` 768×161, `slot.webp` 316×303, `tab_active.webp` 492×186, `tab_idle.webp` 469×175, `tabbar.webp` 768×104, `toggle_off.webp` 327×152, `toggle_on.webp` 324×144

## Машины мечты: 8 этапов

`cars/pickup_stage_1..8`, `cars/racer_stage_1..8` — все 8 кадров одной машины одного размера и уже выровнены: колёса/подставки на одной линии, передний край на одном месте. Кадры можно класть точно друг на друга и делать плавную смену (crossfade) без сдвигов.

- Пикап: 1 находка в траве, 2 разборка на подставках, 3 сварка (заплаты и искра), 4 грунт, 5 покраска, 6 колёса, 7 хром, стёкла и доски кузова, 8 готово (блики).
- Болид: 1 рама, 2 мотор, 3 подвеска и тормоза, 4 кузов в грунте, 5 покраска, 6 колёса, 7 антикрыло и зеркала, 8 готово.
- **Седана пока нет.** Его 8 этапов уже нарисованы, но лежат в Figma и придут следующим архивом. До тех пор седан показывает старые `cars/sedan_wreck` и `sedan_restored` без промежуточных кадров — логику этапов делай сразу на 8 кадров, просто для седана подставляй wreck на кадры 1–4 и restored на 5–8.

Исходник — 384 px в ширину. В окне машины не растягивай больше ×2,5 по CSS-пикселям на 3x-экране, иначе станет мыльно.

## Трасса

- `track/ground_garage|scrapyard|factory` — плитка земли с прямой дорогой по центру, **уже бесшовная по вертикали**: кладёшь одну под другой без склейки и затемнения. Дорога строго вертикальная, ширина постоянная по всей высоте (гараж: дорога ≈ 23% ширины по центру, свалка ≈ 30%, завод — между жёлтыми линиями ≈ 46%). Если путь уровней извилистый — дорогу лучше сделать прямой, а боксы уровней ставить по обе стороны.
- `track/decor/<мир>/*` — отдельные объекты в том же ракурсе (вид сверху 3/4). Нижний край картинки = «земля» объекта: сортируй по нижнему краю. Гаражи `garage_*` и цеха `hall_*` — самые крупные, их обрезать краем экрана не больше чем на треть.

## Интерфейс (`ui/`)

Растягиваемые плашки — через NineSlice. Отступы ниже даны в пикселях файла; если заклёпки «поплывут», подбери на глаз.

| Файл | Как тянуть | Отступы (л/п/в/н) |
| --- | --- | --- |
| `panel_large` | 9-slice, окна | 56 / 56 / 50 / 50 |
| `panel_small` | 9-slice, карточки | 56 / 56 / 54 / 54 |
| `slot` | 9-slice, ячейки наград | 48 / 48 / 48 / 48 |
| `tabbar` | 9-slice, нижнее меню | 24 / 24 / 22 / 30 |
| `progress_frame` | 3-slice по ширине | 46 / 46 / — / — |
| `progress_fill` | 3-slice по ширине (обрезать по проценту) | 14 / 14 / — / — |
| `pill` | 3-slice по ширине (концы — полукруги) | высота/2 с каждой стороны |
| `button_yellow`, `button_yellow_pressed`, `button_steel` | 3-slice по ширине | 40 / 40 / — / — |
| `ribbon` | 3-slice по ширине (хвосты ленты) | 70 / 70 / — / — |
| `bubble` | 9-slice, хвостик внизу слева не растягивать | 40 / 40 / 36 / 70 |

Без растяжения, только масштаб: `button_round`, `button_close`, `badge` (число белым поверх), `tab_active`, `tab_idle`, `toggle_on`, `toggle_off`.

Все плашки пустые — текст и иконки кладутся поверх шрифтом игры.

## Аватары

`avatars/avatar_1..6` — енот в круглой стальной рамке: кепка задом наперёд, сварочные очки, каска, гоночный шлем, кепка-восьмиклинка, ушанка. Первый — по умолчанию, остальные — выбор в профиле.

## Чего ещё нет (придёт следующим архивом из Figma)

Седан по 8 этапам, руины гаража, дворы и постройки «Свалки» и «Завода» (целые и руины), клиенты, иконка приложения, баннер Google Play. Пока их нет — оставь текущую графику и не ломай её.
