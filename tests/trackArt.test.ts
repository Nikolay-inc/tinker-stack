// Трасса картинками (10В.4): прямая дорога, боксы по сторонам, декор по правилам.
import { describe, expect, it } from 'vitest';
import { mapLayout, type Zone } from '../src/ui/mapLayout';
import { BOX_H, decorPlan, decorRect, DENSITY, PAD, ROAD_W, ROAD_X, trackLayout, trackObstacles, zoneAt, type Rect } from '../src/ui/trackArt';
import { W } from '../src/ui/theme';

const SIZE = 30;
const base = mapLayout(90, [SIZE, SIZE * 2]);
const layout = trackLayout(base);
const zones: Zone[] = ['garage', 'scrapyard', 'factory'];
const challenge = (n: number) => n % 10 === 0;
const plan = decorPlan(layout, zones, challenge);
const hit = (a: Rect, b: Rect) => a.x0 < b.x1 + PAD && b.x0 < a.x1 + PAD && a.y0 < b.y1 + PAD && b.y0 < a.y1 + PAD;

describe('трасса картинками (10В.4)', () => {
  it('боксы — по очереди слева и справа от дороги, y прежний, на дорогу не заходят', () => {
    layout.pos.forEach((p, i) => {
      expect(p.y).toBe(base.pos[i].y);
      expect(Math.sign(p.x - ROAD_X)).toBe(i % 2 === 0 ? -1 : 1);
      expect(Math.abs(p.x - ROAD_X) - BOX_H * 0.52).toBeGreaterThan(ROAD_W / 2);
    });
    expect(layout.gateX.every((x) => x === ROAD_X)).toBe(true);
  });

  it('расстановка детерминирована', () => {
    expect(decorPlan(layout, zones, challenge)).toEqual(plan);
  });

  it('декор не заходит на дорогу, боксы, место енота, ворота и друг на друга (запас 6)', () => {
    const taken = trackObstacles(layout, challenge);
    plan.forEach((d, i) => {
      const r = decorRect(d);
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
