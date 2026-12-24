import { L, LANG, RU, switchLang, type Lang } from '../lang';
import { CLAY_FONT, clayText, hasClayFont, type ClayText } from '../ui/clayText';
import { ClayBirch, hasClayBirches } from '../objects/ClayBirch';
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../config';
import { deleteSave, savedGames, type SaveData, type SaveSlot } from '../save';
import { cowTexture, createTextures } from '../textures';
import { css, PALETTE } from '../palette';
import { drawBirch } from '../objects/Birch';
import { BakedLayer, makeMeadow, paintMeadow } from '../objects/meadow';
import { seasonLook, seasonWeights, type SeasonLook, type SeasonName } from '../seasons';
import { currentDesign, hasArt, preloadArt, SeasonalImages, sizeArt, switchDesign } from '../art';
import { realToday } from '../calendar';
import { seedFromString } from '../genetics/rng';
import { START_PART_KEY, TUTORIAL_PARTS, type TutorialPart } from '../tutorial/parts';
import { DIFFICULTIES, difficultyLabel, type Difficulty } from '../difficulty';
import { AchievementsPanel } from '../ui/AchievementsPanel';

/** Anything in the main menu that can be hidden while the save picker shows. */
type MenuItem = { setVisible(visible: boolean): unknown };

const FONT = 'Arial, sans-serif';

/** What the game scene is started with. */
/** The die on the seed's button (and, smaller, in its note). */
const DIE_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M2.5 8.5 L8.5 2.5 L21.5 2.5 L15.5 8.5 Z" fill="#7c4c30" stroke="#3a2010" stroke-width="0.9" stroke-linejoin="round"/><path d="M15.5 8.5 L21.5 2.5 L21.5 15.5 L15.5 21.5 Z" fill="#40241a" stroke="#3a2010" stroke-width="0.9" stroke-linejoin="round"/><rect x="2.5" y="8.5" width="13" height="13" rx="1.2" fill="#5c351e" stroke="#3a2010" stroke-width="0.9"/><g fill="#f6e8cc"><circle cx="5.8" cy="11.8" r="1.35"/><circle cx="12.2" cy="11.8" r="1.35"/><circle cx="9" cy="15" r="1.35"/><circle cx="5.8" cy="18.2" r="1.35"/><circle cx="12.2" cy="18.2" r="1.35"/></g><ellipse cx="12" cy="5.5" rx="1.6" ry="0.95" transform="rotate(-20 12 5.5)" fill="#f6e8cc"/><g fill="#f6e8cc" opacity="0.85"><ellipse cx="17.2" cy="9.4" rx="0.7" ry="1.25" transform="rotate(45 17.2 9.4)"/><ellipse cx="18.5" cy="12" rx="0.7" ry="1.25" transform="rotate(45 18.5 12)"/><ellipse cx="19.8" cy="14.6" rx="0.7" ry="1.25" transform="rotate(45 19.8 14.6)"/></g></svg>`;
const DIE_SVG_SMALL = `<svg viewBox="0 0 24 24" width="15" height="15" class="menu-seed__inline-die" aria-hidden="true"><path d="M2.5 8.5 L8.5 2.5 L21.5 2.5 L15.5 8.5 Z" fill="#7c4c30" stroke="#3a2010" stroke-width="0.9" stroke-linejoin="round"/><path d="M15.5 8.5 L21.5 2.5 L21.5 15.5 L15.5 21.5 Z" fill="#40241a" stroke="#3a2010" stroke-width="0.9" stroke-linejoin="round"/><rect x="2.5" y="8.5" width="13" height="13" rx="1.2" fill="#5c351e" stroke="#3a2010" stroke-width="0.9"/><g fill="#f6e8cc"><circle cx="5.8" cy="11.8" r="1.35"/><circle cx="12.2" cy="11.8" r="1.35"/><circle cx="9" cy="15" r="1.35"/><circle cx="5.8" cy="18.2" r="1.35"/><circle cx="12.2" cy="18.2" r="1.35"/></g><ellipse cx="12" cy="5.5" rx="1.6" ry="0.95" transform="rotate(-20 12 5.5)" fill="#f6e8cc"/><g fill="#f6e8cc" opacity="0.85"><ellipse cx="17.2" cy="9.4" rx="0.7" ry="1.25" transform="rotate(45 17.2 9.4)"/><ellipse cx="18.5" cy="12" rx="0.7" ry="1.25" transform="rotate(45 18.5 12)"/><ellipse cx="19.8" cy="14.6" rx="0.7" ry="1.25" transform="rotate(45 19.8 14.6)"/></g></svg>`;

