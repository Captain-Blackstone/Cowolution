import { LETHAL_GENES } from '../genetics/coat';
import { BASES, NUM_LOCI } from '../genetics/genome';
import { AFFECTS_OPTIONS } from '../guesses';
import { fillEffectSelect } from '../ui/guessWidgets';
import { MUTATION_RATE } from '../genetics/inheritance';
import { ADDITIVE_FREQUENCIES } from '../genetics/architecture';
import { HERITABILITY, type CoatColor } from '../genetics/traits';
import {
  copiesBars,
  geneCountTable,
  genomeFigure,
  lethalSquare,
  luckBars,
} from '../ui/HelpPanel';
import { allele, baseText, CHROM, genotypeRow, type AlleleId, type ChromColor, type HelpPictures } from '../ui/helpPictures';
import type { TutorialStep } from '../ui/Tutorial';
import { L, plural } from '../lang';

/**
 * Tutorial part 1: how genes work — the help pages turned into a walk-through, with the same pictures,
 * little breeding simulators to try (press Breed, watch the ratios appear).
 */

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** A decimal number written as text ('0.04'), with a decimal comma in Russian. */
const dec = (s: string) => L(s, s.replace('.', ','));

/** One allele or base as shown in a simulator: its HTML chip and what it is called in the tally. */
interface Chip {
  readonly html: string;
  readonly key: string;
}

const alleleChip = (id: AlleleId): Chip => ({ html: allele(id), key: id });
const baseChip = (b: string): Chip => ({ html: `<span class="tut-base base base--${b}">${b}</span>`, key: b });

interface SimOptions {
  readonly mother: readonly [Chip, Chip];
  readonly father: readonly [Chip, Chip];
  /** Picture of a calf with these two alleles (one from each parent). */
  readonly picture: (a: string, b: string) => string;
  /** What the tally counts the calf as (e.g. "red", "stillborn"). */
  readonly outcome: (a: string, b: string) => string;
  /** Pictures of the parents. */
  readonly parents: readonly [string, string];
  readonly batch?: number;
  /** The outcomes' bars in this order from the first press (otherwise in the order they first turn up). */
  readonly order?: readonly string[];
  /** Don't show the calves bred (just the bars). */
  readonly hideCalves?: boolean;
}

let nextSim = 0;

/**
 * A breeding simulator: two parents with their two alleles each; Breed makes a batch of calves, each getting
 * one allele from each parent at random (a coin toss per parent), and bars show the ratio in that batch.
 */
function simulator(o: SimOptions): { html: string; mount: (el: HTMLElement) => void } {
  const id = `tut-sim-${nextSim++}`;
  const batch = o.batch ?? 8;
  const parent = (label: string, pic: string, pair: readonly [Chip, Chip]) =>
    `<span class="tut-sim__parent">${pic}<span>${label}<br>${pair[0].html}${pair[1].html}</span></span>`;
  const html = `<div class="tut-sim" id="${id}">
      <div class="tut-sim__parents">
        ${parent(L('Mother', 'Мать'), o.parents[0], o.mother)}<span class="tut-sim__x">×</span>${parent(L('Father', 'Отец'), o.parents[1], o.father)}
        <button type="button" class="tut-sim__go">${L(`Breed ${batch} calves`, `Вывести ${batch} ${plural(batch, 'телёнка', 'телёнка', 'телят')}`)}</button>
      </div>
      <div class="tut-sim__calves"></div>
      <div class="tut-sim__tally"></div>
    </div>`;
  const mount = (el: HTMLElement) => {
    const box = el.querySelector<HTMLElement>(`#${id}`);
    if (!box) return;
    const tally = new Map<string, number>();
    let total = 0;
    box.querySelector('.tut-sim__go')!.addEventListener('click', () => {
      // every press is a fresh batch: the bars show only these calves
      tally.clear();
      total = 0;
      const calves: string[] = [];
      for (let k = 0; k < batch; k++) {
        const a = o.mother[Math.random() < 0.5 ? 0 : 1];
        const b = o.father[Math.random() < 0.5 ? 0 : 1];
        const what = o.outcome(a.key, b.key);
        tally.set(what, (tally.get(what) ?? 0) + 1);
        total++;
        calves.push(`<span class="tut-sim__calf">${o.picture(a.key, b.key)}<span>${a.html}${b.html}</span></span>`);
      }
      if (!o.hideCalves) box.querySelector('.tut-sim__calves')!.innerHTML = calves.join('');
      // a bar per outcome, for this batch
      const chart = box.querySelector<HTMLElement>('.tut-sim__tally')!;
      if (!chart.firstElementChild) chart.innerHTML = '<div class="tut-bars"></div>';
      const list = chart.querySelector<HTMLElement>('.tut-bars')!;
      list.querySelectorAll<HTMLElement>('.tut-bar').forEach((bar) => {
        if (!tally.has(bar.dataset.k!)) {
          bar.querySelector<HTMLElement>('.tut-bar__fill')!.style.width = '0%';
          bar.querySelector('.tut-bar__val')!.textContent = '0 (0%)';
        }
      });
      const keys = [...(o.order ?? []), ...[...tally.keys()].filter((k) => !o.order?.includes(k))];
      for (const k of keys) {
        const n = tally.get(k) ?? 0;
        let bar = list.querySelector<HTMLElement>(`[data-k="${k}"]`);
        if (!bar) {
          bar = document.createElement('div');
          bar.className = 'tut-bar';
          bar.dataset.k = k;
          bar.innerHTML = `<span class="tut-bar__lab">${/^[ACGT]+$/.test(k) ? baseText(k) : k}</span><span class="tut-bar__track"><span class="tut-bar__fill"></span></span><span class="tut-bar__val"></span>`;
          list.appendChild(bar);
        }
        bar.querySelector<HTMLElement>('.tut-bar__fill')!.style.width = `${(n / total) * 100}%`;
        bar.querySelector('.tut-bar__val')!.textContent = `${n} (${pct(n / total)})`;
      }
    });
  };
  return { html, mount };
}

/** One chromosome in the inheritance animation: a base per position and which parent chromosome it came from. */
interface DemoChrom {
  readonly bases: string[];
  readonly colors: ChromColor[];
}

const CELL = 16;
/** From one chromosome row to the next (cell height + gap). */
const PITCH = 24;

/**
 * The "From parents to calf" animation: each parent's two chromosomes are cut at a random point and swap ends,
 * one of the two goes to the calf, then every position may mutate. "New parents" plays it again with new
 * random chromosomes.
 */
