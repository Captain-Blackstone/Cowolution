import { CLASS_FROM } from '../meatGrade';
import Phaser from 'phaser';
import { currentDesign } from '../art';
import { FINAL_FEE, FINAL_FEE_RISE } from '../finale';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  HUD_DEPTH,
  MEAT_KG_MAX,
  MEAT_KG_MIN,
  MILK_INTERVAL_JITTER,
  MILK_QUALITY_JITTER,
  DAY_MS,
  DYING_DAYS,
  RENT_GRACE_DAYS,
  RENT_MONTHLY,
  RENT_YEARLY_RISE_PCT,
  rentInYear,
} from '../config';
import { NUM_LOCI } from '../genetics/genome';
import { drawnSize, meatKgFor, type Sex } from '../objects/Animal';
import { CORRAL_MAX_COWS } from '../objects/Corral';
import { MUTATION_RATE } from '../genetics/inheritance';
import { LETHAL_GENES } from '../genetics/coat';
import { fatText, HAY_START_PRICE } from '../products';
import { HERITABILITY } from '../genetics/traits';
import type { CoatColor } from '../genetics/traits';
import { isTextEntry, keepKeyInWindow } from './keys';
import { L, L as langL, plural } from '../lang';
import {
  baseText,
  allele,
  CHROM,
  genotypeRow,
  qualityChip,
  HelpPictures,
  solid,
  splice,
  strip,
  type AlleleId,
  type ChromColor,
} from './helpPictures';

/**
 * "How genetics works here": explains the genetic architecture of each trait
 * (without revealing which positions or bases are involved — those are random
 * in every game), one tab per trait or group of traits. Opened with the "?" button.
 */
export class HelpPanel {
  private readonly dom: Phaser.GameObjects.DOMElement;
  private readonly body: HTMLElement;
  private readonly tabs: HTMLButtonElement[];
  private tab: TabId = 'general';
  private readonly pictures: HelpPictures;
  private readonly pages = new Map<TabId, string>();

