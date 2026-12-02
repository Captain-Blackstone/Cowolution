import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';

const W = 480;
const H = 74;
/** The widest a line of text may be: the paper (440) less a margin on each side. */
const TEXT_W = 410;
const SERIF = 'Georgia, "Times New Roman", serif';
const BRICK = '#a64232';
const INK = '#3a2a22';

/**
 * The landlord's notice at the bottom of the field: a sheet of paper nailed to a wooden board. When the rent is
 * overdue it says so in brick red and swings gently on its nails (instead of flashing); in the week before the 1st,
 * when the rent can't be paid yet, it is a calmer brown notice that hangs still. A click opens the farm news.
 */
export class RentNotice {
  private readonly box: Phaser.GameObjects.Container;
  private readonly title: Phaser.GameObjects.Text;
  private readonly line: Phaser.GameObjects.Text;
  private readonly small: Phaser.GameObjects.Text;
  private swing: Phaser.Tweens.Tween | null = null;
  private shown = '';

  constructor(
    private readonly scene: Phaser.Scene,
    onClick: () => void,
  ) {
    // the container hangs from its top centre (the nails), so it swings from there
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (scene.textures.exists('board-notice')) {
      parts.push(scene.add.image(0, 0, 'board-notice').setOrigin(0.5, 0));
      parts.push(scene.add.image(0, 6, 'notice-paper').setOrigin(0.5, 0));
    } else {
      parts.push(scene.add.rectangle(0, 0, W, H, 0x70402a).setOrigin(0.5, 0));
      parts.push(scene.add.rectangle(0, 6, W - 40, H - 12, 0xf7f1e2).setOrigin(0.5, 0));
    }
    const nails = scene.add.graphics();
    for (const x of [-W / 2 + 38, W / 2 - 38]) nails.fillStyle(0x3c2c22).fillCircle(x, 13, 3.2).fillStyle(0xa08a72).fillCircle(x - 0.8, 12.2, 1);
    parts.push(nails);
    this.title = scene.add.text(0, 22, '', { fontFamily: SERIF, fontSize: '19px', color: BRICK, fontStyle: 'bold' }).setOrigin(0.5);
    this.line = scene.add.text(0, 43, '', { fontFamily: SERIF, fontSize: '13px', color: INK }).setOrigin(0.5);
    this.small = scene.add.text(0, 59, '', { fontFamily: SERIF, fontSize: '10.5px', color: '#7a6450' }).setOrigin(0.5);
    parts.push(this.title, this.line, this.small);
    this.box = scene.add
      .container(GAME_WIDTH / 2, GAME_HEIGHT - 10 - H, parts)
      .setDepth(HUD_DEPTH + 5)
      .setSize(W, H)
      .setVisible(false);
    // The click area covers the board, which spans x −W/2…W/2 and y 0…H around the container's position (the nails).
    // Phaser measures a sized container's hit area from (−W/2, −H/2), i.e. it adds its display origin (W/2, H/2) to
    // the local point — so the board is the rectangle (0, H/2, W, H) here. Before, the area sat half a board too far
    // left and up, over the grass, and clicks on milk lying just above the notice opened the newspaper.
    this.box.setInteractive(new Phaser.Geom.Rectangle(0, H / 2, W, H), Phaser.Geom.Rectangle.Contains);
    this.box.input!.cursor = 'pointer';
    this.box.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
  }

  /** The overdue notice (brick red, swinging) or the due-soon one (brown, still). */
  show(overdue: boolean, title: string, line: string, small: string): void {
    const key = [overdue, title, line, small].join('|');
    if (key !== this.shown) {
      this.shown = key;
      this.title.setText(title).setColor(overdue ? BRICK : '#7a4a2c');
      this.line.setText(line);
      this.small.setText(small);
      // a line too long for the paper is shrunk to fit it, never left running over its edges
      for (const t of [this.title, this.line, this.small]) t.setScale(Math.min(1, TEXT_W / Math.max(1, t.width)));
    }
    this.box.setVisible(true);
    if (overdue && !this.swing) {
      this.box.setAngle(-1.2);
      this.swing = this.scene.tweens.add({ targets: this.box, angle: 1.2, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    } else if (!overdue && this.swing) {
      this.stopSwing();
    }
  }

  hide(): void {
    if (!this.box.visible) return;
    this.box.setVisible(false);
    this.stopSwing();
    this.shown = '';
  }

  private stopSwing(): void {
    this.swing?.remove();
    this.swing = null;
    this.box.setAngle(0);
  }
}
