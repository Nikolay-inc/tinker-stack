#!/usr/bin/env python3
"""Украшения двора (версия 1.1.0): присланные картинки на белом фоне → public/art/workshop/decor/<id>.webp.

Запуск: python3 scripts/art/decor_art.py <папка с исходниками 1248×832> [id …] (без id — все)
Нужны Pillow, numpy, scipy и шрифт Russo One (npm-пакет, берётся из node_modules).

Фон: заливка от края по светлому (min(RGB) выше порога T), тёмный контур рисунка её останавливает. Залитое — не
просто дыра: мягкая тень и свет лампы переводятся в полупрозрачные (white-to-alpha). Просветы внутри рисунка
(стекло кабины, между верёвками флажков) заливка не достаёт — их точки перечислены в HOLES.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/art/workshop/decor'
BOX = {'small': (256, 280), 'large': (480, 468), 'road': (640, 480)}

# id: (файл, размер, тень: с какой строки листа искать и до какой темноты — ниже этой строки заливка идёт и по тени)
ITEMS = {
    'plant_tyre_bed': ('10', 'small', (420, 90)),
    'plant_tyre_bed_2': ('11', 'small', None),
    'plant_tyre_bed_3': ('12', 'small', None),
    'plant_tyre_bed_4': ('13', 'small', (480, 90)),
    'plant_pot': ('14', 'small', (630, 110)),
    'plant_bush': ('15', 'large', (480, 90)),
    'plant_barrel_palm': ('16', 'large', (560, 90)),
    'plant_flower_car': ('17', 'large', None),
    'plant_flower_car_2': ('18', 'large', None),
    'plant_flower_car_3': ('19', 'large', None),
    'plant_flower_car_4': ('20', 'large', None),
    'light_lamp': ('21', 'small', None),
    'light_bulbs_road': ('22', 'road', None),
    'light_neon_sign': ('23', 'large', (640, 150)),
    'light_fire_barrel': ('24', 'small', None),
    'flag_bunting_road': ('25', 'road', None),
    'flag_banner_road': ('26', 'road', None),
    'sign_retro_board': ('27', 'large', None),
    'sign_arrow': ('28', 'small', (560, 150)),
    'retro_cone_set': ('29', 'small', (380, 85)),
    'retro_bench': ('30', 'small', None),
    'retro_soda': ('31', 'large', None),
    'retro_pump': ('32', 'large', None),
    'prem_lights_arch': ('33', 'road', None),
    'prem_retro_jukebox': ('34', 'large', None),
    'prem_neon_arch': ('35', 'road', None),
    'prem_tyre_fountain': ('36', 'large', None),
    'prem_gold_car': ('37', 'large', (560, 150)),
    'prem_rocket_garage': ('39', 'large', None),
}
# По бокам листа — серые поля генератора: берём только середину (x0, x1).
SIDES = {'light_fire_barrel': (302, 946), 'retro_pump': (274, 982)}
# Мягкий свет вокруг лампы — порог заливки ниже обычного.
LIGHT = {'light_lamp': 200, 'light_bulbs_road': 200}
PAPER = 225
# Просветы внутри рисунка: точки (x, y) в исходнике.
HOLES = {
    'plant_pot': [(831, 189), (420, 177), (801, 176), (499, 122)],
    'plant_barrel_palm': [(607, 363), (639, 368), (708, 389), (669, 174), (630, 222), (562, 283), (680, 382)],
    'light_bulbs_road': [(1194, 158), (68, 153)],
    'flag_bunting_road': [(931, 294)],
    'flag_banner_road': [(1105, 364), (137, 231)],
    'sign_retro_board': [(389, 616), (860, 634)],
    'retro_pump': [(536, 600), (531, 488), (536, 410), (519, 375)],
    'prem_neon_arch': [(160, 412), (1092, 420), (661, 72)],
}
# У машин просветов много (стекло, бампер, лианы) — берём все замкнутые куски чистого белого листа.
AUTO_HOLES = {'retro_bench', 'plant_flower_car', 'plant_flower_car_2', 'plant_flower_car_3', 'plant_flower_car_4'}


def banner_text(im, mirrored):
    """Надпись на пустой растяжке: по наклону и провисанию полотна. mirrored — полотно отражено, буквы — нет."""
    font = ImageFont.truetype(str(ROOT / 'node_modules/@fontsource/russo-one/files/russo-one-latin-400-normal.woff'), 150)
    x0, y0, x1, y1 = font.getbbox('GRAND OPENING')
    mask = Image.new('L', (x1 - x0, y1 - y0))
    ImageDraw.Draw(mask).text((-x0, -y0), 'GRAND OPENING', font=font, fill=255)
    # Полотно в исходнике: левый край x 180, y 128…347; правый x 1055, y 238…474; середина провисает на 22.
    L, R, margin = 180, 1055, 62
    w = R - L - 2 * margin
    mask = np.asarray(mask.resize((w, 118), Image.LANCZOS)).astype(np.float32) / 255
    a = np.asarray(im).astype(np.float32).copy()
    W = a.shape[1]
    layer = np.zeros(a.shape[:2], np.float32)
    ys = np.arange(a.shape[0], dtype=np.float32)
    for i in range(w):
        x = L + margin + i
        col = mask[:, w - 1 - i] if mirrored else mask[:, i]
        f = (x - L) / (R - L)
        mid = (237.5 + (356 - 237.5) * f) + 22 * 4 * f * (1 - f)
        top = mid - 59
        layer[:, x] = np.interp(ys, top + np.arange(118), col, left=0, right=0)
    if mirrored:
        a, layer = a[:, ::-1], layer[:, ::-1]
    ink = np.array([150, 38, 24], np.float32)
    k = layer[..., None] * 0.93
    # Умножение: складки ткани видны сквозь краску.
    shade = a.mean(axis=2, keepdims=True) / 225
    return Image.fromarray(np.clip(a * (1 - k) + ink * np.clip(shade, 0.6, 1.1) * k, 0, 255).astype(np.uint8))


def neon_text(im, mirrored):
    """«TINKER STACK» неоновыми трубками по дуге пустого щита. mirrored — щит отражён, буквы — нет."""
    font = ImageFont.truetype(str(ROOT / 'node_modules/@fontsource/russo-one/files/russo-one-latin-400-normal.woff'), 98)
    text, gap = 'TINKER STACK', 10
    im = im.transpose(Image.FLIP_LEFT_RIGHT) if mirrored else im
    adv = [font.getlength(ch) + gap for ch in text]
    cx = im.width / 2
    x = cx - (sum(adv) - gap) / 2
    glow, tube, core = (Image.new('RGBA', im.size) for _ in range(3))
    centers = []
    for i, (ch, a) in enumerate(zip(text, adv)):
        mid = x + (a - gap) / 2
        x += a
        if ch == ' ':
            continue
        centers.append(round((mid - 15) / (1235 - 15) - 0.5, 3))
        # Щит — дуга: середина на y 198, края (±440) — на 252.
        f = (mid - cx) / 440
        y, turn = 200 + 52 * f * f, np.degrees(np.arctan(2 * 52 * f / 440))
        c = (255, 95, 174) if i < 6 else (94, 224, 255)
        light = (255, 214, 235, 255) if i < 6 else (214, 248, 255, 255)
        for layer, stroke, color in ((glow, 7, c + (170,)), (tube, 3, c + (255,)), (core, 0, light)):
            t = Image.new('RGBA', (240, 240))
            ImageDraw.Draw(t).text((120, 120), ch, font=font, anchor='mm', fill=color, stroke_width=stroke, stroke_fill=color)
            t = t.rotate(-turn, Image.BICUBIC)
            layer.alpha_composite(t, (round(mid) - 120, round(y) - 120))
    out = im.convert('RGBA')
    for layer in (glow.filter(ImageFilter.GaussianBlur(9)), tube, core.filter(ImageFilter.GaussianBlur(1))):
        out.alpha_composite(layer)
    print('буквы, доля ширины от середины:', centers)
    return out.convert('RGB')


def cut(im, shadow, seeds, t=PAPER, auto=False):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    lo = nd.median_filter(a.min(axis=2), 3)
    paper = lo > t
    if shadow:
        paper[shadow[0]:] = lo[shadow[0]:] > shadow[1]
    lab, n = nd.label(paper)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    edge |= {lab[y, x] for x, y in seeds} - {0}
    if auto:
        idx = np.arange(1, n + 1)
        size = nd.sum_labels(np.ones_like(lo), lab, idx)
        std = np.sqrt(sum(nd.variance(a[..., c], lab, idx) for c in range(3)) / 3)
        blue = nd.mean(a[..., 2], lab, idx)
        edge |= {int(i) for i, s, d, b in zip(idx, size, std, blue) if s >= 40 and d < 7 and b > 241}
    bg = np.isin(lab, list(edge))
    # На пиксель внутрь контура — светлый ореол сглаживания уходит.
    grown = nd.binary_dilation(bg, iterations=1)
    white = 250.0
    m = a.min(axis=2)
    alpha = np.where(grown, np.clip((white - 6 - m) / white, 0, 1), 1.0)
    alpha = np.where(grown & ~bg, np.maximum(alpha, 0.0), alpha)
    rgb = np.where(alpha[..., None] > 0.004, (a - (1 - alpha[..., None]) * white) / np.maximum(alpha[..., None], 0.004), 0)
    return np.dstack([np.clip(rgb, 0, 255), alpha * 255])


def save(id_, im, kind, shadow, seeds, name=None):
    arr = cut(im, shadow, seeds, LIGHT.get(id_, PAPER), id_ in AUTO_HOLES)
    # Уменьшаем с предумноженной альфой, чтобы край не светлел.
    al = arr[..., 3:] / 255
    pm = np.dstack([arr[..., :3] * al, arr[..., 3]])
    ys, xs = np.where(arr[..., 3] > 26)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    bw, bh = BOX[kind]
    k = min(bw / (x1 - x0), bh / (y1 - y0))
    size = (max(1, round((x1 - x0) * k)), max(1, round((y1 - y0) * k)))
    ch = [np.asarray(Image.fromarray(pm[y0:y1, x0:x1, c]).resize(size, Image.LANCZOS)) for c in range(4)]
    alpha = np.clip(ch[3], 0, 255)
    rgb = [np.clip(c / np.maximum(alpha / 255, 1e-3), 0, 255) for c in ch[:3]]
    out = OUT / f'{name or id_}.webp'
    Image.fromarray(np.dstack([*rgb, alpha]).round().astype(np.uint8), 'RGBA').save(out, quality=88, method=6)
    print(out.stem, size, out.stat().st_size // 1024, 'KB', 'лист', (int(x0), int(y0), int(x1), int(y1)))


def main():
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[2:])
    for id_, (file, kind, shadow) in ITEMS.items():
        if only and id_ not in only:
            continue
        im = Image.open(src / f'{file}.jpg').convert('RGB')
        ImageDraw.Draw(im).rectangle([1040, 0, 1248, 68], fill=(252, 252, 252))  # плашка генератора в углу листа
        seeds = HOLES.get(id_, [])
        if id_ in SIDES:
            im = im.crop((SIDES[id_][0], 0, SIDES[id_][1], im.height))
        label = {'flag_banner_road': banner_text, 'prem_neon_arch': neon_text}.get(id_)
        if label:
            w = im.width
            save(id_, label(im, True), kind, shadow, [(w - 1 - x, y) for x, y in seeds], f'{id_}_flip')
            im = label(im, False)
        save(id_, im, kind, shadow, seeds)


main()
