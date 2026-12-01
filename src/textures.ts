import Phaser from 'phaser';
import { PALETTE } from './palette';
import type { CoatColor } from './genetics/traits';
import type { Sex } from './objects/Animal';

/**
 * Placeholder art drawn with Phaser Graphics and baked into textures,
 * so the prototype needs no image files. Swap for real sprites later
 * by loading images under the same keys.
 */

interface CoatPalette {
  body: number;
  /** Patch color, or null for a solid coat. */
  spots: number | null;
  /** Head color (white faces on spotted brown/red cows, like Herefords). */
  head: number;
  ear: number;
  legs: number;
  outline: number;
}

// Bright, clear coats so the animals pop out of the muted field.
const BLACK = 0x2a2a2f;
const BROWN = 0xd2914c;
const RED = 0xc9432c;
const CREAM = 0xfffcf2;
const WHITE = 0xfffdf6;

/**
 * Coat looks that can be drawn: every real coat, plus 'plain' (unknown color,
 * used for predictions) and 'plain-white' (unknown color, but with patches).
 */
export type CoatLook = CoatColor | 'plain' | 'plain-white';

const COAT_PALETTES: Record<CoatLook, CoatPalette> = {
  plain: { body: 0xd6d6d6, spots: null, head: 0xd6d6d6, ear: 0xb0b0b0, legs: 0xaaaaaa, outline: 0x7a7a7a },
  'plain-white': { body: 0xc4c4c4, spots: 0xffffff, head: 0xffffff, ear: 0xb0b0b0, legs: 0xaaaaaa, outline: 0x7a7a7a },
  white: { body: WHITE, spots: null, head: WHITE, ear: 0xf6cfc4, legs: 0xe2d6c4, outline: 0x8f8576 },
  black: { body: BLACK, spots: null, head: BLACK, ear: 0x1c1c20, legs: 0x1c1c20, outline: 0x141417 },
  'black-white': { body: BLACK, spots: WHITE, head: WHITE, ear: 0x1c1c20, legs: 0x1c1c20, outline: 0x141417 },
  'white-black': { body: WHITE, spots: BLACK, head: WHITE, ear: BLACK, legs: 0x3a3a40, outline: BLACK },
  brown: { body: BROWN, spots: null, head: BROWN, ear: 0x8f5a2c, legs: 0x8f5a2c, outline: 0x5e3a1a },
  'brown-white': { body: BROWN, spots: CREAM, head: CREAM, ear: 0x8f5a2c, legs: 0x8f5a2c, outline: 0x5e3a1a },
  red: { body: RED, spots: null, head: RED, ear: 0x8e2a1a, legs: 0x8e2a1a, outline: 0x5e1a10 },
  'red-white': { body: RED, spots: CREAM, head: CREAM, ear: 0x8e2a1a, legs: 0x8e2a1a, outline: 0x5e1a10 },
};

/**
 * Bakes what `g` has drawn into a texture at twice the detail but the usual
 * size (WebGL only): the game draws it the same size as before, just sharper on
 * the stretched, 2x canvas. `plainKey` also keeps a normal-detail copy (for
 * things like the mouse cursor).
 */
function bake(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics, key: string, w: number, h: number, plainKey?: string, plainScale = 1): void {
  // painted art loaded under the same key (see art.ts) wins over the drawn placeholder
  if (scene.textures.exists(key) && (!plainKey || scene.textures.exists(plainKey))) return;
  // the plain copy (e.g. for a CSS cursor) is a real-size image, optionally enlarged
  if (plainKey) g.setScale(plainScale).generateTexture(plainKey, Math.round(w * plainScale), Math.round(h * plainScale));
  const r = scene.game.renderer.type === Phaser.WEBGL ? TEXTURE_DETAIL : 1;
  g.setScale(r).generateTexture(key, w * r, h * r);
  g.setScale(1);
  if (r > 1) {
    const tex = scene.textures.get(key);
    tex.source[0].width = w;
    tex.source[0].height = h;
    tex.get().setSize(w, h);
  }
}

/** How much larger the cleaver cursor is than the cleaver icon. */
export const CURSOR_SCALE = 1.6;

/** How many times more detail textures are drawn with. */
const TEXTURE_DETAIL = 2;