  constructor(scene: Phaser.Scene, _seed: number) {
    this.pictures = new HelpPictures(scene);
    const el = document.createElement('div');
    el.className = 'help';
    el.style.width = `${GAME_WIDTH}px`;
    el.style.height = `${GAME_HEIGHT}px`;
    el.innerHTML = `
      <div class="help__card">
        <div class="help__header">
          <span class="help__title">${L('How everything works', 'Как всё устроено')}</span>
          <button type="button" class="help__close" title="${L('Close (Esc)', 'Закрыть (Esc)')}">✕</button>
        </div>
        <div class="help__tabs" role="tablist">
          ${TABS.map((t) => `<button type="button" class="help__tab" role="tab" data-tab="${t.id}">${t.label}</button>`).join('')}
        </div>
        <div class="help__body" tabindex="0"></div>
      </div>`;
    this.body = el.querySelector('.help__body')!;
    this.tabs = [...el.querySelectorAll<HTMLButtonElement>('.help__tab')];
    for (const b of this.tabs) b.addEventListener('click', () => this.show(b.dataset.tab as TabId));
    el.querySelector('.help__close')!.addEventListener('click', () => this.close());
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el) this.close();
    });
    el.addEventListener('keydown', (e) => {
      if (keepKeyInWindow(e)) e.stopPropagation();
      if (e.key === 'Escape') this.close();
      // Left / right arrows switch tabs.
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const i = TABS.findIndex((t) => t.id === this.tab);
        this.show(TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length].id);
      }
    });
    el.addEventListener('keyup', (e) => {
      if (isTextEntry(e.target) || e.key === 'Enter') e.stopPropagation();
    });
    this.dom = scene.add
      .dom(GAME_WIDTH / 2, GAME_HEIGHT / 2, el)
      .setDepth(HUD_DEPTH + 55)
      .setVisible(false);
    this.show('general');
  }

  get isOpen(): boolean {
    return this.dom.visible;
  }

  open(): void {
    this.dom.setVisible(true);
    this.body.scrollTop = 0;
    setTimeout(() => this.body.focus({ preventScroll: true }), 0);
  }

  close(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.dom.setVisible(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private show(id: TabId): void {
    this.tab = id;
    for (const b of this.tabs) b.classList.toggle('is-active', b.dataset.tab === id);
    // Pages are built on first view (their pictures come from the game's textures), then kept.
    let html = this.pages.get(id);
    if (!html) {
      // punctuation right after an inline icon sits close to it (no gap before "," or ".")
      html = TABS.find((t) => t.id === id)!.html(this.pictures).replace(/(<img class="hp-icon hp-inline"[^>]*>)([,.;:)])/g, '$1<span class="hp-punct">$2</span>');
      this.pages.set(id, html);
    }
    this.body.innerHTML = html;
    this.body.scrollTop = 0;
  }
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** Russian: a number of months with its word ("3 месяца"). */
const months = (n: number) => `${n} ${plural(n, 'месяц', 'месяца', 'месяцев')}`;

// --- Pictures for the pages -------------------------------------------------------

/** Example chromosomes for the diagrams (made-up bases, NUM_LOCI long). */
const seq = (pattern: string) => pattern.repeat(Math.ceil(NUM_LOCI / pattern.length)).slice(0, NUM_LOCI);
const MOTHER_1 = { bases: seq('ACGTTGCAAGTCGAT'), colors: solid(CHROM.mother1, NUM_LOCI) };
const MOTHER_2 = { bases: seq('GCATTACGAGTTGCA'), colors: solid(CHROM.mother2, NUM_LOCI) };
const FATHER_1 = { bases: seq('TCGACGTAGGCATTC'), colors: solid(CHROM.father1, NUM_LOCI) };
const FATHER_2 = { bases: seq('ATGCCGATTGCAACG'), colors: solid(CHROM.father2, NUM_LOCI) };

/** One animal's genome: two chromosomes, one from each parent, a base per position on each. */
export function genomeFigure(animal?: string): string {
  const chroms = `<div class="hp-chrom"><span class="hp-lab">${L('from its mother', 'от матери')}</span>${strip(MOTHER_1.bases, MOTHER_1.colors, { numbers: true })}</div>
    <div class="hp-chrom"><span class="hp-lab">${L('from its father', 'от отца')}</span>${strip(FATHER_1.bases, FATHER_1.colors)}</div>`;
  // `animal`: a picture of the animal these chromosomes belong to, on the left (the tutorial's card)
  return animal ? `<div class="hp-box hp-genome"><div class="hp-genome__animal">${animal}</div><div>${chroms}</div></div>` : `<div class="hp-box">${chroms}</div>`;
}

/** Recombination, choosing a chromosome, and a new mutation — one parent per column. */
export function crossingFigure(p: HelpPictures): string {
  const cutM = Math.min(6, NUM_LOCI - 1);
  const cutF = Math.min(10, NUM_LOCI - 1);
  const recM = [splice(MOTHER_1, MOTHER_2, cutM), splice(MOTHER_2, MOTHER_1, cutM)];
  const recF = [splice(FATHER_1, FATHER_2, cutF), splice(FATHER_2, FATHER_1, cutF)];
  const fromMother = recM[0];
  const fromFather = recF[1];
  // A new mutation in the calf: a base that none of the four parental chromosomes has at that position
  // (near position 12, at the first position where some base is missing from all four).
  const parentsHave = (i: number) => new Set([MOTHER_1, MOTHER_2, FATHER_1, FATHER_2].map((c) => c.bases[i]));
  const near = Array.from({ length: NUM_LOCI }, (_, i) => i).sort((a, b) => Math.abs(a - 11) - Math.abs(b - 11));
  const mut = near.find((i) => parentsHave(i).size < 4) ?? Math.min(11, NUM_LOCI - 1);
  const was = fromMother.bases[mut];
  const now = 'ACGT'.split('').find((b) => !parentsHave(mut).has(b)) ?? (was === 'A' ? 'C' : 'A');
  const calfMother = { bases: fromMother.bases.slice(0, mut) + now + fromMother.bases.slice(mut + 1), colors: fromMother.colors };
  const s = (c: { bases: string; colors: readonly (typeof CHROM)[keyof typeof CHROM][] }, o = {}) => strip(c.bases, c.colors, o);
  const step = (n: number, text: string) => `<div class="hp-step"><span class="hp-stepnum">${n}</span><span>${text}</span></div>`;
  return `<div class="hp-box hp-cross">
    ${step(1, L('Each parent has two chromosomes (two copies of every position).', 'У каждого родителя две хромосомы (по две копии каждой позиции).'))}
    <div class="hp-cols">
      <div><div class="hp-who">${p.cow('brown', { scale: 0.6 })} ${L('Mother', 'Мать')}</div>${s(MOTHER_1, { numbers: true })}${s(MOTHER_2)}</div>
      <div><div class="hp-who">${p.cow('black-white', { sex: 'male', scale: 0.6 })} ${L('Father', 'Отец')}</div>${s(FATHER_1, { numbers: true })}${s(FATHER_2)}</div>
    </div>
    ${step(2, L('Recombination: in each parent the two chromosomes are cut at one random point (dashed) and swap ends. The point is different every time.', 'Рекомбинация: у каждого родителя обе хромосомы разрезаются в одном случайном месте (пунктир) и обмениваются концами. Это место каждый раз выбирается случайным образом.'))}
    <div class="hp-cols">
      <div>${s(recM[0], { cutAfter: cutM })}${s(recM[1], { cutAfter: cutM })}</div>
      <div>${s(recF[0], { cutAfter: cutF })}${s(recF[1], { cutAfter: cutF })}</div>
    </div>
    ${step(3, L('One of the two chromosomes, chosen at random, goes to the calf; the other is lost.', 'Одна из двух хромосом, выбранная случайно, достаётся телёнку; другая теряется.'))}
    <div class="hp-cols">
      <div><span class="hp-picked">${s(recM[0])}<span class="hp-tick" title="${L('Goes to the calf', 'Достаётся телёнку')}">✓</span></span>${s(recM[1], { faded: true })}</div>
      <div>${s(recF[0], { faded: true })}<span class="hp-picked">${s(recF[1])}<span class="hp-tick" title="${L('Goes to the calf', 'Достаётся телёнку')}">✓</span></span></div>
    </div>
    ${step(4, L(`Then each position can mutate (${pct(MUTATION_RATE)} chance): here position ${mut + 1} changed from ${baseText(was)} to ${baseText(now)} — a base neither parent had.`, `Затем каждая позиция может мутировать (вероятность ${pct(MUTATION_RATE)}): здесь позиция ${mut + 1} сменилась с ${baseText(was)} на ${baseText(now)} — такого нуклеотида не было ни у одного из родителей.`))}
    <div class="hp-calf">
      <div class="hp-who">${p.cow('brown-white', { scale: 0.5 })} ${L('Calf', 'Телёнок')}</div>
      <div>${s(calfMother, { numbers: true, mutated: mut })}${s(fromFather)}</div>
    </div>
    <p class="hp-cap">${L(`Alleles in neighbouring positions almost always stay together after recombination
    (<i>linkage</i>): they are split only when the cut falls exactly between them, 1 time in ${NUM_LOCI - 1}. Positions far
    apart are split much more often, so traits whose positions are close tend to stay combined over generations.`, `Аллели в соседних позициях почти всегда остаются вместе при рекомбинации
    (<i>сцепление</i>): их разделяет только разрез точно между ними, 1 раз из ${NUM_LOCI - 1}. Далёкие друг от друга позиции
    разделяются гораздо чаще, поэтому признаки с близкими позициями обычно наследуются вместе поколение за поколением.`)}</p>
  </div>`;
}

/** A 2×2 Punnett square: one allele from each parent, the four equally likely calves. */
export function punnett(mother: readonly [AlleleId, AlleleId], father: readonly [AlleleId, AlleleId], calf: (a: AlleleId, b: AlleleId) => string, caption: string): string {
  const cell = (a: AlleleId, b: AlleleId) => `<td><div class="hp-cellalleles">${allele(a)}${allele(b)}</div>${calf(a, b)}</td>`;
  return `<div class="hp-box hp-punnett-box">
    <table class="hp-punnett">
      <tr><th colspan="2"></th><th colspan="2">${L('from the father', 'от отца')}</th></tr>
      <tr><th class="hp-side" rowspan="3"><span>${L('from the mother', 'от матери')}</span></th><th></th>${father.map((f) => `<th>${allele(f)}</th>`).join('')}</tr>
      ${mother.map((m) => `<tr><th class="hp-rowallele">${allele(m)}</th>${father.map((f) => cell(m, f)).join('')}</tr>`).join('')}
    </table>
    <p class="hp-cap">${caption}</p>
  </div>`;
}

export function coatGallery(p: HelpPictures): string {
  const coats: CoatColor[] = ['white', 'black', 'brown', 'red', 'white-black', 'black-white', 'brown-white', 'red-white']; // each patched coat under its plain one
  const names: Record<CoatColor, string> = {
    white: L('white', 'белая'),
    black: L('black', 'чёрная'),
    brown: L('brown', 'бурая'),
    red: L('red', 'рыжая'),
    'black-white': L('black, white patches', 'чёрная, белые пятна'),
    'brown-white': L('brown, white patches', 'бурая, белые пятна'),
    'red-white': L('red, white patches', 'рыжая, белые пятна'),
    'white-black': L('white, black patches', 'белая, чёрные пятна'),
  };
  return `<div class="hp-box hp-gallery">${coats.map((c) => p.figure(p.cow(c), names[c])).join('')}</div>`;
}

/** One coat gene's genotypes and the coats they give (the Coat color tab, a picture under each gene). */
export function coatGenePicture(p: HelpPictures, gene: 'pigment' | 'spotting' | 'white'): string {
  const c = (coat: CoatColor) => p.cow(coat, { scale: 0.6 });
  if (gene === 'pigment')
    return `<div class="hp-box"><div class="hp-genohead">${L('Pigment gene', 'Ген пигмента')}</div>
      ${genotypeRow('black', 'black', c('black'))}
      ${genotypeRow('black', 'brown', c('black'), L('brown hidden', 'бурый скрыт'))}
      ${genotypeRow('black', 'red', c('black'), L('red hidden', 'рыжий скрыт'))}
      ${genotypeRow('brown', 'brown', c('brown'))}
      ${genotypeRow('brown', 'red', c('brown'), L('red hidden', 'рыжий скрыт'))}
      ${genotypeRow('red', 'red', c('red'))}</div>`;
  if (gene === 'spotting')
    return `<div class="hp-box"><div class="hp-genohead">${L('Spotting gene', 'Ген пятнистости')}</div>
      ${genotypeRow('solid', 'solid', c('brown'))}
      ${genotypeRow('solid', 'patches', c('brown'), L('patches hidden', 'пятна скрыты'))}
      ${genotypeRow('patches', 'patches', c('brown-white'))}</div>`;
  const both = (w: [AlleleId, AlleleId], s: [AlleleId, AlleleId], result: string, note: string) =>
    `<div class="hp-geno"><span class="hp-genelab">${L('white', 'белый')}</span><span class="hp-pair is-white">${allele(w[0])}${allele(w[1])}</span>` +
    `<span class="hp-genelab">${L('spotting', 'пятнистость')}</span><span class="hp-pair is-spotting">${allele(s[0])}${allele(s[1])}</span>` +
    `<span class="hp-arrow">→</span>${result}<span class="hp-note">${note}</span></div>`;
  return `<div class="hp-box"><div class="hp-genohead">${L('White gene (with the spotting gene)', 'Ген белой масти (вместе с геном пятнистости)')}</div>
    ${both(['white', 'notWhite'], ['solid', 'solid'], c('white'), L('white; the pigment is hidden', 'белая; пигмент скрыт'))}
    ${both(['white', 'notWhite'], ['patches', 'patches'], c('white-black'), L('white with black patches', 'белая с чёрными пятнами'))}
    ${both(['notWhite', 'notWhite'], ['solid', 'solid'], c('black'), L('no white: the pigment shows', 'без белого: пигмент виден'))}</div>`;
}

export function coatGenotypes(p: HelpPictures): string {
  const c = (coat: CoatColor) => p.cow(coat, { scale: 0.6 });
  // A row with two genes: white-gene alleles, then spotting alleles.
  const both = (w: [AlleleId, AlleleId], s: [AlleleId, AlleleId], result: string, note: string) =>
    `<div class="hp-geno"><span class="hp-genelab">${L('white', 'белый')}</span><span class="hp-pair is-white">${allele(w[0])}${allele(w[1])}</span>` +
    `<span class="hp-genelab">${L('spotting', 'пятнистость')}</span><span class="hp-pair is-spotting">${allele(s[0])}${allele(s[1])}</span>` +
    `<span class="hp-arrow">→</span>${result}<span class="hp-note">${note}</span></div>`;
  return `<div class="hp-box">
    <div class="hp-genos">
      <div class="hp-genocol">
        <div class="hp-genohead">${L('Pigment gene', 'Ген пигмента')}</div>
        ${genotypeRow('black', 'black', c('black'))}
        ${genotypeRow('black', 'brown', c('black'), L('brown hidden', 'бурый скрыт'))}
        ${genotypeRow('black', 'red', c('black'), L('red hidden', 'рыжий скрыт'))}
        ${genotypeRow('brown', 'brown', c('brown'))}
        ${genotypeRow('brown', 'red', c('brown'), L('red hidden', 'рыжий скрыт'))}
        ${genotypeRow('red', 'red', c('red'))}
      </div>
      <div class="hp-genocol">
        <div class="hp-genohead">${L('Spotting gene', 'Ген пятнистости')}</div>
        ${genotypeRow('solid', 'solid', c('brown'))}
        ${genotypeRow('solid', 'patches', c('brown'), L('patches hidden', 'пятна скрыты'))}
        ${genotypeRow('patches', 'patches', c('brown-white'))}
      </div>
    </div>
    <div class="hp-genohead">${L('White gene (with the spotting gene)', 'Ген белой масти (вместе с геном пятнистости)')}</div>
    ${both(['white', 'notWhite'], ['solid', 'solid'], c('white'), L('white; the pigment is hidden', 'белая; пигмент скрыт'))}
    ${both(['white', 'notWhite'], ['patches', 'patches'], c('white-black'), L('white with black patches', 'белая с чёрными пятнами'))}
    ${both(['notWhite', 'notWhite'], ['solid', 'solid'], c('black'), L('no white: the pigment shows', 'без белого: пигмент виден'))}
  </div>`;
}


export function blackCarriersSquare(p: HelpPictures): string {
  return punnett(
    ['black', 'red'],
    ['black', 'red'],
    (a, b) => p.cow(a === 'black' || b === 'black' ? 'black' : 'red', { scale: 0.6 }),
    L('Two black parents that both carry a hidden red allele: each calf has a 1 in 4 chance of being <b>red</b> — about <b>3 black : 1 red</b>.', 'Двое чёрных родителей, и оба несут скрытый рыжий аллель: каждый телёнок с шансом 1 из 4 будет <b>рыжим</b> — примерно <b>3 чёрных : 1 рыжий</b>.'),
  );
}

export function lethalSquare(p: HelpPictures): string {
  return punnett(
    ['normal', 'lethal'],
    ['normal', 'lethal'],
    (a, b) => {
      const n = [a, b].filter((x) => x === 'lethal').length;
      if (n === 2) return `${p.cow('brown', { scale: 0.6, cls: 'is-dead' })}<div class="hp-tag is-dead">${L('stillborn', 'выкидыш')}</div>`;
      return `${p.cow('brown', { scale: 0.6 })}<div class="hp-tag">${n ? L('carrier', 'носитель') : L('free', 'свободен')}</div>`;
    },
    L('Two healthy <b>carriers</b> of the same lethal allele: 1 calf in 4 is stillborn, 2 in 4 are carriers like their parents, 1 in 4 is free of it. Carriers look exactly like everyone else.', 'Два здоровых <b>носителя</b> одного и того же летального аллеля: 1 телёнок из 4 — выкидыш, 2 из 4 — носители, как родители, 1 из 4 свободен от аллеля. Носители выглядят точно так же, как все остальные.'),
  );
}

/**
 * Finding a lethal position, by example: the DNA of the two parents of a stillborn calf. At position 9 each parent
 * carries T on one chromosome only (both heterozygous): a suspect. At position 13 both carry C too, but the father
 * has it twice and is alive, so it is harmless.
 */
export function lethalExample(p: HelpPictures): string {
  const M1 = 'ACGGTCATTGACGTA';
  const M2 = 'ACAGTCATCGACCTA';
  const F1 = 'CCTGACGTTAAGCTG';
  const F2 = 'CATGATGAGACGCTG';
  const n = M1.length;
  const row = (pic: string, label: string, a: string, ca: ChromColor, b: string, cb: ChromColor, numbers = false) =>
    `<div class="hp-lethal-ex__row"><div class="hp-lethal-ex__who">${pic}<div class="hp-tag">${label}</div></div><div>
      <div class="hp-chrom">${strip(a, solid(ca, n), { numbers, framed: [8] })}</div>
      <div class="hp-chrom">${strip(b, solid(cb, n), { framed: [8] })}</div></div></div>`;
  return `<div class="hp-box hp-lethal-ex">
    ${row(p.cow('brown', { scale: 0.5, title: L('Mother: healthy', 'Мать: здорова') }), L('mother', 'мать'), M1, CHROM.mother1, M2, CHROM.mother2, true)}
    ${row(p.cow('black-white', { sex: 'male', scale: 0.5, title: L('Father: healthy', 'Отец: здоров') }), L('father', 'отец'), F1, CHROM.father1, F2, CHROM.father2)}
    <div class="hp-lethal-ex__row"><div class="hp-lethal-ex__who">${p.cow('brown', { scale: 0.45, cls: 'is-dead' })}<div class="hp-tag is-dead">${L('stillborn', 'выкидыш')}</div></div>
      <div class="hp-cap">${L(`Their calf was stillborn. At position 9 each parent carries ${baseText('T')} on one chromosome only,
      so the calf could have got two: ${baseText('T')} at 9 is a suspect. At position 13 both parents carry ${baseText('C')} too, but the father
      has it twice and is alive, so ${baseText('C')} there is harmless.`, `У этой пары случился выкидыш. Какой ген мог быть ответственен за это? В позиции 9 у каждого родителя ${baseText('T')} только на одной
      хромосоме, так что телёнок мог получить два ${baseText('T')}, поэтому ${baseText('T')} в позиции 9 под подозрением. Например, в позициях 2, 6 и 13 оба
      родителя тоже несут ${baseText('C')}, но у одного из них ${baseText('C')} на обеих хромосомах, и этот родитель жив, значит, ${baseText('C')} там безвреден.`)}</div></div>
  </div>`;
}

/** Animals of different sizes, side by side on one ground line, with the meat each gives. */
export function sizeRow(p: HelpPictures): string {
  const sizes: [number, Sex, string][] = [
    [0.8, 'female', L('small starter', 'лёгкая из стартовых')],
    [1, 'female', L('average', 'средняя')],
    [1.15, 'female', L('big starter', 'тяжёлая из стартовых')],
    [1.4, 'female', L('best genes', 'лучшие гены')],
    [1.5, 'male', L('biggest bull', 'самый тяжёлый бык')],
  ];
  return `<div class="hp-box hp-row hp-ground">${sizes
    .map(([s, sex, label]) =>
      p.figure(
        p.cow('brown', { sex, scale: drawnSize(s), title: `×${s}` }),
        `<b>×${L(String(s), String(s).replace('.', ','))}</b> ${label}<br>~${meatKgFor(s, sex)} ${L('kg meat', 'кг мяса')}`,
      ),
    )
    .join('')}</div>`;
}


/** Cartons a cow gives in 2 minutes at normal speed, from slow to the best genes. */
/** A time in game days ("18 days", "2.4 days"), from ms of game time. */
function gameDays(ms: number): string {
  const d = ms / DAY_MS;
  const n = d >= 10 ? Math.round(d) : Number(d.toFixed(1));
  const text = d >= 10 ? String(n) : d.toFixed(1);
  // Russian: a fraction takes 'дня' (2.4 дня), a whole number its plural form
  return `${L(text, text.replace('.', ','))} ${L('days', Number.isInteger(n) ? plural(n, 'день', 'дня', 'дней') : 'дня')}`;
}

export function milkRateRows(p: HelpPictures): string {
  const rows: [string, number][] = [
    [L(`slow starter (every ${gameDays(120_000)})`, `медленная из стартовых (раз в ${gameDays(120_000)})`), 1],
    [L(`average starter (every ${gameDays(60_000)})`, `средняя из стартовых (раз в ${gameDays(60_000)})`), 2],
    [L(`fast starter (every ${gameDays(25_000)})`, `быстрая из стартовых (раз в ${gameDays(25_000)})`), 5],
    [L(`best genes (every ${gameDays(8_000)})`, `лучшие гены (раз в ${gameDays(8_000)})`), 15],
  ];
  return `<div class="hp-box"><div class="hp-genohead">${L(`Cartons in ${gameDays(120_000)}`, `Упаковок за ${gameDays(120_000)}`)}</div>${rows
    .map(([label, n]) => `<div class="hp-raterow"><span class="hp-ratelab">${label}</span><span class="hp-cartons">${p.icon('milk', 14).repeat(n)}</span></div>`)
    .join('')}</div>`;
}

export function fatRow(): string {
  const bands: [number, string][] = [
    [80, '4.5–5%'],
    [60, '3.5–4.4%'],
    [40, '2.5–3.4%'],
    [20, '1.5–2.4%'],
    [0, '1–1.4%'],
  ];
  return `<div class="hp-box hp-row">${bands.map(([q, r]) => `<div class="hp-fatcell">${qualityChip(q, L(r, r.replace(/\./g, ',')))}</div>`).join('')}
    <p class="hp-cap">${L(`Milk with 3% fat sells at the base price, 1% for about half of it, 5% for about one and a half times as much.`, `Молоко жирностью 3% продаётся по базовой цене, 1% — примерно за половину, 5% — примерно в полтора раза дороже.`)}</p></div>`;
}

/** 0, 1 or 2 copies of a good base: equal steps (no dominance). */
export function copiesBars(english = false, alleles = false): string {
  // the tutorial (English only) asks for English whatever the game's language
  const L = <T,>(en: T, ru: T): T => (english ? en : langL(en, ru));
  const rows: [string, number][] = [
    [L('0 copies', '0 копий'), 30],
    [L('1 copy', '1 копия'), 40],
    [L('2 copies', '2 копии'), 50],
  ];
  return `<div class="hp-box"><div class="hp-genohead">${(alleles ? L('Copies of a good allele → milk fat (example)', 'Копии хорошего аллеля → жирность молока (пример)') : L('Copies of a good base → milk fat (example)', 'Копии хорошего нуклеотида → жирность молока (пример)'))}</div>${rows
    .map(([label, v]) => `<div class="hp-barrow"><span class="hp-barlab">${label}</span><span class="hp-bar" style="width:${v * 4}px"></span><b>${fatText(v)}</b></div>`)
    .join('')}<p class="hp-cap">${L('Each copy adds the same amount: one copy is exactly half-way.', 'При росте числа копий жирность молока растёт равномерно: у животного с двумя копиями хорошего аллеля жирность молока на 0,5% больше, чем у животного с одной копией, а у животного с одной копией — на 0,5% больше, чем у животного без этого аллеля.')}</p></div>`;
}

/** Same genes, different luck. */
export function luckBars(names?: readonly [string, string], english = false): string {
  const L = <T,>(en: T, ru: T): T => (english ? en : langL(en, ru));
  const rows: [string, number, number][] = [
    [names?.[0] ?? L('Daisy', 'Ромашка'), 40, 8],
    [names?.[1] ?? L('Rosa (same genes)', 'Роза (те же гены)'), 40, -6],
  ];
  // Good luck adds a gold piece after the genes; bad luck takes its (hatched) piece off the end of the genes.
  const bars = (g: number, l: number) =>
    l >= 0
      ? `<span class="hp-bar" style="width:${g * 4}px"></span><span class="hp-bar is-luck" style="width:${l * 4}px"></span>`
      : `<span class="hp-bar" style="width:${(g + l) * 4}px"></span><span class="hp-bar is-badluck" style="width:${-l * 4}px"></span>`;
  return `<div class="hp-box"><div class="hp-genohead">${L('Genes + randomness = what you see (example)', 'Гены + случайность = значение признака (пример)')}</div>${rows
    .map(
      ([name, g, l]) =>
        `<div class="hp-barrow"><span class="hp-barlab">${name}</span><span class="hp-bars" style="width:${(g + 10) * 4}px">${bars(g, l)}</span>` +
        `<span>${g} ${l >= 0 ? '+' : '−'} ${Math.abs(l)} ${L('randomness', 'случайность')} = <b>${g + l}</b></span></div>`,
    )
    .join('')}</div>`;
}


/** Where starting animals sit on the 0–100 scale, and what the best genes reach. */
export function rangeCurve(): string {
  if (currentDesign() === 'clay') return clayRangeCurve();
  const W = 600;
  const H = 90;
  const x = (q: number) => 10 + (q / 100) * (W - 20);
  const pts: string[] = [];
  for (let q = 0; q <= 70; q += 1) pts.push(`${x(q).toFixed(1)},${(H - 22 - 58 * Math.exp(-(((q - 30) / 8) ** 2) / 2)).toFixed(1)}`);
  const ticks = [0, 20, 40, 60, 80, 100].map((q) => `<line x1="${x(q)}" y1="${H - 22}" x2="${x(q)}" y2="${H - 17}" stroke="#807e73"/><text x="${x(q)}" y="${H - 6}" class="hp-num">${q}</text>`).join('');
  return `<div class="hp-box"><svg class="hp-curve" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <polygon points="${x(0)},${H - 22} ${pts.join(' ')} ${x(70)},${H - 22}" fill="#c6d3e0" stroke="#46668c" stroke-width="1.5"/>
    <line x1="${x(0)}" y1="${H - 22}" x2="${x(100)}" y2="${H - 22}" stroke="#807e73"/>${ticks}
    <text x="${x(30)}" y="${H - 30}" class="hp-curvelab">${L('starting animals', 'стартовые животные')}</text>
    <line x1="${x(95)}" y1="12" x2="${x(95)}" y2="${H - 22}" stroke="#5ea238" stroke-width="3"/>
    <text x="${x(95) - 6}" y="22" class="hp-curvelab" style="text-anchor: end">${L('best possible genes ≈ 95 (5% fat)', 'лучшие возможные гены ≈ 95 (жирность 5%)')}</text>
  </svg><p class="hp-cap">${L('Meat quality, out of 100: the starting herd covers about 10–50; collecting the good bases moves you to the right. Milk fat follows the same curve: 10–50 is about 1–3% fat, and 95 is 5%.', 'Качество мяса по шкале до 100: стартовое стадо занимает примерно 10–50; собирая хорошие нуклеотиды, вы сдвигаетесь вправо. Жирность молока идёт по той же кривой: 10–50 — это примерно 1–3%, а 95 — 5%.')}</p></div>`;
}

/**
 * The same picture modelled in clay: the starting herd a mound of blue clay (lit from above, a soft shadow under it),
 * the scale a rolled brown clay rod with clay-bead ticks, and the best genes a green clay peg with a bead on top.
 */
function clayRangeCurve(): string {
  const W = 600;
  const H = 118;
  const base = H - 30;
  const x = (q: number) => 16 + (q / 100) * (W - 32);
  const pts: string[] = [];
  for (let q = 2; q <= 58; q += 1) pts.push(`${x(q).toFixed(1)},${(base - 66 * Math.exp(-(((q - 30) / 8) ** 2) / 2)).toFixed(1)}`);
  const ticks = [0, 20, 40, 60, 80, 100]
    .map((q) => `<circle cx="${x(q)}" cy="${base + 1}" r="4.2" fill="url(#hpc-bead)" stroke="#5b3a28" stroke-width="1"/><text x="${x(q)}" y="${H - 6}" class="hp-num">${q}</text>`)
    .join('');
  return `<div class="hp-box"><svg class="hp-curve" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="hpc-mound" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fa9c6"/><stop offset="0.55" stop-color="#5e7fa6"/><stop offset="1" stop-color="#3f5f86"/></linearGradient>
      <linearGradient id="hpc-rod" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98466"/><stop offset="0.45" stop-color="#8a5a44"/><stop offset="1" stop-color="#5e3a2c"/></linearGradient>
      <linearGradient id="hpc-peg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9ccf74"/><stop offset="0.5" stop-color="#6aa244"/><stop offset="1" stop-color="#477a2c"/></linearGradient>
      <radialGradient id="hpc-bead" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#f6ead6"/><stop offset="1" stop-color="#c9b393"/></radialGradient>
      <radialGradient id="hpc-knob" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#b8e08e"/><stop offset="1" stop-color="#4f8a32"/></radialGradient>
      <filter id="hpc-shadow" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="1.5" dy="2.5" stdDeviation="1.6" flood-color="#3c2216" flood-opacity="0.35"/></filter>
    </defs>
    <g filter="url(#hpc-shadow)">
      <path d="M ${x(2)},${base} L ${pts.join(' L ')} L ${x(58)},${base} Z" fill="url(#hpc-mound)" stroke="#2f4a6a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M ${pts.slice(6, -6).join(' L ')}" fill="none" stroke="#dce7f2" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round" transform="translate(-1.5,4)"/>
      <rect x="${x(0) - 6}" y="${base - 4}" width="${x(100) - x(0) + 12}" height="9" rx="4.5" fill="url(#hpc-rod)" stroke="#4a2c20" stroke-width="1"/>
      ${ticks}
      <rect x="${x(95) - 3.5}" y="18" width="7" height="${base - 18}" rx="3.5" fill="url(#hpc-peg)" stroke="#3a6424" stroke-width="1"/>
      <circle cx="${x(95)}" cy="17" r="6.5" fill="url(#hpc-knob)" stroke="#3a6424" stroke-width="1"/>
    </g>
    <text x="${x(30)}" y="${base - 72}" class="hp-curvelab">${L('starting animals', 'стартовые животные')}</text>
    <text x="${x(95) - 12}" y="21" class="hp-curvelab" style="text-anchor: end">${L('best possible genes ≈ 95 (5% fat)', 'лучшие возможные гены ≈ 95 (жирность 5%)')}</text>
  </svg><p class="hp-cap">${L('Meat quality, out of 100: the starting herd covers about 10–50; collecting the good bases moves you to the right. Milk fat follows the same curve: 10–50 is about 1–3% fat, and 95 is 5%.', 'Качество мяса по шкале до 100: стартовое стадо занимает примерно 10–50; собирая хорошие нуклеотиды, вы сдвигаетесь вправо. Жирность молока идёт по той же кривой: 10–50 — это примерно 1–3%, а 95 — 5%.')}</p></div>`;
}

/** A small game picture inside a line of help text (it grows a little on hover and shows its name). */
function inlineIcon(p: HelpPictures, key: string, w = 18, title = ''): string {
  return p.icon(key, w).replace('class="hp-icon"', `class="hp-icon hp-inline"${title ? ` title="${title}"` : ''}`);
}
/** A tiny cow (or bull) of a coat inside a line of help text. */
function inlineCow(p: HelpPictures, coat: CoatColor, scale = 0.3, sex: 'female' | 'male' = 'female'): string {
  return p.cow(coat, { scale, sex }).replace('class="hp-cow ', 'class="hp-cow hp-inline ');
}

/**
 * How many of the positions each trait gets on every farm (see GeneticArchitecture.random): the three coat genes and
 * the lethal genes one position each; every additive trait at least one; the rest (5 of 15) are each a 30% chance of
 * doing nothing, otherwise one more position for a random additive trait. (Help: Genetics tab; the tutorial.)
 */
export function geneCountTable(p: HelpPictures, english = false, genes = false): string {
  // the tutorial is English only: it asks for the English table whatever the game's language
  const L = <T,>(en: T, ru: T): T => (english ? en : langL(en, ru));
  const cow = (coat: CoatColor) => p.cow(coat, { scale: 0.34, cls: 'tut-gc__cow' });
  const icon = (key: string) => p.icon(key, 22);
  const rest = NUM_LOCI - 3 - LETHAL_GENES - 4;
  const mendelian = L('Mendelian', 'менделевский');
  const adds = L('additive', 'количественный');
  const rows: [string, string, string, string][] = [
    [cow('brown'), L('Coat color (black, brown, red)', 'Масть (чёрная, бурая, рыжая)'), '1', mendelian],
    [cow('black-white'), L('Patches', 'Пятнистость'), '1', mendelian],
    [cow('white'), L('All-white coat', 'Полностью белая масть'), '1', mendelian],
    [icon('cat-lethal'), L('Calf survival', 'Выживаемость телят'), String(LETHAL_GENES), mendelian],
    [icon('cat-milkrate'), L('Milk rate', 'Удойность'), L('1–3, rarely more', '1–3, изредка больше'), adds],
    [icon('cat-fat'), L('Milk quality (fat content)', 'Качество молока (жирность)'), L('1–3, rarely more', '1–3, изредка больше'), adds],
    [icon('cat-size'), L('Body size', 'Вес тела'), L('1–3, rarely more', '1–3, изредка больше'), adds],
    [icon('cat-meat'), L('Meat quality (marbling)', 'Качество мяса (мраморность)'), L('1–3, rarely more', '1–3, изредка больше'), adds],
    ['<span class="tut-gc__none">—</span>', L('Nothing', 'Ничего'), `0–${rest}`, '—'],
  ];
  return `<div class="hp-box tut-gc"><table>
      <thead><tr><th></th><th>${L('Trait', 'Признак')}</th><th>${genes ? L('Number of genes', 'Число генов') : L('Number of positions', 'Число позиций')}</th><th>${L('Type', 'Тип')}</th></tr></thead>
      <tbody>${rows.map(([pic, what, n, how]) => `<tr><td class="tut-gc__pic">${pic}</td><td>${what}</td><td class="tut-gc__n">${n}</td><td class="tut-gc__how">${how}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td></td><td>${L('In total', 'Всего')}</td><td class="tut-gc__n">${NUM_LOCI}</td><td></td></tr></tfoot>
    </table></div>`;
}

const GENERAL_HTML = (p: HelpPictures): string => {
  const ic = (key: string, w = 18, title = '') => inlineIcon(p, key, w, title);
  return L(`
<section>
  <p>The main focus of the game is guessing what different genes do — which traits they are responsible for. To do it
  well you need to learn how genetics works on this farm.</p>
  <h3>The genome</h3>
  <p>Every animal has one pair of chromosomes (one from mother, one from father) with ${NUM_LOCI} positions (genes). At every
  position each chromosome carries one base (${baseText('A')}, ${baseText('C')}, ${baseText('G')} or ${baseText('T')}), so an animal has two bases per position. The bases at a
  position are versions of that gene (alleles).</p>
  ${genomeFigure()}
</section>

<section>
  <h3>Inheritance</h3>
  <p>When a calf is made, each parent's two chromosomes swap pieces at one random point (<i>recombination</i>), and the calf
  gets one of the recombined chromosomes from each parent. Then each position can mutate to a different base (${pct(MUTATION_RATE)} probability per
  position).</p>
  ${crossingFigure(p)}
</section>

<section>
  <h3>Gene functions</h3>
  <p>Each position (gene) either does nothing or affects 1 trait. There are two kinds of traits:</p>
  <ul>
    <li><i>Mendelian</i>: coat color (3 genes) and calf survival (${LETHAL_GENES} lethal genes). These traits are controlled by a few
      genes, each with a big, clear effect, and genotype exactly determines the trait. Based on these traits, animals can be
      categorized into distinct groups.</li>
    <li><i>Additive</i>: milk rate ${ic('cat-milkrate', 18)}, milk fat ${ic('cat-fat', 18)}, body size ${ic('cat-size', 18)}, and meat quality ${ic('cat-meat', 18)}.
      These traits are controlled by several positions with small effects that add up, plus some random effect. Based on
      these traits, it is impossible to divide animals into distinct groups; instead, they form a continuous range.</li>
  </ul>
  <p>The function of every gene (position), as well as its alleles, varies from game to game. Here is the number of
  positions that each trait can have:</p>
  ${geneCountTable(p)}
</section>

<section>
  <h3>How to guess the function of each locus?</h3>
  <ul>
    <li><b>Breed and watch.</b> See which genes are inherited by children that have their parents' traits. You can check the
      breeding history in the notebook ${ic('notebook', 16, 'Notebook')}.</li>
    <li><b>Collect data.</b> A milk collector ${ic('worker', 12, 'milk collector')} with record keeping can help you with that.</li>
    <li><b>Sequence.</b> Drag an animal onto the DNA lab and sequence some or all positions. Try to identify positions that have
      the same allele in animals that share a trait.</li>
    <li><b>Examine associations</b> (data analyst ${ic('worker-analyst', 12, 'data analyst')} is required). The ${ic('worker-analyst', 12, 'data analyst')}
      Associations tab displays how many copies (0, 1, 2) of each base are present in animals with a specific trait value; it
      also shows a regression line and a correlation coefficient. Look for steeper lines — they imply associations between a
      genotype and a trait! When the correlation is positive, a higher number of copies of a base in an animal corresponds to
      a higher trait value, and vice versa for negative correlations.</li>
    <li><b>Publish papers.</b> You can check your guesses about genes and their alleles by publishing a paper (Gene guesses tab
      in ${ic('notebook', 16, 'Notebook')}): pick a position, and the reviewers tell you whether your guess about it is right or wrong.</li>
  </ul>
</section>`, `
<section>
  <p>Главное в игре — разгадать, что делают разные гены, то есть за какие признаки они отвечают. Чтобы это
  получилось, нужно разобраться, как устроена генетика на нашей ферме.</p>
  <h3>Геном</h3>
  <p>У каждого животного одна пара хромосом (одна от матери, одна от отца), на каждой ${NUM_LOCI} позиций (генов). В каждой
  позиции на каждой хромосоме стоит один нуклеотид (${baseText('A')}, ${baseText('C')}, ${baseText('G')} или ${baseText('T')}), так что у животного по два нуклеотида на позицию. Нуклеотиды
  в позиции — это варианты гена (аллели).</p>
  ${genomeFigure()}
</section>

<section>
  <h3>Наследование</h3>
  <p>Когда появляется телёнок, две хромосомы каждого родителя обмениваются кусками в одном случайном месте (<i>рекомбинация</i>), и
  телёнок получает по одной рекомбинантной хромосоме от каждого родителя. Затем в каждой позиции может произойти случайная
  мутация в другой нуклеотид (вероятность ${pct(MUTATION_RATE)} на позицию).</p>
  ${crossingFigure(p)}
</section>

<section>
  <h3>Функции генов</h3>
  <p>Каждая позиция (ген) либо ничего не делает, либо влияет на 1 признак. Признаки бывают двух типов:</p>
  <ul>
    <li><i>Менделевские</i>: масть (3 гена) и выживаемость телят (${LETHAL_GENES} ${plural(LETHAL_GENES, 'летальный ген', 'летальных гена', 'летальных генов')}).
      За один такой признак отвечает один или немного генов, причём у каждого гена ярко выраженный, всегда одинаковый эффект.
      По этим признакам животных можно разделить на чёткие группы.</li>
    <li><i>Количественные</i>: удойность ${ic('cat-milkrate', 18)}, жирность молока ${ic('cat-fat', 18)}, вес тела ${ic('cat-size', 18)} и качество мяса ${ic('cat-meat', 18)}.
      Эти признаки определяются несколькими позициями с небольшими эффектами, которые складываются, плюс немного случайности.
      По таким признакам животных невозможно разделить на чёткие группы: они образуют непрерывный ряд.</li>
  </ul>
  <p>Функция каждого гена (позиции), как и его аллелей, меняется от игры к игре. Вот сколько позиций может быть у каждого
  признака:</p>
  ${geneCountTable(p)}
</section>

<section>
  <h3>Как разгадать функцию каждого гена?</h3>
  <ul>
    <li><b>Скрещивайте и наблюдайте.</b> Смотрите, какие гены достаются детям, унаследовавшим признаки родителей. Историю
      скрещиваний можно посмотреть в блокноте ${ic('notebook', 16, 'Блокнот')}.</li>
    <li><b>Собирайте данные.</b> В этом поможет доярка ${ic('worker', 12, 'доярка')}, умеющая вести записи.</li>
    <li><b>Секвенируйте.</b> Перетащите животное в ДНК-лабораторию и секвенируйте некоторые или все позиции. Постарайтесь найти
      позиции, где у животных с общим признаком стоит одинаковый аллель.</li>
    <li><b>Изучайте ассоциации</b> (нужен аналитик ${ic('worker-analyst', 12, 'аналитик')}). Вкладка аналитика ${ic('worker-analyst', 12, 'аналитик')}
      «Ассоциации» показывает, сколько копий (0, 1, 2) каждого нуклеотида есть у животных с определённым
      значением признака; там же видны линия регрессии и коэффициент корреляции. Ищите линии с большим наклоном — они указывают
      на связь генотипа с признаком! При положительной корреляции чем больше копий нуклеотида у животного, тем выше значение
      признака, при отрицательной — наоборот.</li>
    <li><b>Публикуйте статьи.</b> Проверить догадки о генах и их аллелях можно, опубликовав статью (вкладка «Догадки о генах» в
      ${ic('notebook', 16, 'Блокнот')}): выберите позицию, и рецензенты скажут, верна ли ваша догадка о ней.</li>
  </ul>
</section>`);
};

const COAT_HTML = (p: HelpPictures): string => {
  const cow = (c: CoatColor) => inlineCow(p, c, 0.26);
  return L(`
<section>
  <p>Coat color is a <i>Mendelian</i> trait. It is determined by three genes, each at its own position:</p>
  <ul>
    <li><b>Pigment gene:</b> brown (2 alleles), black (1 allele), and red (1 allele). These alleles are not equal: a black allele
      overpowers the other three (is <i>dominant</i>), and brown alleles overpower a red allele. Red allele is overpowered by both
      "black" and "brown" (is <i>recessive</i>). It means that one black allele is always enough for a black coat, while for a red
      coat both bases at a position should contain red allele.
      ${coatGenePicture(p, 'pigment')}</li>
    <li><b>Spotting gene:</b> solid (2 alleles) and patches (2 alleles). Solid ${cow('brown')} alleles are dominant over patches
      ${cow('brown-white')} alleles. It means that only animals with two "patches" alleles have patches.
      ${coatGenePicture(p, 'spotting')}</li>
    <li><b>White gene:</b> white (1 allele) and non-white (3 alleles). One copy of the rare white allele makes the coat white and
      masks the pigment gene (<i>epistasis</i>): you can't see whether it carries black, brown or red, but it still passes them on.
      It doesn't mask the spotting gene.
      ${coatGenePicture(p, 'white')}</li>
  </ul>
</section>`, `
<section>
  <p>Масть — это <i>менделевский</i> признак. Она определяется тремя генами, каждый в своей позиции:</p>
  <ul>
    <li><b>Ген пигмента:</b> бурый (2 аллеля), чёрный (1 аллель) и рыжий (1 аллель). Эти аллели неравноправны: чёрный аллель
      подавляет три остальных (он <i>доминантный</i>), а бурые аллели подавляют рыжий. Рыжий аллель подавляется и «чёрным», и
      «бурым» (он <i>рецессивный</i>). Поэтому одного чёрного аллеля всегда достаточно для чёрной масти, а для рыжей в обоих
      нуклеотидах позиции должен стоять рыжий аллель.
      ${coatGenePicture(p, 'pigment')}</li>
    <li><b>Ген пятнистости:</b> сплошной (2 аллеля) и пятнистый (2 аллеля). «Сплошные» аллели ${cow('brown')} доминируют над
      «пятнистыми» ${cow('brown-white')}. Поэтому пятна есть только у животных с двумя «пятнистыми» аллелями.
      ${coatGenePicture(p, 'spotting')}</li>
    <li><b>Ген белой масти:</b> белый (1 аллель) и не белый (3 аллеля). Одна копия редкого белого аллеля делает масть белой и
      подавляет ген пигмента (<i>эпистаз</i>). Таким образом, белые животные могут иметь, например, чёрный аллель, хоть этого и
      не видно, и передадут его потомству. Ген пятнистости он не маскирует.
      ${coatGenePicture(p, 'white')}</li>
  </ul>
</section>`);
};

/**
 * Example plots like the analyst's Associations view (made-up herd of 36 cows, milk fat): one plot per base of the
 * trait against its copy number, with the group averages (◆) and a fitted line. `matters`: a position whose bases
 * change milk fat (A raises it a lot, G lowers it); otherwise a position that does nothing (all lines flat).
 */
function assocExample(matters: boolean): string {
  const bases = ['A', 'C', 'G', 'T'] as const;
  const colors = { A: '#4d6e2c', C: '#2f5583', G: '#a0711b', T: '#93392b' };
  const effect = matters ? { A: 0.45, C: -0.05, G: -0.35, T: 0.05 } : { A: 0, C: 0, G: 0, T: 0 };
  const freq = { A: 0.2, C: 0.35, G: 0.3, T: 0.15 };
  const slopeOf = (cs: { g: string[]; y: number }[], base: string) => {
    const pts = cs.map((c) => ({ x: c.g.filter((b) => b === base).length, y: c.y }));
    const mx = pts.reduce((t, p) => t + p.x, 0) / pts.length, my = pts.reduce((t, p) => t + p.y, 0) / pts.length;
    const sxx = pts.reduce((t, p) => t + (p.x - mx) ** 2, 0);
    return sxx ? pts.reduce((t, p) => t + (p.x - mx) * (p.y - my), 0) / sxx : 0;
  };
  // a made-up herd whose plots show what the caption says (a sample where chance doesn't tilt the flat lines)
  const herd = (seed: number) => {
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pick = () => { let r = rnd(); for (const b of bases) { if ((r -= freq[b]) < 0) return b; } return 'T'; };
    const noise = () => (rnd() + rnd() + rnd() - 1.5) * 0.5;
    return Array.from({ length: 36 }, () => {
      const g = [pick(), pick()];
      return { g, y: 2.1 + effect[g[0]] + effect[g[1]] + noise() };
    });
  };
  let cows = herd(1);
  for (let sd = 1; sd < 200000; sd++) {
    const c = herd(sd);
    const k = Object.fromEntries(bases.map((b) => [b, slopeOf(c, b)])) as Record<(typeof bases)[number], number>;
    // a position that does nothing: four small slopes, each different (one almost flat, the steepest still gentle),
    // some up and some down, as chance makes them
    const a = bases.map((b) => Math.abs(k[b])).sort((x, y) => x - y);
    const ok = matters
      ? k.A > 0.35 && k.G < -0.25 && Math.abs(k.C) < 0.08 && Math.abs(k.T) < 0.08
      : a[0] < 0.01 && a[1] > 0.014 && a[1] < 0.028 && a[2] > 0.032 && a[2] < 0.045 && a[3] > 0.05 && a[3] < 0.065 &&
        bases.some((b) => k[b] > 0) && bases.some((b) => k[b] < 0);
    if (ok) { cows = c; break; }
  }
  const W = 140, H = 128, PL = 30, R = 6, T = 24, B = 26;
  const iw = W - PL - R, ih = H - T - B;
  const y0 = 0.8, y1 = 3.6;
  const sx = (x: number) => PL + ((x + 0.4) / 2.8) * iw;
  const sy = (y: number) => T + (1 - (y - y0) / (y1 - y0)) * ih;
  const plot = (base: (typeof bases)[number]) => {
    const pts = cows.map((c, i) => ({ i, x: c.g.filter((b) => b === base).length, y: c.y }));
    const n = pts.length, mx = pts.reduce((t, p) => t + p.x, 0) / n, my = pts.reduce((t, p) => t + p.y, 0) / n;
    const sxx = pts.reduce((t, p) => t + (p.x - mx) ** 2, 0), sxy = pts.reduce((t, p) => t + (p.x - mx) * (p.y - my), 0);
    const b = sxx ? sxy / sxx : 0, a = my - b * mx;
    const c = colors[base];
    let s = `<rect x="${PL}" y="${T}" width="${iw}" height="${ih}" class="assoc__frame"/>`;
    for (const x of [0, 1, 2]) s += `<line x1="${sx(x)}" x2="${sx(x)}" y1="${T}" y2="${T + ih}" class="assoc__grid"/><text x="${sx(x)}" y="${T + ih + 11}" text-anchor="middle" class="assoc__tick">${x}</text>`;
    for (const y of [1, 2, 3]) s += `<line x1="${PL}" x2="${PL + iw}" y1="${sy(y)}" y2="${sy(y)}" class="assoc__grid"/><text x="${PL - 3}" y="${sy(y) + 3}" text-anchor="end" class="assoc__tick">${y}%</text>`;
    for (const p of pts) {
      const j = ((((p.i + 1) * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
      s += `<circle cx="${sx(p.x + j * 0.36)}" cy="${sy(p.y)}" r="3" fill="${c}" stroke="${c}" class="assoc__dot"/>`;
    }
    for (const x of [0, 1, 2]) {
      const g = pts.filter((p) => p.x === x);
      if (!g.length) continue;
      const m = g.reduce((t, p) => t + p.y, 0) / g.length, cx = sx(x), cy = sy(m);
      s += `<path d="M${cx},${cy - 5} L${cx + 5},${cy} L${cx},${cy + 5} L${cx - 5},${cy} Z" class="assoc__mean"/>`;
    }
    s += `<line x1="${sx(0)}" y1="${sy(a)}" x2="${sx(2)}" y2="${sy(a + 2 * b)}" stroke="${c}" class="assoc__fit"/>`;
    s += `<text x="${PL}" y="14" class="assoc__title" fill="${c}" style="font-size:14px">${base}</text>`;
    s += `<text x="${PL + 14}" y="14" class="assoc__caption" style="font-size:11px">${L('slope', 'наклон')} ${b >= 0 ? '+' : '−'}${Math.abs(b).toFixed(2)}</text>`;
    s += `<text x="${PL + iw / 2}" y="${H - 3}" text-anchor="middle" class="assoc__tick">${L(`copies of ${base}`, `копий ${base}`)}</text>`;
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${s}</svg>`;
  };
  return `<div class="hp-box"><div class="hp-genohead">${matters ? L('A position that affects milk fat (example)', 'Позиция, влияющая на жирность молока (пример)') : L('A position that does nothing (example)', 'Позиция, которая ни на что не влияет (пример)')}</div>
    <div class="hp-assoc">${bases.map(plot).join('')}</div>
    <p class="hp-cap">${matters
      ? L(`${baseText('A')} raises milk fat (line slopes up, steep), ${baseText('G')} lowers it (slopes down); ${baseText('C')} and ${baseText('T')} do almost nothing. The averages (◆) step evenly from 0 to 1 to 2 copies.`, `${baseText('A')} повышает жирность молока (линия направлена круто вверх), ${baseText('G')} понижает её (линия направлена вниз); ${baseText('C')} и ${baseText('T')} почти ни на что не влияют. Среднее значение признака (◆) увеличивается равномерно от 0 к 1 и от 1 к 2 копиям.`)
      : L('All four lines are flat: however many copies an animal has, its milk fat is the same on average. The dots are spread only by the other positions and randomness.', 'Все четыре линии похожи на горизонтальные прямые: сколько бы копий ни было у животного, в среднем жирность молока одна и та же. Точки разбросаны только из-за других позиций и случайности.')}</p></div>`;
}

