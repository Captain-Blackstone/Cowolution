import { HOTKEYS } from '../hotkeys';
import { currentDesign } from '../art';
import { CLAY_FONT, clayText, hasClayFont, type ClayText } from './clayText';
import Phaser from 'phaser';
import { L, plural } from '../lang';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';

/**
 * The top bar, in the painted style: the stores on paper tags (milk and meat, coins, hay), square wooden tool buttons
 * with their hotkey in the corner, the date on a wooden board, and round buttons for pause, speed and help; save and
 * main menu are round buttons in the lower-right corner.
 */

const BAR_H = 52;
const TAG_Y = 6;
const TAG_H = 40;
const SQUARE = 40;
const FONT = 'Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const INK = '#3a2a22';
const CREAM = '#f9dfbc';
const COUNT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = { fontFamily: SERIF, fontSize: '18px', color: INK, fontStyle: 'bold' };
/** The clay design gives the hotkey letters their own room (wider plates and tool buttons); the painted one as before. */
const CLAY_LAYOUT = currentDesign() === 'clay';
/** Paper tags: [x, width]. */
const TAGS = CLAY_LAYOUT
  ? ({ store: [8, 120], coins: [134, 120], food: [260, 92] } as const)
  : ({ store: [8, 120], coins: [136, 112], food: [256, 88] } as const);
/** Width of a tool button: the clay ones have a strip on the right for the hotkey, clear of the icon. */
const TOOL_W = CLAY_LAYOUT ? 56 : SQUARE;
/** Clay: how far a hotkey letter sits in from the button's right and bottom edges (clear of the rounded felt corner). */
const KEY_IN = { right: 9, bottom: 8 };
/** Left edges of the tool buttons. */
const TOOLS = CLAY_LAYOUT
  ? ({ slaughter: 360, fence: 420, notebook: 480, news: 540 } as const)
  : ({ slaughter: 356, fence: 402, notebook: 448, news: 494 } as const);
const CALENDAR_X = CLAY_LAYOUT ? 605 : 548;
/** Centres of the round buttons and of the speed readout. */
const RIGHT = CLAY_LAYOUT
  ? ({ pause: 772, slower: 808, speed: 855, faster: 902, help: 940 } as const) // clay: wide enough for "×1 speed" on one line
  : ({ pause: 726, slower: 772, speed: 806, faster: 840, help: 900 } as const);

/** A number on the bar: clay digits (a bitmap font) in the clay look, else plain text. */
type Num = Phaser.GameObjects.Text | Phaser.GameObjects.BitmapText;
/** The coin counter's colour while the farm is in debt (a warm red that still reads on the wooden plate). */
const DEBT_TINT = 0xff6a50;

export interface HudActions {
  /** Open the market on its Sell tab (milk / meat counters). */
  onOpenSell(): void;
  /** Hay button: start (or stop) putting down hay, paid for as it goes down. */
  onFoodClick(): void;
  onOpenMarket(): void;
  onToggleSlaughter(): void;
  onToggleFence(): void;
  onOpenNotebook(): void;
  /** −1 = slower, +1 = faster. */
  onChangeSpeed(direction: -1 | 1): void;
  onOpenHelp(): void;
  onOpenNews(): void;
  onTogglePause(): void;
  onSave(): void;
  /** Back to the main menu. */
  onMenu(): void;
}

/** HUD controls the tutorial can point at ("coins" is also the market button). */
export type HudControl = 'milk' | 'coins' | 'food' | 'slaughter' | 'fence' | 'notebook' | 'news' | 'save' | 'menu' | 'pause' | 'speed' | 'faster' | 'help';

/** A paper tag behind a store: redrawn for hover and for being "on". */
class Tag {
  private hover = false;
  private on = false;
  private readonly g: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;

  /** The clay look: a brown felt plate (tinted for hover and for being on) instead of the paper tag. */
  private readonly plate: Phaser.GameObjects.Image | null = null;

