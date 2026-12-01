import { L, count } from '../lang';
import Phaser from 'phaser';
import { ANALYST_SALARY, GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { AssociationView, type TraitSeries } from './AssociationView';
import { PositionEditor, type GuessDrafts } from './PositionEditor';
import type { SequenceRecord } from './SequencingRecords';
import type { StillbornTab } from './StillbornTab';
import { isTextEntry, keepKeyInWindow } from './keys';

export type OfficeTab = 'stillborns' | 'assoc';

const TABS: { key: OfficeTab; label: string }[] = [
  { key: 'stillborns', label: L('Stillborns', 'Мертворождённые') },
  { key: 'assoc', label: L('Associations', 'Ассоциации') },
];

export interface OfficeWindowOptions {
  records(): readonly SequenceRecord[];
  /** Traits the player can observe, for the association plots. */
  traits(): readonly TraitSeries[];
  nameOf(animalId: number): string;
  /** Positions with a correct paper (they start hidden in the association plots). */
  published(): ReadonlySet<number>;
  /** Unsaved guesses, shared with the DNA lab. */
  drafts: GuessDrafts;
  /** The stillborn analysis (crossings and the "Which position?" table). */
  stillborns: StillbornTab;
  /** The hired data analyst's name, or null (then the office is boarded up). */
  analyst(): string | null;
  /** Coins due now when hiring (the rest of this month's pay). */
  hiringCost(): number;
  /** Hires an analyst; false if the player can't afford it. */
  onHire(): boolean;
}

/**
 * The analyst's office (the lean-to on the DNA lab): the data analyst's work, in two tabs — the stillborn
 * analysis and the association plots. Below the associations, the note of the position shown (the same drafts as the DNA lab's). Without an
 * analyst the office is boarded up: the window offers to hire one.
 */
export class OfficeWindow {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly card: HTMLElement;
  private readonly sub: HTMLElement;
  private readonly hireNote: HTMLElement;
  private readonly assoc: AssociationView;
  private readonly editor: PositionEditor;
  private tab: OfficeTab = 'assoc';

  constructor(
    scene: Phaser.Scene,
    private readonly opts: OfficeWindowOptions,
  ) {
    const el = document.createElement('div');
    el.className = 'seqres office';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="seqres__card">
        <div class="seqres__header">
          <span class="seqres__title">${L("Analyst's office", 'Кабинет аналитика')}</span>
          <span class="seqres__views">${TABS.map((t) => `<button type="button" data-tab="${t.key}">${t.label}</button>`).join('')}</span>
          <span class="office__sub"></span>
          <button type="button" class="seqres__close" title="${L('Close (Esc)', 'Закрыть (Esc)')}">✕</button>
        </div>
        <div class="office__hire">
          ${L(
            `<div class="office__boarded">WANTED</div>
          <p><b>The office is boarded up.</b> Hire a <b>data analyst</b> to work here. They line up your sequencing
            with what you see on the farm:</p>
          <ul>
            <li><b>Stillborns</b>: which DNA position could be to blame for each calf born dead;</li>
            <li><b>Associations</b>: every trait plotted against the bases at every position;</li>
          </ul>
          <p>${ANALYST_SALARY} coins a month, paid with the workers. One is enough.</p>
          <div class="office__hirerow"><button type="button" data-action="hire">Hire a data analyst</button><span class="office__hirenote"></span></div>`,
            `<div class="office__boarded">ТРЕБУЕТСЯ</div>
          <p><b>Кабинет заколочен.</b> Наймите сюда <b>аналитика</b>. Он сопоставит результаты секвенирования
            с тем, что вы видите на ферме:</p>
          <ul>
            <li><b>Мертворождённые</b>: какая позиция ДНК может быть виновата в каждом мертворождённом телёнке;</li>
            <li><b>Ассоциации</b>: графики каждого признака против нуклеотидов во всех позициях;</li>
          </ul>
          <p>${count(ANALYST_SALARY, '', '', 'монета', 'монеты', 'монет')} в месяц, вместе с зарплатой работников. Одного достаточно.</p>
          <div class="office__hirerow"><button type="button" data-action="hire">Нанять аналитика</button><span class="office__hirenote"></span></div>`,
          )}
        </div>
      </div>`;
    this.card = el.querySelector('.seqres__card')!;
    this.sub = el.querySelector('.office__sub')!;
    this.hireNote = el.querySelector('.office__hirenote')!;

    const stillborns = opts.stillborns.el;
    stillborns.classList.add('office__stillborns');
    this.assoc = new AssociationView({
      records: () => opts.records(),
      traits: () => opts.traits(),
      nameOf: (id) => opts.nameOf(id),
      guesses: opts.drafts.guesses,
      available: () => opts.analyst() !== null,
      published: () => opts.published(),
      // The note below follows the position scrolled to.
      onCurrent: (locus) => {
        if (this.tab === 'assoc' && locus !== this.editor.locus) this.editor.show(locus);
      },
    });
    this.editor = new PositionEditor(opts.drafts);
    this.card.append(stillborns, this.assoc.el, this.editor.el);

    for (const b of el.querySelectorAll<HTMLButtonElement>('[data-tab]')) b.addEventListener('click', () => this.showTab(b.dataset.tab as OfficeTab));
    el.querySelector('[data-action="hire"]')!.addEventListener('click', () => {
      if (opts.onHire()) this.refresh();
      else {
        this.hireNote.textContent = L('Not enough coins', 'Не хватает монет');
        this.hireNote.classList.add('is-error');
      }
    });

    // Close on the backdrop, the ✕ or Esc; keep keys away from the game's shortcuts.
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el) this.close();
    });
    el.querySelector('.seqres__close')!.addEventListener('click', () => this.close());
    el.addEventListener('keydown', (e) => {
      if (keepKeyInWindow(e)) e.stopPropagation();
      if (e.key === 'Escape') this.close();
    });
    el.addEventListener('keyup', (e) => {
      if (isTextEntry(e.target) || e.key === 'Enter') e.stopPropagation();
    });

    this.dom = scene.add
      .dom(GAME_WIDTH / 2, GAME_HEIGHT / 2, el)
      .setDepth(HUD_DEPTH + 50)
      .setVisible(false);
  }

  get isOpen(): boolean {
    return this.dom.visible;
  }

  /** What the player is looking at (for the tutorial). */
  get state(): { tab: OfficeTab; assocTrait: string; assocLocus: number; noteLocus: number } {
    return { tab: this.tab, assocTrait: this.assoc.trait, assocLocus: this.assoc.locus, noteLocus: this.editor.locus };
  }

  /** An element of this window, e.g. '[data-tab="assoc"]' (for the tutorial's spotlight). */
  find(selector: string): HTMLElement | null {
    return this.isOpen ? this.card.querySelector<HTMLElement>(selector) : null;
  }

  /** Opens the office (at a tab, or the one last shown). */
  open(tab?: OfficeTab): void {
    if (tab) this.tab = tab;
    this.dom.setVisible(true);
    this.refresh(true);
  }

  close(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.dom.setVisible(false);
  }

  /** Redraws what's shown (call when the records, the herd or the analyst change). */
  refresh(entering = false): void {
    if (!this.isOpen) return;
    const analyst = this.opts.analyst();
    this.card.classList.toggle('is-boarded', !analyst);
    if (!analyst) {
      this.sub.textContent = '';
      this.hireNote.classList.remove('is-error');
      this.hireNote.textContent = L(
        `Pay now for the rest of this month: ${this.opts.hiringCost()} coins`,
        `Оплата сейчас за остаток месяца: ${count(this.opts.hiringCost(), '', '', 'монета', 'монеты', 'монет')}`,
      );
      return;
    }
    const n = this.opts.records().length;
    this.sub.textContent = L(
      `${analyst} works from ${n} sequenced animal${n === 1 ? '' : 's'}`,
      `${analyst} изучает секвенированных животных: ${n}`,
    );
    this.showTab(this.tab, !entering);
  }

  private showTab(tab: OfficeTab, keepPlace = false): void {
    const changed = tab !== this.tab;
    this.tab = tab;
    this.card.classList.toggle('is-stillborns', tab === 'stillborns');
    this.card.classList.toggle('is-assoc', tab === 'assoc');
    this.card.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
    if (tab === 'stillborns') this.opts.stillborns.render();
    if (tab === 'assoc') this.assoc.show(keepPlace && !changed ? this.assoc.locus : this.editor.locus);
    if (tab !== 'stillborns') this.editor.show(this.editor.locus);
  }
}
