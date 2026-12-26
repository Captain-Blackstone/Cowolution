import { L } from './lang';
import { DAY_MS, DAYS_PER_YEAR } from './config';

const MONTHS = L(
  ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
);
/** Month names as used after a day number ("3 декабря"); the same as MONTHS in English. */
const MONTHS_OF = L(
  MONTHS,
  ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
);
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export interface GameDate {
  /** 1 on the first day of the game. */
  readonly day: number;
  /** 0 = January. */
  readonly month: number;
  readonly dayOfMonth: number;
  /** Farm year: Year 2 starts a year after the first day, on the same date. */
  readonly year: number;
  /** Calendar months begun since the start (0 in the first month, 1 after the next 1st…). */
  readonly monthsSinceStart: number;
}

/** The day of the year a game starts on (month 0 = January). */
export interface StartDate {
  readonly month: number;
  readonly day: number;
}

/** Games saved before the start date was stored all began on 1 April. */
export const OLD_START_DATE: StartDate = { month: 3, day: 1 };

let start: StartDate = OLD_START_DATE;

/** Today's real date (29 February counts as 28 February: the game has no leap years). */
export function realToday(): StartDate {
  const now = new Date();
  return { month: now.getMonth(), day: Math.min(now.getDate(), MONTH_DAYS[now.getMonth()]) };
}

/** Sets the date the current game started on (new game or loaded save). */
export function setStartDate(d: StartDate): void {
  start = { month: d.month, day: Math.min(Math.max(1, d.day), MONTH_DAYS[d.month]) };
}

export function startDate(): StartDate {
  return start;
}

/** In-game date after `gameTime` ms of game time (one day is DAY_MS). */
export function dateAt(gameTime: number): GameDate {
  return dateOn(Math.floor(gameTime / DAY_MS) + 1);
}

/** The date on game day `day` (1 = the first) of a game that started on `from` (the current game's unless given). */
export function dateOn(day: number, from: StartDate = start): GameDate {
  let month = from.month;
  let monthsSinceStart = 0;
  // Days to move forward from the start date, a whole month at a time.
  let dayOfMonth = from.day + day - 1;
  while (dayOfMonth > MONTH_DAYS[month]) {
    dayOfMonth -= MONTH_DAYS[month];
    month = (month + 1) % 12;
    monthsSinceStart++;
  }
  // 365-day years, counted from the first day (the same as the farm year of rent and events).
  const year = Math.floor((day - 1) / DAYS_PER_YEAR) + 1;
  return { day, month, dayOfMonth, year, monthsSinceStart };
}

/**
 * Bookkeeping month of a day: 1 for the month the game started in, 2 from the next 1st, and so on (the same as
 * GameDate.monthsSinceStart + 1). `from` is the game's start date (the current game's unless given).
 */
export function monthOfDay(day: number, from: StartDate = start): number {
  let left = from.day + day - 1;
  let month = from.month;
  let n = 1;
  while (left > MONTH_DAYS[month]) {
    left -= MONTH_DAYS[month];
    month = (month + 1) % 12;
    n++;
  }
  return n;
}

/** The first and last day numbers of a bookkeeping month (see monthOfDay); the first month starts on day 1. */
export function daysOfMonth(n: number): { first: number; last: number } {
  let first = 1;
  let month = start.month;
  let last = MONTH_DAYS[month] - start.day + 1;
  for (let i = 1; i < n; i++) {
    first = last + 1;
    month = (month + 1) % 12;
    last += MONTH_DAYS[month];
  }
  return { first, last };
}

/**
 * The month's name: "December" / «Декабрь». `afterDay` gives the form used after a day number ("1 December" /
 * «1 декабря»), which differs in Russian.
 */
export function monthName(month: number, afterDay = false): string {
  return (afterDay ? MONTHS_OF : MONTHS)[month];
}

export function daysInMonth(month: number): number {
  return MONTH_DAYS[month];
}

/** e.g. "3 April, Year 1". */
export function formatDate(d: GameDate): string {
  return L(`${d.dayOfMonth} ${MONTHS[d.month]}, Year ${d.year}`, `${d.dayOfMonth} ${MONTHS_OF[d.month]}, год ${d.year}`);
}
