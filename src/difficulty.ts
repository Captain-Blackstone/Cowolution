import { L } from './lang';

/**
 * How hard the farm is: milk and meat sell for more on the easier levels (everything else is the same).
 * Hard is the game as it was first balanced; normal pays 1.2 times as much, easy 1.5 times.
 */
export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTIES: readonly { id: Difficulty; label: string; priceFactor: number; blurb: string }[] = [
  { id: 'easy', label: L('Easy', 'Легко'), priceFactor: 1.5, blurb: L('Milk & meat sells like hot pies', 'Как сыр в масле') },
  { id: 'normal', label: L('Normal', 'Нормально'), priceFactor: 1.2, blurb: L("That's what I call healthy economy", 'Корова на дворе — харчи на столе') },
  { id: 'hard', label: L('Hard', 'Сложно'), priceFactor: 1, blurb: L("You won't earn much… but it's honest work", 'Не всё коту масленица…') },
];

let current: Difficulty = 'hard';

/** Sets the current game's difficulty (new game or loaded save; saves from before there were levels are hard). */
export function setDifficulty(d: Difficulty | undefined): void {
  current = DIFFICULTIES.some((x) => x.id === d) ? (d as Difficulty) : 'hard';
}

export function difficulty(): Difficulty {
  return current;
}

/** How much more milk and meat sell for at the current difficulty. */
export function priceFactor(): number {
  return DIFFICULTIES.find((x) => x.id === current)!.priceFactor;
}

export function difficultyLabel(d: Difficulty | undefined): string {
  return DIFFICULTIES.find((x) => x.id === (d ?? 'hard'))!.label;
}
