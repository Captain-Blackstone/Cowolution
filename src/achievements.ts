import { L } from './lang';
import { ROOSTER_TIPS } from './roosterTips';
import { TUTORIAL_PARTS } from './tutorial/parts';

/**
 * Achievements: what they are, and the player's own record of them, kept in the browser apart from saved games (they
 * last over every game). The record can be saved to a file and loaded back (browsers may clear a site's storage after
 * a while: Safari after a week without a visit), see achievementsFile / importAchievements. What earns each one in a
 * game is watched by achievementTracker.ts. Each has a picture, public/art/ach-<id>.png (and .webp).
 */

export type AchievementId =
  | 'starved'
  | 'staff-quit'
  | 'all-genes'
  | 'win-bsc'
  | 'win-msc'
  | 'win-phd'
  | 'milk'
  | 'meat'
  | 'all-events'
  | 'no-events'
  | 'wrong-papers'
  | 'clones'
  | 'first-try'
  | 'ten-tries'
  | 'rooster-tips'
  | 'tutorial'
  | 'sequenced'
  | 'stillborns'
  | 'worst-milk'
  | 'worst-meat'
  | 'worst-size'
  | 'worst-fat'
  | 'butcher'
  | 'evicted'
  | 'sire'
  | 'spherical-cow'
  | 'no-market'
  | 'shopaholic'
  | 'coins'
  | 'patron'
  | 'play-time'
  | 'speed';

export interface Achievement {
  readonly id: AchievementId;
  /** Its name. */
  readonly name: string;
  /** What earns it. */
  readonly text: string;
  /** Nothing in the game can earn it yet: left out of the list. */
  readonly unavailable?: boolean;
}

// What it takes (the texts below say the same numbers).
export const STARVED_ANIMALS = 30;
export const STAFF_QUITTING = 5;
export const MILK_IN_STORAGE = 300;
export const MEAT_IN_STORAGE = 20;
/** At least this many events (that can be won) must have come and gone for all-events and no-events. */
export const EVENTS_NEEDED = 3;
export const WRONG_PAPERS = 15;
export const SAME_COAT = 30;
export const FINAL_TRIES = 10;
export const SEQUENCED_ANIMALS = 150;
export const STILLBORN_CALVES = 20;
export const PREGNANT_COWS = 8;
/** The worst milk, meat and size: thresholds about as rare as each other (a carton, carcass or calf from typical
 *  animals reaches them well under 1% of the time, one with the farm's worst genes a few percent). */
export const SKIM_FAT = 1.0; // % (the lowest fat the game shows)
export const SLOW_MILK_DAYS = 35;
export const POOR_MEAT = 12; // meat quality, of 100
/** Body size, in % of the average for its sex (as the game shows it). */
export const SMALL_SIZE_PCT = 85;
export const CALVES_OF_ONE_BULL = 30;
export const BOUGHT_ANIMALS = 15;
export const RICH_COINS = 10_000;
export const PLAY_MS = 5 * 3600_000;
export const FAST_WIN_YEARS = 5;

const NO_PRIZE_EVENTS = L(
  'Events with nothing to win (New Milk Standards, Le Bœuf Snob, the Baby Boom Bonus) don\'t count.',
  'События, где нечего выигрывать («Новые молочные стандарты», «Le Bœuf Snob», «Демографическая стимуляция»), не в счёт.',
);

