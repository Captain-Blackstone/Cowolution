import { L } from '../lang';

/** The tutorial's three parts, in order; each can be started alone from the main menu. */
export type TutorialPart = 'genetics' | 'farm' | 'guessing';

export const TUTORIAL_PARTS: readonly { readonly id: TutorialPart; readonly title: string; readonly blurb: string }[] = [
  { id: 'genetics', title: L('Genetics', 'Генетика'), blurb: L('How genes decide the traits of the animals in a herd', 'Как гены определяют признаки особей в стаде') },
  { id: 'farm', title: L('The farm', 'Ферма'), blurb: L('Finding your way around the farm: economy and genetics', 'Как ориентироваться на ферме: экономика и генетика') },
  { id: 'guessing', title: L('Making guesses', 'Анализ данных'), blurb: L('How to work out which genes do what', 'Как вычислять, какие гены за что отвечают') },
];

/**
 * The guessing part always plays on this farm seed, so its genetics are always the same: the institute's 10 animals
 * (tutorial/demoHerd.ts) are made by hand for them (red at position 13, the lethal G at 9, body size at 4 and 8).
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