export interface GameStart {
  /** A tutorial part to play on a tutorial farm (a normal game if missing). */
  readonly tutorial?: TutorialPart;
  /** Carry on this saved game instead of starting a new farm. */
  readonly save?: SaveData;
  /** Seed for a new farm (which positions control which traits, the events…); random if missing. */
  readonly seed?: number;
  /** How hard a new farm is (milk and meat prices); hard if missing (tutorials). */
  readonly difficulty?: Difficulty;
}

/**
 * Main menu: the title over a quiet pasture, with Continue (if there is a
 * saved game), Start game and Tutorial.
 */
/** A random seed to suggest: a six-digit number, easy to read out and type. */
function suggestSeed(): string {
  return String(100000 + Math.floor(Math.random() * 900000));
}

export class MenuScene extends Phaser.Scene {
  private seedInput: HTMLInputElement | null = null;

  constructor() {
    super('Menu');
  }

  /** The painted art, loaded once for the whole game (see art.ts). */
  preload(): void {
    preloadArt(this);
    // the clay lettering (a bitmap font: mockups/clay/tools/make_font.py)
    const base = import.meta.env.BASE_URL ?? '/';
    if (!this.cache.bitmapFont.exists(CLAY_FONT)) this.load.bitmapFont(CLAY_FONT, `${base}art/clay-font.png`, `${base}art/clay-font.xml`);
    if (this.load.list.size > 0) this.loadingScreen();
  }

