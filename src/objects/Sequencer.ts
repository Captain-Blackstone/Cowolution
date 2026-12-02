// `tr` (the game's L): paintedLab has its own local `L` (the lab picture's layout)
import { L as tr, RU, count } from '../lang';
import { clayText } from '../ui/clayText';
import { currentDesign, hasArt } from '../art';
import Phaser from 'phaser';
import { onTap } from '../tap';
import { LAB_PICTURE, LAB_PICTURE_PAINTED, SEQUENCER_STYLE, SEQUENCING_MS, SEQUENCING_PRICE } from '../config';
import { sequencerForeign, sequencerRussian, type SequencerLook } from './sequencerLooks';
import { BakedGraphics } from './bakedGraphics';
import { NUM_LOCI, type Genotype } from '../genetics/genome';
import type { CoatColor } from '../genetics/traits';
import type { Sex } from './Animal';


/** One DNA sample waiting for, or going through, the machine. */
export interface Sample {
  readonly animalId: number;
  /** Who it is, as shown while sequencing. */
  readonly label: string;
  readonly sex: Sex;
  /** What the animal looks like (for sorting the results). */
  readonly coat: CoatColor;
  readonly size: number;
  readonly genotype: Genotype;
  /** Loci to read (0-based). */
  readonly loci: readonly number[];
}

/** Cost of reading `n` positions: the whole-genome price shared out per locus. */
export function sequencingCost(n: number): number {
  return Math.round((SEQUENCING_PRICE * n) / NUM_LOCI);
}

/** Time to read `n` positions (ms of game time). */
export function sequencingTime(n: number): number {
  return (SEQUENCING_MS * n) / NUM_LOCI;
}

/**
 * The DNA sequencing machine standing on the field. It processes one sample at
 * a time (taking longer the more positions it reads) and queues the rest. Clicking it opens the
 * sequencing records.
 */
export class Sequencer extends Phaser.GameObjects.Container {
  /** Drop target for dragged animals. */
  readonly area: Phaser.Geom.Rectangle;
  private readonly queue: Sample[] = [];
  private progressMs = 0;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly screenGlow: Phaser.GameObjects.Rectangle;
  /** The slot the progress bar fills, and its color (from the look). */
  private readonly slot: { x: number; y: number; w: number; h: number };
  private readonly barColor: number;
  /** Snow and icicles in winter (see setSnow). */
  /** Snow and icicles on the building: a baked picture, repainted only when the amount of snow changes. */
  private readonly snowPicture: BakedGraphics;
  private readonly snowLayer: Phaser.GameObjects.Image;
  private readonly drawSnow: (g: Phaser.GameObjects.Graphics, amount: number) => void;
  private shownSnow = -1;
  private readonly signSnowLayer: Phaser.GameObjects.Graphics;
  private readonly drawSignSnow?: (g: Phaser.GameObjects.Graphics, amount: number) => void;
  /** Status notice that is hidden while idle (the izba), if the look has one. */
  private readonly notice?: Phaser.GameObjects.Graphics;
  /** The painted lab (open or boarded up, each with and without snow), when the art is loaded. */
  private painted: SequencerLook['painted'] | null = null;
  private officeOpen = false;
  /** Clay lab: the window's name panel (see paintedLab). */
  private screen: SequencerLook['screen'] | null = null;
  private snowAmount = 0;

  constructor(
    scene: Phaser.Scene,
    rect: { x: number; y: number; width: number; height: number },
    private readonly onDone: (sample: Sample) => void,
    onClick: () => void,
  ) {
    super(scene, rect.x, rect.y);
    const { width: w, height: h } = rect;
    this.area = new Phaser.Geom.Rectangle(rect.x - w / 2, rect.y - h / 2, w, h);

    // The painted lab when the art is loaded, else drawn in the style chosen in config (SEQUENCER_STYLE).
    const draw = scene.textures.exists('backdrop-spring')
      ? backdropLab
      : hasArt('lab-open') // (in Russian only the lab-…-ru pictures are loaded: see art.ts)
        ? paintedLab
        : SEQUENCER_STYLE === 'foreign'
          ? sequencerForeign
          : sequencerRussian;
    const look = draw(scene, w, h, sequencingCost(1), rect);
    this.painted = look.painted ?? null;
    this.screen = look.screen ?? null;
    this.screenGlow = look.glow;
    this.status = look.status;
    this.slot = look.slot;
    this.barColor = look.barColor;
    this.bar = scene.add.graphics();
    // the snow covers the roof, the ledges and icicles hanging below the window: the building's area, a bit taller
    this.snowPicture = new BakedGraphics(scene, 0, 0, { x: -95, y: -h / 2 - 8, w: 190, h: h + 16 });
    this.snowLayer = this.snowPicture.image;
    this.drawSnow = look.drawSnow;
    this.notice = look.notice;
    this.signSnowLayer = scene.add.graphics();
    this.drawSignSnow = look.drawSignSnow;
    // The building may be drawn smaller (still standing on the ground); the sign keeps its size.
    const k = look.painted ? 1 : look.houseScale;
    const dy = (1 - k) * (h / 2 - 5);
    for (const o of [...look.parts, this.snowLayer, this.status, this.bar] as (Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform)[]) {
      o.setScale(o.scaleX * k, o.scaleY * k);
      o.setPosition(o.x * k, o.y * k + dy);
    }
    this.add([...look.parts, this.snowLayer, ...(look.signParts ?? []), this.signSnowLayer, this.status, this.bar]);
    this.setSize(w, h);
    this.setDepth(rect.y + h / 2);
    scene.add.existing(this);

    this.setInteractive({ useHandCursor: true });
    onTap(this, onClick);
    this.redraw();
  }

