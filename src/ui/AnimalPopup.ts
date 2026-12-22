import { HOTKEYS } from '../hotkeys';
import Phaser from 'phaser';
import { GAME_WIDTH, HUD_DEPTH, MAX_NAME_LENGTH } from '../config';
import type { Animal } from '../objects/Animal';
import { isTextEntry, keepKeyInWindow } from './keys';
import { L, plural } from '../lang';
import { textureDataUrl } from '../textures';
import { iconKey } from './helpPictures';

/** The card is as wide as its contents (the buttons, the records), up to this. */
const CARD_MAX_W = 330;

type View = 'menu' | 'rename';

/** One line of the popup's Records section, e.g. "Milk" — "12 cartons, avg quality 72". */
export interface AnimalRecord {
  readonly label: string;
  readonly text: string;
  /** Shown instead of the text when given: icon (a texture key; its clay version is used when there is one) + value. */
  readonly items?: readonly { readonly icon: string; readonly text: string; readonly title: string }[];
}

export interface AnimalPopupActions {
  /** What the player has on record about this animal (sequencing, milk, family); empty if nothing. */
  records(animal: Animal): readonly AnimalRecord[];
  /** Whether another animal (in the herd or gone) already goes by this name. */
  nameTaken(name: string, animal: Animal): boolean;
  /** Sends the animal to the breeding corral (as if dragged there). */
  toCorral(animal: Animal): void;
  /** Opens the DNA lab's position picker for the animal (as if dragged onto the lab). */
  sequence(animal: Animal): void;
}

/**
 * Card that pops up over a clicked animal:
 *  - menu:      the name with the status (fed or hungry, age…) beside it; small "Rename" (R), "Breed" (B: to the
 *               breeding corral), "Sequence" (S) buttons side by side under it (Russian keys П, Р, С); and
 *               whatever the player has on record about the animal
 *  - rename:    type a new name (Enter / OK saves)
 * Esc closes. Clicking elsewhere saves what was typed (via `dismiss`).
 * Built from HTML (Phaser's DOM layer) so typing works naturally, also on phones.
 */
