import { BASES, NUM_LOCI, type Base } from '../genetics/genome';
import type { GeneGuesses } from '../guesses';
import type { Sex } from '../objects/Animal';
import { L } from '../lang';

/** One crossing, as far as this tab needs it. */
export interface StillbornCrossing {
  readonly mother: number;
  readonly father: number;
  readonly calf: number | null;
  readonly stillborn?: Sex;
  /** Day of the mating (crossings from before this was recorded have none). */
  readonly day?: number;
}

/** The player's pick for one pair: the position (0-based) and, if known, the base. */
export interface StillbornGuess {
  readonly locus: number;
  readonly base: Base | null;
}

export interface StillbornOptions {
  crossings(): readonly StillbornCrossing[];
  /** Display name ("Daisy", or "Daisy †" if gone). */
  name(id: number): string;
  /** An animal's two bases at a position if the player sequenced it there, else null. */
  bases(id: number, locus: number): readonly [Base, Base] | null;
  /** Every sequenced animal (all were born alive), for ruling bases out. */
  sequenced(): readonly { animalId: number; loci: readonly (readonly [Base, Base] | null)[] }[];
  /** e.g. "12 April" for a day number. */
  dateOf(day: number): string;
  /** Shared with the Gene guesses tab. */
  readonly guesses: GeneGuesses;
  /** The "Which position?" analysis needs a data analyst on the farm. */
  hasAnalyst(): boolean;
  /**
   * 'notebook': the crossings only (the notebook's Stillborns tab), pointing to the analyst's office;
   * 'office': the crossings and the analyst's "Which position?" table.
   */
  readonly mode: 'notebook' | 'office';
}

const pairKey = (mother: number, father: number) => `${mother}-${father}`;

/**
 * Notebook tab "Stillborns": every pair that had a calf born dead, with all
 * their crossings (dead and alive), and a table to work out which DNA position
 * did it.
 *
 * The analyst's table only lines the data up — it draws no conclusions: per pair,
 * the mother's and the father's bases at every position (as far as they were
 * sequenced), and per position how many sequenced animals (all born alive)
 * carry each base twice. A calf is born dead when it gets the same lethal base
 * from both parents, so the player looks for a base both parents carry that no
 * living animal has twice; they click one per pair and can copy it into Gene guesses.
 */
export class StillbornTab {
  readonly el: HTMLElement;
  private readonly picks = new Map<string, StillbornGuess>();

  constructor(private readonly opts: StillbornOptions) {
    this.el = document.createElement('div');
    this.el.className = 'notebook__stillborns';
    this.el.addEventListener('click', (e) => this.onClick(e.target as HTMLElement));
    this.el.addEventListener('pointerover', (e) => this.hoverColumn((e.target as HTMLElement).closest<HTMLElement>('.still__table [data-locus]')?.dataset.locus ?? null));
    this.el.addEventListener('pointerleave', () => this.hoverColumn(null));
    opts.guesses.onChange(() => {
      if (this.el.style.display !== 'none' && this.el.isConnected) this.render();
    });
  }

  /** The player's picks, for a saved game. */
  export(): [string, StillbornGuess][] {
    return [...this.picks];
  }

  import(rows: readonly [string, StillbornGuess][]): void {
    this.picks.clear();
    for (const [k, g] of rows) this.picks.set(k, g);
  }

  /** Pairs with at least one stillborn calf, in the order of their first stillbirth. */
  private pairs(): { mother: number; father: number; crossings: StillbornCrossing[] }[] {
    const all = this.opts.crossings();
    const keys: string[] = [];
    for (const c of all) {
      const k = pairKey(c.mother, c.father);
      if (c.stillborn && !keys.includes(k)) keys.push(k);
    }
    return keys.map((k) => {
      const crossings = all.filter((c) => pairKey(c.mother, c.father) === k);
      return { mother: crossings[0].mother, father: crossings[0].father, crossings };
    });
  }

  /** Per position: how many sequenced animals (all born alive) carry each base twice, and how many were read there. */
  private homozygotes(): { read: number; twice: Record<Base, number> }[] {
    const out = Array.from({ length: NUM_LOCI }, () => ({ read: 0, twice: Object.fromEntries(BASES.map((b) => [b, 0])) as Record<Base, number> }));
    for (const r of this.opts.sequenced()) {
      r.loci.forEach((pair, l) => {
        if (!pair) return;
        out[l].read++;
        if (pair[0] === pair[1]) out[l].twice[pair[0]]++;
      });
    }
    return out;
  }

