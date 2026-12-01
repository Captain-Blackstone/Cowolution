import { L } from '../lang';
import { clayText } from '../ui/clayText';
import Phaser from 'phaser';
import { BakedLayer, makeSnowLayout, paintSnow, type SnowLayout } from './meadow';
import { BakedGraphics } from './bakedGraphics';
import type { SeasonLook } from '../seasons';
import { PALETTE } from '../palette';
import type { Animal } from './Animal';
import { paintedFence } from './Fences';
import { currentDesign } from '../art';
import type { SeasonWeights } from '../art';

/** How many cows fit in the corral at once (with the one bull). */
export const CORRAL_MAX_COWS = 5;

/**
 * Small fenced pen. Holds up to CORRAL_MAX_COWS adult cows (not pregnant) and one adult bull;
 * when a bull and at least one cow are inside, the scene starts breeding.
 */
export class Corral {
  /** Whole fenced area (drop target). */
  readonly area: Phaser.Geom.Rectangle;
  /** Where animals inside may stand (inset so sprites stay within the fence). */
  readonly roam: Phaser.Geom.Rectangle;
  /** The cows inside, in the order they came in. */
  readonly cows: Animal[] = [];
  private readonly floor: BakedLayer;
  private readonly rect: { x: number; y: number; w: number; h: number };
  private readonly specks: { x: number; y: number }[] = [];
  private readonly snow: SnowLayout;
  private readonly board: { x: number; y: number; w: number; h: number };
  private readonly signSnow: Phaser.GameObjects.Graphics;
  /** The painted haystack and name board, with and without snow (cross-faded), when the art is loaded. */
  private readonly painted: { haySnow: Phaser.GameObjects.Image; boardSnow: Phaser.GameObjects.Image } | null = null;
  bull: Animal | null = null;

