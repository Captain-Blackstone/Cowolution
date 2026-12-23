import Phaser from 'phaser';
import { ANIMALS_ON_OFFER, HUD_DEPTH, MAX_NAME_LENGTH } from '../config';
import type { Genotype } from '../genetics/genome';
import type { Phenotype } from '../genetics/traits';
import { drawnSize, type Animal, type Sex } from '../objects/Animal';
import { cowTexture } from '../textures';
import { L, plural } from '../lang';
import { MARKET_FONT, marketButton, type MarketPage, type PageArea } from './marketKit';

/** An adult animal for sale. Its genotype is hidden; only what you can see is shown. */
export interface AnimalOffer {
  readonly id: number;
  readonly sex: Sex;
  readonly genotype: Genotype;
  readonly phenotype: Phenotype;
  /** Age in days. */
  readonly ageDays: number;
  readonly price: number;
  sold: boolean;
}

export interface AnimalsTabOptions {
  offers(): readonly AnimalOffer[];
  daysUntilNewOffers(): number;
  /** Try to buy; returns the animal now in the pasture, or null if the player can't afford it. */
  onBuy(offer: AnimalOffer): Animal | null;
  /** Its breed (from its genes: a hint at what it is good at). */
  breed(offer: AnimalOffer): { name: string; male?: string; known: string };
  /** Whether another animal (in the herd or gone) already goes by this name. */
  nameTaken(name: string, animal: Animal): boolean;
}

interface Card {
  image: Phaser.GameObjects.Image;
  /** The breed and sex ("Yaroslavl cow"); pointing at it shows what the breed is known for. */
  title: Phaser.GameObjects.Text;
  /** What the animal's breed is known for (a hint at its strengths), shown in a note over the title. */
  known: string;
  info: Phaser.GameObjects.Text;
  price: Phaser.GameObjects.Text;
  buy: Phaser.GameObjects.Text;
  sold: Phaser.GameObjects.Text;
  bg: Phaser.GameObjects.Rectangle;
  /** Top-left corner and width of the card, for placing the name box. */
  x: number;
  y: number;
  w: number;
  offer: AnimalOffer | null;
}

/** How long the Buy buttons wait after the animals change in front of the player. */
const BUY_LOCK_MS = 1500;
/** The breed note: room between its words and its edge, and the least room between it and the card's edge. */
const NOTE_PAD = 6;
const NOTE_MARGIN = 4;

