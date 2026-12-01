import { COAT_ALLELES, coatFromAlleles, LETHAL_ALLELES, LETHAL_GENES, type CoatGene } from './coat';
import { BASES, NUM_LOCI, type Base, type Chromosome, type Genotype } from './genome';
import type { Rng } from './rng';
import { HERITABILITY, ROLL_HERITABILITY, TRAITS, type Phenotype, type QuantitativeTraitDef, type TraitId } from './traits';

/** Chance that a locus not needed for any gene is neutral. */
const NEUTRAL_LOCUS_PROBABILITY = 0.3;
/**
 * Founder frequencies of the four bases at an additive locus, from the base
 * with the biggest effect to the smallest: good bases are rare, so founders
 * sit well below what the best genotype can do.
 */
export const ADDITIVE_FREQUENCIES = [0.03, 0.12, 0.35, 0.5];
/** Founder SDs at which a trait's `founders` low / high values sit. */
const FOUNDER_SPAN_SD = 2.5;
/**
 * Each additive trait's effects are rerolled until the best genotype lies at
 * least this many founder SDs above the founder mean, so there is always plenty
 * to breed for beyond the founders.
 */
const TARGET_BEST_SD = 4;
/** Fallback if no reroll reaches the target: the best genotype counts as this far out. */
const MIN_BEST_SD = 3.5;

/**
 * An animal's lasting non-genetic luck for each additive trait (how well it was
 * raised, fed as a calf…), in standard deviations; rolled once at birth.
 */
export type Environment = Readonly<Partial<Record<TraitId, number>>>;

/** What a locus does. */
export type LocusRole = 'neutral' | 'additive' | 'coat-pigment' | 'coat-spotting' | 'coat-white' | 'lethal';

export interface LocusSpec {
  readonly role: LocusRole;
  /** The trait it affects: an additive trait, 'coatColor' for coat genes, or null (neutral, lethal). */
  readonly trait: TraitId | null;
  /** Additive effect of carrying each base here (one copy); 0 unless the role is 'additive'. */
  readonly effects: Readonly<Record<Base, number>>;
  /** Allele symbol of each base, for Mendelian loci (coat genes and the lethal gene); null otherwise. */
  readonly alleles: Readonly<Record<Base, string>> | null;
  /** Share of each base among founders and animals bought at the market. */
  readonly frequencies: Readonly<Record<Base, number>>;
}

type QuantTrait = Extract<(typeof TRAITS)[number], QuantitativeTraitDef>;
const QUANT_TRAITS = TRAITS.filter((t): t is QuantTrait => t.kind === 'quantitative');
const COAT_ROLE: Record<CoatGene, LocusRole> = { pigment: 'coat-pigment', spotting: 'coat-spotting', white: 'coat-white' };
const UNIFORM = Object.fromEntries(BASES.map((b) => [b, 1 / BASES.length])) as Record<Base, number>;

/**
 * Maps genotypes to phenotypes. Rolled randomly once per game:
 * - Coat color is Mendelian: three loci (pigment, spotting, dominant white) with
 *   dominance and masking; which base is which allele is random (genetics/coat.ts).
 * - LETHAL_GENES loci each carry a recessive lethal allele: two copies at any of
 *   them and the calf is stillborn.
 * - Milk rate, milk quality, body size and meat quality are additive (polygenic):
 *   each base at their loci adds a random amount, summed over both chromosomes;
 *   the sum plus a lasting random environmental effect (rolled at birth, sized
 *   so that genes explain HERITABILITY of the variation) is turned into a
 *   value by how many founder SDs it lies from the founder mean, anchored so
 *   that the best possible genotype gets the trait's `best` value.
 * - Every locus affects at most one trait; the rest are neutral.
 * - Founders draw bases with per-locus frequencies (rare white and lethal alleles,
 *   rare good bases at additive loci).
 */
