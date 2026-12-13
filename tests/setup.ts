import { afterEach } from 'vitest';

// Отдаём цикл событий после каждого теста, чтобы воркер успевал обмениваться сообщениями с vitest.
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