const ADDITIVE_HTML = (p: HelpPictures): string => {
  const ic = (key: string, w = 18, title = '') => inlineIcon(p, key, w, title);
  return L(`
<section>
  <h3>Genetic component</h3>
  <p>Milk rate ${ic('cat-milkrate', 18, 'Milk rate')}, milk fat ${ic('cat-fat', 18, 'Milk fat')}, body size ${ic('cat-size', 18, 'Body size')} and meat quality ${ic('cat-meat', 18, 'Meat quality')} are
  additive traits and they may be determined by multiple positions (genes), usually 1–3. At each of these genes, each of
  the four alleles has its own effect on the trait: it can raise it, lower it, or do almost nothing. Alleles with good effect
  are usually rare among cows on the market.</p>
  <p>Both copies count, and they just add. An animal's genetic score is the sum of the effects of both alleles at every
  position of the trait. There is no dominance (an animal with one copy of a good allele is exactly half-way between
  animals with none and with two) and no epistasis (an allele does the same thing whatever the other positions carry.)
  Note that some positions matter more than others: effects at one position can be up to five times bigger than
  at another.</p>
  ${copiesBars(false, true)}
</section>

<section>
  <h3>Random component</h3>
  <p>In addition to the genetic component, each animal is individually affected by environmental factors. To signify
  that, a random value is added to the genetic score.</p>
  <p>So two animals with exactly the same genes can look quite different, and the best-looking animal of the herd may
  just have been lucky.</p>
  ${luckBars()}
</section>

<section>
  <h3>Heritability of additive traits</h3>
  <p>How much of the differences between animals (variation) comes from genes vs randomness is the trait's heritability:
  milk rate ${ic('cat-milkrate', 18, 'Milk rate')} ${pct(HERITABILITY.milkInterval)}, milk fat ${ic('cat-fat', 18, 'Milk fat')} ${pct(HERITABILITY.milkQuality)},
  meat quality ${ic('cat-meat', 18, 'Meat quality')} ${pct(HERITABILITY.meatQuality)}, body size ${ic('cat-size', 18, 'Body size')} ${pct(HERITABILITY.bodySize)}.</p>
  <div class="hp-box hp-formula">
    <span class="hp-formula-lhs">heritability =</span>
    <span class="hp-frac"><span>variation from genes</span><span>variation from genes + variation from randomness</span></span>
  </div>
  <p>A calf gets one base per position from each parent, so its genetic score is, on average, half-way between its
  parents' genetic scores. Calves of the same parents still differ: each gets a different mix of bases, and its own
  random factor.</p>
  <p>Rule of thumb (the breeder's equation): if you breed parents that look better than the herd average by some
  amount, their calves are on average better by only about heritability × that amount. Parents with 1% more milk fat
  than the herd average, with heritability 50%, give calves with only about 0.5% more. The rest was randomness, and it
  doesn't pass on.</p>
  <p>Knowing animal's genetics matters! If you know which genes are responsible for the trait and which alleles are good,
  you can pick parents by their genes instead of their looks and be sure that the calves will inherit their parents'
  traits. Additionally, you can spot an animal with great genes that got unlucky, or a bull carrying great milk genes
  he can't show himself.</p>
</section>

<section>
  <h3>Finding the trait-determining positions and good alleles</h3>
  <ul>
    <li><b>Examine associations</b> (analyst ${ic('worker-analyst', 12, 'data analyst')} required). Pick the trait and go through the
      positions. For each base, a scatter plot shows the relationship between a given trait and the number of copies (0, 1, 2).
      At a position that matters, a line goes up for a good allele and down for a bad one; the steeper, the bigger its
      effect. At a position that does nothing, all lines are flat. The averages per copy number should rise or fall in
      roughly equal steps, because these traits have no dominance; unequal jumps are usually just noise. Be aware that if all
      your cows and bulls are related (a high level of <i>inbreeding</i>), this may mask true correlations. Sequence more
      diverse animals!
      ${assocExample(true)}${assocExample(false)}</li>
    <li><b>Guess genes.</b> In the Gene guesses tab in ${ic('notebook', 16, 'Notebook')}, specify the trait associated with a given position
      and assign "+", "0", or "−" to each base. These effects are relative: "+" indicates that a given base increases the
      trait value compared with the average of the four bases, "−" indicates that it reduces the trait value; and "0"
      corresponds to the average level (this is useful for bases that have only a negligible effect). Note that no base does
      exactly nothing.</li>
  </ul>
</section>`, `
<section>
  <h3>Генетическая составляющая</h3>
  <p>Удойность ${ic('cat-milkrate', 18, 'Удойность')}, жирность молока ${ic('cat-fat', 18, 'Жирность молока')}, вес тела ${ic('cat-size', 18, 'Вес тела')} и качество мяса ${ic('cat-meat', 18, 'Качество мяса')} —
  это количественные признаки, и за них отвечают несколько позиций (генов), обычно 1–3. В каждом из этих генов каждый из
  четырёх аллелей по-своему влияет на признак: повышает его, понижает или почти ничего не делает. Аллели с хорошим
  эффектом обычно редко встречаются у коров на рынке.</p>
  <p>Для определения значения признака учитываются обе копии: их эффекты просто складываются. Генетический балл животного — это сумма эффектов обоих аллелей во всех
  позициях признака. Доминирования нет (животное с одной копией хорошего аллеля находится ровно посередине между животными без
  него и с двумя копиями), и эпистаза тоже нет (аллель действует одинаково, что бы ни стояло в других позициях). Учтите, что одни
  позиции важнее других: эффекты одной позиции могут быть до пяти раз больше, чем другой.</p>
  ${copiesBars(false, true)}
</section>

<section>
  <h3>Случайная составляющая</h3>
  <p>Помимо генетической составляющей, на каждое животное по-своему влияют условия среды. Чтобы это отразить,
  к генетическому баллу добавляется случайное число.</p>
  <p>Так что два животных с одинаковыми генами могут выглядеть совсем по-разному, а самому видному животному в стаде, возможно,
  просто повезло.</p>
  ${luckBars()}
</section>

<section>
  <h3>Наследование количественных признаков</h3>
  <p>Насколько различия между животными (<i>изменчивость</i>) зависят от генов, а насколько от случайности, называется наследуемостью
  признака: ${pct(HERITABILITY.milkInterval)} у удойности ${ic('cat-milkrate', 18, 'Удойность')}, ${pct(HERITABILITY.milkQuality)} у жирности молока ${ic('cat-fat', 18, 'Жирность молока')},
  ${pct(HERITABILITY.meatQuality)} у качества мяса ${ic('cat-meat', 18, 'Качество мяса')}, ${pct(HERITABILITY.bodySize)} у веса тела ${ic('cat-size', 18, 'Вес тела')}.</p>
  <div class="hp-box hp-formula">
    <span class="hp-formula-lhs">наследуемость =</span>
    <span class="hp-frac"><span>изменчивость от генов</span><span>изменчивость от генов + случайная изменчивость</span></span>
  </div>
  <p>Телёнок получает по одному аллелю в каждой позиции от каждого родителя, поэтому обычно его генетический балл примерно равен
  среднему арифметическому генетических баллов его родителей. Телята одних и тех же родителей всё равно различаются: каждому
  достаётся своя комбинация аллелей и своя доля случайности.</p>
  <p>Эмпирическое правило (уравнение селекционера): если скрещивать родителей, которые лучше среднего по стаду на какую-то
  величину, их телята в среднем окажутся лучше лишь примерно на наследуемость × эту величину. Родители с жирностью молока на 1%
  выше средней по стаду при наследуемости 50% дадут телят, у которых она выше лишь примерно на 0,5%. Остальное было случайностью,
  а она не наследуется.</p>
  <p>Поэтому знать генетику животных важно! Если вы знаете, какие гены отвечают за признак и какие аллели хорошие,
  можно выбирать родителей по генам, а не по внешности, и быть уверенными, что телята унаследуют признаки родителей.
  Кроме того, так можно заметить животное с замечательными генами, которому просто не повезло, или быка с прекрасными молочными
  генами, которые сам он реализовать не может.</p>
</section>

<section>
  <h3>Как найти позиции, влияющие на признак, и хорошие аллели</h3>
  <ul>
    <li><b>Изучайте ассоциации</b> (нужен аналитик ${ic('worker-analyst', 12, 'аналитик')}). Выберите признак и пройдитесь по позициям.
      Для каждого нуклеотида диаграмма рассеяния показывает связь между значением признака и числом копий нуклеотида (от 0 до 2).
      В значимой позиции линия регрессии направлена вверх для хорошего аллеля и вниз для плохого; чем круче, тем сильнее эффект.
      Для позиции, которая ни на что не влияет, линии регрессии для всех нуклеотидов выглядят как горизонтальные прямые. Значение
      признака должно возрастать примерно равномерно с количеством копий: резкие скачки скорее всего являются просто шумом.
      Учтите: если все ваши коровы и быки — родственники (высокий уровень <i>инбридинга</i>), это может помешать вам найти
      настоящие корреляции. Секвенируйте больше неродственных и разнообразных по значению признака животных!
      ${assocExample(true)}${assocExample(false)}</li>
    <li><b>Записывайте догадки о генах.</b> Во вкладке «Догадки о генах» в ${ic('notebook', 16, 'Блокнот')} укажите признак, связанный с
      позицией, и поставьте каждому нуклеотиду «+», «0» или «−». Эти эффекты относительны: «+» означает, что нуклеотид повышает
      значение признака по сравнению со средним по четырём нуклеотидам, «−» — что понижает его, а «0» соответствует среднему уровню
      (удобно для нуклеотидов с совсем небольшим эффектом). Учтите, что аллелей совсем без эффекта нет.</li>
  </ul>
</section>`);
};

