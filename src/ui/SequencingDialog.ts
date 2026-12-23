import { L, count } from '../lang';
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { difficulty } from '../difficulty';
import { BASES, NUM_LOCI } from '../genetics/genome';
import { AFFECTS_OPTIONS, effectOptions, type GeneGuesses } from '../guesses';
import type { Animal } from '../objects/Animal';
import { sequencingCost, sequencingTime } from '../objects/Sequencer';
import { isTextEntry, keepKeyInWindow } from './keys';

export interface SequencingDialogActions {
  coins(): number;
  /** Loci (0-based) already read for this animal; they're free and can't be picked again. */
  knownLoci(animal: Animal): ReadonlySet<number>;
  onConfirm(animal: Animal, loci: number[]): void;
  /** The notebook's gene guesses, shown on each position's button to help choose. */
  readonly guesses: GeneGuesses;
}

/**
 * "Which positions should the DNA lab read?" Pick single loci (cheap) or
 * all of them (whole genome). Each position costs the whole-genome price
 * divided by the number of loci. Every position's button shows the player's
 * guess for it (from the notebook's Gene guesses; hover for the details).
 * Remembers the last choice.
 */
export class SequencingDialog {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly title: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly summary: HTMLElement;
  private readonly confirm: HTMLButtonElement;
  /** "Not guessed yet": hidden on the B.Sc. level, where what every position affects is known from the start. */
  private readonly unknownButton: HTMLButtonElement;
  private readonly buttons: HTMLButtonElement[] = [];
  private animal: Animal | null = null;
  private known: ReadonlySet<number> = new Set();
  /** Selected loci; the next dialog starts with the same choice. */
  private readonly selected = new Set<number>(Array.from({ length: NUM_LOCI }, (_, i) => i));

