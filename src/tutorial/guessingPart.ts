import type { Base } from '../genetics/genome';
import type { GeneGuesses } from '../guesses';
import type { Area, Target, TutorialStep } from '../ui/Tutorial';
import type { HelpPictures } from '../ui/helpPictures';
import type { CoatColor } from '../genetics/traits';
import type { DemoLessons } from './demoHerd';
import { L as tr, plural } from '../lang';
import { artFileUrl } from '../art';

/** What the guessing part needs from the game. */
export interface GuessingHost {
  /** Adds the institute's animals (genomes, traits and, only here, their breeding history) and says where its lessons are. */
  loadDemoHerd(): { lessons: DemoLessons; animals: number };
  readonly guesses: GeneGuesses;
  /** The DNA lab's window (the sequencing table). */
  records: {
    readonly isOpen: boolean;
    readonly state: { sort: string; locus: number };
    find(selector: string): HTMLElement | null;
  };
  /** The analyst's office window. */
  office: {
    readonly isOpen: boolean;
    readonly state: { tab: string; assocTrait: string; assocLocus: number; noteLocus: number };
    find(selector: string): HTMLElement | null;
  };
  notebook: { readonly isOpen: boolean; readonly currentTab: string; tabButton(tab: 'stillborns' | 'genes'): HTMLElement };
  market: { readonly isOpen: boolean; bounds(c: 'close'): Area };
  hud(control: 'coins' | 'notebook'): Area | null;
  sequencer(): Area;
  /** The analyst's office building on the field. */
  officeBuilding(): Area;
  hasAnalyst(): boolean;
  /** Why a lethal guess does not fit the stillbirths (see StillbornTab.check). */
  lethalCheck(locus: number, base: Base): { twice: number; missing: { mother: string; father: string; who: 'mother' | 'father' | 'both' }[] };
  /** Tops the coins up to at least this many (a gift for the lesson). */
  ensureCoins(n: number): void;
}

/**
 * Tutorial part 3: working out what positions do from data. The institute's 10 animals (as the M.Sc. level gives) —
 * real animals made with this farm's genetics, all sequenced, with, only here, their breeding history — give three
 * worked examples, each
 * ending with a guess saved to the notebook:
 *  1. a coat color (red) from the DNA lab's sequencing table;
 *  2. a lethal gene from the stillbirths, with the "Which position?" table in the analyst's office;
 *  3. an additive trait (body size) from the office's association plots.
 */