const MILK_HTML = (p: HelpPictures): string => {
  const ic = (key: string, w = 18, title = '') => inlineIcon(p, key, w, title);
  return L(`
<section>
  <p>A cow has two milk-related traits.</p>
  <ul>
    <li>${ic('cat-milkrate', 18, 'Milk rate')} <b>Milk rate</b> (1–3 genes, rarely more). It determines the frequency with which a cow produces milk. Starting cows give milk about once every
      ${gameDays(120_000)} to once every ${gameDays(25_000)}; a cow with the best genes gives milk once every 2 days. Heritability of this trait
      is only ${pct(HERITABILITY.milkInterval)} (it is the most luck-driven trait on the farm).
      ${milkRateRows(p)}</li>
    <li>${ic('cat-fat', 18, 'Milk fat')} <b>Milk fat</b> (1–3 genes, rarely more). Milk fat ranges from 1% to 5%. The higher fat content of the milk, the better its quality and
      the more it sells for ${ic('coin', 14, 'coins')}. Starting cows give about 1% to 3% (average 2%); the best genes give 5%.
      Heritability of this trait is ${pct(HERITABILITY.milkQuality)}.
      ${fatRow()}</li>
  </ul>
  <p>Both ${ic('cat-milkrate', 18, 'Milk rate')} and ${ic('cat-fat', 18, 'Milk fat')} are <i>additive</i> traits (see the Additive traits tab for how they work) and
  are independent from each other, so a cow can be fast but give thin milk, or slow but give rich, creamy milk.</p>
</section>

<section>
  <h3>Measuring milk</h3>
  <ul>
    <li>Cartons vary from one to the next: fat by up to ±${(MILK_QUALITY_JITTER / 20).toFixed(2)}%, and the time between cartons by up
      to ±${pct(MILK_INTERVAL_JITTER)}. Judge a cow by <b>many cartons</b>, not one.</li>
    <li>A milk collector ${ic('worker', 12, 'milk collector')} who knows <b>record keeping</b> writes every cow's average rate and fat content into ${ic('notebook', 15, 'Notebook')}
      (<i>Worker's notes</i>), and the Association view (analyst ${ic('worker-analyst', 12, 'data analyst')}) uses these numbers.</li>
    <li>You can manually check which cows give good milk by examining the unsold cartons ${ic('milk', 10, 'cartons')} in the market's Sell tab.</li>
  </ul>
</section>

<section>
  <h3>Bulls carry milk genes too</h3>
  <p>Milk traits are only seen in cows, but bulls carry the milk-related genes too and pass them on to their daughters.
  The right bull can improve the whole next generation!</p>
</section>`, `
<section>
  <p>У коровы два молочных признака.</p>
  <ul>
    <li>${ic('cat-milkrate', 18, 'Удойность')} <b>Удойность</b> (1–3 гена, изредка больше). Определяет, как часто корова даёт молоко. Стартовые коровы дают молоко примерно раз в
      ${gameDays(25_000).split(' ')[0]}–${gameDays(120_000)}; корова с лучшими генами даёт молоко раз в 2 дня. Наследуемость этого признака всего
      ${pct(HERITABILITY.milkInterval)} (он сильнее всех на ферме зависит от везения).
      ${milkRateRows(p)}</li>
    <li>${ic('cat-fat', 18, 'Жирность молока')} <b>Жирность молока</b> (1–3 гена, изредка больше). Молоко может быть от 1% до 5% жирности. Чем жирнее молоко, тем выше его
      качество и тем больше ${ic('coin', 14, 'монеты')} оно стоит. Стартовые коровы производят молоко примерно от 1% до 3% (в среднем 2%)
      жирности; корова с лучшими генами даёт молоко 5% жирности.
      Наследуемость этого
      признака ${pct(HERITABILITY.milkQuality)}.
      ${fatRow()}</li>
  </ul>
  <p>И ${ic('cat-milkrate', 18, 'Удойность')}, и ${ic('cat-fat', 18, 'Жирность молока')} — <i>количественные</i> признаки (как они работают, читайте во вкладке
  «Количественные признаки»). Эти два признака не зависят друг от друга, так что корова может давать молоко часто, но низкой
  жирности, или редко, но густое и жирное.</p>
</section>

<section>
  <h3>Как измерять молочные показатели</h3>
  <ul>
    <li>Одна и та же корова даёт слегка разное молоко: жирность может варьировать до ±${(MILK_QUALITY_JITTER / 20).toFixed(2).replace('.', ',')}%, а время между упаковками — до
      ±${pct(MILK_INTERVAL_JITTER)}. Судите о корове по многим упаковкам, а не по одной.</li>
    <li>Доярка ${ic('worker', 12, 'доярка')}, умеющая вести записи, записывает в ${ic('notebook', 15, 'Блокнот')} среднюю удойность и жирность каждой коровы
      (вкладка «Записи работника»), а аналитик ${ic('worker-analyst', 12, 'аналитик')} использует эти числа при построении графиков ассоциаций.</li>
    <li>Можно и вручную проверить, какие коровы дают хорошее молоко, разглядывая непроданные упаковки с молоком ${ic('milk', 10, 'упаковки с молоком')} во вкладке «Погреб».</li>
  </ul>
</section>

<section>
  <h3>У быков тоже есть молочные гены</h3>
  <p>Молочные признаки видны только у коров, но у быков тоже есть молочные гены, и они передают их дочерям.
  Правильный бык может улучшить всё следующее поколение!</p>
</section>`);
};

