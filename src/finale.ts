import { meatGrade } from './meatGrade';
import type { GeneticArchitecture } from './genetics/architecture';
import { LETHAL_GENES } from './genetics/coat';
import { TRAITS, type CoatColor, type QuantitativeTraitDef } from './genetics/traits';
import type { Animal } from './objects/Animal';
import { DAY_MS } from './config';
import { fatText } from './products';
import { L, RU, count } from './lang';

/**
 * The endgame: the Super-Cow Championship. The player sends one cow against "the queen", a cow
 * made up on the spot to be about GOLD_LEVEL (80%) of the way from a typical starting cow to the best
 * genes in every trait, carrying no lethal allele at all (GOLD_LETHALS). Five categories: milk rate, milk fat, size,
 * meat quality and lethal alleles (fewer wins; a tie goes to the player, so their cow must carry none). Win all five
 * and the game is won.
 */

export type FinalCategory = 'milkInterval' | 'milkQuality' | 'bodySize' | 'meatQuality' | 'lethals';
export const FINAL_CATEGORIES: readonly FinalCategory[] = ['milkInterval', 'milkQuality', 'bodySize', 'meatQuality', 'lethals'];

/** Each category's label, icon texture (drawn in textures.ts) and what wins. */
export const CATEGORY_INFO: Record<FinalCategory, { label: string; texture: string; better: string }> = {
  milkInterval: { label: L('Milk rate', 'Удойность'), texture: 'cat-milkrate', better: L('more often', 'чем чаще, тем лучше') },
  milkQuality: { label: L('Milk fat', 'Жирность молока'), texture: 'cat-fat', better: L('richer', 'чем жирнее, тем лучше') },
  bodySize: { label: L('Size', 'Вес тела'), texture: 'cat-size', better: L('bigger', 'чем тяжелее, тем лучше') },
  meatQuality: { label: L('Meat quality', 'Качество мяса'), texture: 'cat-meat', better: L('better', 'чем выше, тем лучше') },
  lethals: { label: L('Lethal genes', 'Летальные гены'), texture: 'cat-lethal', better: L('fewer (a tie: yours)', 'чем меньше, тем лучше (ничья — ваша)') },
};

/** How good the queen is: this share of the way from a typical starting cow to the best genes … */
export const GOLD_LEVEL = 0.8;
/** … give or take this much in each trait (so every queen is a little different). */
export const GOLD_JITTER = 0.04;
/** Lethal alleles the queen carries: none (the player's cow wins with as many or fewer, so it needs none too). */
export const GOLD_LETHALS = 0;
/** Entering costs FINAL_FEE, plus FINAL_FEE_RISE more for every earlier try. */
export const FINAL_FEE = 1000;
export const FINAL_FEE_RISE = 100;

/** One side of the showdown. */
export interface Contender {
  readonly name: string;
  readonly coat: CoatColor;
  readonly values: Readonly<Record<FinalCategory, number>>;
}

export interface CategoryResult {
  readonly category: FinalCategory;
  readonly playerWins: boolean;
  /** Each judge's scores (1–10) for the player's cow and for the queen. */
  readonly judges: readonly { readonly player: number; readonly gold: number }[];
}

export interface FinalResult {
  readonly player: Contender;
  readonly gold: Contender;
  readonly results: readonly CategoryResult[];
  readonly won: boolean;
  /** What entering cost (0 for the championship forced at the end). */
  readonly fee: number;
  /** The championship forced at the end: win and the game is won, lose and it is lost. */
  readonly forced: boolean;
}

/**
 * The judges, with their portrait textures (drawn in textures.ts, or the user's pictures). The Russian version has its
 * own judges, from Russian fairy tales: Котофей Иваныч the cat, Левон Иваныч the wolf and Домовой Кузьма (called just
 * Кузьма in the news before the final).
 */
