import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_DEPTH } from '../config';
import { BASES, NUM_LOCI, type Base } from '../genetics/genome';
import { AFFECTS_OPTIONS, affectsLabel, type GeneGuesses } from '../guesses';
import { PUBLISH_COST, type Publication } from '../publishing';
import { fatText } from '../products';
import { fillEffectSelect, lockIfKnown } from './guessWidgets';
import { cowTexture, textureDataUrl } from '../textures';
import type { FinancesTab } from './FinancesTab';
import type { StillbornTab } from './StillbornTab';
import { animalTexts, fitPedigreeNames, relativesOf, renderPedigree, type BreedingHistory } from './Pedigree';
import { isTextEntry, keepKeyInWindow } from './keys';
import { L } from '../lang';
import { dateOn, formatDate } from '../calendar';

type NotebookTab = 'notes' | 'history' | 'stillborns' | 'genes' | 'workers' | 'finances' | 'stats';

/** One row of the worker's milk records. */
export interface WorkerNoteRow {
  readonly animal: string;
  readonly bottles: number;
  readonly averageQuality: number;
  /** e.g. "every 23 h", or "–" with fewer than two bottles. */
  readonly gap: string;
  /** The same gap in ms, for sorting (null with fewer than two bottles). */
  readonly gapMs: number | null;
  /** Is the cow still on the farm? */
  readonly alive: boolean;
}

/** The worker-record columns, in table order: heading and the value it sorts by (null sorts last). */
const WORKER_COLUMNS = [
  { key: 'animal', label: L('Cow', 'Корова'), value: (r: WorkerNoteRow) => r.animal },
  { key: 'bottles', label: L('Cartons', 'Упаковки'), value: (r: WorkerNoteRow) => r.bottles },
  { key: 'average', label: L('Avg fat', 'Ср. жирн.'), value: (r: WorkerNoteRow) => r.averageQuality },
  { key: 'gap', label: L('Milks', 'Доится'), value: (r: WorkerNoteRow) => r.gapMs },
] as const;
type WorkerSort = (typeof WORKER_COLUMNS)[number]['key'];

export interface WorkerNotes {
  /** How many hired workers keep records. */
  readonly recorders: number;
  readonly rows: readonly WorkerNoteRow[];
}


/**
 * The player's field notebook, with two tabs:
 *  - My notes: a sheet of lined paper to write observations on.
 *  - Breeding history: matings and births, recorded automatically (read-only).
 *  - Stillborns: pairs that had a calf born dead, and a table to find the lethal position.
 *  - Gene guesses: the player's hypotheses about what each locus and each base
 *    (allele) at it does, or that it does nothing.
 *  - Worker's notes: per-cow milk records kept by record-keeping milk collectors.
 *  - Finances: coins in and out per month, by source (each can be switched off).
 * Built from HTML (via Phaser's DOM layer) so typing, selection, copy/paste and
 * scrolling behave like a normal text box. Notes live as long as the game does.
 */
/** Publishing papers about the player's gene guesses (Gene guesses tab). */
export interface Publisher {
  publications(): readonly Publication[];
  /** Publishes a paper on the guess about one position (0-based): the verdict, or why it couldn't be published. */
  publish(locus: number): Publication | string;
}

export class Notebook {
  /** Worker records: the column they're sorted by (null = the order the worker wrote them) and its direction. */
  private workerSort: WorkerSort | null = null;
  private workerSortDown = true;
  /** Hide cows that have died or been slaughtered. */
  private workerHideDead = false;
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly textarea: HTMLTextAreaElement;
  private readonly history: HTMLElement;
  private readonly tree: HTMLElement;
  private readonly details: HTMLElement;
  private readonly list: HTMLElement;
  private historyView: 'tree' | 'list' = 'tree';
  /** The family tree's name search, and which of the animals found Enter shows next. */
  private readonly search: HTMLInputElement;
  private searchNext = 0;
  /** The animal whose relatives alone the family tree shows (null: everyone). */
  private treeFocus: number | null = null;
  /** Coat pictures for the family tree, by texture key. */
  private readonly portraits = new Map<string, string>();
  private readonly genes: HTMLElement;
  private readonly workers: HTMLElement;
  private readonly tabButtons: Record<NotebookTab, HTMLButtonElement>;
  private tab: NotebookTab = 'genes';