/** A small clay steak of a marbling level (0 = ordinary beef … 4 = class 1) inside a line of help text. */
const steak = (p: HelpPictures, level: number): string => inlineIcon(p, `marbling-${level}`, 20, L(['Ordinary', 'Class 4', 'Class 3', 'Class 2', 'Class 1'], ['Обычная', 'Класс 4', 'Класс 3', 'Класс 2', 'Класс 1'])[level]);

const SIZE_MEAT_HTML = (p: HelpPictures): string => {
  const ic = (key: string, w = 18, title = '') => inlineIcon(p, key, w, title);
  return L(`
<section>
  <p>The amount ${ic('coin', 14, 'coins')} you receive from selling a cow's meat depends on the cow's body size ${ic('cat-size', 18, 'Body size')} and the
  quality of its meat ${ic('cat-meat', 18, 'Meat quality')}. Both are <i>additive</i> traits and are independent from each other.</p>
  <ul>
    <li>${ic('cat-size', 18, 'Body size')} <b>Body size</b> (1–3 genes, rarely more). Starting animals range from about ×0.8 of an average animal to ×1.15; the best genes give
      ×1.4 (at most ×1.5). Heritability of this trait is ${pct(HERITABILITY.bodySize)} (the most genetic of the additive traits, so breeding on
      looks works best here!). Larger animals give more meat (ranges from ${MEAT_KG_MIN} to ${MEAT_KG_MAX} kg) and eat more hay.
      ${sizeRow(p)}</li>
    <li>${ic('cat-meat', 18, 'Meat quality')} <b>Meat quality</b> (1–3 genes, rarely more). Meat is graded by its marbling — the streaks of fat inside the
      muscle. Ordinary beef ${steak(p, 0)} has no class; marbled beef gets a class from 4 to 1: class 4 ${steak(p, 1)} has slight marbling,
      class 3 ${steak(p, 2)} moderate, class 2 ${steak(p, 3)} good and class 1 ${steak(p, 4)} has rich marbling. Meat with more pronounced
      marbling costs more. The analyst's ${ic('worker-analyst', 12, 'data analyst')} Association view shows the marbling score, out of 100: class 4
      starts at ${CLASS_FROM[4]}, class 3 at ${CLASS_FROM[3]}, class 2 at ${CLASS_FROM[2]} and class 1 at ${CLASS_FROM[1]}. Starting animals score about 10 to 50, so their
      meat is ordinary up to class 3. Meat quality is only known after slaughter, but it is recorded automatically, even
      without "record keeping" ability of the milk collector ${ic('worker', 12, 'milk collector')}. Animals that die of old age aren't butchered, so
      their meat quality stays unknown. Heritability of this trait is ${pct(HERITABILITY.meatQuality)}.</li>
  </ul>
</section>`, `
<section>
  <p>Сколько ${ic('coin', 14, 'монеты')} вы получите за мясо коровы, зависит от её веса тела ${ic('cat-size', 18, 'Вес тела')} и качества её мяса
  ${ic('cat-meat', 18, 'Качество мяса')}. Оба признака <i>количественные</i> и не влияют друг на друга.</p>
  <ul>
    <li>${ic('cat-size', 18, 'Вес тела')} <b>Вес тела</b> (1–3 гена, изредка больше). Стартовые животные весят примерно ×0,8–1,15 от среднего животного; лучшие гены
      дают ×1,4 (максимум ×1,5) к среднему весу тела. Наследуемость этого признака ${pct(HERITABILITY.bodySize)} (самый наследуемый из количественных
      признаков, так что отбор по внешним признакам здесь работает лучше всего!). Более тяжёлые животные дают больше мяса (от ${MEAT_KG_MIN} до ${MEAT_KG_MAX} кг), но и
      едят больше сена.
      ${sizeRow(p)}</li>
    <li>${ic('cat-meat', 18, 'Качество мяса')} <b>Качество мяса</b> (1–3 гена, изредка больше). Мясо оценивают по мраморности — прожилкам жира внутри мышц.
      Обычная говядина ${steak(p, 0)} класса не имеет; мраморная говядина получает класс от 4 до 1: у класса 4 ${steak(p, 1)} мраморность
      небольшая, у класса 3 ${steak(p, 2)} умеренная, у класса 2 ${steak(p, 3)} хорошая, у класса 1 ${steak(p, 4)} ярко выраженная. Чем сильнее
      мраморность, тем дороже мясо. Вкладка «Ассоциации» у аналитика ${ic('worker-analyst', 12, 'аналитик')} показывает балл мраморности по шкале от 0 до 100:
      класс 4 начинается с ${CLASS_FROM[4]}, класс 3 — с ${CLASS_FROM[3]}, класс 2 — с ${CLASS_FROM[2]}, класс 1 — с ${CLASS_FROM[1]}. У стартовых животных балл варьирует
      примерно от 10 до 50, так что их мясо может быть от обычного до класса 3. Качество мяса становится известно только после забоя, зато
      записывается автоматически, даже если доярка ${ic('worker', 12, 'доярка')} не умеет вести записи. Животных, умерших от старости, не
      разделывают, поэтому качество их мяса остаётся неизвестным. Наследуемость этого признака ${pct(HERITABILITY.meatQuality)}.</li>
  </ul>
</section>`);
};