export class AnimalPopup {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly title: HTMLElement;
  private readonly card: HTMLElement;
  private readonly status: HTMLElement;
  /** The small buttons in the top-right corner (shown with the menu). */
  private readonly buttons: HTMLElement;
  private readonly views: Record<View, HTMLElement>;
  private readonly nameInput: HTMLInputElement;
  private readonly records: HTMLElement;
  private readonly nameError: HTMLElement;
  private animal: Animal | null = null;
  private view: View = 'menu';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly actions: AnimalPopupActions,
  ) {
    // Phaser sets `display` on the element it shows, so the styled card sits in a plain wrapper.
    const wrapper = document.createElement('div');
    const el = document.createElement('div');
    el.className = 'animal-card';
    // the card itself takes the focus in the menu (for its hotkeys), so no button looks selected when it opens
    el.tabIndex = -1;
    el.style.width = 'max-content';
    el.style.maxWidth = `${CARD_MAX_W}px`;
    this.card = el;
    wrapper.appendChild(el);
    el.innerHTML = `
      <div class="animal-card__head">
        <span class="animal-card__title"></span>
        <span class="animal-card__status"></span>
      </div>
      <div class="animal-card__actions">
          <button type="button" data-action="rename">${L('Rename', 'Переименовать')} <kbd>${HOTKEYS.rename.label}</kbd></button>
          <button type="button" data-action="corral" title="${L('To the breeding corral', 'В загон для размножения')}">${L('Breed', 'Скрестить')} <kbd>${HOTKEYS.corral.label}</kbd></button>
          <button type="button" data-action="sequence">${L('Sequence', 'Секвенировать')} <kbd>${HOTKEYS.sequence.label}</kbd></button>
      </div>
      <div class="animal-card__view" data-view="menu">
        <div class="animal-card__records"></div>
      </div>
      <div class="animal-card__view animal-card__row" data-view="rename">
        <input type="text" name="name" maxlength="${MAX_NAME_LENGTH}" autocomplete="off" />
        <button type="button" data-action="save-name">OK</button>
      </div>
      <div class="animal-card__error"></div>`;
    const q = <T extends Element>(sel: string) => el.querySelector<T>(sel)!;
    this.title = q('.animal-card__title');
    this.status = q('.animal-card__status');
    this.buttons = q('.animal-card__actions');
    this.views = {
      menu: q('[data-view="menu"]'),
      rename: q('[data-view="rename"]'),
    };
    this.nameInput = q('input[name="name"]');
    this.records = q('.animal-card__records');
    this.nameError = q('.animal-card__error');
    this.nameInput.addEventListener('input', () => this.checkName());

    q('[data-action="rename"]').addEventListener('click', () => this.show('rename'));
    q('[data-action="save-name"]').addEventListener('click', () => this.saveName());
    q('[data-action="corral"]').addEventListener('click', () => this.sendToCorral());
    q('[data-action="sequence"]').addEventListener('click', () => this.sequence());

    // Keep keystrokes away from the game's shortcuts while the card is open.
    el.addEventListener('keydown', (e) => {
      if (keepKeyInWindow(e)) e.stopPropagation();
      if (e.key === 'Escape') this.close();
      // R (Russian: П) in the menu: rename (preventDefault so the letter isn't typed into the name box).
      if (e.code === `Key${HOTKEYS.rename.key}` && !(e.ctrlKey || e.metaKey || e.altKey) && this.view === 'menu') {
        e.preventDefault();
        e.stopPropagation();
        this.startRename();
      }
      // B / S (Russian: Р / С) in the menu: to the corral, sequence
      const plain = !(e.ctrlKey || e.metaKey || e.altKey) && this.view === 'menu';
      if (plain && e.code === `Key${HOTKEYS.corral.key}`) {
        e.preventDefault();
        e.stopPropagation();
        this.sendToCorral();
      }
      if (plain && e.code === `Key${HOTKEYS.sequence.key}`) {
        e.preventDefault();
        e.stopPropagation();
        this.sequence();
      }
      if (e.key === 'Enter' && this.view === 'rename') this.saveName();
    });
    el.addEventListener('keyup', (e) => {
      if (isTextEntry(e.target) || e.key === 'Enter') e.stopPropagation();
    });

    this.dom = scene.add.dom(0, 0, wrapper).setOrigin(0.5, 1).setDepth(HUD_DEPTH + 10).setVisible(false);
  }

  get target(): Animal | null {
    return this.animal;
  }

  /** Switches the open menu to renaming (hotkey R while an animal is selected). */
  startRename(): void {
    if (this.animal && this.view === 'menu') this.show('rename');
  }

  /** Sends the animal on the card to the breeding corral (its button, or B / Р). */
  sendToCorral(): void {
    if (this.animal && this.view === 'menu') this.actions.toCorral(this.animal);
  }

  /** Opens sequencing for the animal on the card (its button, or S / С). */
  sequence(): void {
    if (this.animal && this.view === 'menu') this.actions.sequence(this.animal);
  }

  /** Is the menu (not a text box) showing? */
  get showingMenu(): boolean {
    return this.animal !== null && this.view === 'menu';
  }

  get isOpen(): boolean {
    return this.animal !== null;
  }

  /** Opens the menu for this animal. */
  open(animal: Animal): void {
    this.animal = animal;
    this.dom.setVisible(true);
    this.show('menu');
    this.update();
  }

  close(): void {
    this.animal = null;
    (document.activeElement as HTMLElement | null)?.blur();
    this.dom.setVisible(false);
  }

  /** Clicked elsewhere: keep whatever was typed, then close. */
  dismiss(): void {
    // A name another animal already has is dropped (the old name stays).
    if (this.view === 'rename' && !this.taken()) this.saveName();
    else this.close();
  }

  /** Keeps the card above its animal. */
  update(): void {
    const a = this.animal;
    if (!a) return;
    // Phaser caches the element's size for its origin offset; the card's height
    // changes with the view (and is 0 until first shown), so keep it measured.
    this.dom.updateSize();
    const w = this.card.offsetWidth || CARD_MAX_W;
    const x = Phaser.Math.Clamp(a.x, w / 2 + 6, GAME_WIDTH - w / 2 - 6);
    const y = Math.max(a.y - a.displayHeight - 22, 150);
    this.dom.setPosition(x, y);
  }

  private show(view: View): void {
    const a = this.animal;
    if (!a) return;
    this.view = view;
    for (const [name, el] of Object.entries(this.views)) el.style.display = name === view ? '' : 'none';
    this.buttons.style.display = view === 'menu' ? '' : 'none';

    this.title.textContent = a.label;
    this.nameError.textContent = '';
    this.nameInput.classList.remove('taken');
    this.status.textContent = view === 'menu' ? describeStatus(a) : '';
    if (view === 'menu') this.showRecords(a);
    const kind = a.isAdult ? (a.sex === 'female' ? L('cow', 'корову') : L('bull', 'быка')) : L('calf', 'телёнка');

    let focus: HTMLElement | null = this.buttons.closest('.animal-card');
    if (view === 'rename') {
      this.nameInput.value = a.nickname ?? '';
      this.nameInput.placeholder = L(`Name this ${kind}…`, `Назовите ${kind}…`);
      focus = this.nameInput;
    }
    // Focus once the browser has shown the element.
    setTimeout(() => {
      focus?.focus({ preventScroll: true });
      if (focus instanceof HTMLInputElement) focus.select();
    }, 0);
  }

  /** The Records section: one line per kind of record, hidden when there are none. */
  private showRecords(a: Animal): void {
    fillRecords(this.records, this.actions.records(a), (key) => this.iconUrl(key));
  }

  private readonly iconUrls = new Map<string, string>();
  /** A picture for a record's icon: the clay version of the texture when there is one. */
  private iconUrl(key: string): string {
    const tex = this.scene.textures;
    const k = tex.exists(`clay-${key}`) ? `clay-${key}` : key;
    let u = this.iconUrls.get(k);
    if (!u) {
      u = textureDataUrl(this.scene, k);
      this.iconUrls.set(k, u);
    }
    return u;
  }

  /** Is the typed name already another animal's? */
  private taken(): boolean {
    return this.animal !== null && this.actions.nameTaken(this.nameInput.value, this.animal);
  }

  /** Marks the name box when the typed name is already taken; returns whether it is free. */
  private checkName(): boolean {
    const taken = this.taken();
    this.nameInput.classList.toggle('taken', taken);
    this.nameError.textContent = taken ? L(`Another animal is already called “${this.nameInput.value.trim()}”.`, `Имя «${this.nameInput.value.trim()}» уже занято другим животным.`) : '';
    this.dom.updateSize();
    return !taken;
  }

  private saveName(): void {
    if (!this.checkName()) {
      this.nameInput.focus({ preventScroll: true });
      return;
    }
    this.animal?.setNickname(this.nameInput.value.slice(0, MAX_NAME_LENGTH));
    this.close();
  }
}

