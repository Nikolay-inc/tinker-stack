import { describe, expect, it } from 'vitest';
import { carFrameArt, carHasArt, carStageArt, carStageKey, CAR_FRAMES, frameOf, stageWork, type CarKind } from '../src/ui/carFrames';
import { CAR_STAGES } from '../src/core/workshopData';
import ru from '../src/i18n/ru.json';

const all = () => true;

describe('реставрация по кадрам (10В.2)', () => {
  it('этапов столько же, сколько кадров', () => {
    expect(CAR_STAGES.length).toBe(CAR_FRAMES);
  });

  it('этап N всегда показывает кадр N', () => {
    for (const kind of ['sedan', 'pickup', 'racer'] as CarKind[])
      for (let n = 1; n <= CAR_FRAMES; n++) {
        expect(frameOf(n)).toBe(n);
        expect(carFrameArt(kind, frameOf(n), all)).toBe(carStageArt(kind, n));
      }
    expect(frameOf(0)).toBe(1);
  });

  it('седан без своих кадров: развалина на 1–4, собранная на 5–8', () => {
    const has = (n: string) => !n.includes('_stage_');
    for (let n = 1; n <= 8; n++) expect(carFrameArt('sedan', n, has)).toBe(n <= 4 ? 'cars/sedan_wreck' : 'cars/sedan_restored');
    expect(carFrameArt('racer', 1, has)).toBe('cars/racer_frame');
    expect(carHasArt('sedan', has)).toBe(true);
    expect(carHasArt('sedan', () => false)).toBe(false);
  });

  it('названия этапов — как в настоящей реставрации, у болида свои', () => {
    const r = ru as Record<string, string>;
    expect(Array.from({ length: 8 }, (_, i) => r[carStageKey('pickup', i)])).toEqual(['Находка', 'Разборка', 'Сварка', 'Грунт', 'Покраска', 'Колёса', 'Хром и стёкла', 'Готово']);
    expect(Array.from({ length: 8 }, (_, i) => r[carStageKey('racer', i)])).toEqual(['Рама', 'Мотор', 'Подвеска', 'Кузов', 'Покраска', 'Колёса', 'Аэродинамика', 'Готово']);
  });

  it('работа на этапе: сварка — искры, покраска — краска', () => {
    expect(stageWork('pickup', 2)).toBe('weld');
    expect(stageWork('sedan', 4)).toBe('paint');
    expect(stageWork('racer', 4)).toBe('paint');
    expect(stageWork('pickup', 5)).toBe('dust');
  });
});