function inheritanceDemo(p: HelpPictures): { html: string; mount: (el: HTMLElement) => void } {
  const id = `tut-inh-${nextSim++}`;
  const calves = (['brown-white', 'black', 'red-white', 'black-white', 'brown', 'red'] as const).map((c) => p.cow(c, { scale: 0.5 }));
  const nums = `<div class="tut-inh__nums">${Array.from({ length: NUM_LOCI }, (_, i) => `<span>${i + 1}</span>`).join('')}</div>`;
  const pair = `<div class="tut-inh__pair">${nums}<div class="tut-inh__rows"></div><span class="tut-inh__cut"></span></div>`;
  const html = `<div class="tut-inh" id="${id}">
      <div class="tut-inh__step"><span class="hp-stepnum">1</span><span class="tut-inh__say"></span></div>
      <div class="tut-inh__parents">
        <div class="tut-inh__parent" data-who="m"><div class="hp-who">${p.cow('brown', { scale: 0.6 })} ${L('Mother', 'Мать')}</div>${pair}</div>
        <div class="tut-inh__parent" data-who="f"><div class="hp-who">${p.cow('black-white', { sex: 'male', scale: 0.6 })} ${L('Father', 'Отец')}</div>${pair}</div>
      </div>
      <div class="tut-inh__calf">
        <div class="hp-who tut-inh__calfpic"><span class="tut-inh__calfimg"></span> ${L('Calf', 'Телёнок')}</div>
        <div class="tut-inh__pair">${nums}<div class="tut-inh__rows"></div></div>
      </div>
      <div class="tut-inh__bar">
        <button type="button" class="tut-inh__btn" data-inh="prev">${L('‹ Step', '‹ Назад')}</button>
        <button type="button" class="tut-inh__btn" data-inh="next">${L('Step ›', 'Дальше ›')}</button>
        <button type="button" class="tut-inh__btn tut-inh__again" data-inh="again">${L('New parents', 'Новые родители')}</button>
      </div>
    </div>`;

  const mount = (el: HTMLElement) => {
    const box = el.querySelector<HTMLElement>(`#${id}`);
    if (!box) return;
    const say = box.querySelector<HTMLElement>('.tut-inh__say')!;
    const num = box.querySelector<HTMLElement>('.hp-stepnum')!;
    const boxes = [...box.querySelectorAll<HTMLElement>('.tut-inh__parent')];
    const calfBox = box.querySelector<HTMLElement>('.tut-inh__calf')!;
    const calfRows = calfBox.querySelector<HTMLElement>('.tut-inh__rows')!;
    const prevBtn = box.querySelector<HTMLButtonElement>('[data-inh="prev"]')!;
    const nextBtn = box.querySelector<HTMLButtonElement>('[data-inh="next"]')!;
    const LAST = 4;

    const randomChrom = (color: ChromColor): DemoChrom => ({
      bases: Array.from({ length: NUM_LOCI }, () => 'ACGT'[Math.floor(Math.random() * 4)]),
      colors: Array.from({ length: NUM_LOCI }, () => color),
    });
    const rowHtml = (c: DemoChrom) =>
      `<div class="tut-inh__row">${c.bases
        .map((b, i) => `<span class="tut-inh__cell" style="--f:${c.colors[i].fill};--t:${c.colors[i].text}">${b}</span>`)
        .join('')}</div>`;
    const rowsOf = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.tut-inh__row')];

    /** Everything random about one run, rolled when it starts, so stepping back and forth shows the same calf. */
    const roll = () => {
      const parents: [DemoChrom, DemoChrom][] = [
        [randomChrom(CHROM.mother1), randomChrom(CHROM.mother2)],
        [randomChrom(CHROM.father1), randomChrom(CHROM.father2)],
      ];
      const cuts = parents.map(() => 1 + Math.floor(Math.random() * (NUM_LOCI - 1)));
      const recombined = parents.map(([a, b], k): [DemoChrom, DemoChrom] => {
        const sp = (x: DemoChrom, y: DemoChrom) => ({
          bases: [...x.bases.slice(0, cuts[k]), ...y.bases.slice(cuts[k])],
          colors: [...x.colors.slice(0, cuts[k]), ...y.colors.slice(cuts[k])],
        });
        return [sp(a, b), sp(b, a)];
      });
      const picks = parents.map(() => (Math.random() < 0.5 ? 0 : 1));
      const calf = recombined.map((pair, k) => pair[picks[k]]);
      const mutations: { k: number; i: number; was: string; now: string }[] = [];
      calf.forEach((c, k) =>
        c.bases.forEach((was, i) => {
          // only in this example, so the caption reads well: never two mutations at the same position (one in each
          // parent's chromosome); real calves can have them (genetics/inheritance.ts)
          if (mutations.some((m) => m.i === i)) return;
          if (Math.random() < MUTATION_RATE) mutations.push({ k, i, was, now: 'ACGT'.replace(was, '')[Math.floor(Math.random() * 3)] });
        }),
      );
      return { parents, cuts, recombined, picks, calf, mutations, coat: calves[Math.floor(Math.random() * calves.length)] };
    };
    let d = roll();
    /** The step shown now (1–4). */
    let current = 1;
    /** Bumped by every button: a running animation that sees a newer value stops. */
    let run = 0;

    const caption = (n: number): string => {
      const mutationText = d.mutations.length
        ? L(
            `This time ${d.mutations.map((m) => `in gene ${m.i + 1} allele ${baseText(m.was)} changed to ${baseText(m.now)}`).join(', and ')}.`,
            `На этот раз ${d.mutations.map((m) => `в гене ${m.i + 1} аллель ${baseText(m.was)} сменился на ${baseText(m.now)}`).join(', а ')}.`,
          )
        : L('This time none did — that happens to about one calf in five.', 'На этот раз мутаций нет — так бывает примерно у каждого пятого телёнка.');
      return [
        '',
        L(
          'Each parent has two chromosomes: one it once got from its mother, one from its father. Press <i>Step ›</i> to see what happens next.',
          'У каждого родителя две хромосомы: одну он когда-то получил от матери, другую от отца. Нажмите <i>Дальше ›</i>, чтобы увидеть, что произойдёт.',
        ),
        L(
          'Recombination: in each parent the two chromosomes are cut at one random point and swap ends.',
          'Рекомбинация: у каждого родителя обе хромосомы разрезаются в одной случайной точке и обмениваются концами.',
        ),
        L('The calf gets one random chromosome from each parent.', 'Телёнок получает от каждого родителя по одной случайной хромосоме.'),
        L(
          `Mutation: each gene has a ${pct(MUTATION_RATE)} chance to turn into another allele. ${mutationText}`,
          `Мутация: в каждом гене с вероятностью ${pct(MUTATION_RATE)} аллель может смениться на другой. ${mutationText}`,
        ),
      ][n];
    };
    const setStep = (n: number, text = caption(n)) => {
      current = n;
      num.textContent = String(n);
      say.innerHTML = text;
      prevBtn.disabled = n <= 1;
      nextBtn.disabled = n >= LAST;
    };
    const markPicks = () => boxes.forEach((b, k) => rowsOf(b).forEach((row, r) => row.classList.add(r === d.picks[k] ? 'is-picked' : 'is-lost')));
    const applyMutations = () => {
      const rows = rowsOf(calfRows);
      for (const m of d.mutations) {
        const c = rows[m.k].children[m.i];
        c.textContent = m.now;
        c.classList.add('is-mutant');
      }
    };

    /** Shows how things stand at the end of step n, without animating. */
    const showStep = (n: number) => {
      boxes.forEach((b, k) => {
        const pair = n >= 2 ? d.recombined[k] : d.parents[k];
        b.querySelector('.tut-inh__rows')!.innerHTML = rowHtml(pair[0]) + rowHtml(pair[1]);
        const cut = b.querySelector<HTMLElement>('.tut-inh__cut')!;
        cut.style.left = `${d.cuts[k] * CELL - 1}px`;
        cut.classList.toggle('is-on', n >= 2);
      });
      if (n >= 3) markPicks();
      calfRows.innerHTML = n >= 3 ? rowHtml(d.calf[0]) + rowHtml(d.calf[1]) : '';
      if (n >= 4) applyMutations();
      calfBox.querySelector('.tut-inh__calfimg')!.innerHTML = d.coat;
      calfBox.classList.toggle('is-on', n >= 3);
      calfBox.classList.toggle('is-born', n >= 3);
      setStep(n);
    };

    /** Plays step n from the end of step n − 1; false if a button stopped it. */
    const playStep = async (n: number, my: number): Promise<boolean> => {
      const wait = (ms: number) => new Promise<boolean>((r) => setTimeout(() => r(my === run && box.isConnected), ms));
      showStep(n - 1);
      if (n === 2) {
        setStep(2, L('Recombination: in each parent the two chromosomes are cut at one random point…', 'Рекомбинация: у каждого родителя обе хромосомы разрезаются в одной случайной точке…'));
        boxes.forEach((b) => b.querySelector('.tut-inh__cut')!.classList.add('is-on'));
        if (!(await wait(1300))) return false;
        setStep(2);
        boxes.forEach((b, k) =>
          rowsOf(b).forEach((row, r) =>
            [...row.children].slice(d.cuts[k]).forEach((c) => {
              (c as HTMLElement).style.transform = `translateY(${r === 0 ? PITCH : -PITCH}px)`;
              c.classList.add('is-moving');
            }),
          ),
        );
        if (!(await wait(1200))) return false;
        showStep(2);
      } else if (n === 3) {
        // one chromosome of each parent is picked, then the two fly down to the calf
        setStep(3);
        markPicks();
        if (!(await wait(200))) return false;
        calfRows.innerHTML = rowHtml(d.calf[0]) + rowHtml(d.calf[1]);
        calfBox.classList.add('is-on', 'is-born');
        const scale = box.getBoundingClientRect().width / box.offsetWidth || 1;
        rowsOf(calfRows).forEach((row, k) => {
          const from = rowsOf(boxes[k])[d.picks[k]].getBoundingClientRect();
          const to = row.getBoundingClientRect();
          row.style.transition = 'none';
          row.style.transform = `translate(${(from.left - to.left) / scale}px, ${(from.top - to.top) / scale}px)`;
          void row.offsetWidth;
          row.style.transition = '';
          row.style.transform = '';
        });
      } else {
        setStep(4);
        applyMutations();
      }
      return true;
    };

    // ‹ / ›: step through by hand (nothing plays by itself); New parents: new chromosomes, back at step 1
    prevBtn.addEventListener('click', () => {
      run++;
      if (current > 1) showStep(current - 1);
    });
    nextBtn.addEventListener('click', () => {
      const my = ++run;
      if (current < LAST) void playStep(current + 1, my);
    });
    box.querySelector('[data-inh="again"]')!.addEventListener('click', () => {
      run++;
      d = roll();
      showStep(1);
    });
    showStep(1);
  };
  return { html, mount };
}