  /**
   * Why a lethal guess does not fit (the tutorial explains a wrong guess): how many sequenced animals, all born alive,
   * carry the base twice at the position, and the pairs that lost a calf where a parent does not carry it there.
   */
  check(locus: number, base: Base): { twice: number; missing: { mother: string; father: string; who: 'mother' | 'father' | 'both' }[] } {
    const missing: { mother: string; father: string; who: 'mother' | 'father' | 'both' }[] = [];
    for (const p of this.pairs()) {
      const m = this.opts.bases(p.mother, locus);
      const f = this.opts.bases(p.father, locus);
      const mOk = !m || m.includes(base);
      const fOk = !f || f.includes(base);
      if (mOk && fOk) continue;
      const strip = (id: number) => this.opts.name(id).replace(/ †$/, '');
      missing.push({ mother: strip(p.mother), father: strip(p.father), who: !mOk && !fOk ? 'both' : !mOk ? 'mother' : 'father' });
    }
    return { twice: this.homozygotes()[locus].twice[base], missing };
  }

  /** The bases offered for a picked position: those either parent carries there (or none if unread). */
  private options(mother: number, father: number, l: number): (Base | null)[] {
    const m: readonly Base[] = this.opts.bases(mother, l) ?? [];
    const f: readonly Base[] = this.opts.bases(father, l) ?? [];
    const found = BASES.filter((b) => m.includes(b) || f.includes(b));
    return found.length ? found : [null];
  }

