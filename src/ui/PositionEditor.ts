import { L } from '../lang';
import { BASES, type Base } from '../genetics/genome';
import { AFFECTS_OPTIONS, applyChange, cloneGuess, type GeneGuesses, type GuessChange, type LocusGuess } from '../guesses';
import { fillEffectSelect, lockIfKnown } from './guessWidgets';

/**
 * Unsaved edits to the gene guesses, per position, shared by every position editor (the DNA lab's and the
 * analyst's office's): a guess typed in one shows up in the other. Edits reach the notebook's Gene guesses
 * only when the player presses "Save to notebook".
 */
export class GuessDrafts {
  private readonly drafts = new Map<number, LocusGuess>();
  private readonly listeners: ((locus: number) => void)[] = [];

  constructor(readonly guesses: GeneGuesses) {
    guesses.onChange((locus) => this.emit(locus));
  }

  /** Is there an unsaved edit for this position? */
  has(locus: number): boolean {
    return this.drafts.has(locus);
  }

  /** What's shown for a position: the unsaved draft if there is one, else the notebook's guess. */
  shown(locus: number): Readonly<LocusGuess> {
    return this.drafts.get(locus) ?? this.guesses.get(locus);
  }

  /** Applies an edit to a position's draft (made from the notebook's guess the first time). */
  edit(locus: number, change: GuessChange): void {
    let draft = this.drafts.get(locus);
    if (!draft) {
      draft = cloneGuess(this.guesses.get(locus));
      this.drafts.set(locus, draft);
    }
    // what a position affects can't change where it is known (the B.Sc. level)
    applyChange(draft, this.guesses.known(locus) === null ? change : { ...change, affects: undefined });
    this.emit(locus);
  }

  /** Writes a position's draft into the notebook. */
  save(locus: number): void {
    const draft = this.drafts.get(locus);
    if (!draft) return;
    this.drafts.delete(locus);
    this.guesses.set(locus, draft, this); // the notebook's change event tells the listeners
  }

  /** Every unsaved draft (for saving the game). */
  export(): [number, LocusGuess][] {
    return [...this.drafts].map(([locus, g]) => [locus, cloneGuess(g)]);
  }

  /** Brings back the unsaved drafts of a saved game. */
  import(drafts: readonly [number, LocusGuess][]): void {
    for (const [locus, g] of drafts) {
      const draft = cloneGuess(g);
      const known = this.guesses.known(locus);
      if (known !== null) applyChange(draft, { affects: known });
      this.drafts.set(locus, draft);
      this.emit(locus);
    }
  }

  discard(locus: number): void {
    if (this.drafts.delete(locus)) this.emit(locus);
  }

  /** Called when what's shown for a position changes (a draft edited, saved or dropped, or the notebook changed). */
  onChange(fn: (locus: number) => void): void {
    this.listeners.push(fn);
  }

  private emit(locus: number): void {
    for (const fn of this.listeners) fn(locus);
  }
}

/**
 * The note for one position: what it affects, what each base does and free notes, with "Save to notebook"
 * and "Discard". Edits go into the shared drafts.
 */
export class PositionEditor {
  readonly el: HTMLElement;
  private readonly title: HTMLElement;
  private readonly affects: HTMLSelectElement;
  private readonly effectSelects: Record<Base, HTMLSelectElement>;
  private readonly alleleRows: Record<Base, HTMLElement>;
  private readonly notes: HTMLInputElement;
  private readonly saveButton: HTMLButtonElement;
  private readonly discardButton: HTMLButtonElement;
  private readonly draftState: HTMLElement;
  private current = 0;
  /** Bases highlighted (those in the table cell the player clicked). */
  private highlighted: readonly Base[] = [];

  constructor(private readonly drafts: GuessDrafts) {
    const options = AFFECTS_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join('');
    this.el = document.createElement('div');
    this.el.className = 'seqres__editor';
    this.el.innerHTML = `
      <div class="seqres__edtitle"></div>
      <label class="seqres__field">${L('Affects', 'Влияет на')} <select data-affects>${options}</select></label>
      <div class="seqres__alleles">
        ${BASES.map(
          (b) => `<label class="seqres__allele" data-base="${b}"><span class="base base--${b}">${b}</span>
            <span class="seqres__allelebox"><select data-effect="${b}" aria-label="${L(`Effect of ${b}`, `Действие ${b}`)}"></select></span></label>`,
        ).join('')}
      </div>
      <label class="seqres__field seqres__field--notes">${L('Notes', 'Заметки')} <input type="text" data-notes maxlength="200" placeholder="${L('anything else about this position…', 'что ещё известно об этой позиции…')}" /></label>
      <div class="seqres__save">
        <span class="seqres__draftstate"></span>
        <button type="button" data-action="discard">${L('Discard', 'Сбросить')}</button>
        <button type="button" data-action="save">${L('Save to notebook', 'Сохранить в блокнот')}</button>
      </div>`;
    const q = <T extends Element>(sel: string) => this.el.querySelector<T>(sel)!;
    this.title = q('.seqres__edtitle');
    this.affects = q('select[data-affects]');
    this.notes = q('input[data-notes]');
    this.saveButton = q('[data-action="save"]');
    this.discardButton = q('[data-action="discard"]');
    this.draftState = q('.seqres__draftstate');
    this.effectSelects = Object.fromEntries(BASES.map((b) => [b, q<HTMLSelectElement>(`select[data-effect="${b}"]`)])) as Record<
      Base,
      HTMLSelectElement
    >;
    this.alleleRows = Object.fromEntries(BASES.map((b) => [b, q<HTMLElement>(`.seqres__allele[data-base="${b}"]`)])) as Record<
      Base,
      HTMLElement
    >;

    this.affects.addEventListener('change', () => this.drafts.edit(this.current, { affects: this.affects.value }));
    for (const b of BASES) {
      this.effectSelects[b].addEventListener('change', () => this.drafts.edit(this.current, { base: b, effect: this.effectSelects[b].value }));
    }
    this.notes.addEventListener('input', () => this.drafts.edit(this.current, { notes: this.notes.value }));
    this.saveButton.addEventListener('click', () => this.drafts.save(this.current));
    this.discardButton.addEventListener('click', () => this.drafts.discard(this.current));
    this.drafts.onChange((locus) => {
      if (locus === this.current) this.render();
    });
  }

  /** The position being edited. */
  get locus(): number {
    return this.current;
  }

  /** Shows the note for a position, highlighting the given bases. */
  show(locus: number, highlight: readonly Base[] = []): void {
    this.current = locus;
    this.highlighted = highlight;
    this.render();
  }

  private render(): void {
    const g = this.drafts.shown(this.current);
    this.title.textContent = L(`Position ${this.current + 1}`, `Позиция ${this.current + 1}`);
    // Don't overwrite the box being typed in.
    const set = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
      if (el !== document.activeElement && el.value !== value) el.value = value;
    };
    set(this.affects, g.affects);
    lockIfKnown(this.affects, this.drafts.guesses.known(this.current) !== null);
    for (const b of BASES) {
      fillEffectSelect(this.effectSelects[b], g.affects, g.effects[b]);
      this.alleleRows[b].classList.toggle('is-in-cell', this.highlighted.includes(b));
    }
    set(this.notes, g.notes);
    const dirty = this.drafts.has(this.current);
    this.saveButton.disabled = !dirty;
    this.discardButton.disabled = !dirty;
    this.draftState.textContent = dirty ? L('Not saved to the notebook yet', 'Ещё не сохранено в блокнот') : L('Same as in the notebook', 'Как в блокноте');
    this.draftState.classList.toggle('is-dirty', dirty);
  }
}
