import type { GeneticArchitecture } from '../genetics/architecture';
import { BASES, NUM_LOCI, type Base, type Genotype } from '../genetics/genome';
import type { Phenotype } from '../genetics/traits';
import type { Sex } from '../objects/Animal';

/**
 * The institute's animals for the guessing tutorial: 10 of them, as the M.Sc. level gives (referenceHerd.ts), set by
 * hand for the tutorial's farm (GUESSING_SEED in parts.ts: its genetics put the coat pigment at position 13 — A red,
 * G black, T and C brown —, a lethal gene with the lethal G at position 9, and body-size genes at positions 4 and 8)
 * so that every lesson reads cleanly:
 *  - coat color: three red animals (AA at position 13), four red carriers, no white animal; position 13 is the only one
 *    where every red animal has one base twice and no black or brown animal has it twice;
 *  - calf survival: two carrier pairs (each parent has one lethal G at position 9), each with a stillbirth and two live
 *    calves; position 9 is the only one where both pairs share a base that no living animal has twice;
 *  - body size: more copies of G at position 8 go with smaller animals (r² ≈ 0.92); position 4 is the same in everyone,
 *    and no other position's plot comes close (r² ≤ 0.27).
 * Six founders and four of their calves; a calf's chromosomes are its parents' (one of them recombined), with no
 * mutations. Only in the tutorial do they come with their breeding history. The lessons are checked again when the
 * herd is made (a change to how a farm's genetics are rolled would break them: then the herd has to be made anew).
 */

export interface DemoAnimal {
  readonly sex: Sex;
  readonly genotype: Genotype;
  readonly phenotype: Phenotype;
}

/** A mating in the herd's records (animal indices); `calf` is null for a stillbirth. */
export interface DemoCrossing {
  readonly mother: number;
  readonly father: number;
  readonly calf: number | null;
  readonly stillborn?: Sex;
}

export interface DemoLessons {
  /** The pigment position and its bases: two copies of `red` make a red animal. */
  readonly pigment: { readonly locus: number; readonly red: Base; readonly black: Base; readonly brown: readonly Base[] };
  /** The lethal position behind the stillbirths, and its lethal base. */
  readonly lethal: { readonly locus: number; readonly base: Base };
  /**
   * A body-size position with a base that clearly goes with size in the data: `up` true if its copies make
   * animals bigger (in the association plot, cows and bulls together).
   */
  readonly size: { readonly locus: number; readonly base: Base; readonly up: boolean; readonly r: number };
}

export interface DemoHerd {
  readonly animals: readonly DemoAnimal[];
  readonly crossings: readonly DemoCrossing[];
  readonly lessons: DemoLessons;
  /** Every lesson check passed (false only if the farm's genetics no longer fit the herd). */
  readonly verified: boolean;
}

/**
 * The animals: the founders (the two carrier pairs' cows and bulls, then one more cow and bull), then the calves. Each
 * animal's two chromosomes, positions 1–15 left to right, and its luck in body size (founder SDs; nothing else has any).
 */
const HERD: readonly { readonly sex: Sex; readonly chromosomes: readonly [string, string]; readonly luck: number }[] = [
  { sex: 'female', chromosomes: ['CGAAGGCGGGCCATT', 'AGCAGTCCTCTTGAA'], luck: 0.3 }, // 0: black-white, carries red; carrier pair 1
  { sex: 'female', chromosomes: ['CCCAGGCGGCGTATG', 'AGAAGACGACTTATG'], luck: -0.2 }, // 1: red-white; carrier pair 2
  { sex: 'female', chromosomes: ['ATAATGCCTATTGTA', 'CCAAGACCACCCGTG'], luck: 0.15 }, // 2: black-white
  { sex: 'male', chromosomes: ['AATACTCCGGGTAAT', 'CTAATAGCCTGATAA'], luck: -0.3 }, // 3: brown, carries red; carrier pair 1
  { sex: 'male', chromosomes: ['ATCAAAGGGAGAAAT', 'ACTACACCAACACGG'], luck: 0.1 }, // 4: brown, carries red; carrier pair 2
  { sex: 'male', chromosomes: ['ACTAAACGTGTAGGT', 'CGAATTCGAAGCCAA'], luck: 0.35 }, // 5: black
  { sex: 'female', chromosomes: ['AGCAGTCCTCCCATT', 'AATACTCCGGGTAAT'], luck: -0.15 }, // 6: red, calf of 0 × 3
  { sex: 'male', chromosomes: ['CGAAGGCGGGTTGAA', 'CTAATAGCCTGATAA'], luck: 0.25 }, // 7: black-white, calf of 0 × 3
  { sex: 'female', chromosomes: ['AGAAGACGACTTATG', 'ACTACACCAACACGG'], luck: -0.35 }, // 8: brown, calf of 1 × 4
  { sex: 'male', chromosomes: ['AGAAGACGACTTATG', 'ATCAAAGGGAGAAAT'], luck: 0.05 }, // 9: red, calf of 1 × 4
];

/** Their breeding history (only in the tutorial): each carrier pair had two live calves and a stillbirth. */
const CROSSINGS: readonly DemoCrossing[] = [
  { mother: 0, father: 3, calf: 6 },
  { mother: 0, father: 3, calf: null, stillborn: 'male' },
  { mother: 0, father: 3, calf: 7 },
  { mother: 1, father: 4, calf: 8 },
  { mother: 1, father: 4, calf: null, stillborn: 'female' },
  { mother: 1, father: 4, calf: 9 },
];