  /** Snow on the building: 0 = none, 1 = deep winter (follows the season). */
  /** The painted lab: boarded up or open, as the analyst's office is. */
  setOfficeOpen(open: boolean): void {
    this.officeOpen = open;
    this.showPainted();
  }

  private showPainted(): void {
    const p = this.painted;
    if (!p) return;
    if (p.backdrop) {
      p.boarded.setVisible(!this.officeOpen);
      p.boardedSnow.setVisible(!this.officeOpen);
      return;
    }
    const s = this.snowAmount;
    p.open.setVisible(this.officeOpen);
    p.openSnow.setVisible(this.officeOpen && s > 0.001).setAlpha(s);
    p.boarded.setVisible(!this.officeOpen);
    p.boardedSnow.setVisible(!this.officeOpen && s > 0.001).setAlpha(s);
    p.signSnow.setVisible(s > 0.001).setAlpha(s);
  }

  setSnow(amount: number): void {
    if (this.painted) {
      this.snowAmount = amount;
      this.showPainted();
      return;
    }
    const a = Math.round(amount * 50) / 50;
    if (a === this.shownSnow) return;
    this.shownSnow = a;
    this.snowPicture.paint((g) => this.drawSnow(g, a));
    this.signSnowLayer.clear();
    this.drawSignSnow?.(this.signSnowLayer, a);
  }

  /** The queue and how far the first sample is (for saving). */
  get saved(): { queue: Sample[]; progressMs: number } {
    return { queue: [...this.queue], progressMs: this.progressMs };
  }

  restore(queue: readonly Sample[], progressMs: number): void {
    this.queue.splice(0, this.queue.length, ...queue);
    this.progressMs = progressMs;
    this.redraw();
  }

  /** Samples waiting or being processed. */
  get pending(): number {
    return this.queue.length;
  }

  /** Is this animal's sample waiting or being processed? */
  has(animalId: number): boolean {
    return this.queue.some((s) => s.animalId === animalId);
  }

  enqueue(sample: Sample): void {
    this.queue.push(sample);
    this.redraw();
  }

  /** `dt` is game time (already scaled by game speed). */
  tick(dt: number): void {
    if (this.queue.length === 0) return;
    this.progressMs += dt;
    if (this.progressMs >= sequencingTime(this.queue[0].loci.length)) {
      const done = this.queue.shift()!;
      this.progressMs = 0;
      this.onDone(done);
      this.screenGlow.setFillStyle(0xf4f2ed, 0.6);
      this.scene.tweens.add({ targets: this.screenGlow, fillAlpha: 0, duration: 600 });
    }
    this.redraw();
  }

  /** The clay progress bar: a groove pressed into the dark log under the window, filled with a roll of golden clay. */
  private drawClayBar(p: number): void {
    const { x, y, w, h } = this.slot;
    const r = h / 2;
    const g = this.bar;
    g.fillStyle(0xd8a58a, 0.35).fillRoundedRect(x, y + 0.8, w, h, r); // the groove's lit lower lip, on the dark log
    g.fillStyle(0x3a2018).fillRoundedRect(x, y, w, h, r); // the groove pressed into the log
    g.fillStyle(0x1e100c, 0.55).fillRoundedRect(x + 0.6, y, w - 1.2, h * 0.45, { tl: r, tr: r, bl: 0, br: 0 }); // its shaded upper side
    if (p <= 0) return;
    const fw = Math.max(h, (w - 1.6) * p);
    const fx = x + 0.8;
    const fy = y + 0.8;
    const fh = h - 1.6;
    const fr = fh / 2;
    g.fillStyle(0x9e6a24).fillRoundedRect(fx, fy + 0.5, fw, fh, fr); // its shadow side
    g.fillStyle(0xd9a03c).fillRoundedRect(fx, fy, fw, fh - 0.6, fr); // the golden clay
    g.fillStyle(0xf3cf74, 0.9).fillRoundedRect(fx + fr * 0.6, fy + fh * 0.18, Math.max(0, fw - fr * 1.2), fh * 0.28, fh * 0.14); // highlight
  }