export class GeneticArchitecture {
  private constructor(
    readonly loci: readonly LocusSpec[],
    /** Founder mean and SD of the score (genes + environment), and the best genetic score, per additive trait. */
    private readonly scales: Readonly<Partial<Record<TraitId, TraitScale>>>,
    /** Standard deviation of the environmental effect per additive trait, in score units. */
    private readonly envSd: Readonly<Partial<Record<TraitId, number>>>,
  ) {}

  static random(rng: Rng): GeneticArchitecture {
    const order = rng.shuffle([...Array(NUM_LOCI).keys()]);
    const specs: (LocusSpec | null)[] = Array(NUM_LOCI).fill(null);
    let next = 0;

    // Mendelian genes first: three coat genes and the lethal gene.
    for (const gene of ['pigment', 'spotting', 'white'] as const) {
      specs[order[next++]] = mendelianLocus(rng, COAT_ROLE[gene], 'coatColor', COAT_ALLELES[gene]);
    }
    for (let i = 0; i < LETHAL_GENES; i++) specs[order[next++]] = mendelianLocus(rng, 'lethal', null, LETHAL_ALLELES);

    // Each additive trait gets at least one locus; the rest are additive or neutral.
    const additive = (trait: TraitId): LocusSpec => {
      const scale = 0.3 + rng.next() * 1.2; // some loci matter more than others
      const effects = Object.fromEntries(BASES.map((b) => [b, rng.normal() * scale])) as Record<Base, number>;
      const ranked = [...BASES].sort((a, b) => effects[b] - effects[a]);
      const frequencies = Object.fromEntries(ranked.map((b, i) => [b, ADDITIVE_FREQUENCIES[i]])) as Record<Base, number>;
      return { role: 'additive', trait, effects, alleles: null, frequencies };
    };
    for (const t of QUANT_TRAITS) specs[order[next++]] = additive(t.id);
    for (const locus of order.slice(next)) {
      specs[locus] =
        rng.next() < NEUTRAL_LOCUS_PROBABILITY
          ? { role: 'neutral', trait: null, effects: zeroEffects(), alleles: null, frequencies: UNIFORM }
          : additive(rng.pick(QUANT_TRAITS).id);
    }
    const loci = specs as LocusSpec[];

    // Founder statistics, computed exactly from the base frequencies; luck gets
    // the spread that gives each trait its heritability: h² = Var(G) / (Var(G) + Var(E)).
    // A trait whose best genotype is too close to the founders gets new effects.
    const envSd: Partial<Record<TraitId, number>> = {};
    const scales: Partial<Record<TraitId, TraitScale>> = {};
    for (const t of QUANT_TRAITS) {
      const key = t.id as keyof typeof HERITABILITY;
      const own = loci.flatMap((l, i) => (l.trait === t.id ? [i] : []));
      // Choosing the effects measures against the original heritability (ROLL_HERITABILITY), so a seed always
      // gives the same genes; the trait's real heritability then sets the luck and the scale.
      let best: { bestZ: number; specs: LocusSpec[] } | null = null;
      for (let attempt = 0; attempt < 500; attempt++) {
        const tried = attempt === 0 ? own.map((i) => loci[i]) : own.map(() => additive(t.id));
        const st = foundersOf(tried, ROLL_HERITABILITY[key]);
        if (!best || st.bestZ > best.bestZ) best = { bestZ: st.bestZ, specs: tried };
        if (st.bestZ >= TARGET_BEST_SD) break;
      }
      own.forEach((i, k) => (loci[i] = best!.specs[k]));
      const st = foundersOf(best!.specs, HERITABILITY[key]);
      envSd[t.id] = st.envSd;
      scales[t.id] = { mean: st.mean, sd: st.sd, best: st.best };
    }

    return new GeneticArchitecture(loci, scales, envSd);
  }