  constructor(scene: Phaser.Scene, private readonly x: number, private readonly w: number, onClick: () => void, plate?: string) {
    this.g = scene.add.graphics().setDepth(HUD_DEPTH);
    if (plate && scene.textures.exists(plate)) this.plate = scene.add.image(x, TAG_Y, plate).setOrigin(0).setDisplaySize(w, TAG_H).setDepth(HUD_DEPTH);
    this.zone = scene.add.zone(x, TAG_Y, w, TAG_H).setOrigin(0).setDepth(HUD_DEPTH).setInteractive({ useHandCursor: true });
    this.zone.on('pointerover', () => { this.hover = true; this.draw(); });
    this.zone.on('pointerout', () => { this.hover = false; this.draw(); });
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
    this.draw();
  }

  setOn(on: boolean): void {
    this.on = on;
    this.draw();
  }

  private draw(): void {
    if (this.plate) {
      if (this.on) this.plate.setTint(0xb8e09a);
      else if (this.hover) this.plate.setTint(0xffe2c4);
      else this.plate.clearTint();
      return;
    }
    const fill = this.on ? 0xd8e2bd : this.hover ? 0xfffbf2 : 0xf6f1e8;
    this.g.clear().fillStyle(0x000000, 0.08).fillRoundedRect(this.x + 1, TAG_Y + 2, this.w, TAG_H, 8);
    this.g.fillStyle(fill).fillRoundedRect(this.x, TAG_Y, this.w, TAG_H, 8);
    this.g.lineStyle(1.5, this.on ? 0x8aa060 : 0xd2c4ae).strokeRoundedRect(this.x, TAG_Y, this.w, TAG_H, 8);
  }
}

export class Hud {
  private readonly rects = new Map<HudControl, Phaser.Geom.Rectangle>();
  private readonly clay: boolean = false;

  /** Screen area of a HUD control, for the tutorial's highlight. */
  bounds(control: HudControl): Phaser.Geom.Rectangle | null {
    return this.rects.get(control) ?? null;
  }