  private redraw(): void {
    const head = this.queue[0];
    this.bar.clear();
    if (this.screen) {
      this.screen.panel.setVisible(!!head);
      const t = this.screen.text.setScale(1).setVisible(!!head).setText(head ? tr(`Sequencing\n${head.label}`, `Секвенируем\n${head.label}`) : '');
      // a long word or name shrinks to stay inside the window
      const room = this.screen.panel.displayWidth - 6;
      if (t.width > room) t.setScale(room / t.width);
    }
    if (!head) {
      if (this.notice) {
        // nothing to report: no notice on the wall
        this.notice.setVisible(false);
        this.status.setText('');
      } else {
        this.status.setText(tr('Idle — drag an animal here', 'Свободно — перетащите сюда животное'));
      }
      return;
    }
    const p = Math.min(1, this.progressMs / sequencingTime(head.loci.length));
    if (this.screen) {
      // clay: no note under the window; the bar runs along the log under it, rolled out of clay
      this.notice?.setVisible(false);
      this.status.setText('');
      this.drawClayBar(p);
      return;
    }
    this.notice?.setVisible(true);
    const waiting = this.queue.length - 1;
    const what = head.loci.length === NUM_LOCI ? '' : tr(` (${head.loci.length} pos.)`, ` (${head.loci.length} поз.)`);
    this.status.setText(
      tr(`Sequencing ${head.label}${what}… ${Math.floor(p * 100)}%`, `Секвенирование: ${head.label}${what}… ${Math.floor(p * 100)}%`) +
        (waiting > 0 ? tr(`\n${waiting} more waiting`, `\nВ очереди: ${waiting}`) : ''),
    );
    this.bar.fillStyle(this.barColor).fillRoundedRect(this.slot.x, this.slot.y, this.slot.w * p, this.slot.h, 2);
  }
}

/**
 * The painted DNA lab: one picture of the log house and the analyst's lean-to (open or boarded up), the same with
 * snow cross-faded over it in winter, and the price sign on its post in front of the lower-left corner.
 */