  /** A random founder-like genotype (per-locus allele frequencies), never a lethal one. */
  randomGenotype(rng: Rng): Genotype {
    for (;;) {
      const g = sampleGenotype(this.loci, rng);
      if (!this.isLethal(g)) return g;
    }
  }

  /** The loci of the lethal genes (0-based). */
  get lethalLoci(): number[] {
    return this.loci.flatMap((l, i) => (l.role === 'lethal' ? [i] : []));
  }

  /** How many copies of the lethal allele the genotype carries at lethal locus `i` (0, 1 or 2). */
  lethalCopies(genotype: Genotype, i: number): number {
    const a = this.loci[i].alleles!;
    return (a[genotype[0][i]] === 'l' ? 1 : 0) + (a[genotype[1][i]] === 'l' ? 1 : 0);
  }

  /** The same genotype with one copy of the lethal allele at lethal locus `i`, on a random chromosome (a carrier). */
  makeCarrier(genotype: Genotype, i: number, rng: Rng): Genotype {
    if (this.lethalCopies(genotype, i) > 0) return genotype;
    const a = this.loci[i].alleles!;
    const lethalBase = BASES.find((b) => a[b] === 'l')!;
    const side = rng.next() < 0.5 ? 0 : 1;
    const swap = (c: Chromosome): Chromosome => c.map((b, j) => (j === i ? lethalBase : b));
    return side === 0 ? [swap(genotype[0]), genotype[1]] : [genotype[0], swap(genotype[1])];
  }

  /** A newborn's lasting environmental luck: one random draw per additive trait. */
  rollEnvironment(rng: Rng): Environment {
    return Object.fromEntries(QUANT_TRAITS.map((t) => [t.id, rng.normal()]));
  }

  /** Two copies of the lethal allele at any lethal gene: the calf would be stillborn. */
  isLethal(genotype: Genotype): boolean {
    return this.lethalLoci.some((i) => this.lethalCopies(genotype, i) === 2);
  }

  /** The two allele symbols an animal carries at a Mendelian locus. */
  allelesAt(locus: number, genotype: Genotype): [string, string] {
    const a = this.loci[locus].alleles!;
    return [a[genotype[0][locus]], a[genotype[1][locus]]];
  }

  /** Raw additive score of a quantitative trait. */
  score(trait: TraitId, genotype: Genotype): number {
    return scoreWith(this.loci, trait, genotype);
  }

  /** How many founder SDs a score lies above the founder mean. Additive traits only. */
  zScore(trait: TraitId, score: number): number {
    const s = this.scales[trait];
    return s ? (score - s.mean) / s.sd : 0;
  }

  /** The best possible genetic score of a trait, in founder SDs above the founder mean. */
  bestZ(trait: TraitId): number {
    const s = this.scales[trait];
    return s ? Math.max(MIN_BEST_SD, (s.best - s.mean) / s.sd) : MIN_BEST_SD;
  }

  /**
   * The animal's traits. With `env` (rolled at birth) this is what it really is
   * like; without, its genetic value: what it would be with average luck.
   */
  express(genotype: Genotype, env: Environment = {}): Phenotype {
    const result: Record<string, string | number> = {};
    const at = (role: LocusRole) => this.allelesAt(this.loci.findIndex((l) => l.role === role), genotype);
    for (const trait of TRAITS) {
      if (trait.kind === 'mendelian') {
        result[trait.id] = coatFromAlleles(at('coat-pigment'), at('coat-spotting'), at('coat-white'));
      } else {
        const score = this.score(trait.id, genotype) + (env[trait.id] ?? 0) * (this.envSd[trait.id] ?? 0);
        result[trait.id] = valueAt(trait, this.zScore(trait.id, score), this.bestZ(trait.id));
      }
    }
    return result as Phenotype;
  }

  /** Loci affecting a given trait (0-based). */
  lociFor(trait: TraitId): number[] {
    return this.loci.flatMap((l, i) => (l.trait === trait ? [i] : []));
  }
}

