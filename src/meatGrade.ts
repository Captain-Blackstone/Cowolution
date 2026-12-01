import { L } from './lang';
/**
 * Meat is graded by its marbling (streaks of fat inside the muscle), the way premium beef is graded in Russia: plain
 * beef gets no class, marbled beef class 4 (slight marbling) up to class 1 (rich marbling) — a lower number is better.
 * The hidden meat quality (0–100) is the marbling score; the player sees the class of meat they sell, and the score
 * itself only in the analyst's Association view.
 */
export interface MeatGrade {
  /** 1 (best) … 4, or null for ordinary beef (no class). */
  readonly cls: 1 | 2 | 3 | 4 | null;
  /** How marbled it is: 'ordinary', 'slight', 'moderate', 'good', 'rich'. */
  readonly marbling: string;
  /** 0 (ordinary) … 4 (rich): the steak picture's level. */
  readonly level: 0 | 1 | 2 | 3 | 4;
}

/** The lowest marbling score of each class: class 4, 3, 2, 1. */
export const CLASS_FROM = { 4: 25, 3: 40, 2: 55, 1: 75 } as const;

export function meatGrade(score: number): MeatGrade {
  if (score >= CLASS_FROM[1]) return { cls: 1, marbling: 'rich', level: 4 };
  if (score >= CLASS_FROM[2]) return { cls: 2, marbling: 'good', level: 3 };
  if (score >= CLASS_FROM[3]) return { cls: 3, marbling: 'moderate', level: 2 };
  if (score >= CLASS_FROM[4]) return { cls: 4, marbling: 'slight', level: 1 };
  return { cls: null, marbling: 'ordinary', level: 0 };
}

/** "Class 2" or "Ordinary" (`short`: "Cl. 2" / "Ord."). */
export function gradeText(score: number, short = false): string {
  const g = meatGrade(score);
  if (g.cls === null) return short ? L('Ord.', 'Обыч.') : L('Ordinary', 'Обычная');
  return short ? L(`Cl. ${g.cls}`, `Кл. ${g.cls}`) : L(`Class ${g.cls}`, `Класс ${g.cls}`);
}

const MARBLING_TEXT: Record<string, [en: string, ru: string, ruShort: string]> = {
  ordinary: ['no', 'нет', 'нет'],
  slight: ['slight', 'небольшая', 'небольш.'],
  moderate: ['moderate', 'умеренная', 'умерен.'],
  good: ['good', 'хорошая', 'хорош.'],
  rich: ['rich', 'насыщенная', 'насыщ.'],
};

/** The marbling word shown to the player ("slight" / «небольшая»; `short` gives a clipped Russian form). */
export function marblingText(marbling: string, short = false): string {
  const t = MARBLING_TEXT[marbling];
  if (!t) return marbling;
  return L(t[0], short ? t[2] : t[1]);
}

/** The colour of a grade's mark in the market: green for class 1 and 2, amber and orange for 3 and 4, grey for ordinary. */
export function gradeColor(score: number): string {
  return ['#c2bbad', '#c6865c', '#c9a14f', '#a1bb75', '#7fa356'][meatGrade(score).level];
}

/** The steak picture for a grade (the clay one; the plain meat icon where there is none). */
export function steakTexture(scene: Phaser.Scene, score: number): string {
  const key = `clay-marbling-${meatGrade(score).level}`;
  return scene.textures.exists(key) ? key : 'meat';
}
