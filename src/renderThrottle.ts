import Phaser from 'phaser';

/**
 * Saves CPU (Safari on Retina Macs especially) while a big window covers the farm: the notebook, the DNA lab, the
 * analyst's office, the market, the help, the newspaper or the statistics. The game keeps running as usual (time,
 * animals, workers); only the farm's picture is drawn COVERED_FPS times a second instead of every frame. The windows
 * themselves are HTML, so they stay as responsive as ever: the game's HTML layers (the tutorial card, dialogs) are
 * still placed every frame, only the canvas is left as it was.
 */
const COVERED_FPS = 5;

let covered: () => boolean = () => false;

/** Tells the throttle how to know whether a big window covers the farm now (the game scene sets it). */
export function setFarmCovered(fn: () => boolean): void {
  covered = fn;
}

export function installRenderThrottle(game: Phaser.Game): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer | Phaser.Renderer.Canvas.CanvasRenderer;
  const webgl = game.renderer.type === Phaser.WEBGL;
  let skip = false;
  let lastDrawn = 0;
  // decided once per step, after the update and before drawing
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const now = performance.now();
    skip = covered() && now - lastDrawn < 1000 / COVERED_FPS && now >= lastDrawn;
    if (!skip) lastDrawn = now;
  });
  const preRender = r.preRender.bind(r);
  const postRender = r.postRender.bind(r);
  const render = r.render.bind(r) as (scene: Phaser.Scene, children: Phaser.GameObjects.GameObject[], camera: Phaser.Cameras.Scene2D.Camera) => void;
  // a frame left undrawn: no clearing, no drawing (the canvas keeps showing the last picture), only the HTML layers
  r.preRender = () => {
    if (!skip) preRender();
  };
  r.postRender = () => {
    if (!skip) postRender();
  };
  (r as unknown as { render: typeof render }).render = (scene, children, camera) => {
    if (!skip) return render(scene, children, camera);
    for (const child of children) {
      if (child.type !== 'DOMElement') continue;
      const dom = child as unknown as Record<'renderWebGL' | 'renderCanvas', (r: unknown, src: unknown, cam: unknown) => void>;
      dom[webgl ? 'renderWebGL' : 'renderCanvas'](r, child, camera);
    }
  };
}