  constructor(
    scene: Phaser.Scene,
    private readonly actions: SequencingDialogActions,
  ) {
    const el = document.createElement('div');
    el.className = 'seq-dialog';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="seq-dialog__card">
        <div class="seq-dialog__title"></div>
        <div class="seq-dialog__hint">${L(
          `Choose the positions (loci) to read — ${sequencingCost(1)} coins each,
          or ${sequencingCost(NUM_LOCI)} for the whole genome. Positions already read are free (✓).
          Under each number: your guess of what it affects (hover for more).`,
          `Выберите позиции для чтения — ${count(sequencingCost(1), '', '', 'монета', 'монеты', 'монет')} за каждую
          или ${sequencingCost(NUM_LOCI)} за весь геном. Уже прочитанные позиции бесплатны (✓).
          Под каждым номером — ваша догадка, на что она влияет (наведите, чтобы узнать больше).`,
        )}</div>
        <div class="seq-dialog__grid"></div>
        <div class="seq-dialog__row">
          <button type="button" class="seq-dialog__plain" data-action="all">${L('Select all', 'Выбрать все')}</button>
          <button type="button" class="seq-dialog__plain" data-action="unknown" title="${L('Only the positions you have no guess for yet', 'Только позиции, о которых у вас ещё нет догадок')}">${L('Not guessed yet', 'Без догадок')}</button>
          <button type="button" class="seq-dialog__plain" data-action="none">${L('Clear', 'Сбросить')}</button>
        </div>
        <div class="seq-dialog__summary"></div>
        <div class="seq-dialog__row seq-dialog__row--end">
          <button type="button" class="seq-dialog__plain" data-action="cancel">${L('Cancel', 'Отмена')}</button>
          <button type="button" class="seq-dialog__go" data-action="go">${L('Sequence', 'Секвенировать')}</button>
        </div>
      </div>`;
    this.title = el.querySelector('.seq-dialog__title')!;
    this.grid = el.querySelector('.seq-dialog__grid')!;
    this.summary = el.querySelector('.seq-dialog__summary')!;
    this.confirm = el.querySelector('[data-action="go"]')!;
    this.unknownButton = el.querySelector('[data-action="unknown"]')!;

    for (let i = 0; i < NUM_LOCI; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<span class="seq-dialog__num"></span><span class="seq-dialog__guess"></span>';
      b.addEventListener('click', () => {
        if (this.selected.has(i)) this.selected.delete(i);
        else this.selected.add(i);
        this.refresh();
      });
      this.grid.appendChild(b);
      this.buttons.push(b);
    }
    el.querySelector('[data-action="all"]')!.addEventListener('click', () => {
      for (let i = 0; i < NUM_LOCI; i++) this.selected.add(i);
      this.refresh();
    });
    this.unknownButton.addEventListener('click', () => {
      this.selected.clear();
      for (let i = 0; i < NUM_LOCI; i++) if (!this.actions.guesses.get(i).affects) this.selected.add(i);
      this.refresh();
    });
    el.querySelector('[data-action="none"]')!.addEventListener('click', () => {
      this.selected.clear();
      this.refresh();
    });
    el.querySelector('[data-action="cancel"]')!.addEventListener('click', () => this.close());
    this.confirm.addEventListener('click', () => {
      const a = this.animal;
      const loci = this.toRead();
      if (!a || loci.length === 0 || sequencingCost(loci.length) > this.actions.coins()) return;
      this.close();
      this.actions.onConfirm(a, loci);
    });
    // Clicking the dimmed area closes; keys stay away from the game's shortcuts.
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el) this.close();
    });
    el.addEventListener('keydown', (e) => {
      if (keepKeyInWindow(e)) e.stopPropagation();
      if (e.key === 'Escape') this.close();
    });
    el.addEventListener('keyup', (e) => {
      if (isTextEntry(e.target) || e.key === 'Enter') e.stopPropagation();
    });
    // Enter sequences (as the Sequence button), wherever the keyboard focus is: on a position just clicked, or
    // still on the field after dragging the animal onto the lab
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Enter' || !this.isOpen || e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        this.confirm.click();
      },
      true,
    );

    this.dom = scene.add
      .dom(GAME_WIDTH / 2, GAME_HEIGHT / 2, el)
      .setDepth(HUD_DEPTH + 60)
      .setVisible(false);
  }

  /** The Sequence button (for the tutorial's highlight). */
  get goButton(): HTMLElement {
    return this.confirm;
  }

  get isOpen(): boolean {
    return this.dom.visible;
  }

  open(animal: Animal): void {
    this.animal = animal;
    this.known = this.actions.knownLoci(animal);
    this.title.textContent = L(`Sequence DNA of ${animal.label}`, `Секвенировать ДНК: ${animal.label}`);
    // B.Sc.: every position has its effect written in from the start, so this button would pick nothing
    this.unknownButton.style.display = difficulty() === 'bsc' ? 'none' : '';
    this.dom.setVisible(true);
    this.refresh();
    setTimeout(() => this.confirm.focus({ preventScroll: true }), 0);
  }

  close(): void {
    this.animal = null;
    (document.activeElement as HTMLElement | null)?.blur();
    this.dom.setVisible(false);
  }

  /** "Position 4: Body size\nA +, C −, G ?, T 0\nmy notes…" — the player's guess, for a button's tooltip. */
  private guessText(locus: number): string {
    const g = this.actions.guesses.get(locus);
    if (!g.affects) return L(`Position ${locus + 1}: no guess yet`, `Позиция ${locus + 1}: догадки пока нет`);
    const option = AFFECTS_OPTIONS.find((o) => o.value === g.affects);
    const lines = [`${L('Position', 'Позиция')} ${locus + 1}: ${option?.label ?? g.affects}`];
    const choices = effectOptions(g.affects);
    if (choices.length) {
      lines.push(BASES.map((b) => `${b} ${choices.find((c) => c.value === g.effects[b])?.label ?? '?'}`).join(', '));
    }
    if (g.notes) lines.push(g.notes);
    return lines.join('\n');
  }

  /** Selected loci that aren't known yet (what will actually be read and paid for). */
  private toRead(): number[] {
    return [...this.selected].filter((i) => !this.known.has(i)).sort((a, b) => a - b);
  }

  private refresh(): void {
    this.buttons.forEach((b, i) => {
      const known = this.known.has(i);
      b.disabled = known;
      b.classList.toggle('is-known', known);
      b.classList.toggle('is-selected', !known && this.selected.has(i));
      b.querySelector('.seq-dialog__num')!.textContent = known ? `${i + 1} ✓` : String(i + 1);
      const g = this.actions.guesses.get(i);
      const option = AFFECTS_OPTIONS.find((o) => o.value === g.affects) ?? AFFECTS_OPTIONS[0];
      b.querySelector('.seq-dialog__guess')!.textContent = option.short;
      b.dataset.affects = g.affects || 'unknown';
      b.title = this.guessText(i) + (known ? L('\nAlready read for this animal.', '\nУже прочитана у этого животного.') : '');
    });
    const loci = this.toRead();
    const cost = sequencingCost(loci.length);
    const seconds = Math.ceil(sequencingTime(loci.length) / 1000);
    const affordable = cost <= this.actions.coins();
    if (this.known.size === NUM_LOCI) {
      this.summary.textContent = L('Every position of this animal has been read already.', 'Все позиции этого животного уже прочитаны.');
    } else if (loci.length === 0) {
      this.summary.textContent = L('Pick at least one position.', 'Выберите хотя бы одну позицию.');
    } else {
      const what =
        loci.length + this.known.size === NUM_LOCI && this.known.size === 0
          ? L('whole genome', 'весь геном')
          : count(loci.length, 'position', 'positions', 'позиция', 'позиции', 'позиций');
      this.summary.textContent =
        L(`${what}: ${cost} coins, takes about ${seconds} s`, `${what}: ${count(cost, 'coin', 'coins', 'монета', 'монеты', 'монет')}, около ${seconds} с`) +
        (affordable ? '' : L(` — you have only ${this.actions.coins()} coins`, ` — у вас только ${count(this.actions.coins(), 'coin', 'coins', 'монета', 'монеты', 'монет')}`));
    }
    this.summary.classList.toggle('is-warning', loci.length > 0 && !affordable);
    this.confirm.disabled = loci.length === 0 || !affordable;
    this.confirm.textContent = loci.length > 0 ? L(`Sequence (${cost} coins)`, `Секвенировать (${count(cost, 'coin', 'coins', 'монета', 'монеты', 'монет')})`) : L('Sequence', 'Секвенировать');
  }
}