export function guessingSteps(host: GuessingHost, pics: HelpPictures): TutorialStep[] {
  const icon = (key: string, w = 16) => pics.icon(key, w).replace('class="hp-icon"', 'class="hp-icon hp-inline"');
  const cow = (coat: CoatColor) => pics.cow(coat, { scale: 0.26 }).replace('class="hp-cow ', 'class="hp-cow hp-inline ');
  let lessons: DemoLessons | null = null;
  let herdSize = 0;
  const L = () => lessons!;
  const pos = (locus: number) => locus + 1;
  const b = (base: string) => `<span class="base base--${base}">${base}</span>`;
  // The lethal example: the player's latest lethal guess, while they look for the position (to explain a wrong one).
  let lethalStep = false;
  let lastLethal: { locus: number; base: Base } | null = null;
  host.guesses.onChange((locus) => {
    if (!lethalStep) return;
    const g = host.guesses.get(locus);
    const base = (Object.keys(g.effects) as Base[]).find((k) => g.effects[k] === 'lethal');
    if (g.affects === 'calfSurvival' && base) lastLethal = { locus, base };
  });
  /** What is wrong with the latest lethal guess (empty if there is none or it is right). */
  const lethalFeedback = (): string => {
    const w = lastLethal;
    if (!w || (w.locus === L().lethal.locus && w.base === L().lethal.base)) return '';
    const { twice, missing } = host.lethalCheck(w.locus, w.base);
    const parts: string[] = [];
    // Two living animals with the allele twice rule it out for good; a pair whose parents don't both carry it only
    // means that pair lost its calf to another gene (a lethal allele can still sit here), but in this example every
    // pair lost calves to the same gene, so the position asked for is one that fits all the pairs.
    if (twice > 0)
      parts.push(
        tr(
          `${twice} ${plural(twice, 'living animal has', 'living animals have', 'living animals have')} ${b(w.base)} twice here ` +
            '(the count at the bottom is not 0). A calf with two copies of a lethal allele is never born alive.',
          `У ${twice} ${plural(twice, 'живого животного', 'живых животных', 'живых животных')} здесь ${b(w.base)} дважды ` +
            '(в счётчике внизу не 0). А с двумя копиями летального аллеля телёнок живым не рождается.',
        ),
      );
    if (missing.length && twice === 0) {
      const list = missing
        .map((m) => {
          const pair = `${m.mother} × ${m.father}`;
          return m.who === 'both'
            ? tr(`${pair}: neither parent carries ${b(w.base)} here`, `${pair}: ни у кого из родителей нет ${b(w.base)} в этой позиции`)
            : m.who === 'mother'
              ? tr(`${pair}: the mother doesn't carry ${b(w.base)} here`, `${pair}: у матери нет ${b(w.base)} в этой позиции`)
              : tr(`${pair}: the father doesn't carry ${b(w.base)} here`, `${pair}: у отца нет ${b(w.base)} в этой позиции`);
        })
        .join('; ');
      parts.push(
        tr(
          `It doesn't explain every pair's loss. ${list}, so ${missing.length === 1 ? 'that calf' : 'those calves'} died ` +
            'because of another gene. In this example all the pairs lost calves because of the same gene: find the position ' +
            'where both parents in every pair carry the same allele.',
          `Она объясняет не все потери. ${list}, значит, ${missing.length === 1 ? 'этот телёнок погиб' : 'эти телята погибли'} ` +
            'из-за другого гена. В этом примере все пары потеряли телят из-за одного и того же гена: ищите позицию, где в каждой ' +
            'паре оба родителя несут один и тот же аллель.',
        ),
      );
    }
    if (!parts.length)
      parts.push(tr('This position fits some pairs, but not all of them. Look for one that fits every pair.', 'Эта позиция подходит не всем парам. Ищите ту, что подходит каждой.'));
    const head =
      twice > 0
        ? tr(`Not quite: position ${pos(w.locus)}, allele ${b(w.base)} can't be lethal.`, `Не совсем: позиция ${pos(w.locus)}, аллель ${b(w.base)} не может быть летальным.`)
        : tr(`Not quite: position ${pos(w.locus)}, allele ${b(w.base)} isn't the one these pairs share.`, `Не совсем: позиция ${pos(w.locus)}, аллель ${b(w.base)} — не общий для всех этих пар.`);
    return `<div class="tut-wrong"><div class="tut-wrong__head">${head}</div>${parts.map((p) => `<p>${p}</p>`).join('')}<p>${tr('Try another position.', 'Попробуйте другую позицию.')}</p></div>`;
  };
  const rec = () => host.records;
  const off = () => host.office;
  const officeTarget = (): Target => host.officeBuilding();
  const openOffice = tr(
    'Open the Analyst\'s office: click the lean-to on the DNA lab (or press <kbd>A</kbd>).',
    'Откройте кабинет аналитика: нажмите ЛКМ на пристройку у ДНК-лаборатории (или нажмите <kbd>A</kbd>).',
  );
  // Hints appear if the player is still looking after a while.
  let enteredAt = 0;
  const since = () => (performance.now() - enteredAt) / 1000;
  const startClock = () => (enteredAt = performance.now());
  const seqTarget = (): Target => host.sequencer();
  const openRecords = tr(
    'Open the DNA lab: click it (or press <kbd>L</kbd>).',
    'Откройте ДНК-лабораторию: нажмите на неё ЛКМ (или нажмите <kbd>L</kbd>).',
  );
  const sizeLabel = () => tr('Body size', 'Вес тела');
  /** The institute's picture, as the DNA lab marks its animals with it. */
  const instituteMark = `<img class="hp-inline" src="${artFileUrl('institute.png')}" alt="" style="width: 18px; vertical-align: -3px">`;

  return [
    {
      title: tr('Making guesses from data', 'Анализ данных'),
      enter: () => {
        if (!lessons) {
          const herd = host.loadDemoHerd();
          lessons = herd.lessons;
          herdSize = herd.animals;
        }
      },
      text: () =>
        tr(
          `Your supervisor shared the institute's records of ${herdSize} animals: every one fully sequenced, with their whole ` +
            'breeding history, stillborn calves included. You will get similar data in the real game on the M.Sc. level. ' +
            'We will work through three examples of how traits are inherited: a coat color, a lethal gene and one additive ' +
            `trait. At the end we will write all the guesses into the field notebook ${icon('notebook')}.`,
          `Научный руководитель поделился данными о ${herdSize} ${plural(herdSize, 'животном', 'животных', 'животных')} института: ` +
            'все полностью секвенированы, и есть вся история их скрещиваний, включая выкидыши. Похожие данные вам будут даны ' +
            'в настоящей игре на уровне «Магистр». Мы разберём три примера анализа наследования признаков: масть, летальный ген ' +
            `и один количественный признак. В конце мы занесём все догадки в полевой блокнот ${icon('notebook')}.`,
        ),
    },
    {
      title: tr('The DNA lab', 'ДНК-лаборатория'),
      text: openRecords,
      target: seqTarget,
      done: () => rec().isOpen,
    },
    {
      title: tr('Reading the table', 'Как читать таблицу'),
      text: () =>
        rec().isOpen
          ? tr(
              `Each row is an animal (the institute's are marked ${instituteMark}), with its picture. Each ` +
                'of the 15 columns shows the animal\'s two alleles of one gene.',
              `В каждой строке отображается геном одного животного и его внешний вид (животные института отмечены ${instituteMark}). ` +
                'В каждом из 15 столбцов показаны два аллеля одного гена.',
            )
          : openRecords,
      target: () => (rec().isOpen ? rec().find('.seqres__tablewrap') : seqTarget()),
    },
    // --- Example 1: red ---
    {
      title: tr('Example 1: red coats', 'Пример 1: рыжая масть'),
      text: () =>
        rec().isOpen
          ? tr(
              'Red is recessive: a red animal has two red alleles. To see the red animals together, switch the ' +
                'Sort by menu from Recent to Color.',
              'Рыжая масть рецессивна: у рыжего животного два рыжих аллеля. Чтобы собрать рыжих особей вместе, ' +
                'в меню «Порядок» поменяйте «Недавнее» на «Масть».',
            )
          : openRecords,
      // the Sort by menu; once it is open, its Color item
      target: () => {
        if (!rec().isOpen) return seqTarget();
        const menu = rec().find('[data-sort-select]') as HTMLDetailsElement | null;
        return menu?.open ? rec().find('[data-sort="color"]') : menu;
      },
      done: () => rec().isOpen && rec().state.sort === 'color',
    },
    {
      title: tr('Find the red position', 'Найдите позицию рыжей масти'),
      enter: startClock,
      // a low, wide card: the table stays uncovered
      low: true,
      text: () =>
        !rec().isOpen
          ? openRecords
          : tr(
              `The pigment gene has dominant and recessive alleles. The rules of dominance are: black ${cow('black')} > ` +
                `brown ${cow('brown')} > red ${cow('red')}. White coat has a separate gene that masks the pigment gene, so don't ` +
                'look at white animals.<p>Find a position where every red animal has the same allele twice, and no black or brown ' +
                'animal has that allele twice (they may have it once: it is hidden). Click that column.</p>',
              `У гена пигмента есть доминантные и рецессивные аллели. Правила доминирования: чёрный ${cow('black')} > ` +
                `бурый ${cow('brown')} > рыжий ${cow('red')}. За белую масть отвечает отдельный ген, который маскирует ген ` +
                'пигмента, поэтому на белых животных не смотрите.<p>Найдите позицию, где у каждого рыжего животного две копии одного ' +
                'и того же аллеля, а у чёрных и бурых двух копий нет (одна копия может быть: там он скрыт). Нажмите ЛКМ на этот столбец.</p>',
            ) +
            (since() > 30
              ? `<div class="tut-note">${tr(`Hint: look at position ${pos(L().pigment.locus)}.`, `Подсказка: посмотрите позицию ${pos(L().pigment.locus)}.`)}</div>`
              : ''),
      target: () => (rec().isOpen ? rec().find('.seqres__tablewrap') : seqTarget()),
      done: () => rec().isOpen && rec().state.locus === L().pigment.locus,
    },
    {
      title: tr('Why this position', 'Почему эта позиция'),
      text: () => {
        const p = L().pigment;
        return tr(
          `At position ${pos(p.locus)} every red animal has ${b(p.red)}${b(p.red)}. Animals with a single ${b(p.red)} ` +
            `are black or brown, because the red allele is hidden there. Now we are certain that ${b(p.red)} is the red allele.` +
            '<p>Now, we need to assign three other alleles: 1 for black, and 2 for brown. The animals with one black allele are ' +
            `always black, so look for an allele every black animal has at least once (here ${b(p.black)}); the remaining two ` +
            `(${p.brown.map(b).join(' and ')}) are brown.</p>`,
          `В позиции ${pos(p.locus)} у всех рыжих животных ${b(p.red)}${b(p.red)}. Животные с одним ${b(p.red)} ` +
            `чёрные или бурые, потому что рыжий аллель у них скрыт. Теперь мы точно знаем, что ${b(p.red)} — рыжий аллель.` +
            '<p>Осталось распределить три других аллеля: 1 чёрный и 2 бурых. Животное с одним чёрным аллелем всегда чёрное, ' +
            `поэтому ищите аллель, который хотя бы раз есть у каждого чёрного животного (здесь ${b(p.black)}); оставшиеся два ` +
            `(${p.brown.map(b).join(' и ')}) — бурые.</p>`,
        );
      },
    },
    {
      title: tr('Write it down', 'Запишите'),
      text: () => {
        const p = L().pigment;
        if (!rec().isOpen) return openRecords;
        if (rec().state.locus !== p.locus)
          return tr(
            `Click position ${pos(p.locus)} (its column): the note for it opens at the bottom.`,
            `Нажмите ЛКМ на позицию ${pos(p.locus)} (её столбец): внизу откроется заметка о ней.`,
          );
        return tr(
          `In the note for position ${pos(p.locus)}: set Affects to Coat color and allele ` +
            `${b(p.red)} to red (black and brown too, if you like), then press Save to notebook.`,
          `В заметке о позиции ${pos(p.locus)} выберите «Влияет на»: «Масть», для аллеля ` +
            `${b(p.red)} — «рыжая» (можно и чёрную с бурой), затем нажмите «Сохранить в блокнот».`,
        );
      },
      target: () => {
        const p = L().pigment;
        if (!rec().isOpen) return seqTarget();
        return rec().state.locus === p.locus ? rec().find('.seqres__editor') : rec().find('.seqres__tablewrap');
      },
      done: () => {
        const g = host.guesses.get(L().pigment.locus);
        return g.affects === 'coatColor' && g.effects[L().pigment.red] === 'red';
      },
    },
    {
      title: tr('Hire a data analyst', 'Наймите аналитика'),
      enter: () => host.ensureCoins(400),
      text: () =>
        host.hasAnalyst()
          ? tr('Hired!', 'Аналитик нанят!')
          : rec().isOpen
            ? tr(
                'Saved — that\'s in your Gene guesses now. The next two examples need a data analyst. First close the DNA lab (✕).',
                'Сохранено — теперь это есть в «Догадках о генах». Для следующих двух примеров нужен аналитик. ' +
                  'Сначала закройте ДНК-лабораторию (✕).',
              )
            : !off().isOpen
              ? tr(
                  `The shed attached to the DNA laboratory, boarded up with planks, is the Analyst’s ${icon('worker-analyst', 14)} office. Click it (or press <kbd>A</kbd>).`,
                  `Пристройка к ДНК-лаборатории, заколоченная досками, — кабинет аналитика ${icon('worker-analyst', 14)}. Нажмите на неё ЛКМ (или нажмите <kbd>A</kbd>).`,
                )
              : tr(
                  'Hire the data analyst. They allow you to use two new tabs: the Stillborns analysis and the Associations. ' +
                    '(Paid monthly, like the milk collectors. You can also hire one at Market → Workers.)',
                  'Наймите аналитика. С ним откроются две новые вкладки: «Выкидыши» и «Ассоциации». ' +
                    '(Платить ему нужно каждый месяц, как дояркам. Нанять аналитика можно и в «Рынок → Работники».)',
                ),
      target: () => (rec().isOpen ? rec().find('.seqres__close') : !off().isOpen ? officeTarget() : off().find('[data-action="hire"]')),
      done: () => host.hasAnalyst(),
    },
    // --- Example 2: a lethal gene ---
    {
      title: tr('Example 2: stillborn calves', 'Пример 2: выкидыши'),
      text: () =>
        host.market.isOpen
          ? tr('Close the market.', 'Закройте рынок.')
          : !off().isOpen
            ? openOffice
            : tr('Open the office\'s Stillborns tab.', 'Откройте в кабинете вкладку «Выкидыши».'),
      target: () => (host.market.isOpen ? host.market.bounds('close') : !off().isOpen ? officeTarget() : off().find('[data-tab="stillborns"]')),
      done: () => off().isOpen && off().state.tab === 'stillborns',
    },
    {
      title: tr('Pairs that lost a calf', 'Пары, потерявшие телёнка'),
      // narrow, so it fits to the right of the analyst's table instead of covering its last column
      width: 272,
      text: tr(
        'Every pair that had a stillborn calf is listed with all its crossings. A calf dies when it gets the same lethal ' +
          'allele from both parents, which means that at that position both parents carry that allele, once each. (The ' +
          `${icon('notebook')} keeps this list too.) The analyst's table below lines up each pair's DNA: the mother's alleles above the father's, ` +
          'position by position (? — not sequenced). The rows at the bottom count the animals born alive that carry two ' +
          'copies of an allele at that position. A lethal allele never shows up in two copies in a living animal.',
        'Здесь все пары, у которых был выкидыш, со всеми их скрещиваниями. Телёнок гибнет, если получил ' +
          'один и тот же летальный аллель от обоих родителей; это значит, что в этой позиции оба родителя несут этот аллель, по ' +
          `одному разу. (Этот список есть и в ${icon('notebook')}.) Таблица аналитика ниже показывает геномы каждой пары: аллели матери ` +
          'над аллелями отца, позиция за позицией (? — не секвенировано). Строки внизу считают живорождённых животных ' +
          'с двумя копиями аллеля в этой позиции. Летальный аллель никогда не встречается в двух копиях у живого животного.',
      ),
      target: () => off().find('.still__table') ?? off().find('.office__stillborns'),
    },
    {
      title: tr('Find the lethal position', 'Найдите летальную позицию'),
      enter: () => {
        startClock();
        lethalStep = true;
        lastLethal = null;
      },
      text: () =>
        lethalFeedback() +
        (off().isOpen && off().state.tab === 'stillborns'
          ? tr(
              'Find a position where, in every pair, mother and father carry the same allele and that allele has a ' +
                '0 in the counts at the bottom (no living animal has two copies of it). Hover a column to follow it down. ' +
                'Click its cell in a pair\'s row, then press → Guesses next to that allele under Your guess.',
              'Найдите позицию, где в каждой паре у матери и отца один и тот же аллель, а в счётчиках внизу у него 0 ' +
                '(ни у одного живого животного нет двух его копий). Наведите на столбец, чтобы проследить его вниз. ' +
                'Нажмите ЛКМ на его ячейку в строке пары, затем нажмите «→ Догадки» рядом с этим аллелем в столбце «Ваша догадка».',
            )
          : tr('Open the office\'s Stillborns tab again.', 'Снова откройте в кабинете вкладку «Выкидыши».')) +
        (since() > 30
          ? `<div class="tut-note">${tr(`Hint: position ${pos(L().lethal.locus)}.`, `Подсказка: позиция ${pos(L().lethal.locus)}.`)}</div>`
          : ''),
      target: () => off().find('.still__table') ?? officeTarget(),
      done: () => {
        const g = host.guesses.get(L().lethal.locus);
        return g.affects === 'calfSurvival' && g.effects[L().lethal.base] === 'lethal';
      },
    },
    {
      title: tr('A lethal gene found', 'Летальный ген найден'),
      enter: () => {
        lethalStep = false;
        // the wrong guesses made on the way are taken back out of the notebook
        host.guesses.all().forEach((g, locus) => {
          if (locus !== L().lethal.locus && g.affects === 'calfSurvival') host.guesses.set(locus, { affects: '', effects: { A: '', C: '', G: '', T: '' }, alleles: { A: '', C: '', G: '', T: '' }, notes: g.notes });
        });
      },
      text: () =>
        tr(
          `Position ${pos(L().lethal.locus)}, allele ${b(L().lethal.base)}: probably lethal. Avoid breeding two animals that ` +
            'both carry it. The more animals you sequence, the more alleles you see twice in living animals and can therefore ' +
            'rule them out. When records are limited, several positions may appear to harbor lethal alleles: in such cases, ' +
            'further breeding (or sequencing) can help clarify the situation.',
          `Позиция ${pos(L().lethal.locus)}, аллель ${b(L().lethal.base)}: вероятно, летальный. Не скрещивайте двух его носителей. ` +
            'Чем больше животных вы секвенируете, тем больше аллелей вы встретите в двух копиях у живых и, следовательно, сможете ' +
            'вычеркнуть такие гены из потенциально летальных. ' +
            'Когда записей мало, может показаться, что летальные аллели есть в нескольких позициях: в таких случаях ' +
            'прояснить ситуацию помогут новые скрещивания (или секвенирование).',
        ),
    },
    // --- Example 3: body size ---
    {
      title: tr('Example 3: body size', 'Пример 3: вес тела'),
      text: () =>
        !off().isOpen
          ? openOffice
          : off().state.tab !== 'assoc'
            ? tr(
                'Click Associations at the top: the analyst plots a trait against every allele at every position.',
                'Нажмите «Ассоциации» вверху: аналитик строит графики признака для каждого аллеля в каждой позиции.',
              )
            : tr(`Choose the trait ${sizeLabel()}.`, `В списке «Признак» выберите «${sizeLabel()}».`),
      target: () => (!off().isOpen ? officeTarget() : off().state.tab !== 'assoc' ? off().find('[data-tab="assoc"]') : off().find('[data-trait]')),
      done: () => off().isOpen && off().state.tab === 'assoc' && off().state.assocTrait === 'size',
    },
    {
      title: tr('Find a size position', 'Найдите позицию веса тела'),
      enter: startClock,
      text: () => {
        const s = L().size;
        const hint =
          since() > 25
            ? `<div class="tut-note">${tr(`Hint: position ${pos(s.locus)}, allele ${b(s.base)}.`, `Подсказка: позиция ${pos(s.locus)}, аллель ${b(s.base)}.`)}</div>`
            : '';
        return tr(
          'Size is additive: many positions add a little each, and environmental randomness adds some more. Scroll through the positions and ' +
            'look for an allele whose line climbs or falls steeply: the more copies, the bigger (or smaller) the animal. ' +
            `Stop at the clearest one.${hint}`,
          'Вес тела — это количественный признак: его значение определяется несколькими генами, а также немного зависит от ' +
            'случайности среды. ' +
            'Прокручивайте позиции и ищите аллель, чья линия круто идёт вверх или вниз: чем больше копий, тем тяжелее ' +
            `(или легче) животное. Остановитесь на самой явной.${hint}`,
        );
      },
      target: () => (off().isOpen ? off().find('.assoc') : officeTarget()),
      done: () => off().isOpen && off().state.tab === 'assoc' && off().state.assocLocus === L().size.locus,
    },
    {
      title: tr('Reading the plot', 'Как читать график'),
      // a long, low card at the very bottom, under the plots
      low: true,
      text: () => {
        const s = L().size;
        return tr(
          'Each position has one plot per allele: on the x-axis, the number of copies of that allele (0, 1 or 2); on the y-axis, ' +
            'the animal\'s size. The diamonds show the averages, the line shows the best straight fit. ' +
            `At position ${pos(s.locus)}, animals with more copies of ${b(s.base)} are ${s.up ? 'bigger' : 'smaller'} on ` +
            'average. The r² above each plot tells how well the line fits the dots: from 0 (the ' +
            'allele explains none of the differences in size) to 1 (it explains all of them); the higher it is, the more this ' +
            'allele matters. A flat line means that allele has a negligible effect. Alleles that are rare among ' +
            `your animals may have too few dots to tell (e.g. ${b('T')} allele).`,
          'У каждой позиции по графику на аллель: по оси x — число копий этого аллеля (0, 1 или 2), по оси y — вес тела животного. ' +
            'Ромбы показывают среднее значение, линия — лучшую линию регрессии. ' +
            `В позиции ${pos(s.locus)} животные с большим числом копий ${b(s.base)} в среднем ${s.up ? 'тяжелее' : 'легче'}. ` +
            'r² над графиком показывает, насколько хорошо линия подходит к точкам: от 0 (аллель не объясняет различий в весе тела) ' +
            'до 1 (объясняет их все); чем он выше, тем важнее аллель. Горизонтальная прямая означает, что эффект аллеля пренебрежимо мал. ' +
            `Для аллелей, редких среди ваших животных, точек может не хватить (например, аллель ${b('T')}).`,
        );
      },
    },
    {
      title: tr('Write it down', 'Запишите'),
      text: () => {
        const s = L().size;
        if (!off().isOpen) return openOffice;
        if (off().state.tab !== 'assoc') return tr('Go back to the Associations tab.', 'Вернитесь на вкладку «Ассоциации».');
        if (off().state.noteLocus !== s.locus)
          return tr(
            `Scroll back to position ${pos(s.locus)}: the note at the bottom always follows the position at the top of the plots.`,
            `Прокрутите назад к позиции ${pos(s.locus)}: заметка внизу всегда о той позиции, что вверху графиков.`,
          );
        return tr(
          `Set Affects to Body size and allele ${b(s.base)} to ${s.up ? '+' : '−'}, then Save to notebook.`,
          `Выберите «Влияет на»: «Вес тела», для аллеля ${b(s.base)} — «${s.up ? '+' : '−'}», затем «Сохранить в блокнот».`,
        );
      },
      target: () => {
        const s = L().size;
        if (!off().isOpen) return officeTarget();
        if (off().state.tab !== 'assoc') return off().find('[data-tab="assoc"]');
        return off().state.noteLocus === s.locus ? off().find('.seqres__editor') : off().find('.assoc');
      },
      done: () => {
        const s = L().size;
        const g = host.guesses.get(s.locus);
        const e = g.effects[s.base];
        return g.affects === 'bodySize' && e === (s.up ? '1' : '-1');
      },
    },
    {
      title: tr('Check your guesses', 'Проверьте догадки'),
      text: tr(
        `Your three guesses are in ${icon('notebook')}, in the Gene guesses tab. Not sure you are right? Publish a paper ` +
          `there: it costs some ${icon('coin')}, and the reviewers tell you whether your guess for a position and its alleles ` +
          'is correct.',
        `Все три догадки — в ${icon('notebook')}, во вкладке «Догадки о генах». Не уверены? Опубликуйте статью: это стоит ` +
          `немного ${icon('coin')}, и тогда рецензенты скажут, верна ли ваша догадка о позиции и её аллелях.`,
      ),
      target: () => host.hud('notebook'),
    },
  ];
}
