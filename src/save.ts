import { dateOn, formatDate, monthOfDay, OLD_START_DATE, type StartDate } from './calendar';
import type { SavedHerdStats } from './herdStats';
import { CALENDAR_SPEEDUP, RENT_GRACE_DAYS } from './config';
import type { SavedFarmEvents } from './farmEvents';
import type { MoneyCategory } from './finances';
import type { Genotype } from './genetics/genome';
import type { Mutation } from './genetics/inheritance';
import type { CoatColor, Phenotype } from './genetics/traits';
import type { LocusGuess } from './guesses';
import type { AnimalLifeState, Area, Sex } from './objects/Animal';
import type { FenceSegment } from './objects/Fences';
import type { Sample } from './objects/Sequencer';
import type { MilkProduct, Product } from './products';
import type { Publication } from './publishing';
import type { AnimalOffer } from './ui/AnimalsTab';
import type { SequenceRecord } from './ui/SequencingRecords';
import type { StillbornGuess } from './ui/StillbornTab';
import type { RoosterState } from './objects/Rooster';
import type { SavedLevel } from './difficulty';
import type { ReferenceAnimal } from './referenceHerd';
import type { SavedGrave } from './objects/Graves';
import type { GameTally } from './achievementTracker';

/** Bump when the format changes in a way older saves can't be read. */
export const SAVE_VERSION = 4; // 2: the calendar runs 3× faster; 3: the books are kept per month; 4: monthly rent (older saves are converted on load)
/** The player's own save (💾 / Ctrl+S) and the automatic one; each new save replaces the last in its slot. */
export type SaveSlot = 'manual' | 'auto';
const KEYS: Record<SaveSlot, string> = { manual: 'cowgame-save', auto: 'cowgame-autosave' };
/** Real time between autosaves. */
export const AUTOSAVE_MS = 5 * 60_000;

export interface SavedAnimal {
  readonly id: number;
  readonly sex: Sex;
  readonly genotype: Genotype;
  readonly phenotype: Phenotype;
  readonly parents?: { mother: number; father: number; mutations: readonly Mutation[] };
  readonly x: number;
  readonly y: number;
  readonly area: Area;
  readonly ageMs: number;
  readonly lifespanMs: number;
  readonly life: AnimalLifeState;
}

export interface SavedCrossing {
  readonly mother: number;
  readonly father: number;
  readonly calf: number | null;
  readonly stillborn?: Sex;
  /** (only in games saved before breeding predictions were removed) */
  readonly prediction?: string[];
  readonly day?: number;
}

/** Everything needed to carry on a game where it was left. */
export interface SaveData {
  readonly version: number;
  /** When it was saved (real time, ms since 1970) and the game day then, for the menu. */
  readonly savedAt: number;
  readonly day: number;
  readonly date: string;
  readonly seed: number;
  /** The real date the game started on; missing in older saves (they started on 1 April). */
  readonly start?: StartDate;
  readonly rngState: number;
  readonly gameTime: number;
  readonly coins: number;
  readonly counters: { animal: number; offer: number; worker: number; product: number; sequencing: number; calves: number };
  readonly animals: SavedAnimal[];
  readonly former: { names: [number, string][]; sexes: [number, Sex][]; coats: [number, CoatColor][]; meatQuality: [number, number][] };
  readonly offers: AnimalOffer[];
  readonly workers: { id: number; name: string; keepsRecords: boolean; feeds?: boolean; x: number; y: number }[];
  /** Auto-feeding: the spots that always have to have hay (missing in older saves). */
  readonly feedSpots?: { x: number; y: number }[];
  /** Graves on the field (missing in older saves: none). */
  readonly graves?: SavedGrave[];
  readonly analyst: string | null;
  readonly sequencer: { queue: Sample[]; progressMs: number };
  readonly sequenceRecords: SequenceRecord[];
  readonly guesses: LocusGuess[];
  /** Gene guesses edited in the DNA lab or the analyst's office but not saved to the notebook yet (missing in older saves). */
  readonly guessDrafts?: [number, LocusGuess][];
  readonly crossings: SavedCrossing[];
  /** Stillborns tab: the position (and base) the player picked per pair (missing in older saves). */
  readonly stillbornGuesses?: [string, StillbornGuess][];
  readonly milkRecords: MilkProduct[];
  readonly products: Product[];
  /** The storage's Auto-sell check box (missing in older saves: off). */
  readonly autoSell?: boolean;
  readonly bottles: { x: number; y: number; milk: MilkProduct }[];
  readonly food: { x: number; y: number; area: Area; remaining: number }[];
  readonly fences: FenceSegment[];
  readonly notes: string;
  readonly publications: Publication[];
  readonly news: { day: number; text: string }[];
  readonly ledger: [number, MoneyCategory, number][];
  /** Monthly herd statistics (saves from before they were kept have none). */
  readonly herdStats?: SavedHerdStats;
  readonly events: SavedFarmEvents;
  /** The rooster on the lab's roof: when he wakes up and how many tips he has told (missing in older saves). */
  readonly rooster?: RoosterState;
  /** The level (B.Sc., M.Sc., Ph.D.; or an older version's easy, normal or hard); missing in older saves (Ph.D.). */
  readonly difficulty?: SavedLevel;
  /** The M.Sc. level's records of the university's top animals (missing: none). */
  readonly references?: readonly ReferenceAnimal[];
  readonly calendar: { paidMonth: number; hayPrice: number; rentPaidMonth: number; rentOverdue: { amount: number; deadline: number } | null };
  /** What the achievements count in this game that the game doesn't keep anyway (missing in older saves). */
  readonly tally?: GameTally;
}

