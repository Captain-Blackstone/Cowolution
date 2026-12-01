// `tr` (the game's L): this file has its own local `L` points
import { L as tr, count } from '../lang';
import Phaser from 'phaser';
import { SEQUENCING_PRICE } from '../config';
import { PALETTE } from '../palette';
import { BakedGraphics } from './bakedGraphics';

const FONT = 'Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
/** The helix rungs keep the four base colors (A, C, G, T) everywhere in the game. */
const RUNGS = [0x4d6e2c, 0x2f5583, 0xa0711b, 0x93392b];

/** How the sequencer looks: everything drawn, plus where the live parts go. */
export interface SequencerLook {
  /** Static drawing and texts, in the container's coordinates (centre of the machine = 0, 0). */
  readonly parts: Phaser.GameObjects.GameObject[];
  /** Flashes when a result is ready. */
  readonly glow: Phaser.GameObjects.Rectangle;
  /** The status line ("Idle — …", "Sequencing Zorka… 64%"). */
  readonly status: Phaser.GameObjects.Text;
  /** The slot the progress bar fills. */
  readonly slot: { x: number; y: number; w: number; h: number };
  readonly barColor: number;
  /** Draws snow (and icicles) on the building for a snow amount 0–1 (winter = 1). */
  readonly drawSnow: (g: Phaser.GameObjects.Graphics, amount: number) => void;
  /** The status notice, if it should only show while sequencing (hidden when idle). */
  readonly notice?: Phaser.GameObjects.Graphics;
  /** How big the building is drawn (it stays standing on the ground); `parts`, snow, status and bar are scaled, the sign is not. */
  readonly houseScale: number;
  /** A separate sign (drawn at full size, over the building), if the look has one, and its winter snow. */
  readonly signParts?: Phaser.GameObjects.GameObject[];
  readonly drawSignSnow?: (g: Phaser.GameObjects.Graphics, amount: number) => void;
  /** The painted lab's pictures (see Sequencer's paintedLab), when it is painted. */
  /** Clay lab: the window's blank panel and the words on it, shown instead of the DNA picture while sequencing. */
  readonly screen?: { panel: Phaser.GameObjects.Image; text: Phaser.GameObjects.Text };
  readonly painted?: {
    open: Phaser.GameObjects.Image;
    openSnow: Phaser.GameObjects.Image;
    boarded: Phaser.GameObjects.Image;
    boardedSnow: Phaser.GameObjects.Image;
    signSnow: Phaser.GameObjects.Image;
    /** The lab is part of the backdrop: `boarded` and `boardedSnow` are just the door's planks and notice. */
    backdrop?: boolean;
  };
}

/** An icicle hanging from (x, top): a narrow ice cone with a light streak. */
function icicle(g: Phaser.GameObjects.Graphics, x: number, top: number, width: number, len: number): void {
  if (len < 2) return;
  g.fillStyle(ICE).fillTriangle(x - width / 2, top, x + width / 2, top, x, top + len);
  g.lineStyle(0.8, 0xffffff, 0.9).lineBetween(x - width / 6, top + 1, x - width / 12, top + len * 0.6);
  g.lineStyle(0.6, 0xb9cfdc).lineBetween(x + width / 2, top, x, top + len);
}

const SNOW = 0xf6f9fb;
const SNOW_SHADE = 0xd3dee6;
const ICE = 0xe4f0f6;

export type SequencerStyle = 'foreign' | 'russian';

/**
 * The helix as first sketched: eight base-colored rungs whose lengths rise and
 * fall like a twisting ladder, with dark dots where they meet the strands.
 */
function helixRungs(g: Phaser.GameObjects.Graphics, win: { x: number; y: number; w: number; h: number }): void {
  const cy = win.y + win.h / 2;
  // kept well inside the frame
  const halves = [12, 9, 5, 10];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const x = win.x + 15 + i * ((win.w - 30) / (n - 1));
    const half = halves[i % 4];
    g.lineStyle(2.5, RUNGS[i % 4]).lineBetween(x, cy - half, x, cy + half);
    if (half > 7) g.fillStyle(PALETTE.ink).fillCircle(x, cy - half, 2).fillCircle(x, cy + half, 2);
  }
}