  /** While the pictures load: the rooster (blinking, in pairs) on the dark page, "Loading…" and a bar filling up. */
  private loadingScreen(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2 - 30;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const bird = this.textures.exists('rooster-sleep') ? this.add.image(cx, cy + 50, 'rooster-sleep').setOrigin(0.5, 1).setScale(2.6) : null;
    if (bird) parts.push(bird);
    const label = hasClayFont(this)
      ? this.add.bitmapText(cx, cy + 80, CLAY_FONT, L('Loading…', 'Загрузка…'), 22).setOrigin(0.5)
      : this.add.text(cx, cy + 80, L('Loading…', 'Загрузка…'), { fontFamily: 'Georgia, serif', fontSize: '20px', color: '#f9dfbc', fontStyle: 'bold' }).setOrigin(0.5);
    parts.push(label);
    // the bar: a dark groove with a golden roll of clay filling it (as on the DNA lab's log)
    const bw = 220;
    const bh = 12;
    const bx = cx - bw / 2;
    const by = cy + 102;
    const bar = this.add.graphics();
    parts.push(bar);
    const drawBar = (p: number) => {
      bar.clear();
      bar.fillStyle(0x1e100c).fillRoundedRect(bx, by, bw, bh, bh / 2);
      bar.fillStyle(0x3a2018).fillRoundedRect(bx + 1, by + 1.5, bw - 2, bh - 2, (bh - 2) / 2);
      const fw = Math.max(bh - 2, (bw - 4) * p);
      if (p > 0) {
        bar.fillStyle(0x9e6a24).fillRoundedRect(bx + 2, by + 2, fw, bh - 4, (bh - 4) / 2);
        bar.fillStyle(0xd9a03c).fillRoundedRect(bx + 2, by + 2, fw, bh - 5, (bh - 5) / 2);
        bar.fillStyle(0xf3cf74, 0.8).fillRoundedRect(bx + 4, by + 3, Math.max(0, fw - 4), 2, 1);
      }
    };
    drawBar(0);
    this.load.on('progress', drawBar);
    // asleep, as on the lab's roof: a slow sway from the feet and z-z-z rising from the head. Every timer and tween is
    // kept and stopped with the loading screen (one left over would touch a removed picture every frame)
    const timers: Phaser.Time.TimerEvent[] = [];
    const tweens: Phaser.Tweens.Tween[] = [];
    let done = false;
    if (bird) {
      bird.setAngle(-2);
      tweens.push(this.tweens.add({ targets: bird, angle: 2, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.InOut' }));
      let n = 0;
      const snore = () => {
        if (done || !bird.active) return;
        n = (n + 1) % 3;
        const hx = bird.x - bird.displayWidth * 0.3;
        const hy = bird.y - bird.displayHeight * 0.78;
        const size = 18 + n * 5;
        const z = hasClayFont(this)
          ? this.add.bitmapText(hx, hy, CLAY_FONT, 'z', size).setOrigin(0.5)
          : this.add.text(hx, hy, 'z', { fontFamily: 'Arial, sans-serif', fontSize: `${size}px`, color: '#f9dfbc', fontStyle: 'bold' }).setOrigin(0.5);
        z.setAlpha(0);
        parts.push(z);
        tweens.push(this.tweens.add({ targets: z, x: hx - 20 - n * 8, y: hy - 44, duration: 2000, ease: 'Sine.Out', onComplete: () => z.destroy() }));
        tweens.push(this.tweens.add({ targets: z, alpha: { from: 0, to: 1 }, duration: 400, yoyo: true, hold: 1100 }));
      };
      timers.push(this.time.addEvent({ delay: 900, loop: true, callback: snore }));
      snore();
    }
    this.load.once('complete', () => {
      done = true;
      this.load.off('progress', drawBar);
      for (const t of timers) t.remove();
      for (const t of tweens) t.remove();
      for (const p of parts) if (p.active) p.destroy();
    });
  }

  create(): void {
    // the handwriting of the name tags (loaded by index.html): fetched now, so it is ready when a farm starts
    void document.fonts?.load("15px 'Patrick Hand'");
    sizeArt(this);
    createTextures(this);
    // The canvas is RENDER_SCALE × larger than the game area: zoom so the game fills it, sharp.
    this.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
    // The menu shows the season of today's date (new games start on it).
    const today = realToday();
    const look = seasonLook(today.month, today.day);
    this.cameras.main.setBackgroundColor(css(look.grass));
    this.drawMeadow(look, seasonWeights(today.month, today.day));

    // A few animals grazing behind the title.
    const coats = ['brown', 'white-black', 'red', 'black-white', 'white', 'black'] as const;
    coats.forEach((coat, i) => {
      if (i === 2 || i === 3) return; // the middle stays clear under the buttons
      const x = 90 + i * 160 + Phaser.Math.Between(-30, 30);
      const y = i % 2 ? 520 : 470;
      const cow = this.add
        .image(x, y, cowTexture(this, coat, i === 2 ? 'male' : 'female'))
        .setScale(i === 2 ? 0.95 : 0.8)
        .setFlipX(i % 2 === 1)
        .setDepth(y);
      this.tweens.add({ targets: cow, x: x + Phaser.Math.Between(-40, 40), duration: 5000 + i * 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    });

    // the title: the user's clay letters (one picture), or the plain title in the painted design
    const titleKey = RU ? 'title-clay-ru' : 'title-clay';
    if (hasClayFont(this) && this.textures.exists(titleKey)) this.add.image(GAME_WIDTH / 2, RU ? 118 : 122, titleKey);
    else
      this.add
        .text(GAME_WIDTH / 2, 120, L('Cowolution', 'Пластилиновая корова'), { fontFamily: FONT, fontSize: RU ? '52px' : '64px', color: css(PALETTE.paper), fontStyle: 'bold' })
        .setOrigin(0.5)
        .setStroke(css(PALETTE.bar), 8);
    // Main view: just the buttons. With a saved game, Continue comes first and opens the save picker.
    const games = savedGames();
    const main: MenuItem[] = [];
    // one button under another (a little closer together with Continue, so the column still fits)
    const step = games.length ? 64 : 72;
    const top = games.length ? 236 : 262;
    if (games.length) main.push(this.button(GAME_WIDTH / 2, top, L('Continue', 'Продолжить'), '#4a3a2e', () => this.showSaves(main, games)));
    const start = games.length ? top + step : top;
    main.push(this.button(GAME_WIDTH / 2, start, games.length ? L('New game', 'Новая игра') : L('Start game', 'Начать игру'), '#c87a48', () => this.showDifficulty(main)));
    main.push(this.button(GAME_WIDTH / 2, start + step, L('Tutorial', 'Обучение'), '#c87a48', () => this.showTutorialParts(main)));
    main.push(this.button(GAME_WIDTH / 2, start + 2 * step, L('Achievements', 'Достижения'), '#c87a48', () => this.showAchievements(main)));
    // About: contacts and thanks
    main.push(this.button(GAME_WIDTH / 2, start + 3 * step, L('About', 'Об игре'), '#9aa678', () => this.showAbout(main)));
    main.push(...this.languageButtons(start + 4 * step));
    main.push(this.seedField());
    // the game's look: clay or the earlier painted design (switching reloads the page, which changes every picture)
    const design = currentDesign();
    main.push(
      this.button(152, GAME_HEIGHT - 44, design === 'clay' ? L('Design: Clay', 'Стиль: пластилин') : L('Design: Painted', 'Стиль: рисунок'), '#9aa678', () => switchDesign(design === 'clay' ? 'painted' : 'clay'), design === 'clay' ? L('Switch to the painted look', 'Сменить на рисунок') : L('Switch to the clay look', 'Сменить на пластилин'), 280),
    );


    // the authors, small in the lower-right corner
    const credit = this.add
      .text(GAME_WIDTH - 12, GAME_HEIGHT - 10, L('Dmitry Biba & Vasilisa Kovaleva\nBioMolText 2026', 'Дмитрий Биба и Василиса Ковалева\nБиоМолТекст 2026'), {
        // the handwriting of the help and the notebook (Neucha in Russian)
        fontFamily: "'Patrick Hand', 'Comic Sans MS', cursive",
        fontSize: '16px',
        color: '#3a2a22',
        align: 'right',
        lineSpacing: 2,
      })
      .setOrigin(1, 1)
      .setShadow(0, 0, 'rgba(255, 250, 240, 0.95)', 4)
      .setDepth(1000);
    // if the handwriting arrives after the text was drawn, draw it again with it
    void document.fonts?.load("16px 'Patrick Hand'", L('Dmitry', 'Дмитрий')).then(() => credit.active && credit.updateText());

    // Going on to a tutorial part that needs a fresh farm (see GameScene.startTutorial): start it right away.
    let startPart: string | null = null;
    try {
      startPart = sessionStorage.getItem(START_PART_KEY);
      sessionStorage.removeItem(START_PART_KEY);
    } catch {
      // storage blocked: just show the menu
    }
    const part = TUTORIAL_PARTS.find((p) => p.id === startPart);
    if (part) {
      this.time.delayedCall(0, () => this.begin(part.id));
      return;
    }
    // Enter: carry on the most recent save (or start a game).
    this.input.keyboard?.once('keydown-ENTER', () => (games.length ? this.continueGame(games[0].save) : this.showDifficulty(main)));
  }

  /** About: the contacts and the playtesters' thanks, on a clay slab, and Back. */
  private showAbout(main: MenuItem[]): void {
    for (const b of main) b.setVisible(false);
    const parts: Phaser.GameObjects.GameObject[] = [];
    const w = 440;
    const h = 252; // fits five playtesters
    const x0 = GAME_WIDTH / 2 - w / 2;
    const y0 = 196;
    const clay = currentDesign() === 'clay' && this.textures.exists('clay-cream');
    if (clay) {
      // the windows' cream clay slab with a brown felt rim (as the notebook and the newspaper)
      const slab = this.add.tileSprite(GAME_WIDTH / 2, y0 + h / 2, w, h, 'clay-cream').setTileScale(0.5).setDepth(1000);
      const shape = this.make.graphics({}, false).fillStyle(0xffffff).fillRoundedRect(x0, y0, w, h, 20);
      slab.setMask(shape.createGeometryMask());
      const rim = this.add.graphics().setDepth(1000);
      rim.lineStyle(5, 0x684036).strokeRoundedRect(x0, y0, w, h, 20);
      parts.push(slab, rim, shape);
    } else {
      const panel = this.add.graphics().setDepth(1000);
      panel.fillStyle(PALETTE.paper).fillRoundedRect(x0, y0, w, h, 18);
      panel.lineStyle(3, PALETTE.paperLine).strokeRoundedRect(x0, y0, w, h, 18);
      parts.push(panel);
    }
    const hand = clay ? "'Patrick Hand', Georgia, serif" : FONT;
    const ink = clay ? '#5a3424' : css(PALETTE.ink);
    const line = (y: number, text: string, size: number, bold = false) =>
      this.add
        .text(GAME_WIDTH / 2, y, text, { fontFamily: hand, fontSize: `${size}px`, color: ink, fontStyle: bold ? 'bold' : 'normal', align: 'center' })
        .setOrigin(0.5)
        .setDepth(1001);
    parts.push(line(y0 + 26, L('Contacts:', 'Контакты:'), 20, true));
    [[L('Dmitry Biba', 'Дмитрий Биба'), 'Dmitry.Biba@mail.ru'], [L('Vasilisa Kovaleva', 'Василиса Ковалева'), 'Vasilisa.Kovaliova@gmail.com']].forEach(([who, mail], i) => {
      const t = line(y0 + 50 + i * 22, `${who}: ${mail}`, 19).setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor('#a0522d'));
      t.on('pointerout', () => t.setColor(ink));
      t.on('pointerdown', () => window.open(`mailto:${mail}`, '_blank'));
      parts.push(t);
    });
    parts.push(line(y0 + 104, L('Thanks for playtesting', 'Спасибо за тестирование'), 20, true));
    [L('Andrey Biba', 'Андрей Биба'), L('Olesya Biba', 'Олеся Биба'), L('Polina Ermilova', 'Полина Ермилова'), L('Roman Soldatov', 'Роман Солдатов'), L('Anastasia Volchok', 'Анастасия Волчок')].forEach((who, i) => parts.push(line(y0 + 128 + i * 22, who, 19)));
    parts.push(
      this.button(GAME_WIDTH / 2, y0 + h + 40, L('Back', 'Назад'), '#9aa678', () => {
        for (const p of parts) p.destroy();
        for (const b of main) b.setVisible(true);
      }, undefined, 160).setDepth(1001),
    );
  }

  /** Achievements: the ones earned and the rest, what each is for, saving them to a file and loading them back. */
  private showAchievements(main: MenuItem[]): void {
    for (const b of main) b.setVisible(false);
    const panel = new AchievementsPanel(() => {
      dom.destroy();
      for (const b of main) b.setVisible(true);
    });
    const dom = this.add.dom(0, 0, panel.el).setOrigin(0).setDepth(2000);
  }

  /** New game: pick the level (B.Sc., M.Sc., Ph.D.: how much is known at the start), or Back. */
  private showDifficulty(main: MenuItem[]): void {
    for (const b of main) b.setVisible(false);
    // the seed box stays: the farm's seed is picked together with its difficulty
    const seedBox = main.find((m) => m instanceof Phaser.GameObjects.DOMElement);
    seedBox?.setVisible(true);
    const picker: Phaser.GameObjects.Container[] = [];
    DIFFICULTIES.forEach((d, i) => {
      picker.push(this.button(GAME_WIDTH / 2, 250 + i * 76, d.label, '#c87a48', () => this.begin(undefined, d.id), d.blurb, 380).setDepth(1000));
    });
    picker.push(
      this.button(GAME_WIDTH / 2, 250 + DIFFICULTIES.length * 76 + 4, L('Back', 'Назад'), '#9aa678', () => {
        for (const b of picker) b.destroy();
        for (const b of main) b.setVisible(true);
      }, undefined, 160).setDepth(1000),
    );
  }

  /** Tutorial: one button per part (each starts a tutorial farm at that part), and Back. */
  private showTutorialParts(main: MenuItem[]): void {
    for (const b of main) b.setVisible(false);
    const picker: Phaser.GameObjects.Container[] = [];
    TUTORIAL_PARTS.forEach((part, i) => {
      picker.push(this.button(GAME_WIDTH / 2, 236 + i * 74, `${i + 1}. ${part.title}`, '#c87a48', () => this.begin(part.id), part.blurb, 420).setDepth(1000));
    });
    picker.push(
      this.button(GAME_WIDTH / 2, 236 + TUTORIAL_PARTS.length * 74 + 4, L('Back', 'Назад'), '#9aa678', () => {
        for (const b of picker) b.destroy();
        for (const b of main) b.setVisible(true);
      }, undefined, 160).setDepth(1000),
    );
  }

  /** Continue: one button per saved game (most recent first), each with its date, and Back. */
  private showSaves(main: MenuItem[], games: { slot: SaveSlot; save: SaveData }[]): void {
    for (const b of main) b.setVisible(false);
    const picker: Phaser.GameObjects.Container[] = [];
    const close = () => {
      for (const b of picker) b.destroy();
      picker.length = 0;
    };
    games.forEach((g, i) => {
      const y = 240 + i * 82;
      const name = g.slot === 'auto' ? L('Autosave', 'Автосохранение') : L('Your save', 'Ваше сохранение');
      picker.push(this.button(GAME_WIDTH / 2, y, name, '#4a3a2e', () => this.continueGame(g.save), `${g.save.date} · ${difficultyLabel(g.save.difficulty)}`));
      // ✕ next to it: delete this save (asks first)
      picker.push(
        this.roundButton(GAME_WIDTH / 2 + 170 + 30, y, '✕', L(`Delete ${name.toLowerCase()}`, `Удалить ${name.toLowerCase()}`), () => {
          close();
          this.confirmDelete(main, games, g, name);
        }),
      );
    });
    const back = () => {
      close();
      for (const b of main) b.setVisible(true);
    };
    picker.push(this.button(GAME_WIDTH / 2, 240 + games.length * 82 + 4, L('Back', 'Назад'), '#9aa678', back, undefined, 160));
  }

  /** "Delete this save?" with Delete / Cancel; deleting can't be undone. */
  private confirmDelete(
    main: MenuItem[],
    games: { slot: SaveSlot; save: SaveData }[],
    g: { slot: SaveSlot; save: SaveData },
    name: string,
  ): void {
    const parts: Phaser.GameObjects.GameObject[] = [];
    const panel = this.add.graphics();
    panel.fillStyle(PALETTE.paper).fillRoundedRect(GAME_WIDTH / 2 - 210, 205, 420, 170, 18);
    panel.lineStyle(3, PALETTE.paperLine).strokeRoundedRect(GAME_WIDTH / 2 - 210, 205, 420, 170, 18);
    parts.push(panel);
    parts.push(
      this.add
        .text(GAME_WIDTH / 2, 240, L(`Delete ${name.toLowerCase()}?`, `Удалить ${name.toLowerCase()}?`), { fontFamily: FONT, fontSize: '22px', color: css(PALETTE.ink), fontStyle: 'bold' })
        .setOrigin(0.5),
      this.add
        .text(GAME_WIDTH / 2, 272, `${g.save.date}\n${L("This can't be undone.", 'Это нельзя отменить.')}`, { fontFamily: FONT, fontSize: '14px', color: css(PALETTE.ink), align: 'center' })
        .setOrigin(0.5),
    );
    const done = () => parts.forEach((p) => p.destroy());
    parts.push(
      this.button(GAME_WIDTH / 2 - 85, 335, L('Delete', 'Удалить'), '#c0503a', () => {
        deleteSave(g.slot);
        done();
        const left = games.filter((x) => x !== g);
        // No saves left: back to a fresh menu (without Continue); otherwise back to the picker.
        if (left.length) this.showSaves(main, left);
        else this.scene.restart();
      }, undefined, 150),
      this.button(GAME_WIDTH / 2 + 85, 335, L('Cancel', 'Отмена'), '#9aa678', () => {
        done();
        this.showSaves(main, games);
      }, undefined, 150),
    );
  }

  /** A small round button with a symbol and a tooltip-like label underneath on hover. */
  private roundButton(x: number, y: number, symbol: string, tip: string, onClick: () => void): Phaser.GameObjects.Container {
    const r = 20;
    const g = this.add.graphics();
    const draw = (hover: boolean) => {
      g.clear();
      g.fillStyle(0x8a3a2a).fillCircle(0, 3, r);
      g.fillStyle(hover ? 0xd8664c : 0xc0503a).fillCircle(0, 0, r);
    };
    draw(false);
    const t = this.add.text(0, 0, symbol, { fontFamily: FONT, fontSize: '18px', color: '#fbf7f0', fontStyle: 'bold' }).setOrigin(0.5);
    const label = this.add
      .text(0, r + 10, tip, { fontFamily: FONT, fontSize: '12px', color: '#fbf7f0', backgroundColor: '#3e3632', padding: { x: 6, y: 3 } })
      .setOrigin(0.5, 0)
      .setVisible(false);
    const button = this.add.container(x, y, [g, t, label]).setSize(r * 2, r * 2).setInteractive({ useHandCursor: true });
    button.on('pointerover', () => {
      draw(true);
      label.setVisible(true);
    });
    button.on('pointerout', () => {
      draw(false);
      label.setVisible(false);
    });
    button.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
    return button;
  }

  /** The same meadow as the farm: grass tufts, warm wildflowers, two birches. */
  private drawMeadow(look: SeasonLook, weights: Record<SeasonName, number>): void {
    if (hasArt('ground-spring')) {
      // the painted field and birches, in today's season (only today's season's picture is loaded: see art.ts)
      const keys = (p: string) => ({ spring: `${p}-spring`, summer: `${p}-summer`, autumn: `${p}-autumn`, winter: `${p}-winter` });
      const ground = new SeasonalImages(this, 0, 0, keys('ground'), -10);
      ground.each((img) => img.setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT));
      ground.set(weights);
      for (const [x, y, k] of [[60, 420, 0.95], [905, 410, 0.85]] as const) {
        if (hasClayBirches(this)) {
          new ClayBirch(this, x, y, k, y).set(weights);
          continue;
        }
        const b = new SeasonalImages(this, x, y, keys('birch'), y, true, 'birch-bare');
        b.each((img) => img.setOrigin(76 / 150, 320 / 330).setScale(k));
        b.set(weights);
      }
      return;
    }
    const layout = makeMeadow(GAME_WIDTH, GAME_HEIGHT, 0, 120, 110);
    new BakedLayer(this, 0, 0, GAME_WIDTH, GAME_HEIGHT, -10).paint((g) => paintMeadow(g, look, layout, GAME_WIDTH, GAME_HEIGHT));
    drawBirch(this, 60, 420, 0.95, 1, look);
    drawBirch(this, 905, 410, 0.85, 2, look);
  }

  /**
   * A small "Seed [______] 🎲 ?" box in the top-right corner. The seed sets up a new farm (which positions control
   * which traits, the yearly events…): the same seed gives the same farm. It starts with a random suggestion; any
   * text works. "?" opens a short note on what it is for.
   */
  private seedField(): Phaser.GameObjects.DOMElement {
    const wrapper = document.createElement('div'); // Phaser sets `display` on the element it shows
    const el = document.createElement('div');
    el.className = 'menu-seed';
    el.innerHTML = L(
      `
      <div class="menu-seed__row">
        <span>Seed</span>
        <input type="text" maxlength="24" autocomplete="off" spellcheck="false" aria-label="Seed for a new farm" />
        <button type="button" class="menu-seed__dice" title="Suggest another random seed" aria-label="Suggest another random seed">${DIE_SVG}</button>
        <button type="button" class="menu-seed__help" title="What is this?" aria-expanded="false">?</button>
      </div>
      <div class="menu-seed__info" hidden>
        <b>The seed sets up a new farm</b>: which DNA positions control which traits, what each base does there,
        and the yearly events.
        <p>Every farm is a different genetics puzzle. The <b>same seed always builds the same farm</b>, so you can
        replay a farm you liked, try the same puzzle again after a bad start, or give a friend your seed so you both
        solve the same genes and compare notes.</p>
        <p>A random seed is suggested each time (${DIE_SVG_SMALL} for another), and any word works too. Don't care? Just leave it.
        During a game, its seed is shown in the bottom-right corner, next to the save button.</p>
      </div>`,
      `
      <div class="menu-seed__row">
        <span>Сид</span>
        <input type="text" maxlength="24" autocomplete="off" spellcheck="false" aria-label="Сид новой фермы" />
        <button type="button" class="menu-seed__dice" title="Предложить другой случайный сид" aria-label="Предложить другой случайный сид">${DIE_SVG}</button>
        <button type="button" class="menu-seed__help" title="Что это?" aria-expanded="false">?</button>
      </div>
      <div class="menu-seed__info" hidden>
        <b>Сид задаёт новую ферму</b>: какие позиции ДНК управляют какими признаками, что там делает каждый нуклеотид
        и какие события случаются за год.
        <p>Каждая ферма — отдельная генетическая головоломка. <b>Один и тот же сид всегда строит одну и ту же ферму</b>:
        можно переиграть понравившуюся ферму, попробовать ту же головоломку после неудачного начала или дать сид другу,
        чтобы разгадывать одни и те же гены и сравнивать записи.</p>
        <p>Каждый раз предлагается случайный сид (${DIE_SVG_SMALL} — другой), подойдёт и любое слово. Не важно? Просто оставьте как есть.
        Во время игры её сид показан в правом нижнем углу, рядом с кнопкой сохранения.</p>
      </div>`,
    );
    wrapper.appendChild(el);
    this.seedInput = el.querySelector('input')!;
    // A `?seed=...` in the address is suggested first (to share a farm as a link).
    this.seedInput.value = new URLSearchParams(window.location.search).get('seed') ?? suggestSeed();
    el.querySelector('.menu-seed__dice')!.addEventListener('click', () => (this.seedInput!.value = suggestSeed()));
    const dom = this.add.dom(GAME_WIDTH - 12, 12, wrapper).setOrigin(1, 0);
    const help = el.querySelector<HTMLButtonElement>('.menu-seed__help')!;
    const info = el.querySelector<HTMLElement>('.menu-seed__info')!;
    const showInfo = (show: boolean) => {
      if (info.hidden === !show) return; // nothing changes (most clicks: the note is already shut)
      info.hidden = !show;
      help.setAttribute('aria-expanded', String(show));
      help.classList.toggle('is-open', show);
      // the box grew or shrank: keep its right edge in the corner (not while hidden: it would measure 0 and, shown
      // again, sit half off the screen; a box just shown again isn't laid out until the next frame either)
      if (dom.visible && wrapper.offsetWidth > 0) dom.updateSize();
    };
    help.addEventListener('click', () => showInfo(info.hidden !== false));
    el.addEventListener('keydown', (e) => {
      e.stopPropagation(); // typing doesn't trigger the menu's Enter
      if (e.key === 'Escape') showInfo(false);
      if (e.key === 'Enter' && e.target === this.seedInput) this.begin();
    });
    // A click anywhere else closes the note.
    this.input.on('pointerdown', () => showInfo(false));
    // Keep the box's right edge in the corner whatever happened while it was hidden (its size is only known once it
    // is laid out): every frame, re-measure if it is shown and its real size differs from the one it is placed by.
    this.events.on('postupdate', () => {
      if (dom.visible && wrapper.offsetWidth > 0 && (wrapper.offsetWidth !== dom.width || wrapper.offsetHeight !== dom.height)) dom.updateSize();
    });
    return dom;
  }


  private begin(tutorial?: TutorialPart, difficulty?: Difficulty): void {
    const text = this.seedInput?.value.trim();
    const data: GameStart = { tutorial, seed: text ? seedFromString(text) : undefined, difficulty };
    this.scene.start('Game', data);
  }

  private continueGame(save: SaveData): void {
    const data: GameStart = { save };
    this.scene.start('Game', data);
  }

  /** A rounded storybook button: a soft pill with a darker lip underneath, and an optional small second line. */
  /**
   * The language: two half-width buttons, «Рус» and «Eng», side by side under About. The current one is lit (a cream
   * rim, full colour), the other dimmed; clicking the other moves the light to it, then the game reloads in it.
   */
  private languageButtons(y: number): Phaser.GameObjects.Container[] {
    const w = 124; // two of them and the gap between are as wide as a menu button (260)
    const langs: { lang: Lang; label: string; x: number }[] = [
      { lang: 'ru', label: 'Рус', x: GAME_WIDTH / 2 - 68 },
      { lang: 'en', label: 'Eng', x: GAME_WIDTH / 2 + 68 },
    ];
    const rim = this.add.graphics().setDepth(1000);
    const buttons = langs.map((o) =>
      this.button(o.x, y, o.label, '#9aa678', () => {
        if (o.lang === LANG) return;
        mark(o.lang);
        this.time.delayedCall(150, () => switchLang(o.lang));
      }, undefined, w).setDepth(1000),
    );
    const mark = (lang: Lang) => {
      langs.forEach((o, i) => buttons[i].setAlpha(o.lang === lang ? 1 : 0.55));
      const o = langs.find((l) => l.lang === lang)!;
      rim.clear().lineStyle(3, 0xf9dfbc, 0.95).strokeRoundedRect(o.x - w / 2 - 4, y - 25 - 4, w + 8, 58, 14);
    };
    mark(LANG);
    // the rim hides and shows with the buttons (the main view's items are hidden while a sub-view is open)
    const show = buttons[0].setVisible.bind(buttons[0]);
    buttons[0].setVisible = (v: boolean) => {
      rim.setVisible(v);
      return show(v);
    };
    return buttons;
  }

  private button(
    x: number,
    y: number,
    label: string,
    color: string,
    onClick: () => void,
    sub?: string,
    w = sub ? 340 : 260,
  ): Phaser.GameObjects.Container {
    const h = sub ? 62 : 50;
    // a clay plate (felt, like the icon tiles) with cream serif lettering; the drawn button if the art is missing
    let g: Phaser.GameObjects.GameObject;
    if (this.textures.exists('board-menu')) {
      g = this.add.image(0, 0, sub || w > 300 ? 'board-menu' : 'board-menu-short').setDisplaySize(w, h);
    } else {
      const fill = Phaser.Display.Color.HexStringToColor(color).color;
      const lip = Phaser.Display.Color.IntegerToColor(fill).darken(18).color;
      const gg = this.add.graphics();
      gg.fillStyle(lip).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 18);
      gg.fillStyle(fill).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
      g = gg;
    }
    const t = clayText(this, 0, sub ? -10 : 0, label, sub ? 22 : 26, { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: sub ? '22px' : '26px', color: '#f9dfbc', fontStyle: 'bold' }).setOrigin(0.5);
    const parts: Phaser.GameObjects.GameObject[] = [g, t];
    // words wider than the plate (a long description, a long word in Russian) shrink to fit inside it
    const fit = (o: ClayText) => {
      const room = w - 28;
      if (o.displayWidth > room) o.setScale((o.scaleX * room) / o.displayWidth);
      return o;
    };
    fit(t);
    if (sub) parts.push(fit(clayText(this, 0, 15, sub, 12, { fontFamily: FONT, fontSize: '13px', color: '#f0dec4' }).setOrigin(0.5)));
    const button = this.add.container(x, y, parts).setSize(w, h).setInteractive({ useHandCursor: true });
    const board = g instanceof Phaser.GameObjects.Image ? g : null;
    button.on('pointerover', () => { button.setScale(1.04); board?.setTint(0xffe6c8); });
    button.on('pointerout', () => { button.setScale(1); board?.clearTint(); });
    button.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && onClick());
    return button;
  }
}