/** Every achievement, in the order the menu shows them. */
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'starved', name: L('Hay Is for Horses', 'Голодовка'), text: L(`${STARVED_ANIMALS} animals starve to death in one game.`, `За одну игру ${STARVED_ANIMALS} животных умирают от голода.`) },
  {
    id: 'staff-quit',
    name: L('Revolving Door', 'Нэзаменимых нэт'),
    text: L(`${STAFF_QUITTING} staff (milk collectors or analysts) quit in one game because there was nothing to pay them with.`, `За одну игру ${STAFF_QUITTING} работников (доярок или аналитиков) уходят, потому что им нечем заплатить.`),
  },
  {
    id: 'all-genes',
    name: L('All Bases Covered', 'Элементарно, Уотсон!'),
    text: L(
      'On M.Sc. or Ph.D., get the gene guesses right for every position: what it affects and what each base does there.',
      'На уровне «Магистр» или «Доктор» верно заполнить «Догадки о генах» для всех позиций: на что влияет каждая и что делает каждый нуклеотид.',
    ),
  },
  { id: 'win-bsc', name: L('Bachelor of Science', 'Бакалавр'), text: L('Win the Super-Cow Championship on B.Sc.', 'Победить в финале конкурса «Пластилиновая Корова» на уровне «Бакалавр».') },
  { id: 'win-msc', name: L('Master of Science', 'Магистр'), text: L('Win the Super-Cow Championship on M.Sc.', 'Победить в финале конкурса «Пластилиновая Корова» на уровне «Магистр».') },
  { id: 'win-phd', name: L('Doctor of Philosophy', 'Доктор'), text: L('Win the Super-Cow Championship on Ph.D.', 'Победить в финале конкурса «Пластилиновая Корова» на уровне «Доктор».') },
  { id: 'milk', name: L('The Milky Way', 'Молочные реки'), text: L(`Have ${MILK_IN_STORAGE} cartons of milk in storage at once.`, `Держать на складе ${MILK_IN_STORAGE} упаковок молока одновременно.`) },
  { id: 'meat', name: L('Feast Mode', 'Пир горой'), text: L(`Have the meat of ${MEAT_IN_STORAGE} slaughtered animals in storage at once.`, `Держать на складе мясо ${MEAT_IN_STORAGE} забитых животных одновременно.`) },
  {
    id: 'all-events',
    name: L('Jack of All Trades', 'И швец, и жнец'),
    text: L(
      `Win the Championship having won every event from the newspaper that has ended by then (at least ${EVENTS_NEEDED} different ones). One you lost can be won when it comes back. ${NO_PRIZE_EVENTS}`,
      `Победить в финале, выиграв каждое закончившееся к тому времени событие из газеты (хотя бы ${EVENTS_NEEDED} разных). Проигранное можно отыграть, когда оно вернётся. ${NO_PRIZE_EVENTS}`,
    ),
  },
  {
    id: 'no-events',
    name: L('Not My Circus', 'Не читайте газет перед обедом'),
    text: L(
      `Win the Championship without taking part in a single event from the newspaper (at least ${EVENTS_NEEDED} must have ended). ${NO_PRIZE_EVENTS}`,
      `Победить в финале, ни разу не поучаствовав в событиях из газеты (хотя бы ${EVENTS_NEEDED} должны закончиться). ${NO_PRIZE_EVENTS}`,
    ),
  },
  { id: 'wrong-papers', name: L('Professor Poppycock', 'Профессор кислых щей'), text: L(`Publish ${WRONG_PAPERS} wrong papers in one game.`, `За одну игру опубликовать ${WRONG_PAPERS} неверных статей.`) },
  {
    id: 'clones',
    name: L('Attack of the Clones', 'Атака клонов'),
    text: L(`Have ${SAME_COAT} animals of the same coat on the farm at once (calves and bulls count too).`, `Держать на ферме ${SAME_COAT} животных одной масти одновременно (телята и быки тоже считаются).`),
  },
  { id: 'first-try', name: L('Vacca Venit, Vidit, Vicit', 'Пришла, увидела, победила'), text: L('Win the Championship on your first try.', 'Победить в финале конкурса с первой попытки.') },
  { id: 'ten-tries', name: L('Try, Try Again', 'Попытка не пытка'), text: L(`Enter the Championship ${FINAL_TRIES} times in one game.`, `За одну игру ${FINAL_TRIES} раз выйти на финал конкурса.`) },
  {
    id: 'rooster-tips',
    name: L('Cock-a-Doodle-Done', 'Слово петуха'),
    text: L(
      "Hear all the rooster's tips, over all your games. The ones he gives only when something happens (too few cows, too many bulls…) aren't needed; the one he skips on B.Sc. is.",
      'Выслушать все советы петуха — за все игры вместе. Советы по случаю (мало коров, много быков…) не нужны, а совет, которого нет на уровне «Бакалавр», нужен.',
    ),
  },
  { id: 'tutorial', name: L('Freshman', 'Первокурсник'), text: L('Finish all three parts of the tutorial.', 'Пройти до конца все три части обучения.') },
  { id: 'sequenced', name: L('Big Data', 'Великий Секвенатор'), text: L(`Sequence ${SEQUENCED_ANIMALS} animals in one game.`, `За одну игру секвенировать ${SEQUENCED_ANIMALS} животных.`) },
  { id: 'stillborns', name: L('It Runs in the Family', 'Дурная наследственность'), text: L(`Have ${STILLBORN_CALVES} stillborn calves in one game.`, `За одну игру получить ${STILLBORN_CALVES} выкидышей.`) },
  {
    id: 'worst-milk',
    name: L('A Drop in the Bucket', 'Кот наплакал'),
    text: L(`Collect a carton of milk that took its cow ${SLOW_MILK_DAYS} days or more.`, `Собрать упаковку молока, на которую у коровы ушло ${SLOW_MILK_DAYS} дней или больше.`),
  },
  {
    id: 'worst-meat',
    name: L('Shoe Leather', 'Суповой набор'),
    text: L(`Get meat of quality ${POOR_MEAT} out of 100 or lower (the analyst shows the exact score).`, `Получить мясо качеством ${POOR_MEAT} из 100 или ниже (точную оценку показывает аналитик).`),
  },
  {
    id: 'worst-size',
    name: L('Fun-Size', 'Метр с кепкой'),
    text: L(`Raise a calf to a body size of ${SMALL_SIZE_PCT}% of the average for its sex or less.`, `Вырастить телёнка с весом тела ${SMALL_SIZE_PCT}% от среднего для пола или меньше.`),
  },
  {
    id: 'worst-fat',
    name: L('Fat-Free', 'Обезжиренное'),
    text: L('Collect milk with 1.0% fat (the lowest there is).', 'Собрать молоко жирностью 1,0% (ниже в игре не бывает).'),
  },
  { id: 'butcher', name: L('Butcher of Mooviken', 'Мясник из Бодукена'), text: L(`Slaughter ${PREGNANT_COWS} pregnant cows in one game.`, `За одну игру забить ${PREGNANT_COWS} стельных коров.`) },
  { id: 'evicted', name: L('Bought the Farm', 'С вещами на выход'), text: L('Lose the farm over unpaid rent.', 'Лишиться фермы за неуплату аренды.') },
  { id: 'sire', name: L('Father of the Year', 'Папа может'), text: L(`Get ${CALVES_OF_ONE_BULL} live calves from one bull in one game.`, `За одну игру получить ${CALVES_OF_ONE_BULL} живых телят от одного быка.`) },
  {
    id: 'spherical-cow',
    name: L('Spherical Cow', 'Сферическая корова в вакууме'),
    text: L(
      'Breed a heifer with the best possible genes for all four traits (milk rate, milk fat, body size, meat quality) and no lethal alleles.',
      'Вывести тёлочку с лучшими возможными генами по всем четырём признакам (удойность, жирность молока, вес тела, качество мяса) и без летальных аллелей.',
    ),
  },
  {
    id: 'no-market',
    name: L('Do It Yourself', 'Сами с усами'),
    text: L('Win the Championship without buying a single animal at the market (hiring staff is fine).', 'Победить в финале, не купив на рынке ни одного животного (нанимать работников можно).'),
  },
  { id: 'shopaholic', name: L('Retail Therapy', 'Шопоголик'), text: L(`Buy ${BOUGHT_ANIMALS} animals at the market in one game.`, `За одну игру купить на рынке ${BOUGHT_ANIMALS} животных.`) },
  { id: 'coins', name: L('Cash Cow', 'Золотой телёнок'), text: L('Have 10,000 coins at once.', 'Накопить 10 000 монет.') },
  { id: 'patron', name: L('Patron of the Moos', 'Меценат'), text: L('Support the game.', 'Поддержать игру.'), unavailable: true },
  { id: 'play-time', name: L('Till the Cows Come Home', 'Счастливые часов не наблюдают'), text: L('Spend 5 hours in the game, over all your games.', 'Провести в игре 5 часов — за все игры вместе.') },
  { id: 'speed', name: L('Speed Breeder', 'Пятилетку за пять лет!'), text: L(`Win the Championship by the end of Year ${FAST_WIN_YEARS}.`, `Победить в финале до конца ${FAST_WIN_YEARS}-го года игры.`) },
];