export const JUDGES: readonly { readonly name: string; readonly texture: string }[] = [
  { name: L('Wild Goose', 'Котофей Иваныч'), texture: L('judge-duck', 'judge-ru-cat') },
  { name: L('Earl Grey', 'Левон Иваныч'), texture: L('judge-mayor', 'judge-ru-wolf') },
  { name: L('Granny Smith', 'Домовой Кузьма'), texture: L('judge-granny', 'judge-ru-kuzma') },
];

const traitDef = (id: Exclude<FinalCategory, 'lethals'>) => TRAITS.find((t) => t.id === id) as QuantitativeTraitDef;

/** How good a value is: 0 = a typical starting cow, 1 = the best genes (can go a little past either end). */
export function goodness(category: FinalCategory, value: number): number {
  if (category === 'lethals') return 1 - value / (2 * LETHAL_GENES);
  const t = traitDef(category);
  const tf = (v: number) => (t.interpolation === 'log' ? Math.log(v) : v);
  const median = t.founders[1];
  return (tf(value) - tf(median)) / (tf(t.best) - tf(median));
}

/** The value `fraction` of the way from a typical starting cow to the best genes. */
function valueAt(category: Exclude<FinalCategory, 'lethals'>, fraction: number): number {
  const t = traitDef(category);
  const median = t.founders[1];
  if (t.interpolation === 'log') return Math.exp(Math.log(median) + fraction * (Math.log(t.best) - Math.log(median)));
  return median + fraction * (t.best - median);
}

/** Whether value `a` beats value `b` in a category (fewer lethals, a shorter milk interval, more of the rest). */
export function beats(category: FinalCategory, a: number, b: number): boolean {
  return goodness(category, a) > goodness(category, b);
}

/** The queen's stage names: one is drawn for each championship. */
export const GOLD_NAMES: readonly string[] = [
  L('Lady Moo-riel Goldhorn III', 'Леди Мурьель Златорог III'),
  L('Dame Loin of Pasturebury', 'Дама Вырезка из Лугового'),
  L('Duchess Udderly Flawless', 'Герцогиня Вымечка Безупречная'),
  L('Bovina Excelsior', 'Бовина Эксцельсиор'),
  L('The Honourable Cud Chewington', 'Достопочтенная Жвачка-Пережёвская'),
  L('Princess Buttercup Supreme', 'Принцесса Лютик Несравненная'),
  L('Moo-na Lisa', 'Му-на Лиза'),
  L('Countess Creamington-Smythe', 'Графиня Сливкина-Смайт'),
  L('Her Royal Hoofness', 'Её Королевское Копытейшество'),
  L('Madame Milkshake Magnifique', 'Мадам Молочный Коктейль Великолепная'),
  L('Bessie the Unbeatable', 'Бурёнка Непобедимая'),
  L('Professor Grazealot', 'Профессор Травоедов'),
  L('Daisy Goldbutter, Esq.', 'Ромашка Златомасло, эсквайр'),
  L('The Cream of the Crop', 'Сливки Общества'),
  L('Moozart', 'Муцарт'),
  L('Lady Clover van Grassmere', 'Леди Клевер ван Травмер'),
];

const COATS: readonly CoatColor[] = ['black', 'brown', 'red', 'white', 'black-white', 'brown-white', 'red-white', 'white-black'];

/** A fresh queen: about GOLD_LEVEL good in every trait. `random` gives numbers in [0, 1). */
export function goldStandard(random: () => number): Contender {
  const at = (c: Exclude<FinalCategory, 'lethals'>) => valueAt(c, GOLD_LEVEL + (random() * 2 - 1) * GOLD_JITTER);
  return {
    name: GOLD_NAMES[Math.floor(random() * GOLD_NAMES.length)],
    coat: COATS[Math.floor(random() * COATS.length)],
    values: {
      milkInterval: at('milkInterval'),
      milkQuality: at('milkQuality'),
      bodySize: at('bodySize'),
      meatQuality: at('meatQuality'),
      lethals: GOLD_LETHALS,
    },
  };
}

