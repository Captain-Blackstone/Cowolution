import type { GeneticArchitecture, LocusRole } from './genetics/architecture';
import { BASES } from './genetics/genome';
import { effectOptions, type LocusGuess } from './guesses';
import { L, RU } from './lang';

/** What publishing a paper costs. */
export const PUBLISH_COST = 300;

/**
 * At an additive locus, a base whose effect is this close to the average of the
 * four bases (as a share of the spread between the best and the worst base)
 * counts as "about no effect": any mark (+, − or 0) is accepted for it.
 */
const NEUTRAL_SHARE = 0.1;

/** One published paper (about one position) and the referees' verdict. */
export interface Publication {
  readonly date: string;
  /** The position (0-based). */
  readonly locus: number;
  /** What the paper said the position affects (an `affects` value). */
  readonly affects: string;
  readonly correct: boolean;
}

/** The hidden role behind each Mendelian "Affects" choice, and how each allele is named in the guesses. */
const MENDELIAN: Record<string, { role: LocusRole; names: Record<string, string> }> = {
  coatColor: { role: 'coat-pigment', names: { ED: 'black', 'E+': 'brown', e: 'red' } },
  coatSpotting: { role: 'coat-spotting', names: { S: 'solid', s: 'patches' } },
  coatWhite: { role: 'coat-white', names: { W: 'white', w: 'colored' } },
  calfSurvival: { role: 'lethal', names: { l: 'lethal', '+': 'normal' } },
};

/** What a position really affects, as an `affects` value (the B.Sc. level knows it from the start). */
export function trueAffects(arch: GeneticArchitecture, i: number): string {
  const locus = arch.loci[i];
  if (locus.role === 'neutral') return 'none';
  if (locus.role === 'additive') return locus.trait!;
  return Object.keys(MENDELIAN).find((k) => MENDELIAN[k].role === locus.role)!;
}

/** Why a guess can't be published yet, or null if it can: it must say what the position affects and, unless that is nothing, what every base does there. */
export function cannotPublish(guess: Readonly<LocusGuess>): string | null {
  if (guess.affects === '') return L('Say first what this position affects (or that it does nothing).', 'Сначала укажите, на что влияет эта позиция (или что ни на что).');
  const options = effectOptions(guess.affects).filter((o) => o.value !== '');
  if (options.length === 0) return null; // "Nothing": no bases to fill in
  const missing = BASES.filter((b) => !options.some((o) => o.value === guess.effects[b]));
  if (missing.length === 0) return null;
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(', ')} ${L('and', 'и')} ${missing[missing.length - 1]}`;
  if (RU) return `Перед публикацией выберите, что делает здесь каждый нуклеотид: у ${list} всё ещё «?».`;
  return `Choose what every base does here before publishing: ${list} ${missing.length === 1 ? 'is' : 'are'} still "?".`;
}


/**
 * Whether the player's guess about one position is right: it affects what they
 * say (or nothing), and every base has the right effect there — the right
 * allele for coat and lethal genes; for additive traits just the direction
 * (+ / −; ++ counts as +), with any mark accepted for a base whose effect is
 * about average. (A guess with a "?" on any base can't be published: see cannotPublish.)
 */
export function guessIsCorrect(arch: GeneticArchitecture, guess: Readonly<LocusGuess>, i: number): boolean {
  const locus = arch.loci[i];
  if (guess.affects === 'none') return locus.role === 'neutral';
  const mendel = MENDELIAN[guess.affects];
  if (mendel) {
    return locus.role === mendel.role && BASES.every((b) => guess.effects[b] === mendel.names[locus.alleles![b]]);
  }
  if (locus.role !== 'additive' || locus.trait !== guess.affects) return false;
  const effects = BASES.map((b) => locus.effects[b]);
  const mean = effects.reduce((a, x) => a + x, 0) / effects.length;
  const spread = Math.max(...effects) - Math.min(...effects);
  return BASES.every((b) => {
    const mark = guess.effects[b];
    if (mark === '') return false;
    const dev = locus.effects[b] - mean;
    if (Math.abs(dev) <= NEUTRAL_SHARE * spread) return true;
    return Math.sign(Number(mark)) === Math.sign(dev);
  });
}