export function createTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('cat-lethal')) return; // the last one drawn: all done already

  const g = scene.make.graphics({}, false);

  // --- Milk carton (gable top), 20x30: white with a blue band, so it stands out on grass and snow ---
  g.lineStyle(1.4, 0x2f5878);
  g.fillStyle(0xe9f1f8).fillTriangle(2, 10, 10, 3, 18, 10); // gable roof
  g.strokeTriangle(2, 10, 10, 3, 18, 10);
  g.fillStyle(0x2f86e0).fillRect(9, 1, 2, 3); // spout
  g.fillStyle(0xffffff).fillRect(2, 10, 16, 19); // carton
  g.strokeRect(2, 10, 16, 19);
  g.fillStyle(0x2f86e0).fillRect(2.7, 15, 14.6, 8); // blue band
  g.fillStyle(0xffffff).fillCircle(10, 19, 2.4); // milk drop
  g.fillStyle(0xffffff).fillTriangle(10, 15.6, 8.6, 18.2, 11.4, 18.2);
  bake(scene, g, 'milk', 20, 30);
  g.clear();

  // --- Coin, 22x22: a gold coin with a ruble sign ---
  g.fillStyle(0xf2c037).fillCircle(11, 11, 9.6);
  g.lineStyle(1.2, 0xa0731e).strokeCircle(11, 11, 9.6);
  g.lineStyle(0.9, 0xc8962a).strokeCircle(11, 11, 7.2);
  g.lineStyle(0, 0, 0);
  // ₽: a stem, a bowl on top, a bar through the stem below the bowl
  g.lineStyle(1.7, 0x8a5a12);
  g.lineBetween(9.6, 6.4, 9.6, 15.8);
  g.beginPath();
  g.moveTo(9.6, 6.6);
  g.lineTo(11.6, 6.6);
  g.arc(11.6, 8.85, 2.25, -Math.PI / 2, Math.PI / 2, false);
  g.lineTo(8, 11.1);
  g.strokePath();
  g.lineBetween(8, 13.4, 12.6, 13.4);
  g.lineStyle(1.2, 0xfff3c4).beginPath().arc(11, 11, 8.2, Math.PI * 1.05, Math.PI * 1.45, false).strokePath(); // shine
  bake(scene, g, 'coin', 22, 22);
  g.clear();

  // --- Market stall, 28x26: a striped awning over a wooden counter ---
  g.fillStyle(0xe8d2ae).fillRect(3, 11, 22, 12); // counter
  g.lineStyle(1.2, 0x6e3f28).strokeRect(3, 11, 22, 12);
  g.lineStyle(1, 0xc8a27a).lineBetween(3.6, 17, 24.4, 17); // plank
  g.fillStyle(0xfbf7f0).fillPoints([new Phaser.Geom.Point(2, 11), new Phaser.Geom.Point(5, 3), new Phaser.Geom.Point(23, 3), new Phaser.Geom.Point(26, 11)], true); // awning
  g.lineStyle(3, 0xc87a48);
  for (const [x1, x2] of [[5.6, 4.4], [11.2, 10.6], [16.8, 17.4], [22.4, 23.6]]) g.lineBetween(x1, 3.4, x2, 10.6); // stripes
  g.lineStyle(1.2, 0x6e3f28).strokePoints([new Phaser.Geom.Point(2, 11), new Phaser.Geom.Point(5, 3), new Phaser.Geom.Point(23, 3), new Phaser.Geom.Point(26, 11)], true);
  bake(scene, g, 'tent', 28, 26);
  g.clear();

  // --- Notebook (clipboard with a checklist), 24x28 ---
  g.fillStyle(0xc8a27a).fillRoundedRect(3, 4, 18, 22, 2); // board
  g.lineStyle(1.2, 0x6e3f28).strokeRoundedRect(3, 4, 18, 22, 2);
  g.fillStyle(0xfbf7f0).fillRect(5, 7.5, 14, 16.5); // paper
  g.fillStyle(0x9aa1a8).fillRoundedRect(8, 2, 8, 4, 1); // clip
  g.lineStyle(0.9, 0x4d5a63).strokeRoundedRect(8, 2, 8, 4, 1);
  g.lineStyle(1.4, 0x7aa03c);
  for (const y of [12, 17]) g.strokePoints([new Phaser.Geom.Point(6.8, y), new Phaser.Geom.Point(8.3, y + 1.5), new Phaser.Geom.Point(10.8, y - 1.6)], false); // ticks
  g.lineStyle(1, 0x4a3a2e);
  g.lineBetween(12.3, 12, 17.5, 12);
  g.lineBetween(12.3, 17, 17.5, 17);
  g.lineBetween(7.3, 21.4, 17.5, 21.4);
  bake(scene, g, 'notebook', 24, 28);
  g.clear();

  // --- Meat (cartoon steak), 28x22: a fat rounded end, a narrower end, a dip on top, a creamy fat edge and a round bone ---
  const steak = (sx: number, sy: number, ox: number, oy: number): Phaser.Geom.Point[] => {
    const pts = [
      [3, 12], [3.5, 7.5], [6.5, 4], [11, 3], [14.5, 5], [18, 3.6], [22.5, 4.2], [25.5, 7.5], [25.5, 12], [22.5, 16.5], [17, 19], [10, 19.4], [5, 17],
    ].map(([x, y]) => new Phaser.Math.Vector2(ox + (x - 14) * sx, oy + (y - 11) * sy));
    return new Phaser.Curves.Spline([...pts, pts[0]]).getPoints(48).map((p) => new Phaser.Geom.Point(p.x, p.y));
  };
  const outer = steak(1, 1, 14, 11);
  g.fillStyle(0xfbe6d2).fillPoints(outer, true); // fat edge
  g.fillStyle(0xd23a2a).fillPoints(steak(0.8, 0.74, 14.8, 10.8), true); // meat
  g.lineStyle(1.5, 0x7a2018).strokePoints(outer, true);
  g.fillStyle(0xe8705e).fillEllipse(10.5, 9.4, 6.5, 2.4); // marbling
  g.fillStyle(0xffffff, 0.55).fillEllipse(9, 8.2, 3.2, 1.2); // shine
  g.fillStyle(0xfbf3e4).fillCircle(19, 10.5, 3.3); // bone
  g.lineStyle(1, 0xc9b08e).strokeCircle(19, 10.5, 3.3);
  g.fillStyle(0xe2cdb0).fillCircle(19, 10.5, 1.3);
  bake(scene, g, 'meat', 28, 22);
  g.clear();

  // --- Fence icon, 26x22: three posts and two rails ---
  // The rails match the fences on the field; the posts are lighter so they show on the dark top bar.
  g.fillStyle(0xc4b8a4);
  for (const px of [3, 11, 19]) g.fillRect(px, 3, 4, 18);
  g.fillStyle(0x9c8268).fillRect(1, 7, 24, 3).fillRect(1, 14, 24, 3);
  bake(scene, g, 'fence', 26, 22);
  g.clear();

  // --- Farm worker (facing right), 26x38: straw hat, shirt, jeans, milk bucket ---
  g.fillStyle(0x496265).fillRect(9, 26, 4, 11).fillRect(14, 26, 4, 11); // legs
  g.fillStyle(0x41382f).fillRect(8, 35, 5, 3).fillRect(14, 35, 5, 3); // boots
  g.fillStyle(0xc93121).fillRoundedRect(7, 14, 13, 14, 3); // shirt
  g.fillStyle(0xe28751).fillCircle(13, 9, 5); // head
  g.fillStyle(0xe4b65a).fillEllipse(13, 5, 18, 4).fillRoundedRect(9, 1, 9, 5, 2); // hat
  g.fillStyle(0xe28751).fillRect(19, 17, 3, 7); // arm
  g.fillStyle(0xc4c9c8).fillRect(18, 23, 7, 8); // bucket
  g.lineStyle(1, 0x919597).strokeRect(18, 23, 7, 8);
  g.fillStyle(0xfbfaf8).fillRect(19, 24, 5, 2); // milk
  bake(scene, g, 'worker', 26, 38);
  g.clear();

  // --- Sample vial, 12x24 ---
  g.fillStyle(0xfbfaf8);
  g.fillRoundedRect(3, 4, 6, 18, 3);
  g.fillStyle(0xd5bca4);
  g.fillRoundedRect(3, 12, 6, 10, 3); // sample
  g.fillStyle(0x789fa3);
  g.fillRect(2, 1, 8, 4); // cap
  g.lineStyle(1, 0x939d9e);
  g.strokeRoundedRect(3, 4, 6, 18, 3);
  bake(scene, g, 'vial', 12, 24);
  g.clear();

  // --- Slaughter: a meat cleaver, 28x28, tilted, handle at the bottom left and blade at the top right ---
  {
    // Drawn as a side-view cleaver (handle in line with the spine), then turned and mirrored onto the diagonal.
    const cos = Math.cos((-28 * Math.PI) / 180);
    const sin = Math.sin((-28 * Math.PI) / 180);
    const T = (x: number, y: number) => {
      const dx = (x - 14) * 0.9;
      const dy = (y - 14) * 0.9;
      return new Phaser.Geom.Point(14 + dx * sin + dy * cos, 14 + dx * cos - dy * sin);
    };
    const poly = (pts: [number, number][]) => pts.map(([x, y]) => T(x, y));
    const blade = poly([[1, 8], [15, 8], [15, 18.5], [12, 18.95], [8, 19.1], [4, 18.95], [1, 18.5]]);
    g.fillStyle(0xd7dee3).fillPoints(blade, true);
    g.lineStyle(1.1, 0x4d5a63).strokePoints(blade, true);
    g.lineStyle(1, 0xf4f8fa).strokePoints(poly([[1.8, 17.2], [8, 17.8], [14.2, 17.2]]), false); // shine along the edge
    const hole = T(3.8, 10.4);
    g.fillStyle(0x4a3a2e).fillCircle(hole.x, hole.y, 1.05); // hanging hole
    g.fillStyle(0x4d5a63).fillPoints(poly([[14.6, 8], [16.2, 8], [16.2, 12.4], [14.6, 12.4]]), true); // bolster
    const handle = poly([[16.2, 8.2], [26, 8.2], [26.9, 8.6], [27.2, 9.6], [27.2, 11], [26.9, 12], [26, 12.4], [16.2, 12.4]]);
    g.fillStyle(0x7a4a2c).fillPoints(handle, true);
    g.lineStyle(1, 0x4a2c18).strokePoints(handle, true);
    for (const [x, y] of [[19.2, 10.3], [23, 10.3]] as const) {
      const p = T(x, y);
      g.fillStyle(0xe6dcc8).fillCircle(p.x, p.y, 0.7); // rivets
    }
  }
  bake(scene, g, 'axe', 28, 28, 'axe-cursor', CURSOR_SCALE);
  g.clear();

  // --- Newspaper, 28x24: a page with a black masthead, text columns and a picture ---
  g.fillStyle(0xfbf7f0).fillRect(3, 3, 22, 18);
  g.lineStyle(1.2, 0x4a3a2e).strokeRect(3, 3, 22, 18);
  g.fillStyle(0x4a3a2e).fillRect(5, 5, 18, 3.2); // masthead
  g.lineStyle(1, 0x9aa1a8);
  for (const y of [11.5, 14.5, 17.5]) g.lineBetween(5, y, 13, y); // text
  g.fillStyle(0xc0c6cb).fillRect(15, 10.5, 8, 8); // picture
  bake(scene, g, 'newspaper', 28, 24);
  g.clear();

  // --- Save (floppy disk), 24x24 ---
  g.fillStyle(0x658c8f);
  g.fillRoundedRect(2, 2, 20, 20, 2);
  g.fillStyle(0xfbfaf7);
  g.fillRect(6, 2, 12, 7); // metal shutter
  g.fillStyle(0x658c8f);
  g.fillRect(14, 3, 2, 5);
  g.fillStyle(0xfbfaf8);
  g.fillRect(5, 12, 14, 9); // label
  g.fillStyle(0xaaafae);
  g.fillRect(7, 15, 10, 1.5);
  g.fillRect(7, 18, 8, 1.5);
  bake(scene, g, 'save', 24, 24);
  g.clear();

  // --- Main menu (farmhouse), 24x24 ---
  g.fillStyle(0xc33020);
  g.fillTriangle(1, 12, 12, 2, 23, 12); // roof
  g.fillStyle(0xf8f6f2);
  g.fillRect(4, 11, 16, 11); // walls
  g.fillStyle(0xa75323);
  g.fillRect(10, 15, 5, 7); // door
  g.fillStyle(0x9dbabb);
  g.fillRect(5, 13, 4, 4); // window
  g.fillRect(16, 13, 3, 4);
  bake(scene, g, 'home', 24, 24);
  g.clear();

  // --- Corner buttons (ivory on wood), 22x22: a floppy disk and a little izba with a heart window ---
  g.fillStyle(PALETTE.paper).fillRoundedRect(2, 2, 18, 18, 3);
  g.fillStyle(PALETTE.signBoard).fillRect(6, 2, 10, 6);
  g.fillStyle(PALETTE.paper).fillRect(12, 3, 2, 4);
  g.fillStyle(PALETTE.signBoard).fillRect(5, 12, 12, 6);
  bake(scene, g, 'corner-save', 22, 22);
  g.clear();
  g.fillStyle(PALETTE.paper).fillTriangle(1, 11, 11, 2, 21, 11);
  g.fillRect(4, 10, 14, 10);
  g.fillStyle(PALETTE.signBoard).fillCircle(9.6, 13, 1.7).fillCircle(12.4, 13, 1.7).fillTriangle(7.9, 13.4, 14.1, 13.4, 11, 16.8);
  bake(scene, g, 'corner-home', 22, 22);
  g.clear();

  // --- Hay, 28x24: a Russian haystack (stog) — a tall rounded stack with layers of hay and loose straws ---
  {
    const stack = new Phaser.Curves.Spline([
      [5, 22], [4.6, 15], [6.4, 9], [10, 4.6], [14, 3], [18, 4.6], [21.6, 9], [23.4, 15], [23, 22],
    ].map(([x, y]) => new Phaser.Math.Vector2(x, y))).getPoints(40).map((p) => new Phaser.Geom.Point(p.x, p.y));
    const outline = [...stack, new Phaser.Geom.Point(23, 22), new Phaser.Geom.Point(5, 22)];
    g.fillStyle(0xe3bd80).fillPoints(outline, true);
    g.fillStyle(0xc8962a, 0.6).fillPoints([new Phaser.Geom.Point(5.2, 19.4), new Phaser.Geom.Point(14, 21), new Phaser.Geom.Point(22.8, 19.4), new Phaser.Geom.Point(23, 22), new Phaser.Geom.Point(5, 22)], true); // damp bottom
    g.lineStyle(0.9, 0xc8962a);
    for (const [y, half] of [[7.8, 4.6], [12, 7.2], [16.4, 8.6]] as const) {
      g.beginPath();
      g.moveTo(14 - half, y + 1);
      g.lineTo(14, y);
      g.lineTo(14 + half, y + 1);
      g.strokePath();
    }
    g.lineStyle(1.2, 0xefd29a).lineBetween(11, 4.8, 14, 4.1).lineBetween(14, 4.1, 17, 4.8); // light top
    g.lineStyle(1.1, 0xa5703a).strokePoints(outline, true);
    g.lineStyle(0.8, 0xc8962a).lineBetween(6, 22, 4, 23).lineBetween(22, 22, 24, 23).lineBetween(10, 22.4, 9, 23.8); // loose straws
  }
  bake(scene, g, 'food-hay', 28, 24);
  g.clear();

  drawChampionshipArt(scene, g);
  g.destroy();
}

