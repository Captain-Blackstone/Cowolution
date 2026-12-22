import { L } from '../lang';
import Phaser from 'phaser';
import { BULL_SCALE, CALF_SCALE, COW_SCALE, GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH, MAX_NAME_LENGTH } from '../config';
import { NUM_LOCI, type Base } from '../genetics/genome';
import { AFFECTS_OPTIONS } from '../guesses';
import { coatIsPatched, coatMainColor } from '../genetics/coat';
import { cowTexture, textureDataUrl } from '../textures';
import { PositionEditor, type GuessDrafts } from './PositionEditor';
import type { CoatColor } from '../genetics/traits';
import { drawnSize, type Sex } from '../objects/Animal';
import { isTextEntry, keepKeyInWindow } from './keys';
import { artFileUrl } from '../art';
import { fillRecords, recordIconUrls, type AnimalRecord } from './AnimalPopup';
import type { AlleleSign, ProvenGene } from '../publishing';

/** What the sequencer has read of one animal's genotype, merged over all its runs. */
export interface SequenceRecord {
  /** Order in which animals were first sequenced. */
  readonly no: number;
  readonly animalId: number;
  readonly sex: Sex;
  /** What the animal looks like: coat and body size (relative, ~0.8–1.25). */
  readonly coat: CoatColor;
  readonly size: number;
  /** Per locus: the bases on chromosomes 1 and 2, or null if not read yet. */
  readonly loci: (readonly [Base, Base] | null)[];
  /** Bumped on every new result, to list the most recently updated first. */
  updated: number;
}

type SortKey = 'recent' | 'name' | 'size' | 'color' | 'patches' | 'fat' | 'milk' | 'meat' | 'stillborn' | 'manual';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recent', label: L('Recent', 'Недавнее') },
  { key: 'name', label: L('Name', 'Имя') },
  { key: 'size', label: L('Size', 'Вес тела') },
  { key: 'color', label: L('Color', 'Масть') },
  { key: 'patches', label: L('Patches', 'Пятна') },
  { key: 'fat', label: L('Fat', 'Жирность') },
  { key: 'milk', label: L('Milks', 'Надой') },
  { key: 'meat', label: L('Meat', 'Мясо') },
  { key: 'stillborn', label: L('% stillborn', '% выкидышей') },
  { key: 'manual', label: L('My order', 'Мой порядок') },
];

/** The measured traits that can be added as columns. */
type MeasureKey = 'fat' | 'milk' | 'meat' | 'stillborn';
const MEASURE_COLS: { key: MeasureKey; label: string; head: string; tip: string }[] = [
  { key: 'fat', label: L('Milk fat', 'Жирность молока'), head: L('Fat', 'Жирн.'), tip: L("Average milk fat, from a record-keeping worker's notes", 'Средняя жирность молока, по записям учётчика') },
  { key: 'milk', label: L('Milking rate', 'Удойность'), head: L('Milks', 'Надой'), tip: L("How often she gives a carton (h = hours, d = days), from a record-keeping worker's notes", 'Как часто она даёт упаковку с молоком (ч = часы, д = дни), по записям учётчика') },
  { key: 'meat', label: L('Meat class', 'Класс мяса'), head: L('Meat', 'Мясо'), tip: L('Meat class (marbling), seen when the animal was slaughtered', 'Класс мяса (мраморность), известен после забоя') },
  { key: 'stillborn', label: L('% stillborn', '% выкидышей'), head: L('Still%', 'Выкид.%'), tip: L('Share of its calves born dead (stillborn of all calves born), from the breeding history', 'Доля выкидышей среди всех его телят, по истории скрещиваний') },
];

/** Tooltips on the sort options. */
const SORT_TIPS: Partial<Record<SortKey, string>> = {
  fat: L('Richest milk first (from a record-keeping worker\'s notes)', 'Сначала самое жирное молоко (по записям учётчика)'),
  milk: L('Milks most often first (from a record-keeping worker\'s notes)', 'Сначала те, кто доится чаще всех (по записям учётчика)'),
  meat: L('Best meat first (animals slaughtered)', 'Сначала лучшее мясо (забитые животные)'),
  stillborn: L('Most stillborn calves first (share of its calves born dead)', 'Сначала больше всего выкидышей (их доля)'),
  manual: L('Your own order: drag a row by its ⠿ grip to move it', 'Ваш порядок: перетащите строку за ⠿, чтобы её сдвинуть'),
};

/**
 * A position proven by a paper shows its trait's icon under its number: the Super-Cow categories' icons, the skull
 * for calf survival and, for the coat genes (they have no icon), a cow showing what the gene does.
 */
const TRAIT_ICONS: Record<string, string> = {
  milkInterval: 'cat-milkrate',
  milkQuality: 'cat-fat',
  bodySize: 'cat-size',
  meatQuality: 'cat-meat',
  calfSurvival: 'cat-lethal',
};
const TRAIT_COATS: Record<string, CoatColor> = { coatColor: 'red', coatSpotting: 'black-white', coatWhite: 'white' };

/** The cow drawn for a base that gives a coat (solid: a black cow without patches, beside the patched black-and-white one). */
const SIGN_COATS: Partial<Record<AlleleSign, CoatColor>> = {
  black: 'black',
  brown: 'brown',
  red: 'red',
  solid: 'black',
  patches: 'black-white',
  white: 'white',
};

/** A plus for a base that raises an additive trait, a minus for one that lowers it. */
const PLUS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.6 1h2.8v3.6H11v2.8H7.4V11H4.6V7.4H1V4.6h3.6z"/></svg>';
const MINUS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4.6h10v2.8H1z"/></svg>';

