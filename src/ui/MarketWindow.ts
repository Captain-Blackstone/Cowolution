import { currentDesign } from '../art';
import { clayText } from './clayText';
import { L, plural, RU } from '../lang';
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { fatText, productPrice, qualityColor, type Product } from '../products';
import { gradeColor, meatGrade, steakTexture } from '../meatGrade';
import { AnimalsTab, type AnimalsTabOptions } from './AnimalsTab';
import type { MarketPage } from './marketKit';
import { WorkersTab, type WorkersTabOptions } from './WorkersTab';

const DEPTH = HUD_DEPTH + 20;
const W = 740;
const H = 480;
const LEFT = (GAME_WIDTH - W) / 2;
const TOP = 62 + (GAME_HEIGHT - 62 - H) / 2;
const BODY_Y = TOP + 64;
const COLS = 8;
const ROWS = 4;
const SLOT_W = 80;
const SLOT_H = 80;
const GAP = 6;
const GRID_X = LEFT + 18;
const ROW_H = SLOT_H + GAP;
const GRID_W = COLS * (SLOT_W + GAP) - GAP;
/** Height of the visible part of the grid: ROWS rows show at a time, the rest scrolls. */
const VIEW_H = ROWS * ROW_H - GAP;
/** Slots made: one more row than fits, since a part-scrolled grid shows parts of ROWS + 1 rows. */
const POOL = (ROWS + 1) * COLS;
/** Pixels scrolled per mouse-wheel unit. */
const WHEEL_SPEED = 0.6;
const FONT = 'Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

export type MarketTab = 'animals' | 'workers' | 'sell';

type Filter = 'all' | 'milk' | 'meat';
type SortKey = 'collected' | 'animal' | 'price';

/** Sort options; `descByDefault` is the direction used when first picked (clicking again flips it). */
const SORTS: { key: SortKey; label: string; descByDefault: boolean }[] = [
  { key: 'collected', label: L('Newest', 'Недавнее'), descByDefault: true },
  { key: 'animal', label: L('Animal', 'Животное'), descByDefault: false },
  { key: 'price', label: L('Price', 'Цена'), descByDefault: true },
];
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: L('All', 'Всё') },
  { key: 'milk', label: L('Milk', 'Молоко') },
  { key: 'meat', label: L('Meat', 'Мясо') },
];

export interface MarketOptions {
  /** Current (or last known) display name of the animal with this id. */
  nameOf(animalId: number): string;
  coins(): number;
  /** The player sold one or more products, shown around (x, y). */
  onSell(products: readonly Product[], x: number, y: number): void;
  /** The stored products changed (added or sold). */
  onProductsChange(products: readonly Product[]): void;
  animals: AnimalsTabOptions;
  workers: WorkersTabOptions;
  /** Products an event wants (the shaman's milk): marked with a gold frame, and why (for the hint line). */
  marked?(product: Product): boolean;
  markedNote?(): string | null;
  /** Where a product that auto-sell sells as it comes in is shown being sold (its counter in the top bar). */
  autoSoldAt(product: Product): { x: number; y: number };
}

interface Slot {
  /** Holds the slot's parts; moved as the grid scrolls. */
  box: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  /** Milk: fat %; meat: quality score. */
  quality: Phaser.GameObjects.Text;
  /** The price, top left, with a small coin. */
  price: Phaser.GameObjects.Text;
  coin: Phaser.GameObjects.Image;
  product: Product | null;
  /** The slot's own fill (gold for a marked product), back after hovering. */
  fill: number;
}

/**
 * The market: buy animals, hire workers, and sell the milk and meat in storage.
 * Sell tab: each product shows its price; clicking one highlights it, a right-click
 * sells it, and "Sell all" sells everything shown (the Show: filter picks milk or meat).
 * The Auto-sell check box sells milk and meat as soon as they reach storage (what an event is waiting for too).
 */
