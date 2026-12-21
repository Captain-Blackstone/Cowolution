import { BASES, NUM_LOCI, type Base } from './genetics/genome';
import { TRAITS } from './genetics/traits';
import { L } from './lang';

/**
 * The player's guess about one locus. The notebook's Gene guesses tab holds
 * the player's current knowledge.
 */
export interface LocusGuess {
  /** What it affects (see AFFECTS_OPTIONS): a trait, 'none' (does nothing) or '' (not sure yet). */
  affects: string;
  /** Structured effect of each base, from `effectOptions(affects)`; '' = not sure. */
  effects: Record<Base, string>;
  /** Free-text note on each base. */
  alleles: Record<Base, string>;
  notes: string;
}

/** Additive traits the player can assign loci to (value = trait id). */
export const QUANT_GUESS_TRAITS = TRAITS.filter((t) => t.kind === 'quantitative').map((t) => t.id);

/**
 * Choices for "what does this locus affect", in display order: one for every
 * kind of locus the game has (see LocusRole in genetics/architecture.ts) —
 * the three coat genes, each additive trait, the lethal gene, and neutral.
 * Labels describe what the player can see, not the hidden mechanism.
 */
export const AFFECTS_OPTIONS: { value: string; label: string; short: string }[] = [
  { value: '', label: '?', short: '?' },
  { value: 'coatColor', label: L('Coat color', 'Масть'), short: L('Color', 'Масть') },
  { value: 'coatSpotting', label: L('Coat patches', 'Пятнистость'), short: L('Patches', 'Пятна') },
  { value: 'coatWhite', label: L('All-white coat', 'Белая'), short: L('White', 'Белая') },
  ...TRAITS.filter((t) => t.kind === 'quantitative').map((t) => ({
    value: t.id,
    label: t.id === 'milkInterval' ? L('Milk rate', 'Удойность') : t.label,
    short: t.id === 'milkInterval' ? L('Milk rate', 'Удойн.') : t.id === 'bodySize' ? L('Size', 'Вес т.') : t.short,
  })),
  { value: 'calfSurvival', label: L('Calf survival', 'Выживаемость'), short: L('Survival', 'Выжив.') },
  { value: 'none', label: L('Nothing', 'Ничего'), short: '—' },
];

/** Player-facing name of what a locus affects. */
export function affectsLabel(affects: string): string {
  return AFFECTS_OPTIONS.find((o) => o.value === affects)?.label ?? '?';
}

const QUANT_EFFECTS = [
  { value: '', label: '?' },
  { value: '1', label: '+' },
  { value: '0', label: '0' },
  { value: '-1', label: '−' },
];

/** Older games also had ++ and −− (2 and −2): they count as + and −. */
const OLD_EFFECTS: Record<string, string> = { '2': '1', '-2': '-1' };
const currentEffects = (effects: Readonly<Record<Base, string>>): Record<Base, string> =>
  Object.fromEntries(BASES.map((b) => [b, OLD_EFFECTS[effects[b]] ?? effects[b]])) as Record<Base, string>;

/**
 * What a base can do at a locus that affects `affects` — the dropdown choices
 * for each base. Coat genes and the lethal gene use allele names; additive
 * traits use +, 0 and − (whether one copy raises or lowers the trait).
 */
export function effectOptions(affects: string): { value: string; label: string }[] {
  switch (affects) {
    case 'coatColor':
      return [
        { value: '', label: '?' },
        { value: 'black', label: L('black', 'чёрная') },
        { value: 'brown', label: L('brown', 'бурая') },
        { value: 'red', label: L('red', 'рыжая') },
      ];
    case 'coatSpotting':
      return [
        { value: '', label: '?' },
        { value: 'solid', label: L('solid', 'сплошная') },
        { value: 'patches', label: L('patches', 'пятнистый') },
      ];
    case 'coatWhite':
      return [
        { value: '', label: '?' },
        { value: 'white', label: L('white', 'белая') },
        { value: 'colored', label: L('not white', 'не белая') },
      ];
    case 'calfSurvival':
      return [
        { value: '', label: '?' },
        { value: 'normal', label: L('normal', 'норма') },
        { value: 'lethal', label: L('lethal', 'летальный') },
      ];
    case '':
    case 'none':
      return [];
    default:
      return QUANT_EFFECTS; // additive traits
  }
}

