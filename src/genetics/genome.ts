import type { Rng } from './rng';

export const BASES = ['A', 'C', 'G', 'T'] as const;
export type Base = (typeof BASES)[number];

/** Loci on the single chromosome pair. */
export const NUM_LOCI = 15;

/** One chromosome: the base present at each locus. */
export type Chromosome = readonly Base[];

/** Diploid genotype: one pair of homologous chromosomes. */
export type Genotype = readonly [Chromosome, Chromosome];

export function randomChromosome(rng: Rng): Chromosome {
  return Array.from({ length: NUM_LOCI }, () => rng.pick(BASES));
}

export function randomGenotype(rng: Rng): Genotype {
  return [randomChromosome(rng), randomChromosome(rng)];
}
