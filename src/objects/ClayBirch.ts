import Phaser from 'phaser';
import type { SeasonWeights } from '../art';

/** Where a birch picture's trunk foot is, as a share of its width and height (see make_birches.py: 12 px above the bottom). */
const FOOT = { big: 1 - 12 / 1030, small: 1 - 12 / 380 };
/** Every clay birch this much bigger than its spot's scale (the user asked for a bit larger trees). */
const SIZE = 1.2;

/** The keys of one kind of picture that exist: 'birch-au2-0', 'birch-au2-1', … */
function variants(scene: Phaser.Scene, prefix: string): string[] {
  const out: string[] = [];
  for (let i = 0; scene.textures.exists(`${prefix}-${i}`); i++) out.push(`${prefix}-${i}`);
  return out;
}

/** True when the clay birch pictures are loaded. */
export function hasClayBirches(scene: Phaser.Scene): boolean {
  return scene.textures.exists('birch-au3-0') && scene.textures.exists('birch-bare-0');
}

/**
 * A clay birch through the year, from the user's pictures: the big green tree in spring (light) and summer, a small
 * autumn tree with three leaf balls, then two, then one as autumn turns to winter, and the bare tree in winter (a snowy
 * one is used if its picture exists). Each birch picks its own autumn trees, so they don't all lose the same leaves.
 * Pictures never fade into a different-shaped tree (that showed as a ghost): they swap, one step at a time.
 */
export class ClayBirch {
  private readonly spring: Phaser.GameObjects.Image;
  private readonly summer: Phaser.GameObjects.Image;
  /** Three leaf balls, two, one. */
  private readonly autumn: Phaser.GameObjects.Image[];
  private readonly bare: Phaser.GameObjects.Image;
  private readonly snow: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, scale: number, depth: number) {
    const pick = (keys: string[]) => keys[Math.floor(Math.random() * keys.length)];
    scale *= SIZE;
    const big = (key: string) => scene.add.image(x, y, key).setOrigin(0.5, FOOT.big).setScale(scale).setDepth(depth).setVisible(false);
    const small = (key: string) => scene.add.image(x, y, key).setOrigin(0.5, FOOT.small).setScale(scale).setDepth(depth).setVisible(false);
    this.spring = big('birch-spring');
    this.summer = big('birch-summer').setDepth(depth + 0.001);
    this.autumn = [3, 2, 1].map((n) => small(pick(variants(scene, `birch-au${n}`)) ?? 'birch-bare-0'));
    const b = Math.floor(Math.random() * variants(scene, 'birch-bare').length);
    this.bare = small(`birch-bare-${b}`);
    this.snow = small(scene.textures.exists(`birch-snow-${b}`) ? `birch-snow-${b}` : `birch-bare-${b}`).setDepth(depth + 0.001);
  }

  set(w: SeasonWeights): void {
    for (const img of [this.spring, this.summer, ...this.autumn, this.bare, this.snow]) img.setVisible(false).setAlpha(1);
    const bareTree = (snow: number) => {
      this.bare.setVisible(true);
      this.snow.setVisible(snow > 0.001).setAlpha(Math.min(1, snow));
    };
    if (w.autumn > 0.001 && w.winter > 0.001) {
      // autumn → winter: the leaf balls drop one by one, then the snow settles on the bare tree
      const left = Math.round(w.autumn * 4); // 4, 3: all three balls; 2: two; 1: one; 0: bare
      if (left >= 3) this.autumn[0].setVisible(true);
      else if (left > 0) this.autumn[3 - left].setVisible(true);
      else bareTree(w.winter);
      return;
    }
    if (w.winter > 0.001 && w.spring > 0.001) {
      // winter → spring: the snow melts off the bare tree, then it is green again
      if (w.spring < 0.5) bareTree(Math.max(0, (w.winter - 0.5) * 2));
      else this.spring.setVisible(true);
      return;
    }
    if (w.winter > 0.001) return bareTree(1);
    if (w.autumn > 0.001) {
      // summer → autumn: the green tree turns into the autumn one halfway
      if (w.summer > w.autumn) this.summer.setVisible(true);
      else this.autumn[0].setVisible(true);
      return;
    }
    // spring → summer: the same tree, its crown darkening (a plain cross-fade: same shape, no ghost)
    this.spring.setVisible(w.spring > 0.001);
    this.summer.setVisible(w.summer > 0.001).setAlpha(w.spring > 0.001 ? w.summer : 1);
  }
}