const SURVIVAL_HTML = (p: HelpPictures): string => L(`
<section>
  <p>Calf survival is determined by three positions (genes). Each gene has a rare <i>recessive</i> lethal allele. One copy
  of the lethal allele does nothing: the animal is a healthy <i>carrier</i> and looks perfectly normal. But a calf with two
  copies of the same lethal allele is stillborn.</p>
  <p>The genes work separately: one copy at each of two different lethal positions is harmless. About 1 animal in 4 at the
  market carries a lethal allele, so sooner or later your herd will have carriers.</p>
  ${lethalSquare(p)}
  <p>Two carriers of the <b>same</b> lethal allele lose about <b>1 calf in 4</b>; a carrier bred to a non-carrier of that gene
  never loses a calf to it, but half the calves are carriers. Breeding close relatives makes two carriers meeting much more
  likely (<i>inbreeding</i>). Buying new animals brings in fresh genes!</p>
  <p>To find the positions, look for an allele that both parents of a stillborn calf carry, while none of the living animals
  have two copies of it (both parents are <i>heterozygous</i> and no animal is <i>homozygous</i>). Different stillbirths can
  point to different positions.</p>
  ${lethalExample(p)}
  <p>The Stillborns tab in ${inlineIcon(p, 'notebook', 20, 'Notebook')} keeps track of every pair that lost a calf, with all their crossings. With a
  data analyst ${inlineIcon(p, 'worker-analyst', 12, 'data analyst')} hired you will have much easier time tracing the culprit gene.</p>
</section>`, `
<section>
  <p>Выживаемость телят определяют три позиции (гена). У каждого из них есть редкий <i>рецессивный</i> летальный аллель. Одна копия
  летального аллеля ничего не делает: животное является здоровым <i>носителем</i> и выглядит совершенно нормально. Но телёнок с двумя
  копиями одного и того же летального аллеля погибает (выкидыш).</p>
  <p>Эти гены не влияют друг на друга, так что по одной копии в двух разных летальных позициях не приводит к смерти телёнка.
  Примерно 1 животное из 4 на рынке несёт летальный аллель, так что рано или поздно носители появятся и в вашем стаде.</p>
  ${lethalSquare(p)}
  <p>Два носителя одного и того же летального аллеля теряют примерно 1 телёнка из 4; если же скрестить носителя с животным, у
  которого этого гена нет, телята от него никогда не погибнут, но половина из них будут носителями. Близкородственные скрещивания
  (<i>инбридинг</i>) делают встречу двух носителей гораздо вероятнее. Покупка новых животных приносит свежие гены!</p>
  <p>Чтобы найти позиции, влияющие на выживаемость телят, ищите аллель, который есть у обоих родителей в паре с выкидышем, но которого нет в двух копиях ни у
  одного живого животного (оба родителя <i>гетерозиготны</i>, и ни одно животное не <i>гомозиготно</i>). Разные выкидыши
  могут указывать на разные позиции.</p>
  ${lethalExample(p)}
  <p>Во вкладке «Выкидыши» в ${inlineIcon(p, 'notebook', 20, 'Блокнот')} записаны все пары, чьё скрещивание закончилось выкидышем.
  С нанятым аналитиком ${inlineIcon(p, 'worker-analyst', 12, 'аналитик')} найти ответственный за это ген будет гораздо проще.</p>
</section>`);

