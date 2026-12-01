import Phaser from 'phaser';
import { HUD_DEPTH } from '../config';
import type { MilkProduct } from '../products';

/** A bottle of milk lying on the grass, waiting to be clicked. */
export class MilkBottle extends Phaser.GameObjects.Image {
  private collected = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly milk: MilkProduct,
    /** Return false to ignore the click (e.g. while placing food). */
    onClick: (bottle: MilkBottle) => boolean,
  ) {
    super(scene, x, y, 'milk');
    this.setOrigin(0.5, 1).setDepth(y).setScale(0);
    scene.add.existing(this);

    // Generous hit area so small bottles are easy to click.
    this.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-8, -8, this.width + 16, this.height + 14),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    this.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.collected || !p.leftButtonDown()) return;
      if (onClick(this)) this.collected = true;
    });

    // Pop in, then bob gently.
    scene.tweens.add({
      targets: this,
      scale: 0.8,
      duration: 350,
      ease: 'Back.Out',
      onComplete: () => {
        if (this.collected) return;
        scene.tweens.add({ targets: this, y: y - 3, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      },
    });
  }

  /** Clicked (it may still be flying to the counter). */
  get isCollected(): boolean {
    return this.collected;
  }

  /** Fly to (x, y) — e.g. the HUD counter — then disappear. */
  flyTo(x: number, y: number, onArrive: () => void): void {
    this.disableInteractive();
    this.scene.tweens.killTweensOf(this);
    this.setDepth(HUD_DEPTH + 1);
    this.scene.tweens.add({
      targets: this,
      x,
      y: y + this.displayHeight / 2,
      scale: 0.6,
      duration: 450,
      ease: 'Cubic.In',
      onComplete: () => {
        onArrive();
        this.destroy();
      },
    });
  }
}
