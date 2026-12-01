import './lang'; // first: the language (and Russian's handwriting font) before anything shows
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, pickRenderScale, RENDER_SCALE, setRenderScale } from './config';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { installRenderThrottle } from './renderThrottle';

// Text is drawn at 2× (the most the canvas ever is), whatever the screen: more is never seen and costs memory.
const TEXT_RESOLUTION = 2;
const makeText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (this: Phaser.GameObjects.GameObjectFactory, ...args: Parameters<typeof makeText>) {
  return makeText.apply(this, args).setResolution(TEXT_RESOLUTION);
};

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Drawn at RENDER_SCALE × the game size; each scene's camera zooms in by the same factor.
  width: GAME_WIDTH * RENDER_SCALE,
  height: GAME_HEIGHT * RENDER_SCALE,
  // the page's dark brown (seen for a moment before the loading screen)
  backgroundColor: '#37322f',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  // DOM layer for HTML inputs (e.g. naming animals), scaled with the canvas.
  dom: { createContainer: true },
  // About 30 frames a second, also on 60/120/144 Hz screens: the farm moves slowly, and every frame costs CPU (players
  // on Safari, macOS, found 60 too heavy). 32, not 30: Phaser's limiter drops the leftover time, so with exactly 30 two
  // 60 Hz frames (33.33 ms) fall a hair short of 1000/30 and it draws only every third one (20 fps).
  fps: { limit: 32 },
  // Boot loads the loading screen's rooster; the main menu shows it while loading the rest, then starts the game.
  scene: [BootScene, MenuScene, GameScene],
});
// Under a big window the farm is drawn only a few times a second (see renderThrottle.ts).
game.events.once(Phaser.Core.Events.READY, () => installRenderThrottle(game));

// The window resized (or moved to another screen): draw the canvas at the new size, and zoom every running scene to match.
let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const s = pickRenderScale();
    if (Math.abs(s - RENDER_SCALE) < 0.1) return;
    setRenderScale(s);
    game.scale.setGameSize(GAME_WIDTH * s, GAME_HEIGHT * s);
    for (const scene of game.scene.getScenes(true)) scene.cameras.main.setZoom(s).setSize(GAME_WIDTH * s, GAME_HEIGHT * s);
  }, 250);
});

// Handy for debugging from the browser console during development.
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