  readonly milkIcon: Phaser.GameObjects.Image;
  readonly meatIcon: Phaser.GameObjects.Image;
  readonly coinIcon: Phaser.GameObjects.Image;
  readonly foodIcon: Phaser.GameObjects.Image;
  private readonly milkText: Num;
  private readonly meatText: Num;
  private readonly coinText: Num;
  private readonly foodText: Num;
  private readonly foodTag: Tag;
  private readonly slaughterButton: Phaser.GameObjects.Image;
  private readonly fenceButton: Phaser.GameObjects.Image;
  private readonly tooltip: Phaser.GameObjects.Text;
  private readonly newsBadge: Phaser.GameObjects.Arc | Phaser.GameObjects.Image;
  private readonly speedText: Num;
  private readonly speedLabel: ClayText;
  private readonly pauseButton: Phaser.GameObjects.Image;
  private readonly pauseGlyph: Phaser.GameObjects.Image;
  private readonly dayText: ClayText;
  private readonly dateText: ClayText;
  private readonly slower: Phaser.GameObjects.Container;
  private readonly faster: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    actions: HudActions,
  ) {
    // the clay look: felt plates and buttons straight on the field (white numbers); the painted look: a paper bar
    const clay = scene.textures.exists('plate-store');
    this.clay = clay;
    if (!clay) {
      scene.add.rectangle(0, 0, GAME_WIDTH, BAR_H, 0xe2d8c8, 0.96).setOrigin(0).setDepth(HUD_DEPTH);
      scene.add.rectangle(0, BAR_H - 1, GAME_WIDTH, 1.5, 0xcbbca4).setOrigin(0).setDepth(HUD_DEPTH);
    }
    const count = clay ? { ...COUNT_STYLE, color: '#ffffff' } : COUNT_STYLE;
    const label = clay ? '#e8d4b8' : '#8a7c6c';
    this.tooltip = scene.add
      .text(0, BAR_H + 4, '', CLAY_LAYOUT
        ? { fontFamily: SERIF, fontSize: '13px', color: CREAM, fontStyle: 'bold', padding: { x: 9, y: 5 } }
        : { fontFamily: FONT, fontSize: '12px', color: '#faf6ed', backgroundColor: '#37322f', padding: { x: 6, y: 3 } })
      .setOrigin(0.5, 0)
      .setDepth(HUD_DEPTH + 1.1)
      .setVisible(false)
      .setResolution(2);
    if (CLAY_LAYOUT) {
      // the clay hover note: a rounded brown felt label (like the buttons) behind the cream words, kept to the words' size
      const felt = scene.add.graphics().setDepth(HUD_DEPTH + 1).setVisible(false);
      let last = '';
      scene.events.on(Phaser.Scenes.Events.RENDER, () => {
        const t = this.tooltip;
        felt.setVisible(t.visible);
        if (!t.visible) return;
        const b = t.getBounds();
        const key = `${b.x}|${b.y}|${b.width}|${b.height}`;
        if (key === last) return;
        last = key;
        felt.clear();
        felt.fillStyle(0x000000, 0.25).fillRoundedRect(b.x + 1, b.y + 2, b.width, b.height, 9);
        felt.fillStyle(0x684036).fillRoundedRect(b.x, b.y, b.width, b.height, 9);
        felt.lineStyle(1.5, 0x4a2c24).strokeRoundedRect(b.x, b.y, b.width, b.height, 9);
        felt.lineStyle(1, 0x8a5a4c, 0.8).strokeRoundedRect(b.x + 2, b.y + 1.5, b.width - 4, b.height - 4, 7);
      });
    }
    const mid = TAG_Y + TAG_H / 2;

    // Stored milk and meat on one tag; click to sell.
    const [sx, sw] = TAGS.store;
    const store = new Tag(scene, sx, sw, actions.onOpenSell, 'plate-store');
    if (clay) {
      // as in the painted design: the carton and its count, then the steak and its count, in one row
      this.milkIcon = this.fit(sx + 15, mid, 'milk', 16, 26);
      this.milkText = this.num(sx + 26, mid, 20);
      this.meatIcon = this.fit(sx + 72, mid, 'meat', 24, 20);
      this.meatText = this.num(sx + 86, mid, 20);
    } else {
      this.milkIcon = this.icon(sx + 16, mid, 'milk', 0.82);
      this.milkText = scene.add.text(sx + 28, mid, '0', COUNT_STYLE).setOrigin(0, 0.5).setDepth(HUD_DEPTH);
      this.meatIcon = this.icon(sx + 72, mid, 'meat', 0.78);
      this.meatText = scene.add.text(sx + 86, mid, '0', COUNT_STYLE).setOrigin(0, 0.5).setDepth(HUD_DEPTH);
    }
    this.hover(store.zone, sx + sw / 2, () => L('Stored milk and meat — click to sell', 'Молоко и мясо на складе — нажмите, чтобы продать'));

    // Coins: the market button.
    const [cx, cw] = TAGS.coins;
    const coins = new Tag(scene, cx, cw, actions.onOpenMarket, 'plate-coins');
    this.coinIcon = clay ? this.fit(cx + 20, mid, 'coin', 25, 25) : this.icon(cx + 17, mid, 'coin', 0.95);
    this.coinText = clay ? this.num(cx + 37, mid, 21) : scene.add.text(cx + 37, mid, '0', count).setOrigin(0, 0.5).setDepth(HUD_DEPTH);
    this.hover(coins.zone, cx + cw / 2, () => L('Market: buy animals, hire workers, sell (M)', `Рынок: животные, работники, погреб (${HOTKEYS.market.label})`));
    this.tagKey(cx + cw, HOTKEYS.market.label);

    // Hay: the price of one portion (charged when it is put down).
    const [fx, fw] = TAGS.food;
    this.foodTag = new Tag(scene, fx, fw, actions.onFoodClick, 'plate-food');
    this.foodIcon = clay ? this.fit(fx + 19, mid, 'food-hay', 24, 26) : this.icon(fx + 17, mid, 'food-hay', 0.9);
    this.foodText = clay ? this.num(fx + 36, mid, 19) : scene.add.text(fx + 35, mid, '0', { ...count, fontSize: '16px' }).setOrigin(0, 0.5).setDepth(HUD_DEPTH);
    // the coin follows the price's last digit (set in setHayPrice)
    this.hayCoin = this.icon(clay ? fx + 67 : fx + 66, mid + 1, 'coin', clay ? 0.5 : 0.55).setOrigin(0, 0.5);
    this.placeHayCoin();
    this.hover(this.foodTag.zone, fx + fw / 2, () => this.hayTip);
    this.tagKey(fx + fw, HOTKEYS.food.label);

    // Tool buttons: square, an icon and the hotkey in the corner (the name shows on hover).
    this.slaughterButton = this.square(TOOLS.slaughter, 'axe', HOTKEYS.slaughter.label, L('Slaughter (X)', `Нож: забой (${HOTKEYS.slaughter.label})`), actions.onToggleSlaughter);
    this.fenceButton = this.square(TOOLS.fence, 'fence', HOTKEYS.fence.label, L('Draw fences (B)', `Изгородь: строить (${HOTKEYS.fence.label})`), actions.onToggleFence);
    this.square(TOOLS.notebook, 'notebook', HOTKEYS.notebook.label, L('Notebook (N)', `Ежедневник (${HOTKEYS.notebook.label})`), actions.onOpenNotebook);
    this.square(TOOLS.news, 'newspaper', HOTKEYS.news.label, L('Farm news: events and rent (P)', `Газета: события и аренда (${HOTKEYS.news.label})`), actions.onOpenNews);
    // Red dot on the news button when there is something new.
    // clay: a red clay bead in a cream rim; painted: the drawn dot
    this.newsBadge = CLAY_LAYOUT && scene.textures.exists('badge-red')
      ? scene.add.image(TOOLS.news + TOOL_W - 4, TAG_Y + 4, 'badge-red').setDepth(HUD_DEPTH + 1).setVisible(false)
      : scene.add.circle(TOOLS.news + TOOL_W - 3, TAG_Y + 3, 5, 0xcc4a33).setStrokeStyle(1.5, 0xfaf6ed).setDepth(HUD_DEPTH + 1).setVisible(false);

    // The date on a wooden board.
    const board = scene.add.image(CALENDAR_X, TAG_Y, 'board-date').setOrigin(0).setDepth(HUD_DEPTH);
    const bx = CALENDAR_X + board.width / 2;
    this.dayText = clayText(scene, bx, TAG_Y + 14, '', 14, { fontFamily: SERIF, fontSize: '14px', color: CREAM, fontStyle: 'bold' }).setOrigin(0.5).setDepth(HUD_DEPTH);
    this.dateText = clayText(scene, bx, TAG_Y + 30, '', 9, { fontFamily: FONT, fontSize: '10px', color: '#f0dec4' }).setOrigin(0.5).setDepth(HUD_DEPTH);

    // Pause, slower / faster with the speed between them, help.
    [this.pauseButton, this.pauseGlyph] = this.round(RIGHT.pause, 36, 'btn-round-navy', 'glyph-pause', L('Pause / resume (Space)', 'Пауза / продолжить (пробел)'), actions.onTogglePause, 'pause');
    this.slower = this.roundContainer(RIGHT.slower, 28, 'glyph-minus', L('Slower (−)', 'Медленнее (−)'), () => actions.onChangeSpeed(-1));
    this.faster = this.roundContainer(RIGHT.faster, 28, 'glyph-plus', L('Faster (+)', 'Быстрее (+)'), () => actions.onChangeSpeed(1));
    if (clay) scene.add.image(RIGHT.slower - 18, TAG_Y, 'plate-speed').setOrigin(0).setDisplaySize(RIGHT.faster - RIGHT.slower + 36, TAG_H).setDepth(HUD_DEPTH - 0.5);
    this.speedText = clay ? this.num(RIGHT.speed, mid, 18, 0) : scene.add.text(RIGHT.speed, mid - 2, '', { ...count, fontSize: '16px' }).setOrigin(0.5).setDepth(HUD_DEPTH);
    // clay: "×1 speed" on one line (laid out in setSpeed); painted: "speed" under the number
    this.speedLabel = clay
      ? clayText(scene, RIGHT.speed, mid + 3, L('speed', 'скор.'), 10, { fontFamily: SERIF, fontSize: '10px', color: label }).setOrigin(0, 0.5).setDepth(HUD_DEPTH)
      : clayText(scene, RIGHT.speed, mid + 13, L('speed', 'скор.'), 8, { fontFamily: SERIF, fontSize: '9px', color: label }).setOrigin(0.5).setDepth(HUD_DEPTH);
    this.round(RIGHT.help, 32, 'btn-round', 'glyph-help', L('Help', 'Как всё устроено'), actions.onOpenHelp, 'help');

    // Save and main menu: round buttons in the lower-right corner.
    this.round(GAME_WIDTH - 69, GAME_HEIGHT - 30, 'btn-round', 'glyph-save', L('Save the game (Ctrl+S)', 'Сохранить игру (Ctrl+S)'), actions.onSave, 'save', 38, true);
    this.round(GAME_WIDTH - 25, GAME_HEIGHT - 30, 'btn-round-navy', 'glyph-home', L('Main menu (saves first)', 'Главное меню (с сохранением)'), actions.onMenu, 'menu', 38, true);

    // areas the tutorial points at
    const r = (x: number, w: number) => new Phaser.Geom.Rectangle(x, TAG_Y, w, TAG_H);
    this.rects.set('milk', r(sx, sw)).set('coins', r(cx, cw)).set('food', r(fx, fw));
    for (const [t, x] of Object.entries(TOOLS)) this.rects.set(t as HudControl, r(x, TOOL_W));
    this.rects.set('speed', r(RIGHT.slower - 14, RIGHT.faster - RIGHT.slower + 28));
    this.rects.set('faster', r(RIGHT.faster - 14, 28));
    this.setPaused(false);
  }

  /** Shows ⏸ while running, ▶ (on a green button) while paused. */
  setPaused(paused: boolean): void {
    this.pauseButton.setTexture(paused ? 'btn-round-green' : 'btn-round-navy').setDisplaySize(36, 36);
    this.pauseGlyph.setTexture(paused ? 'glyph-play' : 'glyph-pause').setDisplaySize(22, 22);
  }

  /** Shows the current game speed; greys out a button at the end of the range. */
  setSpeed(speed: number, canSlowDown: boolean, canSpeedUp: boolean): void {
    this.speedText.setText(`×${speed === 0.5 ? '½' : speed}`);
    if (CLAY_LAYOUT) {
      // the number and "speed" side by side, centred between − and +
      const gap = 4;
      const total = this.speedText.width + gap + this.speedLabel.width;
      this.speedText.setX(RIGHT.speed - total / 2);
      this.speedLabel.setX(RIGHT.speed - total / 2 + this.speedText.width + gap);
    }
    this.slower.setAlpha(canSlowDown ? 1 : 0.35);
    this.faster.setAlpha(canSpeedUp ? 1 : 0.35);
  }

  setMilk(n: number): void {
    this.setCount(this.milkText, this.milkIcon, n);
  }

  setMeat(n: number): void {
    this.setCount(this.meatText, this.meatIcon, n);
  }

  /** The coin counter; in debt (an event's fine can take the coins below zero) it turns red. */
  setCoins(n: number): void {
    this.setCount(this.coinText, this.coinIcon, n, compact(n));
    if (n < 0) this.coinText.setTint(DEBT_TINT);
    else this.coinText.clearTint();
  }

  private hayTip = '';
  private hayCoin!: Phaser.GameObjects.Image;

  /** Puts the small coin just after the hay price's last digit. */
  private placeHayCoin(): void {
    const t = this.foodText;
    this.hayCoin.setX(t.x + t.width * (1 - t.originX) + (CLAY_LAYOUT ? 2 : 3));
  }

  /** Price of one portion of hay, shown on the hay tag. */
  setHayPrice(price: number): void {
    this.foodText.setText(String(price));
    this.placeHayCoin();
    this.hayTip = L(`Put down hay (F): ${price} coins a portion`, `Разложить сено (${HOTKEYS.food.label}): ${price} ${plural(price, 'монета', 'монеты', 'монет')} за порцию`);
  }

  /** Highlights the hay tag while hay is being put down. */
  setFeedActive(active: boolean): void {
    this.foodTag.setOn(active);
  }

  /** Shows the day counter and the date, e.g. "Day 12" / "12 April, Year 1". */
  setDate(day: number, date: string): void {
    this.dayText.setText(L(`Day ${day}`, `День ${day}`));
    this.dateText.setText(date);
  }

  /** Shows or hides the "something new" dot on the news button. */
  setNewsBadge(on: boolean): void {
    this.newsBadge.setVisible(on);
  }

  /** The fence button turns green while fence drawing is on. */
  setFenceActive(active: boolean): void {
    if (this.fenceButton.getData('tile')) {
      this.fenceButton.setData('activeTint', active ? 0xa8d080 : undefined);
      if (active) this.fenceButton.setTint(0xa8d080);
      else this.fenceButton.clearTint();
      return;
    }
    this.fenceButton.setTexture(active ? 'btn-square-green' : 'btn-square').setDisplaySize(TOOL_W, SQUARE);
  }

  /** The slaughter button turns red while slaughter mode is on. */
  setSlaughterActive(active: boolean): void {
    if (this.slaughterButton.getData('tile')) {
      this.slaughterButton.setData('activeTint', active ? 0xff9a86 : undefined);
      if (active) this.slaughterButton.setTint(0xff9a86);
      else this.slaughterButton.clearTint();
      return;
    }
    this.slaughterButton.setTexture(active ? 'btn-square-red' : 'btn-square').setDisplaySize(TOOL_W, SQUARE);
  }

  /** Clay digits (left-aligned, or centred with `originX` 0.5), `size` px tall in the game. */
  private num(x: number, y: number, size: number, originX = 0): Num {
    if (!hasClayFont(this.scene)) {
      return this.scene.add.text(x, y, '0', { ...COUNT_STYLE, color: '#ffffff', fontSize: `${size - 2}px` }).setOrigin(originX, 0.5).setDepth(HUD_DEPTH);
    }
    return this.scene.add.bitmapText(x, y + 1, CLAY_FONT, '0', size).setOrigin(originX, 0.5).setDepth(HUD_DEPTH);
  }

  /** An icon fitted into a w x h box. */
  private fit(x: number, y: number, key: string, w: number, h: number): Phaser.GameObjects.Image {
    const f = this.scene.textures.getFrame(key);
    return this.icon(x, y, key, Math.min(w / f.width, h / f.height));
  }

  private icon(x: number, y: number, key: string, scale: number): Phaser.GameObjects.Image {
    return this.scene.add.image(x, y, key).setScale(scale).setData('scale', scale).setDepth(HUD_DEPTH);
  }

  /** A small hotkey letter in the lower-right corner of a paper tag ending at `right`. */
  private tagKey(right: number, key: string): void {
    // clay: exactly like the tool buttons' hotkeys (white, the same size, the same distance from the corner)
    if (CLAY_LAYOUT) {
      clayText(this.scene, right - KEY_IN.right, TAG_Y + SQUARE - KEY_IN.bottom, key, 11, { fontFamily: FONT, fontSize: '10px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(1, 1)
        .setDepth(HUD_DEPTH);
      return;
    }
    clayText(this.scene, right - 5, TAG_Y + TAG_H - 3, key, 9, { fontFamily: FONT, fontSize: '9px', color: this.clay ? '#e8d4b8' : '#8a7c6c', fontStyle: 'bold' })
      .setOrigin(1, 1)
      .setDepth(HUD_DEPTH);
  }

  /** A tool button: the icon, and its hotkey in white (clay: a wider felt button, the key in its own strip on the right). */
  private square(x: number, icon: string, key: string, name: string, onClick: () => void): Phaser.GameObjects.Image {
    const clay = CLAY_LAYOUT && this.scene.textures.exists('btn-square');
    const bg = this.scene.add
      .image(x, TAG_Y, 'btn-square')
      .setOrigin(0)
      .setDisplaySize(TOOL_W, SQUARE)
      .setDepth(HUD_DEPTH)
      .setInteractive({ useHandCursor: true });
    if (clay) bg.setData('tile', 'btn-square'); // active state: a tint, as for the clay tiles
    const iconBox = clay ? 38 : SQUARE;
    const img = this.scene.add.image(x + iconBox / 2 + (clay ? 1 : 0), TAG_Y + SQUARE / 2 - 1, icon).setDepth(HUD_DEPTH);
    img.setScale(Math.min((clay ? 28 : 26) / img.width, (clay ? 28 : 26) / img.height));
    const hot = clayText(this.scene, x + TOOL_W - (clay ? KEY_IN.right : 3), TAG_Y + SQUARE - (clay ? KEY_IN.bottom : 2), key, 11, { fontFamily: FONT, fontSize: '10px', color: '#ffffff', fontStyle: 'bold' });
    if (hot instanceof Phaser.GameObjects.Text) hot.setShadow(0, 1, 'rgba(0,0,0,0.6)', 2);
    hot
      .setOrigin(1, 1)
      .setDepth(HUD_DEPTH);
    bg.on('pointerover', () => { bg.setTint(0xfff2dc); this.tooltip.setText(name).setX(x + TOOL_W / 2).setY(BAR_H + 4).setVisible(true); });
    bg.on('pointerout', () => {
      const keep = bg.getData('activeTint') as number | undefined;
      if (keep) bg.setTint(keep);
      else bg.clearTint();
      this.tooltip.setVisible(false);
    });
    bg.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
    return bg;
  }

  /** A round button with a cream symbol; `corner` buttons show their tooltip above them. */
  private round(
    x: number,
    sizeOrY: number,
    texture: string,
    glyph: string,
    name: string,
    onClick: () => void,
    control: HudControl,
    cornerSize?: number,
    corner = false,
  ): [Phaser.GameObjects.Image, Phaser.GameObjects.Image] {
    const size = corner ? (cornerSize ?? 38) : sizeOrY;
    const y = corner ? sizeOrY : TAG_Y + TAG_H / 2;
    const bg = this.scene.add.image(x, y, texture).setDisplaySize(size, size).setDepth(HUD_DEPTH).setInteractive({ useHandCursor: true });
    const g = this.scene.add.image(x, y, glyph).setDisplaySize(size * 0.6, size * 0.6).setDepth(HUD_DEPTH);
    bg.on('pointerover', () => {
      bg.setTint(0xfff2dc);
      this.tooltip.setText(name).setVisible(true);
      if (corner) this.tooltip.setOrigin(1, 1).setPosition(GAME_WIDTH - 4, y - size / 2 - 6);
      else this.tooltip.setOrigin(0.5, 0).setPosition(Math.min(x, GAME_WIDTH - 60), BAR_H + 4);
    });
    bg.on('pointerout', () => { bg.clearTint(); this.tooltip.setVisible(false).setOrigin(0.5, 0); });
    bg.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
    this.rects.set(control, new Phaser.Geom.Rectangle(x - size / 2, y - size / 2, size, size));
    return [bg, g];
  }

  /** A small round button (− / +) as one container, so it can be greyed out as a whole. */
  private roundContainer(x: number, size: number, glyph: string, name: string, onClick: () => void): Phaser.GameObjects.Container {
    const y = TAG_Y + TAG_H / 2;
    const bg = this.scene.add.image(0, 0, 'btn-round').setDisplaySize(size, size).setInteractive({ useHandCursor: true });
    const g = this.scene.add.image(0, 0, glyph).setDisplaySize(size * 0.62, size * 0.62);
    bg.on('pointerover', () => { bg.setTint(0xfff2dc); this.tooltip.setText(name).setX(x).setY(BAR_H + 4).setVisible(true); });
    bg.on('pointerout', () => { bg.clearTint(); this.tooltip.setVisible(false); });
    bg.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
    return this.scene.add.container(x, y, [bg, g]).setDepth(HUD_DEPTH);
  }

  /** Shows a tooltip under a tag while the pointer is over it. */
  private hover(zone: Phaser.GameObjects.Zone, x: number, text: () => string): void {
    zone.on('pointerover', () => this.tooltip.setText(text()).setX(x).setY(BAR_H + 4).setVisible(true));
    zone.on('pointerout', () => this.tooltip.setVisible(false));
  }

  private setCount(text: Num, icon: Phaser.GameObjects.Image, n: number, shown = String(n)): void {
    if (text.text === shown) return;
    text.setText(shown);
    const base = (icon.getData('scale') as number | undefined) ?? 1;
    this.scene.tweens.killTweensOf(icon);
    icon.setScale(base);
    this.scene.tweens.add({ targets: icon, scale: base * 1.35, duration: 100, yoyo: true });
  }
}

/** Short form for big numbers so they fit the counter: 9999, 12.5k, 1.2M. */
function compact(n: number): string {
  if (n < 0) return `-${compact(-n)}`;
  if (n < 10_000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 100_000 ? 1 : 0)}${L('k', 'к')}`;
  return `${(n / 1_000_000).toFixed(1)}${L('M', 'М')}`;
}