/** The allele-pictures switch: the bases as letters (A T / G C) or as what they do (a plus and a minus). */
const LETTERS_ICON =
  '<svg class="seqres__symicon is-letters" viewBox="0 0 26 24" aria-hidden="true">' +
  '<text x="7" y="10.5" fill="#4d6e2c">A</text><text x="19" y="10.5" fill="#93392b">T</text>' +
  '<text x="7" y="22" fill="#a0711b">G</text><text x="19" y="22" fill="#2f5583">C</text></svg>';
const SIGNS_ICON =
  '<svg class="seqres__symicon is-signs" viewBox="0 0 26 24" aria-hidden="true">' +
  '<path fill="#4f7d2c" d="M5.4 7h3.2v3.4H12v3.2H8.6V17H5.4v-3.4H2v-3.2h3.4z"/><path fill="#a3402f" d="M14 10.4h10v3.2H14z"/></svg>';

/** Main (body) coat colors in sorting order; white — incl. white with black patches — last. */
const COLOR_ORDER = ['black', 'brown', 'red', 'white'];
const isPatched = coatIsPatched;
/**
 * Picture width in the Looks column: proportional to the animal's real size
 * (bulls are bigger, and body size counts), but squeezed so small and big
 * animals both fit the cell.
 */
const LOOK_MAX_W = 58;
const BIGGEST = BULL_SCALE * 1.25;
/**
 * How big the animal is on the field right now (bulls are bigger, calves are still growing); used for the picture
 * and the Size sort. `growth` is a calf's progress 0…1, null for a grown-up (or dead) animal — the same scale
 * Animal.applyScale draws it at, so a small calf never sorts above a huge bull.
 */
const realSize = (r: SequenceRecord, growth: number | null) => {
  const adult = (r.sex === 'male' ? BULL_SCALE : COW_SCALE) * drawnSize(r.size);
  return growth === null ? adult : CALF_SCALE + (adult - CALF_SCALE) * growth;
};
const lookWidth = (size: number) => Math.round(LOOK_MAX_W * Math.min(1, size / BIGGEST) ** 0.7);

export interface SequencingRecordsOptions {
  records(): readonly SequenceRecord[];
  /** Name of an animal, living or not ("Daisy", or "Cow #3" if unnamed). */
  nameOf(animalId: number): string;
  isAlive(animalId: number): boolean;
  /** One of the M.Sc. level's institute animals: not on the farm, but not dead either (marked with the institute's picture). */
  isReference(animalId: number): boolean;
  /** What the card on hovering an animal's picture shows: as the field's animal card (name, status, records). */
  animalInfo(animalId: number): {
    readonly title: string;
    readonly status: string;
    /** Gone from the farm: the card shows the field's grave beside the name. */
    readonly gone: boolean;
    readonly records: readonly AnimalRecord[];
  };
  /** A living calf's growth, 0…1; null for a grown-up animal or one no longer on the farm. */
  growth(animalId: number): number | null;
  /** Positions proven by an accepted paper: what each affects and what each base does there. */
  proven(): ReadonlyMap<number, ProvenGene>;
  /** Unsaved guesses, shared with the analyst's office (saved ones go to the notebook's Gene guesses). */
  drafts: GuessDrafts;
  /**
   * What has been measured of each animal (by id), as shown in the table: average milk fat and how often
   * she milks (from a record-keeping worker's notes) and meat quality (seen when slaughtered).
   */
  measurements(): ReadonlyMap<number, Measured>;
  /** The name the player gave a living animal (null: none, it shows as "Cow #3"). */
  nickname(animalId: number): string | null;
  /** Renames a living animal (empty: back to its number); returns why it can't, or null when done. */
  rename(animalId: number, name: string): string | null;
}

/** An animal's measured traits, ready to show; null where nothing was measured. */
export interface Measured {
  readonly fat: string | null;
  readonly milk: string | null;
  readonly meat: string | null;
  /** Share of its calves born dead, e.g. "25%" (null: no calves born yet). */
  readonly stillborn: string | null;
  /** The same as numbers, for sorting: average fat, average time between cartons (ms), meat quality. */
  readonly fatValue: number | null;
  readonly milkMs: number | null;
  readonly meatValue: number | null;
  readonly stillbornValue: number | null;
}

/** The sorts by a measured trait, and how to read it (higher = better: fat and meat; milk rate: more often = better). */
const MEASURED_SORTS: Partial<Record<SortKey, (m: Measured) => number | null>> = {
  fat: (m) => m.fatValue,
  milk: (m) => (m.milkMs === null ? null : -m.milkMs),
  meat: (m) => m.meatValue,
  stillborn: (m) => m.stillbornValue,
};

/**
 * The DNA lab's window: a table of sequenced animals × positions (loci), with
 * each cell showing the two bases there. Click a position (column header or
 * any cell) to write down what it does and what each base does; saved, those
 * notes are the notebook's Gene guesses. (The analyst's plots are in the
 * analyst's office.)
 */