const emptyBases = (): Record<Base, string> => Object.fromEntries(BASES.map((b) => [b, ''])) as Record<Base, string>;

export function emptyGuess(): LocusGuess {
  return { affects: '', effects: emptyBases(), alleles: emptyBases(), notes: '' };
}

export function cloneGuess(g: Readonly<LocusGuess>): LocusGuess {
  return { affects: g.affects, effects: currentEffects(g.effects), alleles: { ...g.alleles }, notes: g.notes };
}

/** Special alleles there is only one of at a locus ("affects:effect"), and what the other bases then are. */
const ONLY_ONE: Record<string, string> = { 'coatWhite:white': 'colored', 'calfSurvival:lethal': 'normal' };

/** Applies an edit to a guess (switching what it affects drops effects that no longer fit). */
export function applyChange(g: LocusGuess, change: GuessChange): void {
  if (change.affects !== undefined && change.affects !== g.affects) {
    g.affects = change.affects;
    const valid = new Set(effectOptions(g.affects).map((o) => o.value));
    for (const b of BASES) if (!valid.has(g.effects[b])) g.effects[b] = '';
  }
  if (change.base && change.effect !== undefined) {
    g.effects[change.base] = change.effect;
    // the all-white and lethal genes have a single special allele: naming it makes every other base the plain one
    const plain = ONLY_ONE[`${g.affects}:${change.effect}`];
    if (plain) for (const b of BASES) if (b !== change.base) g.effects[b] = plain;
  }
  if (change.base && change.allele !== undefined) g.alleles[change.base] = change.allele;
  if (change.notes !== undefined) g.notes = change.notes;
}

export interface GuessChange {
  affects?: string;
  base?: Base;
  /** New structured effect of `base`. */
  effect?: string;
  /** New free-text note on `base`. */
  allele?: string;
  notes?: string;
}

/**
 * The player's hypotheses about every locus — the notebook's Gene guesses tab.
 * This is the player's "current knowledge" (shown in the DNA lab, the office and when sequencing). The
 * sequencing results keep their own drafts and only write here on export.
 */
export class GeneGuesses {
  private readonly loci: LocusGuess[] = Array.from({ length: NUM_LOCI }, emptyGuess);
  private readonly listeners = new Set<(locus: number, source: unknown) => void>();
  /** On the B.Sc. level, what each position affects is known: set once, and no edit changes it. */
  private fixed: readonly string[] | null = null;

  get(locus: number): Readonly<LocusGuess> {
    return this.loci[locus];
  }

  all(): readonly Readonly<LocusGuess>[] {
    return this.loci;
  }

  /** Fills in what every position affects (an `affects` value per position) and keeps it so (the B.Sc. level). */
  fixAffects(affects: readonly string[]): void {
    this.fixed = affects;
    affects.forEach((a, locus) => {
      applyChange(this.loci[locus], { affects: a });
      this.emit(locus, undefined);
    });
  }

  /** What a position is known to affect (the B.Sc. level), or null when the player has to find out. */
  known(locus: number): string | null {
    return this.fixed?.[locus] ?? null;
  }

  /**
   * Changes a guess and tells everyone listening. `source` identifies who made
   * the change, so that view can skip re-rendering what the player is typing.
   */
  update(locus: number, change: GuessChange, source?: unknown): void {
    applyChange(this.loci[locus], this.fixed ? { ...change, affects: undefined } : change);
    this.emit(locus, source);
  }

  /** Replaces a whole locus guess (e.g. exported from the sequencing results). */
  set(locus: number, guess: Readonly<LocusGuess>, source?: unknown): void {
    const g = cloneGuess(guess);
    if (this.fixed) applyChange(g, { affects: this.fixed[locus] });
    this.loci[locus] = g;
    this.emit(locus, source);
  }

  onChange(fn: (locus: number, source: unknown) => void): void {
    this.listeners.add(fn);
  }

  private emit(locus: number, source: unknown): void {
    for (const fn of this.listeners) fn(locus, source);
  }
}