/** A small hourglass like the one over an old animal: wooden caps and posts, glass, amber sand running out (animated). */
function hourglassSvg(): string {
  return `<svg class="hp-icon hp-hourglass" width="18" height="24" viewBox="0 0 18 24" aria-label="${L('hourglass', 'песочные часы')}"><title>${L('Old age: the last months', 'Старость: последние месяцы')}</title>
    <polygon points="3,3 15,3 9,12" fill="#e6eef2" stroke="#8fa4b0" stroke-width="1"/><polygon points="3,21 15,21 9,12" fill="#e6eef2" stroke="#8fa4b0" stroke-width="1"/>
    <polygon points="6,7.5 12,7.5 9,12" fill="#dca23c"/><polygon points="5,21 13,21 9,16.5" fill="#dca23c"/>
    <rect x="8.6" y="12" width="0.8" height="5" fill="#dca23c"/>
    <circle cx="9" cy="12.5" r="0.9" fill="#f2c66a"><animate attributeName="cy" values="12.5;16.5" dur="0.7s" repeatCount="indefinite"/></circle>
    <circle cx="9" cy="14.5" r="0.9" fill="#f2c66a"><animate attributeName="cy" values="14.5;16.5;12.5;14.5" keyTimes="0;0.5;0.5;1" dur="0.7s" repeatCount="indefinite"/></circle>
    <rect x="1.4" y="3" width="1.6" height="18" fill="#7a4a2c"/><rect x="15" y="3" width="1.6" height="18" fill="#7a4a2c"/>
    <rect x="0" y="0.5" width="18" height="3" rx="1.5" fill="#5b3a28"/><rect x="0" y="20.5" width="18" height="3" rx="1.5" fill="#5b3a28"/></svg>`;
}

