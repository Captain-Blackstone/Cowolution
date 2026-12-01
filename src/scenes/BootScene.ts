import Phaser from 'phaser';
import { preloadArt, sizeArt } from '../art';
import { CLAY_FONT } from '../ui/clayText';

/** The pictures the loading screen shows (loaded first, so it has them while the rest loads). */
export const LOADING_ART = ['rooster-sleep'];

/**
 * Loads the few small pictures of the loading screen (the rooster, the clay letters), then hands over to the menu,
 * which shows the loading screen while it loads everything else.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    preloadArt(this, LOADING_ART);
    const base = import.meta.env.BASE_URL ?? '/';
    if (!this.cache.bitmapFont.exists(CLAY_FONT)) this.load.bitmapFont(CLAY_FONT, `${base}art/clay-font.png`, `${base}art/clay-font.xml`);
  }

  create(): void {
    sizeArt(this);
    this.scene.start('Menu');
  }
}
