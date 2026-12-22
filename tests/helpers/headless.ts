// Настоящая GameScene в Vitest: Phaser в режиме HEADLESS поверх jsdom, холст — заглушка (рисовать нечего), время
// двигает сам тест (game.headlessStep) — кадр за кадром и быстрее реального. Файл теста — с `@vitest-environment jsdom`.

/** Контекст-заглушка: методы ничего не рисуют, измерения текста и пиксели — правдоподобные. */
function fakeContext(canvas: HTMLCanvasElement) {
  const props: Record<string | symbol, unknown> = { canvas, font: '10px sans-serif' };
  const gradient = { addColorStop: () => undefined };
  const px = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, Math.ceil(w) * Math.ceil(h)) * 4) });
  const fns: Record<string, (...a: never[]) => unknown> = {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    createPattern: () => ({ setTransform: () => undefined }),
    createImageData: ((w: number, h: number) => px(w, h)) as never,
    getImageData: ((_x: number, _y: number, w: number, h: number) => px(w, h)) as never,
    getLineDash: () => [],
    isPointInPath: () => false,
    measureText: ((s: string) => {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(String(props.font))?.[1] ?? 10);
      const width = String(s).length * size * 0.55;
      return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: size * 0.8, actualBoundingBoxDescent: size * 0.2 };
    }) as never,
  };
  return new Proxy(props, {
    get: (o, k) => (k in o ? o[k] : typeof k === 'string' && k in fns ? fns[k] : () => undefined),
    set: (o, k, v) => ((o[k] = v), true),
  });
}

const contexts = new WeakMap<HTMLCanvasElement, unknown>();

export function stubCanvas() {
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind !== '2d') return null;
    if (!contexts.has(this)) contexts.set(this, fakeContext(this));
    return contexts.get(this);
  } as never;
  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
  // jsdom картинки не грузит — Phaser ждёт свои служебные текстуры (data:) вечно: сообщаем «загружено».
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true,
    get: () => '',
    set(this: HTMLImageElement) {
      setTimeout(() => this.onload?.(new Event('load')), 0);
    },
  });
}

export interface Headless {
  game: import('phaser').Game;
  /** Прокрутить игру на ms вперёд кадрами по frame мс. */
  run(ms: number, frame?: number): void;
  destroy(): void;
}

/** Игра с одной или несколькими сценами; цикл браузера остановлен — кадры делает run(). */
export async function headlessGame(scenes: () => Promise<object[]>): Promise<Headless> {
  stubCanvas();
  const Phaser = (await import('phaser')).default;
  // Без рендерера обновлять текстуру в видеопамяти негде.
  Phaser.Textures.TextureSource.prototype.update = () => undefined;
  const { createTextures } = await import('../../src/ui/draw');
  // Картинки грузить неоткуда — графика в коде.
  (await import('../../src/ui/art')).forceCodeArt();
  class Boot extends Phaser.Scene {
    constructor() {
      super('Boot');
    }
    create() {
      createTextures(this);
    }
  }
  const list = await scenes();
  const game = new Phaser.Game({
    type: Phaser.HEADLESS,
    width: 1080,
    height: 1920,
    audio: { noAudio: true },
    banner: false,
    scale: { mode: Phaser.Scale.NONE },
    scene: [Boot, ...(list as never[])],
  });
  await new Promise<void>((resolve) => (game.isRunning ? resolve() : game.events.once('ready', () => setTimeout(resolve, 0))));
  game.loop.stop();
  let now = 1000;
  const run = (ms: number, frame = 16) => {
    for (let t = 0; t < ms; t += frame) {
      now += frame;
      game.headlessStep(now, frame);
    }
  };
  run(50);
  return { game, run, destroy: () => game.destroy(true) };
}
