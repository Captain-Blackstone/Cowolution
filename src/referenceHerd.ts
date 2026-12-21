import type { GeneticArchitecture } from './genetics/architecture';
import type { Genotype } from './genetics/genome';
import { Rng } from './genetics/rng';
import { TRAITS, type Phenotype } from './genetics/traits';
import { L } from './lang';
import type { Sex } from './objects/Animal';

/**
 * The M.Sc. level's head start: the supervisor's records of the best animals of the university herd. Their whole
 * genomes are read, and their traits measured (body size and meat quality; milk fat and milk rate for the cows),
 * so they are in the DNA lab, the association plots and the analyst's office from day one. They are only records:
 * the animals stay at the university.
 */
export interface ReferenceAnimal {
  readonly id: number;
  readonly sex: Sex;
  /** Which of REFERENCE_NAMES (for its sex) it is called, so the name reads right in either language. */
  readonly name: number;
  readonly genotype: Genotype;
  /** What it is like, luck included (as measured). */
  readonly phenotype: Phenotype;
}

const COWS = 6;
const BULLS = 4;
/** The best are picked from this many university animals of each sex (founder-like, like the market's). */
const POOL = 300;
/** Their ids start far above any the farm will reach, so they never meet a farm animal's. */
const FIRST_ID = 1_000_001;

/** The id of the k-th institute animal (0-based): the M.Sc. level's, or the guessing tutorial's (tutorial/demoHerd.ts). */
export function referenceId(k: number): number {
  return FIRST_ID + k;
}

/** Names by sex, in order (the M.Sc. level uses the first 6 and 4; the guessing tutorial's herd may need up to 7 of one). */
const REFERENCE_NAMES: Readonly<Record<Sex, readonly string[]>> = {
  female: [
    L('Clover', 'Зорька'),
    L('Buttercup', 'Милка'),
    L('Rosie', 'Маруся'),
    L('Maple', 'Дуняша'),
    L('Honey', 'Звёздочка'),
    L('Poppy', 'Ласточка'),
    L('Bluebell', 'Малинка'),
    L('Willow', 'Фиалка'),
    L('Pearl', 'Вишня'),
    L('Ivy', 'Ягодка'),
  ],
  male: [
    L('Duke', 'Буян'),
    L('Samson', 'Байкал'),
    L('Bruno', 'Атаман'),
    L('Hercules', 'Богатырь'),
    L('Baron', 'Гром'),
    L('Atlas', 'Казбек'),
    L('Thor', 'Буран'),
    L('Rocky', 'Орлик'),
    L('Victor', 'Витязь'),
    L('Titan', 'Ураган'),
  ],
};

/** A reference animal's name in the current language. */
export function referenceName(a: ReferenceAnimal): string {
  return REFERENCE_NAMES[a.sex][a.name] ?? L(`Animal #${a.id}`, `Животное №${a.id}`);
}

/**
 * How good an animal is at each additive trait: how far its value lies above the founders' median, in steps from the
 * median to the founders' high end (about 2.5 founder SDs; for milk rate, shorter intervals are better).
 */
function merits(p: Phenotype): number[] {
  const out: number[] = [];
  for (const t of TRAITS) {
    if (t.kind !== 'quantitative') continue;
    const tf = (v: number) => (t.interpolation === 'log' ? Math.log(v) : v);
    const [, median, high] = t.founders;
    out.push((tf(p[t.id]) - tf(median)) / (tf(high) - tf(median)));
  }
  return out;
}

/**
 * The M.Sc. level's reference animals for a farm: the 6 best cows and 4 best bulls of a few hundred founder-like
 * university animals each (above the founders' median in every additive trait, and the best of those overall).
 * They come from their own random stream, so the farm itself (its market, events…) is the same as on the other
 * levels with the same seed.
 */
export function referenceHerd(genetics: GeneticArchitecture, seed: number): ReferenceAnimal[] {
  const rng = new Rng((seed ^ 0x9e3779b9) >>> 0);
  // a university animal's genes and luck don't depend on its sex: each sex has its own pool to pick the best from
  const best = (n: number) =>
    Array.from({ length: POOL }, () => {
      const genotype = genetics.randomGenotype(rng);
      const phenotype = genetics.express(genotype, genetics.rollEnvironment(rng));
      const m = merits(phenotype);
      return { genotype, phenotype, allGood: m.every((x) => x > 0), total: m.reduce((sum, x) => sum + x, 0) };
    })
      // good at everything (above the founders' median in every trait) first, then the best in all of them together
      .sort((a, b) => Number(b.allGood) - Number(a.allGood) || b.total - a.total)
      .slice(0, n);
  const cows = best(COWS).map((a, i) => ({ sex: 'female' as const, name: i, genotype: a.genotype, phenotype: a.phenotype }));
  const bulls = best(BULLS).map((a, i) => ({ sex: 'male' as const, name: i, genotype: a.genotype, phenotype: a.phenotype }));
  return [...cows, ...bulls].map((a, k) => ({ id: referenceId(k), ...a }));
}