/** A Mendelian locus: bases shuffled onto the given alleles, with their founder frequencies. */
function mendelianLocus(
  rng: Rng,
  role: LocusRole,
  trait: TraitId | null,
  alleles: readonly { symbol: string; bases: number; frequency: number }[],
): LocusSpec {
  const bases = rng.shuffle([...BASES]);
  const symbolOf = {} as Record<Base, string>;
  const frequencies = {} as Record<Base, number>;
  let k = 0;
  for (const a of alleles) {
    for (let n = 0; n < a.bases; n++) {
      symbolOf[bases[k]] = a.symbol;
      frequencies[bases[k]] = a.frequency;
      k++;
    }
  }
  return { role, trait, effects: zeroEffects(), alleles: symbolOf, frequencies };
}

function zeroEffects(): Record<Base, number> {
  return Object.fromEntries(BASES.map((b) => [b, 0])) as Record<Base, number>;
}

function sampleChromosome(loci: readonly LocusSpec[], rng: Rng): Chromosome {
  return loci.map((l) => {
    let r = rng.next();
    for (const b of BASES) {
      r -= l.frequencies[b];
      if (r < 0) return b;
    }
    return BASES[BASES.length - 1];
  });
}

function sampleGenotype(loci: readonly LocusSpec[], rng: Rng): Genotype {
  return [sampleChromosome(loci, rng), sampleChromosome(loci, rng)];
}

function scoreWith(loci: readonly LocusSpec[], trait: TraitId, [c1, c2]: Genotype): number {
  let s = 0;
  for (let i = 0; i < loci.length; i++) {
    if (loci[i].role === 'additive' && loci[i].trait === trait) s += loci[i].effects[c1[i]] + loci[i].effects[c2[i]];
  }
  return s;
}

/**
 * Exact founder statistics of a trait from its loci: mean and SD of the score
 * (genes + luck), the environmental SD, and the best genetic score.
 */
function foundersOf(loci: readonly LocusSpec[], h2: number) {
  let mean = 0;
  let varG = 0;
  let best = 0;
  for (const l of loci) {
    const mu = BASES.reduce((a, b) => a + l.frequencies[b] * l.effects[b], 0);
    const v = BASES.reduce((a, b) => a + l.frequencies[b] * (l.effects[b] - mu) ** 2, 0);
    mean += 2 * mu; // two chromosomes, drawn independently
    varG += 2 * v;
    best += 2 * Math.max(...BASES.map((b) => l.effects[b]));
  }
  const envSd = Math.sqrt(varG * ((1 - h2) / h2));
  const sd = Math.sqrt(varG / h2) || 1;
  return { mean, sd, envSd, best, bestZ: (best - mean) / sd };
}

interface TraitScale {
  readonly mean: number;
  readonly sd: number;
  readonly best: number;
}

/**
 * The value at `z` founder SDs from the founder mean: piecewise linear through
 * (−2.5, low), (0, median), (+2.5, high) and (bestZ, best) — in log space for
 * 'log' traits — extrapolated beyond the ends and kept within the limits.
 */
function valueAt(trait: QuantitativeTraitDef, z: number, bestZ: number): number {
  const log = trait.interpolation === 'log';
  const tf = (v: number) => (log ? Math.log(v) : v);
  const [low, median, high] = trait.founders;
  const xs = [-FOUNDER_SPAN_SD, 0, FOUNDER_SPAN_SD, Math.max(bestZ, FOUNDER_SPAN_SD + 0.5)];
  const ys = [low, median, high, trait.best].map(tf);
  const seg = z <= xs[1] ? 0 : z <= xs[2] ? 1 : 2;
  const y = ys[seg] + ((ys[seg + 1] - ys[seg]) * (z - xs[seg])) / (xs[seg + 1] - xs[seg]);
  const v = log ? Math.exp(y) : y;
  const [a, b] = trait.limits;
  return Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
}

