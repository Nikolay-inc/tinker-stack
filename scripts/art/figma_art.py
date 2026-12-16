"""Tinker Stack: выгрузка оставшихся кадров из Figma и нарезка в public/art.

Запуск (из корня репозитория):
    pip install opencv-python-headless numpy scipy pillow requests
    FIGMA_TOKEN=... python3 figma_art.py --out public/art

Токен — Figma → Settings → Security → Personal access tokens, право «File content: read».
Токен не коммитить и не писать в файлы.

Все кадры берутся ОДНИМ запросом к /v1/images (у бесплатного плана Figma запросов мало).
Если запрос уже делали — сохранённые PNG лежат в --cache и повторно не качаются.
"""
import argparse
import os
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

FILE_KEY = 'eWvFFLTCHOQFb6BzOudqU8'

# кадр Figma -> имя исходника
FRAMES = {
    '7:2': 'sedan_stages',
    '3:19': 'garage_ruins',
    '3:20': 'scrapyard_yard',
    '3:21': 'scrapyard_restored',
    '3:22': 'scrapyard_ruins',
    '3:23': 'factory_yard',
    '3:24': 'factory_restored',
    '3:25': 'factory_ruins',
    '3:27': 'customers',
    '3:28': 'app_icon',
    '3:29': 'store_banner',
}

GARAGE = ['workbench', 'lift', 'tire_station', 'welding', 'compressor', 'shelves', 'paint_corner', 'cabin', 'shed',
          'neon_sign']
# Постройки районов — как BUILDINGS в src/core/workshopData.ts (дефис → подчёркивание), по порядку восстановления;
# на листах Figma они стоят сеткой 5 × 2 в том же порядке.
DISTRICT_BUILDINGS = {
    'scrapyard': ['press', 'magnet_crane', 'tyre_piles', 'guard_trailer', 'dog_house', 'gates', 'sorting_belt',
                  'containers', 'bus_cafe', 'floodlights'],
    'factory': ['conveyor', 'paint_booth', 'dyno', 'race_box', 'car_wash', 'hangar', 'gantry_crane', 'retro_museum',
                'billboard', 'hq_trailer'],
}
# Клиенты заказов — CLIENTS в src/core/orders.ts, на листе слева направо.
CUSTOMERS = ['grandpa', 'courier', 'racer', 'farmer', 'watchman']


# ---------- выгрузка ----------

def download(cache: Path):
    cache.mkdir(parents=True, exist_ok=True)
    missing = [n for n, name in FRAMES.items() if not (cache / f'{name}.png').exists()]
    if not missing:
        print('все кадры уже в кеше')
        return
    import requests
    token = os.environ.get('FIGMA_TOKEN')
    if not token:
        sys.exit('нет FIGMA_TOKEN в окружении')
    r = requests.get(f'https://api.figma.com/v1/images/{FILE_KEY}',
                     params={'ids': ','.join(missing), 'format': 'png', 'scale': 1},
                     headers={'X-Figma-Token': token}, timeout=120)
    if r.status_code != 200:
        sys.exit(f'Figma ответила {r.status_code}: {r.text[:300]}')
    urls = r.json().get('images', {})
    for node, url in urls.items():
        name = FRAMES[node.replace('-', ':')]
        if not url:
            print(f'!! {node} ({name}): Figma не отрисовала кадр')
            continue
        img = requests.get(url, timeout=300)
        img.raise_for_status()
        (cache / f'{name}.png').write_bytes(img.content)
        print(f'{node} -> {name}.png ({len(img.content) // 1024} КБ)')


# ---------- нарезка (те же настройки, что во второй партии) ----------

def bg_color(rgb):
    border = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3),
                             rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)]).astype(np.float32)
    return np.median(border, axis=0)


def alpha_mask(rgb, tol=26.0, hole_tol=None, hole_min=300, bg=None):
    if bg is None:
        bg = bg_color(rgb)
    dist = np.linalg.norm(rgb.astype(np.float32) - bg, axis=2)
    lab, _ = ndimage.label(dist < tol)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bgm = np.isin(lab, edge[edge > 0])
    ht = hole_tol if hole_tol is not None else tol * 0.6
    hl, hn = ndimage.label((dist < ht) & ~bgm)
    if hn:
        sizes = ndimage.sum(np.ones_like(hl), hl, index=np.arange(1, hn + 1))
        bgm |= np.isin(hl, np.where(sizes >= hole_min)[0] + 1)
    fg = ndimage.binary_opening(~bgm, iterations=1)
    soft = np.clip((dist - tol * 0.55) / (tol * 0.9), 0, 1)
    a = np.where(fg, 1.0, 0.0)
    ring = ndimage.binary_dilation(fg, iterations=2) & ~fg
    a = np.where(ring, soft, a)
    return cv2.GaussianBlur((a * 255).astype(np.uint8), (3, 3), 0), fg