  constructor(
    private readonly scene: Phaser.Scene,
    /** The breeding history (names looked up when shown). */
    private readonly breedingHistory: () => BreedingHistory,
    /** Shared with the DNA lab and the analyst's office, which can edit the same guesses. */
    private readonly guesses: GeneGuesses,
    /** The milk records kept by workers (Worker's notes tab). */
    private readonly workerNotes: () => WorkerNotes,
    private readonly publisher: Publisher,
    /** Monthly income and spending (Finances tab). */
    private readonly finances: FinancesTab,
    /** Calves born dead, and which position might be to blame (Stillborns tab). */
    private readonly stillborns: StillbornTab,
    /** The farm's monthly statistics (Farm stats tab). */
    private readonly stats: { readonly el: HTMLElement; render(): void },
  ) {
    const el = document.createElement('div');
    el.className = 'notebook';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="notebook__paper">
        <div class="notebook__header">
          <span class="notebook__title">${L('Field notebook', 'Полевой блокнот')}</span>
          <div class="notebook__tabs">
            <button type="button" data-tab="genes">${L('Gene guesses', 'Догадки о генах')}</button>
            <button type="button" data-tab="history">${L('Breeding history', 'Родословная')}</button>
            <button type="button" data-tab="stillborns">${L('Stillborns', 'Выкидыши')}</button>
            <button type="button" data-tab="workers">${L("Worker's notes", 'Записи работника')}</button>
            <button type="button" data-tab="finances">${L('Finances', 'Финансы')}</button>
            <button type="button" data-tab="stats">${L('Farm stats', 'Статистика')}</button>
            <button type="button" data-tab="notes">${L('My notes', 'Мои заметки')}</button>
          </div>
          <button type="button" class="notebook__close" title="${L('Close (Esc)', 'Закрыть (Esc)')}">✕</button>
        </div>
        <textarea class="notebook__text" spellcheck="false"
          placeholder="${L('Write down what you notice about your herd…&#10;&#10;e.g. Daisy gives top-quality milk.&#10;Daisy × Ferdinand: two red calves so far.', 'Записывайте, что замечаете в стаде…&#10;&#10;Например: Зорька даёт отличное молоко.&#10;Зорька × Фердинанд: пока два рыжих телёнка.')}"></textarea>
        <div class="notebook__history">
          <div class="history__bar">
            <button type="button" data-view="tree" class="is-active">${L('Family tree', 'Древо')}</button>
            <button type="button" data-view="list">${L('List', 'Список')}</button>
            <span class="history__hint">${L('Click an animal or a knot ● to see its crossings. Clicking an animal shows only its close family; right-click shows everyone.', 'Нажмите на животное или узел ●, чтобы увидеть скрещивания. ЛКМ по животному — только его близкая родня; ПКМ — все.')}</span>
            <span class="history__focus"></span>
            <input type="search" class="history__search" autocomplete="off" spellcheck="false"
              placeholder="${L('Find by name…', 'Найти по имени…')}" aria-label="${L('Find an animal by name', 'Найти животное по имени')}"
              title="${L('Type a name: the animals found light up. Enter shows the next one with its close family.', 'Введите имя: найденные животные подсвечиваются. Enter показывает следующее вместе с близкой роднёй.')}" />
            <span class="history__found"></span>
          </div>
          <div class="history__tree" tabindex="0"></div>
          <div class="history__details"></div>
          <div class="history__list" tabindex="0"></div>
        </div>
        <div class="notebook__genes">${publishBarHtml()}${genesTableHtml()}</div>
        <div class="notebook__workers"></div>
      </div>`;
    stats.el.classList.add('notebook__stats');
    el.querySelector('.notebook__paper')!.append(stillborns.el, finances.el, stats.el);
    this.textarea = el.querySelector('textarea')!;
    this.history = el.querySelector('.notebook__history')!;
    this.tree = el.querySelector('.history__tree')!;
    this.details = el.querySelector('.history__details')!;
    this.list = el.querySelector('.history__list')!;
    // Search by name: typing lights up the animals found; Enter shows the next one with its close family
    this.search = el.querySelector<HTMLInputElement>('.history__search')!;
    this.search.addEventListener('input', () => {
      this.searchNext = 0;
      this.applySearch(true);
    });
    this.search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const found = this.searchMatches();
      if (!found.length) return;
      const id = found[this.searchNext % found.length];
      this.searchNext++;
      if (this.historyView === 'tree') {
        if (id === this.treeFocus) this.centerNode(id);
        else this.focusTree(id);
      }
    });
    for (const b of el.querySelectorAll<HTMLButtonElement>('[data-view]')) {
      b.addEventListener('click', () => {
        this.historyView = b.dataset.view as 'tree' | 'list';
        el.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('is-active', x === b));
        this.renderHistory();
        this.scrollHistoryToEnd();
      });
    }
    this.genes = el.querySelector('.notebook__genes')!;
    this.workers = el.querySelector('.notebook__workers')!;
    // Worker records: click a column heading to sort by it (again to reverse).
    this.workers.addEventListener('click', (e) => {
      const key = (e.target as HTMLElement).closest<HTMLElement>('th[data-sort]')?.dataset.sort as WorkerSort | undefined;
      if (!key) return;
      if (this.workerSort === key) this.workerSortDown = !this.workerSortDown;
      else {
        this.workerSort = key;
        this.workerSortDown = key !== 'animal'; // numbers: biggest first; names: A to Z
      }
      this.renderWorkerNotes();
    });
    this.workers.addEventListener('change', (e) => {
      const box = e.target as HTMLInputElement;
      if (!box.matches('input[data-hide-dead]')) return;
      this.workerHideDead = box.checked;
      this.renderWorkerNotes();
    });
    this.tabButtons = {
      notes: el.querySelector('[data-tab="notes"]')!,
      history: el.querySelector('[data-tab="history"]')!,
      stillborns: el.querySelector('[data-tab="stillborns"]')!,
      genes: el.querySelector('[data-tab="genes"]')!,
      workers: el.querySelector('[data-tab="workers"]')!,
      finances: el.querySelector('[data-tab="finances"]')!,
      stats: el.querySelector('[data-tab="stats"]')!,
    };
    // Typing here updates the shared guesses; changes made elsewhere show up here.
    this.genes.querySelectorAll<HTMLTableRowElement>('tbody tr').forEach((row, locus) => {
      row.querySelector<HTMLSelectElement>('select[data-affects]')!.addEventListener('change', (e) =>
        this.guesses.update(locus, { affects: (e.target as HTMLSelectElement).value }, this),
      );
      for (const select of row.querySelectorAll<HTMLSelectElement>('select[data-effect]')) {
        select.addEventListener('change', () =>
          this.guesses.update(locus, { base: select.dataset.effect as Base, effect: select.value }, this),
        );
      }
    });
    const publishLocus = this.genes.querySelector<HTMLSelectElement>('.publish__locus')!;
    const publishResult = this.genes.querySelector<HTMLElement>('.publish__result')!;
    this.genes.querySelector('.publish__button')!.addEventListener('click', () => {
      const r = this.publisher.publish(Number(publishLocus.value));
      if (typeof r === 'string') {
        publishResult.className = 'publish__result is-error';
        publishResult.textContent = r;
      } else {
        publishResult.className = `publish__result ${r.correct ? 'is-yes' : 'is-no'}`;
        publishResult.textContent = r.correct
          ? L(`✓ Accepted! The referees agree with your guess about position ${r.locus + 1}.`, `✓ Принято! Рецензенты согласны с вашей догадкой о позиции ${r.locus + 1}.`)
          : L(`✗ Rejected. Something in your guess about position ${r.locus + 1} is wrong.`, `✗ Отклонено. В вашей догадке о позиции ${r.locus + 1} что-то не так.`);
      }
      this.renderPublications();
    });
    this.renderPublications();
    this.guesses.onChange((locus, source) => {
      this.syncGuessRow(locus, source === this);
      this.syncPublishOption(locus);
    });
    for (let i = 0; i < NUM_LOCI; i++) this.syncPublishOption(i);
    for (let i = 0; i < NUM_LOCI; i++) this.syncGuessRow(i, false);
    for (const [tab, b] of Object.entries(this.tabButtons)) {
      b.addEventListener('click', () => this.showTab(tab as NotebookTab));
    }

    // Clicking the dimmed area around the paper closes the notebook.
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el) this.close();
    });
    el.querySelector('.notebook__close')!.addEventListener('click', () => this.close());
    // Keep keystrokes away from the game's shortcuts while the notebook is open; Esc closes.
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
    this.showTab('genes', false);
  }

  get isOpen(): boolean {
    return this.dom.visible;
  }

  /** Everything written so far (e.g. for saving later). */
  get text(): string {
    return this.textarea.value;
  }

  /** Restores the notes and the papers list (loading a saved game). */
  restore(text: string): void {
    this.textarea.value = text;
    this.renderPublications();
    this.refreshHistory();
  }

  /** The list of papers published so far, under the publish bar. */
  private renderPublications(): void {
    const box = this.genes.querySelector<HTMLElement>('.publish__log')!;
    const papers = this.publisher.publications();
    box.innerHTML = papers.length
      ? `<span class="publish__label">${L('Your papers:', 'Ваши статьи:')}</span> ` +
        [...papers]
          .reverse()
          .map(
            (p) =>
              `<span class="${p.correct ? 'is-yes' : 'is-no'}" title="${p.day ? formatDate(dateOn(p.day)) : p.date}">${p.correct ? '✓' : '✗'} ${p.locus + 1}: ${paperTopic(p.affects)}</span>`,
          )
          .join(' ')
      : '';
  }

  /** Keeps the publish picker's label for a position in step with what the player says it affects. */
  private syncPublishOption(locus: number): void {
    const option = this.genes.querySelector<HTMLOptionElement>(`.publish__locus option[value="${locus}"]`);
    if (option) option.textContent = `${L('Position', 'Позиция')} ${locus + 1} — ${paperTopic(this.guesses.get(locus).affects)}`;
  }

  /** Shows the shared guess for one locus in its row (skipping the box being typed in). */
  private syncGuessRow(locus: number, fromHere: boolean): void {
    const row = this.genes.querySelectorAll<HTMLTableRowElement>('tbody tr')[locus];
    const g = this.guesses.get(locus);
    const set = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
      if (!(fromHere && el === document.activeElement) && el.value !== value) el.value = value;
    };
    const affects = row.querySelector<HTMLSelectElement>('select[data-affects]')!;
    set(affects, g.affects);
    lockIfKnown(affects, this.guesses.known(locus) !== null);
    for (const b of BASES) {
      fillEffectSelect(row.querySelector<HTMLSelectElement>(`select[data-effect="${b}"]`)!, g.affects, g.effects[b]);
    }
    // Green number when decided; greyed-out bases when it does nothing.
    row.classList.toggle('is-neutral', g.affects === 'none');
    row.classList.toggle('is-set', g.affects !== '');
  }

  /** Call when workers recorded more milk, so an open notebook shows it. */
  refreshWorkerNotes(): void {
    if (this.isOpen && this.tab === 'workers') this.renderWorkerNotes();
  }

  /** Call when the breeding history changed, so an open notebook shows it. */
  refreshHistory(): void {
    if (this.isOpen && this.tab === 'stillborns') this.stillborns.render();
    if (!this.isOpen || this.tab !== 'history') return;
    const box = this.historyView === 'tree' ? this.tree : this.list;
    const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
    const left = this.tree.scrollLeft;
    this.renderHistory();
    this.tree.scrollLeft = left;
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  /** Redraws the Finances tab if it is showing (the books changed). */
  refreshFinances(): void {
    if (this.isOpen && this.tab === 'finances') this.finances.render();
  }

  /** Which tab is showing, and its button (for the tutorial). */
  get currentTab(): NotebookTab {
    return this.tab;
  }

  tabButton(tab: NotebookTab): HTMLElement {
    return this.tabButtons[tab];
  }

  open(tab: NotebookTab = this.tab): void {
    this.dom.setVisible(true);
    this.showTab(tab);
  }

  close(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.dom.setVisible(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private showTab(tab: NotebookTab, focus = true): void {
    this.tab = tab;
    for (const [t, b] of Object.entries(this.tabButtons)) b.classList.toggle('is-active', t === tab);
    this.textarea.style.display = tab === 'notes' ? '' : 'none';
    this.history.style.display = tab === 'history' ? '' : 'none';
    this.genes.style.display = tab === 'genes' ? '' : 'none';
    this.workers.style.display = tab === 'workers' ? '' : 'none';
    this.finances.el.style.display = tab === 'finances' ? '' : 'none';
    this.stillborns.el.style.display = tab === 'stillborns' ? '' : 'none';
    this.stats.el.style.display = tab === 'stats' ? '' : 'none';
    if (tab === 'stats') this.stats.render();
    if (tab === 'stillborns') this.stillborns.render();
    if (tab === 'workers') this.renderWorkerNotes();
    if (tab === 'finances') this.finances.render();
    if (tab === 'finances' || tab === 'stillborns' || tab === 'stats') {
      // Nothing to type here.
    } else if (tab === 'history') {
      this.renderHistory();
      // Newest entries are at the bottom.
      this.scrollHistoryToEnd();
    } else if (focus) {
      setTimeout(() => {
        this.textarea.focus({ preventScroll: true });
        // Continue writing at the end.
        const end = this.textarea.value.length;
        this.textarea.setSelectionRange(end, end);
      }, 0);
    }
  }

  private renderWorkerNotes(): void {
    const { recorders, rows } = this.workerNotes();
    if (rows.length === 0) {
      this.workers.innerHTML = `<p class="notebook__empty">${
        recorders === 0
          ? L('No notes yet. Hire a milk collector and teach them record keeping (Market → Workers): they will write down every carton they collect, cow by cow.', 'Записей пока нет. Наймите доярку и обучите её ведению записей (Рынок → Работники): она будет записывать каждую собранную упаковку, корова за коровой.')
          : L('Your worker hasn\'t collected any milk yet.', 'Ваш работник ещё не собрал ни капли молока.')
      }</p>`;
      return;
    }
    const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    const column = WORKER_COLUMNS.find((c) => c.key === this.workerSort);
    const shown = this.workerHideDead ? rows.filter((r) => r.alive) : rows;
    const sorted = !column
      ? shown
      : [...shown].sort((a, b) => {
          const x = column.value(a);
          const y = column.value(b);
          if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // no value: always last
          const d = typeof x === 'string' ? x.localeCompare(y as string, undefined, { numeric: true }) : x - (y as number);
          return this.workerSortDown ? -d : d;
        });
    const head = WORKER_COLUMNS.map((c) => {
      const active = c.key === this.workerSort;
      const arrow = active ? (this.workerSortDown ? ' ▼' : ' ▲') : '';
      return `<th data-sort="${c.key}" class="${active ? 'is-sorted' : ''}" title="${L(`Sort by ${c.label.toLowerCase()} (click again to reverse)`, `Сортировать: ${c.label.toLowerCase()} (ещё раз — наоборот)`)}">${c.label}${arrow}</th>`;
    }).join('');
    this.workers.innerHTML = `
      <p class="workers__intro">${L('Milk I collected, cow by cow (fat content per carton) — only cartons I picked up myself. Click a heading to sort.', 'Молоко, которое я собрала, по коровам (жирность в упаковке) — только упаковки, что я подобрала сама. Нажмите на заголовок для сортировки.')}
        <label class="workers__hidedead"><input type="checkbox" data-hide-dead ${this.workerHideDead ? 'checked' : ''} /> ${L('Hide dead', 'Скрыть мёртвых')}</label></p>
      <table class="workers__table">
        <thead><tr>${head}</tr></thead>
        <tbody>${sorted
          .map(
            (r) => `<tr><td class="workers__cow">${esc(r.animal)}</td><td>${r.bottles}</td>
              <td>${fatText(r.averageQuality)}</td><td>${r.gap}</td></tr>`,
          )
          .join('')}</tbody>
      </table>
      ${sorted.length === 0 ? `<p class="notebook__empty">${L('All the cows in these records are dead. Untick <i>Hide dead</i> to see them.', 'Все коровы из этих записей уже мертвы. Снимите галочку <i>Скрыть мёртвых</i>, чтобы их увидеть.')}</p>` : ''}`;
  }

  private scrollHistoryToEnd(): void {
    setTimeout(() => {
      this.list.scrollTop = this.list.scrollHeight;
      this.tree.scrollTop = this.tree.scrollHeight;
      this.tree.scrollLeft = (this.tree.scrollWidth - this.tree.clientWidth) / 2;
    }, 0);
  }

  private renderHistory(): void {
    const history = this.breedingHistory();
    const isTree = this.historyView === 'tree';
    this.tree.style.display = isTree ? '' : 'none';
    this.details.style.display = isTree ? '' : 'none';
    this.list.style.display = isTree ? 'none' : '';
    this.tree.replaceChildren();
    this.list.replaceChildren();
    this.showFocus(null);
    if (history.crossings.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'notebook__empty';
      empty.textContent = L('Nothing yet. Every crossing is written here automatically: parents → calf.', 'Пока пусто. Каждое скрещивание записывается сюда само: родители → телёнок.');
      (isTree ? this.tree : this.list).appendChild(empty);
      this.details.replaceChildren();
      return;
    }
    if (isTree) {
      const portrait = (coat: Parameters<typeof cowTexture>[1], sex: Parameters<typeof cowTexture>[2]) => {
        const key = cowTexture(this.scene, coat, sex);
        let url = this.portraits.get(key);
        if (!url) {
          url = textureDataUrl(this.scene, key);
          this.portraits.set(key, url);
        }
        return url;
      };
      // Focused on an animal: only its family (a right-click goes back to everyone).
      const focused = this.treeFocus !== null && history.animals.has(this.treeFocus) ? relativesOf(history, this.treeFocus) : null;
      if (!focused) this.treeFocus = null;
      const shown = focused?.history ?? history;
      const svg = renderPedigree(
        shown,
        portrait,
        (texts) => this.showCrossings(texts),
        (id) => this.focusTree(id),
        focused ? { id: this.treeFocus!, others: focused.others, hidden: focused.hidden } : null,
      );
      this.showFocus(focused ? history.animals.get(this.treeFocus!)!.name : null);
      this.tree.appendChild(svg);
      fitPedigreeNames(svg); // once it is in the page, with its fonts
      if (!this.details.childElementCount) this.showCrossings([]);
      this.applySearch(false);
      return;
    }
    for (const c of history.crossings) this.list.appendChild(crossingEntry(c.text));
    this.applySearch(false);
  }

  /** The animals (ids) whose name holds what is typed in the search box, oldest first (none when it is empty). */
  private searchMatches(): number[] {
    const q = this.search.value.trim().toLocaleLowerCase();
    if (!q) return [];
    return [...this.breedingHistory().animals.values()]
      .filter((a) => a.name.toLocaleLowerCase().includes(q))
      .map((a) => a.id)
      .sort((a, b) => a - b);
  }

  /**
   * Shows the search: the tree's animals found get a gold frame (`scroll`: the first one is brought into view); the
   * list keeps only the lines that name them. The count is shown next to the box.
   */
  private applySearch(scroll: boolean): void {
    const q = this.search.value.trim().toLocaleLowerCase();
    const found = this.searchMatches();
    const label = this.history.querySelector<HTMLElement>('.history__found')!;
    label.textContent = !q ? '' : found.length ? L(`${found.length} found`, `найдено: ${found.length}`) : L('not found', 'не найдено');
    label.classList.toggle('is-none', !!q && !found.length);
    for (const n of this.tree.querySelectorAll('.pedigree__node.is-match')) n.classList.remove('is-match');
    for (const id of found) this.tree.querySelector(`[data-node="a${id}"]`)?.classList.add('is-match');
    if (scroll && found.length && this.historyView === 'tree') {
      const first = found.find((id) => this.tree.querySelector(`[data-node="a${id}"]`));
      if (first !== undefined) this.centerNode(first);
    }
    for (const entry of this.list.children) {
      (entry as HTMLElement).style.display = !q || (entry.textContent ?? '').toLocaleLowerCase().includes(q) ? '' : 'none';
    }
  }

  /** Scrolls the family tree so this animal is in the middle. */
  private centerNode(id: number): void {
    const node = this.tree.querySelector<SVGGElement>(`[data-node="a${id}"]`);
    if (!node) return;
    const box = node.getBoundingClientRect();
    const view = this.tree.getBoundingClientRect();
    this.tree.scrollLeft += box.left + box.width / 2 - (view.left + view.width / 2);
    this.tree.scrollTop += box.top + box.height / 2 - (view.top + view.height / 2);
  }

  /** The bar above the tree: the usual hint, or whose relatives are shown. */
  private showFocus(name: string | null): void {
    const bar = this.history.querySelector('.history__bar')!;
    bar.querySelector<HTMLElement>('.history__hint')!.style.display = name ? 'none' : '';
    const focus = bar.querySelector<HTMLElement>('.history__focus')!;
    focus.style.display = name ? '' : 'none';
    focus.textContent = name ? L(`${name}'s close family · right-click: everyone`, `Близкая родня: ${name} · ПКМ: все`) : '';
    focus.title = name
      ? L('Parents, calves, siblings and half-siblings (a half-sibling hangs from the parent you share). Faded: the other parent of one of its calves.', 'Родители, телята, полнородные и полукровные братья и сёстры (полукровный висит под общим родителем). Бледные: второй родитель одного из его телят.')
      : '';
  }