const FARM_HTML = (p: HelpPictures): string => {
  // the game's own pictures, small, beside the words they stand for (hover: their name; they wiggle)
  const ic = (key: string, w = 20, title = '') => p.icon(key, w).replace('class="hp-icon"', `class="hp-icon hp-inline"${title ? ` title="${title}"` : ''}`);
  const coin = ic('coin', 16, 'coins');
  return L(`
<section>
  <h3>${ic('trophy', 30, 'The Super-Cow Championship cup')} The goal: beat the current queen of the Super-Cow Championship</h3>
  <p>Breed a cow that beats the current queen ${ic('crown', 22, 'the queen')} in all categories: milk rate ${ic('cat-milkrate', 20, 'Milk rate')},
  milk fat ${ic('cat-fat', 20, 'Milk fat')}, body size ${ic('cat-size', 20, 'Body size')} and meat quality ${ic('cat-meat', 20, 'Meat quality')}, and
  carrying no lethal alleles ${ic('cat-lethal', 20, 'Lethal genes')}. The queen may not be perfect, but she's pretty damn good…</p>
  <p>You can test your best cow for the competition before the championship whenever you want (by clicking ${ic('newspaper', 22, 'Farm news')}). The first try costs ${FINAL_FEE} ${coin}, each next one ${FINAL_FEE_RISE} ${coin} more. You have unlimited
  tries before the championship, but once the championship is announced and begins, you have to win it or lose the game.</p>
</section>

<section>
  <h3>${coin} Running your farm</h3>
  <p><b>Rent.</b> You have to pay rent for your farm on the 1st of every month. It starts at ${RENT_MONTHLY} ${coin} a month and
  increases by ${RENT_YEARLY_RISE_PCT}% every year (${[1, 2, 3, 4, 5, 6, 7].map((y) => rentInYear(y)).join(', ')}…). If you can't pay,
  you have ${RENT_GRACE_DAYS} days to find the money, or the farm is lost.</p>
  <p><b>Income.</b> You earn ${coin} by selling ${ic('milk', 11, 'milk')} and ${ic('meat', 20, 'meat')}. Higher-quality meat and milk fetch a higher
  price. You can see how your budget is feeling month to month in the Finances tab of ${ic('notebook', 16, 'Notebook')}. You can also
  earn ${coin} by winning different competitions announced in ${ic('newspaper', 20, 'Farm news')}.</p>
  <p><b>Feeding cows.</b> Cows need to be fed ${ic('food-hay', 22, 'hay')} or they die of hunger. A milk collector ${ic('worker', 12, 'milk collector')} taught to feed (Market → Workers)
  can do it for you: in hay mode, Shift+click the pasture (on a phone: a long press) to mark feeding spots, and she keeps hay on every empty spot near her.
  Haystacks cost ${HAY_START_PRICE} ${coin} each, and their price grows by 1 ${coin} every year.</p>
  <p><b>Animals.</b> To get more cows, put a bull and up to ${CORRAL_MAX_COWS} cows into the breeding corral. Animals die at the age of about
  2 years (yes, not very realistic, shut up); in the last ${Math.round(DYING_DAYS / 30)} months of their life they get a small
  ${hourglassSvg()} icon, running out, and their ${ic('meat', 20, 'meat')} sells at half price.</p>
</section>

<section>
  <h3>${ic('newspaper', 24, 'Farm news')} Events</h3>
  <p>Every so often something happens in town and lasts up to a whole year (a contest, new rules or a special offer).
  Keep an eye on them in Farm news: they are good ways to earn extra ${coin}${coin}${coin}.</p>
</section>`, `
<section>
  <h3>${ic('trophy', 30, 'Кубок конкурса «Пластилиновая Корова»')} Цель: победить в следующем престижном международном конкурсе «Пластилиновая Корова»</h3>
  <p>Выведите корову, которая обойдёт нынешнюю мисс «Пластилиновая Корова» во всех категориях: удойность ${ic('cat-milkrate', 20, 'Удойность')},
  жирность молока ${ic('cat-fat', 20, 'Жирность молока')}, вес тела ${ic('cat-size', 20, 'Вес тела')} и качество мяса ${ic('cat-meat', 20, 'Качество мяса')}, — и при этом
  не несёт летальных аллелей ${ic('cat-lethal', 20, 'Летальные гены')}. Нынешняя мисс «Пластилиновая Корова», может, и не идеальна, но чертовски хороша…</p>
  <p>Проверить свою лучшую корову перед конкурсом можно когда угодно (нажав на ${ic('newspaper', 22, 'Коровести с полей')}). Первая попытка стоит ${FINAL_FEE} ${coin}, каждая следующая — на ${FINAL_FEE_RISE} ${coin} дороже. До начала
  конкурса у вас есть сколько угодно попыток, но когда конкурс будет объявлен, его придётся выиграть — иначе игра проиграна.</p>
</section>

<section>
  <h3>${coin} Как вести хозяйство</h3>
  <p><b>Аренда.</b> 1-го числа каждого месяца нужно платить аренду за ферму. Сначала это ${RENT_MONTHLY} ${coin} в месяц, а затем каждый год
  аренда растёт на ${RENT_YEARLY_RISE_PCT}% (${[1, 2, 3, 4, 5, 6, 7].map((y) => rentInYear(y)).join(', ')}…). Если заплатить нечем,
  у вас есть ${RENT_GRACE_DAYS} ${plural(RENT_GRACE_DAYS, 'день', 'дня', 'дней')}, чтобы найти деньги, иначе ферма потеряна.</p>
  <p><b>Доход.</b> Вы зарабатываете ${coin}, продавая ${ic('milk', 11, 'молоко')} и ${ic('meat', 20, 'мясо')}. Чем выше качество мяса и молока,
  тем больше они стоят. Как меняется бюджет от месяца к месяцу, видно во вкладке «Финансы» в ${ic('notebook', 16, 'Блокнот')}.
  Ещё ${coin} можно заработать, побеждая в разных конкурсах, о которых пишут в ${ic('newspaper', 20, 'Коровести с полей')}.</p>
  <p><b>Кормление.</b> Коров нужно кормить ${ic('food-hay', 22, 'сено')}, иначе они умрут от голода. Доярка ${ic('worker', 12, 'доярка')}, обученная кормить (Рынок →
  Работники), может делать это за вас: в режиме сена отметьте места кормёжки Shift+ЛКМ по пастбищу (на телефоне — долгим нажатием), и она будет класть сено на
  каждое пустое место рядом с собой. Стог сена стоит ${HAY_START_PRICE} ${coin}, и каждый год цена растёт на 1 ${coin}.</p>
  <p><b>Животные.</b> Чтобы коров стало больше, поместите быка и до ${CORRAL_MAX_COWS} коров в загон для размножения. Животные живут
  примерно 2 года (да, не очень реалистично, мы знаем); в последние ${months(Math.round(DYING_DAYS / 30))} жизни над ними появляется
  маленький значок ${hourglassSvg()} с убегающим песком, а их ${ic('meat', 20, 'мясо')} продаётся за полцены.</p>
</section>

<section>
  <h3>${ic('newspaper', 24, 'Коровести с полей')} События</h3>
  <p>Время от времени в городе происходит событие, длящееся год (конкурс, новые правила или особое предложение).
  Следите за ними в «Новостях фермы»: это хороший способ заработать лишние ${coin}${coin}${coin}.</p>
</section>`);
};

/** Help: the cow breeds and what each is good at. */
const BREEDS_HTML = (p: HelpPictures): string => {
  const ic = (key: string, w = 20, title = '') => p.icon(key, w).replace('class="hp-icon"', `class="hp-icon hp-inline"${title ? ` title="${title}"` : ''}`);
  return L(`
<section>
  <p>When shopping for cows, pay attention to their breeds. Each breed has its own advantages:</p>
  <table class="help__table">
    <tr><th>Good at</th><th>Breeds</th></tr>
    <tr><td>${ic('cat-milkrate', 16)} Milk rate</td><td>Kholmogory, Black Pied, Red Steppe</td></tr>
    <tr><td>${ic('cat-fat', 16)} Fat %</td><td>Yaroslavl, Gorbatov Red, Tagil</td></tr>
    <tr><td>${ic('cat-size', 16)} Body size</td><td>Russian Polled, Sychevka</td></tr>
    <tr><td>${ic('cat-meat', 16)} Meat quality</td><td>Kalmyk, Kazakh Whiteheaded</td></tr>
    <tr><td>${ic('cat-milkrate', 16)}${ic('cat-fat', 16)} Milk rate + fat %</td><td>Istobensk</td></tr>
    <tr><td>${ic('cat-size', 16)}${ic('cat-milkrate', 16)} Body size + milk rate</td><td>Kostroma</td></tr>
    <tr><td>${ic('cat-fat', 16)}${ic('cat-meat', 16)} Fat % + meat quality</td><td>Bestuzhev</td></tr>
    <tr><td>${ic('cat-size', 16)}${ic('cat-meat', 16)} Body size + meat quality</td><td>Kazakh Whiteheaded</td></tr>
    <tr><td>${ic('cat-fat', 16)}${ic('cat-size', 10).replace('style="', 'style="vertical-align:-1px;')} Fat % (small animal)</td><td>Yakut</td></tr>
    <tr><td>${p.cow('brown', { scale: 0.28 }).replace('class="hp-cow ', 'class="hp-cow hp-inline ')} Nothing in particular</td><td>Suksun, Tambov Red, Pechora</td></tr>
  </table>
</section>`, `
<section>
  <p>Покупая коров на рынке, обращайте внимание на породу. У каждой породы свои достоинства:</p>
  <table class="help__table">
    <tr><th>Сильная сторона</th><th>Породы</th></tr>
    <tr><td>${ic('cat-milkrate', 16)} Удойность</td><td>Холмогорская, Чёрно-пёстрая, Красная степная</td></tr>
    <tr><td>${ic('cat-fat', 16)} Жирность</td><td>Ярославская, Красная горбатовская, Тагильская</td></tr>
    <tr><td>${ic('cat-size', 16)} Вес тела</td><td>Русская комолая, Сычёвская</td></tr>
    <tr><td>${ic('cat-meat', 16)} Качество мяса</td><td>Калмыцкая, Казахская белоголовая</td></tr>
    <tr><td>${ic('cat-milkrate', 16)}${ic('cat-fat', 16)} Удойность + жирность</td><td>Истобенская</td></tr>
    <tr><td>${ic('cat-size', 16)}${ic('cat-milkrate', 16)} Вес тела + удойность</td><td>Костромская</td></tr>
    <tr><td>${ic('cat-fat', 16)}${ic('cat-meat', 16)} Жирность + качество мяса</td><td>Бестужевская</td></tr>
    <tr><td>${ic('cat-size', 16)}${ic('cat-meat', 16)} Вес тела + качество мяса</td><td>Казахская белоголовая</td></tr>
    <tr><td>${ic('cat-fat', 16)}${ic('cat-size', 10).replace('style="', 'style="vertical-align:-1px;')} Жирность (мелкое животное)</td><td>Якутская</td></tr>
    <tr><td>${p.cow('brown', { scale: 0.28 }).replace('class="hp-cow ', 'class="hp-cow hp-inline ')} Ничего особенного</td><td>Суксунская, Тамбовская красная, Печорская</td></tr>
  </table>
</section>`);
};

const TABS = [
  // General: the farm, money, events and the keys; Genetics: the genome and how calves inherit it
  { id: 'general', label: L('General', 'Общее'), html: FARM_HTML },
  { id: 'breeds', label: L('Cow breeds', 'Породы коров'), html: BREEDS_HTML },
  { id: 'genetics', label: L('Genetics', 'Генетика'), html: GENERAL_HTML },
  { id: 'coat', label: L('Coat color', 'Масть'), html: COAT_HTML },
  { id: 'additive', label: L('Additive traits', 'Количественные'), html: ADDITIVE_HTML },
  { id: 'milk', label: L('Milk', 'Молоко'), html: MILK_HTML },
  { id: 'sizeMeat', label: L('Body size & meat', 'Вес тела и мясо'), html: SIZE_MEAT_HTML },
  { id: 'survival', label: L('Calf survival', 'Выживаемость телят'), html: SURVIVAL_HTML },
] as const;

type TabId = (typeof TABS)[number]['id'];