/** The card's status line for an animal on the farm: fed or hungry, a growing calf, pregnant, its age. */
export function describeStatus(a: Animal): string {
  const parts: string[] = [];
  const she = a.sex === 'female';
  parts.push(
    L(
      { fed: 'Well fed', hungry: 'Hungry', starving: 'Starving!' },
      { fed: she ? 'Сытая' : 'Сытый', hungry: she ? 'Голодная' : 'Голодный', starving: 'Умирает с голоду!' },
    )[a.hungerState],
  );
  if (!a.isAdult) parts.push(L(`${she ? 'heifer' : 'bull'} calf, growing up`, `${she ? 'тёлочка' : 'бычок'}, подрастает`));
  if (a.pregnancy) parts.push(L('pregnant', 'стельная'));
  const old = a.dyingProgress !== null;
  parts.push(
    L(
      `${a.ageDays} days old${old ? ' — dying of old age' : ''}`,
      `${a.ageDays} ${plural(a.ageDays, 'день', 'дня', 'дней')} от роду${old ? ` — умирает от старости` : ''}`,
    ),
  );
  return parts.join(' · ');
}

/**
 * Fills a card's Records section (the field's animal card, the DNA lab's hover card): a heading, then one line per kind
 * of record, as text or as icons with values. Nothing (no heading) when there are no records.
 */
export function fillRecords(container: HTMLElement, lines: readonly AnimalRecord[], iconUrl: (key: string) => string): void {
  container.replaceChildren();
  if (lines.length) {
    const head = document.createElement('div');
    head.className = 'animal-card__records-head';
    head.textContent = L('Records', 'Записи');
    container.appendChild(head);
  }
  for (const line of lines) {
    const row = document.createElement('div');
    const label = document.createElement('b');
    label.textContent = `${line.label}: `;
    row.append(label);
    if (line.items) {
      row.classList.add('animal-card__iconrow');
      for (const it of line.items) {
        const item = document.createElement('span');
        item.className = 'animal-card__item';
        item.title = it.title;
        const img = document.createElement('img');
        img.src = iconUrl(it.icon);
        img.alt = '';
        item.append(img, it.text);
        row.appendChild(item);
      }
    } else row.append(line.text);
    container.appendChild(row);
  }
}

/** A records icon's picture (the clay version of the texture when there is one), made once per key. */
export function recordIconUrls(scene: Phaser.Scene): (key: string) => string {
  const cache = new Map<string, string>();
  return (key) => {
    const k = iconKey(scene, key);
    let u = cache.get(k);
    if (!u) {
      u = textureDataUrl(scene, k);
      cache.set(k, u);
    }
    return u;
  };
}