/**
 * "Try it: body size": rolls a body-size architecture the way a farm's genetics are rolled (a few positions, each
 * base with its own effect; good bases rare), makes a herd of animals from it (genes + luck at the game's
 * heritability) and plots the herd's sizes as a histogram, with the smallest, a middle and the biggest animal's genes.
 */
function sizeDemo(p: HelpPictures): { html: string; mount: (el: HTMLElement) => void } {
  const id = `tut-qt-${nextSim++}`;
  const HERD = 5000;
  const POSITIONS = 3;
  const html = `<div class="tut-inh tut-qt" id="${id}">
      <div class="tut-qt__top"><div class="tut-qt__effects"></div><button type="button" class="tut-inh__btn" data-qt="roll">${L('Roll new genes', 'Новые гены')}</button></div>
      <div class="tut-qt__plot"></div>
    </div>`;

  const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const baseHtml = (b: string) => `<span class="tut-base base base--${b}">${b}</span>`;
  /** Score (founder SDs from the average) to size, as the game maps it: 0.8× at −2.5, 1× at 0, 1.15× at +2.5. */
  const sizeOf = (z: number) => Math.min(1.5, Math.max(0.6, 1 + (z < 0 ? 0.08 : 0.06) * z));

  const mount = (el: HTMLElement) => {
    const box = el.querySelector<HTMLElement>(`#${id}`);
    if (!box) return;
    const effectsEl = box.querySelector<HTMLElement>('.tut-qt__effects')!;
    const plotEl = box.querySelector<HTMLElement>('.tut-qt__plot')!;

    let loci: { pos: number; effects: Record<string, number>; freq: Record<string, number> }[] = [];
    /** Each animal: its genotype at the size positions, its size, and how much of it (in ×) comes from genes. */
    let herd: { genotype: string[][]; size: number; genes: number }[] = [];
    let sdScore = 1;

    const roll = () => {
      const positions = [...Array(NUM_LOCI).keys()].sort(() => Math.random() - 0.5).slice(0, POSITIONS).sort((a, b) => a - b);
      loci = positions.map((pos) => {
        const scale = 0.3 + Math.random() * 1.2; // some positions matter more than others
        const effects: Record<string, number> = Object.fromEntries(BASES.map((b) => [b, normal() * scale]));
        const ranked = [...BASES].sort((a, b) => effects[b] - effects[a]);
        const freq: Record<string, number> = Object.fromEntries(ranked.map((b, i) => [b, ADDITIVE_FREQUENCIES[i]]));
        return { pos, effects, freq };
      });
      // founder mean and spread, as in the game: luck gets the share that gives the heritability
      let mean = 0;
      let varG = 0;
      for (const l of loci) {
        const mu = BASES.reduce((a, b) => a + l.freq[b] * l.effects[b], 0);
        mean += 2 * mu;
        varG += 2 * BASES.reduce((a, b) => a + l.freq[b] * (l.effects[b] - mu) ** 2, 0);
      }
      const h2 = HERITABILITY.bodySize;
      sdScore = Math.sqrt(varG / h2) || 1;
      const envSd = Math.sqrt(varG * ((1 - h2) / h2));
      const pickBase = (f: Record<string, number>) => {
        let r = Math.random();
        for (const b of BASES) if ((r -= f[b]) < 0) return b;
        return BASES[BASES.length - 1];
      };
      herd = Array.from({ length: HERD }, () => {
        const genotype = loci.map((l) => [pickBase(l.freq), pickBase(l.freq)]);
        const g = loci.reduce((s, l, k) => s + l.effects[genotype[k][0]] + l.effects[genotype[k][1]], 0);
        return { genotype, size: sizeOf((g + normal() * envSd - mean) / sdScore), genes: sizeOf((g - mean) / sdScore) - 1 };
      });
    };

    /** One copy of a base's effect, in size units (×). */
    const perCopy = (e: number) => e / sdScore * 0.07;
    const fmt = (x: number) => (Math.abs(x) < 0.005 ? dec('0.00') : `${x > 0 ? '+' : '−'}${dec(Math.abs(x).toFixed(2))}`);
    /** A base's effect compared with the average copy at its position (so + is better than usual, − worse). */
    const relative = (l: (typeof loci)[number], b: string) => l.effects[b] - BASES.reduce((a, x) => a + l.freq[x] * l.effects[x], 0);

    const render = () => {
      effectsEl.innerHTML =
        `<div class="tut-qt__caption">${L('Allele effects in each gene (position) affecting body size.', 'Эффекты аллелей в каждом гене (позиции), влияющем на вес тела.')}</div>` +
        `<table class="tut-qt__table"><thead><tr><th></th>${loci.map((l) => `<th>${L('Position', 'Позиция')} ${l.pos + 1}</th>`).join('')}</tr></thead><tbody>${BASES.map(
          (b) => `<tr><th>${baseHtml(b)}</th>${loci.map((l) => `<td>${fmt(perCopy(relative(l, b)))}</td>`).join('')}</tr>`,
        ).join('')}</tbody></table>`;
      renderHerd();
    };

    /** The whole herd as a histogram of sizes, with the smallest, a middle and the biggest animal and their genes. */
    const renderHerd = () => {
      const all = herd.map((a) => a.size);
      const STEP = 0.02;
      const lo = Math.floor(Math.min(...all) / STEP) * STEP;
      const hi = Math.ceil(Math.max(...all) / STEP) * STEP + 1e-9;
      const bins = Array(Math.max(1, Math.round((hi - lo) / STEP))).fill(0);
      for (const v of all) bins[Math.min(bins.length - 1, Math.floor((v - lo) / STEP))]++;
      const W = 540;
      const L0 = 10;
      const R0 = 10;
      const TOP = 24;
      const PH = 84;
      const H = TOP + PH + 32;
      const x = (v: number) => L0 + ((v - lo) / (hi - lo)) * (W - L0 - R0);
      const peak = Math.max(...bins);
      const bw = (W - L0 - R0) / bins.length;
      const parts: string[] = [];
      for (let t = Math.ceil(lo * 10) / 10; t <= hi; t += 0.1) {
        parts.push(`<line x1="${x(t)}" x2="${x(t)}" y1="${TOP}" y2="${TOP + PH}" class="tut-qt__grid"/>`);
        parts.push(`<text x="${x(t)}" y="${TOP + PH + 13}" class="tut-qt__tick">${dec(t.toFixed(1))}×</text>`);
      }
      bins.forEach((n, i) => {
        if (!n) return;
        const h = (n / peak) * PH;
        parts.push(
          `<rect x="${(L0 + i * bw + 1).toFixed(1)}" y="${(TOP + PH - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" class="tut-qt__bar"><title>${dec((lo + i * STEP).toFixed(2))}–${dec((lo + (i + 1) * STEP).toFixed(2))}×: ${L(`${n} animals`, `${n} ${plural(n, 'животное', 'животных', 'животных')}`)}</title></rect>`,
        );
      });
      parts.push(`<line x1="${L0}" x2="${W - R0}" y1="${TOP + PH}" y2="${TOP + PH}" class="tut-qt__axis"/>`);
      parts.push(`<text x="${W / 2}" y="${H - 2}" class="tut-qt__axislabel">${L('Body size (1.0× = an average animal)', 'Вес тела (1,0× = средняя корова)')}</text>`);
      // the examples: the smallest, the one in the middle, the biggest
      const sorted = [...herd].sort((a, b) => a.size - b.size);
      const examples = [sorted[0], sorted[Math.floor(sorted.length / 2)], sorted[sorted.length - 1]];
      examples.forEach((a, k) => {
        const i = Math.min(bins.length - 1, Math.floor((a.size - lo) / STEP));
        const cx = L0 + i * bw + bw / 2;
        const top = TOP + PH - (bins[i] / peak) * PH;
        parts.push(`<line x1="${cx}" x2="${cx}" y1="${top - 3}" y2="${top - 9}" class="tut-qt__pin"/>`);
        parts.push(`<circle cx="${cx}" cy="${top - 15}" r="7" class="tut-qt__badge"/><text x="${cx}" y="${top - 11.5}" class="tut-qt__badgenum">${k + 1}</text>`);
      });
      const names = L(['The smallest', 'In the middle', 'The biggest'], ['Самая лёгкая особь', 'Средняя особь', 'Самая тяжёлая особь']);
      const card = (a: (typeof herd)[number], k: number) => {
        const luck = a.size - 1 - a.genes;
        const genes = loci
          .map((l, j) => {
            const pair = [...a.genotype[j]].sort((x2, y2) => l.effects[y2] - l.effects[x2]);
            return `<span class="tut-qt__g">${l.pos + 1}: ${pair.map(baseHtml).join('')}</span>`;
          })
          .join('');
        return `<div class="tut-qt__card"><div class="tut-qt__cardpic">${p.cow('brown', { scale: 0.3 * a.size })}</div><div>
            <div class="tut-qt__cardhead"><span class="tut-qt__num">${k + 1}</span>${names[k]}</div>
            <div class="tut-qt__genes">${genes}</div>
            <div class="tut-qt__split">${L('genes', 'гены')} ${fmt(a.genes)} · ${L('luck', 'случайность')} ${fmt(luck)}</div></div></div>`;
      };
      plotEl.innerHTML =
        `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="tut-qt__svg">${parts.join('')}</svg>` +
        `<div class="tut-qt__cards">${examples.map(card).join('')}</div>`;
    };

    box.querySelector('[data-qt="roll"]')!.addEventListener('click', () => {
      roll();
      render();
    });
    roll();
    render();
  };
  return { html, mount };
}