  /** Shows only this animal's close family in the family tree (null: everyone again), keeping it in view. */
  private focusTree(id: number | null): void {
    if (id === this.treeFocus) return;
    const previous = this.treeFocus;
    this.treeFocus = id;
    const history = this.breedingHistory();
    this.renderHistory();
    if (id !== null) {
      const a = history.animals.get(id);
      if (a) this.showCrossings(animalTexts(history, a));
    }
    const keep = id ?? previous;
    // Bring the animal clicked (or, back to everyone, the one that was focused) into view.
    setTimeout(() => {
      const node = keep === null ? null : this.tree.querySelector<SVGGElement>(`[data-node="a${keep}"]`);
      if (!node) {
        this.tree.scrollLeft = (this.tree.scrollWidth - this.tree.clientWidth) / 2;
        return;
      }
      const box = node.getBoundingClientRect();
      const view = this.tree.getBoundingClientRect();
      this.tree.scrollLeft += box.left + box.width / 2 - (view.left + view.width / 2);
      this.tree.scrollTop += box.top + box.height / 2 - (view.top + view.height / 2);
    }, 0);
  }

  /** Fills the strip under the family tree with the chosen crossings. */
  private showCrossings(texts: string[]): void {
    this.details.replaceChildren();
    if (!texts.length) {
      const hint = document.createElement('div');
      hint.className = 'notebook__empty';
      hint.textContent = L('Nothing selected.', 'Ничего не выбрано.');
      this.details.appendChild(hint);
      return;
    }
    for (const t of texts) this.details.appendChild(crossingEntry(t));
  }
}