/** Market page selling a few adult cows and bulls; the offers change every few days (OFFER_DAYS). */
export class AnimalsTab implements MarketPage {
  readonly layer: Phaser.GameObjects.Container;
  readonly hint = '';
  private readonly cards: Card[] = [];
  private readonly footer: Phaser.GameObjects.Text;
  private readonly message: Phaser.GameObjects.Text;
  /** The note with what a breed is known for, under the title the pointer is on (one for all the cards). */
  private readonly note: Phaser.GameObjects.Text;
  /** The card whose note is showing, or null. */
  private noteCard: Card | null = null;
  /** Buying waits until then (performance.now() ms) after the animals were replaced in front of the player. */
  private lockedUntil = 0;
  private messageTimer: number | undefined;
  /** Name box shown on the card of an animal just bought (HTML, so typing works naturally). */
  private readonly nameBox: Phaser.GameObjects.DOMElement;
  private readonly nameInput: HTMLInputElement;
  private naming: { card: Card; offer: AnimalOffer; animal: Animal } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    area: PageArea,
    private readonly opts: AnimalsTabOptions,
  ) {
    const items: Phaser.GameObjects.GameObject[] = [];
    const gap = 12;
    const cardW = (area.width - gap * (ANIMALS_ON_OFFER - 1)) / ANIMALS_ON_OFFER;
    const cardH = 270;
    for (let i = 0; i < ANIMALS_ON_OFFER; i++) {
      const x = area.x + i * (cardW + gap);
      const y = area.y + 6;
      const bg = scene.add.rectangle(x, y, cardW, cardH, 0xfaf6ed).setOrigin(0).setStrokeStyle(2, 0xcac4b9);
      const stage = scene.add.rectangle(x + 10, y + 10, cardW - 20, 110, 0xfaf6ed).setOrigin(0);
      const card: Card = {
        image: scene.add.image(x + cardW / 2, y + 100, 'milk').setOrigin(0.5, 0.9),
        title: scene.add
          .text(x + 14, y + 126, '', { fontFamily: MARKET_FONT, fontSize: '19px', color: '#3e3733', fontStyle: 'bold' })
          .setInteractive({ cursor: 'help' }),
        known: '',
        // a line lower than right under the title: the breed note shows there (the coat is seen in the picture)
        info: scene.add.text(x + 14, y + 175, '', { fontFamily: MARKET_FONT, fontSize: '14px', color: '#514843', lineSpacing: 2 }),
        price: scene.add.text(x + 14, y + 228, '', { fontFamily: MARKET_FONT, fontSize: '18px', color: '#3e3733', fontStyle: 'bold' }),
        buy: marketButton(scene, x + cardW - 14, y + 226, L(' Buy ', ' Купить '), () => this.buy(card), true).setOrigin(1, 0),
        sold: scene.add
          .text(x + cardW / 2, y + 66, L('SOLD', 'ПРОДАНО'), { fontFamily: MARKET_FONT, fontSize: '30px', color: '#b8422e', fontStyle: 'bold' })
          .setOrigin(0.5)
          .setAngle(-12)
          .setStroke('#faf6ed', 5),
        bg,
        x,
        y,
        w: cardW,
        offer: null,
      };
      // What the breed is known for shows while the mouse is on the title; a finger taps the title to show or hide it.
      card.title.on('pointerover', (p: Phaser.Input.Pointer) => !p.wasTouch && this.showNote(card));
      card.title.on('pointerout', (p: Phaser.Input.Pointer) => !p.wasTouch && this.hideNote());
      card.title.on('pointerdown', (p: Phaser.Input.Pointer) => p.wasTouch && (this.noteCard === card ? this.hideNote() : this.showNote(card)));
      this.cards.push(card);
      items.push(bg, stage, card.image, card.title, card.info, card.price, card.buy, card.sold);
    }
    this.message = scene.add
      .text(area.x + area.width / 2, area.y + cardH + 20, '', { fontFamily: MARKET_FONT, fontSize: '14px', color: '#b8422e', fontStyle: 'bold' })
      .setOrigin(0.5, 0);
    this.footer = scene.add
      .text(area.x + area.width / 2, area.y + cardH + 46, '', { fontFamily: MARKET_FONT, fontSize: '14px', color: '#514843' })
      .setOrigin(0.5, 0);
    // one line, in the free line under the title: the longest notes take almost the card's whole width
    this.note = scene.add
      .text(0, 0, '', {
        fontFamily: MARKET_FONT,
        fontSize: '12px',
        color: '#f9dfbc',
        fontStyle: 'italic',
        backgroundColor: '#5b3a28',
        padding: { x: NOTE_PAD, y: 4 },
        wordWrap: { width: cardW - 2 * NOTE_MARGIN - 2 * NOTE_PAD },
      })
      .setVisible(false);
    // a tap anywhere else puts the note away
    scene.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.noteCard && !over.includes(this.noteCard.title)) this.hideNote();
    });
    items.push(this.message, this.footer, this.note); // the note last, over the cards
    this.layer = scene.add.container(0, 0, items);

    const box = document.createElement('div');
    box.className = 'buy-name';
    box.innerHTML = `<input type="text" maxlength="${MAX_NAME_LENGTH}" autocomplete="off" /><button type="button">OK</button>`;
    this.nameInput = box.querySelector('input')!;
    // The name is set as it is typed, so closing the market or clicking away keeps it.
    // A name another animal already has is not kept.
    this.nameInput.addEventListener('input', () => {
      if (!this.naming) return;
      const free = this.checkName();
      this.naming.animal.setNickname(free ? this.nameInput.value : null);
    });
    box.querySelector('button')!.addEventListener('click', () => this.finishNaming());
    box.addEventListener('keydown', (e) => {
      e.stopPropagation(); // keep typing away from the game's hotkeys
      if (e.key === 'Enter') this.finishNaming();
    });
    box.addEventListener('keyup', (e) => e.stopPropagation());
    // Phaser sets `display` on the element it shows, so the flex row sits in a plain wrapper.
    const wrapper = document.createElement('div');
    wrapper.appendChild(box);
    this.nameBox = scene.add.dom(0, 0, wrapper).setOrigin(0).setDepth(HUD_DEPTH + 25).setVisible(false);
  }

  refresh(): void {
    const offers = this.opts.offers();
    this.cards.forEach((card, i) => {
      const offer = offers[i] ?? null;
      card.offer = offer;
      const visible = offer !== null;
      for (const o of [card.image, card.title, card.info, card.price]) o.setVisible(visible);
      card.buy.setVisible(visible && !offer.sold);
      card.sold.setVisible(visible && offer.sold);
      if (!offer) return;
      const p = offer.phenotype;
      card.image.setTexture(cowTexture(this.scene, p.coatColor, offer.sex)).setScale(1.3 * drawnSize(p.bodySize));
      // its breed (a hint at what it is good at), e.g. "Yaroslavl cow", with "known for rich, fatty milk" on pointing at it
      const breed = this.opts.breed(offer);
      card.title
        .setText(
          L(
            `${breed.name} ${offer.sex === 'female' ? 'cow' : 'bull'}`,
            offer.sex === 'female' ? `${breed.name} корова` : `${breed.male ?? breed.name} бык`,
          ),
        )
        .setFontSize(19);
      const room = card.w - 28;
      for (let size = 18; card.title.width > room && size >= 13; size--) card.title.setFontSize(size);
      card.known = breed.known;
      const size = p.bodySize < 0.92 ? L('small', 'лёгкий') : p.bodySize > 1.08 ? L('large', 'тяжёлый') : L('medium', 'средний');
      card.info.setText(
        L(
          `Size: ${size}\nAge: ${offer.ageDays} days`,
          `Вес тела: ${size}\nВозраст: ${offer.ageDays} ${plural(offer.ageDays, 'день', 'дня', 'дней')}`,
        ),
      );
      card.price.setText(L(`${offer.price} coins`, `${offer.price} ${plural(offer.price, 'монета', 'монеты', 'монет')}`));
    });
    // A note that is showing follows its card (new animals have their own breed; an empty card has none).
    if (this.noteCard) this.showNote(this.noteCard);
    // The card being named now shows a different animal (new offers): stop naming.
    if (this.naming && this.naming.card.offer !== this.naming.offer) this.stopNaming();
    if (this.naming) this.naming.card.price.setVisible(false);
    const days = this.opts.daysUntilNewOffers();
    this.footer.setText(
      L(`New animals arrive in ${days} day${days === 1 ? '' : 's'}.`, `Новые животные прибудут через ${days} ${plural(days, 'день', 'дня', 'дней')}.`),
    );
  }

  /**
   * The animals were replaced while this page is showing: highlight the cards, say so, and hold the Buy
   * buttons for a moment (so a click aimed at the old animal doesn't buy the new one).
   */
  warnReplaced(): void {
    // the market keeps running in real time, so the lock and its end use the same real-time clock
    this.lockedUntil = performance.now() + BUY_LOCK_MS;
    this.say(L('New animals just arrived: the cards have changed.', 'Привезли новых животных: карточки сменились.'), 5000);
    for (const card of this.cards) {
      card.bg.setStrokeStyle(3, 0xe0a832);
      card.buy.setAlpha(0.4);
    }
    window.setTimeout(() => {
      for (const card of this.cards) {
        card.bg.setStrokeStyle(2, 0xcac4b9);
        card.buy.setAlpha(1);
      }
    }, BUY_LOCK_MS);
  }

  /** Shows what the card's breed is known for, just under its title (nothing on an empty card). */
  private showNote(card: Card): void {
    if (!card.offer) {
      this.hideNote();
      return;
    }
    this.noteCard = card;
    this.note.setText(card.known);
    // the words line up with the title's (the note's padding sticks out to the left), unless that runs past the card
    const x = Math.max(card.x + NOTE_MARGIN, Math.min(card.title.x - NOTE_PAD, card.x + card.w - NOTE_MARGIN - this.note.width));
    this.note.setPosition(x, card.title.y + card.title.height + 2).setVisible(true);
  }

  private hideNote(): void {
    this.noteCard = null;
    this.note.setVisible(false);
  }

  /** Puts away the breed note and the name box. Called when the page or the market closes. */
  hide(): void {
    this.hideNote();
    this.stopNaming();
  }

  /** A short line under the cards, cleared after a while. */
  private say(text: string, ms: number): void {
    this.message.setText(text);
    window.clearTimeout(this.messageTimer);
    this.messageTimer = window.setTimeout(() => this.message.setText(''), ms);
  }

  private buy(card: Card): void {
    if (!card.offer || card.offer.sold) return;
    if (performance.now() < this.lockedUntil) return; // the cards just changed: look first
    const offer = card.offer;
    const animal = this.opts.onBuy(offer);
    if (!animal) {
      this.say(L('Not enough coins', 'Не хватает монет'), 2000);
      this.refresh();
      return;
    }
    this.message.setText('');
    this.startNaming(card, offer, animal);
    this.refresh();
  }

  /** Screen area of the cards with cows still for sale (for the tutorial's highlight), or null if none. */
  cowCardsBounds(): Phaser.Geom.Rectangle | null {
    const cows = this.cards.filter((c) => c.offer && !c.offer.sold && c.offer.sex === 'female');
    if (!cows.length) return null;
    const r = cows[0].bg.getBounds();
    for (const c of cows.slice(1)) Phaser.Geom.Rectangle.Union(r, c.bg.getBounds(), r);
    return r;
  }

  /** Shows a name box on the card of the animal just bought. */
  private startNaming(card: Card, offer: AnimalOffer, animal: Animal): void {
    this.stopNaming();
    this.naming = { card, offer, animal };
    this.nameInput.value = '';
    this.nameInput.classList.remove('taken');
    this.nameInput.placeholder = L(`Name this ${offer.sex === 'female' ? 'cow' : 'bull'}…`, `Назовите ${offer.sex === 'female' ? 'корову' : 'быка'}…`);
    (this.nameBox.node.firstElementChild as HTMLElement).style.width = `${card.w - 28}px`;
    this.nameBox.setPosition(card.x + 14, card.y + 228).setVisible(true);
    setTimeout(() => this.nameInput.focus({ preventScroll: true }), 0);
  }

  /** Marks the name box when the typed name is already taken; returns whether it is free. */
  private checkName(): boolean {
    const taken = this.naming !== null && this.opts.nameTaken(this.nameInput.value, this.naming.animal);
    this.nameInput.classList.toggle('taken', taken);
    if (taken) this.say(L(`Another animal is already called “${this.nameInput.value.trim()}”.`, `Имя «${this.nameInput.value.trim()}» уже занято другим животным.`), 4000);
    else this.message.setText('');
    return !taken;
  }

  /** OK / Enter: closes the name box, unless the name is taken. */
  private finishNaming(): void {
    if (!this.checkName()) return;
    this.stopNaming();
  }

  /** Hides the name box (the name typed so far is already set). */
  private stopNaming(): void {
    if (!this.naming) return;
    const { card } = this.naming;
    this.naming = null;
    if (document.activeElement === this.nameInput) this.nameInput.blur();
    this.nameBox.setVisible(false);
    card.price.setVisible(card.offer !== null);
  }
}
