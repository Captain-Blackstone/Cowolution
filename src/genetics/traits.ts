import { L } from '../lang';

/**
 * Heritable traits. To add a trait, add an entry here (and handle it where the
 * phenotype is used); the genetic architecture picks it up automatically.
 */

interface TraitBase {
  readonly id: string;
  readonly label: string;
  /** One-letter tag used in the debug genotype view. */
  readonly abbr: string;
  /** Very short name for narrow table headers. */
  readonly short: string;
}

/**
 * Discrete trait set by a few genes with dominance and masking (Mendelian);
 * see genetics/coat.ts for the rules.
 */
export interface MendelianTraitDef extends TraitBase {
  readonly kind: 'mendelian';
  readonly categories: readonly string[];
}

/**
 * Continuous trait. The score (genes + luck) is measured against the founder
 * population: `founders` are the values at 2.5 founder SDs below the mean, at
 * the mean, and 2.5 SDs above (so founders span roughly the first to the last).
 * `best` is the value of the best possible genotype (with average luck), which
 * lies well beyond the founders — room for breeding. In between, values are
 * interpolated; beyond, extrapolated and kept within `limits`.
 */
export interface QuantitativeTraitDef extends TraitBase {
  readonly kind: 'quantitative';
  readonly founders: readonly [low: number, median: number, high: number];
  readonly best: number;
  readonly limits: readonly [number, number];
  /** 'log' interpolates geometrically, which suits rates and durations. */
  readonly interpolation: 'linear' | 'log';
  readonly unit: string;
}

export type TraitDef = MendelianTraitDef | QuantitativeTraitDef;

export const TRAITS = [
  {
    kind: 'mendelian',
    id: 'coatColor',
    label: L('Coat color', 'Масть'),
    abbr: 'C',
    short: L('Coat', 'Масть'),
    categories: ['white', 'white-black', 'black', 'black-white', 'brown', 'brown-white', 'red', 'red-white'],
  },
  {
    kind: 'quantitative',
    id: 'milkInterval',
    label: L('Milk interval', 'Удойность'),
    abbr: 'M',
    short: L('Milk rate', 'Удойн.'),
    // Founders: one bottle per 2 min (worst) … 1 per min (typical) … 1 per 25 s;
    // the best genotype: 1 per 8 s.
    founders: [120_000, 60_000, 25_000],
    best: 8_000,
    limits: [5_000, 240_000],
    interpolation: 'log',
    unit: 'ms',
  },
  {
    kind: 'quantitative',
    id: 'milkQuality',
    label: L('Milk fat', 'Жирность молока'),
    abbr: 'Q',
    short: L('Milk fat', 'Жирность'),
    // Quality score out of 100 (shown to the player as fat content, 1–5%: see milkFat in products.ts):
    // founders ~10 … 30 … 50 (1.0 … 2.0 … 3.0% fat); the best genotype ~95 (5%).
    founders: [10, 30, 50],
    best: 95,
    limits: [1, 100],
    interpolation: 'linear',
    unit: '/100',
  },
  {
    kind: 'quantitative',
    id: 'bodySize',
    label: L('Body size', 'Вес тела'),
    abbr: 'S',
    short: L('Size', 'Вес тела'),
    // Size relative to an average animal: affects how big it looks, how much
    // meat it gives and how fast it gets hungry.
    founders: [0.8, 1, 1.15],
    best: 1.4,
    limits: [0.6, 1.5],
    interpolation: 'linear',
    unit: '×',
  },
  {
    kind: 'quantitative',
    id: 'meatQuality',
    label: L('Meat quality', 'Качество мяса'),
    abbr: 'F', // F for flesh (M is taken by milk interval)
    short: L('Meat Q', 'Мясо'),
    founders: [10, 30, 50],
    best: 95,
    limits: [1, 100],
    interpolation: 'linear',
    unit: '/100',
  },
] as const satisfies readonly TraitDef[];

/**
 * Heritability (h²) of each additive trait: the share of the differences
 * between animals that comes from their genes. The rest is lasting luck from
 * how each animal was raised, so the best-looking animal is not always the
 * best breeder.
 */
export const HERITABILITY = {
  milkInterval: 0.6,
  milkQuality: 0.7,
  bodySize: 0.8,
  meatQuality: 0.65,
} as const;

/**
 * The heritabilities the game started with. Rolling a farm's genetics (which effects a trait gets, see
 * GeneticArchitecture.random) still measures against these, so every seed — saved games, the guessing
 * tutorial's fixed farm — keeps exactly the same genes; HERITABILITY only sets how much luck adds.
 */
export const ROLL_HERITABILITY = {
  milkInterval: 0.4,
  milkQuality: 0.5,
  bodySize: 0.6,
  meatQuality: 0.45,
} as const;

type AnyTrait = (typeof TRAITS)[number];
export type TraitId = AnyTrait['id'];
type TraitOf<K extends TraitId> = Extract<AnyTrait, { id: K }>;

/** Category name (string literal union) for Mendelian traits, number otherwise. */
export type TraitValue<K extends TraitId> =
  TraitOf<K> extends MendelianTraitDef ? TraitOf<K>['categories'][number] : number;

/** The observable characteristics of an animal. */
export type Phenotype = { readonly [K in TraitId]: TraitValue<K> };

export type CoatColor = TraitValue<'coatColor'>;
