// @vitest-environment jsdom
import { vi } from 'vitest';
import { botSuite } from './helpers/sceneBot';

// Подсказка — первый попавшийся ход: здесь важна её анимация, верность проверяют тесты решателя (он думает секунды).
vi.mock('../src/core/solver', async (orig) => ({
  ...(await orig<typeof import('../src/core/solver')>()),
  hint: (await import('./helpers/quickHint')).quickHint,
}));

botSuite(1, 6);