export class SequencingRecords {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly head: HTMLTableRowElement;
  private readonly body: HTMLTableSectionElement;
  private readonly editor: PositionEditor;
  private locus = 0;
  private sortKey: SortKey = 'recent';
  /** Clicking the active sort again flips it. */
  private sortReversed = false;
  private readonly sortSelect: HTMLDetailsElement;
  private readonly sortDir: HTMLButtonElement;
  /** The measured-trait columns shown (none by default; picked in the Columns dropdown). */
  private readonly columns = new Set<MeasureKey>();
  /** Animal ids in the order the player dragged the rows into (the "My order" sort). */
  private manualOrder: number[] = [];
  /** Leave bulls out of the table. */
  /** Which animals the table shows: all, only cows, or only bulls. */
  private sexShown: 'all' | Sex = 'all';
  private hideDead = false;
  /** Hide the M.Sc. level's institute animals (their toggle shows only when there are some). */
  private hideRefs = false;
  private refToggle!: HTMLElement;
  /** Show the bases at proven positions as what they do (+ and −, coats, the skull) instead of letters. */
  private signs = false;
  /** The positions proven by papers, as of the last refresh. */
  private proven: ReadonlyMap<number, ProvenGene> = new Map();
  /** The genotype filter: per position, '' (any), one base (at least one copy) or two (exactly that pair, any order). */
  private readonly geno: string[] = Array(NUM_LOCI).fill('');
  private readonly genoMenu: HTMLDetailsElement;
  /** The row being dragged by its grip, if any. */
  private draggedRow: HTMLTableRowElement | null = null;
  /** Bases in the cell the player clicked (highlighted in the editor), if any. */
  private cellBases: readonly Base[] = [];

  private readonly card: HTMLElement;
  /** The card shown while the pointer is on an animal's picture (its name, status and records). */
  private readonly info: HTMLElement;
  private readonly iconUrl: (key: string) => string;

  /** Coat pictures as data URLs, by texture key. */
  private readonly portraits = new Map<string, string>();

