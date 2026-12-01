import { L } from '../lang';
import type { CoatColor } from './traits';

/**
 * Coat color is Mendelian: three genes (loci) with dominance and masking.
 *
 *  Pigment ("extension"):  ED (black)  >  E+ (brown)  >  e (red)      dominance order
 *  Spotting:               S (solid)   >  s (white patches)           s is recessive
 *  Dominant white:         W (all white) masks the other two genes    epistasis
 *
 * Which base plays which allele, and where these loci sit on the chromosome,
 * is rolled at random for every game.
 */
export type CoatGene = 'pigment' | 'spotting' | 'white';

/** Alleles of each coat gene, how many of the four bases carry each, and their share among founders. */
export const COAT_ALLELES: Record<CoatGene, readonly { symbol: string; bases: number; frequency: number }[]> = {
  // Black ~36%, brown ~55%, red ~9% among founders (before white masking).
  pigment: [
    { symbol: 'ED', bases: 1, frequency: 0.2 },
    { symbol: 'E+', bases: 2, frequency: 0.25 }, // per base
    { symbol: 'e', bases: 1, frequency: 0.3 },
  ],
  // Solid ~75%, patches ~25%.
  spotting: [
    { symbol: 'S', bases: 2, frequency: 0.25 },
    { symbol: 's', bases: 2, frequency: 0.25 },
  ],
  // All white ~15%.
  white: [
    { symbol: 'W', bases: 1, frequency: 0.08 },
    { symbol: 'w', bases: 3, frequency: 0.92 / 3 },
  ],
};

/** The coat produced by the alleles an animal carries at the three coat genes. */
export function coatFromAlleles(pigment: readonly string[], spotting: readonly string[], white: readonly string[]): CoatColor {
  const patched = !spotting.includes('S');
  // White masks the pigment gene; a white animal with the patches pattern gets black patches.
  if (white.includes('W')) return patched ? 'white-black' : 'white';
  const color = pigment.includes('ED') ? 'black' : pigment.includes('E+') ? 'brown' : 'red';
  return patched ? (`${color}-white` as CoatColor) : color;
}

/**
 * Human-readable coat name: the body color first, then the patches. Coat keys
 * read the same way ("black-white" = black body with white patches).
 */
const COAT_LABELS: Record<CoatColor, string> = {
  white: L('white', 'белая'),
  'white-black': L('white, black patches', 'белая с чёрными пятнами'),
  black: L('black', 'чёрная'),
  'black-white': L('black, white patches', 'чёрная с белыми пятнами'),
  brown: L('brown', 'бурая'),
  'brown-white': L('brown, white patches', 'бурая с белыми пятнами'),
  red: L('red', 'рыжая'),
  'red-white': L('red, white patches', 'рыжая с белыми пятнами'),
};

export function coatLabel(coat: CoatColor): string {
  return COAT_LABELS[coat];
}

/** The coat's main (body) color. */
export function coatMainColor(coat: CoatColor): 'white' | 'black' | 'brown' | 'red' {
  return coat.split('-')[0] as 'white' | 'black' | 'brown' | 'red';
}

/** Whether the coat has patches. */
export function coatIsPatched(coat: CoatColor): boolean {
  return coat.includes('-');
}

/** How many recessive lethal genes the genome has (each at its own position). */
export const LETHAL_GENES = 3;

/** A recessive lethal gene: two copies of `l` and the calf is stillborn. */
export const LETHAL_ALLELES = [
  { symbol: 'l', bases: 1, frequency: 0.15 }, // ~25% of founders are carriers
  { symbol: '+', bases: 3, frequency: 0.85 / 3 },
] as const;
