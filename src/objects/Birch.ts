import Phaser from 'phaser';
import { PALETTE } from '../palette';
import type { SeasonLook } from '../seasons';
import { BakedGraphics } from './bakedGraphics';

const TRUNK_H = 52;

/** Branches as line segments from the trunk (x1, y1 → x2, y2), relative to the foot of the trunk. */
const BRANCHES: readonly [number, number, number, number, number][] = [
  // x1, y1, x2, y2, width — just a few branches, as birches have
  [0, -TRUNK_H + 4, -12, -TRUNK_H - 12, 1.6],
  [0, -TRUNK_H - 4, 11, -TRUNK_H - 18, 1.6],
  [0, -TRUNK_H - 12, -2, -TRUNK_H - 30, 1.2],
]

/**
 * A decorative birch tree standing at (x, y) — the foot of the trunk: white
 * bark with dark marks and a branching crown. Its leaves follow the seasons
 * (fresh green, deep green, gold, then gone — bare branches with a little
 * snow in winter). Drawn in front of whatever stands higher up on the screen
 * (depth = y); it takes no clicks. Shown as a baked picture (see BakedGraphics), redrawn only when its
 * look changes.
 */
export class Birch {
  private readonly picture: BakedGraphics;
  /** The look last drawn, so an unchanged season isn't redrawn. */
  private drawn = '';
  private readonly marks: { y: number; left: boolean; w: number }[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number, scale = 1, seed = 0) {
    // Everything the tree draws, relative to the foot of its trunk (crown, branches and shadow).
    this.picture = new BakedGraphics(scene, x, y, { x: -26, y: -TRUNK_H - 44, w: 52, h: TRUNK_H + 50 }, scale);
    this.picture.image.setDepth(y);
    const rnd = new Phaser.Math.RandomDataGenerator([String(seed)]);
    for (let my = -TRUNK_H - 6; my < -2; my += 7 + rnd.between(0, 4)) {
      this.marks.push({ y: my, left: rnd.between(0, 1) === 0, w: rnd.between(2, 3) });
    }
  }

  /** Redraws the tree for the season. */
  draw(look: Pick<SeasonLook, 'birchLeaf' | 'birchLeafLight' | 'leaves' | 'snow'>): void {
    const key = [look.birchLeaf, look.birchLeafLight, look.leaves.toFixed(3), look.snow.toFixed(3)].join();
    if (key === this.drawn) return;
    this.drawn = key;
    this.picture.paint((g) => this.paint(g, look));
  }

  private paint(g: Phaser.GameObjects.Graphics, look: Pick<SeasonLook, 'birchLeaf' | 'birchLeafLight' | 'leaves' | 'snow'>): void {
    const leaves = Phaser.Math.Clamp(look.leaves, 0, 1);
    g.fillStyle(0x000000, 0.14).fillEllipse(3, 0, 30, 7);
    // crown behind the trunk (fades out as the leaves fall)
    // The crown stays opaque (so nothing shows through it); as leaves fall it shrinks and loses clumps one by one.
    const k = 0.55 + 0.45 * leaves;
    const back: [number, number, number, number, number][] = [
      // x, y, w, h, kept while leaves > this
      [0, -TRUNK_H - 6, 34, 44, 0.3],
      [-11, -TRUNK_H + 6, 24, 30, 0.55],
      [11, -TRUNK_H + 4, 24, 32, 0.15],
      [2, -TRUNK_H - 24, 22, 26, 0.05],
    ];
    g.fillStyle(look.birchLeaf);
    for (const [x, y, w, h, keep] of back) if (leaves > keep) g.fillEllipse(x, y, w * k, h * k);
    // trunk with its dark marks, and the branches (seen through thin foliage, clearly when bare)
    g.fillStyle(PALETTE.birchBark).fillRect(-2.5, -TRUNK_H - 12, 5, TRUNK_H + 12);
    // branches show faintly through full foliage and clearly when bare
    const branchAlpha = 1 - 0.7 * leaves;
    for (const [x1, y1, x2, y2, w] of BRANCHES) g.lineStyle(w, PALETTE.birchBark, branchAlpha).lineBetween(x1, y1, x2, y2);
    g.fillStyle(PALETTE.birchMark);
    for (const m of this.marks) g.fillRect(m.left ? -2.5 : -0.5, m.y, m.w, 1.6);
    g.fillStyle(PALETTE.birchMark, branchAlpha);
    for (const [x1, y1, x2, y2] of BRANCHES) g.fillCircle(x1 + (x2 - x1) * 0.5, y1 + (y2 - y1) * 0.5, 0.7);
    // snow on the branches
    if (look.snow > 0) {
      g.fillStyle(0xffffff, look.snow);
      for (const [x1, y1, x2, y2] of BRANCHES) g.fillEllipse(x1 + (x2 - x1) * 0.6, y1 + (y2 - y1) * 0.6 - 1, 5, 2);
      g.fillEllipse(0, -TRUNK_H - 12, 6, 2.5);
    }
    // lighter leaves in front
    const front: [number, number, number, number, number][] = [
      [-6, -TRUNK_H - 2, 14, 16, 0.4],
      [8, -TRUNK_H - 18, 10, 12, 0.1],
      [-2, -TRUNK_H + 10, 9, 8, 0.65],
    ];
    g.fillStyle(look.birchLeafLight);
    for (const [x, y, w, h, keep] of front) if (leaves > keep) g.fillEllipse(x, y, w * k, h * k);
  }
}

/** A birch drawn once in a fixed look (the menu uses this). */
export function drawBirch(scene: Phaser.Scene, x: number, y: number, scale: number, seed: number, look: SeasonLook): Birch {
  const b = new Birch(scene, x, y, scale, seed);
  b.draw(look);
  return b;
}
