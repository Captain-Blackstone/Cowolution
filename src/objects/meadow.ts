import Phaser from 'phaser';
import { RENDER_SCALE } from '../config';
import type { SeasonLook } from '../seasons';

/**
 * A layer painted with shapes but shown as one image: the shapes are drawn once
 * (when something changes, e.g. once a game day) into a texture at the canvas
 * resolution. Thousands of tufts, flowers and snow dots would otherwise be
 * re-drawn every frame.
 */
export class BakedLayer {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    w: number,
    h: number,
    depth: number,
  ) {
    this.rt = scene.add.renderTexture(x, y, w * RENDER_SCALE, h * RENDER_SCALE).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(depth);
    this.g = scene.make.graphics({}, false).setScale(RENDER_SCALE);
  }

  /** Repaints the layer: `draw` uses the same coordinates as the rest of the game. */
  paint(draw: (g: Phaser.GameObjects.Graphics) => void): void {
    const g = this.g.clear();
    draw(g);
    this.rt.clear();
    this.rt.draw(g, -this.x * RENDER_SCALE, -this.y * RENDER_SCALE);
    g.clear();
  }
}

/** Where the grass tufts, wildflowers and snow patches are (chosen once, so the field only changes color). */
export interface MeadowLayout extends SnowLayout {
  readonly tufts: { x: number; y: number; w: number; h: number }[];
  /** Spots on the ground: each is a flower, a fallen leaf or nothing, depending on the season. */
  readonly flowers: { x: number; y: number; r: number; color: number; blossom: boolean; show: number; leaf: number; angle: number }[];
}

/** Where snow settles in an area (chosen once): fine dots for the first snow, patches for the melt. */
export interface SnowLayout {
  /** Snow patches, in the order they melt away (in reverse). */
  readonly patches: { x: number; y: number; w: number; h: number }[];
  /** Fine snow dots for the first snow, in the order they settle. */
  readonly spray: { x: number; y: number; r: number }[];
}

/** A snow layout for an area; the counts scale with its size so snow looks the same everywhere. */
export function makeSnowLayout(x: number, y: number, w: number, h: number, maxPatch = 44): SnowLayout {
  const between = Phaser.Math.Between;
  const area = w * h;
  return {
    spray: Array.from({ length: Math.round(area / 240) }, () => ({ x: between(x, x + w), y: between(y, y + h), r: between(9, 23) / 10 })),
    patches: Array.from({ length: Math.round(area / 1300) }, () => {
      const pw = between(18, maxPatch + 8);
      const ph = between(8, Math.round(maxPatch / 2));
      return { x: between(x + pw / 3, x + w - pw / 3), y: between(y + ph / 3, y + h - ph / 3), w: pw, h: ph };
    }),
  };
}

export function makeMeadow(width: number, height: number, top: number, tufts: number, flowers: number): MeadowLayout {
  const between = Phaser.Math.Between;
  return {
    tufts: Array.from({ length: tufts }, () => ({ x: between(0, width), y: between(top, height), w: between(6, 14), h: between(3, 6) })),
    flowers: Array.from({ length: flowers }, (_, i) => ({
      x: between(0, width),
      y: between(top + 8, height),
      r: between(15, 25) / 10,
      color: between(0, 99),
      blossom: i % 4 === 0,
      show: Math.random(),
      leaf: Math.random(),
      angle: Math.random() * Math.PI * 2,
    })),
    ...makeSnowLayout(-10, top - 10, width + 20, height - top + 20),
  };
}

/**
 * Paints the meadow for a season look: grass, tufts and wildflowers (fallen
 * leaves in autumn); snow comes as patches that spread until the field is
 * white (and shrink again as it melts).
 * The first snow comes as a fine spray instead; the melt goes in patches.
 */
export function paintMeadow(g: Phaser.GameObjects.Graphics, look: SeasonLook, layout: MeadowLayout, width: number, height: number): void {
  g.clear();
  const full = look.snow >= 0.97;
  g.fillStyle(full ? look.snowGround : look.grass).fillRect(0, 0, width, height);
  g.fillStyle(full ? look.snowTuft : look.grassTuft);
  for (const t of layout.tufts) g.fillEllipse(t.x, t.y, t.w, t.h);
  if (!full) {
    // ground items: flowers in spring and summer, fallen leaves in autumn, nothing on the snow
    for (const f of layout.flowers) {
      if (f.show >= look.itemShare) continue;
      if (f.leaf < look.leafShare) {
        fallenLeaf(g, f.x, f.y, f.angle, look.fallenLeaves[f.color % look.fallenLeaves.length]);
        continue;
      }
      const color = look.flowers[f.color % look.flowers.length];
      if (f.blossom) {
        g.fillStyle(color);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          g.fillCircle(f.x + Math.cos(a) * 2.6, f.y + Math.sin(a) * 2.6, 1.9);
        }
        g.fillStyle(0xefdaa7).fillCircle(f.x, f.y, 1.4);
      } else {
        g.fillStyle(color).fillCircle(f.x, f.y, f.r);
      }
    }
    paintSnow(g, look, layout, { x: 0, y: 0, w: width, h: height });
  }
}

/**
 * Snow on its way in or out, over whatever is drawn below: the first snow
 * settles like a fine spray (more and bigger dots over a light frost); the melt
 * goes in shrinking patches. Nothing when there is no snow or it lies everywhere.
 */
export function paintSnow(g: Phaser.GameObjects.Graphics, look: SeasonLook, layout: SnowLayout, area: { x: number; y: number; w: number; h: number; r?: number }): void {
  if (look.snow <= 0 || look.snow >= 0.97) return;
  if (look.snowFalling) {
    g.fillStyle(look.snowGround, 0.35 * look.snow).fillRoundedRect(area.x, area.y, area.w, area.h, area.r ?? 0);
    const n = Math.round(Math.min(1, look.snow * 1.3) * layout.spray.length);
    const grow = 0.7 + 3.2 * look.snow * look.snow;
    g.fillStyle(look.snowGround);
    for (const d of layout.spray.slice(0, n)) g.fillCircle(d.x, d.y, d.r * grow);
  } else {
    const n = Math.round(look.snow * layout.patches.length);
    const grow = 0.7 + 0.9 * look.snow;
    const shown = layout.patches.slice(0, n);
    // a soft edge first, then the white snow
    g.fillStyle(look.snowGround, 0.45);
    for (const p of shown) g.fillEllipse(p.x, p.y, p.w * grow * 1.35, p.h * grow * 1.35);
    g.fillStyle(look.snowGround);
    for (const p of shown) g.fillEllipse(p.x, p.y, p.w * grow, p.h * grow);
  }
}

/** A small fallen leaf: a pointed oval lying at an angle, with a darker vein. */
function fallenLeaf(g: Phaser.GameObjects.Graphics, x: number, y: number, angle: number, color: number): void {
  const len = 4.2;
  const half = 1.9;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const p = (u: number, v: number) => new Phaser.Geom.Point(x + u * c - v * s, y + u * s + v * c);
  g.fillStyle(color).fillPoints([p(-len, 0), p(-len * 0.3, -half), p(len * 0.4, -half * 0.8), p(len, 0), p(len * 0.4, half * 0.8), p(-len * 0.3, half)], true);
  const dark = Phaser.Display.Color.IntegerToColor(color).darken(25).color;
  g.lineStyle(0.8, dark).lineBetween(p(-len, 0).x, p(-len, 0).y, p(len, 0).x, p(len, 0).y);
}
