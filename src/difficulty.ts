import { L } from './lang';

/**
 * How much the player knows at the start. The economy is the same on every level (the prices the game was first
 * balanced with, the old "hard"):
 * - bsc: what every position affects is known (filled in and locked in the gene guesses); the player works out
 *   which alleles do what.
 * - msc: the genomes and traits of 10 top animals from the university herd are in the DNA lab from day one
 *   (see referenceHerd.ts).
 * - phd: nothing is known: the game as it was first made.
 */
export type Difficulty = 'bsc' | 'msc' | 'phd';
/** The levels of older versions, which only changed milk and meat prices; "hard" is today's Ph.D. */
type OldLevel = 'easy' | 'normal' | 'hard';
/** A level as saved: one of today's, or an older version's (games saved on easy or normal keep their prices). */
export type SavedLevel = Difficulty | OldLevel;

export const DIFFICULTIES: readonly { id: Difficulty; label: string; blurb: string }[] = [
  { id: 'bsc', label: L('B.Sc.', 'Бакалавр'), blurb: L('You know what every gene affects', 'Известно, на что влияет каждый ген') },
  { id: 'msc', label: L('M.Sc.', 'Магистр'), blurb: L('Data on 10 top animals from day one', 'Сразу есть данные о 10 лучших животных') },
  { id: 'phd', label: L('Ph.D.', 'Доктор'), blurb: L('Nothing is known: find it all out yourself', 'Ничего не известно — всё выясняете сами') },
];

/** Older versions' levels: their names, and how much more milk and meat sold for on them. */
const OLD: Readonly<Record<OldLevel, { label: string; priceFactor: number }>> = {
  easy: { label: L('Easy', 'Легко'), priceFactor: 1.5 },
  normal: { label: L('Normal', 'Нормально'), priceFactor: 1.2 },
  hard: { label: DIFFICULTIES[2].label, priceFactor: 1 },
};

const isOld = (d: string): d is OldLevel => d in OLD;

let current: SavedLevel = 'phd';

/**
 * Sets the current game's level (a new game, or a loaded save). Saves from before there were levels, and those
 * saved on the old hard level, are Ph.D.; tutorials pass nothing and are Ph.D. too.
 */
export function setDifficulty(d: SavedLevel | undefined): void {
  current = d === undefined || d === 'hard' ? 'phd' : DIFFICULTIES.some((x) => x.id === d) || isOld(d) ? d : 'phd';
}

/** The level the game plays as (games saved on an older version's easy or normal play as Ph.D.). */
export function difficulty(): Difficulty {
  return isOld(current) ? 'phd' : current;
}

/** The level to write into a save: an older version's easy or normal stays, so the game keeps its prices. */
export function savedLevel(): SavedLevel {
  return current;
}

/** How much more milk and meat sell for: 1 on every level, more only in games saved on an older easy or normal. */
export function priceFactor(): number {
  return isOld(current) ? OLD[current].priceFactor : 1;
}

export function difficultyLabel(d: SavedLevel | undefined): string {
  if (d === undefined) return OLD.hard.label;
  return isOld(d) ? OLD[d].label : (DIFFICULTIES.find((x) => x.id === d)?.label ?? OLD.hard.label);
}
