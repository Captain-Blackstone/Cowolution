import Phaser from 'phaser';
import { L } from '../lang';
import { onTap } from '../tap';
import { PALETTE } from '../palette';

const SERIF = 'Georgia, "Times New Roman", serif';
/** Above the DNA lab (depth = its bottom edge, about 515) and the analyst; animals never stand here. */
const OFFICE_CLICK_DEPTH = 600;
const SNOW = 0xf6f9fb;
const SNOW_SHADE = 0xd3dee6;
/** The window's little bar chart keeps the four base colors (A, C, G, T). */
const BARS: readonly [number, number][] = [
  [0x2e9e4f, 0.45],
  [0x2f6fd0, 0.8],
  [0xd58a00, 0.6],
  [0xd0392b, 0.3],
];

/**
 * The analyst's office: a plank lean-to built onto the right side of the DNA lab, with a shed roof, an
 * "Analyst" name board, a window with a bar chart and a door. Until a data analyst is hired the door is
 * boarded up with a "WANTED" notice. Clicking it opens the office window (or, while boarded up, the offer
 * to hire one).
 */
export class Office extends Phaser.GameObjects.Container {
  /** The office on the field (dropped animals here don't go to the DNA lab). */
  readonly area: Phaser.Geom.Rectangle;
  private readonly walls: Phaser.GameObjects.Graphics;
  private readonly door: Phaser.GameObjects.Graphics;
  private readonly notice: Phaser.GameObjects.Text;
  private readonly snow: Phaser.GameObjects.Graphics;
  private shownSnow = -1;
  private open: boolean | null = null;
  private readonly wallW: number;
  private readonly wallH: number;