/** The ones the menu lists (those that can be earned). */
export const SHOWN_ACHIEVEMENTS = ACHIEVEMENTS.filter((a) => !a.unavailable);

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievement(id: AchievementId): Achievement {
  return BY_ID.get(id)!;
}

/** The URL of an achievement's picture (the clay pictures, in either design). */
export function achievementPicture(id: AchievementId): string {
  return `${import.meta.env.BASE_URL ?? '/'}art/ach-${id}.webp`;
}

// --- The player's record ------------------------------------------------------

const STORE_KEY = 'cowgame-achievements';

interface PlayerRecord {
  /** Achievement → when it was earned (real time, ms since 1970). */
  earned: Partial<Record<AchievementId, number>>;
  /** The rooster's tips heard so far, in any game (ids, see ROOSTER_TIPS). */
  tips: string[];
  /** The tutorial parts finished (ids, see TUTORIAL_PARTS). */
  tutorial: string[];
  /** Real time spent on a farm (tutorials included), ms. */
  playMs: number;
}

/** A record from storage or a file, with anything that doesn't belong dropped. */
function clean(raw: unknown): PlayerRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof PlayerRecord, unknown>>;
  const earned: Partial<Record<AchievementId, number>> = {};
  if (r.earned && typeof r.earned === 'object') {
    for (const [id, at] of Object.entries(r.earned)) if (BY_ID.has(id as AchievementId) && typeof at === 'number' && Number.isFinite(at)) earned[id as AchievementId] = at;
  }
  const strings = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string'))] : []);
  const playMs = typeof r.playMs === 'number' && Number.isFinite(r.playMs) && r.playMs > 0 ? r.playMs : 0;
  return { earned, tips: strings(r.tips), tutorial: strings(r.tutorial), playMs };
}

