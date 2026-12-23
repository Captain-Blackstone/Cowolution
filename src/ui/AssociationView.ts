import { L, count } from '../lang';
import { BASES, NUM_LOCI, type Base } from '../genetics/genome';
import { affectsLabel, type GeneGuesses } from '../guesses';
import type { SequenceRecord } from './SequencingRecords';

/** One trait the player can observe, with the value seen for each animal that has one. */
export interface TraitSeries {
  readonly key: string;
  /** What a position affecting this trait is said to affect (an AFFECTS_OPTIONS value, e.g. 'bodySize'). */
  readonly affects: string;
  readonly label: string;
  /** Axis label, e.g. "bottles per day" or "1 = yes, 0 = no". */
  readonly unit: string;
  /** Yes/no traits are drawn on a 0–1 axis. */
  readonly binary?: boolean;
  readonly values: ReadonlyMap<number, number>;
  /** Shown when no animal has a value yet. */
  readonly howToGet: string;
}

export interface AssociationOptions {
  records(): readonly SequenceRecord[];
  traits(): readonly TraitSeries[];
  nameOf(animalId: number): string;
  guesses: GeneGuesses;
  /** False without a data analyst: the view only says how to unlock it. */
  available(): boolean;
  /** Positions with a correct paper: they start hidden (solved), though the player can show them again. */
  published(): ReadonlySet<number>;
  /** The position scrolled into view changed (its note follows it). */
  onCurrent(locus: number): void;
}

const PLOT_W = 214;
const PLOT_H = 236;
const M = { left: 40, right: 10, top: 34, bottom: 40 };
/** The four bases in the painted palette (the same everywhere in the game: A green, C blue, G amber, T red). */
const BASE_COLORS: Record<Base, string> = { A: '#4d6e2c', C: '#2f5583', G: '#a0711b', T: '#93392b' };

interface Point {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/**
 * Association view: pick a trait and scroll through the positions (loci). Each
 * position is a row of four scatter plots — one per base — showing how the
 * trait changes with the number of copies (0, 1, 2) an animal carries, with a
 * least-squares regression line. Uses only sequenced bases and traits the
 * player can observe.
 */
export class AssociationView {
  readonly el: HTMLElement;
  private readonly traitSelect: HTMLSelectElement;
  private readonly rows: HTMLElement;
  private readonly strip: HTMLElement;
  private readonly summary: HTMLElement;
  /** The rows drawn, by position (hidden positions have none). */
  private readonly rowEls = new Map<number, HTMLElement>();
  /** Positions the player has hidden (kept while the game runs). */
  private readonly hidden = new Set<number>();
  /** Published positions already hidden once (if the player shows one again, it stays shown). */
  private readonly autoHidden = new Set<number>();
  private readonly showAll: HTMLButtonElement;
  private current = 0;
  /**
   * The positions worth showing for the chosen trait when what every position affects is known (the B.Sc. level):
   * the ones affecting it. Null when the player has to find that out (every position is shown).
   */
  private onlyLoci: ReadonlySet<number> | null = null;