def components(fg, min_area=1500, merge=15, row_gap=60):
    lab, _ = ndimage.label(cv2.dilate(fg.astype(np.uint8), np.ones((merge, merge), np.uint8)))
    boxes = [(sl, i) for i, sl in enumerate(ndimage.find_objects(lab), start=1)
             if int((fg[sl] & (lab[sl] == i)).sum()) >= min_area]
    boxes.sort(key=lambda b: (b[0][0].start + b[0][0].stop) / 2)
    rows, cur = [], []
    for b in boxes:
        cy = (b[0][0].start + b[0][0].stop) / 2
        if cur and cy - (cur[-1][0][0].start + cur[-1][0][0].stop) / 2 > row_gap:
            rows.append(cur)
            cur = []
        cur.append(b)
    if cur:
        rows.append(cur)
    return [b for r in rows for b in sorted(r, key=lambda b: b[0][1].start)], lab


def save_webp(path: Path, rgb, a=None, cap=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray(np.dstack([rgb, a]) if a is not None else rgb)
    if cap and max(im.size) > cap:
        s = cap / max(im.size)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(path, 'WEBP', quality=86, method=4)


def load(cache, name):
    p = cache / f'{name}.png'
    if not p.exists():
        print(f'!! нет {p.name}, пропускаю')
        return None
    return cv2.cvtColor(cv2.imread(str(p)), cv2.COLOR_BGR2RGB)


def cut_sheet(rgb, out_dir: Path, names, cap=384, tol=26.0, pad=6, min_area=1500, merge=15):
    a, fg = alpha_mask(rgb, tol)
    found, lab = components(fg, min_area, merge)
    if names and len(found) != len(names):
        print(f'   !! найдено {len(found)}, ожидалось {len(names)} — проверь глазами, имена могли съехать')
    for k, (sl, i) in enumerate(found):
        y0, y1 = max(sl[0].start - pad, 0), min(sl[0].stop + pad, rgb.shape[0])
        x0, x1 = max(sl[1].start - pad, 0), min(sl[1].stop + pad, rgb.shape[1])
        keep = ndimage.binary_dilation(lab[y0:y1, x0:x1] == i, iterations=pad)
        name = names[k] if names and k < len(names) else f'item_{k + 1:02d}'
        save_webp(out_dir / f'{name}.webp', rgb[y0:y1, x0:x1], np.where(keep, a[y0:y1, x0:x1], 0).astype(np.uint8), cap)
    print(f'   {len(found)} шт. -> {out_dir}')


def cut_grid(rgb, out_dir: Path, names, cols, rows, cap=384, tol=26.0, pad=6, min_area=40):
    """Лист-сетка cols × rows (по порядку чтения = names): деталь — в клетку своего центра масс, целиком; склеенное
    через несколько клеток (касающиеся рамки, обломки на земле) режется по границам клеток, обрезки отбрасываются."""
    H, W, _ = rgb.shape
    a, fg = alpha_mask(rgb, tol)
    lab, n = ndimage.label(fg)
    cw, ch = W / cols, H / rows
    owner = np.full((H, W), -1, np.int32)
    yy, xx = np.mgrid[0:H, 0:W]
    cell_of = (np.minimum((yy // ch).astype(int), rows - 1) * cols + np.minimum((xx // cw).astype(int), cols - 1))
    for i, sl in enumerate(ndimage.find_objects(lab), start=1):
        m = lab[sl] == i
        area = int(m.sum())
        if area < min_area:
            continue
        if (sl[1].stop - sl[1].start) > 1.4 * cw or (sl[0].stop - sl[0].start) > 1.4 * ch:
            # Склеено с соседями: по клеткам, куски меньше 1 % детали — обрезки чужой рамки.
            cells = cell_of[sl]
            for k in np.unique(cells[m]):
                piece = m & (cells == k)
                pl, pn = ndimage.label(piece)
                if not pn:
                    continue
                sizes = ndimage.sum(piece, pl, index=np.arange(1, pn + 1))
                for j, sz in enumerate(sizes, start=1):
                    if sz >= 0.01 * area:
                        owner[sl][pl == j] = k
        else:
            ys, xs = np.nonzero(m)
            cy, cx = sl[0].start + ys.mean(), sl[1].start + xs.mean()
            owner[sl][m] = min(int(cy // ch), rows - 1) * cols + min(int(cx // cw), cols - 1)
    for k in range(cols * rows):
        mask = owner == k
        if not mask.any():
            print(f'   !! клетка {k + 1} пустая')
            continue
        ys, xs = np.nonzero(mask)
        y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, H)
        x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, W)
        keep = ndimage.binary_dilation(mask[y0:y1, x0:x1], iterations=3) & ~((owner[y0:y1, x0:x1] >= 0) & ~mask[y0:y1, x0:x1])
        name = names[k] if k < len(names) else f'item_{k + 1:02d}'
        save_webp(out_dir / f'{name}.webp', rgb[y0:y1, x0:x1], np.where(keep, a[y0:y1, x0:x1], 0).astype(np.uint8), cap)
    print(f'   {cols * rows} шт. по сетке {cols}×{rows} -> {out_dir}')


def cut_stages(rgb, out_dir: Path, car, cols=4, rows=2, tol=26.0, pad=10, hole_tol=12.0, hole_min=400):
    """8 кадров одной машины, выровненных по низу и переднему краю, одного размера."""
    H, W, _ = rgb.shape
    bg = bg_color(rgb)
    cw, ch = W // cols, H // rows
    cells = []
    for r in range(rows):
        for c in range(cols):
            cell = rgb[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw]
            a, fg = alpha_mask(cell, tol, hole_tol, hole_min, bg=bg)
            found, lab = components(fg, min_area=800, merge=25)
            big = max(found, key=lambda b: (b[0][0].stop - b[0][0].start) * (b[0][1].stop - b[0][1].start))
            keep = lab == big[1]
            ys, xs = np.where(keep)
            cells.append((cell, (a * keep).astype(np.uint8), xs.max(), ys.max()))
    ref_r, ref_b = int(np.median([c[2] for c in cells])), int(np.median([c[3] for c in cells]))
    shifted = []
    for cell, a, x1, y1 in cells:
        M = np.float32([[1, 0, ref_r - x1], [0, 1, ref_b - y1]])
        shifted.append((cv2.warpAffine(cell, M, (cw, ch), borderMode=cv2.BORDER_REPLICATE),
                        cv2.warpAffine(a, M, (cw, ch), borderValue=0)))
    union = np.zeros((ch, cw), bool)
    for _, a in shifted:
        union |= a > 0
    ys, xs = np.where(union)
    X0, Y0 = max(xs.min() - pad, 0), max(ys.min() - pad, 0)
    X1, Y1 = min(xs.max() + pad + 1, cw), min(ys.max() + pad + 1, ch)
    for k, (c2, a2) in enumerate(shifted, start=1):
        save_webp(out_dir / f'{car}_stage_{k}.webp', c2[Y0:Y1, X0:X1], a2[Y0:Y1, X0:X1], 768)
    print(f'   {car}_stage_1..8: {X1 - X0}x{Y1 - Y0} -> {out_dir}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='public/art')
    ap.add_argument('--cache', default=str(Path.home() / 'Downloads/tinkerstack-art2/figma'))
    ap.add_argument('--no-download', action='store_true')
    args = ap.parse_args()
    out, cache = Path(args.out), Path(args.cache)
    if not args.no_download:
        download(cache)

    if (rgb := load(cache, 'sedan_stages')) is not None:
        print('седан по этапам')
        cut_stages(rgb, out / 'cars', 'sedan')
    if (rgb := load(cache, 'garage_ruins')) is not None:
        print('руины гаража')
        cut_grid(rgb, out / 'workshop/garage/ruins', GARAGE, 5, 2)
    for district in ('scrapyard', 'factory'):
        if (rgb := load(cache, f'{district}_yard')) is not None:
            save_webp(out / f'workshop/{district}/yard.webp', rgb, cap=1536)
            print(f'двор {district}')
        for state in ('restored', 'ruins'):
            if (rgb := load(cache, f'{district}_{state}')) is not None:
                print(f'{district}: {state}')
                cut_grid(rgb, out / f'workshop/{district}/{state}', DISTRICT_BUILDINGS[district], 5, 2)
    if (rgb := load(cache, 'customers')) is not None:
        print('клиенты')
        cut_grid(rgb, out / 'customers', CUSTOMERS, 5, 1, cap=384, tol=40.0)
    if (rgb := load(cache, 'app_icon')) is not None:
        save_webp(out / 'brand/app_icon.webp', rgb, cap=1024)
        Image.fromarray(rgb).save(cache / 'app_icon_1024.png')
        print('иконка (PNG для Android — в кеше: app_icon_1024.png)')
    if (rgb := load(cache, 'store_banner')) is not None:
        im = Image.fromarray(rgb)
        w = min(im.width, round(im.height * 1024 / 500))
        h = round(w * 500 / 1024)
        x0, y0 = (im.width - w) // 2, (im.height - h) // 2
        im.crop((x0, y0, x0 + w, y0 + h)).resize((1024, 500), Image.LANCZOS).save(cache / 'feature_graphic_1024x500.png')
        print('баннер Google Play: feature_graphic_1024x500.png в кеше (в игру не кладётся)')


if __name__ == '__main__':
    main()