/** A heart centred at (cx, cy), `r` = half its width. */
function heart(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color: number): void {
  const lobe = r / 2;
  g.fillStyle(color);
  g.fillCircle(cx - lobe, cy - lobe * 0.4, lobe).fillCircle(cx + lobe, cy - lobe * 0.4, lobe);
  g.fillTriangle(cx - r, cy - lobe * 0.15, cx + r, cy - lobe * 0.15, cx, cy + r);
}

/** A plank shutter: three vertical boards, a frame and a cross bar. */
function woodenShutter(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  g.fillStyle(PALETTE.shutterWood).fillRect(x, y, w, h);
  g.lineStyle(1, PALETTE.shutterGrain);
  for (let k = 1; k < 3; k++) g.lineBetween(x + (w * k) / 3, y + 1, x + (w * k) / 3, y + h - 1);
  g.fillStyle(PALETTE.shutterGrain).fillRect(x, y + h / 2 - 1.5, w, 3);
  g.lineStyle(1.5, PALETTE.trim).strokeRect(x, y, w, h);
}

/** Draws the double helix inside a window. */
function helix(g: Phaser.GameObjects.Graphics, win: { x: number; y: number; w: number; h: number }, rungs: number, amp: number, dot: number): void {
  const cy = win.y + win.h / 2;
  for (let i = 0; i <= rungs; i++) {
    const x = win.x + 8 + i * ((win.w - 16) / rungs);
    const t = (i / rungs) * Math.PI * 3;
    const y1 = cy + Math.sin(t) * amp;
    const y2 = cy - Math.sin(t) * amp;
    g.lineStyle(2, RUNGS[i % 4]).lineBetween(x, y1, x, y2);
    g.fillStyle(PALETTE.ink).fillCircle(x, y1, dot).fillCircle(x, y2, dot);
  }
}

/**
 * sequencerForeign: a little wooden farm lab with a shingled roof, a hanging
 * sign, a helix window and a paper notice with the prices. Not used right now
 * (kept for later); see SEQUENCER_STYLE.
 */
