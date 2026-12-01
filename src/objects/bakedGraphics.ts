import Phaser from 'phaser';
import { RENDER_SCALE } from '../config';

/** A rectangle in a drawing's own coordinates. */
export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

let nextId = 0;

/**
 * A still drawing shown as an image. Phaser rebuilds every Graphics shape on every frame, which is costly for
 * detailed scenery (a birch is ~900 shapes); this draws the shapes once into a texture (at RENDER_SCALE, so it
 * stays sharp) and shows that instead. Call `paint` again whenever the drawing changes (e.g. with the seasons).
 *
 * The drawing uses its own coordinates; `bounds` must contain everything it draws (anything outside is cut off).
 * The image stands at (x, y) + bounds × scale, i.e. where a Graphics at (x, y) with that scale would draw.
 */
export class BakedGraphics {
  readonly image: Phaser.GameObjects.Image;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly texture: Phaser.Textures.DynamicTexture;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly bounds: Bounds,
    private readonly scale = 1,
  ) {
    const key = `baked-graphics-${nextId++}`;
    const w = Math.ceil(bounds.w * scale * RENDER_SCALE);
    const h = Math.ceil(bounds.h * scale * RENDER_SCALE);
    this.texture = scene.textures.addDynamicTexture(key, w, h)!;
    this.g = scene.make.graphics({}, false);
    this.image = scene.add
      .image(x + bounds.x * scale, y + bounds.y * scale, key)
      .setOrigin(0)
      .setScale(1 / RENDER_SCALE);
  }

  /** Redraws the picture: `draw` gets an empty Graphics in the drawing's own coordinates. */
  paint(draw: (g: Phaser.GameObjects.Graphics) => void): this {
    const g = this.g.clear();
    draw(g);
    const k = this.scale * RENDER_SCALE;
    g.setScale(k);
    this.texture.clear();
    this.texture.draw(g, -this.bounds.x * k, -this.bounds.y * k);
    g.clear();
    return this;
  }

  /** Copies the commands of an existing (already drawn) Graphics into the picture, then destroys it. */
  static replace(scene: Phaser.Scene, graphics: Phaser.GameObjects.Graphics, bounds: Bounds): Phaser.GameObjects.Image {
    const baked = new BakedGraphics(scene, graphics.x, graphics.y, bounds, graphics.scaleX);
    baked.image.setDepth(graphics.depth);
    baked.paint((g) => {
      g.commandBuffer = graphics.commandBuffer.slice();
    });
    graphics.destroy();
    return baked.image;
  }
}