/** The Super-Cow Championship's art, in the same flat, outlined style: the crown and the three judges. */
function drawChampionshipArt(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics): void {
  const P = (x: number, y: number) => new Phaser.Geom.Point(x, y);
  const OUTLINE = 0x6e3f28;
  const SKIN = 0xf3c9a2;

  // --- Crown, 28x22: gold with three points, balls on the tips and a red gem ---
  const crown = [P(3, 19), P(3, 8), P(9, 13), P(14, 4), P(19, 13), P(25, 8), P(25, 19)];
  g.fillStyle(0xf2c037).fillPoints(crown, true);
  g.lineStyle(1.3, 0xa0731e).strokePoints(crown, true);
  g.fillStyle(0xe0a92a).fillRect(3, 16, 22, 3); // band
  g.lineStyle(1, 0xa0731e).lineBetween(3, 16, 25, 16);
  g.fillStyle(0xf2c037);
  for (const [x, y] of [[3, 7], [14, 3], [25, 7]]) {
    g.fillCircle(x, y, 1.9);
    g.lineStyle(1, 0xa0731e).strokeCircle(x, y, 1.9);
  }
  g.fillStyle(0xc9432c).fillCircle(14, 12.5, 2.2); // gem
  g.lineStyle(0.9, 0x7a2018).strokeCircle(14, 12.5, 2.2);
  g.fillStyle(0xfff3c4, 0.8).fillEllipse(8, 11, 1.6, 3); // shine
  bake(scene, g, 'crown', 28, 22);
  g.clear();

  // --- Trophy, 28x30: a gold cup with two handles and a red gem, on a short stem and a wooden plinth ---
  const GOLD = 0xf2c037;
  const GOLD_DARK = 0xe0a92a;
  const GOLD_LINE = 0xa0731e;
  // handles first, so the bowl covers their inner ends
  g.lineStyle(2.6, GOLD_LINE).beginPath().arc(6.5, 8.5, 4, Math.PI * 0.5, Math.PI * 1.5, false).strokePath();
  g.lineStyle(1.4, GOLD).beginPath().arc(6.5, 8.5, 4, Math.PI * 0.5, Math.PI * 1.5, false).strokePath();
  g.lineStyle(2.6, GOLD_LINE).beginPath().arc(21.5, 8.5, 4, Math.PI * 1.5, Math.PI * 0.5, false).strokePath();
  g.lineStyle(1.4, GOLD).beginPath().arc(21.5, 8.5, 4, Math.PI * 1.5, Math.PI * 0.5, false).strokePath();
  const bowl = [P(6, 3), P(22, 3), P(21.5, 8), P(19.5, 12.5), P(16.5, 15.5), P(11.5, 15.5), P(8.5, 12.5), P(6.5, 8)];
  g.fillStyle(GOLD).fillPoints(bowl, true);
  g.lineStyle(1.3, GOLD_LINE).strokePoints(bowl, true);
  g.fillStyle(GOLD_DARK).fillRect(6.4, 3, 15.2, 2.4); // rim
  g.lineStyle(1, GOLD_LINE).lineBetween(6.4, 5.4, 21.6, 5.4);
  g.fillStyle(0xc9432c).fillCircle(14, 9.8, 2.2); // gem
  g.lineStyle(0.9, 0x7a2018).strokeCircle(14, 9.8, 2.2);
  g.fillStyle(0xfff3c4, 0.8).fillEllipse(9.6, 9, 1.6, 4); // shine
  g.fillStyle(GOLD).fillRect(12.5, 15.5, 3, 4); // stem
  g.lineStyle(1, GOLD_LINE).strokeRect(12.5, 15.5, 3, 4);
  g.fillStyle(GOLD_DARK).fillEllipse(14, 19.8, 8, 2.6); // knot
  g.lineStyle(1, GOLD_LINE).strokeEllipse(14, 19.8, 8, 2.6);
  const foot = [P(10, 23), P(18, 23), P(19.5, 21), P(8.5, 21)];
  g.fillStyle(GOLD).fillPoints(foot, true);
  g.lineStyle(1, GOLD_LINE).strokePoints(foot, true);
  g.fillStyle(0x95593a).fillRoundedRect(6.5, 23, 15, 6, 1.5); // wooden plinth
  g.lineStyle(1.2, 0x553728).strokeRoundedRect(6.5, 23, 15, 6, 1.5);
  g.fillStyle(0xe8d2ae).fillRect(10.5, 25, 7, 2); // name plate
  bake(scene, g, 'trophy', 28, 30);
  g.clear();

  // --- Wild Goose (a very serious judge), 30x30: a white goose's head and chest, orange bill, a stern brow ---
  g.fillStyle(0xfffdf6).fillEllipse(15, 23, 20, 12); // chest
  g.lineStyle(1.2, 0x8f8576).strokeEllipse(15, 23, 20, 12);
  g.fillStyle(0xfffdf6).fillCircle(14, 12, 7.5); // head
  g.lineStyle(1.2, 0x8f8576).strokeCircle(14, 12, 7.5);
  g.fillStyle(0xe8913a).fillEllipse(23, 14, 9, 4.2); // bill
  g.lineStyle(1, 0xa85a1a).strokeEllipse(23, 14, 9, 4.2);
  g.lineStyle(0.8, 0xa85a1a).lineBetween(19, 14, 27, 14);
  g.fillStyle(0x2a2a2f).fillCircle(16, 10.5, 1.4); // eye
  g.lineStyle(1.4, 0x2a2a2f).lineBetween(13.6, 7.8, 18, 8.8); // stern eyebrow
  g.fillStyle(0x3e3632).fillTriangle(12, 26, 18, 26, 15, 22.5); // bow tie
  g.fillStyle(0x3e3632).fillTriangle(12, 22.5, 18, 22.5, 15, 26);
  bake(scene, g, 'judge-duck', 30, 30);
  g.clear();

  // --- The Mayor, 30x30: a round face with a big moustache under a tall black top hat ---
  g.fillStyle(SKIN).fillCircle(15, 19, 8); // face
  g.lineStyle(1.2, OUTLINE).strokeCircle(15, 19, 8);
  g.fillStyle(0x2a2a2f).fillRoundedRect(5, 12, 20, 3, 1.2); // hat brim
  g.fillStyle(0x2a2a2f).fillRect(9, 2, 12, 11); // hat crown
  g.fillStyle(0xc9432c).fillRect(9, 9.5, 12, 2.2); // hat band
  g.lineStyle(1, 0x141417).strokeRect(9, 2, 12, 11);
  g.fillStyle(0x2a2a2f).fillCircle(12, 18, 1.1).fillCircle(18, 18, 1.1); // eyes
  g.fillStyle(0x8f5a2c).fillEllipse(12.4, 22, 6, 2.6).fillEllipse(17.6, 22, 6, 2.6); // moustache
  g.fillStyle(0xe8a68a).fillCircle(9.5, 21, 1.4).fillCircle(20.5, 21, 1.4); // cheeks
  bake(scene, g, 'judge-mayor', 30, 30);
  g.clear();

  // --- The Painter, 30x30: a face under a red beret, with a palette of paint dabs ---
  g.fillStyle(SKIN).fillCircle(14, 15, 7.5); // face
  g.lineStyle(1.2, OUTLINE).strokeCircle(14, 15, 7.5);
  g.fillStyle(0xc9432c).fillEllipse(13, 8.5, 17, 6); // beret
  g.lineStyle(1, 0x7a2018).strokeEllipse(13, 8.5, 17, 6);
  g.fillStyle(0xc9432c).fillCircle(13, 5, 1.3); // beret stalk
  g.fillStyle(0x2a2a2f).fillCircle(11.5, 15, 1.1).fillCircle(16.5, 15, 1.1); // eyes
  g.lineStyle(1, 0x5e3a1a).beginPath().arc(14, 17.5, 2.6, 0.2, Math.PI - 0.2, false).strokePath(); // smile
  const palette = [P(14, 24), P(20, 20), P(28, 21), P(29, 26), P(23, 29), P(15, 28.5)];
  g.fillStyle(0xe8d2ae).fillPoints(palette, true);
  g.lineStyle(1.1, OUTLINE).strokePoints(palette, true);
  g.fillStyle(0xc9432c).fillCircle(20, 23, 1.6);
  g.fillStyle(0x2f86e0).fillCircle(24.5, 22.5, 1.6);
  g.fillStyle(0xf2c037).fillCircle(26.5, 26, 1.6);
  g.fillStyle(0x7aa03c).fillCircle(21, 26.6, 1.6);
  bake(scene, g, 'judge-painter', 30, 30);
  g.clear();

  // --- Category icons, 26x26 ---
  // Milk rate: a milk carton with a little clock.
  g.lineStyle(1.2, 0x2f5878);
  g.fillStyle(0xe9f1f8).fillTriangle(3, 9, 9, 3, 15, 9);
  g.strokeTriangle(3, 9, 9, 3, 15, 9);
  g.fillStyle(0xffffff).fillRect(3, 9, 12, 15);
  g.strokeRect(3, 9, 12, 15);
  g.fillStyle(0x2f86e0).fillRect(3.6, 13, 10.8, 6);
  g.fillStyle(0xfbf7f0).fillCircle(18.5, 18.5, 6);
  g.lineStyle(1.2, OUTLINE).strokeCircle(18.5, 18.5, 6);
  g.lineStyle(1.3, 0x3e3632).lineBetween(18.5, 18.5, 18.5, 14.6).lineBetween(18.5, 18.5, 21.4, 19.6);
  bake(scene, g, 'cat-milkrate', 26, 26);
  g.clear();

  // Milk fat: a pat of butter on a little dish.
  g.fillStyle(0xe8d2ae).fillEllipse(13, 20, 22, 7); // dish
  g.lineStyle(1.2, OUTLINE).strokeEllipse(13, 20, 22, 7);
  const butterTop = [P(6, 11), P(11, 8), P(21, 9), P(16, 12)];
  g.fillStyle(0xf6dc6e).fillPoints([P(6, 11), P(16, 12), P(16, 18), P(6, 17)], true); // front
  g.fillStyle(0xe8c44a).fillPoints([P(16, 12), P(21, 9), P(21, 15), P(16, 18)], true); // side
  g.fillStyle(0xfbe98f).fillPoints(butterTop, true); // top
  g.lineStyle(1.1, 0xa0731e);
  g.strokePoints([P(6, 11), P(11, 8), P(21, 9), P(21, 15), P(16, 18), P(6, 17)], true);
  g.lineBetween(6, 11, 16, 12).lineBetween(16, 12, 21, 9).lineBetween(16, 12, 16, 18);
  bake(scene, g, 'cat-fat', 26, 26);
  g.clear();

  // Size: a balance scale.
  g.lineStyle(1.6, OUTLINE).lineBetween(13, 5, 13, 21); // post
  g.fillStyle(0xc8a27a).fillRoundedRect(7, 21, 12, 3, 1); // base
  g.lineStyle(1.1, OUTLINE).strokeRoundedRect(7, 21, 12, 3, 1);
  g.lineStyle(1.6, OUTLINE).lineBetween(4, 8, 22, 8); // beam
  g.fillStyle(0xf2c037).fillCircle(13, 5, 1.8);
  g.lineStyle(0.9, OUTLINE);
  for (const x of [4, 22]) {
    g.lineBetween(x, 8, x - 3, 15).lineBetween(x, 8, x + 3, 15); // strings
    g.fillStyle(0xe0a92a).fillEllipse(x, 15.5, 8, 2.6); // pan
    g.lineStyle(1, 0xa0731e).strokeEllipse(x, 15.5, 8, 2.6);
    g.lineStyle(0.9, OUTLINE);
  }
  bake(scene, g, 'cat-size', 26, 26);
  g.clear();

  // Lethal genes: a cow skull with horns (like the one on the DNA lab's gable).
  const hornL = [P(8, 8.5), P(5, 8), P(2.6, 6.2), P(1.6, 3.2), P(2.4, 1.8), P(3.6, 4.4), P(5.6, 5.8), P(8.6, 6.2)];
  const hornR = hornL.map((q) => P(26 - q.x, q.y));
  const skull = [
    P(7, 7.4), P(10, 5.8), P(13, 5.4), P(16, 5.8), P(19, 7.4), P(19.6, 10.4), P(18, 14.2), P(16.4, 16.4),
    P(16, 21.6), P(14.6, 24), P(11.4, 24), P(10, 21.6), P(9.6, 16.4), P(8, 14.2), P(6.4, 10.4),
  ];
  g.fillStyle(0xd9b98a).fillPoints(hornL, true).fillPoints(hornR, true);
  g.lineStyle(0.9, OUTLINE).strokePoints(hornL, true).strokePoints(hornR, true);
  g.fillStyle(0xf3ebdd).fillPoints(skull, true);
  g.fillStyle(0xfffaf0).fillEllipse(11.2, 8.2, 4, 1.6); // a highlight on the brow
  g.lineStyle(0.9, OUTLINE).strokePoints(skull, true);
  g.lineStyle(0.6, 0xc9b79a).lineBetween(13, 6, 13, 15); // the seam down the middle
  g.fillStyle(0x4a3a2e).fillEllipse(10.4, 11.2, 3.6, 4.2).fillEllipse(15.6, 11.2, 3.6, 4.2); // eye sockets
  g.fillEllipse(12, 21, 1.5, 2.4).fillEllipse(14, 21, 1.5, 2.4); // nostrils
  bake(scene, g, 'cat-lethal', 26, 26);
  g.clear();
}