export function sequencerForeign(scene: Phaser.Scene, w: number, h: number, perPosition: number): SequencerLook {
  const top = -h / 2;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.18).fillEllipse(0, h / 2 - 2, w + 4, 18);
  const wall = { x: -w / 2 + 12, y: top + 50, w: w - 24, h: h - 52 };
  g.fillStyle(PALETTE.wood).fillRect(wall.x, wall.y, wall.w, wall.h);
  g.lineStyle(1, PALETTE.woodLine);
  for (let y = wall.y + 12; y < wall.y + wall.h; y += 12) g.lineBetween(wall.x, y, wall.x + wall.w, y);
  g.lineStyle(3, PALETTE.trim).strokeRect(wall.x, wall.y, wall.w, wall.h);
  const roofTop = top + 26;
  const roofBottom = wall.y + 4;
  const roof = [
    new Phaser.Geom.Point(-w / 2 + 34, roofTop),
    new Phaser.Geom.Point(w / 2 - 34, roofTop),
    new Phaser.Geom.Point(w / 2, roofBottom),
    new Phaser.Geom.Point(-w / 2, roofBottom),
  ];
  g.fillStyle(PALETTE.roof).fillPoints(roof, true);
  g.lineStyle(1, PALETTE.roofLine);
  for (let i = 1; i < 3; i++) {
    const y = roofTop + ((roofBottom - roofTop) * i) / 3;
    const inset = 34 * (1 - i / 3);
    g.lineBetween(-w / 2 + inset, y, w / 2 - inset, y);
  }
  g.lineStyle(3, PALETTE.roofEdge).strokePoints([roof[3], roof[0], roof[1], roof[2]], false);
  g.lineStyle(2, PALETTE.trim).lineBetween(-40, top + 20, -40, roofTop).lineBetween(40, top + 20, 40, roofTop);
  g.fillStyle(PALETTE.sign).fillRoundedRect(-62, top, 124, 22, 4);
  g.lineStyle(2, PALETTE.trim).strokeRoundedRect(-62, top, 124, 22, 4);
  const win = { x: -w / 2 + 26, y: wall.y + 8, w: w - 52, h: 46 };
  g.fillStyle(PALETTE.paper).fillRect(win.x, win.y, win.w, win.h);
  helix(g, win, 14, 15, 2.5);
  g.lineStyle(4, PALETTE.trim).strokeRect(win.x, win.y, win.w, win.h);
  g.lineStyle(2, PALETTE.trim).lineBetween(win.x, win.y + win.h + 3, win.x + win.w, win.y + win.h + 3);
  const slot = { x: -w / 2 + 34, y: top + 112, w: 132, h: 10 };
  g.fillStyle(PALETTE.ink).fillRoundedRect(slot.x, slot.y, slot.w, slot.h, 3);
  const note = { x: -w / 2 + 22, y: top + 126, w: w - 44, h: 58 };
  g.fillStyle(PALETTE.paper).fillRect(note.x, note.y, note.w, note.h);
  g.lineStyle(1, PALETTE.paperLine).strokeRect(note.x, note.y, note.w, note.h);
  g.fillStyle(PALETTE.roof).fillCircle(note.x + 6, note.y + 5, 2.5).fillCircle(note.x + note.w - 6, note.y + 5, 2.5);

  const glow = scene.add.rectangle(win.x + win.w / 2, win.y + win.h / 2, win.w, win.h, 0xffffff, 0);
  const title = scene.add
    .text(0, top + 11, tr('DNA lab', 'ДНК-лаборатория'), { fontFamily: FONT, fontSize: '14px', color: '#f4f0c8', fontStyle: 'bold' })
    .setOrigin(0.5);
  const price = scene.add
    .text(0, note.y + 6, tr(`All ${SEQUENCING_PRICE} coins · ${perPosition} per position`, `Всё — ${count(SEQUENCING_PRICE, 'coin', 'coins', 'монета', 'монеты', 'монет')} · ${perPosition} за позицию`), { fontFamily: FONT, fontSize: '10px', color: '#685548' })
    .setOrigin(0.5, 0);
  const status = scene.add
    .text(0, note.y + 22, '', { fontFamily: FONT, fontSize: '11px', color: '#404238', align: 'center', wordWrap: { width: note.w - 8 } })
    .setOrigin(0.5, 0);
  const drawSnow = (sg: Phaser.GameObjects.Graphics, amount: number) => {
    if (amount <= 0.02) return;
    const t = 2 + 5 * amount;
    sg.fillStyle(SNOW).fillPoints(
      [roof[3], roof[0], roof[1], roof[2], new Phaser.Geom.Point(roof[2].x - 4, roof[2].y + t), new Phaser.Geom.Point(roof[1].x, roof[1].y + t), new Phaser.Geom.Point(roof[0].x, roof[0].y + t), new Phaser.Geom.Point(roof[3].x + 4, roof[3].y + t)],
      true,
    );
    sg.fillStyle(SNOW).fillRect(-62, top - 3 * amount, 124, 3 * amount + 1);
  };
  return { parts: [g, glow, title, price], glow, status, slot: { x: slot.x + 2, y: slot.y + 2, w: slot.w - 4, h: slot.h - 4 }, barColor: PALETTE.moss, drawSnow, houseScale: 1 };
}

/**
 * sequencerRussian: a simple log izba — plank roof with a wooden edge, log walls
 * with round log ends, the name board above a window with wooden shutters, a
 * status notice under it, and the prices on a wooden signpost at the lower-left
 * corner of the house (its board overlaps the building).
 */