/** The record as stored now (read afresh each time: another tab may have added to it). */
function read(): PlayerRecord {
  try {
    const text = localStorage.getItem(STORE_KEY);
    return clean(text ? JSON.parse(text) : null);
  } catch {
    return clean(null);
  }
}

function write(r: PlayerRecord): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(r));
  } catch {
    // storage full or blocked: nothing kept (the file is the way out)
  }
}

const listeners = new Set<(a: Achievement) => void>();

/** Calls `fn` with every achievement earned from now on; returns a function that stops it. */
export function onAchievement(fn: (a: Achievement) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Achievement → when it was earned, for those earned. */
export function earnedAchievements(): Partial<Record<AchievementId, number>> {
  return read().earned;
}

export function hasAchievement(id: AchievementId): boolean {
  return id in read().earned;
}

/** Earns an achievement (once: later calls do nothing); true if it is new. */
export function earn(id: AchievementId): boolean {
  const r = read();
  if (id in r.earned) return false;
  r.earned[id] = Date.now();
  write(r);
  const a = achievement(id);
  for (const fn of listeners) fn(a);
  return true;
}

/** Earns what the record's tips, tutorial parts and play time add up to. */
function earnFromRecord(r: PlayerRecord): void {
  if (ROOSTER_TIPS.every((t) => r.tips.includes(t.id))) earn('rooster-tips');
  if (TUTORIAL_PARTS.every((p) => r.tutorial.includes(p.id))) earn('tutorial');
  if (r.playMs >= PLAY_MS) earn('play-time');
}

/** The rooster told these tips (in a game outside the tutorial). */
export function noteTips(ids: readonly string[]): void {
  const r = read();
  const fresh = ids.filter((id) => !r.tips.includes(id));
  if (!fresh.length) return;
  r.tips.push(...fresh);
  write(r);
  earnFromRecord(r);
}

/** The player got to the end of this part of the tutorial. */
export function noteTutorialPart(part: string): void {
  const r = read();
  if (r.tutorial.includes(part)) return;
  r.tutorial.push(part);
  write(r);
  earnFromRecord(r);
}

/** Play time not written down yet (writing every frame would be too much). */
let unsavedPlayMs = 0;
let playSavedAt = 0;

/** Real time spent on a farm: kept, and written down every so often. */
export function addPlayTime(ms: number): void {
  unsavedPlayMs += ms;
  if (Date.now() - playSavedAt > 15_000) savePlayTime();
}

export function savePlayTime(): void {
  playSavedAt = Date.now();
  if (unsavedPlayMs <= 0) return;
  const r = read();
  r.playMs += unsavedPlayMs;
  unsavedPlayMs = 0;
  write(r);
  earnFromRecord(r);
}

// the time played so far is written down when the page is hidden or closed
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', savePlayTime);
  document.addEventListener('visibilitychange', () => document.hidden && savePlayTime());
}

// --- The file ---------------------------------------------------------------

const FILE_KIND = 'cowolution-achievements';

/** The record as a file to download: its name and text. */
export function achievementsFile(): { name: string; text: string } {
  savePlayTime();
  const r = read();
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const data = { kind: FILE_KIND, version: 1, savedAt: d.toISOString(), earned: r.earned, tips: r.tips, tutorial: r.tutorial, playMs: Math.round(r.playMs) };
  return { name: `cowolution-achievements-${stamp}.json`, text: JSON.stringify(data, null, 1) };
}

/**
 * Adds the achievements in a saved file to the ones here (nothing is lost either way: what is here stays); returns
 * how many were new, or null if the text isn't such a file.
 */
export function importAchievements(text: string): { added: number } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || (raw as { kind?: unknown }).kind !== FILE_KIND) return null;
  const file = clean(raw);
  savePlayTime();
  const r = read();
  const before = Object.keys(r.earned).length;
  for (const [id, at] of Object.entries(file.earned) as [AchievementId, number][]) r.earned[id] = Math.min(r.earned[id] ?? Infinity, at);
  r.tips = [...new Set([...r.tips, ...file.tips])];
  r.tutorial = [...new Set([...r.tutorial, ...file.tutorial])];
  r.playMs = Math.max(r.playMs, file.playMs);
  write(r);
  earnFromRecord(r);
  return { added: Object.keys(read().earned).length - before };
}