/** First line: parents → calf; any further lines are shown smaller underneath. */
function crossingEntry(text: string): HTMLElement {
  const [main, ...details] = text.split('\n');
  const div = document.createElement('div');
  div.className = 'notebook__crossing';
  div.textContent = main;
  for (const d of details) {
    const sub = document.createElement('div');
    sub.className = 'notebook__prediction';
    sub.textContent = d;
    div.appendChild(sub);
  }
  return div;
}

/** What a paper about a position says it affects, in a few words. */
function paperTopic(affects: string): string {
  return affects === '' ? L('not sure yet', 'пока неясно') : affects === 'none' ? L('does nothing', 'ни на что') : affectsLabel(affects);
}

/** Publish a paper: pick a position, pay, and get a yes / no from the referees. */
function publishBarHtml(): string {
  const options = Array.from({ length: NUM_LOCI }, (_, i) => `<option value="${i}">${L('Position', 'Позиция')} ${i + 1}</option>`).join('');
  return `
    <div class="publish">
      <div class="publish__row">
        <span>${L('Publish a paper on', 'Опубликовать статью о')}</span>
        <select class="publish__locus" aria-label="${L('Position to publish about', 'Позиция для статьи')}">${options}</select>
        <button type="button" class="publish__button">${L(`Publish (${PUBLISH_COST} coins)`, `Опубликовать (${PUBLISH_COST} монет)`)}</button>
        <span class="publish__result"></span>
      </div>
      <div class="publish__log"></div>
    </div>`;
}

/** One row per locus: what it affects (or nothing), what each base does there, and free notes. */
function genesTableHtml(): string {
  const options = AFFECTS_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join('');
  const rows = Array.from({ length: NUM_LOCI }, (_, i) => {
    const alleles = BASES.map(
      (b) => `<td><select data-effect="${b}" aria-label="${L(`Effect of ${b} at locus ${i + 1}`, `Действие ${b} в позиции ${i + 1}`)}"></select></td>`,
    ).join('');
    return `<tr>
      <th>${i + 1}</th>
      <td><select data-affects aria-label="${L(`What locus ${i + 1} affects`, `На что влияет позиция ${i + 1}`)}">${options}</select></td>
      ${alleles}
    </tr>`;
  }).join('');
  return `
    <table class="genes__table">
      <thead><tr><th>${L('Locus', 'Поз.')}</th><th>${L('Affects', 'Влияет на')}</th>${BASES.map((b) => `<th>${b}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}
