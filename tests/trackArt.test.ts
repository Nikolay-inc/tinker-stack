// Трасса картинками (10В.4): дорога змейкой между боксами, боксы по сторонам, декор по правилам.
import { describe, expect, it } from 'vitest';
import { mapLayout, type Zone } from '../src/ui/mapLayout';
import { mapLayout as codeLayout } from '../src/ui/mapLayout';
import {
  ART_STEP,
  boxRect,
  decorPlan,
  decorRect,
  DENSITY,
  PAD,
  roadCx,
  roadHalf,
  roadHits,
  ROAD_W,
  ROAD_X,
  SWING,
  TURN_R,
  trackLayout,
  trackObstacles,
  zoneAt,
  type Rect,
} from '../src/ui/trackArt';
import { W } from '../src/ui/theme';

const SIZE = 30;
const base = mapLayout(90, [SIZE, SIZE * 2]);
const zones: Zone[] = ['garage', 'scrapyard', 'factory'];
const challenge = (n: number) => n % 10 === 0;
const layout = trackLayout(base, challenge);
const plan = decorPlan(layout, zones, challenge);
const hit = (a: Rect, b: Rect) => a.x0 < b.x1 + PAD && b.x0 < a.x1 + PAD && a.y0 < b.y1 + PAD && b.y0 < a.y1 + PAD;

describe('трасса картинками (10В.4)', () => {
  it('боксы — по очереди слева и справа, шаг ART_STEP, промежутки под ворота прежние', () => {
    layout.pos.forEach((p, i) => {
      expect(Math.sign(p.x - ROAD_X)).toBe(i % 2 === 0 ? -1 : 1);
      if (i > 0) expect(layout.pos[i - 1].y - p.y - (base.pos[i - 1].y - base.pos[i].y)).toBe(ART_STEP - 260);
    });
    expect(layout.gates.length).toBe(base.gates.length);
    expect(layout.gateX.every((x) => x === ROAD_X)).toBe(true);
    // Ворота — между последним уровнем мира и первым следующего.
    layout.gates.forEach((g, k) => {
      const b = (k + 1) * SIZE;
      expect(g).toBeLessThan(layout.pos[b - 1].y);
      expect(g).toBeGreaterThan(layout.pos[b].y);
    });
  });

  it('дорога змейкой: у бокса уходит от него на SWING, у ворот — прямо по оси', () => {
    layout.pos.forEach((p) => expect(roadCx(layout.curve, p.y)).toBeCloseTo(ROAD_X - Math.sign(p.x - ROAD_X) * SWING, 5));
    for (const g of layout.gates) for (let y = g - 140; y <= g + 140; y += 20) expect(roadCx(layout.curve, y)).toBe(ROAD_X);
  });

  it('ось дороги гладкая: без скачков, радиус изгиба больше половины дороги (бордюр не сходится в угол)', () => {
    let prev = roadCx(layout.curve, layout.height + 500);
    let prevS = 0;
    for (let y = layout.height + 498; y > -500; y -= 2) {
      const x = roadCx(layout.curve, y);
      const s = (x - prev) / 2;
      expect(Math.abs(s), `наклон y=${y}`).toBeLessThan(1.3);
      // Кривизна |x''| / (1 + x'^2)^1.5 ≤ 1 / радиус.
      const k = Math.abs(s - prevS) / 2 / Math.pow(1 + s * s, 1.5);
      expect(k, `кривизна y=${y}`).toBeLessThan(1 / (ROAD_W / 2 + 20));
      prev = x;
      prevS = s;
    }
    expect(TURN_R).toBeGreaterThan(ROAD_W / 2 + 40);
  });

  it('дорога не задевает боксы с табличками звёзд (зазор не меньше 16)', () => {
    layout.pos.forEach((p, i) => {
      const r = boxRect(p, challenge(i + 1));
      expect(roadHits(layout.curve, r, 16), `уровень ${i + 1}`).toBe(false);
    });
  });

  it('полоса шире по x там, где дорога наклонена', () => {
    const ys = layout.pos.map((p) => p.y);
    expect(roadHalf(layout.curve, ys[0])).toBeCloseTo(ROAD_W / 2, 0);
    expect(roadHalf(layout.curve, (ys[0] + ys[1]) / 2)).toBeGreaterThan(ROAD_W / 2 + 20);
  });

  it('без змейки (рендер без WebGL) — прямая дорога по оси, раскладка боксов та же', () => {
    const flat = trackLayout(base, challenge, false);
    expect(flat.pos).toEqual(layout.pos);
    for (let y = 0; y < flat.height; y += 97) expect(roadCx(flat.curve, y)).toBe(ROAD_X);
    expect(codeLayout(90, [SIZE, SIZE * 2]).pos.map((p) => p.y)).toEqual(base.pos.map((p) => p.y));
  });

  it('расстановка детерминирована', () => {
    expect(decorPlan(layout, zones, challenge)).toEqual(plan);
  });

  it('декор не заходит на дорогу, боксы, место енота, ворота и друг на друга (запас 6)', () => {
    const taken = trackObstacles(layout, challenge);
    plan.forEach((d, i) => {
      const r = decorRect(d);
      expect(roadHits(layout.curve, r), `${d.zone}/${d.name} на дороге @${d.x},${d.base}`).toBe(false);
      for (const o of taken) expect(hit(r, o), `${d.zone}/${d.name} @${d.x},${d.base}`).toBe(false);
      for (const o of plan.slice(i + 1)) expect(hit(r, decorRect(o)), `${d.name} × ${o.name}`).toBe(false);
    });
  });

  it('крупные (гаражи, цеха) обрезаются краем не больше чем на треть, остальные — на четверть', () => {
    for (const d of plan) {
      const r = decorRect(d);
      const cut = Math.max(0, -r.x0, r.x1 - W);
      expect(cut, d.name).toBeLessThanOrEqual(d.w / (d.big ? 3 : 4) + 0.5);
    }
  });

  it('спрайт — из своего мира и не переходит границу миров', () => {
    for (const d of plan) {
      const r = decorRect(d);
      expect(zoneAt(layout, zones, d.base)).toBe(d.zone);
      expect(layout.gates.some((g) => r.y0 < g && r.y1 > g)).toBe(false);
    }
  });

  it('порядок отрисовки — по нижнему краю', () => {
    for (let i = 1; i < plan.length; i++) expect(plan[i].base).toBeGreaterThanOrEqual(plan[i - 1].base);
  });

  it('2–4 объекта на высоту экрана с каждой стороны', () => {
    for (const side of [-1, 1]) {
      const bases = plan.filter((d) => d.side === side).map((d) => d.base);
      for (let y0 = 200; y0 + DENSITY.screen <= layout.height; y0 += 120) {
        const n = bases.filter((b) => b >= y0 && b < y0 + DENSITY.screen).length;
        expect(n, `сторона ${side}, окно ${y0}`).toBeGreaterThanOrEqual(DENSITY.min);
        expect(n, `сторона ${side}, окно ${y0}`).toBeLessThanOrEqual(DENSITY.max);
      }
    }
  });
});