/** Example rows for the "Your job" card: what a player's Gene guesses might look like part way through a game. */
const EXAMPLE_GUESSES: readonly { affects: string; effects: readonly [string, string, string, string] }[] = [
  { affects: 'coatColor', effects: ['black', 'brown', 'brown', 'red'] },
  { affects: '', effects: ['', '', '', ''] },
  { affects: 'bodySize', effects: ['1', '0', '0', '-1'] },
  { affects: 'none', effects: ['', '', '', ''] },
  { affects: 'calfSurvival', effects: ['normal', 'normal', 'lethal', 'normal'] },
  { affects: 'milkInterval', effects: ['1', '', '-1', '0'] },
];

/** A page of the field notebook's Gene guesses, filled in with the example rows (for looking at, not editing). */
function exampleNotebook(): { html: string; mount: (el: HTMLElement) => void } {
  const id = `tut-nb-${nextSim++}`;
  const options = AFFECTS_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join('');
  const rows = EXAMPLE_GUESSES.map(
    (_, i) => `<tr><th>${i + 1}</th><td><select data-affects tabindex="-1">${options}</select></td>${BASES.map(
      (b) => `<td><select data-effect="${b}" tabindex="-1"></select></td>`,
    ).join('')}</tr>`,
  ).join('');
  const html = `<div class="tut-notebook" id="${id}" aria-hidden="true">
      <div class="tut-notebook__head"><span class="tut-notebook__title">${L('Field notebook', 'Полевой блокнот')}</span><span class="tut-notebook__tab">${L('Gene guesses', 'Догадки о генах')}</span></div>
      <table class="genes__table">
        <thead><tr><th>${L('Locus', 'Поз.')}</th><th>${L('Affects', 'Влияет на')}</th>${BASES.map((b) => `<th>${b}</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="tut-notebook__more">${L(`… and so on, down to position ${NUM_LOCI}`, `… и так далее, до позиции ${NUM_LOCI}`)}</div>
    </div>`;
  const mount = (el: HTMLElement) => {
    const rowsEl = el.querySelectorAll<HTMLTableRowElement>(`#${id} tbody tr`);
    EXAMPLE_GUESSES.forEach((g, i) => {
      const row = rowsEl[i];
      row.querySelector<HTMLSelectElement>('select[data-affects]')!.value = g.affects;
      BASES.forEach((b, k) => fillEffectSelect(row.querySelector<HTMLSelectElement>(`select[data-effect="${b}"]`)!, g.affects, g.effects[k]));
      row.classList.toggle('is-neutral', g.affects === 'none');
      row.classList.toggle('is-set', g.affects !== '');
    });
  };
  return { html, mount };
}

