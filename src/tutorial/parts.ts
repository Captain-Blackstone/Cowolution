import { L } from '../lang';

/** The tutorial's three parts, in order; each can be started alone from the main menu. */
export type TutorialPart = 'genetics' | 'farm' | 'guessing';

export const TUTORIAL_PARTS: readonly { readonly id: TutorialPart; readonly title: string; readonly blurb: string }[] = [
  { id: 'genetics', title: L('Genetics', 'Генетика'), blurb: L('How genes decide coat, size, milk and calf survival', 'Как гены определяют масть, вес тела, молоко и выживаемость телят') },
  { id: 'farm', title: L('The farm', 'Ферма'), blurb: L('Milk, market, feeding, breeding, sequencing and the notebook', 'Молоко, рынок, кормление, скрещивание, секвенирование и блокнот') },
  { id: 'guessing', title: L('Making guesses', 'Анализ данных'), blurb: L('Working out what DNA positions do, with the data analyst', 'Как узнать, что делают позиции ДНК, с помощью аналитика') },
];

/**
 * The guessing part always plays on this farm seed: its genetics and the previous owner's herd are then
 * always the same, a scenario checked to show every lesson clearly (5 red animals; two pairs with
 * stillbirths that point to one position; a body-size base with a clear slope in the cows' plot).
 */
export const GUESSING_SEED = 106;

/** Session-storage key: a tutorial part to start straight away when the page loads (going on to part 3). */
export const START_PART_KEY = 'cowgame-start-tutorial';

/** "Part 2 of 3 · The farm". */
export function partLabel(part: TutorialPart): string {
  const i = TUTORIAL_PARTS.findIndex((p) => p.id === part);
  return L(`Part ${i + 1} of ${TUTORIAL_PARTS.length} · ${TUTORIAL_PARTS[i].title}`, `Часть ${i + 1} из ${TUTORIAL_PARTS.length} · ${TUTORIAL_PARTS[i].title}`);
}

/** The part after this one, if any. */
export function nextPart(part: TutorialPart): (typeof TUTORIAL_PARTS)[number] | null {
  const i = TUTORIAL_PARTS.findIndex((p) => p.id === part);
  return TUTORIAL_PARTS[i + 1] ?? null;
}