function paintedLab(
  scene: Phaser.Scene,
  _w: number,
  _h: number,
  perPosition: number,
  rect: { x: number; y: number },
): SequencerLook {
  // each design's picture: its size in its own pixels, where it goes, its window and progress slot (in its pixels),
  // and its price sign (the clay sign has its post in the picture and is bigger; the painted one gets a drawn post)
  const clay = currentDesign() === 'clay';
  const L = clay
    ? { w: 1160, h: 853, place: LAB_PICTURE, win: [236, 435, 591, 638], slot: [248, 695, 580, 715], screen: [250, 446, 580, 628], bar: [252, 705, 588, 723] }
    : // the painted lab drawn like the clay one (make_lab_painted.py): the same window panel and dark log under it
      { w: 1403, h: 969, place: LAB_PICTURE_PAINTED, win: [314, 521, 697, 708], slot: [313, 800, 700, 819], screen: [314, 521, 697, 708], bar: [313, 800, 700, 819] };
  const k = L.place.width / L.w;
  const ox = L.place.x - rect.x;
  const oy = L.place.y - rect.y;
  const at = (px: number, py: number) => ({ x: ox + px * k, y: oy + py * k });
  // in Russian, the clay lab's plaques read «ДНК-лаборатория» and «Аналитик» (make_lab_ru.py)
  const img = (name: string, key = RU && scene.textures.exists(`${name}-ru`) ? `${name}-ru` : name) => scene.add.image(ox, oy, key).setOrigin(0).setDisplaySize(L.place.width, L.place.width * (L.h / L.w));
  const open = img('lab-open-nosnow');
  const openSnow = img('lab-open').setAlpha(0);
  const boarded = img('lab-boarded-nosnow');
  const boardedSnow = img('lab-boarded').setAlpha(0);
  // the window (flashes when a result is ready) and the sample slot the progress bar fills
  const w0 = at(L.win[0], L.win[1]);
  const w1 = at(L.win[2], L.win[3]);
  const glow = scene.add.rectangle((w0.x + w1.x) / 2, (w0.y + w1.y) / 2, w1.x - w0.x, w1.y - w0.y, 0xffffff, 0);
  const s0 = at(L.slot[0], L.slot[1]);
  const s1 = at(L.slot[2], L.slot[3]);
  const slot = { x: s0.x, y: s0.y, w: s1.x - s0.x, h: s1.y - s0.y }; // (clay: moved into the window below)
  // the status notice under it: shown only while sequencing
  const note = { x: s0.x - 14, y: s1.y + 3, w: s1.x - s0.x + 28, h: 17 };
  const notice = scene.add.graphics();
  notice.fillStyle(0xfaf6ed, 0.95).fillRoundedRect(note.x, note.y, note.w, note.h, 2);
  notice.lineStyle(1, 0x9a7a52).strokeRoundedRect(note.x, note.y, note.w, note.h, 2);
  const status = scene.add
    .text(note.x + note.w / 2, note.y + 1.5, '', { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: '#404238', align: 'center', wordWrap: { width: note.w - 4 } })
    .setOrigin(0.5, 0)
    .setResolution(4);
  // the price sign on its post, in front of the lower-left corner
  const S = clay
    ? { x: 685.5, y: 490, mid: 63, titleY: 19, title: 15, pricesY: 0, prices: 10, snowDx: 0 }
    : { x: LAB_PICTURE_PAINTED.x - 14, y: 508, mid: 57.5, titleY: 14, title: 12, pricesY: 34, prices: 8.5, snowDx: -1.5 };
  const board = { x: S.x - rect.x, y: S.y - rect.y };
  const post = clay ? null : scene.add.rectangle(board.x + 57.5, board.y + 40, 6, 48, 0x6e4428).setOrigin(0.5, 0).setStrokeStyle(1, 0x4a2c18);
  const signBoard = scene.add.image(board.x, board.y, 'board-seq').setOrigin(0);
  const signSnow = clay
    ? scene.add.image(board.x, board.y, 'board-seq-snow').setOrigin(0).setAlpha(0)
    : scene.add.image(board.x + S.snowDx, board.y + signBoard.height, 'board-seq-snow').setOrigin(0, 1).setAlpha(0);
  const mid = board.x + S.mid;
  const title = clayText(scene, mid, board.y + S.titleY, tr('Sequencing', 'Секвенирование'), S.title, { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: `${S.title}px`, color: '#f9dfbc', fontStyle: 'bold' })
    .setOrigin(0.5);
  // a longer (Russian) word is squeezed to fit the sign's plank
  if (title.width > S.mid * 1.8) title.setScale((S.mid * 1.8) / title.width);
  const priceStyle = { fontFamily: 'Arial, sans-serif', fontSize: `${S.prices}px`, color: '#f0dec4', align: 'center', lineSpacing: 1 };
  const lines = tr(
    [`Genome · ${SEQUENCING_PRICE} coins`, `1 position · ${perPosition} coins`],
    [`Геном · ${count(SEQUENCING_PRICE, 'coin', 'coins', 'монета', 'монеты', 'монет')}`, `1 позиция · ${count(perPosition, 'coin', 'coins', 'монета', 'монеты', 'монет')}`],
  );
  // clay: the title on the sign's top plank, both prices on the lower one; painted: as before
  const prices = clay
    ? scene.add.container(0, 0, [38.5, 49.5].map((dy, i) => clayText(scene, mid, board.y + dy, lines[i], S.prices - 1, priceStyle).setOrigin(0.5)))
    : clayText(scene, mid, board.y + S.pricesY, lines.join('\n'), S.prices - 1, priceStyle).setOrigin(0.5);
  // while something is being sequenced, the window shows its name on the cream panel instead of the DNA picture
  let screen: SequencerLook['screen'];
  if (scene.textures.exists('lab-window-blank')) {
    const p0 = at(L.screen[0], L.screen[1]);
    const p1 = at(L.screen[2], L.screen[3]);
    const panel = scene.add.image(p0.x, p0.y, 'lab-window-blank').setOrigin(0).setDisplaySize(p1.x - p0.x, p1.y - p0.y).setVisible(false);
    const text = scene.add
      .text((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, '', { fontFamily: "'Patrick Hand', 'Comic Sans MS', cursive", fontSize: '13px', color: '#5a3424', align: 'center', lineSpacing: -3, wordWrap: { width: p1.x - p0.x - 6 } })
      .setOrigin(0.5)
      .setResolution(4)
      .setVisible(false);
    screen = { panel, text };
    // the progress bar goes along the dark brown log under the window (see Sequencer.redraw's clay bar)
    const b0 = at(L.bar[0], L.bar[1]);
    const b1 = at(L.bar[2], L.bar[3]);
    slot.x = b0.x;
    slot.y = b0.y;
    slot.w = b1.x - b0.x;
    slot.h = b1.y - b0.y;
  }
  return {
    screen,
    parts: [open, boarded, openSnow, boardedSnow, ...(screen ? [screen.panel, screen.text] : []), notice, glow],
    glow,
    status,
    slot: screen ? slot : { x: slot.x + 1, y: slot.y + 1, w: slot.w - 2, h: slot.h - 2 },
    barColor: 0xe8b84a,
    drawSnow: () => {},
    notice,
    houseScale: 1,
    signParts: [...(post ? [post] : []), signBoard, signSnow, title, prices],
    painted: { open, openSnow, boarded, boardedSnow, signSnow },
  };
}

/**
 * The lab in the clay backdrop is part of the picture: only the live parts are drawn here — the progress bar on the
 * dark slot under the window, the status note, the window's flash, and the lean-to's door boarded up (no analyst yet).
 * Positions are in game px (the backdrop's lab), made relative to the container.
 */
function backdropLab(scene: Phaser.Scene, _w: number, _h: number, _perPosition: number, rect: { x: number; y: number }): SequencerLook {
  const at = (x: number, y: number) => ({ x: x - rect.x, y: y - rect.y });
  const w0 = at(761, 433);
  const w1 = at(829, 474);
  const glow = scene.add.rectangle((w0.x + w1.x) / 2, (w0.y + w1.y) / 2, w1.x - w0.x, w1.y - w0.y, 0xffffff, 0);
  const s0 = at(762, 483);
  const slot = { x: s0.x, y: s0.y, w: 66, h: 6 };
  const track = scene.add.graphics();
  const note = { x: s0.x - 6, y: s0.y + 8, w: 78, h: 15 };
  const notice = scene.add.graphics();
  notice.fillStyle(0x3a2a22, 0.85).fillRoundedRect(slot.x - 1, slot.y - 1, slot.w + 2, slot.h + 2, 3);
  notice.fillStyle(0xf6f0e2, 0.96).fillRoundedRect(note.x, note.y, note.w, note.h, 4);
  notice.lineStyle(1, 0x7a4a2c).strokeRoundedRect(note.x, note.y, note.w, note.h, 4);
  const status = scene.add
    .text(note.x + note.w / 2, note.y + 1.5, '', { fontFamily: 'Arial, sans-serif', fontSize: '6.5px', color: '#3a2a22', align: 'center', wordWrap: { width: note.w - 4 } })
    .setOrigin(0.5, 0)
    .setResolution(4);
  // the boarded-up door: two clay planks and a little notice (hidden once an analyst is hired)
  const door = at(922, 497);
  const boards = scene.add.graphics();
  for (const ang of [0.5, -0.5]) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const pts = [[-20, -3.5], [20, -3.5], [20, 3.5], [-20, 3.5]].map(([u, v]) => new Phaser.Geom.Point(door.x + c * u - s * v, door.y + s * u + c * v));
    boards.fillStyle(0x000000, 0.25).fillPoints(pts.map((p) => new Phaser.Geom.Point(p.x + 1, p.y + 1.5)), true);
    boards.fillStyle(0xc89a5c).fillPoints(pts, true);
    boards.lineStyle(1, 0x7a4a2c).strokePoints(pts, true);
  }
  boards.fillStyle(0xf6f0e2).fillRoundedRect(door.x - 9, door.y - 16, 18, 8, 1.5);
  const wanted = scene.add.text(door.x, door.y - 12, tr('WANTED', 'НУЖЕН'), { fontFamily: 'Arial, sans-serif', fontSize: '4px', color: '#a64232', fontStyle: 'bold' }).setOrigin(0.5).setResolution(6);
  const blank = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
  return {
    parts: [track, notice, glow],
    glow,
    status,
    slot,
    barColor: 0xdca23c,
    drawSnow: () => {},
    notice,
    houseScale: 1,
    signParts: [boards, wanted],
    painted: { open: blank, openSnow: blank, boarded: boards as unknown as Phaser.GameObjects.Image, boardedSnow: wanted as unknown as Phaser.GameObjects.Image, signSnow: blank, backdrop: true },
  };
}