/** The player's cow as a contender: its real traits (luck included) and how many lethal alleles it carries. */
export function contenderOf(cow: Animal, arch: GeneticArchitecture): Contender {
  const lethals = arch.lethalLoci.reduce((n, l) => n + arch.lethalCopies(cow.genotype, l), 0);
  const p = cow.phenotype;
  return {
    name: cow.label,
    coat: p.coatColor,
    values: { milkInterval: p.milkInterval, milkQuality: p.milkQuality, bodySize: p.bodySize, meatQuality: p.meatQuality, lethals },
  };
}

/** How well a cow would do against a typical queen (0–1 per category, averaged): to rank cows. */
export function overallGoodness(c: Contender): number {
  return FINAL_CATEGORIES.reduce((s, k) => s + Math.min(1.2, goodness(k, c.values[k])), 0) / FINAL_CATEGORIES.length;
}

/**
 * Judges the showdown: each category goes to the better cow; every judge gives both cows a score out of 10
 * from how good they are (with a little personal taste), always ranking them the same way as the result.
 */
export function judge(player: Contender, gold: Contender, random: () => number, fee: number, forced = false): FinalResult {
  const results = FINAL_CATEGORIES.map((category) => {
    // Lethal genes: fewer wins, and a tie goes to the player's cow (the queen carries none, so none is needed).
    const playerWins =
      category === 'lethals' ? player.values.lethals <= gold.values.lethals : beats(category, player.values[category], gold.values[category]);
    const score = (c: Contender) => Math.min(10, Math.max(1, 1 + 9 * goodness(category, c.values[category])));
    const judges = JUDGES.map(() => {
      const taste = () => (random() * 2 - 1) * 0.3;
      let p = Math.round(Math.min(10, Math.max(1, score(player) + taste())) * 10) / 10;
      let g = Math.round(Math.min(10, Math.max(1, score(gold) + taste())) * 10) / 10;
      // A judge never contradicts the result: the winner gets the higher card (at least 0.1 higher).
      const lift = (winner: number, loser: number): [number, number] =>
        winner > loser ? [winner, loser] : loser >= 10 ? [10, 9.9] : [Math.round((loser + 0.1) * 10) / 10, loser];
      if (playerWins) [p, g] = lift(p, g);
      else [g, p] = lift(g, p);
      return { player: p, gold: g };
    });
    return { category, playerWins, judges };
  });
  return { player, gold, results, won: results.every((r) => r.playerWins), fee, forced };
}

/** A category's value as shown: "every 3.6 days", "4.6% fat", "132%", "82 / 100", "1 lethal allele". */
export function formatValue(category: FinalCategory, value: number): string {
  switch (category) {
    case 'milkInterval': {
      // In calendar time, like the rest of the game: hours, or days for longer gaps.
      const h = (value / DAY_MS) * 24;
      if (RU) return h < 48 ? `каждые ${Math.round(h)} ч` : `каждые ${(h / 24).toFixed(1).replace('.', ',')} дня`;
      return h < 48 ? `every ${Math.round(h)} h` : `every ${(h / 24).toFixed(1)} days`;
    }
    case 'milkQuality':
      return L(`${fatText(value)} fat`, `жирность ${fatText(value)}`);
    case 'bodySize':
      return L(`${Math.round(value * 100)}% size`, `вес тела ${Math.round(value * 100)}%`);
    case 'meatQuality': {
      const g = meatGrade(value);
      if (RU) {
        const marbling: Record<string, string> = { slight: 'небольшая', moderate: 'умеренная', good: 'хорошая', rich: 'насыщенная' };
        return `${g.cls === null ? 'без класса' : `класс ${g.cls}`}, ${g.marbling in marbling ? `${marbling[g.marbling]} мраморность` : 'без мраморности'}`;
      }
      return `${g.cls === null ? 'ordinary' : `class ${g.cls}`}, ${g.marbling === 'ordinary' ? 'no' : g.marbling} marbling`;
    }
    case 'lethals':
      return count(value, 'lethal allele', 'lethal alleles', 'летальный аллель', 'летальных аллеля', 'летальных аллелей');
  }
}
