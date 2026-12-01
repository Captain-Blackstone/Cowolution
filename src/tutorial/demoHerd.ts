import type { GeneticArchitecture } from '../genetics/architecture';
import { BASES, NUM_LOCI, type Base, type Genotype } from '../genetics/genome';
import { breed } from '../genetics/inheritance';
import type { Rng } from '../genetics/rng';
import type { Phenotype } from '../genetics/traits';
import type { Sex } from '../objects/Animal';

/**
 * The "previous owner's herd" for the guessing tutorial: two generations of real animals made with this
 * farm's own genetics — founders and their calves, every one fully sequenced — plus the breeding history,
 * stillbirths included. It is rerolled until each lesson can actually be seen in the data:
 *  - coat color: a few red animals (two copies of the red base at the pigment position);
 *  - calf survival: stillbirths from two or more pairs, all pointing to one lethal position and no other;
 *  - an additive trait: a body-size base whose copies clearly go with bigger (or smaller) animals.
 */

export interface DemoAnimal {
  readonly name: string;
  readonly sex: Sex;
  readonly genotype: Genotype;
  readonly phenotype: Phenotype;
}

/** A mating in the old herd (animal indices); `calf` is null for a stillbirth. */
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
   * animals bigger. `sex` is the group whose plot shows it best (the association view plots each sex alone).
   */
  readonly size: { readonly locus: number; readonly base: Base; readonly up: boolean; readonly sex: Sex; readonly r: number };
}

export interface DemoHerd {
  readonly animals: readonly DemoAnimal[];
  readonly crossings: readonly DemoCrossing[];
  readonly lessons: DemoLessons;
  /** Every lesson check passed (false only for the fallback herd). */
  readonly verified: boolean;
}

const COW_NAMES = [
  'Bess', 'Clover', 'Ivy', 'Juniper', 'Mabel', 'Nettie', 'Pearl', 'Poppy', 'Rosie', 'Tilly', 'Willow', 'Buttercup',
  'Hazel', 'Maple', 'Olive', 'Pansy', 'Ruby', 'Sage', 'Thistle', 'Violet', 'Winnie', 'Acorn', 'Barley', 'Bramble',
  'Fern', 'Honey', 'Lark', 'Moss', 'Nutmeg', 'Primrose', 'Saffron', 'Tansy',
];
const BULL_NAMES = [
  'Angus', 'Bruno', 'Duke', 'Ferdinand', 'Gus', 'Hector', 'Jasper', 'Max', 'Ozzy', 'Rufus', 'Samson', 'Thor', 'Boris',
  'Cedric', 'Dexter', 'Hugo', 'Otis', 'Remus', 'Toby', 'Walter', 'Basil', 'Monty',
];

const FOUNDER_COWS = 8;
const FOUNDER_BULLS = 6;
/** Matings per founder cow that isn't one of the carrier pairs. */
const MATINGS = 3;

export function makeDemoHerd(arch: GeneticArchitecture, rng: Rng): DemoHerd {
  let fallback: DemoHerd | null = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    const herd = attemptHerd(arch, rng);
    if (!herd) continue;
    if (herd.ok) return { ...herd.herd, verified: true };
    fallback ??= herd.herd;
  }
  // Every check failing 300 times is practically impossible; use the last herd that had all the parts.
  if (fallback) return fallback;
  throw new Error('Could not make a demo herd');
}