/**
 * The first slide's table: what each base does at a few positions of an example farm. Rows are the bases, columns the positions; a cell shows the base's allele as a picture (a black cow, a
 * skull…) or, at an additive position, the trait's icon and how much one copy adds.
 */
function allelesTable(p: HelpPictures): string {
  const cow = (coat: CoatColor, _what: string) => p.cow(coat, { scale: 0.34, cls: 'tut-at__cow' });
  const add = (key: string, v: string) => `<span class="tut-at__add">${p.icon(key, 18)}<span>${v}</span></span>`;
  const none = '<span class="tut-at__none">—</span>';
  const normal = `<span class="tut-at__normal">${L('normal', 'обычный')}</span>`;
  const skull = `<span>${p.icon('cat-lethal', 20)}</span>`;
  // [gene (position, 1-based), what it does, cells for A, C, G, T]
  const cols: [number, string, [string, string, string, string]][] = [
    [1, L('size', 'вес тела'), [add('cat-size', dec('+0.04×')), add('cat-size', '0'), add('cat-size', dec('−0.03×')), add('cat-size', dec('+0.01×'))]],
    [2, L('coat color', 'масть'), [cow('black', 'black'), cow('brown', 'brown'), cow('brown', 'brown'), cow('red', 'red')]],
    [3, L('nothing', 'ничего'), [none, none, none, none]],
    [5, L('calf survival', 'выживаемость телят'), [normal, normal, skull, normal]],
    [6, L('milk fat', 'жирность молока'), [add('cat-fat', '0'), add('cat-fat', dec('+0.3%')), add('cat-fat', dec('−0.2%')), add('cat-fat', dec('+0.1%'))]],
    [7, L('patches', 'пятнистость'), [cow('black', 'solid'), cow('black-white', 'patches'), cow('black', 'solid'), cow('black-white', 'patches')]],
  ];
  const head = `<tr><th></th>${cols.map(([pos, what]) => `<th>${L('Gene', 'Ген')} ${pos}<div class="tut-at__what">${what}</div></th>`).join('')}</tr>`;
  const rows = BASES.map((b, i) => `<tr><th><span class="tut-base base base--${b}">${b}</span></th>${cols.map((c) => `<td>${c[2][i]}</td>`).join('')}</tr>`).join('');
  return `<div class="hp-box tut-at"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;
}

export function geneticsSteps(p: HelpPictures): TutorialStep[] {
  // small pictures inside a line of text (the help's inline icons)
  const icon = (key: string, w = 18) => p.icon(key, w).replace('class="hp-icon"', 'class="hp-icon hp-inline"');
  const cowIcon = (coat: Parameters<HelpPictures['cow']>[0]) => p.cow(coat, { scale: 0.28, cls: 'hp-inline' });
  const cow = (coat: CoatColor, scale = 0.5, cls = '') => p.cow(coat, { scale, cls });
  const pigmentOf = (a: string, b: string): CoatColor => (a === 'black' || b === 'black' ? 'black' : a === 'brown' || b === 'brown' ? 'brown' : 'red');
  // the simulators' outcomes: tally keys and the bars' labels
  const calfCoat: Record<string, string> = { black: L('black', 'чёрный'), brown: L('brown', 'бурый'), red: L('red', 'рыжий') };
  const SOLID = L('solid', 'сплошной');
  const PATCHES = L('patches', 'пятнистый');
  const STILLBORN = L('stillborn', 'выкидыш');
  const CARRIER = L('carrier', 'носитель');
  const FREE = L('free', 'свободен');

  const inheritance = inheritanceDemo(p);
  const notebook = exampleNotebook();
  const sizes = sizeDemo(p);
  const coinToss = simulator({
    mother: [baseChip('A'), baseChip('G')],
    father: [baseChip('A'), baseChip('G')],
    parents: [cow('brown', 0.6), p.cow('black', { sex: 'male', scale: 0.6 })],
    picture: () => '',
    outcome: (a, b) => (a === b ? `${a}${b}` : [a, b].sort().join('')),
    batch: 20,
    order: ['AA', 'AG', 'GG'],
    hideCalves: true,
  });
  const hiddenRed = simulator({
    mother: [alleleChip('brown'), alleleChip('red')],
    father: [alleleChip('brown'), alleleChip('red')],
    parents: [cow('brown', 0.6), p.cow('brown', { sex: 'male', scale: 0.6 })],
    picture: (a, b) => cow(pigmentOf(a, b), 0.45),
    outcome: (a, b) => calfCoat[pigmentOf(a, b)],
    batch: 20,
    order: [calfCoat.brown, calfCoat.red],
  });
  const patches = simulator({
    mother: [alleleChip('solid'), alleleChip('patches')],
    father: [alleleChip('solid'), alleleChip('patches')],
    parents: [cow('black', 0.6), p.cow('black', { sex: 'male', scale: 0.6 })],
    picture: (a, b) => cow(a === 'solid' || b === 'solid' ? 'black' : 'black-white', 0.45),
    outcome: (a, b) => (a === 'solid' || b === 'solid' ? SOLID : PATCHES),
    batch: 20,
    order: [SOLID, PATCHES],
  });
  const lethal = simulator({
    mother: [alleleChip('normal'), alleleChip('lethal')],
    father: [alleleChip('normal'), alleleChip('lethal')],
    parents: [cow('red-white', 0.6), p.cow('brown', { sex: 'male', scale: 0.6 })],
    picture: (a, b) => (a === 'lethal' && b === 'lethal' ? cow('brown', 0.45, 'is-dead') : cow('brown', 0.45)),
    outcome: (a, b) => (a === 'lethal' && b === 'lethal' ? STILLBORN : a === 'lethal' || b === 'lethal' ? CARRIER : FREE),
    batch: 20,
    order: [FREE, CARRIER, STILLBORN],
  });

  return [
    {
      title: L('Why genetics matters?', 'Зачем нужна генетика?'),
      wide: true,
      text:
        L(
          'The goal of the game is to breed a perfect cow for the Super-Cow Championship. To do it, you will have to guess ' +
            'which genes are responsible for which traits and which versions of these genes (<i>alleles</i>) improve/degrade them. ' +
            'To succeed, you need to understand how genetics works in the game. This is what the first part of the tutorial is about. ' +
            'Although we made some simplifications, the general principles from the game work in real life too.',
          'Цель игры — вывести идеальную корову для конкурса «Пластилиновая Корова». Для этого вам предстоит догадаться, ' +
            'какие гены отвечают за какие признаки и какие варианты этих генов (<i>аллели</i>) их улучшают или ухудшают. ' +
            'Чтобы преуспеть, нужно понимать, как устроена генетика в игровом процессе. Этому и посвящена первая часть обучения. ' +
            'Хоть мы и допустили некоторые упрощения, общие принципы из игры работают и в реальности.',
        ) +
        L(
          `<p>In the game, genes control 6 traits: ${cowIcon('black-white')} coat color, ${icon('cat-milkrate')} milk rate, ` +
            `${icon('cat-fat')} milk quality (fat content), ${icon('cat-size')} body size, ${icon('cat-meat')} meat quality (marbling) ` +
            `and ${icon('cat-lethal')} calf survival.</p>`,
          `<p>В игре гены управляют 6 признаками: ${cowIcon('black-white')} масть, ${icon('cat-milkrate')} удойность, ` +
            `${icon('cat-fat')} качество молока (жирность), ${icon('cat-size')} вес тела, ${icon('cat-meat')} качество мяса (мраморность) ` +
            `и ${icon('cat-lethal')} выживаемость телят.</p>`,
        ) +
        geneCountTable(p, false, true),
    },
    {
      title: L('Genome organization', 'Устройство генома'),
      wide: true,
      text:
        L(
          'Genes are organized into chromosomes. Each animal has two chromosomes, one from mother and one from father. Each ' +
            'chromosome contains the full set of genes, but gene variants (<i>alleles</i>) may differ between the two chromosomes.' +
            `<p>In the game, a gene is a single position, and there are ${NUM_LOCI} of them*. Each gene can have its own variant ` +
            `(allele): ${baseText('A')}, ${baseText('T')}, ${baseText('G')} or ${baseText('C')}.</p>`,
          'Гены расположены на хромосомах. У каждого животного две хромосомы: одна от матери, другая от отца. Каждая ' +
            'хромосома содержит полный набор генов, но варианты генов (<i>аллели</i>) на двух хромосомах могут различаться.' +
            `<p>В игре ген — это одна позиция, и всего их ${NUM_LOCI}*. Каждый ген может иметь свой вариант (аллель): ` +
            `${baseText('A')}, ${baseText('T')}, ${baseText('G')} или ${baseText('C')}.</p>`,
        ) +
        // the calf of the "From parents to calf" card, beside its two chromosomes
        genomeFigure(p.cow('brown-white', { scale: 0.62 })) +
        // the footnote to "15*"
        L(
          '<p class="tut-footnote">*In reality, animals have tens of thousands of genes, and each of them is made of thousands of positions.</p>',
          '<p class="tut-footnote">*В реальности у животных десятки тысяч генов и каждый состоит из тысяч позиций.</p>',
        ),
    },
    {
      title: L('From parents to calf', 'От родителей к телёнку'),
      wide: true,
      text:
        L(
          'Each parent passes one of its two chromosomes on to the calf, but first the chromosomes are cut at one random point and swap ends ' +
            `(<i>recombination</i>). Then, rarely (${pct(MUTATION_RATE)} per position), an allele mutates into another one.`,
          'Каждый родитель передаёт телёнку одну из двух своих хромосом, но сначала хромосомы разрезаются в одной случайной точке и обмениваются ' +
            `концами (<i>рекомбинация</i>). Затем происходят мутации (вероятность ${pct(MUTATION_RATE)} на позицию).`,
        ) +
        inheritance.html +
        L(
          `<p class="hp-cap">Neighbouring positions almost always stay on the same piece (<i>linkage</i>): they are split only when the cut ` +
            `falls exactly between them, 1 time in ${NUM_LOCI - 1}. Positions far apart are split much more often.</p>`,
          `<p class="hp-cap">Аллели в соседних позициях почти всегда остаются вместе при рекомбинации (<i>сцепление</i>): их может разделить только разрез ` +
            `точно между ними, что происходит в 1 случае из ${NUM_LOCI - 1}. Далёкие друг от друга позиции разделяются гораздо чаще.</p>`,
        ),
      mount: inheritance.mount,
    },
    {
      title: L('Gene inheritance', 'Наследование генов'),
      wide: true,
      text:
        L(
          `Here is one gene. In both the mother and the father it comes in two variants: alleles ${baseText('A')} and ${baseText('G')}. Every calf gets one allele from ` +
            `each parent at random. Press Breed a few times and watch the outcomes: about a quarter of the calves are ${baseText('AA')}, half ` +
            `are ${baseText('AG')} and a quarter are ${baseText('GG')}. ${baseText('AG')} is twice as common because it comes about in two ways: ${baseText('A')} from the mother and ${baseText('G')} from ` +
            'the father, or the other way around.',
          `Рассмотрим один ген. И у матери, и у отца он представлен двумя вариантами — аллели ${baseText('A')} и ${baseText('G')}. Каждый телёнок получает от каждого родителя ` +
            `по одному случайному аллелю. Нажмите кнопку несколько раз и посмотрите на результат: примерно четверть телят — ${baseText('AA')}, половина — ` +
            `${baseText('AG')} и четверть — ${baseText('GG')}. ${baseText('AG')} встречается вдвое чаще, потому что получается двумя способами: ${baseText('A')} от матери и ${baseText('G')} от ` +
            'отца или наоборот.',
        ) +
        coinToss.html,
      mount: coinToss.mount,
    },
    {
      title: L('Rules for specific traits', 'Правила для разных признаков'),
      wide: true,
      text:
        L(
          `So, each gene is responsible for one breeding trait (or none) and each allele (${baseText('A')}, ${baseText('T')}, ` +
            `${baseText('G')}, ${baseText('C')}) has its own effect.`,
          `Итак, каждый ген отвечает за один селекционный признак (или ни за какой), и у каждого аллеля (${baseText('A')}, ${baseText('T')}, ` +
            `${baseText('G')}, ${baseText('C')}) есть свой эффект.`,
        ) +
        allelesTable(p),
    },
    {
      title: L('Coat color: black/brown/red', 'Масть: чёрная/бурая/рыжая'),
      wide: true,
      text:
        // as the help's Coat color tab explains it
        '<div class="tut-side"><div>' +
        L(
          'The color of the coat is determined by three genes.<p><b>Pigment gene</b> is one of them, it has four alleles: ' +
            'brown (2 alleles), black (1 allele), and red (1 allele). These alleles are not ' +
            'equal: a "black" allele overpowers the other two (is <i>dominant</i>), and "brown" alleles overpower a "red" allele. ' +
            'A "red" allele is overpowered by both "black" and "brown" alleles (is <i>recessive</i>). It means that one "black" ' +
            'allele is always enough for a black coat, while for a red coat both alleles at the position must be "red".</p>',
          'Масть определяется тремя генами.<p>Один из них — это <b>ген пигмента</b>, у него четыре аллеля: бурый (2 аллеля), ' +
            'чёрный (1) и рыжий (1).</p>',
        ) +
        '</div>' +
        `<div class="hp-box tut-small">
          ${genotypeRow('black', 'brown', cow('black'), L('brown hidden', 'бурый скрыт'))}
          ${genotypeRow('brown', 'red', cow('brown'), L('red hidden', 'рыжий скрыт'))}
          ${genotypeRow('red', 'red', cow('red'), L('red', 'рыжая'))}
        </div></div>` +
        L(
          '<p>Below, both parents are brown, but each hides a red allele. Breed some calves: about 1 in 4 gets red from both parents and is red; the rest are brown.</p>',
          '<p>Ниже оба родителя бурые, но каждый несёт рыжий аллель. Выведите телят: примерно каждый четвёртый получит рыжий аллель от обоих и будет рыжим.</p>',
        ) +
        hiddenRed.html,
      mount: hiddenRed.mount,
    },
    {
      title: L('Patches and white', 'Пятна и белая масть'),
      wide: true,
      text:
        L(
          'There are two more coat genes.' +
            '<p><b>Spotting gene</b> determines whether an animal has patches. It has four alleles: 2 "solid" and 2 "patches". ' +
            'Solid allele is dominant over patches, so an animal needs two patches alleles to get patches.</p>' +
            '<p><b>White gene</b> controls whether an animal will be white. It has one rare dominant allele that makes the whole ' +
            'coat white and hides the pigment gene completely (<i>epistasis</i>), and three recessive non-white alleles. ' +
            'Therefore a white animal can carry black, brown or red without showing it. A white animal with patches gets black patches.</p>',
          'Есть ещё два гена масти.' +
            '<p><b>Ген пятнистости</b> определяет, будут ли у животного пятна. У него четыре аллеля: 2 «сплошных» и 2 «пятнистых». ' +
            '«Сплошной» аллель доминирует над «пятнистым», поэтому чтобы быть пятнистым, животному нужны два «пятнистых» аллеля.</p>' +
            '<p><b>Ген белой масти</b> определяет, будет ли животное белым. У него есть один редкий доминантный аллель, который делает всю ' +
            'шкуру белой и полностью маскирует ген пигмента (<i>эпистаз</i>), и три рецессивных не-белых аллеля. Поэтому белое ' +
            'животное может иметь «чёрный», «бурый» или «рыжий» аллели, но по цвету его шкуры этого не будет заметно. На пятна ' +
            'этот ген никак не влияет: на белой корове с двумя аллелями пятнистости будут чёрные пятна.</p>',
        ) +
        patches.html,
      mount: patches.mount,
    },
    {
      title: L('Lethal genes', 'Летальные гены'),
      wide: true,
      text:
        '<div class="tut-side"><div>' +
        L(
          `The genome has ${LETHAL_GENES} genes with lethal alleles. These lethal alleles do nothing when present ` +
            'in one copy (<i>carriers</i> look perfectly healthy) but a calf is stillborn if it gets a lethal allele from both parents at ' +
            'the same position. So only two <i>carriers</i> of the ' +
            'same lethal gene can lose a calf to it: 1 calf in 4. Below, both parents carry one lethal allele at the same position: ' +
            'breed some calves and watch how many are stillborn.',
          `В геноме ${LETHAL_GENES} ${plural(LETHAL_GENES, 'ген', 'гена', 'генов')} с летальными аллелями. Одна копия такого аллеля ` +
            'безвредна (<i>носители</i> выглядят здоровыми), но телёнок, получивший по летальному аллелю от каждого родителя, ' +
            'погибает (выкидыш). Так что потерять телёнка могут только два носителя летального аллеля одного и того же гена: ' +
            'примерно каждое четвёртое их скрещивание закончится выкидышем. Ниже оба родителя такие: ' +
            'выведите телят и посмотрите, сколько будет выкидышей.',
        ) +
        '</div>' +
        `<div class="tut-compact">${lethalSquare(p)}</div></div>` +
        lethal.html,
      mount: lethal.mount,
    },
    {
      title: L('Additive traits', 'Количественные признаки'),
      wide: true,
      text:
        L(
          `Milk rate ${icon('cat-milkrate')}, milk fat ${icon('cat-fat')}, body size ${icon('cat-size')} and meat quality ${icon('cat-meat')} ` +
            'genes work differently: many positions each add a little, and there is no dominance (<i>additive</i> traits). At such a position each allele has ' +
            'its own effect, and every copy counts, i.e. two copies of a good allele add twice as much as one.',
          `Гены удойности ${icon('cat-milkrate')}, жирности молока ${icon('cat-fat')}, веса тела ${icon('cat-size')} и качества мяса ${icon('cat-meat')} ` +
            'устроены иначе: на признак влияет несколько генов, каждый с малым эффектом, без доминирования (<i>количественные</i> признаки). В таких генах у каждого ' +
            'аллеля свой эффект, хороший или плохой. Важно и их количество: две копии хорошего аллеля приводят к вдвое лучшим ' +
            'результатам, чем одна.',
        ) +
        copiesBars(false, true) +
        L(
          '<p>What you see in an additive trait is genes + randomness (how well the animal was raised, fed as a calf…). ' +
            'The trait\'s heritability is how much of the differences between animals comes ' +
            `from the genes vs randomness: about ${pct(HERITABILITY.bodySize)} for size, ${pct(HERITABILITY.milkQuality)} ` +
            `for milk fat, only ${pct(HERITABILITY.milkInterval)} for milk rate.</p>`,
          '<p>Значение количественного признака зависит от генов и случайных факторов среды (как животное растили, как кормили ' +
            'телёнком…). Наследуемость признака — это то, насколько различия между ' +
            `животными объясняются генами, а не случайностью: около ${pct(HERITABILITY.bodySize)} для веса тела, ${pct(HERITABILITY.milkQuality)} ` +
            `для жирности молока и всего ${pct(HERITABILITY.milkInterval)} для удойности.</p>`,
        ) +
        luckBars([L('Cow #1', 'Корова №1'), L('Cow #2 (same genes)', 'Корова №2 (те же гены)')]),
    },
    {
      title: L('Example: body size', 'Пример: вес тела'),
      wide: true,
      text:
        L(
          'Here you can see a simulation with 3 genes determining body size, each with their own effect. Most animals end up ' +
            'near average; best animals have good alleles and are lucky.',
          'Для примера представим, что вес тела определяют 3 гена, у каждого свой эффект. Большинство коров получаются близкими ' +
            'к среднему; у лучших и аллели хорошие, и везение на их стороне.',
        ) +
        sizes.html,
      mount: sizes.mount,
    },
    {
      title: L('Playing the game', 'Как играть'),
      wide: true,
      text:
        L(
          'Now you know how genetics works in the game! Your goal as a breeder is to identify which genes are ' +
            'responsible for which traits and, furthermore, which versions of the genes (alleles) improve the traits. Then you ' +
            'can breed animals that have "good" alleles at important positions.' +
            '<p>Part 3 of the tutorial will teach you the basic techniques of how to do it. Briefly, breeding gives you new allele ' +
            'combinations; the DNA lab reads the genomes; a data analyst helps to analyse the data. Write what you learn in the ' +
            `notebook\'s ${icon('notebook')} Gene guesses. Part way through a game it might look like this:</p>`,
          'Теперь вы знаете, как устроена генетика в игре! Ваша цель как селекционера — выяснить, какие гены отвечают ' +
            'за какие признаки и, более того, какие варианты генов (аллели) эти признаки улучшают. Тогда вы сможете выводить ' +
            'животных с «хорошими» аллелями в важных позициях.' +
            '<p>С основными приёмами генетической дедукции можно ознакомиться в части 3 обучения. Вкратце: скрещивание даёт новые сочетания аллелей, ДНК-лаборатория ' +
            'читает геномы, а аналитик помогает разобраться в данных. Записывайте всё, что узнали, в блокнот ' +
            `${icon('notebook')} на вкладку «Догадки о генах». В середине игры она может выглядеть так:</p>`,
        ) +
        notebook.html,
      mount: notebook.mount,
    },
  ];
}
