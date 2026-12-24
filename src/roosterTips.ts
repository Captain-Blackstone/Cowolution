import type { Difficulty } from './difficulty';
import { L } from './lang';

/** A rooster's tip, and the levels it doesn't apply to (it is passed over there). */
interface RoosterTip {
  /** Stays the same when tips are added or reworded (the achievements remember which tips a player has heard). */
  readonly id: string;
  readonly text: string;
  readonly notOn?: readonly Difficulty[];
}

/**
 * The rooster's tips (the rooster on the DNA lab's roof shares one each time he wakes up).
 * Each game shuffles them randomly (the same game always in the same order), and each is told once; after the last
 * one he has nothing more to say (NO_MORE_TIPS). Add new tips anywhere in the list.
 */
export const ROOSTER_TIPS: readonly RoosterTip[] = [
  // on B.Sc. what every gene affects is written in from the start: nothing to work out there
  { id: 'learn-genes', text: L('Spend some time learning about how genes determine each trait. Only then will you be really able to guess which genes do what.', 'Потратьте время на то, чтобы разобраться, как гены определяют каждый признак. Только тогда вы сможете по-настоящему угадывать, какой ген за что отвечает.'), notOn: ['bsc'] },
  { id: 'coat-genes', text: L('The easiest genes to guess are the ones responsible for coat color, patching and the all-white color gene. You probably need only several full genomes to do it.', 'Легче всего угадать гены масти, пятнистости и полностью белой масти. Скорее всего, для этого хватит нескольких полных геномов.') },
  { id: 'sequence-some', text: L('It is often wise not to sequence all the genes, especially if you already know some of them.', 'Часто разумно секвенировать не все гены, особенно если некоторые из них вы уже знаете.') },
  { id: 'body-size', text: L("Body size is the most heritable trait. Breeding your biggest animals together works even if you don't know a single gene.", 'Вес тела — самый наследуемый признак. Скрещивайте самых крупных животных между собой — это работает, даже если вы не знаете ни одного гена.') },
  { id: 'sequence-first', text: L('It is important to accumulate a lot of data for the later stages of the game. So before you slaughter an animal, it might be a good idea to sequence it first, just in case.', 'На поздних этапах игры очень пригодится много данных. Так что перед забоем животного неплохо бы его секвенировать. На всякий случай.') },
  { id: 'storage', text: L('Examining your storage before selling will help you understand which cows are worth breeding without paying for record-keeping.', 'Загляните на склад перед продажей — так вы поймёте, каких коров стоит разводить, не платя за ведение записей.') },
  { id: 'names', text: L('Give your cows descriptive names. It helps a lot with navigating your herd.', 'Давайте коровам говорящие имена. Так гораздо проще ориентироваться в стаде.') },
  { id: 'bull-genes', text: L('In some ways it is more important to know the genes of your bulls than of your cows. A single bull with great genes can spread them throughout your whole herd.', 'В каком-то смысле гены быков знать важнее, чем гены коров. Один бык с отличными генами может разнести их по всему стаду.') },
  { id: 'inbreeding', text: L('If you can, try to avoid inbreeding. Gene guessing is easier when there is more genetic variation. Besides, inbred lines with lethal alleles produce more stillborn calves.', 'По возможности избегайте инбридинга. Гены угадывать проще, когда генетическое разнообразие больше. К тому же инбредные линии с летальными аллелями дают больше выкидышей.') },
  { id: 'analyst-traits', text: L('Guessing genes responsible for quantitative traits is hard. You will probably need the analyst for that!', 'Угадать гены количественных признаков трудно. Скорее всего, тут вам понадобится аналитик!') },
  { id: 'analyst-lethal', text: L('It is possible to figure out lethal alleles on your own, but the analyst makes it much easier.', 'Летальные аллели можно вычислить и самому, но с аналитиком это гораздо проще.') },
  { id: 'fences', text: L('Use fences for grouping your animals. Best ones, worst ones, the ones you want to sequence... Use your imagination.', 'Используйте изгороди, чтобы делить животных на группы. Лучшие, худшие, те, кого пора секвенировать… Дайте волю фантазии.') },
  { id: 'more-animals', text: L('More animals usually make more money. But some cows eat more than they produce...', 'Больше животных — обычно больше денег. Но некоторые коровы съедают больше, чем приносят…') },
];