/** The game saved in a slot, or null if there is none (or it can't be read). */
export function loadSave(slot: SaveSlot = 'manual'): SaveData | null {
  try {
    const text = localStorage.getItem(KEYS[slot]);
    if (!text) return null;
    const data = JSON.parse(text) as SaveData;
    if (data.version === 1) return fromVersion3(fromVersion2(fromVersion1(data)));
    if (data.version === 2) return fromVersion3(fromVersion2(data));
    if (data.version === 3) return fromVersion3(data);
    return data.version === SAVE_VERSION ? data : null;
  } catch {
    return null;
  }
}

/**
 * Version 1 saves come from before the calendar ran CALENDAR_SPEEDUP (3) times faster. Game time (ms) — and with
 * it ages, lifespans and everything in progress — carries over as it is, which puts the date 3× further on; the
 * values counted in days, weeks and years are moved to match: day d becomes 3(d − 1) + 1, year y becomes 3y
 * (paid rent) or 3y − 2 (when an event happened), week w becomes 3(w − 1) + 1. The salary month restarts (the
 * current month counts as paid). Ages on the market are scaled too.
 */
function fromVersion1(old: SaveData): SaveData {
  const k = CALENDAR_SPEEDUP;
  const day = (d: number) => (d - 1) * k + 1;
  const c = old.calendar as unknown as YearlyRentCalendar;
  return {
    ...old,
    version: 2,
    day: day(old.day),
    offers: old.offers.map((o) => ({ ...o, ageDays: o.ageDays * k })),
    crossings: old.crossings.map((x) => (x.day === undefined ? x : { ...x, day: day(x.day) })),
    news: old.news.map((n) => ({ ...n, day: day(n.day) })),
    ledger: old.ledger.map(([w, cat, amount]) => [(w - 1) * k + 1, cat, amount]),
    events: {
      ...old.events,
      announceDays: old.events.announceDays.map(([y, d]) => [y * k - (k - 1), day(d)]),
      events: old.events.events.map((e) => ({ ...e, year: e.year * k - (k - 1), startDay: day(e.startDay) })),
    },
    calendar: {
      ...c,
      paidMonth: -1,
      rentPaidThrough: c.rentPaidThrough * k,
      rentOverdue: c.rentOverdue ? { ...c.rentOverdue, deadline: day(c.rentOverdue.deadline) } : null,
    } as unknown as SaveData['calendar'],
  };
}

/** Version 2 saves kept the books per 7-day week: each week's sums go to the month of its first day. */
function fromVersion2(old: SaveData): SaveData {
  const start = old.start ?? OLD_START_DATE;
  const months = new Map<string, [number, MoneyCategory, number]>();
  for (const [w, cat, amount] of old.ledger) {
    const m = monthOfDay((w - 1) * 7 + 1, start);
    const row = months.get(m + cat);
    if (row) row[2] += amount;
    else months.set(m + cat, [m, cat, amount]);
  }
  return { ...old, version: 3, ledger: [...months.values()] };
}

/** The calendar part of saves before version 4 (yearly rent). */
interface YearlyRentCalendar {
  paidMonth: number;
  hayPrice: number;
  rentPaidThrough: number;
  rentOverdue: { amount: number; deadline: number } | null;
}

/**
 * Version 3 saves paid rent once a year. Now it is monthly: the current month counts as paid, and rent missed in
 * a yearly save keeps its amount but gets at most the new week of grace.
 */
function fromVersion3(old: SaveData): SaveData {
  const c = old.calendar as unknown as YearlyRentCalendar;
  const month = monthOfDay(old.day, old.start ?? OLD_START_DATE) - 1;
  const overdue = c.rentOverdue ? { amount: c.rentOverdue.amount, deadline: Math.min(c.rentOverdue.deadline, old.day + RENT_GRACE_DAYS - 1) } : null;
  return {
    ...old,
    version: SAVE_VERSION,
    calendar: { paidMonth: c.paidMonth, hayPrice: c.hayPrice, rentPaidMonth: month, rentOverdue: overdue },
  };
}

/** Stores the game in a slot (replacing the earlier save there); returns an error message, or null if it worked. */
export function writeSave(data: SaveData, slot: SaveSlot = 'manual'): string | null {
  try {
    localStorage.setItem(KEYS[slot], JSON.stringify(data));
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'the browser refused to store it';
  }
}

/**
 * The date the saved game had got to, in the language the game is in now (the save's own `date` is written in the
 * language it was saved in).
 */
export function saveDateText(s: SaveData): string {
  return formatDate(dateOn(s.day, s.start ?? OLD_START_DATE));
}

/** Both slots that hold a game, the most recently saved first. */
export function savedGames(): { slot: SaveSlot; save: SaveData }[] {
  return (['manual', 'auto'] as const)
    .map((slot) => ({ slot, save: loadSave(slot) }))
    .filter((x): x is { slot: SaveSlot; save: SaveData } => x.save !== null)
    .sort((a, b) => b.save.savedAt - a.save.savedAt);
}

/** Deletes the game saved in a slot (it can't be brought back). */
export function deleteSave(slot: SaveSlot): void {
  try {
    localStorage.removeItem(KEYS[slot]);
  } catch {
    // nothing stored, or storage blocked: nothing to delete
  }
}