  render(): void {
    const pairs = this.pairs();
    const office = this.opts.mode === 'office';
    if (!pairs.length) {
      this.el.innerHTML =
        L(
          '<p class="still__intro">No stillborn calves yet. When a calf is born dead, its parents and all their crossings ' +
            (office
              ? 'show up here, with a table lining up the parents\' DNA to work out which position is to blame.</p>'
              : 'show up here. The analyst\'s office works out which DNA position is to blame.</p>'),
          '<p class="still__intro">Выкидышей пока нет. Когда у коровы случится выкидыш, эта пара и все её скрещивания ' +
            (office
              ? 'появятся здесь — с таблицей, где ДНК родителей выстроена рядом, чтобы найти виновную позицию.</p>'
              : 'появятся здесь. Какая позиция ДНК виновата, выясняют в кабинете аналитика.</p>'),
        );
      return;
    }
    const { name, dateOf, guesses, hasAnalyst } = this.opts;
    // --- The crossings of each pair ---
    const list = pairs
      .map((p) => {
        const dead = p.crossings.filter((c) => c.stillborn).length;
        const born = p.crossings.filter((c) => c.calf !== null).length;
        const expecting = p.crossings.length - dead - born;
        const items = p.crossings
          .map((c) => {
            const when = c.day ? `<span class="still__day">${dateOf(c.day)}</span> ` : '';
            if (c.stillborn) return `<li class="is-dead">${when}${c.stillborn === 'female' ? '♀' : '♂'} ${L('stillborn', 'выкидыш')}</li>`;
            if (c.calf !== null) return `<li class="is-alive">${when}${esc(name(c.calf))}</li>`;
            return `<li class="is-expecting">${when}${L('expecting…', 'ожидается…')}</li>`;
          })
          .join('');
        return (
          `<div class="still__pair"><b>${esc(name(p.mother))} × ${esc(name(p.father))}</b> ` +
          `<span class="still__count">${L(
            `${dead} stillborn, ${born} born alive${expecting ? `, ${expecting} on the way` : ''}`,
            `выкидышей: ${dead}, живых: ${born}${expecting ? `, ожидается: ${expecting}` : ''}`,
          )}</span>` +
          `<ul>${items}</ul></div>`
        );
      })
      .join('');

    const intro =
      L(
        '<p class="still__intro">A calf is born dead when it gets the <b>same lethal base from both parents</b> at one ' +
          'position. So both parents carry that base there — once each.</p>',
        '<p class="still__intro">Выкидыш случается, когда телёнок получает <b>один и тот же летальный нуклеотид от обоих родителей</b> в одной ' +
          'позиции. Значит, оба родителя несут там этот нуклеотид — по одной копии.</p>',
      ) + `<h4>${L('Crossings', 'Скрещивания')}</h4>${list}`;
    // The notebook keeps the crossings; the analysis is done in the analyst's office.
    if (!office) {
      this.el.innerHTML =
        intro +
        L(
          '<p class="still__intro">To find <b>which position</b> is to blame, ask your analyst: ' +
            "<b>Analyst's office → Stillborns</b> (<kbd>A</kbd>).</p>",
          '<p class="still__intro">Чтобы узнать, <b>какая позиция</b> виновата, спросите аналитика: ' +
            '<b>Кабинет аналитика → Выкидыши</b> (<kbd>A</kbd>).</p>',
        );
      return;
    }
    // The analysis table is the data analyst's work: without one, only the crossings.
    if (!hasAnalyst()) {
      this.el.innerHTML =
        intro +
        `<h4>🔒 ${L('Which position?', 'Какая позиция?')}</h4>` +
        L(
          '<p class="still__intro">Hire a <b>data analyst</b> (Market → Workers) to get a table that lines up the parents\' DNA ' +
            'from your sequencing, position by position, with how often each base was seen twice in animals born alive.</p>',
          '<p class="still__intro">Наймите <b>аналитика</b> (Рынок → Работники), и он составит таблицу: ДНК родителей из вашего секвенирования ' +
            'позиция за позицией и сколько раз каждый нуклеотид встречался дважды у живорождённых животных.</p>',
        );
      return;
    }
    // --- Which position? The parents' bases, lined up, and the homozygotes seen alive. ---
    const homo = this.homozygotes();
    const survival = new Set([...Array(NUM_LOCI).keys()].filter((l) => guesses.get(l).affects === 'calfSurvival'));
    // B.Sc.: what every position affects is known, so only the lethal genes' positions (calf survival) are compared
    const lethalOnly = [...Array(NUM_LOCI).keys()].every((l) => guesses.known(l) !== null);
    const loci = [...Array(NUM_LOCI).keys()].filter((l) => !lethalOnly || guesses.known(l) === 'calfSurvival');
    const baseHtml = (b: Base) => `<span class="still__b is-${b}">${b}</span>`;
    const rows = pairs
      .map((p) => {
        const key = pairKey(p.mother, p.father);
        // a pick at a position not in the table (an older B.Sc. game) is left out
        const saved = this.picks.get(key);
        const pick = saved && loci.includes(saved.locus) ? saved : undefined;
        const parentRow = (id: number, first: boolean) =>
          loci
            .map((l) => {
              const pair = this.opts.bases(id, l);
              const picked = pick?.locus === l;
              const text = pair ? pair.map(baseHtml).join('') : '?';
              const why = pair ? `${name(id)}: ${pair.join('/')}` : L(`${name(id)} not sequenced here`, `${name(id)}: здесь не секвенирован(а)`);
              return (
                `<td class="still__cell${pair ? '' : ' is-unknown'}${picked ? ' is-picked' : ''}${first ? ' is-first' : ' is-second'}" data-pair="${key}" data-locus="${l}" ` +
                `title="${L(`Position ${l + 1} — ${esc(why)}. Click to pick this position for the pair (click again to drop it).`, `Позиция ${l + 1} — ${esc(why)}. Нажмите, чтобы выбрать эту позицию для пары (ещё раз — отменить).`)}">${text}</td>`
              );
            })
            .join('');
        let guessCell = `<span class="still__none">${L('click a cell', 'нажмите на клетку')}</span>`;
        if (pick) {
          // One option per base either parent carries there (side by side), or just the position if unread.
          const g = guesses.get(pick.locus);
          guessCell = this.options(p.mother, p.father, pick.locus)
            .map((base) => {
              const inGuesses = g.affects === 'calfSurvival' && (!base || g.effects[base] === 'lethal');
              return (
                `<span class="still__option"><b>${pick.locus + 1}${base ? ` ${base}` : ''}</b> ` +
                (inGuesses
                  ? `<span class="still__ok" title="${L('Already in your Gene guesses', 'Уже в «Догадках о генах»')}">✓</span>`
                  : `<button type="button" data-copy="${key}" data-base="${base ?? ''}" title="${L(
                      `Mark position ${pick.locus + 1} as Calf survival${base ? `, ${base} = lethal` : ''} in Gene guesses`,
                      `Отметить в «Догадках о генах»: позиция ${pick.locus + 1} — выживаемость телят${base ? `, ${base} = летальный` : ''}`,
                    )}">${L('→ Guesses', '→ Догадки')}</button>`) +
                '</span>'
              );
            })
            .join('');
        }
        return (
          `<tr class="still__mother"><th>♀ ${esc(name(p.mother))}</th>${parentRow(p.mother, true)}<td class="still__guess" rowspan="2">${guessCell}</td></tr>` +
          `<tr class="still__father"><th>♂ ${esc(name(p.father))}</th>${parentRow(p.father, false)}</tr>`
        );
      })
      .join('');
    const head = loci
      .map((l) => `<th class="${survival.has(l) ? 'is-survival' : ''}" data-locus="${l}" title="${survival.has(l) ? L('Marked “Calf survival” in Gene guesses', 'Отмечено «Выживаемость» в «Догадках о генах»') : ''}">${l + 1}</th>`)
      .join('');
    const homoRows =
      BASES.map(
        (b) =>
          `<tr><th title="${L(`Sequenced animals (all born alive) with ${b} twice at the position`, `Секвенированные животные (все живорождённые) с ${b} дважды в позиции`)}">${baseHtml(b)}${baseHtml(b)} ${L('alive', 'живых')}</th>` +
          loci.map((l) => `<td class="still__homo${homo[l].twice[b] ? '' : ' is-zero'}" data-locus="${l}">${homo[l].read ? homo[l].twice[b] : ''}</td>`).join('') +
          '<td></td></tr>',
      ).join('') +
      `<tr class="still__read"><th title="${L('How many animals were sequenced at the position', 'Сколько животных секвенировано в позиции')}">${L('sequenced', 'секвенир.')}</th>${loci.map((l) => `<td data-locus="${l}">${homo[l].read || ''}</td>`).join('')}<td></td></tr>`;

    this.el.innerHTML =
      intro +
      `<h4>${L('Which position?', 'Какая позиция?')}</h4>` +
      L(
        '<p class="still__intro">For each pair, the <b>mother\'s</b> and the <b>father\'s</b> bases at every position, one above the other ' +
          '(<b>?</b> — not sequenced there). The rows at the bottom count, per position, the sequenced animals — all born alive — that carry ' +
          'each base <b>twice</b>. Hover a column to follow it down. <b>Click a cell</b> to pick that position as your guess for the pair ' +
          '(click again to drop it): each base the parents carry there gets its own <b>→ Guesses</b>. (Rarely a new mutation kills a calf — then no position fits.)</p>',
        '<p class="still__intro">Для каждой пары — нуклеотиды <b>матери</b> и <b>отца</b> в каждой позиции, одно над другим ' +
          '(<b>?</b> — там не секвенировано). Нижние строки считают по позициям секвенированных животных — все родились живыми, — у которых ' +
          'нуклеотид встречается <b>дважды</b>. Наведите на столбец, чтобы проследить его. <b>Нажмите на клетку</b>, чтобы выбрать позицию как догадку для пары ' +
          '(ещё раз — отменить): у каждого нуклеотида родителей там появится своя кнопка <b>→ Догадки</b>. (Изредка телёнка губит новая мутация — тогда ни одна позиция не подходит.)</p>',
      ) +
      (lethalOnly
        ? L(
            '<p class="still__intro">On this level what every position affects is known, so only the positions of the lethal genes are shown.</p>',
            '<p class="still__intro">На этом уровне известно, на что влияет каждая позиция, поэтому показаны только позиции летальных генов.</p>',
          )
        : '') +
      `<table class="still__table"><thead><tr><th>${L('Pair', 'Пара')}</th>${head}<th>${L('Your guess', 'Ваша догадка')}</th></tr></thead>` +
      `<tbody>${rows}</tbody>` +
      `<tfoot>${homoRows}</tfoot></table>`;
  }

  /** Lights up one position's column (cells, header and counts). */
  private hoverColumn(locus: string | null): void {
    this.el.querySelectorAll('.still__table .is-col').forEach((c) => c.classList.remove('is-col'));
    if (locus !== null) this.el.querySelectorAll(`.still__table [data-locus="${locus}"]`).forEach((c) => c.classList.add('is-col'));
  }

  private onClick(t: HTMLElement): void {
    const copyButton = t.closest<HTMLElement>('[data-copy]');
    if (copyButton) {
      const pick = this.picks.get(copyButton.dataset.copy!);
      if (!pick) return;
      const base = (copyButton.dataset.base || null) as Base | null;
      const { guesses } = this.opts;
      guesses.update(pick.locus, { affects: 'calfSurvival' }, this);
      if (base) guesses.update(pick.locus, { base, effect: 'lethal' }, this);
      this.render();
      return;
    }
    const td = t.closest<HTMLElement>('td[data-locus]');
    if (!td) return;
    const key = td.dataset.pair!;
    const locus = Number(td.dataset.locus);
    // First click picks the position for this pair; a second click on it drops the pick.
    if (this.picks.get(key)?.locus === locus) this.picks.delete(key);
    else this.picks.set(key, { locus, base: null });
    this.render();
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
