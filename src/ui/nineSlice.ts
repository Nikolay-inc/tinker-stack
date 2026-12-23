import Phaser from 'phaser';

/**
 * Растянутая плашка (NineSlice) на границе пачки вершин. В Phaser 3.90, если пачка кончилась посреди плашки,
 * NineSliceWebGLRenderer сбрасывает её и пишет остаток со сдвигом на одно число (vertexOffset = 0 вместо −1): вместо
 * рамки на экране остаётся её уголок. Случалось там, где много плашек и текстов сразу, — в каталоге украшений у карточки
 * ракеты пропадала рамка.
 *
 * Здесь пачка сбрасывается до плашки, если целиком та уже не влезает: посреди плашки граница больше не попадает.
 */
export function patchNineSlice() {
  const proto = Phaser.GameObjects.NineSlice.prototype as unknown as { renderWebGL: Render; __whole?: boolean };
  if (proto.__whole) return;
  proto.__whole = true;
  const original = proto.renderWebGL;
  proto.renderWebGL = function (renderer, src, camera, parentMatrix) {
    const pipeline = renderer.pipelines.set(src.pipeline, src);
    if (pipeline.vertexAvailable() < src.vertices.length) pipeline.flush();
    original.call(this, renderer, src, camera, parentMatrix);
  };
}

type Render = (renderer: Phaser.Renderer.WebGL.WebGLRenderer, src: Phaser.GameObjects.NineSlice, camera: Phaser.Cameras.Scene2D.Camera, parentMatrix?: Phaser.GameObjects.Components.TransformMatrix) => void;