export class MarketWindow {
  private readonly products: Product[] = [];
  private readonly root: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly sellLayer: Phaser.GameObjects.Container;
  private readonly pages: Record<'animals' | 'workers', MarketPage>;
  private readonly workersTab: WorkersTab;
  private readonly animalsTab: AnimalsTab;
  private readonly tabButtons: Record<MarketTab, Phaser.GameObjects.Text>;
  private readonly coinsText: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly lastChanceNote: Phaser.GameObjects.Text;
  /** Clay design: the felt plate under the rent note (tinted red while money is still owed, green when it is enough). */
  private readonly lastChanceBoard: Phaser.GameObjects.Image | null;
  // sell tab
  private readonly empty: Phaser.GameObjects.Text;
  private readonly slots: Slot[] = [];
  private readonly sellAllButton: Phaser.GameObjects.Text;
  private readonly closeButton: Phaser.GameObjects.Text;
  /** The product slots, masked to the grid area so they scroll under its edges. */
  private readonly gridLayer: Phaser.GameObjects.Container;
  private readonly scrollTrack: Phaser.GameObjects.Rectangle;
  private readonly scrollThumb: Phaser.GameObjects.Rectangle;
  private gridTop = 0;
  /** How far the grid is scrolled down (px). */
  private scroll = 0;
  /** Products shown with the current filter and sort, as laid out in the grid. */
  private shown: Product[] = [];
  private readonly filterButtons = new Map<Filter, Phaser.GameObjects.Text>();
  private readonly sortButtons = new Map<SortKey, Phaser.GameObjects.Text>();
  /** x where the sort buttons start (they're re-laid out as their labels change). */
  private sortStartX = 0;
  /** Auto-sell: its check box (filled when on) and the tick in it. */
  private readonly autoSellBox: Phaser.GameObjects.Rectangle;
  private readonly autoSellTick: Phaser.GameObjects.Graphics;
  private autoSellOn = false;