  constructor(private readonly opts: AssociationOptions) {
    this.el = document.createElement('div');
    this.el.className = 'assoc';
    this.el.innerHTML = `
      <div class="assoc__controls">
        <label>${L('Trait', 'Признак')} <select data-trait></select></label>
        <span class="assoc__strip" title="${L('Jump to a position (a crossed-out one is hidden: click to show it again)', 'Перейти к позиции (зачёркнутая скрыта — нажмите ЛКМ, чтобы показать снова)')}"></span>
        <button type="button" class="assoc__showall" data-show-all></button>
        <span class="assoc__summary"></span>
      </div>
      <div class="assoc__rows" tabindex="0"></div>
      <div class="assoc__foot">${L(
        `Scroll to go through the positions. Each dot is a sequenced animal; x = how many copies
        of the base it carries (dots spread a little so they don't hide each other), y = the trait. The line is the best
        straight fit: a clear slope suggests the base pushes the trait up or down. ◆ = average for 0, 1 and 2 copies — a
        curve bending between them hints at dominance.`,
        `Прокручивайте, чтобы перебирать позиции. Каждая точка — секвенированное животное; x — сколько копий
        нуклеотида оно несёт (точки немного раздвинуты, чтобы не закрывать друг друга), y — признак. Линия — лучшая
        прямая: заметный наклон говорит о том, что нуклеотид повышает или понижает признак. ◆ — среднее для 0, 1 и 2 копий;
        если ломаная между ними изгибается, это намёк на доминантность.`,
      )}</div>`;
    this.traitSelect = this.el.querySelector('[data-trait]')!;
    this.rows = this.el.querySelector('.assoc__rows')!;
    this.strip = this.el.querySelector('.assoc__strip')!;
    this.summary = this.el.querySelector('.assoc__summary')!;
    this.showAll = this.el.querySelector('[data-show-all]')!;
    this.showAll.addEventListener('click', () => {
      this.hidden.clear();
      this.rerender(this.current);
    });
    this.rows.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('[data-hide]');
      if (!b) return;
      const locus = Number(b.dataset.hide);
      this.hidden.add(locus);
      // Stay on the next position still shown.
      this.rerender(this.nearestShown(locus));
    });
    this.strip.innerHTML = Array.from({ length: NUM_LOCI }, (_, i) => `<button type="button" data-jump="${i}">${i + 1}</button>`).join('');
    this.strip.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('[data-jump]');
      if (!b) return;
      const locus = Number(b.dataset.jump);
      if (this.hidden.delete(locus)) this.rerender(locus);
      else this.scrollTo(locus, true);
    });
    this.traitSelect.addEventListener('change', () => this.rerender(this.current));
    this.rows.addEventListener('scroll', () => this.trackCurrent());
    // Arrow keys / Page keys step one position at a time.
    this.rows.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const shown = this.shownLoci();
      const next = shown[Math.max(0, Math.min(shown.length - 1, shown.indexOf(this.current) + step))];
      if (next !== undefined) this.scrollTo(next, true);
    });
  }

  /** Positions not hidden (and, on the B.Sc. level, affecting the chosen trait), in order. */
  private shownLoci(): number[] {
    return [...Array(NUM_LOCI).keys()].filter((i) => !this.hidden.has(i) && (!this.onlyLoci || this.onlyLoci.has(i)));
  }

  /** On the B.Sc. level (what every position affects is known): the positions affecting `trait`; else null. */
  private lociFor(trait: TraitSeries): ReadonlySet<number> | null {
    const known = [...Array(NUM_LOCI).keys()].map((i) => this.opts.guesses.known(i));
    if (known.some((k) => k === null)) return null;
    return new Set(known.flatMap((k, i) => (k === trait.affects ? [i] : [])));
  }

  /** `locus` if shown, else the next shown position after it (or before, at the end). */
  private nearestShown(locus: number): number {
    const shown = this.shownLoci();
    return shown.find((i) => i >= locus) ?? shown[shown.length - 1] ?? 0;
  }

  /** Redraws the rows and scrolls to `locus` (or the nearest shown position). */
  private rerender(locus: number): void {
    this.render();
    this.scrollTo(this.nearestShown(locus));
    this.rows.focus({ preventScroll: true });
  }

  /** Shows the view scrolled to `locus` (keeps the chosen trait). */
  show(locus: number): void {
    // A position proven by a correct paper is solved: hide it the first time the view opens after.
    for (const l of this.opts.published()) {
      if (this.autoHidden.has(l)) continue;
      this.autoHidden.add(l);
      this.hidden.add(l);
    }
    const traits = this.opts.traits();
    const chosen = this.traitSelect.value;
    this.traitSelect.innerHTML = traits
      .map((t) => `<option value="${t.key}">${t.label}${t.values.size ? '' : L(' (no data yet)', ' (пока нет данных)')}</option>`)
      .join('');
    if (traits.some((t) => t.key === chosen)) this.traitSelect.value = chosen;
    this.render();
    // Wait for layout before scrolling.
    requestAnimationFrame(() => this.scrollTo(this.nearestShown(locus)));
    setTimeout(() => this.rows.focus({ preventScroll: true }), 0);
  }

  /** The position currently scrolled into view. */
  /** The trait shown (its key). */
  get trait(): string {
    return this.traitSelect.value;
  }

  get locus(): number {
    return this.current;
  }

  private scrollTo(locus: number, smooth = false): void {
    this.sizeSpacer();
    const row = this.rowEls.get(locus);
    this.current = locus;
    this.markCurrent();
    if (row) this.rows.scrollTo({ top: row.offsetTop - this.rows.offsetTop, behavior: smooth ? 'smooth' : 'auto' });
  }

  /** Space under the last row, so that every row — the last one too — can scroll to the top. */
  private sizeSpacer(): void {
    const last = [...this.rowEls.values()].pop();
    const spacer = this.rows.querySelector<HTMLElement>('.assoc__spacer');
    if (last && spacer) spacer.style.height = `${Math.max(0, this.rows.clientHeight - last.offsetHeight)}px`;
  }

  /** The row whose top is closest to the top of the scroll box. */
  private trackCurrent(): void {
    const top = this.rows.scrollTop + this.rows.offsetTop;
    let best = -1;
    let bestGap = Infinity;
    for (const [i, r] of this.rowEls) {
      const gap = Math.abs(r.offsetTop - top);
      if (gap < bestGap) [best, bestGap] = [i, gap];
    }
    if (best >= 0 && best !== this.current) {
      this.current = best;
      this.markCurrent();
    }
  }

  private markCurrent(): void {
    this.opts.onCurrent(this.current);
    this.strip.querySelectorAll<HTMLElement>('[data-jump]').forEach((b, i) => {
      b.classList.toggle('is-current', i === this.current && !this.hidden.has(i));
      b.classList.toggle('is-hidden', this.hidden.has(i));
      // B.Sc.: only the chosen trait's positions are in the strip
      b.style.display = this.onlyLoci && !this.onlyLoci.has(i) ? 'none' : '';
    });
    const hidden = [...this.hidden].filter((i) => !this.onlyLoci || this.onlyLoci.has(i)).length;
    this.showAll.textContent = L(`Show all (${hidden} hidden)`, `Показать все (скрыто: ${hidden})`);
    this.showAll.style.display = hidden ? '' : 'none';
  }

  private render(): void {
    const trait = this.opts.traits().find((t) => t.key === this.traitSelect.value);
    this.onlyLoci = trait ? this.lociFor(trait) : null;
    this.rows.replaceChildren();
    this.rowEls.clear();
    this.markCurrent();
    const locked = !this.opts.available();
    this.el.classList.toggle('is-locked', locked);
    if (locked) {
      this.summary.textContent = '';
      this.rows.innerHTML = `<div class="assoc__locked"><div class="assoc__lock">🔒</div>${L(
        `<p><b>Association plots need a data analyst.</b></p>
        <p>Hire one at the market (<b>Market → Workers → Data analyst</b>). They will plot every trait against the bases
        at every position you sequenced, so you can spot which positions — and which bases — matter.</p>`,
        `<p><b>Для графиков ассоциаций нужен аналитик.</b></p>
        <p>Наймите его на рынке (<b>Рынок → Работники → Аналитик</b>). Он построит графики каждого признака против нуклеотидов
        во всех секвенированных позициях — и вы увидите, какие позиции (и какие нуклеотиды) важны.</p>`,
      )}</div>`;
      return;
    }
    if (!trait) return;
    const records = this.opts.records();
    const guesses = this.opts.guesses.all();

    if (!trait.values.size) {
      this.summary.textContent = '';
      this.rows.innerHTML = `<p class="assoc__empty">${L('No data for this trait yet.', 'По этому признаку пока нет данных.')} ${trait.howToGet}</p>`;
      return;
    }
    const withTrait = records.filter((r) => trait.values.has(r.animalId));
    this.summary.textContent =
      L(
        `${withTrait.length} sequenced animal${withTrait.length === 1 ? '' : 's'} with this trait known`,
        `Секвенированных животных с известным признаком: ${withTrait.length}`,
      ) + (this.onlyLoci ? L(' · only the positions affecting it', ' · только позиции, которые на него влияют') : '');

    // One y range for every plot of every position, so rows compare at a glance while scrolling.
    const ys = withTrait.map((r) => trait.values.get(r.animalId)!);
    let [lo, hi] = trait.binary || !ys.length ? [0, 1] : [Math.min(...ys), Math.max(...ys)];
    if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1];
    const pad = trait.binary ? 0.12 : (hi - lo) * 0.08;
    const yRange: [number, number] = [lo - pad, hi + pad];

    if (this.shownLoci().length === 0) {
      this.rows.innerHTML = L(
        '<p class="assoc__empty">Every position is hidden. Click a number above (or <b>Show all</b>) to show it again.</p>',
        '<p class="assoc__empty">Все позиции скрыты. Нажмите ЛКМ на номер выше (или <b>Показать все</b>), чтобы вернуть.</p>',
      );
      return;
    }
    const hideButton = (locus: number) =>
      `<button type="button" class="assoc__hide" data-hide="${locus}" title="${L(`Hide position ${locus + 1} (click its number above to show it again)`, `Скрыть позицию ${locus + 1} (нажмите ЛКМ на её номер выше, чтобы вернуть)`)}">${L('Hide', 'Скрыть')}</button>`;
    for (const locus of this.shownLoci()) {
      const row = document.createElement('section');
      row.className = 'assoc__row';
      const affects = guesses[locus].affects;
      const guess = affects && affects !== '?' ? ` <span class="assoc__guess">${L('your guess', 'ваша догадка')}: ${affectsLabel(affects)}</span>` : '';
      const animals = withTrait
        .filter((r) => r.loci[locus])
        .map((r) => ({ id: r.animalId, bases: r.loci[locus]!, y: trait.values.get(r.animalId)! }));
      const head = document.createElement('div');
      head.className = 'assoc__rowhead';
      row.appendChild(head);
      if (animals.length === 0) {
        const sequencedHere = records.filter((r) => r.loci[locus]).length;
        head.innerHTML = `<b>${L('Position', 'Позиция')} ${locus + 1}</b>${guess}<span class="assoc__n"></span>${hideButton(locus)}`;
        const empty = document.createElement('p');
        empty.className = 'assoc__empty assoc__empty--row';
        empty.textContent = L(
          `No animal has position ${locus + 1} read and this trait known (${sequencedHere} sequenced here).`,
          `Нет животных с прочитанной позицией ${locus + 1} и известным признаком (секвенировано здесь: ${sequencedHere}).`,
        );
        row.appendChild(empty);
      } else {
        const plots = document.createElement('div');
        plots.className = 'assoc__plots';
        let best: { base: Base; r2: number } | null = null;
        for (const base of BASES) {
          const points = animals.map((a) => ({ id: a.id, x: a.bases.filter((b) => b === base).length, y: a.y }));
          const fit = regression(points);
          if (fit && (!best || fit.r2 > best.r2)) best = { base, r2: fit.r2 };
          plots.appendChild(this.plot(base, points, yRange, trait));
        }
        const strongest = best
          ? ` <span class="assoc__best">${L('strongest', 'сильнее всех')}: <b style="color:${BASE_COLORS[best.base]}">${best.base}</b> r² ${best.r2.toFixed(2)}</span>`
          : '';
        head.innerHTML = `<b>${L('Position', 'Позиция')} ${locus + 1}</b>${guess}<span class="assoc__n">${L(`${animals.length} animals`, count(animals.length, '', '', 'животное', 'животных', 'животных'))}</span>${strongest}${hideButton(locus)}`;
        row.appendChild(plots);
      }
      this.rows.appendChild(row);
      this.rowEls.set(locus, row);
    }
    const spacer = document.createElement('div');
    spacer.className = 'assoc__spacer';
    this.rows.appendChild(spacer);
    this.markCurrent();
  }

  private plot(base: Base, points: Point[], [y0, y1]: [number, number], trait: TraitSeries): SVGSVGElement {
    const iw = PLOT_W - M.left - M.right;
    const ih = PLOT_H - M.top - M.bottom;
    const sx = (x: number) => M.left + ((x + 0.4) / 2.8) * iw;
    const sy = (y: number) => M.top + (1 - (y - y0) / (y1 - y0)) * ih;
    // the base's colour (deep, earthy), the dots filled with a hatched texture of it
    const color = BASE_COLORS[base];
    const tex = `assoc-tex-${base}`;
    const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
    const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

    let s =
      `<defs><pattern id="${tex}" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">` +
      `<rect width="3.4" height="3.4" fill="${color}"/><line x1="0" y1="0" x2="0" y2="3.4" stroke="#fff6e6" stroke-opacity="0.32" stroke-width="1.1"/>` +
      `</pattern></defs>` +
      `<rect x="${M.left}" y="${M.top}" width="${iw}" height="${ih}" class="assoc__frame"/>`;
    // Axes: x ticks 0/1/2, y ticks at 5 levels.
    for (const x of [0, 1, 2]) {
      s += `<line x1="${sx(x)}" x2="${sx(x)}" y1="${M.top}" y2="${M.top + ih}" class="assoc__grid"/>`;
      s += `<text x="${sx(x)}" y="${M.top + ih + 14}" text-anchor="middle" class="assoc__tick">${x}</text>`;
    }
    const yTicks = trait.binary ? [0, 1] : [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => y0 + (y1 - y0) * f);
    for (const y of yTicks) {
      s += `<line x1="${M.left}" x2="${M.left + iw}" y1="${sy(y)}" y2="${sy(y)}" class="assoc__grid"/>`;
      s += `<text x="${M.left - 4}" y="${sy(y) + 3}" text-anchor="end" class="assoc__tick">${trait.binary ? y : fmt(y)}</text>`;
    }
    s += `<text x="${M.left + iw / 2}" y="${PLOT_H - 6}" text-anchor="middle" class="assoc__axis">${L(`copies of ${base}`, `копий ${base}`)}</text>`;
    s += `<text x="12" y="${M.top + ih / 2}" text-anchor="middle" class="assoc__axis" transform="rotate(-90 12 ${M.top + ih / 2})">${esc(trait.unit)}</text>`;

    // Dots, spread sideways (stable per animal) so overlapping ones stay visible.
    for (const p of points) {
      const jitter = (((p.id * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
      const jy = trait.binary ? ((((p.id * 40503) >>> 0) % 1000) / 1000 - 0.5) * 0.08 : 0;
      s += `<circle cx="${sx(p.x + jitter * 0.36)}" cy="${sy(p.y + jy)}" r="4.5" fill="url(#${tex})" stroke="${color}" class="assoc__dot">
        <title>${esc(this.opts.nameOf(p.id))}: ${p.x} × ${base}, ${fmt(p.y)}</title></circle>`;
    }

    // Group means (◆) and the regression line.
    for (const x of [0, 1, 2]) {
      const g = points.filter((p) => p.x === x);
      if (!g.length) continue;
      const m = g.reduce((t, p) => t + p.y, 0) / g.length;
      const cx = sx(x);
      const cy = sy(m);
      s += `<path d="M${cx},${cy - 7} L${cx + 7},${cy} L${cx},${cy + 7} L${cx - 7},${cy} Z" class="assoc__mean"><title>${L(`${g.length} animal${g.length === 1 ? '' : 's'} with ${x} × ${base}: average ${fmt(m)}`, `${count(g.length, '', '', 'животное', 'животных', 'животных')} с ${x} × ${base}: в среднем ${fmt(m)}`)}</title></path>`;
    }
    const fit = regression(points);
    let caption: string;
    if (!fit) {
      const xs = new Set(points.map((p) => p.x));
      caption = xs.size === 1 ? L(`all have ${[...xs][0]} × ${base}`, `у всех ${[...xs][0]} × ${base}`) : L('too few animals', 'мало животных');
    } else {
      const xa = Math.min(...points.map((p) => p.x));
      const xb = Math.max(...points.map((p) => p.x));
      s += `<line x1="${sx(xa)}" y1="${sy(fit.a + fit.b * xa)}" x2="${sx(xb)}" y2="${sy(fit.a + fit.b * xb)}" stroke="${color}" class="assoc__fit"/>`;
      caption = `${L('slope', 'наклон')} ${fit.b >= 0 ? '+' : '−'}${fmt(Math.abs(fit.b))} · r² ${fit.r2.toFixed(2)}`;
    }
    const n = points.filter((p) => p.x > 0).length;
    s =
      `<text x="${M.left}" y="16" class="assoc__title" fill="${color}">${base}</text>` +
      `<text x="${M.left + 18}" y="16" class="assoc__caption">${caption}</text>` +
      `<text x="${M.left + iw}" y="${M.top - 6}" text-anchor="end" class="assoc__carriers">${L(`${n} carrier${n === 1 ? '' : 's'}`, count(n, '', '', 'носитель', 'носителя', 'носителей'))}</text>` +
      s;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'assoc__plot');
    svg.setAttribute('width', String(PLOT_W));
    svg.setAttribute('height', String(PLOT_H));
    svg.innerHTML = s;
    return svg;
  }
}

/** Least-squares line y = a + b·x, or null if x doesn't vary (or fewer than 2 points). */
function regression(points: readonly Point[]): { a: number; b: number; r2: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((t, p) => t + p.x, 0) / n;
  const my = points.reduce((t, p) => t + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  if (sxx < 1e-9) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b, r2: syy < 1e-12 ? 0 : (sxy * sxy) / (sxx * syy) };
}
