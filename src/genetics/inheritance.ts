import { BASES, NUM_LOCI, type Base, type Chromosome, type Genotype } from './genome';
import type { Rng } from './rng';

/** Chance that each site (locus) of an inherited chromosome mutates. */
export const MUTATION_RATE = 0.05;

/** A point mutation that happened while making a calf. */
export interface Mutation {
  /** 0 = chromosome from the mother, 1 = from the father. */
  readonly chromosome: 0 | 1;
  /** 0-based locus. */
  readonly locus: number;
  readonly from: Base;
  readonly to: Base;
}

/**
 * One crossover between a parent's two homologous chromosomes at a random
 * gap between adjacent loci; returns both recombinant chromosomes.
 */
export function recombine([a, b]: Genotype, rng: Rng): [Chromosome, Chromosome] {
  const cut = rng.int(1, NUM_LOCI - 1); // loci [0, cut) swap with [cut, end)
  return [
    [...a.slice(0, cut), ...b.slice(cut)],
    [...b.slice(0, cut), ...a.slice(cut)],
  ];
}

/**
 * Each site independently mutates with probability `rate` to one of the
 * three other bases (chosen uniformly).
 */
export function mutate(
  chromosome: Chromosome,
  rng: Rng,
  rate = MUTATION_RATE,
): { chromosome: Chromosome; changes: { locus: number; from: Base; to: Base }[] } {
  const changes: { locus: number; from: Base; to: Base }[] = [];
  const result = chromosome.map((base, locus) => {
    if (rng.next() >= rate) return base;
    const to = rng.pick(BASES.filter((b) => b !== base));
    changes.push({ locus, from: base, to });
    return to;
  });
  return { chromosome: result, changes };
}

/** The chromosome a parent passes on: recombine, pick one at random, then mutate. */
export function gamete(parent: Genotype, rng: Rng) {
  return mutate(rng.pick(recombine(parent, rng)), rng);
}

/** Offspring genotype (one chromosome from each parent) and the mutations it carries. */
export function breed(mother: Genotype, father: Genotype, rng: Rng): { genotype: Genotype; mutations: Mutation[] } {
  const fromMother = gamete(mother, rng);
  const fromFather = gamete(father, rng);
  return {
    genotype: [fromMother.chromosome, fromFather.chromosome],
    mutations: [
      ...fromMother.changes.map((c) => ({ chromosome: 0 as const, ...c })),
      ...fromFather.changes.map((c) => ({ chromosome: 1 as const, ...c })),
    ],
  };
}