export function sequencerRussian(scene: Phaser.Scene, _w: number, h: number, perPosition: number): SequencerLook {
  const top = -h / 2;
  const g = scene.add.graphics();
  // ground shadow
  g.fillStyle(0x000000, 0.18).fillEllipse(0, h / 2 - 3, 168, 14);

  // log walls: plain logs with round ends at the corners
  const wall = { x: -72, y: -26, w: 144, bottom: h / 2 - 5 };
  g.fillStyle(PALETTE.logs).fillRect(wall.x, wall.y, wall.w, wall.bottom - wall.y);
  g.lineStyle(1, PALETTE.logLine);
  for (let y = wall.y + 11; y < wall.bottom; y += 11) g.lineBetween(wall.x, y, wall.x + wall.w, y);
  g.fillStyle(PALETTE.logEnd);
  for (let y = wall.y + 5.5; y < wall.bottom - 3; y += 11) g.fillCircle(wall.x - 2, y, 5).fillCircle(wall.x + wall.w + 2, y, 5);

  // plank roof with a wooden edge board
  const apex = { x: 0, y: top + 4 };
  const eave = { y: -26, half: 84 };
  g.fillStyle(PALETTE.roofPlanks).fillTriangle(apex.x, apex.y, -eave.half, eave.y, eave.half, eave.y);
  g.lineStyle(5, PALETTE.roofTrim).strokePoints([new Phaser.Geom.Point(-eave.half, eave.y), new Phaser.Geom.Point(apex.x, apex.y), new Phaser.Geom.Point(eave.half, eave.y)], false);

  // small heart-shaped window in the gable: a wooden frame around warm glass
  heart(g, 0, (apex.y + eave.y) / 2 + 4, 12, PALETTE.roofTrim);
  heart(g, 0, (apex.y + eave.y) / 2 + 4, 8, PALETTE.atticGlass);

  // name board above the window
  g.fillStyle(PALETTE.sign).fillRoundedRect(-50, -18, 100, 15, 3);

  // window with wooden plank shutters
  const win = { x: -42, y: 0, w: 84, h: 42 };
  for (const sx of [-66, 44]) woodenShutter(g, sx, 0, 22, 42);
  g.fillStyle(PALETTE.paper).fillRect(win.x, win.y, win.w, win.h);
  helixRungs(g, win);
  g.lineStyle(3, PALETTE.trim).strokeRect(win.x, win.y, win.w, win.h);

  // progress slot and the status notice
  const slot = { x: -42, y: 52, w: 84, h: 8 };
  g.fillStyle(PALETTE.ink).fillRoundedRect(slot.x, slot.y, slot.w, slot.h, 2);
  // the status notice: shown only while sequencing
  const note = { x: -62, y: 63, w: 124, h: 25 };
  const notice = scene.add.graphics();
  notice.fillStyle(PALETTE.paper).fillRect(note.x, note.y, note.w, note.h);

  // signpost with the prices, at the lower-left corner of the house (its board overlaps the building
  // a little; it stands clear of the pasture fence and of the status notice). Drawn at full size.
  const post = { x: -96, top: h / 2 - 22, bottom: h / 2 + 42 };
  const sign = scene.add.graphics();
  sign.fillStyle(0x000000, 0.15).fillEllipse(post.x, post.bottom, 56, 6);
  sign.fillStyle(PALETTE.signPost).fillRect(post.x - 3, post.top, 6, post.bottom - post.top);
  const board = { x: post.x - 43, y: post.top + 6, w: 86, h: 42 };
  // wooden board, like the corral's name board: planks, a dark outline and nails
  sign.fillStyle(PALETTE.signBoard).fillRoundedRect(board.x, board.y, board.w, board.h, 4);
  sign.lineStyle(1, PALETTE.shutterGrain, 0.7);
  for (const py of [board.y + board.h / 3, board.y + (board.h * 2) / 3]) sign.lineBetween(board.x + 4, py + 0.5, board.x + board.w - 4, py + 0.5);
  sign.lineStyle(1.2, PALETTE.signPost).strokeRoundedRect(board.x, board.y, board.w, board.h, 4);
  sign.fillStyle(PALETTE.signPost);
  for (const nx of [board.x + 5, board.x + board.w - 5]) for (const ny of [board.y + 5, board.y + board.h - 5]) sign.fillCircle(nx, ny, 1.3);

  const glow = scene.add.rectangle(win.x + win.w / 2, win.y + win.h / 2, win.w, win.h, 0xffffff, 0);
  const name = scene.add
    .text(0, -10.5, tr('DNA lab', 'ДНК-лаборатория'), { fontFamily: SERIF, fontSize: '11px', color: '#f4f0c8', fontStyle: 'bold' })
    .setOrigin(0.5);
  const signTitle = scene.add
    .text(post.x, board.y + 8, tr('Sequencing', 'Секвенирование'), { fontFamily: SERIF, fontSize: '10px', color: '#f4f0c8', fontStyle: 'bold' })
    .setOrigin(0.5);
  const signText = scene.add
    .text(post.x, board.y + 29, tr(`Genome · ${SEQUENCING_PRICE} coins\n1 position · ${perPosition} coins`, `Геном · ${count(SEQUENCING_PRICE, 'coin', 'coins', 'монета', 'монеты', 'монет')}\n1 позиция · ${count(perPosition, 'coin', 'coins', 'монета', 'монеты', 'монет')}`), {
      fontFamily: FONT,
      fontSize: '9px',
      color: '#f4f0c8',
      align: 'center',
      lineSpacing: 1,
    })
    .setOrigin(0.5);
  const status = scene.add
    .text(0, note.y + 2, '', { fontFamily: FONT, fontSize: '8.5px', color: '#404238', align: 'center', wordWrap: { width: note.w - 4 } })
    .setOrigin(0.5, 0);
  const drawSnow = (sg: Phaser.GameObjects.Graphics, amount: number) => {
    if (amount <= 0.02) return;
    // icicles first, so the snow cap and the ledges cover their tops
    const t = 2 + 6 * amount;
    const L = new Phaser.Geom.Point(-eave.half - 3, eave.y + 1);
    const A = new Phaser.Geom.Point(apex.x, apex.y - 3);
    const R = new Phaser.Geom.Point(eave.half + 3, eave.y + 1);
    const capUnder = (x: number) => {
      const x0 = L.x + 6;
      const y0 = L.y + t * 0.6;
      const y1 = A.y + t + 3;
      const u = (Math.abs(x) - Math.abs(x0)) / (0 - Math.abs(x0));
      return y0 + u * (y1 - y0);
    };
    // big ones at the lower ends of both slopes (clear of the name board)
    for (const [dx, len] of [[78, 14], [70, 10], [61, 12], [53, 8]] as const) {
      for (const x of [-dx, dx]) icicle(sg, x, capUnder(x) - 4, 4.6, len * amount + 3);
    }
    // small ones under the window ledge
    for (const [x, len] of [[-34, 6], [-20, 4], [-6, 7], [9, 5], [24, 6], [36, 4]] as const) icicle(sg, x, win.y + win.h, 3, len * amount + 1);
    // a snow cap along both roof slopes, thicker in deep winter
    sg.fillStyle(SNOW).fillPoints([L, A, R, new Phaser.Geom.Point(R.x - 6, R.y + t * 0.6), new Phaser.Geom.Point(A.x, A.y + t + 3), new Phaser.Geom.Point(L.x + 6, L.y + t * 0.6)], true);
    sg.lineStyle(1, SNOW_SHADE).strokePoints([new Phaser.Geom.Point(L.x + 6, L.y + t * 0.6), new Phaser.Geom.Point(A.x, A.y + t + 3), new Phaser.Geom.Point(R.x - 6, R.y + t * 0.6)], false);
    // snow lying on the name board, the window frame, the sill and the signpost
    const ledge = (x: number, y: number, w: number) => sg.fillStyle(SNOW).fillRoundedRect(x, y - 2.5 * amount, w, 2.5 * amount + 1.5, 1.5);
    ledge(-50, -18, 100);
    ledge(-44, 0, 88);
    ledge(-48, win.y + win.h + 1, 96);
  };
  const drawSignSnow = (sg: Phaser.GameObjects.Graphics, amount: number) => {
    if (amount <= 0.02) return;
    sg.fillStyle(SNOW).fillRoundedRect(board.x + 2, board.y - 2.5 * amount, board.w - 4, 2.5 * amount + 1.5, 1.5);
  };
  // The house and the signpost never change: show them as baked pictures (much cheaper to draw every frame).
  const house = BakedGraphics.replace(scene, g, { x: -90, y: top - 2, w: 180, h: h + 8 });
  const signPicture = BakedGraphics.replace(scene, sign, { x: post.x - 46, y: post.top - 1, w: 92, h: post.bottom - post.top + 5 });
  return {
    parts: [house, notice, glow, name],
    glow,
    status,
    slot: { x: slot.x + 1, y: slot.y + 1, w: slot.w - 2, h: slot.h - 2 },
    barColor: PALETTE.hayBright,
    drawSnow,
    notice,
    houseScale: 0.85,
    signParts: [signPicture, signTitle, signText],
    drawSignSnow,
  };
}