/** How clearly the body-size base has to go with size (correlation in the plot). */
const MIN_SIZE_R = 0.6;

export function makeDemoHerd(arch: GeneticArchitecture): DemoHerd {
  const animals: DemoAnimal[] = HERD.map((h) => {
    const genotype: Genotype = [h.chromosomes[0].split('') as Base[], h.chromosomes[1].split('') as Base[]];
    return { sex: h.sex, genotype, phenotype: arch.express(genotype, { bodySize: h.luck }) };
  });
  const loci = arch.loci;
  const symbolBase = (locus: number, symbol: string) => BASES.filter((b) => loci[locus].alleles?.[b] === symbol);

  // --- Lesson 1: red coats ---
  const pigment = loci.findIndex((l) => l.role === 'coat-pigment');
  const red = symbolBase(pigment, 'e')[0];
  const isRed = (a: DemoAnimal) => a.phenotype.coatColor.startsWith('red');
  const reds = animals.filter(isRed);
  const redCarriers = animals.filter((a) => [a.genotype[0][pigment], a.genotype[1][pigment]].filter((b) => b === red).length === 1);
  // the tutorial's rule for finding it: every red animal has one base twice there, and no black or brown animal has it
  // twice (white ones don't count) — it has to single out the pigment position
  const coloured = animals.filter((a) => !isRed(a) && !a.phenotype.coatColor.startsWith('white'));
  const twice = (a: DemoAnimal, l: number, b: Base) => a.genotype[0][l] === b && a.genotype[1][l] === b;
  const redRule = [...Array(NUM_LOCI).keys()].filter((l) =>
    BASES.some((b) => reds.every((a) => twice(a, l, b)) && coloured.every((a) => !twice(a, l, b))),
  );
  const redOk = reds.length >= 3 && redCarriers.length >= 4 && redRule.length === 1 && redRule[0] === pigment;

  // --- Lesson 2: the stillbirths point to one lethal position only ---
  const pairs = new Map<string, { mother: number; father: number }>();
  for (const c of CROSSINGS) if (c.stillborn) pairs.set(`${c.mother}-${c.father}`, { mother: c.mother, father: c.father });
  const safe = provenSafe(animals);
  const suspectEverywhere = [...Array(NUM_LOCI).keys()].filter((l) =>
    [...pairs.values()].every((p) => isSuspect(animals[p.mother].genotype, animals[p.father].genotype, l, safe[l])),
  );
  const lethal = suspectEverywhere[0] ?? arch.lethalLoci[0];
  const lethalOk =
    pairs.size >= 2 && suspectEverywhere.length === 1 && loci[lethal].role === 'lethal' && !animals.some((a) => arch.isLethal(a.genotype));

  // --- Lesson 3: a body-size base that shows in the plots ---
  const size = bestSizeBase(arch, animals);

  return {
    animals,
    crossings: CROSSINGS,
    lessons: {
      pigment: { locus: pigment, red, black: symbolBase(pigment, 'ED')[0], brown: symbolBase(pigment, 'E+') },
      lethal: { locus: lethal, base: symbolBase(lethal, 'l')[0] ?? 'A' },
      size: size ?? { locus: arch.lociFor('bodySize')[0], base: 'A', up: true, r: 0 },
    },
    verified: redOk && lethalOk && size !== null && Math.abs(size.r) >= MIN_SIZE_R,
  };
}

/** Per position, the bases some animal (all were born alive) carries twice: those can't be lethal there. */
function provenSafe(animals: readonly DemoAnimal[]): Set<Base>[] {
  const safe = Array.from({ length: NUM_LOCI }, () => new Set<Base>());
  for (const a of animals) for (let l = 0; l < NUM_LOCI; l++) if (a.genotype[0][l] === a.genotype[1][l]) safe[l].add(a.genotype[0][l]);
  return safe;
}

/** The Stillborns tab's rule: both parents carry a base there that no living animal carries twice. */
function isSuspect(m: Genotype, f: Genotype, l: number, safe: Set<Base>): boolean {
  const mb = [m[0][l], m[1][l]];
  const fb = [f[0][l], f[1][l]];
  return BASES.some((b) => mb.includes(b) && fb.includes(b) && !safe.has(b));
}

/**
 * The body-size base whose copies go most clearly with size in the plot (as the association view draws it: size as %
 * of average for its sex, cows and bulls together, against 0, 1 or 2 copies), among bases whose true effect points the
 * same way and that enough animals carry and lack.
 */
function bestSizeBase(arch: GeneticArchitecture, animals: readonly DemoAnimal[]): DemoLessons['size'] | null {
  let best: DemoLessons['size'] | null = null;
  for (const locus of arch.lociFor('bodySize')) {
    const effects = arch.loci[locus].effects;
    const mean = BASES.reduce((s, b) => s + effects[b], 0) / BASES.length;
    for (const base of BASES) {
      const xs = animals.map((a) => (a.genotype[0][locus] === base ? 1 : 0) + (a.genotype[1][locus] === base ? 1 : 0));
      const ys = animals.map((a) => a.phenotype.bodySize * 100);
      const carriers = xs.filter((x) => x > 0).length;
      if (carriers < 3 || animals.length - carriers < 3) continue;
      const r = correlation(xs, ys);
      const up = effects[base] > mean;
      if (r > 0 !== up) continue;
      if (!best || Math.abs(r) > Math.abs(best.r)) best = { locus, base, up, r };
    }
  }
  return best;
}

function correlation(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}
