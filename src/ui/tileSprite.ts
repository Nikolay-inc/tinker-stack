import Phaser from 'phaser';

/**
 * TileSprite без лишнего холста. В Phaser 3.90 каждый TileSprite заводит холст во весь свой размер и грузит его
 * в видеопамять, хотя в WebGL рисует только плитку `fillPattern`, а этот холст не трогает. Полоса земли трассы
 * 3240×1920 стоила так ~25 МБ памяти страницы и ~25 МБ видеопамяти, трасса целиком — ~640 МБ: на iPhone система
 * выгружала WebView при входе на трассу, и игра уходила в цикл перезагрузок (сборка 62).
 *
 * Здесь TileSprite создаётся с холстом 1×1, а размер задаётся потом; в WebGL холст так и остаётся 1×1 (меняется
 * только размер кадра — от него считаются границы). Без WebGL — как у Phaser: холст по размеру, на нём рисуется узор.
 */
export function patchTileSprite() {
  const TS = Phaser.GameObjects.TileSprite;
  const proto = TS.prototype as unknown as {
    updateCanvas: (this: Light) => void;
    __light?: boolean;
  };
  if (proto.__light) return;
  proto.__light = true;
  const original = proto.updateCanvas;
  proto.updateCanvas = function (this: Light) {
    if (!this.renderer?.gl) return original.call(this);
    const f = this.frame;
    if (f.realWidth !== this.width || f.realHeight !== this.height) {
      f.setSize(this.width, this.height);
      this.updateDisplayOrigin();
    }
    this.dirty = false;
  };
  Phaser.GameObjects.GameObjectFactory.remove('tileSprite');
  Phaser.GameObjects.GameObjectFactory.register(
    'tileSprite',
    function (this: Phaser.GameObjects.GameObjectFactory, x: number, y: number, width: number, height: number, key: string, frame?: string | number) {
      const ts = new TS(this.scene, x, y, 1, 1, key, frame);
      const f = (ts as unknown as Light).displayFrame;
      ts.setSize(width || f.width, height || f.height);
      ts.setOriginFromFrame();
      (ts as unknown as Light).updateCanvas();
      return this.displayList.add(ts);
    },
  );
}

type Light = Phaser.GameObjects.TileSprite & {
  renderer?: { gl?: unknown };
  dirty: boolean;
  displayFrame: Phaser.Textures.Frame;
  updateCanvas: () => void;
};