  /**
   * `onOpenChange`: the painted lab draws the lean-to itself (open or boarded up); this office then draws nothing
   * and only tells it when the door opens or closes.
   */
  constructor(
    scene: Phaser.Scene,
    rect: { x: number; y: number; width: number; height: number },
    onClick: () => void,
    private readonly onOpenChange?: (open: boolean) => void,
  ) {
    super(scene, rect.x, rect.y);
    this.wallW = rect.width;
    this.wallH = rect.height;
    // the roof sticks out above the walls
    this.area = new Phaser.Geom.Rectangle(rect.x - rect.width / 2 - 6, rect.y - rect.height / 2 - 12, rect.width + 12, rect.height + 14);
    this.walls = scene.add.graphics();
    this.door = scene.add.graphics();
    this.snow = scene.add.graphics();
    this.drawWalls();
    const name = scene.add
      .text(0, -this.wallH / 2 + 14, L('Analyst', 'Аналитик'), { fontFamily: SERIF, fontSize: '9px', color: '#f4f0c8', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setResolution(3);
    // The notice pinned over the boarded-up door.
    this.notice = scene.add
      .text(0, this.wallH / 2 - 20, L('WANTED', 'ТРЕБУЕТСЯ'), { fontFamily: 'Arial, sans-serif', fontSize: '4.2px', color: '#b8422e', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setResolution(6);
    this.add([this.walls, name, this.door, this.notice, this.snow]);
    if (onOpenChange) for (const o of [this.walls, name, this.door, this.notice, this.snow]) o.setVisible(false);
    // Drawn behind the DNA lab's front (the lean-to leans against it).
    this.setDepth(rect.y + rect.height / 2 + 2);
    scene.add.existing(this);
    // The DNA lab's clickable box reaches into the lean-to (and is drawn in front of it): clicks anywhere on the
    // office — its "Analyst" board too — go to an invisible box above both.
    const hit = scene.add
      .zone(this.area.centerX, this.area.centerY, this.area.width, this.area.height)
      .setDepth(OFFICE_CLICK_DEPTH)
      .setInteractive({ useHandCursor: true });
    onTap(hit, onClick);
    this.once(Phaser.GameObjects.Events.DESTROY, () => hit.destroy());
    this.setOpen(false);
  }

  /** Walls, roof, name board and window (they never change). */
  private drawWalls(): void {
    const g = this.walls;
    const L = -this.wallW / 2;
    const R = this.wallW / 2;
    const top = -this.wallH / 2;
    const bottom = this.wallH / 2;
    g.fillStyle(0x000000, 0.18).fillEllipse(4, bottom + 2, this.wallW + 12, 10);
    // vertical boards, so it reads as an add-on to the log house
    g.fillStyle(PALETTE.wood).fillRect(L, top, this.wallW, this.wallH);
    g.lineStyle(1, PALETTE.woodLine);
    for (let x = L + 7; x < R; x += 7) g.lineBetween(x, top + 2, x, bottom);
    g.lineStyle(1.5, PALETTE.trim).strokeRect(L, top, this.wallW, this.wallH);
    // shed roof: from under the lab's eave, sloping down to the right
    const [r0, r1] = this.roofLine();
    g.fillStyle(PALETTE.roofPlanks).fillPoints(
      [r0, r1, new Phaser.Geom.Point(r1.x, r1.y + 5), new Phaser.Geom.Point(r0.x, r0.y + 5)],
      true,
    );
    g.lineStyle(3, PALETTE.roofTrim).lineBetween(r0.x, r0.y, r1.x, r1.y);
    // name board
    g.fillStyle(PALETTE.sign).fillRoundedRect(L + 4, top + 8, this.wallW - 8, 12, 2);
    // window with a little bar chart
    const win = { x: L + 10, y: top + 25, w: this.wallW - 20, h: 18 };
    g.fillStyle(PALETTE.paper).fillRect(win.x, win.y, win.w, win.h);
    BARS.forEach(([color, f], i) => {
      const bw = 5;
      const x = win.x + 4 + i * (bw + 2);
      g.fillStyle(color).fillRect(x, win.y + win.h - 2 - (win.h - 5) * f, bw, (win.h - 5) * f);
    });
    g.lineStyle(2, PALETTE.trim).strokeRect(win.x, win.y, win.w, win.h);
  }

  /** The roof's top edge, left (under the lab's eave) to right. */
  private roofLine(): [Phaser.Geom.Point, Phaser.Geom.Point] {
    const top = -this.wallH / 2;
    return [new Phaser.Geom.Point(-this.wallW / 2 - 6, top - 10), new Phaser.Geom.Point(this.wallW / 2 + 6, top + 2)];
  }

  /** Open (an analyst works here) or boarded up with a "WANTED" notice. */
  setOpen(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    if (this.onOpenChange) {
      this.onOpenChange(open);
      return;
    }
    const g = this.door.clear();
    const d = { x: -10, y: this.wallH / 2 - 36, w: 20, h: 36 };
    g.fillStyle(PALETTE.shutterWood).fillRect(d.x, d.y, d.w, d.h);
    g.lineStyle(1, PALETTE.shutterGrain);
    for (let k = 1; k < 3; k++) g.lineBetween(d.x + (d.w * k) / 3, d.y + 1, d.x + (d.w * k) / 3, d.y + d.h - 1);
    g.lineStyle(1.5, PALETTE.trim).strokeRect(d.x, d.y, d.w, d.h);
    g.fillStyle(PALETTE.hayBright).fillCircle(d.x + d.w - 4, d.y + d.h / 2, 1.6);
    this.notice.setVisible(!open);
    if (open) return;
    // boarded up: two crossed planks, and the notice pinned over them
    g.lineStyle(4, PALETTE.roofTrim)
      .lineBetween(d.x - 3, d.y + 6, d.x + d.w + 3, d.y + d.h - 8)
      .lineBetween(d.x + d.w + 3, d.y + 6, d.x - 3, d.y + d.h - 8);
    const n = { x: this.notice.x - 10, y: this.notice.y - 4, w: 20, h: 8 };
    g.fillStyle(PALETTE.paper).fillRect(n.x, n.y, n.w, n.h);
    g.lineStyle(0.8, PALETTE.trim).strokeRect(n.x, n.y, n.w, n.h);
    g.fillStyle(PALETTE.trim).fillCircle(n.x + n.w / 2, n.y + 0.8, 0.8);
  }

  /** Snow on the roof, the name board and the window: 0 = none, 1 = deep winter (follows the season). */
  setSnow(amount: number): void {
    if (this.onOpenChange) return; // the painted lab has the lean-to's snow
    const a = Math.round(amount * 50) / 50;
    if (a === this.shownSnow) return;
    this.shownSnow = a;
    const g = this.snow.clear();
    if (a <= 0.02) return;
    const t = 2 + 5 * a;
    const [r0, r1] = this.roofLine();
    g.fillStyle(SNOW).fillPoints(
      [
        new Phaser.Geom.Point(r0.x, r0.y - t + 1),
        new Phaser.Geom.Point(r1.x, r1.y - t + 1),
        new Phaser.Geom.Point(r1.x, r1.y + 1),
        new Phaser.Geom.Point(r0.x, r0.y + 1),
      ],
      true,
    );
    g.lineStyle(1, SNOW_SHADE).lineBetween(r0.x, r0.y + 1, r1.x, r1.y + 1);
    const top = -this.wallH / 2;
    const ledge = (x: number, y: number, w: number) => g.fillStyle(SNOW).fillRoundedRect(x, y - 2.5 * a, w, 2.5 * a + 1.5, 1.5);
    ledge(-this.wallW / 2 + 4, top + 8, this.wallW - 8);
    ledge(-this.wallW / 2 + 9, top + 25, this.wallW - 18);
  }
}