function attemptHerd(arch: GeneticArchitecture, rng: Rng): { herd: DemoHerd; ok: boolean } | null {
  const loci = arch.loci;
  const pigment = loci.findIndex((l) => l.role === 'coat-pigment');
  const lethalLoci = arch.lethalLoci;
  const lethal = lethalLoci[rng.int(0, lethalLoci.length - 1)];
  const symbolBase = (locus: number, symbol: string) => BASES.filter((b) => loci[locus].alleles![b] === symbol);
  const lethalBase = symbolBase(lethal, 'l')[0];

  // Founders: free of every lethal gene, except two cows and two bulls that carry the chosen one.
  const clean = (g: Genotype): Genotype => {
    const fix = (c: readonly Base[]) =>
      c.map((b, i) => (lethalLoci.includes(i) && loci[i].alleles![b] === 'l' ? rng.pick(symbolBase(i, '+')) : b));
    return [fix(g[0]), fix(g[1])];
  };
  const animals: DemoAnimal[] = [];
  const names = { female: [...COW_NAMES], male: [...BULL_NAMES] };
  const nameFor = (sex: Sex) => {
    const list = names[sex];
    return list.length ? list.splice(rng.int(0, list.length - 1), 1)[0] : `${sex === 'female' ? 'Cow' : 'Bull'} ${animals.length + 1}`;
  };
  const add = (sex: Sex, genotype: Genotype): number => {
    animals.push({ name: nameFor(sex), sex, genotype, phenotype: arch.express(genotype, arch.rollEnvironment(rng)) });
    return animals.length - 1;
  };
  const cows: number[] = [];
  const bulls: number[] = [];
  for (let k = 0; k < FOUNDER_COWS + FOUNDER_BULLS; k++) {
    const sex: Sex = k < FOUNDER_COWS ? 'female' : 'male';
    let g = clean(arch.randomGenotype(rng));
    const carrier = sex === 'female' ? k < 2 : k < FOUNDER_COWS + 2;
    if (carrier) g = arch.makeCarrier(g, lethal, rng);
    (sex === 'female' ? cows : bulls).push(add(sex, g));
  }

  // Matings. The two carrier pairs go on until each has had a stillbirth and two live calves.
  const crossings: DemoCrossing[] = [];
  const mate = (mother: number, father: number): boolean => {
    const { genotype } = breed(animals[mother].genotype, animals[father].genotype, rng);
    const sex: Sex = rng.next() < 0.5 ? 'female' : 'male';
    if (arch.isLethal(genotype)) {
      crossings.push({ mother, father, calf: null, stillborn: sex });
      return false;
    }
    crossings.push({ mother, father, calf: add(sex, genotype) });
    return true;
  };
  for (let k = 0; k < 2; k++) {
    let dead = 0;
    let alive = 0;
    for (let n = 0; n < 10 && (dead < 1 || alive < 2); n++) (mate(cows[k], bulls[k]) ? alive++ : dead++);
    if (!dead) return null;
  }
  for (const cow of cows.slice(2)) {
    for (let n = 0; n < MATINGS; n++) mate(cow, bulls[rng.int(2, bulls.length - 1)]);
  }

  // --- Lesson 1: red coats ---
  const red = symbolBase(pigment, 'e')[0];
  const nRed = animals.filter((a) => a.phenotype.coatColor.startsWith('red')).length;
  const redCarriers = animals.filter((a) => {
    const pair = [a.genotype[0][pigment], a.genotype[1][pigment]];
    return pair.filter((b) => b === red).length === 1;
  }).length;

  // --- Lesson 2: stillbirths point to one position only ---
  const pairs = new Map<string, { mother: number; father: number }>();
  for (const c of crossings) if (c.stillborn) pairs.set(`${c.mother}-${c.father}`, { mother: c.mother, father: c.father });
  const safe = provenSafe(animals);
  const suspectEverywhere = [...Array(NUM_LOCI).keys()].filter((l) =>
    [...pairs.values()].every((p) => isSuspect(animals[p.mother].genotype, animals[p.father].genotype, l, safe[l])),
  );
  const lethalOk = pairs.size >= 2 && suspectEverywhere.length === 1 && suspectEverywhere[0] === lethal;

  // --- Lesson 3: a body-size base that shows in the plots ---
  const size = bestSizeBase(arch, animals);

  const herd: DemoHerd = {
    verified: false,
    animals,
    crossings,
    lessons: {
      pigment: { locus: pigment, red, black: symbolBase(pigment, 'ED')[0], brown: symbolBase(pigment, 'E+') },
      lethal: { locus: lethal, base: lethalBase },
      size: size ?? { locus: arch.lociFor('bodySize')[0], base: 'A', up: true, sex: 'female', r: 0 },
    },
  };
  const ok = nRed >= 3 && redCarriers >= 4 && lethalOk && size !== null && Math.abs(size.r) >= 0.45;
  return { herd, ok };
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
 * The body-size base whose copies go most clearly with size in one sex's plot (as the association view
 * draws it: size as % of average against 0, 1 or 2 copies), among bases whose true effect points the same
 * way and that enough animals carry and lack.
 */
function bestSizeBase(arch: GeneticArchitecture, animals: readonly DemoAnimal[]): DemoLessons['size'] | null {
  let best: DemoLessons['size'] | null = null;
  for (const locus of arch.lociFor('bodySize')) {
    const effects = arch.loci[locus].effects;
    const mean = BASES.reduce((s, b) => s + effects[b], 0) / BASES.length;
    for (const base of BASES) {
      for (const sex of ['female', 'male'] as const) {
        const group = animals.filter((a) => a.sex === sex);
        const xs = group.map((a) => (a.genotype[0][locus] === base ? 1 : 0) + (a.genotype[1][locus] === base ? 1 : 0));
        const ys = group.map((a) => a.phenotype.bodySize * 100);
        const carriers = xs.filter((x) => x > 0).length;
        if (carriers < 4 || group.length - carriers < 4) continue;
        const r = correlation(xs, ys);
        const up = effects[base] > mean;
        if (r > 0 !== up) continue;
        if (!best || Math.abs(r) > Math.abs(best.r)) best = { locus, base, up, sex, r };
      }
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