/** Returns the texture key for an animal with this look, drawing it on first use. */
export function cowTexture(scene: Phaser.Scene, coat: CoatLook, sex: Sex): string {
  // the painted animals (see art.ts), when loaded; the drawn ones for the plain looks
  const art = `art-${sex}-${coat}`;
  if (scene.textures.exists(art)) return art;
  const key = `cattle-${coat}-${sex}`;
  const bull = sex === 'male';
  if (scene.textures.exists(key)) return key;

  const p = COAT_PALETTES[coat];
  const g = scene.make.graphics({}, false);

  // Cow facing right, 76x54.
  g.lineStyle(2, p.outline);
  // legs + hooves
  g.fillStyle(p.legs);
  for (const lx of [16, 24, 46, 54]) g.fillRect(lx, 32, 5, 16);
  g.fillStyle(0x222222);
  for (const lx of [16, 24, 46, 54]) g.fillRect(lx, 46, 5, 4);
  // tail
  g.lineBetween(10, 22, 4, 36);
  g.fillStyle(p.outline);
  g.fillCircle(4, 37, 2.5);
  // body (bulls are bulkier)
  g.fillStyle(p.body);
  const bodyTop = bull ? 11 : 14;
  g.fillRoundedRect(9, bodyTop, 52, 40 - bodyTop, 12);
  g.strokeRoundedRect(9, bodyTop, 52, 40 - bodyTop, 12);
  // patches (spotted coats only)
  if (p.spots !== null) {
    g.fillStyle(p.spots);
    g.fillEllipse(24, 22, 14, 9);
    g.fillEllipse(42, 31, 11, 7);
    g.fillEllipse(51, 20, 7, 5);
  }
  // udder (cows only)
  if (!bull) {
    g.fillStyle(0xf4a6b8);
    g.fillEllipse(36, 41, 12, 6);
  }
  // head
  g.fillStyle(p.head);
  g.fillRoundedRect(54, 6, 18, 20, 6);
  g.strokeRoundedRect(54, 6, 18, 20, 6);
  // horns (bulls: big, swept outwards) + ear
  g.fillStyle(0xe8dcb0);
  if (bull) {
    g.fillTriangle(56, 9, 49, 0, 61, 6);
    g.fillTriangle(70, 9, 76, 0, 65, 6);
  } else {
    g.fillTriangle(57, 7, 59, 1, 61, 7);
    g.fillTriangle(64, 7, 66, 1, 68, 7);
  }
  g.fillStyle(p.ear);
  g.fillEllipse(54, 11, 7, 4);
  // muzzle + nostril
  g.fillStyle(0xf4a6b8);
  g.fillEllipse(67, 22, 13, 9);
  g.fillStyle(0x7a3b4b);
  g.fillCircle(70, 22, 1.2);
  // eye
  g.fillStyle(0x111111);
  g.fillCircle(63, 13, 2.2);
  // nose ring (bulls)
  if (bull) {
    g.lineStyle(2, 0xd4af37);
    g.strokeCircle(68, 27, 3);
  }

  bake(scene, g, key, 76, 54);
  g.destroy();
  return key;
}

/** A texture as a picture (data URL) for HTML, at its full detail (Phaser's getBase64 would crop a baked texture). */
export function textureDataUrl(scene: Phaser.Scene, key: string): string {
  const img = scene.textures.get(key).getSourceImage();
  if (img instanceof HTMLCanvasElement) return img.toDataURL();
  if (img instanceof HTMLImageElement) {
    // a painted picture: all its pixels (its size in the game is smaller, see art.ts)
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d')!.drawImage(img, 0, 0);
    return c.toDataURL();
  }
  return scene.textures.getBase64(key);
}