  constructor(scene: Phaser.Scene, rect: { x: number; y: number; width: number; height: number }) {
    const { x, y, width: w, height: h } = rect;
    this.area = new Phaser.Geom.Rectangle(x, y, w, h);
    this.roam = new Phaser.Geom.Rectangle(x + 30, y + 58, w - 60, h - 70);

    // The floor (redrawn as the seasons change) under the haystack and the fence.
    this.floor = new BakedLayer(scene, x, y, w, h, -901);
    if (scene.textures.exists('backdrop-spring')) {
      // the clay backdrop has the corral's fence, haystack and board in it (the floor stays empty: never painted)
      this.rect = { x, y, w, h };
      this.snow = makeSnowLayout(x + 4, y + 4, w - 8, h - 8, 30);
      this.board = { x, y, w: 0, h: 0 };
      this.signSnow = scene.add.graphics();
      return;
    }
    if (scene.textures.exists('board-corral')) {
      // painted: the field shows through (no floor of its own), a painted fence, haystack and name board
      this.rect = { x, y, w, h };
      this.snow = makeSnowLayout(x + 4, y + 4, w - 8, h - 8, 30);
      this.board = { x: x + 10, y: y - 21, w: 146, h: 25 };
      this.signSnow = scene.add.graphics();
      for (const [x1, y1, x2, y2] of [[x, y, x + w, y], [x, y + h, x + w, y + h], [x, y, x, y + h], [x + w, y, x + w, y + h]]) paintedFence(scene, x1, y1, x2, y2, -900, 46);
      const clay = currentDesign() === 'clay';
      const hx = clay ? x + w - 37 : x + w - 26;
      const hy = clay ? y + 76 : y + 62;
      // clay: the same hay stack the player puts down for feeding (that picture and size), up in the corner; painted: its own
      const hay = clay && scene.textures.exists('food-hay') ? 'food-hay' : 'haystack';
      const hayImg = scene.add.image(hx, hy, hay).setOrigin(0.5, hay === 'food-hay' ? 0.85 : 0.95).setDepth(-899);
      if (hay === 'food-hay') hayImg.setScale(1.5).setY(hy - 18); // the size of a stack put down for feeding (FoodPile)
      const haySnow = scene.add.image(hx, hy, hay === 'food-hay' ? 'food-hay' : 'haystack-snow').setOrigin(0.5, 0.95).setDepth(-898.5).setAlpha(0).setVisible(hay !== 'food-hay');
      if (clay) {
        // the clay board is nailed onto the top fence: its two nails sit on two of the fence's posts, it is centred on
        // the rail (which runs in behind it at both ends), and it casts a soft shadow onto the fence and the grass
        const n = Math.max(1, Math.round(w / 46));
        const sp = w / n;
        const [p1, p2] = [x + sp, x + sp * (n - 1)];
        const frame = scene.textures.getFrame('board-corral');
        const nailIn = 0.048; // the nails' centres, as a share of the board picture's width from each end
        const bw = (p2 - p1) / (1 - 2 * nailIn);
        const bh = 24;
        const cx = (p1 + p2) / 2;
        // its soft shadow: blurred once into its own picture (a blur effect would redraw it every frame)
        const pad = blurredShadow(scene, 'board-corral');
        const src = scene.textures.get('board-corral').getSourceImage() as HTMLImageElement;
        scene.add
          .image(cx + 1.5, y + 3, 'board-corral-shadow')
          .setDisplaySize(bw * (1 + (2 * pad) / (src.naturalWidth || src.width)), bh * (1 + (2 * pad) / (src.naturalHeight || src.height)))
          .setAlpha(0.28)
          .setDepth(-898.2);
        const board = scene.add.image(cx, y, 'board-corral').setDisplaySize(bw, bh).setDepth(-898);
        const boardSnow = scene.add.image(cx, y, 'board-corral-snow').setDisplaySize(bw, bh * (frame.height ? scene.textures.getFrame('board-corral-snow').height / frame.height : 1)).setOrigin(0.5, 0.5 + (scene.textures.getFrame('board-corral-snow').height / frame.height - 1) / 2).setDepth(-897.5).setAlpha(0);
        const label = clayText(scene, cx, y + 1, L('Breeding corral', 'Загон для размножения'), 12.5, { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '13px', color: '#f9dfbc', fontStyle: 'bold' })
          .setOrigin(0.5)
          .setDepth(-897);
        // a longer name (Russian) shrinks to stay on the board, between its nails
        const room = bw * (1 - 4 * nailIn) - 8;
        if (label.displayWidth > room) label.setScale((label.scaleX * room) / label.displayWidth);
        void board;
        this.painted = { haySnow, boardSnow };
        return;
      }
      // the painted board sits on the fence
      const bx = x + 10;
      const by = y + 4;
      const board = scene.add.image(bx, by, 'board-corral').setOrigin(0, 1).setDepth(-898);
      const boardSnow = scene.add.image(bx - 1.5, by, 'board-corral-snow').setOrigin(0, 1).setDepth(-897.5).setAlpha(0);
      const label = clayText(scene, bx + board.width / 2, by - board.height / 2, L('Breeding corral', 'Загон для размножения'), 14, { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '14px', color: '#f9dfbc', fontStyle: 'bold' })
        .setOrigin(0.5)
        .setDepth(-897);
      if (label.displayWidth > board.width - 16) label.setScale((label.scaleX * (board.width - 16)) / label.displayWidth);
      this.painted = { haySnow, boardSnow };
      return;
    }
    this.rect = { x, y, w, h };
    for (let i = 0; i < 25; i++) this.specks.push({ x: x + 10 + Math.random() * (w - 20), y: y + 30 + Math.random() * (h - 40) });
    this.snow = makeSnowLayout(x + 4, y + 4, w - 8, h - 8, 30);
    this.floor.paint((g) => g.fillStyle(PALETTE.grass).fillRoundedRect(x, y, w, h, 6));
    const g = scene.add.graphics().setDepth(-900);
    // a small haystack in the corner (the same picture as the hay you put down)
    scene.add.image(x + w - 27, y + 48, 'food-hay').setOrigin(0.5, 0.92).setScale(1.25).setDepth(-899);
    // fence
    g.lineStyle(5, PALETTE.fence);
    g.strokeRect(x, y, w, h);
    g.fillStyle(PALETTE.fencePost);
    for (let px = x; px <= x + w; px += w / 5) {
      g.fillRect(px - 4, y - 4, 8, 8);
      g.fillRect(px - 4, y + h - 4, 8, 8);
    }
    for (let py = y; py <= y + h; py += h / 3) {
      g.fillRect(x - 4, py - 4, 8, 8);
      g.fillRect(x + w - 4, py - 4, 8, 8);
    }
    // The fence never changes: show it as a baked picture (cheaper to draw every frame).
    BakedGraphics.replace(scene, g, { x: x - 6, y: y - 6, w: w + 12, h: h + 12 });

    // a wooden name board nailed over the top rail (the same wood and lettering as the sequencing sign)
    this.board = { x: x + 12, y: y - 9, w: 118, h: 22 };
    const b = this.board;
    const sign = scene.add.graphics().setDepth(-898);
    sign.fillStyle(0x000000, 0.18).fillRoundedRect(b.x + 1, b.y + 2, b.w, b.h, 4); // shadow on the grass
    sign.fillStyle(PALETTE.signBoard).fillRoundedRect(b.x, b.y, b.w, b.h, 4);
    sign.lineStyle(1, PALETTE.shutterGrain, 0.7).lineBetween(b.x + 4, b.y + b.h / 2 + 0.5, b.x + b.w - 4, b.y + b.h / 2 + 0.5); // two planks
    sign.lineStyle(1.2, PALETTE.signPost).strokeRoundedRect(b.x, b.y, b.w, b.h, 4);
    sign.fillStyle(PALETTE.signPost);
    for (const nx of [b.x + 5, b.x + b.w - 5]) sign.fillCircle(nx, b.y + b.h / 2, 1.4); // nails
    BakedGraphics.replace(scene, sign, { x: b.x - 2, y: b.y - 2, w: b.w + 5, h: b.h + 6 });
    scene.add
      .text(b.x + b.w / 2, b.y + b.h / 2 + 0.5, L('Breeding corral', 'Загон для размножения'), {
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: '13px',
        color: '#f4f0c8',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setDepth(-897);
    this.signSnow = scene.add.graphics().setDepth(-896);
  }

  /** The painted corral for the season: snow on the haystack and the board as much as it is winter. */
  setSeasonWeights(w: SeasonWeights): void {
    if (!this.painted) return;
    this.painted.haySnow.setAlpha(w.winter);
    this.painted.boardSnow.setAlpha(w.winter);
  }

  /** Redraws the floor for the season: the same grass as the field (with its tufts), and the same snow arriving or melting. */
  setSeason(look: SeasonLook): void {
    const { x, y, w, h } = this.rect;
    const full = look.snow >= 0.97;
    this.floor.paint((g) => {
      g.fillStyle(full ? look.snowGround : look.grass).fillRoundedRect(x, y, w, h, 6);
      g.fillStyle(full ? look.snowTuft : look.grassTuft);
      for (const p of this.specks) g.fillEllipse(p.x, p.y, 10, 4);
      if (!full) paintSnow(g, look, this.snow, { x, y, w, h, r: 6 });
    });
    // a little snow on top of the name board in winter
    const b = this.board;
    const s = look.snow;
    this.signSnow.clear();
    if (s > 0.02) this.signSnow.fillStyle(look.snowGround).fillRoundedRect(b.x + 2, b.y - 2.5 * s, b.w - 4, 2.5 * s + 1.5, 1.5);
  }

  /** Why this animal can't go in right now, or null if it can. */
  rejectReason(a: Animal): string | null {
    if (!a.isAdult) return L('Too young to breed', 'Слишком молодое для размножения');
    if (a.sex === 'female') {
      if (a.pregnancy) return L('She is already pregnant', 'Она уже стельная');
      if (this.cows.length >= CORRAL_MAX_COWS) return L(`The corral is full (${CORRAL_MAX_COWS} cows at most)`, `Загон полон (не больше ${CORRAL_MAX_COWS} коров)`);
    } else if (this.bull) return L('There is already a bull here', 'Здесь уже есть бык');
    return null;
  }

  add(a: Animal): void {
    if (a.sex === 'female') {
      if (!this.cows.includes(a)) this.cows.push(a);
    } else this.bull = a;
  }

  remove(a: Animal): void {
    const i = this.cows.indexOf(a);
    if (i >= 0) this.cows.splice(i, 1);
    if (this.bull === a) this.bull = null;
  }
}

/**
 * A black, blurred copy of a picture (`<key>-shadow`), made once; returns how many of the picture's pixels it reaches
 * past each edge. Without canvas filters (old browsers) the shadow is just not blurred.
 */
function blurredShadow(scene: Phaser.Scene, key: string): number {
  const pad = 8;
  if (scene.textures.exists(`${key}-shadow`)) return pad;
  const img = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = (img.naturalWidth || img.width) + 2 * pad;
  canvas.height = (img.naturalHeight || img.height) + 2 * pad;
  const ctx = canvas.getContext('2d')!;
  ctx.filter = 'blur(3px)';
  ctx.drawImage(img, pad, pad);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  scene.textures.addCanvas(`${key}-shadow`, canvas);
  return pad;
}