  private portrait(coat: CoatColor, sex: Sex): string {
    const key = cowTexture(this.scene, coat, sex);
    let url = this.portraits.get(key);
    if (!url) {
      url = textureDataUrl(this.scene, key);
      this.portraits.set(key, url);
    }
    return url;
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: SequencingRecordsOptions,
  ) {
    const el = document.createElement('div');
    el.className = 'seqres';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="seqres__card">
        <div class="seqres__header">
          <span class="seqres__title">${L('DNA lab', 'ДНК-лаборатория')}</span>
          <!-- the sorting and filters, in the title row between the title and the close button -->
          <div class="seqres__sortbar">${L('Sort by:', 'Порядок:')}
            <details class="seqres__menu seqres__sortmenu" data-sort-select>
              <summary aria-label="${L('Sort by', 'Порядок')}"><span data-sort-label>${SORTS[0].label}</span> ▾</summary>
              <div class="seqres__colsmenu">
                ${SORTS.map((o) => `<button type="button" data-sort="${o.key}"${SORT_TIPS[o.key] ? ` title="${SORT_TIPS[o.key]}"` : ''}>${o.label}</button>`).join('')}
              </div>
            </details>
            <button type="button" data-sort-dir title="${L('Reverse the order', 'Обратный порядок')}">↓</button>
            <details class="seqres__menu seqres__cols">
              <summary title="${L('Add the measured traits as columns', 'Добавить измеренные признаки как столбцы')}">${L('Columns', 'Столбцы')} ▾</summary>
              <div class="seqres__colsmenu">
                ${MEASURE_COLS.map((c) => `<label><input type="checkbox" data-col="${c.key}" /> ${c.label}</label>`).join('')}
              </div>
            </details>
            <details class="seqres__menu seqres__geno" data-geno-menu>
              <summary title="${L('Show only animals with these alleles', 'Показать только животных с этими аллелями')}"><span data-geno-label>${L('Genotype', 'Генотип')}</span> ▾</summary>
              <div class="seqres__colsmenu seqres__genomenu">
                <div class="seqres__genohint">${L(
                  'Type alleles at the positions you want. One letter (A): at least one copy, whatever the other. Two (AG): exactly this pair, in any order. Empty: any.',
                  'Введите аллели в нужных позициях. Одна буква (A): хотя бы одна копия, вторая любая. Две (AG): ровно эта пара, в любом порядке. Пусто: любые.',
                )}</div>
                <div class="seqres__genogrid">${Array.from({ length: NUM_LOCI }, (_, i) => `<label><span>${i + 1}</span><input type="text" maxlength="2" spellcheck="false" autocomplete="off" data-geno="${i}" /></label>`).join('')}</div>
                <button type="button" data-geno-clear>${L('Clear', 'Сбросить')}</button>
              </div>
            </details>
            <span class="seqres__show">
              <button type="button" data-sex="all" class="is-active">${L('All', 'Всех')}</button><button type="button" data-sex="female">${L('Cows', 'Коров')}</button><button type="button" data-sex="male">${L('Bulls', 'Быков')}</button>
            </span>
            <label class="seqres__hidedead" title="${L('Dead animals are shown — click to hide them', 'Мёртвые животные показаны — нажмите, чтобы скрыть')}"><input type="checkbox" data-hide-dead /><span class="seqres__nograve"><img data-grave-icon alt="${L('Hide dead', 'Скрыть мёртвых')}" /></span></label>
            <label class="seqres__hidedead seqres__hideref" style="display: none" title="${L("The institute's animals are shown — click to hide them", 'Животные института показаны — нажмите, чтобы скрыть')}"><input type="checkbox" data-hide-ref /><span class="seqres__nograve"><img src="${artFileUrl('institute.png')}" alt="${L("Hide the institute's animals", 'Скрыть животных института')}" /></span></label>
          </div>
          <button type="button" class="seqres__close" title="${L('Close (Esc)', 'Закрыть (Esc)')}">✕</button>
        </div>
        <div class="seqres__tablewrap">
          <table class="seqres__table">
            <thead><tr></tr></thead>
            <tbody></tbody>
          </table>
        </div>
        <div class="seqres__foot"></div>
      </div>`;
    this.card = el.querySelector('.seqres__card')!;
    this.editor = new PositionEditor(opts.drafts);
    this.card.insertBefore(this.editor.el, el.querySelector('.seqres__foot'));
    this.head = el.querySelector('thead tr')!;
    this.body = el.querySelector('tbody')!;

    // Showing all animals, only cows or only bulls.
    for (const b of el.querySelectorAll<HTMLButtonElement>('[data-sex]')) {
      b.addEventListener('click', () => {
        this.sexShown = b.dataset.sex as 'all' | Sex;
        el.querySelectorAll('[data-sex]').forEach((x) => x.classList.toggle('is-active', x === b));
        this.refresh();
      });
    }
    // The genotype filter: letters typed per position (Latin, or the Cyrillic look-alikes on a Russian keyboard).
    this.genoMenu = el.querySelector<HTMLDetailsElement>('[data-geno-menu]')!;
    const toBases = (v: string) =>
      v
        .toUpperCase()
        .replace(/А/g, 'A')
        .replace(/С/g, 'C')
        .replace(/Т/g, 'T')
        .replace(/Г/g, 'G')
        .replace(/[^ACGT]/g, '')
        .slice(0, 2);
    for (const box of el.querySelectorAll<HTMLInputElement>('[data-geno]')) {
      box.addEventListener('input', () => {
        const v = toBases(box.value);
        if (box.value !== v) box.value = v;
        this.geno[Number(box.dataset.geno)] = v;
        this.refresh();
      });
    }
    el.querySelector('[data-geno-clear]')!.addEventListener('click', () => {
      this.geno.fill('');
      el.querySelectorAll<HTMLInputElement>('[data-geno]').forEach((b) => (b.value = ''));
      this.refresh();
    });
    // Hiding animals that are gone (sold, slaughtered, dead): the checkbox shows the field's grave instead of a word.
    const grave = el.querySelector<HTMLImageElement>('[data-grave-icon]')!;
    if (scene.textures.exists('grave')) grave.src = textureDataUrl(scene, 'grave');
    // Hiding animals that are gone (sold, slaughtered, dead).
    const hideDead = el.querySelector<HTMLInputElement>('[data-hide-dead]')!;
    hideDead.addEventListener('change', () => {
      this.hideDead = hideDead.checked;
      hideDead.parentElement!.title = hideDead.checked
        ? L('Dead animals are hidden — click to show them', 'Мёртвые животные скрыты — нажмите, чтобы показать')
        : L('Dead animals are shown — click to hide them', 'Мёртвые животные показаны — нажмите, чтобы скрыть');
      this.refresh();
    });
    // Hiding the M.Sc. level's institute animals, the same way (the institute's picture, crossed out while hidden).
    this.refToggle = el.querySelector<HTMLElement>('.seqres__hideref')!;
    const hideRefs = el.querySelector<HTMLInputElement>('[data-hide-ref]')!;
    hideRefs.addEventListener('change', () => {
      this.hideRefs = hideRefs.checked;
      this.refToggle.title = hideRefs.checked
        ? L("The institute's animals are hidden — click to show them", 'Животные института скрыты — нажмите, чтобы показать')
        : L("The institute's animals are shown — click to hide them", 'Животные института показаны — нажмите, чтобы скрыть');
      this.refresh();
    });
    // At positions proven by a paper, the bases can show what they do instead of their letters (the switch is in
    // the table head, above the chromosome numbers).
    this.head.addEventListener('change', (e) => {
      const box = e.target as HTMLInputElement;
      if (!box.matches('[data-signs]')) return;
      this.signs = box.checked;
      this.refresh();
    });

    // Sorting: a dropdown, and a button to reverse the order (your own order has no direction).
    this.sortSelect = el.querySelector<HTMLDetailsElement>('[data-sort-select]')!;
    this.sortDir = el.querySelector<HTMLButtonElement>('[data-sort-dir]')!;
    for (const b of this.sortSelect.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
      b.addEventListener('click', () => {
        [this.sortKey, this.sortReversed] = [b.dataset.sort as SortKey, false];
        this.sortSelect.open = false;
        this.refresh();
      });
    }
    this.sortDir.addEventListener('click', () => {
      if (this.sortKey === 'manual') return;
      this.sortReversed = !this.sortReversed;
      this.refresh();
    });
    // The measured traits as columns: off unless picked in the Columns dropdown.
    for (const box of el.querySelectorAll<HTMLInputElement>('[data-col]')) {
      box.addEventListener('change', () => {
        const key = box.dataset.col as MeasureKey;
        if (box.checked) this.columns.add(key);
        else this.columns.delete(key);
        this.renderHead();
        this.refresh();
      });
    }
    // a click outside a dropdown closes it (and opening one closes the other)
    const menus = [...el.querySelectorAll<HTMLDetailsElement>('.seqres__menu')];
    el.addEventListener('click', (e) => {
      for (const m of menus) if (m.open && !m.contains(e.target as Node)) m.open = false;
    });

    this.renderHead();

    // Pick a position by clicking its header or any cell in its column.
    // Renaming: the ✎ beside a living animal's name, or a double-click on the name.
    this.body.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('.seqres__rename');
      if (button) this.startRename(button.closest('th')!);
    });
    this.body.addEventListener('dblclick', (e) => {
      const th = (e.target as HTMLElement).closest<HTMLElement>('th.seqres__animal');
      if (th?.querySelector('.seqres__rename')) this.startRename(th);
    });

    el.querySelector('table')!.addEventListener('click', (e) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-locus]');
      if (!cell) return;
      this.cellBases = (cell.dataset.bases ?? '').split('').filter(Boolean) as Base[];
      this.selectLocus(Number(cell.dataset.locus));
    });

    // A guess edited (here or in the analyst's office), saved or discarded: update its column.
    opts.drafts.onChange((locus) => {
      this.renderHeaderTag(locus);
      this.renderCellTitles(locus);
    });

    // Close on the backdrop, the ✕ or Esc; keep keys away from the game's shortcuts.
    this.setUpRowDragging(el.querySelector('.seqres__tablewrap')!);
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

    // Hovering an animal's picture shows its card, as clicking it on the field does (read only: no buttons here).
    this.iconUrl = recordIconUrls(scene);
    this.info = document.createElement('div');
    this.info.className = 'animal-card seqres__info';
    this.info.style.display = 'none';
    el.appendChild(this.info);
    this.body.addEventListener('pointerover', (e) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>('.seqres__looks');
      const id = Number(cell?.closest('tr')?.dataset.animal);
      if (cell && Number.isFinite(id)) this.showInfo(id, cell);
    });
    this.body.addEventListener('pointerout', (e) => {
      const cell = (e.target as HTMLElement).closest('.seqres__looks');
      if (cell && !cell.contains(e.relatedTarget as Node | null)) this.hideInfo();
    });
    el.querySelector('.seqres__tablewrap')?.addEventListener('scroll', () => this.hideInfo());

    this.dom = scene.add
      .dom(GAME_WIDTH / 2, GAME_HEIGHT / 2, el)
      .setDepth(HUD_DEPTH + 50)
      .setVisible(false);
  }

  get isOpen(): boolean {
    return this.dom.visible;
  }

  /** What the player is looking at (for the tutorial): the sort and the selected position. */
  get state(): { sort: string; locus: number } {
    return { sort: this.sortKey, locus: this.locus };
  }

  /** An element of this window, e.g. '[data-sort="color"]' (for the tutorial's spotlight). */
  find(selector: string): HTMLElement | null {
    return this.isOpen ? this.card.querySelector<HTMLElement>(selector) : null;
  }

  open(): void {
    this.dom.setVisible(true);
    this.refresh();
  }

  close(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.hideInfo();
    this.dom.setVisible(false);
  }

  /** Opens the window at a position (its column selected, its note in the editor). */
  openAt(locus: number): void {
    this.cellBases = [];
    this.locus = locus;
    this.open();
  }

  /** Redraws the table (call when new results arrive). */
  /** Column headers: animal, its looks, the measured traits picked, then position number + what the player thinks it affects. */
  private renderHead(): void {
    this.head.innerHTML =
      `<th class="seqres__animal">${L('Animal', 'Животное')}</th><th class="seqres__looks">${L('Looks', 'Вид')}</th>` +
      MEASURE_COLS.filter((c) => this.columns.has(c.key)).map((c) => `<th class="seqres__measure" title="${c.tip}">${c.head}</th>`).join('') +
      `<th class="seqres__chr"><label class="seqres__signtoggle"><input type="checkbox" data-signs aria-label="${L('Show what the alleles do', 'Показать, что делают аллели')}" />${LETTERS_ICON}${SIGNS_ICON}</label>` +
      `<span title="${L('Each cell shows chromosome 1 on top and chromosome 2 below, so you can read whole chromosomes along a row', 'В каждой клетке сверху хромосома 1, снизу хромосома 2 — вдоль строки читается целая хромосома')}">${L('chr', 'хр')}</span></th>` +
      Array.from(
        { length: NUM_LOCI },
        (_, i) => `<th data-locus="${i}"><div class="seqres__num">${i + 1}</div><div class="seqres__tag"></div></th>`,
      ).join('');
    for (let i = 0; i < NUM_LOCI; i++) this.renderHeaderTag(i);
    this.syncSignToggle();
  }

  /** The allele-pictures switch: shown once a paper has proven a position, ticked while the pictures are on. */
  private syncSignToggle(): void {
    const label = this.head.querySelector<HTMLElement>('.seqres__signtoggle')!;
    label.style.display = this.proven.size ? '' : 'none';
    label.title = this.signs ? SIGNS_ON_TIP : SIGNS_OFF_TIP;
    label.querySelector<HTMLInputElement>('input')!.checked = this.signs;
  }

  /** Does an animal's DNA fit the genotype filter? Positions not read yet don't fit a position that is typed. */
  private genoMatches(loci: readonly (readonly [Base, Base] | null)[]): boolean {
    return this.geno.every((want, i) => {
      if (!want) return true;
      const pair = loci[i];
      if (!pair) return false;
      if (want.length === 1) return pair.includes(want as Base);
      return [...pair].sort().join('') === [...want].sort().join('');
    });
  }

  /** Shows an animal's card beside its picture (`cell`), kept inside the window. */
  private showInfo(animalId: number, cell: HTMLElement): void {
    const { title, status, gone, records } = this.opts.animalInfo(animalId);
    this.info.innerHTML = `<div class="animal-card__head"><span class="animal-card__title"></span><span class="animal-card__status"></span></div>
      <div class="animal-card__records"></div>`;
    this.info.querySelector('.animal-card__title')!.textContent = title;
    const statusEl = this.info.querySelector<HTMLElement>('.animal-card__status')!;
    statusEl.textContent = status;
    if (gone && this.scene.textures.exists('grave')) {
      const grave = document.createElement('img');
      grave.className = 'seqres__info-grave';
      grave.src = textureDataUrl(this.scene, 'grave');
      grave.alt = '';
      statusEl.appendChild(grave);
    }
    fillRecords(this.info.querySelector('.animal-card__records')!, records, this.iconUrl);
    this.info.style.display = '';
    // the window is drawn scaled to fit: work in its own (unscaled) pixels
    const root = this.info.parentElement!;
    const rb = root.getBoundingClientRect();
    const cb = cell.getBoundingClientRect();
    const scale = rb.width / root.offsetWidth || 1;
    const w = this.info.offsetWidth;
    const h = this.info.offsetHeight;
    let x = (cb.right - rb.left) / scale + 6;
    if (x + w > GAME_WIDTH - 8) x = (cb.left - rb.left) / scale - w - 6;
    const y = Math.min(Math.max(8, (cb.top - rb.top) / scale - 6), GAME_HEIGHT - h - 8);
    this.info.style.left = `${Math.max(8, x)}px`;
    this.info.style.top = `${y}px`;
  }

  private hideInfo(): void {
    this.info.style.display = 'none';
  }

  refresh(): void {
    this.hideInfo();
    if (!this.isOpen) return;
    const all = this.opts.records();
    // the institute toggle only on a farm that has institute animals (the M.Sc. level)
    const hasRefs = all.some((r) => this.opts.isReference(r.animalId));
    this.refToggle.style.display = hasRefs ? '' : 'none';
    // the allele-pictures switch once a paper has proven a position
    this.proven = this.opts.proven();
    this.syncSignToggle();
    const records = this.sorted(
      all.filter((r) => {
        const reference = this.opts.isReference(r.animalId);
        return (
          (this.sexShown === 'all' || r.sex === this.sexShown) &&
          !(this.hideDead && !this.opts.isAlive(r.animalId) && !reference) &&
          !(this.hideRefs && reference) &&
          this.genoMatches(r.loci)
        );
      }),
    );
    const genoCount = this.geno.filter(Boolean).length;
    this.genoMenu.querySelector('[data-geno-label]')!.textContent = L('Genotype', 'Генотип') + (genoCount ? ` (${genoCount})` : '');
    this.genoMenu.classList.toggle('is-filtering', genoCount > 0);
    this.sortSelect.querySelector('[data-sort-label]')!.textContent = SORTS.find((o) => o.key === this.sortKey)!.label;
    for (const b of this.sortSelect.querySelectorAll<HTMLElement>('[data-sort]')) b.classList.toggle('is-active', b.dataset.sort === this.sortKey);
    this.sortDir.textContent = this.sortReversed ? '↑' : '↓';
    this.sortDir.disabled = this.sortKey === 'manual';
    this.body.replaceChildren();
    if (records.length === 0) {
      this.body.innerHTML = `<tr><td class="seqres__empty" colspan="${NUM_LOCI + 3 + this.columns.size}">${
        all.length
          ? this.geno.some(Boolean)
            ? L('No animal has this genotype (animals not sequenced at a position you typed are left out).', 'Ни у одного животного нет такого генотипа (животные, у которых эта позиция не прочитана, не показываются).')
            : hasRefs
              ? L(
                  "Every sequenced animal is hidden — show All, or click a crossed-out picture: the grave shows the dead, the institute its animals.",
                  'Все секвенированные животные скрыты — выберите «Всех» или нажмите на зачёркнутый значок: могила покажет мёртвых, институт — своих животных.',
                )
              : L('Every sequenced animal is hidden — show All, or click the crossed-out grave to show the dead.', 'Все секвенированные животные скрыты — выберите «Всех» или нажмите на зачёркнутую могилу, чтобы показать мёртвых.')
          : L('No animals sequenced yet. Drag an animal onto the DNA lab to read its DNA.', 'Пока никто не секвенирован. Перетащите животное на ДНК-лабораторию, чтобы прочитать его ДНК.')
      }</td></tr>`;
    }
    const measured = this.opts.measurements();
    const cell = (v: string | null | undefined) => `<td class="seqres__measure${v ? '' : ' is-none'}">${v ?? '–'}</td>`;
    for (const r of records) {
      const tr = document.createElement('tr');
      const m = measured.get(r.animalId);
      tr.dataset.animal = String(r.animalId);
      const alive = this.opts.isAlive(r.animalId);
      const reference = this.opts.isReference(r.animalId);
      // after the name: ✎ to rename a living animal, the institute's picture for an institute animal (M.Sc.), † for one that is gone
      const mark = alive
        ? `<button type="button" class="seqres__rename" title="${L('Rename', 'Переименовать')}">✎</button>`
        : reference
          ? ` <img class="seqres__ref" src="${artFileUrl('institute.png')}" alt="${L('institute', 'институт')}" title="${L("From the institute's herd: your supervisor's records", 'Из стада института: данные научного руководителя')}">`
          : ' †';
      tr.innerHTML =
        `<th class="seqres__animal${alive || reference ? '' : ' is-gone'}">
           <span class="seqres__grip" title="${L('Hold to drag the row to a new place', 'Зажмите, чтобы перетащить строку на новое место')}">⠿</span><span class="seqres__sex">${r.sex === 'female' ? '♀' : '♂'}</span> <span class="seqres__name"${alive ? ` title="${L('Double-click to rename', 'Двойное нажатие ЛКМ — переименовать')}"` : ''}>${escapeHtml(this.opts.nameOf(r.animalId))}</span>${mark}</th>` +
        `<td class="seqres__looks"><img src="${this.portrait(r.coat, r.sex)}" alt="" style="width:${lookWidth(realSize(r, this.opts.growth(r.animalId)))}px"></td>` +
        MEASURE_COLS.filter((c) => this.columns.has(c.key)).map((c) => cell(m?.[c.key])).join('') +
        `<td class="seqres__chr"><span>1</span><span>2</span></td>` +
        // Chromosome 1's base on top, chromosome 2's below: read whole chromosomes along each line.
        r.loci
          .map((l, i) => {
            if (!l) return `<td data-locus="${i}" class="is-unread"><span>·</span><span>·</span></td>`;
            const signs = this.signs ? this.proven.get(i)?.signs : undefined;
            return signs
              ? `<td data-locus="${i}" data-bases="${l[0]}${l[1]}" class="is-signs">${this.signHtml(signs[l[0]])}${this.signHtml(signs[l[1]])}</td>`
              : `<td data-locus="${i}" data-bases="${l[0]}${l[1]}"><span class="base base--${l[0]}">${l[0]}</span><span class="base base--${l[1]}">${l[1]}</span></td>`;
          })
          .join('');
      this.body.appendChild(tr);
    }
    for (let i = 0; i < NUM_LOCI; i++) {
      this.renderHeaderTag(i);
      this.renderCellTitles(i);
    }
    this.selectLocus(this.locus);
  }

  /**
   * Drag a row by its grip (⠿) to move it: the rows reorder live, and on
   * release the table switches to "My order" with the new arrangement.
   */
  private setUpRowDragging(wrap: HTMLElement): void {
    this.body.addEventListener('pointerdown', (e) => {
      const grip = (e.target as HTMLElement).closest('.seqres__grip');
      const row = grip?.closest('tr');
      if (!grip || !row || e.button !== 0) return;
      e.preventDefault();
      (grip as HTMLElement).setPointerCapture(e.pointerId);
      this.draggedRow = row;
      row.classList.add('is-dragging');
      this.body.classList.add('is-reordering');
    });
    this.body.addEventListener('pointermove', (e) => {
      const row = this.draggedRow;
      if (!row) return;
      // Scroll when dragging near the top or bottom edge.
      const box = wrap.getBoundingClientRect();
      if (e.clientY < box.top + 30) wrap.scrollTop -= 12;
      else if (e.clientY > box.bottom - 20) wrap.scrollTop += 12;
      // Put the row before the first other row whose middle is below the pointer.
      const next = [...this.body.rows].find((other) => {
        if (other === row) return false;
        const r = other.getBoundingClientRect();
        return e.clientY < r.top + r.height / 2;
      });
      if (next) {
        if (row.nextElementSibling !== next) next.before(row);
      } else if (this.body.lastElementChild !== row) this.body.appendChild(row);
    });
    const drop = () => {
      const row = this.draggedRow;
      if (!row) return;
      this.draggedRow = null;
      row.classList.remove('is-dragging');
      this.body.classList.remove('is-reordering');
      // The rows shown take their new order; hidden rows (bulls) keep their places in between.
      const shown = [...this.body.rows].map((r) => Number(r.dataset.animal)).filter((id) => !Number.isNaN(id));
      const shownSet = new Set(shown);
      const previous = this.sorted([...this.opts.records()]).map((r) => r.animalId); // as the table showed them, bulls included
      let k = 0;
      this.manualOrder = previous.map((id) => (shownSet.has(id) ? shown[k++] : id));
      [this.sortKey, this.sortReversed] = ['manual', false];
      this.refresh();
    };
    this.body.addEventListener('pointerup', drop);
    this.body.addEventListener('pointercancel', drop);
  }

  /** Records in the chosen order; ties fall back to the most recently updated. */
  private sorted(records: SequenceRecord[]): SequenceRecord[] {
    const name = (r: SequenceRecord) => this.opts.nameOf(r.animalId);
    const color = (r: SequenceRecord) => COLOR_ORDER.indexOf(coatMainColor(r.coat));
    const patched = (r: SequenceRecord) => (isPatched(r.coat) ? 0 : 1);
    const compare: Record<SortKey, (a: SequenceRecord, b: SequenceRecord) => number> = {
      recent: () => 0,
      // Animals not placed yet (newly sequenced) come first, newest on top.
      manual: (a, b) => this.manualOrder.indexOf(a.animalId) - this.manualOrder.indexOf(b.animalId),
      name: (a, b) => name(a).localeCompare(name(b), undefined, { numeric: true }),
      size: (a, b) => realSize(b, this.opts.growth(b.animalId)) - realSize(a, this.opts.growth(a.animalId)), // largest first, as drawn now
      color: (a, b) => color(a) - color(b) || patched(b) - patched(a), // by main color: black, brown, red, white; solid first
      patches: (a, b) => patched(a) - patched(b) || color(a) - color(b), // patched first
      // (the measured traits are sorted below)
      fat: () => 0,
      milk: () => 0,
      meat: () => 0,
      stillborn: () => 0,
    };
    const dir = this.sortReversed ? -1 : 1;
    // By a measured trait: the best first (reversed: the worst first); animals never measured always come last.
    const measuredBy = MEASURED_SORTS[this.sortKey];
    if (measuredBy) {
      const measured = this.opts.measurements();
      const value = (r: SequenceRecord) => {
        const m = measured.get(r.animalId);
        return m ? measuredBy(m) : null;
      };
      return records.sort((a, b) => {
        const va = value(a);
        const vb = value(b);
        if (va === null || vb === null) return (va === null ? 1 : 0) - (vb === null ? 1 : 0) || b.updated - a.updated;
        return dir * (vb - va) || b.updated - a.updated;
      });
    }
    return records.sort((a, b) => dir * (compare[this.sortKey](a, b) || b.updated - a.updated));
  }

  private selectLocus(locus: number): void {
    this.locus = locus;
    for (const cell of this.dom.node.querySelectorAll<HTMLElement>('[data-locus]')) {
      cell.classList.toggle('is-selected', Number(cell.dataset.locus) === locus);
    }
    this.editor.show(locus, this.cellBases);
  }

  /** Turns the animal's name into a text box: Enter (or clicking elsewhere) saves, Esc cancels. */
  private startRename(th: HTMLElement): void {
    const id = Number(th.closest('tr')!.dataset.animal);
    const name = th.querySelector<HTMLElement>('.seqres__name');
    if (!name || th.querySelector('input')) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'seqres__nameinput';
    input.maxLength = MAX_NAME_LENGTH;
    input.autocomplete = 'off';
    input.dataset.ownEscape = ''; // Esc cancels the renaming, not the whole window
    input.value = this.opts.nickname(id) ?? '';
    input.placeholder = name.textContent ?? '';
    name.replaceWith(input);
    th.querySelector('.seqres__rename')?.remove();
    th.classList.add('is-renaming');
    input.focus({ preventScroll: true });
    input.select();
    let done = false;
    const finish = (save: boolean) => {
      if (done) return;
      if (save) {
        const error = this.opts.rename(id, input.value);
        if (error) {
          input.classList.add('is-error');
          input.title = error;
          input.focus({ preventScroll: true });
          return;
        }
      }
      done = true;
      this.refresh();
    };
    input.addEventListener('input', () => {
      input.classList.remove('is-error');
      input.title = '';
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(true);
      else if (e.key === 'Escape') {
        e.stopPropagation();
        finish(false);
      }
    });
    // Clicking elsewhere saves a free name (a taken one is dropped).
    input.addEventListener('blur', () => {
      if (done) return;
      done = true;
      this.opts.rename(id, input.value);
      this.refresh();
    });
  }

  private renderHeaderTag(locus: number): void {
    const th = this.head.querySelector<HTMLElement>(`th[data-locus="${locus}"]`)!;
    const g = this.opts.drafts.shown(locus);
    const dirty = this.opts.drafts.has(locus);
    // a position proven by a paper: what it really affects, as its trait's icon
    const proven = this.proven.get(locus);
    const affects = proven ? proven.affects : g.affects;
    const option = AFFECTS_OPTIONS.find((o) => o.value === affects) ?? AFFECTS_OPTIONS[0];
    const tag = th.querySelector<HTMLElement>('.seqres__tag')!;
    const icon = proven ? this.traitIcon(affects) : null;
    if (icon) tag.innerHTML = `<img src="${icon}" alt="${option.short}" />${dirty ? '•' : ''}`;
    else tag.textContent = option.short + (dirty ? '•' : '');
    th.dataset.affects = affects || 'unknown';
    th.classList.toggle('is-draft', dirty);
    th.title =
      `${L('Position', 'Позиция')} ${locus + 1}: ${affects ? option.label : L('not sure yet', 'пока неясно')}` +
      (proven ? L(' (proven by your paper)', ' (подтверждено вашей статьёй)') : '') +
      `${g.notes ? `\n${g.notes}` : ''}` +
      (dirty ? L('\n• not saved to the notebook yet', '\n• ещё не сохранено в блокнот') : '');
  }

  /** The icon of what a proven position affects (a picture URL), or null for a position that does nothing. */
  private traitIcon(affects: string): string | null {
    const key = TRAIT_ICONS[affects];
    if (key) return this.iconUrl(key);
    const coat = TRAIT_COATS[affects];
    return coat ? this.portrait(coat, 'female') : null;
  }

  /** One base at a proven position, drawn as what it does. */
  private signHtml(sign: AlleleSign): string {
    if (sign === 'up') return `<span class="sign sign--plus">${PLUS}</span>`;
    if (sign === 'down') return `<span class="sign sign--minus">${MINUS}</span>`;
    if (sign === 'zero') return '<span class="sign sign--zero">0</span>';
    if (sign === 'lethal') return `<span class="sign"><img class="sign__skull" src="${this.iconUrl('cat-lethal')}" alt="" /></span>`;
    // no effect (not white, not lethal, a position doing nothing): a see-through cow
    const coat = SIGN_COATS[sign];
    return `<span class="sign"><img class="sign__cow${coat ? '' : ' is-clear'}" src="${this.portrait(coat ?? 'brown', 'female')}" alt="" /></span>`;
  }

  /** Hovering a cell shows the player's notes for the two bases in it. */
  private renderCellTitles(locus: number): void {
    const g = this.opts.drafts.shown(locus);
    const effectLabel = (b: Base) => {
      const e = g.effects[b];
      return e ? ` [${e}]` : '';
    };
    for (const td of this.body.querySelectorAll<HTMLElement>(`td[data-locus="${locus}"]`)) {
      const bases = (td.dataset.bases ?? '').split('') as Base[];
      td.title =
        bases.length === 2
          ? `${L('Position', 'Позиция')} ${locus + 1}: ${bases[0]} / ${bases[1]}\n` +
            [...new Set(bases)].map((b) => `${b}${effectLabel(b)}: ${g.alleles[b] || L('(no note)', '(нет заметки)')}`).join('\n')
          : L(`Position ${locus + 1}: not read yet`, `Позиция ${locus + 1}: ещё не прочитана`);
    }
  }
}

/** The allele-pictures switch's hover notes, off and on. */
const SIGNS_OFF_TIP = L(
  'Alleles are shown as letters — click to show what they do (at the positions proven by your papers)',
  'Аллели показаны буквами — нажмите, чтобы показать, что они делают (в генах, подтверждённых вашими статьями)',
);
const SIGNS_ON_TIP = L(
  'Alleles at the positions proven by your papers show what they do — click to show letters',
  'Аллели в генах, подтверждённых вашими статьями, показаны значками — нажмите, чтобы показать буквы',
);

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