  private tab: MarketTab = 'sell';
  private selected: Product | null = null;
  private filter: Filter = 'all';
  private sortKey: SortKey = 'collected';
  private sortDesc = true;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: MarketOptions,
  ) {
    // Dimmed backdrop: blocks clicks to the game and closes the window.
    this.dim = scene.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x363230, 0.45)
      .setOrigin(0)
      .setDepth(DEPTH)
      .setInteractive()
      .setVisible(false);
    this.dim.on('pointerdown', () => this.close());

    // Rounded storybook card with a soft teal lip underneath.
    const frame = scene.add.graphics();
    frame.fillStyle(0x2a1a10, 0.3).fillRoundedRect(LEFT + 2, TOP + 8, W, H, 16);
    frame.fillStyle(0xf6f1e8).fillRoundedRect(LEFT, TOP, W, H, 16);
    frame.lineStyle(2, 0xd2c4ae).strokeRoundedRect(LEFT, TOP, W, H, 16);
    const panel = scene.add
      .rectangle(LEFT, TOP, W, H, 0xfaf6ed, 0)
      .setOrigin(0)
      .setInteractive(); // swallow clicks so they don't reach the backdrop
    // the title on a wooden board (the painted art), like the other windows
    // the board is as wide as the word on it needs (with room for the nails at its ends); the tabs follow it
    const title = clayText(scene, 0, TOP + 29, L('Market', 'Рынок'), 20, { fontFamily: SERIF, fontSize: '20px', color: '#f9dfbc', fontStyle: 'bold' }).setOrigin(0.5);
    const boardW = Math.max(92, Math.ceil(title.width) + 44);
    const boardH = 38;
    title.setX(LEFT + 14 + boardW / 2);
    const titleBoard = scene.textures.exists('board-corral')
      ? scene.add.image(LEFT + 14, TOP + 29 - boardH / 2, 'board-corral').setOrigin(0).setDisplaySize(boardW, boardH)
      : scene.add.rectangle(LEFT + 14, TOP + 12, boardW, 34, 0x70402a).setOrigin(0);
    const dx = boardW - 92;
    this.tabButtons = {
      sell: this.button(LEFT + 118 + dx, TOP + 16, L('Sell', 'Склад'), () => this.showTab('sell')),
      animals: this.button(LEFT + 182 + dx, TOP + 16, L('Animals', 'Животные'), () => this.showTab('animals')),
      workers: this.button(LEFT + 278 + dx, TOP + 16, L('Workers', 'Работники'), () => this.showTab('workers')),
    };
    for (const b of Object.values(this.tabButtons)) b.setFontSize(16);
    if (RU) {
      // the Russian words are longer: each tab right after the one before it
      const { sell, animals, workers } = this.tabButtons;
      animals.setX(sell.x + sell.width + 8);
      workers.setX(animals.x + animals.width + 8);
    }
    this.coinsText = scene.add
      .text(LEFT + W - 64, TOP + 22, '', { fontFamily: SERIF, fontSize: '17px', color: '#3a2a22', fontStyle: 'bold' })
      .setOrigin(1, 0);
    const close = this.button(LEFT + W - 18, TOP + 14, '✕', () => this.close()).setOrigin(1, 0).setBackgroundColor('#5b3a28').setColor('#f9dfbc');
    this.closeButton = close;
    const divider = scene.add.rectangle(LEFT + 12, TOP + 54, W - 24, 2, 0xd2c4ae).setOrigin(0);
    this.lastChanceNote = scene.add
      .text(LEFT + W / 2, TOP + H - 56, '', { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { x: 10, y: 6 }, align: 'center', wordWrap: { width: W - 60 } })
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.lastChanceBoard = currentDesign() === 'clay' && scene.textures.exists('board-menu')
      ? scene.add.image(LEFT + W / 2, TOP + H - 56, 'board-menu').setOrigin(0.5, 1).setVisible(false)
      : null;
    if (this.lastChanceBoard) this.lastChanceNote.setFontFamily(SERIF).setColor('#f9dfbc');
    this.hint = scene.add
      .text(LEFT + W / 2, TOP + H - 12, '', { fontFamily: FONT, fontSize: '13px', color: '#6f6653', align: 'center' })
      .setOrigin(0.5, 1);

    // --- Sell tab ---
    const gridY = BODY_Y + 22;
    // Filter and sort controls.
    const controls: Phaser.GameObjects.GameObject[] = [];
    let cx = GRID_X;
    const label = (text: string) => {
      const t = scene.add.text(cx, BODY_Y - 1, text, { fontFamily: FONT, fontSize: '13px', color: '#6f6653', fontStyle: 'bold' });
      controls.push(t);
      cx += t.width + 6;
    };
    const chip = (text: string, onClick: () => void) => {
      const t = this.button(cx, BODY_Y - 4, text, onClick).setFontSize(13).setPadding(6, 2, 6, 2);
      controls.push(t);
      cx += t.width + 4;
      return t;
    };
    label(L('Show:', 'Показать:'));
    for (const f of FILTERS) this.filterButtons.set(f.key, chip(f.label, () => this.setFilter(f.key)));
    cx += 18;
    label(L('Sort by:', 'Сортировка:'));
    this.sortStartX = cx;
    for (const o of SORTS) this.sortButtons.set(o.key, chip(o.label, () => this.setSort(o.key)));
    // Auto-sell: a check box at the right end of the row (the box and its word both toggle it)
    const autoLabel = scene.add.text(0, BODY_Y - 1, L('Auto-sell', 'Автопродажа'), { fontFamily: FONT, fontSize: '13px', color: '#3a2a22', fontStyle: 'bold' });
    autoLabel.setX(GRID_X + GRID_W - autoLabel.width);
    const box = 15;
    const boxX = autoLabel.x - 6 - box;
    this.autoSellBox = scene.add.rectangle(boxX, BODY_Y, box, box, 0xfffdf8).setOrigin(0).setStrokeStyle(2, 0x5b3a28);
    this.autoSellTick = scene.add.graphics();
    this.autoSellTick.lineStyle(2.5, 0xf9dfbc).beginPath().moveTo(boxX + 3.5, BODY_Y + 7.5).lineTo(boxX + 6.5, BODY_Y + 10.5).lineTo(boxX + 11.5, BODY_Y + 4).strokePath();
    const autoHit = scene.add
      .zone(boxX - 4, BODY_Y - 5, GRID_X + GRID_W - boxX + 8, box + 10)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    autoHit.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && this.setAutoSell(!this.autoSellOn));
    autoHit.on('pointerover', () => this.autoSellBox.setStrokeStyle(2, 0xb5532b));
    autoHit.on('pointerout', () => this.autoSellBox.setStrokeStyle(2, 0x5b3a28));
    controls.push(this.autoSellBox, this.autoSellTick, autoLabel, autoHit);
    this.empty = scene.add
      .text(GRID_X + (COLS * (SLOT_W + GAP)) / 2, gridY + 150, L('Nothing to sell yet.\nCollect milk in the pasture, or slaughter an animal for meat.', 'Пока нечего продавать.\nСоберите молоко на пастбище или забейте животное на мясо.'), {
        fontFamily: FONT,
        fontSize: '15px',
        color: '#8b8069',
        align: 'center',
        wordWrap: { width: COLS * (SLOT_W + GAP) - 20 },
      })
      .setOrigin(0.5);
    // Scrollbar just right of the grid: drag the thumb or click the track.
    this.gridTop = gridY;
    const trackX = GRID_X + GRID_W + 3;
    this.scrollTrack = scene.add.rectangle(trackX, gridY, 6, VIEW_H, 0xe6dfd2).setOrigin(0).setInteractive({ useHandCursor: true });
    this.scrollThumb = scene.add.rectangle(trackX, gridY, 6, VIEW_H, 0xb3a994).setOrigin(0).setInteractive({ useHandCursor: true, draggable: true });
    this.scrollTrack.on('pointerdown', (p: Phaser.Input.Pointer) => this.scrollToThumbAt(p.worldY - this.scrollThumb.height / 2));
    this.scrollThumb.on('drag', (_p: Phaser.Input.Pointer, _x: number, y: number) => this.scrollToThumbAt(y));
    // The mouse wheel scrolls the grid while the pointer is over it.
    scene.input.on('wheel', (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      if (this.isOpen && this.tab === 'sell' && this.inGrid(p)) this.scrollTo(this.scroll + dy * WHEEL_SPEED);
    });
    // Sell all: bottom right, under the grid.
    this.sellAllButton = this.button(LEFT + W - 18, TOP + H - 10, '', () => this.sellAllShown())
      .setOrigin(1, 1)
      .setFontSize(15)
      .setPadding(12, 6)
      .setBackgroundColor('#5b3a28')
      .setColor('#faf6ed');

    const sellItems: Phaser.GameObjects.GameObject[] = [
      ...controls,
      this.empty,
      this.sellAllButton,
    ];
    const slotBoxes: Phaser.GameObjects.Container[] = [];
    for (let i = 0; i < POOL; i++) {
      // Each slot's parts sit in their own box at (0, 0); layoutGrid moves the boxes.
      const x = 0;
      const y = 0;
      const slot: Slot = {
        box: scene.add.container(0, 0),
        bg: scene.add
          .rectangle(x, y, SLOT_W, SLOT_H, 0xfffdf8)
          .setOrigin(0)
          .setStrokeStyle(2, 0xddd1bd)
          .setInteractive({ useHandCursor: true }),
        icon: scene.add.image(x + SLOT_W / 2, y + 35, 'milk').setScale(1.3),
        quality: scene.add
          .text(x + SLOT_W - 4, y + 3, '', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold' })
          .setOrigin(1, 0),
        name: scene.add
          .text(x + SLOT_W / 2, y + SLOT_H - 6, '', { fontFamily: FONT, fontSize: '12px', color: '#3e3632' })
          .setOrigin(0.5, 1),
        coin: scene.add.image(x + 9, y + 10, 'coin').setScale(0.5),
        price: scene.add.text(x + 16, y + 3, '', { fontFamily: FONT, fontSize: '12px', color: '#5b4a1f', fontStyle: 'bold' }),
        product: null,
        fill: 0xfffdf8,
      };
      slot.bg.on('pointerdown', (p: Phaser.Input.Pointer) => {
        // a slot scrolled half out of view only takes clicks on its visible part
        if (!slot.product || !this.inGrid(p)) return;
        if (p.rightButtonDown()) this.sell(slot.product);
        else this.select(slot.product);
      });
      slot.bg.on('pointerover', () => slot.product && slot.bg.setFillStyle(0xfff6e6));
      slot.bg.on('pointerout', () => slot.bg.setFillStyle(slot.fill));
      slot.box.add([slot.bg, slot.icon, slot.quality, slot.name, slot.coin, slot.price]);
      this.slots.push(slot);
      slotBoxes.push(slot.box);
    }
    this.gridLayer = scene.add.container(0, 0, slotBoxes);
    const maskShape = scene.make.graphics({}, false).fillStyle(0xffffff).fillRect(GRID_X - 3, gridY - 3, GRID_W + 6, VIEW_H + 6);
    this.gridLayer.setMask(maskShape.createGeometryMask());
    sellItems.push(this.gridLayer, this.scrollTrack, this.scrollThumb);
    // Sell all above the grid (and its masked spare row), so nothing in the grid can cover it.
    sellItems.splice(sellItems.indexOf(this.sellAllButton), 1);
    sellItems.push(this.sellAllButton);
    this.sellLayer = scene.add.container(0, 0, sellItems);

    const area = { x: LEFT + 18, y: BODY_Y, width: W - 36, height: H - (BODY_Y - TOP) - 30 };
    this.animalsTab = new AnimalsTab(scene, area, opts.animals);
    this.pages = {
      animals: this.animalsTab,
      workers: (this.workersTab = new WorkersTab(scene, area, opts.workers)),
    };

    this.root = scene.add
      .container(0, 0, [
        frame,
        panel,
        titleBoard,
        title,
        ...Object.values(this.tabButtons),
        this.coinsText,
        close,
        divider,
        this.hint,
        ...(this.lastChanceBoard ? [this.lastChanceBoard] : []),
        this.lastChanceNote,
        this.sellLayer,
        this.pages.animals.layer,
        this.pages.workers.layer,
      ])
      .setDepth(DEPTH + 1)
      .setVisible(false);
    // (Esc is handled by the game scene, which closes the topmost window)
  }

  /** Which tab is showing (for the tutorial). */
  get currentTab(): MarketTab {
    return this.tab;
  }

  /** Screen area of a control, for the tutorial's highlight. */
  bounds(control: 'sellTab' | 'animalsTab' | 'workersTab' | 'hireAnalyst' | 'hireCollector' | 'teachFeed' | 'sellAll' | 'close'): Phaser.Geom.Rectangle {
    const obj = {
      sellTab: this.tabButtons.sell,
      animalsTab: this.tabButtons.animals,
      workersTab: this.tabButtons.workers,
      hireAnalyst: this.workersTab.analystHire,
      hireCollector: this.workersTab.collectorHire,
      teachFeed: this.workersTab.firstTeachFeed,
      sellAll: this.sellAllButton,
      close: this.closeButton,
    }[control];
    return obj.getBounds();
  }

  /** Screen area of the cows for sale on the Animals tab (for the tutorial), or null if none. */
  cowCardsBounds(): Phaser.Geom.Rectangle | null {
    return this.animalsTab.cowCardsBounds();
  }

  get isOpen(): boolean {
    return this.root.visible;
  }

  get stock(): readonly Product[] {
    return this.products;
  }

  /** Takes these products out of storage without selling them (e.g. handed to an event). */
  remove(products: readonly Product[]): void {
    const gone = new Set(products);
    for (let i = this.products.length - 1; i >= 0; i--) if (gone.has(this.products[i])) this.products.splice(i, 1);
    if (this.selected && gone.has(this.selected)) this.selected = null;
    this.opts.onProductsChange(this.products);
    if (this.isOpen) this.refresh();
  }

  add(product: Product): void {
    this.products.push(product);
    // with auto-sell on, it's sold as it comes in
    if (this.autoSellOn) {
      this.sellEverything(this.opts.autoSoldAt(product));
      return;
    }
    this.opts.onProductsChange(this.products);
    if (this.isOpen) this.refresh();
  }

  get autoSell(): boolean {
    return this.autoSellOn;
  }

  /**
   * Turns auto-sell on or off. Turning it on sells what is in storage now, shown at the check box (but not when a
   * saved game is put back: `sellNow` false).
   */
  setAutoSell(on: boolean, sellNow = true): void {
    this.autoSellOn = on;
    if (on && sellNow && this.products.length > 0) this.sellEverything(this.autoSellBox.getCenter());
    else if (this.isOpen) this.refresh();
  }

  /** Auto-sell: sells everything in storage (what an event is waiting for too), shown sold at `at`. */
  private sellEverything(at: { x: number; y: number }): void {
    const sold = this.products.splice(0);
    this.selected = null;
    this.opts.onSell(sold, at.x, at.y);
    this.opts.onProductsChange(this.products);
    if (this.isOpen) this.refresh();
  }

  open(tab: MarketTab = this.tab): void {
    this.dim.setVisible(true);
    this.root.setVisible(true);
    this.showTab(tab);
  }

  close(): void {
    this.animalsTab.hide();
    this.dim.setVisible(false);
    this.root.setVisible(false);
    const done = this.lastChance?.onDone;
    this.lastChance = null;
    this.lastChanceNote.setVisible(false);
    this.lastChanceBoard?.setVisible(false);
    done?.();
  }

  /** The rent's last chance: only the Sell tab, a red note of what is still owed; closing the window ends it. */
  private lastChance: { owed: () => number; onDone: () => void } | null = null;

  openLastChance(owed: () => number, onDone: () => void): void {
    this.lastChance = { owed, onDone };
    this.open('sell');
    this.refreshLastChance();
  }

  private refreshLastChance(): void {
    if (!this.lastChance) return;
    const left = this.lastChance.owed();
    this.lastChanceNote
      .setText(left > 0
        ? L(
            `LAST CHANCE: the rent is overdue. Sell from your stash: ${left} more coins needed, or the farm is lost when you close this.`,
            `ПОСЛЕДНИЙ ШАНС: аренда просрочена. Продайте что-нибудь со склада: нужно ещё ${left} ${plural(left, 'монета', 'монеты', 'монет')}, иначе, закрыв окно, вы потеряете ферму.`,
          )
        : L('Enough to pay the rent! Close this to pay it and keep the farm.', 'На аренду хватает! Закройте окно, чтобы заплатить и сохранить ферму.'))
      .setVisible(true);
    if (this.lastChanceBoard) {
      // clay: cream words on a felt plate, red while owed, green when the money is there
      this.lastChanceNote.setBackgroundColor('rgba(0,0,0,0)');
      this.lastChanceBoard
        .setDisplaySize(this.lastChanceNote.width + 16, this.lastChanceNote.height + 8)
        .setY(this.lastChanceNote.y + 4)
        .setTint(left > 0 ? 0xff8f7a : 0xb9d98f)
        .setVisible(true);
    } else this.lastChanceNote.setColor('#ffffff').setBackgroundColor(left > 0 ? '#a64232' : '#5d7a3a');
  }

  /**
   * The animals for sale were just replaced. If the player is looking at them, the cards change in front of
   * them: redraw, say so, and hold the Buy buttons for a moment so a click meant for the old animal doesn't
   * buy the new one.
   */
  animalsReplaced(): void {
    if (!this.isOpen) return;
    this.refresh();
    if (this.tab === 'animals') this.animalsTab.warnReplaced();
  }

  /** Redraws everything (e.g. after coins changed elsewhere). */
  refresh(): void {
    this.coinsText.setText(L(`Coins: ${this.opts.coins()}`, `Монеты: ${this.opts.coins()}`));
    for (const [t, b] of Object.entries(this.tabButtons)) {
      const active = t === this.tab;
      b.setBackgroundColor(active ? '#5b3a28' : '#e8dcc6').setColor(active ? '#f9dfbc' : '#3a2a22');
    }
    this.sellLayer.setVisible(this.tab === 'sell');
    for (const [key, page] of Object.entries(this.pages)) page.layer.setVisible(key === this.tab);
    if (this.tab !== 'animals') this.animalsTab.hide();
    if (this.tab === 'sell') this.refreshSell();
    else {
      const page = this.pages[this.tab];
      this.hint.setText(page.hint);
      this.placeHint(null);
      page.refresh();
    }
  }

  // --- Internals ------------------------------------------------------------

  /**
   * Puts the hint line at the bottom: across the window, or (Sell tab, with "Sell all" at the bottom right) in the
   * room left of the button, on two lines if it doesn't fit on one.
   */
  private placeHint(buttonLeft: number | null): void {
    if (buttonLeft === null) {
      this.hint.setX(LEFT + W / 2).setWordWrapWidth(null);
      return;
    }
    const room = buttonLeft - 16 - GRID_X;
    this.hint.setX(GRID_X + room / 2).setWordWrapWidth(room);
  }

  private showTab(tab: MarketTab): void {
    if (this.lastChance) tab = 'sell'; // last chance: selling only
    this.tab = tab;
    this.refresh();
  }

  /** Sells one product (a right-click on it). */
  private sell(product: Product): void {
    const index = this.products.indexOf(product);
    if (index < 0) return;
    const slot = this.slots.find((s) => s.product === product);
    const at = slot ? { x: slot.box.x + slot.icon.x, y: slot.box.y + slot.icon.y } : this.sellAllButton.getTopCenter();
    this.products.splice(index, 1);
    if (this.selected === product) this.selected = null;
    this.opts.onSell([product], at.x, at.y);
    this.opts.onProductsChange(this.products);
    this.refresh();
  }

  /** Sells everything currently shown (respects the Show: filter). */
  private sellAllShown(): void {
    const sold = this.visibleProducts();
    if (sold.length === 0) return;
    const gone = new Set(sold);
    for (let i = this.products.length - 1; i >= 0; i--) if (gone.has(this.products[i])) this.products.splice(i, 1);
    if (this.selected && gone.has(this.selected)) this.selected = null;
    this.scroll = 0;
    const from = this.sellAllButton.getTopCenter();
    this.opts.onSell(sold, from.x, from.y);
    this.opts.onProductsChange(this.products);
    this.refresh();
  }

  private select(product: Product): void {
    this.selected = product;
    this.refresh();
  }

  private setFilter(filter: Filter): void {
    this.filter = filter;
    this.scroll = 0;
    this.refresh();
  }

  /** Picks a sort; picking the active one again flips its direction. */
  private setSort(key: SortKey): void {
    if (key === this.sortKey) this.sortDesc = !this.sortDesc;
    else {
      this.sortKey = key;
      this.sortDesc = SORTS.find((o) => o.key === key)!.descByDefault;
    }
    this.scroll = 0;
    this.refresh();
  }

  /** Stored products after the type filter, in the chosen order. */
  private visibleProducts(): Product[] {
    const list = this.products.filter((p) => this.filter === 'all' || p.kind === this.filter);
    const compare: Record<SortKey, (a: Product, b: Product) => number> = {
      collected: (a, b) => a.id - b.id,
      animal: (a, b) => this.opts.nameOf(a.producerId).localeCompare(this.opts.nameOf(b.producerId), undefined, { numeric: true }),
      // Milk by fat (its price follows the fat; whole coins would tie), meat by its actual price.
      price: (a, b) =>
        a.kind === 'milk' && b.kind === 'milk' ? a.quality - b.quality : productPrice(a) - productPrice(b) || (a.kind === 'milk' ? -1 : b.kind === 'milk' ? 1 : 0),
    };
    const dir = this.sortDesc ? -1 : 1;
    // Ties keep collection order (oldest first).
    return list.sort((a, b) => dir * compare[this.sortKey](a, b) || a.id - b.id);
  }

  private styleChip(t: Phaser.GameObjects.Text, active: boolean): void {
    t.setBackgroundColor(active ? '#5b3a28' : '#e8dcc6').setColor(active ? '#f9dfbc' : '#3a2a22');
  }

  /** Whether the pointer is over the visible part of the grid. */
  private inGrid(p: Phaser.Input.Pointer): boolean {
    return p.worldX >= GRID_X - 3 && p.worldX <= GRID_X + GRID_W + 3 && p.worldY >= this.gridTop - 3 && p.worldY <= this.gridTop + VIEW_H + 3;
  }

  /** How far the grid can scroll for the products shown. */
  private get maxScroll(): number {
    const rows = Math.ceil(this.shown.length / COLS);
    return Math.max(0, rows * ROW_H - GAP - VIEW_H);
  }

  private scrollTo(y: number): void {
    const next = Phaser.Math.Clamp(y, 0, this.maxScroll);
    if (next === this.scroll) return;
    this.scroll = next;
    this.layoutGrid();
  }

  /** Scrolls so the thumb's top is at this y (dragging it, or clicking the track). */
  private scrollToThumbAt(y: number): void {
    const room = VIEW_H - this.scrollThumb.height;
    if (room <= 0) return;
    this.scrollTo(((y - this.gridTop) / room) * this.maxScroll);
  }

  /** Puts the slots where the scroll says and fills them with the products that are in view. */
  private layoutGrid(): void {
    this.scroll = Phaser.Math.Clamp(this.scroll, 0, this.maxScroll);
    const firstRow = Math.floor(this.scroll / ROW_H);
    const offset = this.scroll - firstRow * ROW_H;
    this.slots.forEach((slot, i) => {
      const row = Math.floor(i / COLS);
      const top = this.gridTop + row * ROW_H - offset;
      slot.box.setPosition(GRID_X + (i % COLS) * (SLOT_W + GAP), top);
      this.fillSlot(slot, this.shown[(firstRow + row) * COLS + (i % COLS)] ?? null);
      // The mask only hides slots: a slot scrolled out of view (the spare row lies over the Sell all button) must not
      // take clicks either, or it swallows them.
      const inView = top < this.gridTop + VIEW_H && top + SLOT_H > this.gridTop;
      if (slot.bg.input) slot.bg.input.enabled = inView && slot.product !== null;
    });
    // Scrollbar: only when there is more than fits; the thumb's size shows how much of the list is in view.
    const total = this.maxScroll + VIEW_H;
    const scrollable = this.maxScroll > 0;
    this.scrollTrack.setVisible(scrollable);
    this.scrollThumb.setVisible(scrollable);
    if (scrollable) {
      const h = Math.max(24, (VIEW_H * VIEW_H) / total);
      this.scrollThumb.setSize(6, h).setY(this.gridTop + (this.scroll / this.maxScroll) * (VIEW_H - h));
      this.scrollThumb.input!.hitArea.setSize(6, h);
    }
  }

  private fillSlot(slot: Slot, p: Product | null): void {
    slot.product = p;
    slot.box.setVisible(p !== null);
    if (!p) return;
    const isSelected = p === this.selected;
    // a product an event wants (the shaman's milk) has a gold frame and a pale gold fill
    const marked = this.opts.marked?.(p) ?? false;
    slot.fill = marked ? 0xfbecc4 : 0xfffdf8;
    slot.bg.setFillStyle(slot.fill);
    slot.bg.setStrokeStyle(isSelected || marked ? 3 : 2, isSelected ? 0xb5532b : marked ? 0xc89e51 : 0xddd1bd);
    slot.price.setText(String(productPrice(p)));
    // meat shows a steak as marbled as its class
    const steak = p.kind === 'meat' ? steakTexture(this.scene, p.quality) : 'milk';
    slot.icon.setTexture(steak).setScale(steak.startsWith('clay-marbling') ? 1.55 : 1.3);
    // milk shows its fat content, meat its class number (– for ordinary beef; the marbling score itself stays hidden),
    // each colored by how good it is (meat: by class)
    const cls = p.kind === 'meat' ? meatGrade(p.quality).cls : null;
    slot.quality
      .setText(p.kind === 'milk' ? fatText(p.quality) : cls === null ? '–' : String(cls))
      .setFontSize(p.kind === 'milk' ? 11 : 14) // the percent is wider: smaller, so it clears the carton
      .setColor(p.kind === 'milk' ? qualityColor(p.quality) : gradeColor(p.quality));
    slot.name.setText(truncate(this.opts.nameOf(p.producerId), 11));
  }

  private refreshSell(): void {
    const note = this.opts.markedNote?.();
    const how = L('Right-click an item to sell it', 'ПКМ (правая кнопка мыши) по товару — продать');
    this.hint.setText(note ? `${how} · ${note}` : how);
    this.refreshLastChance();
    const visible = this.visibleProducts();
    if (this.selected && !visible.includes(this.selected)) this.selected = null;
    // "Sell all" covers exactly what's shown.
    const what = this.filter === 'all' ? '' : ` ${this.filter}`;
    const worth = visible.reduce((sum, p) => sum + productPrice(p), 0);
    this.sellAllButton
      .setText(
        L(
          `Sell all${what} (${visible.length}) for ${worth} coins`,
          `Продать ${this.filter === 'milk' ? 'всё молоко' : this.filter === 'meat' ? 'всё мясо' : 'всё'} (${visible.length}) за ${worth} ${plural(worth, 'монету', 'монеты', 'монет')}`,
        ),
      )
      .setVisible(visible.length > 0);
    this.placeHint(this.sellAllButton.visible ? this.sellAllButton.x - this.sellAllButton.width : null);
    // too long for one line beside "Sell all": the note (the shaman's) goes on a line of its own
    if (note && this.hint.getWrappedText().length > 1) this.hint.setText(`${how}\n${note}`);
    for (const [key, b] of this.filterButtons) this.styleChip(b, key === this.filter);
    let sx = this.sortStartX;
    for (const o of SORTS) {
      const b = this.sortButtons.get(o.key)!;
      const active = o.key === this.sortKey;
      b.setText(active ? `${o.label} ${this.sortDesc ? '▼' : '▲'}` : o.label).setX(sx);
      this.styleChip(b, active);
      sx += b.width + 4;
    }
    this.autoSellBox.setFillStyle(this.autoSellOn ? 0x5b3a28 : 0xfffdf8);
    this.autoSellTick.setVisible(this.autoSellOn);
    this.empty
      .setText(
        this.products.length === 0
          ? this.autoSellOn
            ? L('Auto-sell is on: milk and meat are sold as soon as they reach storage.', 'Автопродажа включена: молоко и мясо продаются, как только попадают на склад.')
            : L('Nothing to sell yet.\nCollect milk in the pasture, or slaughter an animal for meat.', 'Пока нечего продавать.\nСоберите молоко на пастбище или забейте животное на мясо.')
          : L(`No ${this.filter} in storage.`, `На складе нет ${this.filter === 'milk' ? 'молока' : 'мяса'}.`),
      )
      .setVisible(visible.length === 0);

    this.shown = visible;
    this.layoutGrid();

  }

  private button(x: number, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const t = this.scene.add
      .text(x, y, label, {
        fontFamily: SERIF,
        fontSize: '18px',
        color: '#3a2a22',
        fontStyle: 'bold',
        backgroundColor: '#e8dcc6',
        padding: { x: 9, y: 3 },
      })
      .setInteractive({ useHandCursor: true });
    t.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
    return t;
  }
}

function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}