/**
 * A one-time tip that comes before the shuffled ones: from Year 2 on, the first time the rooster talks while the farm
 * has fewer than FEW_ANIMALS animals, he says this (once per game, never at random).
 */
export const FEW_ANIMALS = 10;
export const FEW_ANIMALS_TIP = L('You need more cows. Trust me.', 'Вам нужно больше коров. Поверьте мне.');

/** Another one-time tip, the first time the rooster talks while the farm has more than MANY_BULLS living bulls. */
export const MANY_BULLS = 10;
export const MANY_BULLS_TIP = L(
  'Bulls are meatier than cows. And you probably only need a handful of bulls for reproduction. Just saying.',
  'Быки дают больше мяса, чем коровы. И для размножения достаточно лишь нескольких быков. Ни на что не намекаю.',
);

/** Another one-time tip: staff (a milk collector or the data analyst) on a farm with fewer than FEW_ANIMALS animals. */
export const COSTLY_STAFF_TIP = L(
  'You probably cannot afford a milk collector and a data analyst while you have few cows.',
  'Пока коров мало, доярка и аналитик вам, скорее всего, не по карману.',
);

/** Another one-time tip, the first time the rooster talks while the farm has more than BIG_HERD living animals. */
export const BIG_HERD = 50;
export const BIG_HERD_TIP = L(
  'You definitely do not need more than 50 animals. Once you have a herd of a respectable size, focus on improving the quality.',
  'Больше 50 животных вам точно не нужно. Когда стадо уже солидное, займитесь улучшением его качества.',
);

/** Another one-time tip, from year LATE_GAME_YEAR on (after the 3rd year of play). */
export const LATE_GAME_YEAR = 4;
export const NOT_ALL_GENES_TIP = L(
  "You don't need to guess the functions of ALL the positions to win the final competition.",
  'Чтобы победить в финале конкурса, не нужно разгадывать функции ВСЕХ позиций.',
);

/** A one-time tip that applies right now: its id (kept in the save once told) and its text. */
export interface UrgentTip {
  readonly id: string;
  readonly text: string;
}

/** A small seeded random stream (the same game gets the same order every time it is loaded). */
function stream(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The order of the tips for one pass through the list: a random shuffle (Fisher–Yates), seeded by the game and pass. */
export function tipOrder(seed: number, pass: number): number[] {
  const rnd = stream(seed * 31 + pass * 7919 + 17);
  const order = ROOSTER_TIPS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** What the rooster says once every tip has been told. */
export const NO_MORE_TIPS = L('I have no more tips for you.', 'Больше советов у меня нет.');

/**
 * The next tip the rooster tells in a game on this level, looking from place `shown` of the game's shuffled order on
 * (a tip that doesn't apply on the level is passed over), with the place after it; null once they have all been told.
 */
export function nextTip(seed: number, shown: number, level: Difficulty): { id: string; text: string; shown: number } | null {
  const order = tipOrder(seed, 0);
  for (let n = shown; n < order.length; n++) {
    const tip = ROOSTER_TIPS[order[n]];
    if (!tip.notOn?.includes(level)) return { id: tip.id, text: tip.text, shown: n + 1 };
  }
  return null;
}

/** The ids of the tips already told in a game on this level that has got to place `shown` of its order. */
export function toldTips(seed: number, shown: number, level: Difficulty): string[] {
  return tipOrder(seed, 0)
    .slice(0, shown)
    .map((i) => ROOSTER_TIPS[i])
    .filter((tip) => !tip.notOn?.includes(level))
    .map((tip) => tip.id);
}
